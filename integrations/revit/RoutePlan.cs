using System;
using System.IO;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using Autodesk.Revit.Attributes;

namespace ElectricalWorkbench.Revit;

[Transaction(TransactionMode.Manual)]
public class RoutePlan : IExternalCommand {
    public Result Execute(ExternalCommandData data, ref string message, ElementSet elements) {
        try {
            var folder = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            RouteDrawing.Generate(data.Application.ActiveUIDocument.Document,Path.Combine(folder,"ewb-route.json"),folder);
            return Result.Succeeded;
        } catch(Exception ex) { message=ex.Message; return Result.Failed; }
    }
}
