using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Text.Json;
using Autodesk.Revit.DB;

namespace ElectricalWorkbench.Revit;

// Pure drafting output: does not create physical raceways or claim verified clearances.
public static class RouteDrawing {
    public const string OutputName = "electrical-route-concept.pdf";
    public static void Generate(Document doc, string input, string outputFolder) {
        if (new FileInfo(input).Length > 1_000_000) throw new ArgumentException("Route input too large.");
        using var payload = JsonDocument.Parse(File.ReadAllText(input));
        var root = payload.RootElement;
        if (root.GetProperty("units").GetString() != "m") throw new ArgumentException("Expected metres.");
        var lines = root.GetProperty("lines");
        if (lines.GetArrayLength() is < 1 or > 2000) throw new ArgumentException("Invalid line count.");
        XYZ Point(JsonElement p) {
            if (p.GetArrayLength()!=2) throw new ArgumentException("Expected XY point.");
            double x=p[0].GetDouble(), y=p[1].GetDouble();
            if (!double.IsFinite(x) || !double.IsFinite(y) || Math.Abs(x)>200 || Math.Abs(y)>200)
                throw new ArgumentException("Coordinates out of concept drawing bounds.");
            return new XYZ(UnitUtils.ConvertToInternalUnits(x,UnitTypeId.Meters),
                UnitUtils.ConvertToInternalUnits(y,UnitTypeId.Meters),0);
        }
        var type = new FilteredElementCollector(doc).OfClass(typeof(ViewFamilyType))
            .Cast<ViewFamilyType>().First(x => x.ViewFamily == ViewFamily.Drafting);
        var textType = new FilteredElementCollector(doc).OfClass(typeof(TextNoteType)).FirstElementId();
        if (textType == ElementId.InvalidElementId) throw new InvalidOperationException("No text note type.");
        ViewDrafting view;
        using (var tx = new Transaction(doc,"Electrical route proposal")) {
            tx.Start();
            view = ViewDrafting.Create(doc,type.Id);
            view.Name = "EWB concept " + Guid.NewGuid().ToString("N")[..8];
            view.Scale = 50;
            double minX = double.PositiveInfinity, minY = double.PositiveInfinity;
            foreach (var item in lines.EnumerateArray()) {
                XYZ a = Point(item.GetProperty("a")), b = Point(item.GetProperty("b"));
                if (a.DistanceTo(b) <= doc.Application.ShortCurveTolerance)
                    throw new ArgumentException("Segment too short for Revit.");
                minX = Math.Min(minX, Math.Min(a.X,b.X));
                minY = Math.Min(minY, Math.Min(a.Y,b.Y));
                var detail = doc.Create.NewDetailCurve(view,Line.CreateBound(a,b));
                string role = item.TryGetProperty("role",out var roleValue) ? roleValue.GetString() ?? "" : "route";
                var (color,weight) = role switch {
                    "route" => (new Color(0,84,170),4),
                    "wall" => (new Color(95,95,95),1),
                    "obstacle" => (new Color(180,40,40),3),
                    _ => throw new ArgumentException("Unknown line role.")
                };
                var graphics = new OverrideGraphicSettings();
                graphics.SetProjectionLineColor(color);
                graphics.SetProjectionLineWeight(weight);
                view.SetElementOverrides(detail.Id,graphics);
            }
            if (root.TryGetProperty("labels",out var labels)) {
                if (labels.GetArrayLength()>80) throw new ArgumentException("Too many labels.");
                foreach (var label in labels.EnumerateArray()) {
                    string value=label.GetProperty("text").GetString() ?? "";
                    if (value.Length is < 1 or > 120 || value.Any(char.IsControl))
                        throw new ArgumentException("Invalid label.");
                    TextNote.Create(doc,view.Id,Point(label.GetProperty("at")),value,textType);
                }
            }
            TextNote.Create(doc,view.Id,new XYZ(minX,minY-5,0),
                "CONCEPT ONLY - verify dimensions, clearances, supports and approvals. No clash or code certification.",textType);
            if (tx.Commit()!=TransactionStatus.Committed) throw new InvalidOperationException("Drafting transaction failed.");
        }
        Directory.CreateDirectory(outputFolder);
        var options = new PDFExportOptions { Combine = true, FileName = Path.GetFileNameWithoutExtension(OutputName) };
        if (!doc.Export(outputFolder,new List<ElementId>{view.Id},options) ||
            !File.Exists(Path.Combine(outputFolder,OutputName)))
            throw new InvalidOperationException("PDF export failed.");
    }
}
