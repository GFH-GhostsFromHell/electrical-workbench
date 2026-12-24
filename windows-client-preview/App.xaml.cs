using System.Windows;
using System.IO;
using System.Text.Json;

namespace Workbench.WindowsPreview;
public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        string? report = e.Args.Length == 2 && e.Args[0] == "--smoke-test" ? Path.GetFullPath(e.Args[1]) : null;
        var window = new MainWindow(report is not null);
        MainWindow = window;
        if (report is not null) window.Loaded += async (_,_) => {
            try {
                var results = await window.RunSmokeAsync();
                File.WriteAllText(report,JsonSerializer.Serialize(results,new JsonSerializerOptions { WriteIndented=true }));
                await window.SaveScreensAsync(Path.GetDirectoryName(report)!);
                Shutdown(0);
            } catch(Exception ex) {
                File.WriteAllText(report,JsonSerializer.Serialize(new {passed=false,error=ex.ToString()}));
                Shutdown(1);
            }
        };
        window.Show();
    }
}
