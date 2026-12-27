using System;
using System.IO;
using System.Text.Json;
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
            string input = Path.Combine(folder,"ewb-route.json");
            if (new FileInfo(input).Length > 1_000_000) throw new ArgumentException("Route input too large.");
            using var payload = JsonDocument.Parse(File.ReadAllText(input));
            bool native = payload.RootElement.TryGetProperty("nativeModel",out _);
            if (payload.RootElement.TryGetProperty("planModel",out var plan)) {
                PlanRoute.Generate(scratch,plan,folder);
                if (!scratch.Close(false)) throw new InvalidOperationException("Scratch model did not close.");
                scratch = null;
                PlanRoute.Package(folder);
            } else if (payload.RootElement.TryGetProperty("bxSchematic",out var bx)) {
                BxSchematic.Generate(scratch,bx,folder);
                if (!scratch.Close(false)) throw new InvalidOperationException("Scratch model did not close.");
                scratch = null;
                BxSchematic.Package(folder);
            } else if (payload.RootElement.TryGetProperty("multiFloorModel",out var multiFloor)) {
                MultiFloorRoute.Generate(scratch,multiFloor,folder);
                if (!scratch.Close(false)) throw new InvalidOperationException("Scratch model did not close.");
                scratch = null;
                MultiFloorRoute.Package(folder);
            } else if (native) {
                NativeRoute.Generate(scratch,input,folder);
                if (!scratch.Close(false)) throw new InvalidOperationException("Scratch model did not close.");
                scratch = null;
                NativeRoute.Package(folder);
            } else
                RouteDrawing.Generate(scratch,input,folder);
            e.Succeeded = true;
            if (!native && !payload.RootElement.TryGetProperty("planModel",out _) && !payload.RootElement.TryGetProperty("multiFloorModel",out _) && !payload.RootElement.TryGetProperty("bxSchematic",out _)) Console.WriteLine("EWB concept PDF created.");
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
