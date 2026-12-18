using System;
using System.IO;
using System.Text.Json;
using Autodesk.Revit.DB;
using Autodesk.Revit.ApplicationServices;
using Autodesk.Revit.UI;
using Autodesk.Revit.Attributes;

namespace ElectricalWorkbench.Revit;

// Desktop command for initial validation; cloud entry adapter is a separate milestone.
[Transaction(TransactionMode.Manual)]
public class RoutePlan : IExternalCommand {
    public Result Execute(ExternalCommandData data, ref string message, ElementSet elements) {
        try {
            var doc=data.Application.ActiveUIDocument.Document;
            var folder=Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            Generate(doc,Path.Combine(folder,"ewb-route.json"),folder);
            return Result.Succeeded;
        } catch(Exception ex) { message=ex.Message; return Result.Failed; }
    }
    public static void Generate(Document doc,string input,string outputFolder) {
        using var payload=JsonDocument.Parse(File.ReadAllText(input));
        var root=payload.RootElement;
        if(root.GetProperty("units").GetString()!="m") throw new ArgumentException("Expected metres");
        var type=new FilteredElementCollector(doc).OfClass(typeof(ViewFamilyType))
            .Cast<ViewFamilyType>().First(x=>x.ViewFamily==ViewFamily.Drafting);
        ViewDrafting view;
        using(var tx=new Transaction(doc,"Electrical route concept")) {
            tx.Start();
            view=ViewDrafting.Create(doc,type.Id);
            view.Name="EWB concept "+Guid.NewGuid().ToString("N").Substring(0,8);
            view.Scale=50;
            foreach(var line in root.GetProperty("lines").EnumerateArray()) {
                XYZ Point(string key) {
                    var p=line.GetProperty(key);
                    return new XYZ(UnitUtils.ConvertToInternalUnits(p[0].GetDouble(),UnitTypeId.Meters),
                        UnitUtils.ConvertToInternalUnits(p[1].GetDouble(),UnitTypeId.Meters),0);
                }
                doc.Create.NewDetailCurve(view,Line.CreateBound(Point("a"),Point("b")));
            }
            var textType=new FilteredElementCollector(doc).OfClass(typeof(TextNoteType)).FirstElementId();
            TextNote.Create(doc,view.Id,XYZ.Zero,"CONCEPT ONLY - verify dimensions, clearances and supports",textType);
            tx.Commit();
        }
        var options=new PDFExportOptions { Combine=true, FileName="electrical-route-concept" };
        if(!doc.Export(outputFolder,new System.Collections.Generic.List<ElementId>{view.Id},options))
            throw new InvalidOperationException("PDF export failed");
    }
}
