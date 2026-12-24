using System;
using System.IO;
using Autodesk.Revit.ApplicationServices;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using DesignAutomationFramework;

namespace ElectricalWorkbench.Revit;

[Transaction(TransactionMode.Manual)]
[Regeneration(RegenerationOption.Manual)]
public sealed class CloudEntry : IExternalDBApplication {
    public ExternalDBApplicationResult OnStartup(ControlledApplication app) {
        DesignAutomationBridge.DesignAutomationReadyEvent += Run;
        return ExternalDBApplicationResult.Succeeded;
    }
    public ExternalDBApplicationResult OnShutdown(ControlledApplication app) {
        DesignAutomationBridge.DesignAutomationReadyEvent -= Run;
        return ExternalDBApplicationResult.Succeeded;
    }
    private static void Run(object? sender, DesignAutomationReadyEventArgs e) {
        e.Succeeded = false;
        Document? scratch = null;
        try {
            // The initial activity has no customer RVT. Create an ephemeral metric project.
            var app = e.DesignAutomationData.RevitApp;
            scratch = app.NewProjectDocument(UnitSystem.Metric);
            var folder = Directory.GetCurrentDirectory();
            RouteDrawing.Generate(scratch,Path.Combine(folder,"ewb-route.json"),folder);
            e.Succeeded = true;
            Console.WriteLine("EWB concept PDF created.");
        } catch (Exception ex) {
            // Do not echo file contents, full paths or environment variables into reports.
            Console.WriteLine("EWB route generation failed: " + ex.GetType().Name);
        } finally {
            if (scratch != null) {
                try { scratch.Close(false); }
                catch (Exception ex) { e.Succeeded=false; Console.WriteLine("EWB scratch close failed: "+ex.GetType().Name); }
            }
        }
    }
}
