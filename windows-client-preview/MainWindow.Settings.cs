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
    // The same five choices and colours as the web app (workbench-themes.css).
    private static readonly string[] BrushNames = ["Background", "Surface", "Raised", "Text", "Muted", "Border", "Accent", "OnAccent", "Nav", "NavText", "Danger", "Focus", "Field"];
    private static readonly (string Id, string Name, string[] Colours, string[] Hero)[] Themes =
    [
        ("system", "Follow Windows", [], []),
        ("daylight", "Daylight", ["#F2F6FB", "#FFFFFF", "#EBF1F6", "#14283E", "#4A5D70", "#D0DBE5", "#145A7F", "#FFFFFF", "#132A3C", "#F4FBFF", "#912B22", "#BD7600", "#7F93A5"], ["#132A3C", "#132A3C"]),
        ("midnight", "Midnight", ["#0A1625", "#182C40", "#22384C", "#F2F7FF", "#D0DFEC", "#3A546B", "#86C8E4", "#08222E", "#0A1826", "#F4FBFF", "#FFB5B5", "#FFD166", "#7690A5"], ["#0D1E2E", "#0D1E2E"]),
        ("workshop", "Warm workshop", ["#F8F0E6", "#FFFAF2", "#F3E8D9", "#392B20", "#604E3C", "#DFCFBA", "#79411C", "#FFFFFF", "#493124", "#FFF2DF", "#912D1E", "#0B6C9B", "#9B8267"], ["#493124", "#493124"]),
        ("contrast", "High contrast", ["#000000", "#080808", "#161616", "#FFFFFF", "#FFFFFF", "#FFE15C", "#FFE15C", "#000000", "#000000", "#FFFFFF", "#FFB5B5", "#00F5FF", "#FFE15C"], ["#000000", "#000000"])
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
            var choice = new RadioButton { Content = Swatch(t.Name, t.Colours), GroupName = "Theme", MinHeight = 38, VerticalContentAlignment = VerticalAlignment.Center, IsChecked = _prefs.Theme == t.Id };
            choice.SetResourceReference(ForegroundProperty, "TextBrush"); AutomationProperties.SetName(choice, "Theme " + t.Name);
            choice.Margin = new Thickness(0, 0, 22, 0); choice.Tag = t.Id; choice.Checked += async (_, _) => await ChooseThemeAsync(t.Id);
            ThemeChoices.Children.Add(choice);
        }
        LargeBox.IsChecked = _prefs.LargeTargets; UsageBox.IsChecked = _prefs.ShareUsage == true;
        AboutText.Text = "Electrical Workbench for Windows (C#) " + InstalledPreviewVersion + " (" + PreviewUpdateClient.Architecture + ")\nInstalled separately from the JavaFX app. The calculators are the same worksheets as the web app.\n\nResults are planning and study aids. Check them against the current CEC/OESC, equipment markings and your inspection authority.";
        UserPreferenceChangedEventHandler changed = (_, e) => { if (e.Category == UserPreferenceCategory.General && _prefs.Theme == "system") Dispatcher.BeginInvoke(ApplyTheme); };
        SystemEvents.UserPreferenceChanged += changed; Closed += (_, _) => SystemEvents.UserPreferenceChanged -= changed;
        ApplyTheme(); SourceInitialized += (_, _) => ApplyTheme();
    }

    // A small sample of each theme: menu, page and accent. Follow Windows shows light and dark.
    private static StackPanel Swatch(string name, string[] colours)
    {
        static SolidColorBrush Paint(string c) => new((Color)ColorConverter.ConvertFromString(c));
        string[] parts = colours.Length == 0 ? ["#F2F6FB", "#0A1625"] : [colours[8], colours[0], colours[6]];
        var strip = new StackPanel { Orientation = Orientation.Horizontal }; foreach (var c in parts) strip.Children.Add(new Border { Width = 30.0 / parts.Length, Height = 18, Background = Paint(c) });
        var frame = new Border { BorderThickness = new Thickness(1), Child = strip, Margin = new Thickness(0, 0, 8, 0), VerticalAlignment = VerticalAlignment.Center }; frame.SetResourceReference(Border.BorderBrushProperty, "FieldBrush");
        var row = new StackPanel { Orientation = Orientation.Horizontal }; row.Children.Add(frame); row.Children.Add(new TextBlock { Text = name, VerticalAlignment = VerticalAlignment.Center }); return row;
    }
    private static bool WindowsIsDark() { try { return Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1) is 0; } catch { return false; } }
    private void ApplyTheme()
    {
        var id = _prefs.Theme == "system" ? SystemParameters.HighContrast ? "contrast" : WindowsIsDark() ? "midnight" : "daylight" : _prefs.Theme;
        var theme = Themes.First(t => t.Id == id); static Color Read(string c) => (Color)ColorConverter.ConvertFromString(c);
        for (int i = 0; i < BrushNames.Length; i++) Application.Current.Resources[BrushNames[i] + "Brush"] = new SolidColorBrush(Read(theme.Colours[i]));
        // Sign-in follows the theme. Its words sit on that theme's picture, so its left side has no fill. High contrast has no picture.
        SignInPane.Resources["HeroBrush"] = Brushes.Transparent;
        var picture = "SignInScene" + id switch { "midnight" => "Midnight", "workshop" => "Workshop", _ => "" } + ".jpg";
        if (SignInScene.Tag as string != picture) { SignInScene.Tag = picture; SignInScene.Background = new ImageBrush(new System.Windows.Media.Imaging.BitmapImage(new Uri("pack://application:,,,/" + picture))) { Stretch = Stretch.UniformToFill, AlignmentX = AlignmentX.Center, AlignmentY = AlignmentY.Bottom }; }
        SignInScene.Visibility = id == "contrast" ? Visibility.Collapsed : Visibility.Visible; Sky.Dark = id == "midnight"; ShowSky(Sky.Report);
        PaintTitleBar(theme.Colours[8], theme.Colours[9]);
        // Home shows the towers from the same picture. Viewbox picks the part from the tower tops to the trees.
        if (HomePicture.Tag as string != picture) { HomePicture.Tag = picture; HomePicture.Background = new ImageBrush(new System.Windows.Media.Imaging.BitmapImage(new Uri("pack://application:,,,/" + picture.Replace("SignIn", "Home")))) { Stretch = Stretch.UniformToFill, AlignmentX = AlignmentX.Right, AlignmentY = AlignmentY.Top }; }
        HomeScene.Visibility = id == "contrast" ? Visibility.Collapsed : Visibility.Visible;
        Application.Current.Resources["HeroBrush"] = new LinearGradientBrush(Read(theme.Hero[0]), Read(theme.Hero[1]), 45);
    }
    // The Windows title bar follows the theme. Older versions of Windows ignore the parts they do not support.
    [System.Runtime.InteropServices.DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
    private void PaintTitleBar(string back, string text)
    {
        var handle = new System.Windows.Interop.WindowInteropHelper(this).Handle; if (handle == IntPtr.Zero) return;
        static int Bgr(string c) { var v = (Color)ColorConverter.ConvertFromString(c); return v.R | v.G << 8 | v.B << 16; }
        int dark = 1, caption = Bgr(back), words = Bgr(text);
        try { DwmSetWindowAttribute(handle, 20, ref dark, 4); DwmSetWindowAttribute(handle, 35, ref caption, 4); DwmSetWindowAttribute(handle, 36, ref words, 4); } catch (Exception ex) when (ex is DllNotFoundException or EntryPointNotFoundException) { }
    }
    private async Task ChooseThemeAsync(string id)
    {
        if (_prefs.Theme == id) return; _prefs.Theme = id; SavePrefs(); foreach (var c in ThemeChoices.Children.OfType<RadioButton>()) c.IsChecked = (string)c.Tag == id;
        await ApplyAppearanceAsync(); if (_active != null) Worksheet.CoreWebView2?.Reload(); else if (OnlinePane.Visibility == Visibility.Visible) Online.CoreWebView2?.Reload();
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

    private void ShowSettings() { if (Locked) { ShowSignIn("Sign in with your Electrical Workbench account.", null, null); return; } ++_epoch; _active = null; ShowPane(SettingsPane); SetPage("settings", "Profile & Settings", Who()); StatusText.Text = "Settings are saved as you change them."; }
    private async void LargeClicked(object s, RoutedEventArgs e) { _prefs.LargeTargets = LargeBox.IsChecked == true; SavePrefs(); await ApplyAppearanceAsync(); }
    private void UsageClicked(object s, RoutedEventArgs e) => ShareUsage(UsageBox.IsChecked == true);
    private void ShareUsage(bool yes) { UsageReports.Choose(_prefs, yes); UsageBox.IsChecked = yes; SavePrefs(); if (!_isSmoke) _ = _usage.AppOpenedAsync(_prefs, InstalledPreviewVersion.ToString()); }
    // Asks once, after sign-in. The answer can be changed in Profile & Settings.
    private void AskAboutUsage()
    {
        if (_isSmoke) return;
        if (_prefs.ShareUsage == null) ShareUsage(MessageBox.Show(this, "Share which tools you use? It helps decide what to improve.\n\nOnly the tool name, app version and a random number are sent, through our server to Google Analytics. Your account, calculations and records are not. You can change this in Profile & Settings.", "Usage statistics", MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) == MessageBoxResult.Yes);
        else _ = _usage.AppOpenedAsync(_prefs, InstalledPreviewVersion.ToString());
    }
    private async void RecordsClicked(object s, RoutedEventArgs e) => await OpenToolAsync(PreviewPolicy.Tools.Single(t => t.Id == "saved-records"));
    private void FolderClicked(object s, RoutedEventArgs e) { try { Directory.CreateDirectory(_data); using var p = Process.Start(new ProcessStartInfo(_data) { UseShellExecute = true }); } catch (Exception ex) { StatusText.Text = "The folder could not be opened: " + ex.Message; } }

    // WebView2 passes these keys on to the window, so they also work while a worksheet has focus.
    private void KeyPressed(object s, KeyEventArgs e)
    {
        var ctrl = Keyboard.Modifiers == ModifierKeys.Control; var key = e.Key == Key.System ? e.SystemKey : e.Key;
        bool page = WorksheetPane.Visibility == Visibility.Visible, online = OnlinePane.Visibility == Visibility.Visible, home = HomePane.Visibility == Visibility.Visible;
        if (SignInPane.Visibility == Visibility.Visible) return;
        if (ctrl && (key == Key.K || key == Key.F && !page && !online)) { SearchBox.Focus(); SearchBox.SelectAll(); }
        else if (Keyboard.Modifiers == ModifierKeys.Alt && key == Key.Left && !home) { if (page || online) HomeClicked(this, e); else ShowHome(); }
        else if (key == Key.Escape && Keyboard.Modifiers == ModifierKeys.None && !page && !online && !home) { if (ToolsPane.Visibility == Visibility.Visible && SearchBox.Text.Length > 0) SearchBox.Clear(); else ShowHome(); }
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
