using System.IO.Compression;
using System.Text.Json;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Electrical;

namespace ElectricalWorkbench.Revit;

// Fixed, synthetic six-floor trial. No building architecture, clashes or installation approval.
internal static class MultiFloorRoute {
    internal const string OutputName = "electrical-riser-native.zip";
    private const string Model = "electrical-riser-native.rvt";
    private const string Pdf = "electrical-riser-model.pdf";
    private const string Report = "riser-native-quantities.json";
    private static double Ft(double m) => UnitUtils.ConvertToInternalUnits(m, UnitTypeId.Meters);
    private static double M(double ft) => UnitUtils.ConvertFromInternalUnits(ft, UnitTypeId.Meters);
    private static XYZ Pt(double x,double y,double z) => new(Ft(x),Ft(y),Ft(z));
    private static Connector[] Ends(Conduit c) => c.ConnectorManager.Connectors.Cast<Connector>()
        .Where(x=>x.ConnectorType==ConnectorType.End).ToArray();
    private static Connector At(Conduit c,XYZ p) => Ends(c).OrderBy(x=>x.Origin.DistanceTo(p)).First();
    private static bool Joins(Connector a, Element b) => a.AllRefs.Cast<Connector>()
        .Any(r=>r.Owner.Id==b.Id && a.IsConnectedTo(r));
    private sealed record Run(int Floor,int Lane,Conduit[] Segments,List<FamilyInstance> Elbows);
    internal static void Generate(Document doc,JsonElement input,string folder) {
        if(input.GetProperty("schemaVersion").GetInt32()!=1 ||
            !input.GetProperty("syntheticOnly").GetBoolean() ||
            input.GetProperty("fixture").GetString()!="six-floor-condo-v1")
            throw new ArgumentException("Unsupported riser fixture.");
        bool requireElbows=input.GetProperty("requireElbows").GetBoolean();
        var levels=new List<Level>();
        var views=new List<ElementId>();
        var runs=new List<Run>();
        using(var tx=new Transaction(doc,"Native six-floor conduit riser")) {
            tx.Start();
            var oldLevels=new FilteredElementCollector(doc).OfClass(typeof(Level)).Cast<Level>().ToList();
            var floorType=new FilteredElementCollector(doc).OfClass(typeof(ViewFamilyType)).Cast<ViewFamilyType>()
                .First(t=>t.ViewFamily==ViewFamily.FloorPlan);
            var isoType=new FilteredElementCollector(doc).OfClass(typeof(ViewFamilyType)).Cast<ViewFamilyType>()
                .First(t=>t.ViewFamily==ViewFamily.ThreeDimensional);
            var type=new FilteredElementCollector(doc).OfClass(typeof(ConduitType)).Cast<ConduitType>()
                .FirstOrDefault(t=>t.IsWithFitting && t.Elbow!=null);
            if(requireElbows && type==null) throw new InvalidOperationException("No configured elbow conduit type.");
            for(int i=0;i<6;i++) {
                double z=Ft(i*3.2);
                var level=oldLevels.FirstOrDefault(l=>Math.Abs(l.Elevation-z)<1e-6) ?? Level.Create(doc,z);
                level.Name=i==0?"EWB Main":"EWB Floor "+(i+1);
                levels.Add(level);
                var view=ViewPlan.Create(doc,floorType.Id,level.Id);
                view.Name="EWB Riser - "+level.Name;
                view.Scale=50;
                view.DetailLevel=ViewDetailLevel.Fine;
                views.Add(view.Id);
            }
            for(int i=1;i<6;i++) for(int p=0;p<2;p++) {
                int lane=(i-1)*2+p;
                double y=.11+lane*.205;
                XYZ[] points={Pt(0,y,.3),Pt(4,y,.3),Pt(4,y,i*3.2+.3),Pt(6.5,y,i*3.2+.3)};
                var segments=new Conduit[3];
                for(int s=0;s<3;s++) {
                    var conduit=Conduit.Create(doc,requireElbows?type!.Id:ElementId.InvalidElementId,
                        points[s],points[s+1],s==2?levels[i].Id:levels[0].Id);
                    var d=conduit.get_Parameter(BuiltInParameter.RBS_CONDUIT_DIAMETER_PARAM);
                    if(d==null || d.IsReadOnly || (Math.Abs(M(d.AsDouble())*1000-25.4)>.1 && !d.Set(Ft(.0254))))
                        throw new InvalidOperationException("Cannot set synthetic diameter.");
                    segments[s]=conduit;
                }
                doc.Regenerate();
                var elbows=new List<FamilyInstance>();
                if(requireElbows) for(int c=1;c<3;c++) {
                    var elbow=doc.Create.NewElbowFitting(At(segments[c-1],points[c]),At(segments[c],points[c]))
                        ?? throw new InvalidOperationException("Elbow creation failed.");
                    elbows.Add(elbow);
                    doc.Regenerate();
                }
                runs.Add(new Run(i+1,lane+1,segments,elbows));
            }
            var iso=View3D.CreateIsometric(doc,isoType.Id);
            iso.Name="EWB Riser - All floors";
            iso.DetailLevel=ViewDetailLevel.Fine;
            views.Insert(0,iso.Id);
            if(tx.Commit()!=TransactionStatus.Committed) throw new InvalidOperationException("Riser transaction failed.");
        }
        double[] Coordinates(XYZ p)=>new[]{M(p.X),M(p.Y),M(p.Z)};
        var rows=runs.Select(r=>{
            for(int i=0;i<r.Elbows.Count;i++) {
                if(!Ends(r.Segments[i]).Any(c=>Joins(c,r.Elbows[i])) ||
                    !Ends(r.Segments[i+1]).Any(c=>Joins(c,r.Elbows[i])))
                    throw new InvalidOperationException("Elbow adjacency failed.");
                var ends=r.Elbows[i].MEPModel?.ConnectorManager?.Connectors.Cast<Connector>()
                    .Where(c=>c.ConnectorType==ConnectorType.End).ToArray();
                if(ends==null || ends.Length!=2 || ends.Any(c=>!c.IsConnected))
                    throw new InvalidOperationException("Elbow end check failed.");
            }
            int openEnds=r.Segments.SelectMany(Ends).Count(c=>!c.IsConnected);
            if(openEnds!=(requireElbows?2:6)) throw new InvalidOperationException("Unexpected run connections.");
            var seg=r.Segments.Select(c=>{
                var d=c.get_Parameter(BuiltInParameter.RBS_CONDUIT_DIAMETER_PARAM);
                if(d==null || Math.Abs(M(d.AsDouble())*1000-25.4)>.1) throw new InvalidOperationException("Diameter mismatch.");
                var curve=(c.Location as LocationCurve)?.Curve ?? throw new InvalidOperationException("No conduit geometry.");
                return new {elementId=c.Id.Value,typeName=doc.GetElement(c.GetTypeId()).Name,
                    nominalDiameterMm=M(d.AsDouble())*1000,startM=Coordinates(curve.GetEndPoint(0)),
                    endM=Coordinates(curve.GetEndPoint(1)),lengthM=M(curve.Length)};
            }).ToArray();
            return new {destinationFloor=r.Floor,lane=r.Lane,segments=seg,openEnds,
                elbows=r.Elbows.Select(e=>new {elementId=e.Id.Value,typeName=doc.GetElement(e.GetTypeId()).Name}).ToArray(),
                straightLengthM=seg.Sum(s=>s.lengthM)};
        }).ToArray();
        var report=new {schemaVersion=1,syntheticOnly=true,conceptOnly=true,requireElbows,
            source="Revit committed native elements", units="m",
            notice="Synthetic riser only; no architecture, clashes, supports, material selection or CEC approval. Straight length excludes fitting arcs. End terminations not modeled.",
            levels=levels.Select(l=>new {elementId=l.Id.Value,name=l.Name,elevationM=M(l.Elevation)}).ToArray(),
            viewCount=views.Count,pipeCount=rows.Length,segmentCount=rows.Sum(r=>r.segments.Length),
            elbowCount=rows.Sum(r=>r.elbows.Length),openCorners=requireElbows?0:20,
            totalStraightLengthM=rows.Sum(r=>r.straightLengthM),runs=rows};
        var options=new PDFExportOptions {Combine=true,FileName=Path.GetFileNameWithoutExtension(Pdf)};
        if(!doc.Export(folder,views,options) || !File.Exists(Path.Combine(folder,Pdf)))
            throw new InvalidOperationException("Riser PDF export failed.");
        doc.SaveAs(Path.Combine(folder,Model),new SaveAsOptions {OverwriteExistingFile=false});
        File.WriteAllText(Path.Combine(folder,Report),JsonSerializer.Serialize(report,new JsonSerializerOptions{WriteIndented=true}));
    }
    internal static void Package(string folder) {
        using var zip=ZipFile.Open(Path.Combine(folder,OutputName),ZipArchiveMode.Create);
        foreach(var file in new[]{Model,Pdf,Report}) zip.CreateEntryFromFile(Path.Combine(folder,file),file);
        Console.WriteLine("EWB native riser package created.");
    }
}
