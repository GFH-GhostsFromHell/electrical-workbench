using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.IO.Compression;
using System.Text.Json;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Electrical;

namespace ElectricalWorkbench.Revit;

// Synthetic native model prototype. No inferred trade sizes, no CEC checks, no clash approval.
internal static class NativeRoute {
    internal const string OutputName = "electrical-route-native.zip";
    private sealed record Pipe(int Number, string Label, double NominalMm, XYZ[] Points);
    private sealed record Created(Pipe Input, List<Conduit> Segments, List<FamilyInstance> Elbows);
    private static double M(double v) => UnitUtils.ConvertFromInternalUnits(v, UnitTypeId.Meters);
    private static double Ft(double v) => UnitUtils.ConvertToInternalUnits(v, UnitTypeId.Meters);
    private static double Bounded(JsonElement e, double min, double max) {
        double v = e.GetDouble();
        if (!double.IsFinite(v) || v < min || v > max) throw new ArgumentException("Invalid model dimension.");
        return v;
    }
    private static List<Pipe> Read(JsonElement native, out bool elbows) {
        if (native.GetProperty("schemaVersion").GetInt32() != 1 ||
            !native.GetProperty("syntheticOnly").GetBoolean())
            throw new ArgumentException("Only the synthetic native model contract is supported.");
        elbows = native.GetProperty("requireElbows").GetBoolean();
        double z = Ft(Bounded(native.GetProperty("elevationM"), 0, 20));
        var items = native.GetProperty("pipes");
        if (items.GetArrayLength() is < 1 or > 24) throw new ArgumentException("Invalid pipe count.");
        var seen = new HashSet<int>();
        var result = new List<Pipe>();
        int segments = 0;
        foreach (var item in items.EnumerateArray()) {
            int number = item.GetProperty("number").GetInt32();
            string label = item.GetProperty("label").GetString() ?? "";
            if (number < 1 || !seen.Add(number) || label.Length is < 1 or > 80 || label.Any(char.IsControl))
                throw new ArgumentException("Invalid pipe identity.");
            double mm = Bounded(item.GetProperty("nominalDiameterMm"), 10, 150);
            var points = item.GetProperty("points");
            if (points.GetArrayLength() is < 2 or > 65) throw new ArgumentException("Invalid path.");
            var xy = points.EnumerateArray().Select(p => {
                if (p.GetArrayLength() != 2) throw new ArgumentException("Expected metres XY.");
                return new XYZ(Ft(Bounded(p[0], -200, 200)), Ft(Bounded(p[1], -200, 200)), z);
            }).ToArray();
            for (int i = 1; i < xy.Length; i++) {
                XYZ d = xy[i] - xy[i-1];
                if (d.GetLength() < Ft(.02) || (Math.Abs(d.X) > 1e-7 && Math.Abs(d.Y) > 1e-7))
                    throw new ArgumentException("Expected nonzero orthogonal straight.");
                if (i > 1 && Math.Abs(d.Normalize().DotProduct((xy[i-1]-xy[i-2]).Normalize())) > 1e-7)
                    throw new ArgumentException("Expected orthogonal corners.");
            }
            segments += xy.Length - 1;
            if (segments > 1000) throw new ArgumentException("Too many native elements.");
            result.Add(new Pipe(number,label,mm,xy));
        }
        return result;
    }
    // Use an actual family selected by Revit. Never substitute two open
    // straights or an unrelated fitting when connected geometry is requested.
    private static ConduitType SelectFittingType(Document doc) {
        var types = new FilteredElementCollector(doc).OfClass(typeof(ConduitType))
            .Cast<ConduitType>().OrderBy(t => t.Id.Value).ToArray();
        var capable = types.Where(t => t.IsWithFitting && t.Elbow != null).ToArray();
        int familyCount = new FilteredElementCollector(doc).OfClass(typeof(FamilySymbol))
            .OfCategory(BuiltInCategory.OST_ConduitFitting).GetElementCount();
        Console.WriteLine($"EWB fitting inventory: conduitTypes={types.Length}; configuredElbowTypes={capable.Length}; fittingSymbols={familyCount}");
        if (capable.Length == 0)
            throw new InvalidOperationException("No configured fitting-capable conduit type in the input project.");
        return capable.First();
    }
    private static Connector[] Ends(ConnectorManager manager) => manager.Connectors.Cast<Connector>()
        .Where(c => c.ConnectorType == ConnectorType.End).ToArray();
    private static long[] ConnectedOwnerIds(Connector c) => c.AllRefs.Cast<Connector>()
        .Where(r => r.Owner.Id != c.Owner.Id && r.ConnectorType == ConnectorType.End && c.IsConnectedTo(r))
        .Select(r => r.Owner.Id.Value).Distinct().OrderBy(id=>id).ToArray();
    private static Connector At(Conduit conduit, XYZ point) {
        var candidates = conduit.ConnectorManager.Connectors.Cast<Connector>()
            .Where(c => c.ConnectorType == ConnectorType.End && c.Origin.DistanceTo(point) < Ft(.001))
            .ToArray();
        if (candidates.Length != 1 || candidates[0].IsConnected)
            throw new InvalidOperationException("Expected exactly one open end connector.");
        return candidates[0];
    }
    internal static void Generate(Document doc, string inputFile, string outputFolder) {
        if (new FileInfo(inputFile).Length > 1_000_000) throw new ArgumentException("Route input too large.");
        using var payload = JsonDocument.Parse(File.ReadAllText(inputFile));
        var root = payload.RootElement;
        if (root.GetProperty("units").GetString() != "m") throw new ArgumentException("Expected metres.");
        var pipes = Read(root.GetProperty("nativeModel"), out bool requireElbows);
        var routeLines = root.GetProperty("lines").EnumerateArray()
            .Where(l => l.GetProperty("role").GetString()=="route").ToArray();
        int lineIndex=0;
        foreach (var pipe in pipes) for(int i=1;i<pipe.Points.Length;i++) {
            if (lineIndex>=routeLines.Length) throw new ArgumentException("Draft and native paths differ.");
            var line=routeLines[lineIndex++];
            bool Matches(JsonElement xy,XYZ point) => xy.GetArrayLength()==2 &&
                Math.Abs(Bounded(xy[0],-200,200)-M(point.X))<1e-6 &&
                Math.Abs(Bounded(xy[1],-200,200)-M(point.Y))<1e-6;
            if (!Matches(line.GetProperty("a"),pipe.Points[i-1]) ||
                !Matches(line.GetProperty("b"),pipe.Points[i]))
                throw new ArgumentException("Draft and native paths differ.");
        }
        if (lineIndex!=routeLines.Length) throw new ArgumentException("Draft and native paths differ.");
        // Reuse the proven draft view and PDF export. It remains a sharp centreline concept, not a model projection.
        RouteDrawing.Generate(doc,inputFile,outputFolder);
        List<Created> created = new();
        using (var tx = new Transaction(doc,"EWB synthetic conduit model")) {
            tx.Start();
            var level = new FilteredElementCollector(doc).OfClass(typeof(Level)).Cast<Level>()
                .OrderBy(l => Math.Abs(l.Elevation)).FirstOrDefault()
                ?? throw new InvalidOperationException("No level in the template.");
            var typeId = requireElbows ? SelectFittingType(doc).Id : ElementId.InvalidElementId;
            foreach (Pipe pipe in pipes) {
                List<Conduit> conduits = new();
                List<FamilyInstance> fittings = new();
                for (int i=1;i<pipe.Points.Length;i++) {
                    // The default project type is explicitly synthetic, not a verified material selection.
                    Conduit c = Conduit.Create(doc, typeId, pipe.Points[i-1], pipe.Points[i], level.Id);
                    var diameter = c.get_Parameter(BuiltInParameter.RBS_CONDUIT_DIAMETER_PARAM);
                    if (diameter == null || diameter.IsReadOnly || diameter.StorageType != StorageType.Double ||
                        (Math.Abs(M(diameter.AsDouble())*1000-pipe.NominalMm) > .1 && !diameter.Set(Ft(pipe.NominalMm/1000.0))))
                        throw new InvalidOperationException("Requested nominal diameter not writable.");
                    conduits.Add(c);
                }
                doc.Regenerate();
                if (requireElbows) {
                    for (int i=1;i<conduits.Count;i++) {
                        XYZ corner = pipe.Points[i];
                        Console.WriteLine($"EWB fitting attempt: pipe={pipe.Number}; corner={i}");
                        var elbow = doc.Create.NewElbowFitting(At(conduits[i-1],corner),At(conduits[i],corner));
                        if (elbow == null) throw new InvalidOperationException("Elbow unavailable.");
                        fittings.Add(elbow);
                        doc.Regenerate();
                    }
                }
                created.Add(new Created(pipe,conduits,fittings));
            }
            if (tx.Commit()!=TransactionStatus.Committed) throw new InvalidOperationException("Native conduit transaction failed.");
        }
        // Query actual committed Revit geometry and sizes, not the input lengths. Do not infer fitting length.
        var rows = created.Select(group => {
            var straights = group.Segments.Select(c => {
                var actual = c.get_Parameter(BuiltInParameter.RBS_CONDUIT_DIAMETER_PARAM);
                if (actual == null || Math.Abs(M(actual.AsDouble())*1000-group.Input.NominalMm) > .1)
                    throw new InvalidOperationException("Revit did not retain the requested diameter.");
                var location = c.Location as LocationCurve ?? throw new InvalidOperationException("No native geometry.");
                double length = M(location.Curve.Length);
                if (!double.IsFinite(length) || length <= 0) throw new InvalidOperationException("Invalid native length.");
                return new {elementId=c.Id.Value, typeName=doc.GetElement(c.GetTypeId()).Name,
                    nominalDiameterMm=M(actual.AsDouble())*1000, lengthM=length};
            }).ToArray();
            var fittings = group.Elbows.Select((elbow,index) => {
                var manager=elbow.MEPModel?.ConnectorManager ?? throw new InvalidOperationException("Missing fitting connectors.");
                var ends=Ends(manager);
                if (ends.Length != 2 || ends.Any(c => !c.IsConnected))
                    throw new InvalidOperationException("An elbow is not connected at both ends.");
                var owners=ends.SelectMany(ConnectedOwnerIds).Distinct().OrderBy(id=>id).ToArray();
                var expected=new[]{group.Segments[index].Id.Value,group.Segments[index+1].Id.Value}.OrderBy(id=>id).ToArray();
                if (ends.Any(c => ConnectedOwnerIds(c).Length != 1) || !owners.SequenceEqual(expected))
                    throw new InvalidOperationException("An elbow is not linked to its two intended segments.");
                return new {elementId=elbow.Id.Value,typeName=doc.GetElement(elbow.GetTypeId()).Name,
                    familyName=elbow.Symbol.FamilyName,connectedSegmentIds=owners,
                    // Connector chord is NOT an arc length or a bend radius.
                    connectorChordM=M(ends[0].Origin.DistanceTo(ends[1].Origin))};
            }).ToArray();
            int openEnds=group.Segments.Sum(c=>Ends(c.ConnectorManager).Count(e=>!e.IsConnected));
            if (requireElbows && openEnds != 2)
                throw new InvalidOperationException("The route does not have exactly two open terminations.");

            return new {
                number=group.Input.Number, label=group.Input.Label, requestedNominalDiameterMm=group.Input.NominalMm,
                segments=straights, straightLengthM=straights.Sum(s=>s.lengthM),
                elbows=fittings,openConnectorEnds=openEnds,
                openCorners=requireElbows ? 0 : group.Segments.Count-1
            };
        }).ToArray();
        var report = new {
            schemaVersion=1, units="m", source="Revit committed native elements",
            conceptOnly=true, syntheticOnly=true, requireElbows,
            notice="Revit project conduit type and fittings; not material- or CEC-verified. PDF is a sharp centreline draft. Length excludes fitting arc, stock waste, connectors and supports. No collision or constructability check. End terminations not modeled.",
            pipeCount=rows.Length, segmentCount=rows.Sum(r=>r.segments.Length),
            elbowCount=rows.Sum(r=>r.elbows.Length), openCorners=rows.Sum(r=>r.openCorners),
            totalStraightLengthM=rows.Sum(r=>r.straightLengthM), pipes=rows
        };
        string rvt=Path.Combine(outputFolder,"electrical-route-native.rvt");
        string json=Path.Combine(outputFolder,"native-quantities.json");
        doc.SaveAs(rvt,new SaveAsOptions {OverwriteExistingFile=false});
        File.WriteAllText(json,JsonSerializer.Serialize(report,new JsonSerializerOptions {WriteIndented=true}));
    }
    // Package only after the saved document has closed, so no model file locks remain.
    internal static void Package(string outputFolder) {
        using var zip = ZipFile.Open(Path.Combine(outputFolder,OutputName),ZipArchiveMode.Create);
        foreach (string file in new[]{Path.Combine(outputFolder,"electrical-route-native.rvt"),
                     Path.Combine(outputFolder,"native-quantities.json"),Path.Combine(outputFolder,RouteDrawing.OutputName)})
            zip.CreateEntryFromFile(file,Path.GetFileName(file));
        Console.WriteLine("EWB native model package created.");
    }
}
