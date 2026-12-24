using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace Workbench.WindowsPreview;

public partial class MainWindow
{
    // The same five choices as the web app. Background, surface, text, muted, border, accent, text on accent.
    private static readonly (string Id, string Name, string[] Colours)[] Themes =
    [
        ("system", "Follow Windows", []),
        ("daylight", "Daylight", ["#EEF3F8", "#FFFFFF", "#142438", "#4C6175", "#C6D4E0", "#126C85", "#FFFFFF"]),
        ("midnight", "Midnight", ["#0D1A28", "#182C40", "#F4F8FF", "#C3D3E2", "#4A677F", "#70C9E2", "#08202B"]),
        ("workshop", "Warm workshop", ["#F8F0E6", "#FFFAF2", "#392B20", "#64503E", "#CDB99F", "#79411C", "#FFFFFF"]),
        ("contrast", "High contrast", ["#000000", "#080808", "#FFFFFF", "#FFFFFF", "#FFE15C", "#FFE15C", "#000000"])
    ];
    private readonly Dictionary<CoreWebView2, string> _themeScripts = new();
    private static readonly string PageFixes = new StreamReader(typeof(MainWindow).Assembly.GetManifestResourceStream("page-fixes.js")!).ReadToEnd();

    private void InitializeWindow()
    {
        if (!_isSmoke && _prefs.Window is { } box && LocalPreferences.OnScreen(box, SystemParameters.VirtualScreenLeft, SystemParameters.VirtualScreenTop, SystemParameters.VirtualScreenWidth, SystemParameters.VirtualScreenHeight))
        { WindowStartupLocation = WindowStartupLocation.Manual; Left = box[0]; Top = box[1]; Width = Math.Max(MinWidth, box[2]); Height = Math.Max(MinHeight, box[3]); }
        else WindowStartupLocation = WindowStartupLocation.CenterScreen;
        if (!_isSmoke && _prefs.Maximized) WindowState = WindowState.Maximized;
        Closing += (_, _) => { if (_isSmoke) return; var b = RestoreBounds; if (!b.IsEmpty) _prefs.Window = [b.Left, b.Top, b.Width, b.Height]; _prefs.Maximized = WindowState == WindowState.Maximized; _prefs.Save(_prefsFile); };
        foreach (var t in Themes)
        {
            var choice = new RadioButton { Content = t.Name, GroupName = "Theme", MinHeight = 38, VerticalContentAlignment = VerticalAlignment.Center, IsChecked = _prefs.Theme == t.Id };
            choice.SetResourceReference(ForegroundProperty, "TextBrush"); AutomationProperties.SetName(choice, "Theme " + t.Name);
            choice.Checked += async (_, _) => { if (_prefs.Theme == t.Id) return; _prefs.Theme = t.Id; SavePrefs(); await ApplyAppearanceAsync(); };
            ThemeChoices.Children.Add(choice);
        }
        LargeBox.IsChecked = _prefs.LargeTargets;
        AboutText.Text = "Electrical Workbench for Windows (C#) " + InstalledPreviewVersion + " (" + PreviewUpdateClient.Architecture + ")\nInstalled separately from the JavaFX app. The calculators are the same worksheets as the web app.\n\nResults are planning and study aids. Check them against the current CEC/OESC, equipment markings and your inspection authority.";
        UserPreferenceChangedEventHandler changed = (_, e) => { if (e.Category == UserPreferenceCategory.General && _prefs.Theme == "system") Dispatcher.BeginInvoke(ApplyTheme); };
        SystemEvents.UserPreferenceChanged += changed; Closed += (_, _) => SystemEvents.UserPreferenceChanged -= changed;
        ApplyTheme();
    }

    private static bool WindowsIsDark() { try { return Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1) is 0; } catch { return false; } }
    private void ApplyTheme()
    {
        var id = _prefs.Theme == "system" ? SystemParameters.HighContrast ? "contrast" : WindowsIsDark() ? "midnight" : "daylight" : _prefs.Theme;
        var colours = Themes.First(t => t.Id == id).Colours; string[] names = ["BackgroundBrush", "SurfaceBrush", "TextBrush", "MutedBrush", "BorderBrush", "AccentBrush", "OnAccentBrush"];
        for (int i = 0; i < names.Length; i++) Application.Current.Resources[names[i]] = new SolidColorBrush((Color)ColorConverter.ConvertFromString(colours[i]));
    }
    private async Task ApplyAppearanceAsync()
    {
        ApplyTheme();
        try { if (Worksheet.CoreWebView2 is { } w && _themeScripts.ContainsKey(w)) await UseThemeScriptAsync(w, PreviewPolicy.Origin, true); if (Online.CoreWebView2 is { } o && _themeScripts.ContainsKey(o)) await UseThemeScriptAsync(o, OnlinePolicy.Origin, false); }
        catch (Exception ex) { ErrorLog.Write(ex); }
    }
    // Runs before each page loads, so pages open in the chosen theme without a flash. Local pages leave appearance to Settings.
    private async Task UseThemeScriptAsync(CoreWebView2 web, string origin, bool local)
    {
        if (_themeScripts.Remove(web, out var old)) web.RemoveScriptToExecuteOnDocumentCreated(old);
        var script = "if(location.origin===" + JsonSerializer.Serialize(origin) + "){try{localStorage.setItem('ewb.theme.v1'," + JsonSerializer.Serialize(_prefs.Theme) + ");" + (local ? "localStorage.setItem('ewb.touchTargets.v1','" + (_prefs.LargeTargets ? "1" : "0") + "');" : "") + "}catch(e){}"
            + (local ? "document.addEventListener('DOMContentLoaded',function(){var s=document.createElement('style');s.textContent='#ewb-theme-host{display:none!important}';document.head.append(s);});\n" + PageFixes : "") + "}";
        _themeScripts[web] = await web.AddScriptToExecuteOnDocumentCreatedAsync(script);
    }

    private void ShowSettings() { ++_epoch; _active = null; ShowPane(SettingsPane); StatusText.Text = "Settings are saved as you change them."; }
    private void SettingsClicked(object s, RoutedEventArgs e) => ShowSettings();
    private async void LargeClicked(object s, RoutedEventArgs e) { _prefs.LargeTargets = LargeBox.IsChecked == true; SavePrefs(); await ApplyAppearanceAsync(); }
    private async void RecordsClicked(object s, RoutedEventArgs e) => await OpenToolAsync(PreviewPolicy.Tools.Single(t => t.Id == "saved-records"));
    private void FolderClicked(object s, RoutedEventArgs e) { try { Directory.CreateDirectory(_data); using var p = Process.Start(new ProcessStartInfo(_data) { UseShellExecute = true }); } catch (Exception ex) { StatusText.Text = "The folder could not be opened: " + ex.Message; } }

    // WebView2 passes these keys on to the window, so they also work while a worksheet has focus.
    private void KeyPressed(object s, KeyEventArgs e)
    {
        var ctrl = Keyboard.Modifiers == ModifierKeys.Control; var key = e.Key == Key.System ? e.SystemKey : e.Key;
        bool page = WorksheetPane.Visibility == Visibility.Visible, online = OnlinePane.Visibility == Visibility.Visible, home = HomePane.Visibility == Visibility.Visible;
        if (ctrl && key == Key.F) { if (page || online) return; if (!home) ShowHome(); SearchBox.Focus(); SearchBox.SelectAll(); }
        else if (ctrl && key == Key.K) { if (!home) ShowHome(); SearchBox.Focus(); SearchBox.SelectAll(); }
        else if (Keyboard.Modifiers == ModifierKeys.Alt && key == Key.Left && !home) ShowHome();
        else if (key == Key.Escape && Keyboard.Modifiers == ModifierKeys.None && !page && !online) { if (!home) ShowHome(); else if (SearchBox.Text.Length > 0) SearchBox.Clear(); else return; }
        else if (ctrl && key == Key.P && page) PrintClicked(this, e);
        else if (ctrl && key == Key.S && (page || online)) PdfClicked(this, e);
        else if (key == Key.F5 && page) Worksheet.CoreWebView2?.Reload();
        else if (key == Key.F5 && online) Online.CoreWebView2?.Reload();
        else if (ctrl && key == Key.OemComma) ShowSettings();
        else return;
        e.Handled = true;
    }
}

// A short local log for support. It holds error text only, never records, passwords or page content.
internal static class ErrorLog
{
    private static readonly string File = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GFH", "ElectricalWorkbench.WindowsPreview", "errors.log");
    public static void Write(Exception ex) => Write(ex.GetType().Name + ": " + ex.Message + Environment.NewLine + ex.StackTrace);
    public static void Write(string text)
    {
        try { Directory.CreateDirectory(Path.GetDirectoryName(File)!); if (System.IO.File.Exists(File) && new FileInfo(File).Length > 500_000) System.IO.File.Move(File, File + ".old", true); System.IO.File.AppendAllText(File, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + text + Environment.NewLine); }
        catch { }
    }
}
