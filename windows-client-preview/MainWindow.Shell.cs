using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;

namespace Workbench.WindowsPreview;

// Sidebar, page heading and dashboard: the same layout as the web portal and the JavaFX app.
public partial class MainWindow
{
    private sealed record Place(string Key, string Name, string Icon, Func<MainWindow, Task> Open);
    private static Task Filtered(MainWindow w, string key, string filter) { w.ShowTools(filter, "", key); return Task.CompletedTask; }
    private static Task Launch(MainWindow w, string id) => w.LaunchAsync(PreviewPolicy.AllTools.Single(t => t.Id == id));
    private static readonly Place[] Places =
    [
        new("home", "Home", "home", w => { w.ShowHome(); return Task.CompletedTask; }),
        new("tools", "Find a Tool", "search", w => Filtered(w, "tools", "all")),
        new("testing", "Testing & Records", "check", w => Filtered(w, "testing", "Engineering and testing")),
        new("power", "Power Design", "power", w => Filtered(w, "power", "Power design")),
        new("projects", "Projects & Saved Work", "folder", w => Filtered(w, "projects", "Projects and estimating")),
        new("fault", "Troubleshooting", "meter", w => Launch(w, "fault")),
        new("study-centre", "Learn", "study", w => Launch(w, "study-centre")),
        new("electrical-safety", "Safety", "shield", w => Launch(w, "electrical-safety")),
        new("trade-career", "Trade Hours & Career", "career", w => Launch(w, "trade-career")),
        new("code-updates", "Code Updates", "news", w => Launch(w, "code-updates")),
        new("ask-chatgpt", "Ask ChatGPT", "chat", w => Launch(w, "ask-chatgpt")),
        new("online", "Online Workspace", "globe", w => w.OpenOnlineAsync("/portal.html", null)),
        new("settings", "Profile & Settings", "settings", w => { w.ShowSettings(); return Task.CompletedTask; })
    ];
    private static readonly (string Id, string Name)[] QuickTools = [("conduit-marks", "Bend conduit"), ("calc-voltage", "Size a circuit"), ("pull-box", "Size a pull box"), ("calc-conduit-fill", "Conduit fill"), ("electrician-calculator", "Electrician’s calculator"), ("ontario-service-capacity", "Service capacity"), ("fault", "Troubleshoot"), ("calc-box-fill", "Box fill")];
    private string _place = "home";
    private string? _profile;
    // Local self-tests open tools before the sign-in tests run. The installed app always needs an account first.
    private bool _smokeOpen;
    private bool Locked => _username == null && !_smokeOpen;

    private double RoomWidth => (ActualWidth > 0 ? ActualWidth : Width) - Sidebar.Width - 52;
    private bool Compact => (ActualWidth > 0 ? ActualWidth : Width) < 980;
    private (string Name, string Plan) Person()
    {
        string name = _username ?? "", tier = "";
        try
        {
            using var doc = JsonDocument.Parse(_profile ?? "{}"); var root = doc.RootElement;
            string Read(string key) => root.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : "";
            if (Read("displayName") is { Length: > 0 } shown) name = shown; tier = Read("subscriptionTier");
        }
        catch (JsonException) { }
        return (name, tier switch { "TIER_4" => "Business / Enterprise", "" => "", _ => char.ToUpper(tier[0]) + tier[1..].ToLowerInvariant().Replace('_', ' ') });
    }

    private static StackPanel Words(string icon, string text, double size = 18, double gap = 9)
    {
        var row = new StackPanel { Orientation = Orientation.Horizontal }; row.Children.Add(Icons.Draw(icon, size));
        if (text.Length > 0) row.Children.Add(new TextBlock { Text = text, Margin = new Thickness(gap, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center, TextWrapping = TextWrapping.NoWrap }); return row;
    }
    private void DressButtons()
    {
        bool small = Compact; string T(string s) => small ? "" : s;
        BackButton.Content = Words("back", ""); OnlineVersionButton.Content = Words("globe", T("Online version")); PrintButton.Content = Words("print", T("Print")); PdfButton.Content = Words("save", T("Save PDF"));
        OnlinePdfButton.Content = Words("save", T("Save PDF")); ReloadButton.Content = Words("reload", T("Reload")); ThemeButton.Content = Words("theme", T("Theme"));
    }
    private void BuildShell()
    {
        foreach (var chip in new[] { "CEC 2024", "Worksheet-style calculations", "Works offline", "Desktop + Web" })
            HeroChips.Children.Add(new Border { CornerRadius = new CornerRadius(15), BorderThickness = new Thickness(1), BorderBrush = new SolidColorBrush(Color.FromArgb(70, 255, 255, 255)), Background = new SolidColorBrush(Color.FromArgb(26, 255, 255, 255)), Padding = new Thickness(12, 6, 12, 6), Margin = new Thickness(0, 0, 8, 8), Child = new TextBlock { Text = chip, FontSize = 12.5, FontWeight = FontWeights.SemiBold } });
        Arrange();
    }
    // The sidebar shrinks to icons and the sign-in picture hides when the window is narrow.
    private bool? _arranged;
    private void Arrange()
    {
        bool narrow = (ActualWidth > 0 ? ActualWidth : Width) < 880; Hero.Visibility = narrow ? Visibility.Collapsed : Visibility.Visible; HeroColumn.Width = narrow ? new GridLength(0) : new GridLength(1.25, GridUnitType.Star);
        if (_arranged == Compact) return; _arranged = Compact;
        Sidebar.Width = Compact ? 72 : 248; BrandWords.Visibility = PersonWords.Visibility = Compact ? Visibility.Collapsed : Visibility.Visible; CloudText.Visibility = Compact ? Visibility.Collapsed : Visibility.Visible;
        NavScroll.VerticalScrollBarVisibility = Compact ? ScrollBarVisibility.Hidden : ScrollBarVisibility.Auto;
        RenderNav(); DressButtons();
    }
    private void RenderNav()
    {
        NavHost.Children.Clear();
        Border Row(string icon, string name, bool on)
        {
            var words = Words(icon, Compact ? "" : name, 20, 13); words.Margin = new Thickness(Compact ? 12 : 11, 0, 0, 0); words.VerticalAlignment = VerticalAlignment.Center;
            var row = new Border { CornerRadius = new CornerRadius(10), MinHeight = 40, BorderThickness = new Thickness(1), Child = words };
            if (on) { row.Background = new SolidColorBrush(Color.FromArgb(38, 255, 255, 255)); row.BorderBrush = new SolidColorBrush(Color.FromArgb(150, 255, 255, 255)); }
            return row;
        }
        foreach (var place in Places)
        {
            bool on = place.Key == _place; var b = new Button { Style = (Style)FindResource("Nav"), Content = Row(place.Icon, place.Name, on), ToolTip = Compact ? place.Name : null };
            AutomationProperties.SetName(b, place.Name + (on ? ", current page" : "")); b.Click += async (_, _) => await place.Open(this); NavHost.Children.Add(b);
        }
        SideSignOut.Content = Row("signout", "Sign out", false); SideSignOut.ToolTip = Compact ? "Sign out" : null;
    }
    private void SetPage(string place, string title, string detail)
    {
        PageTitle.Text = title; PageDetail.Text = detail; PageDetail.Visibility = detail.Length == 0 ? Visibility.Collapsed : Visibility.Visible;
        if (_place != place) { _place = place; RenderNav(); }
    }
    // Panes share one heading bar. Sign-in covers the whole window.
    private void ShowPane(UIElement pane)
    {
        bool gate = ReferenceEquals(pane, SignInPane); SignInPane.Visibility = gate ? Visibility.Visible : Visibility.Collapsed; Shell.Visibility = gate ? Visibility.Collapsed : Visibility.Visible;
        foreach (var p in new UIElement[] { HomePane, ToolsPane, WorksheetPane, OnlinePane, SettingsPane }) p.Visibility = ReferenceEquals(p, pane) ? Visibility.Visible : Visibility.Collapsed;
        bool sheet = ReferenceEquals(pane, WorksheetPane), online = ReferenceEquals(pane, OnlinePane);
        WorksheetActions.Visibility = sheet ? Visibility.Visible : Visibility.Collapsed; OnlineActions.Visibility = online ? Visibility.Visible : Visibility.Collapsed; HomeActions.Visibility = sheet || online ? Visibility.Collapsed : Visibility.Visible;
        BackButton.Visibility = sheet || online ? Visibility.Visible : Visibility.Collapsed;
        // Creating an account happens on the portal page before anyone is signed in, so there is nowhere to navigate yet.
        Sidebar.Visibility = Locked ? Visibility.Collapsed : Visibility.Visible;
    }

    private void ShowHome()
    {
        if (Locked) { ShowSignIn("Sign in with your Electrical Workbench account.", null, null); return; }
        ++_epoch; _active = null; ShowPane(HomePane); SetPage("home", "Dashboard", Who()); StatusText.Text = "Local tools work offline. Results still need qualified review."; RenderHome();
    }
    private string Who() { var (name, plan) = Person(); return plan.Length == 0 ? name : name + " · " + plan; }
    private void ShowTools(string filter = "all", string search = "", string place = "tools")
    {
        if (Locked) { ShowSignIn("Sign in to use your tools.", null, null); return; }
        ++_epoch; _active = null; _filter = filter; SearchBox.Text = search; ShowPane(ToolsPane); SetPage(place, Places.First(p => p.Key == place).Name, "Search calculations, installation, testing, projects and Code references"); StatusText.Text = "Local tools work offline. Results still need qualified review."; RenderTools(); ToolScroll.ScrollToTop();
    }
    private void HomeClicked(object s, RoutedEventArgs e) { if (Locked || _place == "home") ShowHome(); else ShowTools(_filter, SearchBox.Text); }
    private void FindClicked(object s, RoutedEventArgs e) { var words = HomeSearch.Text; HomeSearch.Clear(); ShowTools("all", words); }
    private void HomeSearchKey(object s, KeyEventArgs e) { if (e.Key != Key.Enter) return; e.Handled = true; FindClicked(s, e); }

    private void RenderHome()
    {
        var (name, plan) = Person(); WelcomeText.Text = name.Length == 0 ? "Welcome" : "Welcome back, " + name; PlanText.Text = plan; PlanBadge.Visibility = plan.Length == 0 ? Visibility.Collapsed : Visibility.Visible;
        HomeHost.Children.Clear();
        void Heading(string text) { var h = Label(text, 18, true); h.Margin = new Thickness(4, 8, 0, 6); AutomationProperties.SetHeadingLevel(h, AutomationHeadingLevel.Level2); HomeHost.Children.Add(h); }
        Heading("Quick tools");
        var quick = new UniformGrid { Columns = RoomWidth < 560 ? 2 : 4, Margin = new Thickness(-5, 0, -5, 6) };
        foreach (var (id, shown) in QuickTools)
        {
            var tool = PreviewPolicy.Tools.Single(t => t.Id == id); var stack = new StackPanel(); var icon = Icons.Draw(Icons.For(tool), 34, "AccentBrush"); icon.Margin = new Thickness(0, 4, 0, 9); stack.Children.Add(icon);
            var words = Label(shown, 14.5, true); words.TextAlignment = TextAlignment.Center; stack.Children.Add(words);
            var b = new Button { Style = (Style)FindResource("Tile"), Content = stack, MinHeight = 98 }; AutomationProperties.SetName(b, "Open " + shown); b.Click += async (_, _) => await LaunchAsync(tool); quick.Children.Add(b);
        }
        HomeHost.Children.Add(quick);
        var mine = _prefs.Favorites.Concat(_prefs.Recent).Distinct().Select(id => PreviewPolicy.AllTools.FirstOrDefault(t => t.Id == id)).OfType<Tool>().Take(ToolColumns() * 2).ToList();
        if (mine.Count > 0) { Heading("★  Favourites and recent"); HomeHost.Children.Add(Cards(mine)); }
        Heading("Browse by type of work");
        var areas = new UniformGrid { Columns = ToolColumns(), Margin = new Thickness(-5, 0, -5, 0) };
        foreach (var group in PreviewPolicy.AllTools.GroupBy(t => t.Category))
        {
            var row = new DockPanel(); var icon = Icons.Draw(Icons.ForCategory(group.Key), 26, "AccentBrush"); icon.Margin = new Thickness(0, 0, 14, 0); row.Children.Add(icon);
            var words = new StackPanel { VerticalAlignment = VerticalAlignment.Center }; words.Children.Add(Label(group.Key, 15.5, true)); words.Children.Add(Label(group.Count() + " tools", 13, false, "MutedBrush")); row.Children.Add(words);
            var b = new Button { Style = (Style)FindResource("Tile"), Content = row, MinHeight = 72 }; AutomationProperties.SetName(b, "Browse " + group.Key + ", " + group.Count() + " tools"); b.Click += (_, _) => ShowTools(group.Key); areas.Children.Add(b);
        }
        HomeHost.Children.Add(areas);
    }

    private void ThemeClicked(object s, RoutedEventArgs e)
    {
        var menu = new ContextMenu { PlacementTarget = ThemeButton, Placement = PlacementMode.Bottom };
        foreach (var t in Themes) { var item = new MenuItem { Header = t.Name, IsCheckable = true, IsChecked = _prefs.Theme == t.Id }; item.Click += async (_, _) => await ChooseThemeAsync(t.Id); menu.Items.Add(item); }
        menu.IsOpen = true;
    }
    private void CloudChanged()
    {
        var (text, colour) = _state switch { Link.Online => ("Cloud connected", "#6EE7A0"), Link.Connecting => ("Connecting…", "#FFC83D"), Link.Offline => ("Working offline", "#FFC83D"), _ => ("Not signed in", "#AABFD0") };
        CloudText.Text = text; CloudDot.Fill = new SolidColorBrush((Color)ColorConverter.ConvertFromString(colour)); CloudPill.ToolTip = text; AutomationProperties.SetName(CloudPill, text);
    }
    // Also wakes the server while the person is typing, because the first request of the day is slow.
    private async Task CheckCloudAsync()
    {
        if (!OnlineReady) return;
        GateCloud.Text = "Connecting to the cloud…"; var reply = await Gateway.SendAsync("GET", PreviewPolicy.Origin + "/api/public/build-info", null, null, _stop.Token); if (_stop.IsCancellationRequested) return;
        GateCloud.Text = reply.Status == 200 ? "Cloud connected" : "The cloud is waking up or can’t be reached"; GateDot.Fill = new SolidColorBrush(reply.Status == 200 ? Color.FromRgb(110, 231, 160) : Color.FromRgb(255, 200, 61));
    }
}
