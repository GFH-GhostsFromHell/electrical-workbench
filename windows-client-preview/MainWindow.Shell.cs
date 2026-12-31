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

    private double _simulated = 1; // self-test pictures of a larger monitor
    private double FullWidth => (ActualWidth > 0 ? ActualWidth : Width) * _simulated;
    private double FullHeight => ActualHeight * _simulated;
    private double RoomWidth => FullWidth - Sidebar.Width - 48;
    private bool Narrow => FullWidth < 980;
    // Icons only: always when narrow, otherwise by choice.
    private bool Compact => Narrow || _prefs.SmallMenu;
    private bool TwoColumns => RoomWidth >= 900;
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
        string T(string s) => Narrow ? "" : s;
        BackButton.Content = Words("back", ""); OnlineVersionButton.Content = Words("globe", T("Online version")); PrintButton.Content = Words("print", T("Print")); PdfButton.Content = Words("save", T("Save PDF"));
        OnlinePdfButton.Content = Words("save", T("Save PDF")); ReloadButton.Content = Words("reload", T("Reload")); ThemeButton.Content = Words("theme", ""); MenuButton.Content = Icons.Draw("menu", 20);
    }
    private void BuildShell()
    {
        Arrange();
    }
    // The sidebar shrinks to icons and the sign-in picture hides when the window is narrow.
    private (bool, bool)? _arranged;
    private void Arrange()
    {
        bool narrow = FullWidth < 880; Hero.Visibility = narrow ? Visibility.Collapsed : Visibility.Visible; NarrowBrand.Visibility = narrow ? Visibility.Visible : Visibility.Collapsed; HeroColumn.Width = narrow ? new GridLength(0) : new GridLength(1.25, GridUnitType.Star);
        if (_arranged != (Compact, Narrow))
        {
            _arranged = (Compact, Narrow); Sidebar.Width = Compact ? 64 : 244; Brand.Visibility = PersonWords.Visibility = Compact ? Visibility.Collapsed : Visibility.Visible; MenuButton.Visibility = Narrow ? Visibility.Collapsed : Visibility.Visible;
            CloudText.Visibility = Narrow ? Visibility.Collapsed : Visibility.Visible; NavScroll.VerticalScrollBarVisibility = Compact ? ScrollBarVisibility.Hidden : ScrollBarVisibility.Auto; RenderNav(); DressButtons();
        }
        SearchBox.Width = Math.Clamp(RoomWidth * 0.3, 150, 480);
        SettingsSecond.Width = TwoColumns ? new GridLength(1, GridUnitType.Star) : new GridLength(0); Grid.SetColumn(SettingsB, TwoColumns ? 1 : 0); Grid.SetRow(SettingsB, TwoColumns ? 0 : 1); SettingsB.Margin = new Thickness(TwoColumns ? 14 : 0, 0, 0, 0);
    }
    private void MenuClicked(object s, RoutedEventArgs e) { _prefs.SmallMenu = !_prefs.SmallMenu; SavePrefs(); Arrange(); Reflow(); }
    private void RenderNav()
    {
        NavHost.Children.Clear();
        Border Row(string icon, string name, bool on)
        {
            var words = Words(icon, Compact ? "" : name, 20, 13); words.Margin = new Thickness(11, 0, 0, 0); words.VerticalAlignment = VerticalAlignment.Center;
            // The current page has a marker as well as a lighter row.
            var inside = new Grid(); if (on) inside.Children.Add(new Border { Width = 3, CornerRadius = new CornerRadius(2), Background = new SolidColorBrush(Color.FromRgb(255, 170, 0)), HorizontalAlignment = HorizontalAlignment.Left, Margin = new Thickness(0, 9, 0, 9) }); inside.Children.Add(words);
            var row = new Border { CornerRadius = new CornerRadius(8), MinHeight = 40, BorderThickness = new Thickness(1), Child = inside };
            if (on) { row.Background = new SolidColorBrush(Color.FromArgb(34, 255, 255, 255)); if (_prefs.Theme == "contrast" || SystemParameters.HighContrast) row.BorderBrush = Brushes.White; }
            return row;
        }
        foreach (var place in Places)
        {
            bool on = place.Key == _place; var b = new Button { Style = (Style)FindResource("Nav"), Content = Row(place.Icon, place.Name, on), ToolTip = Compact ? place.Name : null };
            AutomationProperties.SetName(b, place.Name + (on ? ", current page" : "")); b.Click += async (_, _) => await place.Open(this); NavHost.Children.Add(b);
        }
        if (_foundUpdate is { } update) { var words = "Update to " + update.Version; SideUpdate.Content = Row("save", words, true); SideUpdate.ToolTip = Compact ? words : null; AutomationProperties.SetName(SideUpdate, words); }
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
        bool gate = ReferenceEquals(pane, SignInPane); if (gate && _laterUpdate != null) { _laterUpdate = null; AnnounceUpdate(); } SignInPane.Visibility = gate ? Visibility.Visible : Visibility.Collapsed; Shell.Visibility = gate ? Visibility.Collapsed : Visibility.Visible;
        foreach (var p in new UIElement[] { HomePane, ToolsPane, WorksheetPane, OnlinePane, SettingsPane }) p.Visibility = ReferenceEquals(p, pane) ? Visibility.Visible : Visibility.Collapsed;
        bool sheet = ReferenceEquals(pane, WorksheetPane), online = ReferenceEquals(pane, OnlinePane);
        WorksheetActions.Visibility = sheet ? Visibility.Visible : Visibility.Collapsed; OnlineActions.Visibility = online ? Visibility.Visible : Visibility.Collapsed; HomeActions.Visibility = sheet || online ? Visibility.Collapsed : Visibility.Visible;
        BackButton.Visibility = sheet || online ? Visibility.Visible : Visibility.Collapsed;
        // Creating an account happens on the portal page before anyone is signed in, so there is nowhere to navigate yet.
        Sidebar.Visibility = SearchBox.Visibility = Locked ? Visibility.Collapsed : Visibility.Visible;
    }

    private void ShowHome()
    {
        if (Locked) { ShowSignIn("Sign in with your Electrical Workbench account.", null, null); return; }
        ++_epoch; _active = null; _filter = "all"; ShowPane(HomePane); SearchBox.Text = ""; SetPage("home", Greeting(), Person().Plan); StatusText.Text = Reminder; RenderHome(); if (!_isSmoke) _ = RefreshTodayAsync();
    }
    // Weather, the newest bulletin and the account's last saved project. Asked at most every ten minutes. A part without an answer is left out.
    private SkyReport? _todaySky; private string? _todayNews; private (string Who, string Name, string Saved)? _lastProject; private (string Who, DateTime At)? _todayAsked;
    private async Task RefreshTodayAsync()
    {
        if (_username is not { } who || _todayAsked is { } asked && asked.Who == who && DateTime.UtcNow - asked.At < TimeSpan.FromMinutes(10)) return; _todayAsked = (who, DateTime.UtcNow);
        var before = (_todaySky, _todayNews, _lastProject);
        try
        {
            var sky = Gateway.SendAsync("GET", PreviewPolicy.Origin + "/api/public/weather", null, null, _stop.Token); var news = Gateway.SendAsync("GET", PreviewPolicy.Origin + "/api/public/news/electrical", null, null, _stop.Token);
            // Only records that belong on this PC: the project then opens here too.
            if (SyncOn) { var saved = await SendSignedInAsync(OnlinePolicy.Api.Sync, "GET", PreviewPolicy.Origin + "/api/sync/projects", null); if (saved.Status == 200) _lastProject = HomeNews.LastProject(saved.Body) is { } p ? (who, p.Name, p.Saved) : null; }
            var (s, n) = (await sky, await news); _todaySky = s.Status == 200 ? SkyReport.Read(s.Body) : null; if (n.Status == 200) _todayNews = HomeNews.Latest(n.Body) ?? _todayNews;
        }
        catch (OperationCanceledException) { return; }
        if (_username == who && !before.Equals((_todaySky, _todayNews, _lastProject)) && HomePane.Visibility == Visibility.Visible) RenderHome();
    }
    private const string Reminder = "Verify the applicable code, equipment ratings and site conditions before using results. Local tools work offline.";
    private string Greeting() { var name = Person().Name; return name.Length == 0 ? "Welcome" : "Welcome back, " + name; }
    private string Who() { var (name, plan) = Person(); return plan.Length == 0 ? name : name + " · " + plan; }
    private void ShowTools(string filter = "all", string search = "", string place = "tools")
    {
        if (Locked) { ShowSignIn("Sign in to use your tools.", null, null); return; }
        ++_epoch; _active = null; _filter = filter; ShowPane(ToolsPane); if (SearchBox.Text != search) SearchBox.Text = search; SetPage(place, Places.First(p => p.Key == place).Name, "Choose a type of work, or search at the top"); StatusText.Text = Reminder; RenderTools(); ToolScroll.ScrollToTop();
    }
    private void HomeClicked(object s, RoutedEventArgs e) { if (Locked || _place == "home") ShowHome(); else ReturnToTools(); }
    // Back from a tool: the same search, type of work and scroll position as before it opened.
    private void ReturnToTools()
    {
        if (Locked || _place == "home") { ShowTools(); return; }
        double at = ToolScroll.VerticalOffset; ShowTools(_filter, SearchBox.Text, _place is "testing" or "power" or "projects" ? _place : "tools");
        UpdateLayout(); ToolScroll.ScrollToVerticalOffset(at);
    }
    private async void SearchKey(object s, KeyEventArgs e)
    {
        if (e.Key != Key.Enter || Locked || SearchBox.Text.Trim().Length == 0) return; e.Handled = true;
        if (PreviewPolicy.Search(SearchBox.Text).FirstOrDefault(t => _access.Offers(t.Id)) is { } first) await LaunchAsync(first);
    }

    // Fills the window: common tools and your own on the left, shortcuts and types of work on the right.
    private static readonly string[] Starters = ["calc-motors", "calc-transformer", "burial-depth", "quote", "takeoff", "calc-service", "strut-rack", "calc-grounding", "termination-torque", "nameplates", "code-reference", "calc-drives", "pull-box", "receptacle-installation", "calc-soil-resistivity", "one-line", "job-records", "panel-schedule", "service-mast", "calc-neutral"];
    private static readonly (string Id, string Name, string Icon)[] Everyday = [("study-centre", "Do today’s quiz", "study"), ("trade-career", "Log trade hours", "career"), ("commission", "Record a test", "check"), ("electrical-safety", "Check safety records", "shield"), ("quote", "Build a quote", "quote")];
    private static int Columns(double width) => Math.Clamp((int)(width / 312), 1, 6);
    private void RenderHome()
    {
        HomeHost.Children.Clear(); HomeHost.ColumnDefinitions.Clear(); HomeHost.RowDefinitions.Clear();
        double side = RoomWidth >= 1200 ? 330 : 290; double room = TwoColumns ? RoomWidth - side - 22 : RoomWidth; var main = new StackPanel(); var right = new StackPanel { Margin = new Thickness(TwoColumns ? 22 : 0, TwoColumns ? 0 : 16, 0, 0) };
        if (TwoColumns) { HomeHost.ColumnDefinitions.Add(new ColumnDefinition()); HomeHost.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(side + 22) }); Grid.SetColumn(right, 1); }
        else { HomeHost.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto }); HomeHost.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto }); Grid.SetRow(right, 1); }
        HomeHost.Children.Add(main); HomeHost.Children.Add(right);
        void Heading(Panel host, string text) { var h = Label(text, 16.5, true); h.Margin = new Thickness(2, host.Children.Count == 0 ? 0 : 14, 0, 6); AutomationProperties.SetHeadingLevel(h, AutomationHeadingLevel.Level2); if (text.Length > 30) { host.Children.Add(h); return; }
            // A line that ends in a terminal, as on a one-line drawing.
            var row = new DockPanel { Margin = h.Margin }; h.Margin = new Thickness(0, 0, 12, 0); row.Children.Add(h);
            var end = new System.Windows.Shapes.Ellipse { Width = 7, Height = 7, StrokeThickness = 1.5, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 2, 2, 0) }; end.SetResourceReference(System.Windows.Shapes.Shape.StrokeProperty, "AccentBrush"); DockPanel.SetDock(end, Dock.Right); row.Children.Add(end);
            var line = new Border { Height = 1, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 2, 0, 0) }; line.SetResourceReference(Border.BackgroundProperty, "BorderBrush"); row.Children.Add(line); host.Children.Add(row); }
        if (DateTime.TryParseExact(_access.RecordsDeletedOn, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var gone))
        {
            Heading(main, "Your company records will be deleted on " + gone.ToString("MMMM d, yyyy"));
            var why = Label("Your account is no longer on an active Tier 4 plan. Field jobs and saved system designs are permanently deleted on that date unless you return to Tier 4. Open Online Workspace to see what you can do.", 14); why.Margin = new Thickness(2, 0, 0, 8); main.Children.Add(why);
        }
        // The last tools opened, one row of them. A new account starts with Quick tools.
        var last = _prefs.Recent.Select(id => PreviewPolicy.AllTools.FirstOrDefault(t => t.Id == id)).OfType<Tool>().Where(t => _access.Offers(t.Id)).Take(Math.Min(3, Columns(room))).ToList();
        // The last saved project sits beside the last tool.
        if (SyncOn && _lastProject is { } project && project.Who == _username)
        {
            last = last.Where(t => t.Id != "projects").ToList(); last.Insert(Math.Min(1, last.Count), PreviewPolicy.AllTools.Single(t => t.Id == "projects") with { Name = project.Name, Description = project.Saved.Length > 0 ? "Saved " + project.Saved : "Saved project" });
            last = last.Take(Math.Max(2, Math.Min(3, Columns(room)))).ToList();
        }
        if (last.Count > 0) { Heading(main, "Pick up where you left off"); main.Children.Add(Cards(last, Math.Min(3, Columns(room)))); }
        Heading(main, "Quick tools");
        var quick = new UniformGrid { Columns = room < 640 ? 2 : 4, Margin = new Thickness(-4, 0, -4, 0) };
        foreach (var (id, shown) in QuickTools)
        {
            var tool = PreviewPolicy.Tools.Single(t => t.Id == id); var row = new DockPanel(); var chip = Chip(Icons.For(tool), 42, 25); row.Children.Add(chip); var words = Label(shown, 15, true); words.VerticalAlignment = VerticalAlignment.Center; row.Children.Add(words);
            var b = new Button { Style = (Style)FindResource("Tile"), Content = row, MinHeight = 70, Padding = new Thickness(13, 9, 10, 9), Margin = new Thickness(4) }; AutomationProperties.SetName(b, "Open " + shown); b.Click += async (_, _) => await LaunchAsync(tool); quick.Children.Add(b);
        }
        main.Children.Add(quick);
        var shownAbove = QuickTools.Select(q => q.Id).ToHashSet(); int columns = Columns(room), rows = Math.Max(last.Count > 0 ? 1 : 2, (int)((Math.Max(560, FullHeight) - (last.Count > 0 ? 706 : 554)) / 126));
        var mine = _prefs.Favorites.Concat(_prefs.Recent.Where(id => !shownAbove.Contains(id) && last.All(t => t.Id != id))).Concat(Starters).Distinct().Select(id => PreviewPolicy.AllTools.FirstOrDefault(t => t.Id == id)).OfType<Tool>().Where(t => _access.Offers(t.Id)).Take(Math.Min(rows, 5) * columns).ToList();
        Heading(main, "Your tools"); main.Children.Add(Cards(mine, columns));
        var canada = System.Globalization.CultureInfo.GetCultureInfo("en-CA"); Heading(right, DateTime.Now.ToString("dddd, MMMM d", canada));
        var today = Everyday.Select(x => (x.Icon, x.Name, "", (Action)(async () => await LaunchAsync(PreviewPolicy.Tools.Single(t => t.Id == x.Id))))).ToList();
        if (_todayNews != null) today.Insert(0, ("news", _todayNews, "", async () => await LaunchAsync(PreviewPolicy.AllTools.Single(t => t.Id == "code-updates"))));
        var day = List(today); right.Children.Add(day);
        if (_todaySky is { } weather)
        {
            var row = new DockPanel { Margin = new Thickness(10, 8, 12, 8) }; var drawing = Icons.Draw(weather.Sky == "clear" && weather.Night ? "night" : weather.Sky, 20, "AccentBrush"); drawing.Margin = new Thickness(0, 0, 12, 0); row.Children.Add(drawing);
            var words = new StackPanel(); var parts = weather.Line.Split(" · "); words.Children.Add(Label(parts[0], 14.5, true)); if (parts.Length > 1) words.Children.Add(Label(parts[1], 12.5, false, "MutedBrush")); row.Children.Add(words); ((StackPanel)day.Child).Children.Insert(0, row);
        }
        Heading(right, "Browse by type of work"); right.Children.Add(List(PreviewPolicy.AllTools.Where(t => _access.Offers(t.Id)).GroupBy(t => t.Category).Select(g => (Icons.ForCategory(g.Key), g.Key, g.Count().ToString(), (Action)(() => ShowTools(g.Key))))));
    }
    // The whole picture shows at any width: 2880 by 990.
    private void HomeSceneSized(object s, SizeChangedEventArgs e) { if (e.WidthChanged) HomeScene.Height = Math.Max(230, e.NewSize.Width * 990 / 2880); }
    private static Border Chip(string icon, double size, double drawing)
    {
        var chip = new Border { Width = size, Height = size, CornerRadius = new CornerRadius(8), Margin = new Thickness(0, 0, 12, 0), Child = Icons.Draw(icon, drawing, "AccentBrush") }; chip.SetResourceReference(Border.BackgroundProperty, "RaisedBrush"); return chip;
    }
    private Border List(IEnumerable<(string Icon, string Name, string Note, Action Open)> items)
    {
        var stack = new StackPanel();
        foreach (var (icon, name, note, open) in items)
        {
            var row = new DockPanel(); var drawing = Icons.Draw(icon, 20, "AccentBrush"); drawing.Margin = new Thickness(0, 0, 12, 0); row.Children.Add(drawing);
            var count = Label(note, 13, false, "MutedBrush"); count.VerticalAlignment = VerticalAlignment.Center; DockPanel.SetDock(count, Dock.Right); row.Children.Add(count); var words = Label(name, 14.5, true); words.VerticalAlignment = VerticalAlignment.Center; row.Children.Add(words);
            var b = new Button { Style = (Style)FindResource("Nav"), Content = row, Padding = new Thickness(10, 7, 12, 7), Margin = new Thickness(0) }; b.SetResourceReference(ForegroundProperty, "TextBrush"); AutomationProperties.SetName(b, note.Length > 0 ? name + ", " + note + " tools" : name); b.Click += (_, _) => open(); stack.Children.Add(b);
        }
        var card = new Border { Style = (Style)FindResource("Card"), Padding = new Thickness(6), Child = stack, Margin = new Thickness(0) }; return card;
    }
    private void Reflow() { _shape = Shape(); if (HomePane.Visibility == Visibility.Visible && !Locked) RenderHome(); else if (ToolsPane.Visibility == Visibility.Visible) RenderTools(); }
    private (int, bool, int) Shape() => (ToolColumns(), RoomWidth < 560, HomePane.Visibility == Visibility.Visible ? (int)(FullHeight / 104) * 2 + (TwoColumns ? 1 : 0) : 0);

    private void ThemeClicked(object s, RoutedEventArgs e)
    {
        var menu = new ContextMenu { PlacementTarget = ThemeButton, Placement = PlacementMode.Bottom };
        foreach (var t in Themes) { var item = new MenuItem { Header = t.Name, IsCheckable = true, IsChecked = _prefs.Theme == t.Id }; item.Click += async (_, _) => await ChooseThemeAsync(t.Id); menu.Items.Add(item); }
        menu.IsOpen = true;
    }
    private void CloudChanged()
    {
        var (text, colour) = _state switch { Link.Online => ("Cloud connected", "#6EE7A0"), Link.Connecting => ("Connecting…", "#FFC83D"), Link.Offline => ("Working offline", "#FFC83D"), _ => ("Not signed in", "#D0DBE5") };
        CloudText.Text = text; CloudDot.Fill = new SolidColorBrush((Color)ColorConverter.ConvertFromString(colour)); CloudPill.ToolTip = text; AutomationProperties.SetName(CloudPill, text);
    }
    // Also wakes the server while the person is typing, because the first request of the day is slow.
    private async Task CheckCloudAsync()
    {
        if (!OnlineReady) return;
        GateCloud.Text = "Connecting to the cloud…"; var reply = await Gateway.SendAsync("GET", PreviewPolicy.Origin + "/api/public/build-info", null, null, _stop.Token); if (_stop.IsCancellationRequested) return;
        GateCloud.Text = reply.Status == 200 ? "Cloud connected" : "The cloud is waking up or can’t be reached"; GateDot.Fill = new SolidColorBrush(reply.Status == 200 ? Color.FromRgb(110, 231, 160) : Color.FromRgb(255, 200, 61));
        await CheckSkyAsync();
    }
    // Toronto's weather over the sign-in picture. Asked at most every ten minutes, and only while sign-in is open.
    private DateTime _skyAsked;
    private async Task CheckSkyAsync()
    {
        if (_isSmoke || SignInPane.Visibility != Visibility.Visible || DateTime.UtcNow - _skyAsked < TimeSpan.FromMinutes(10)) return; _skyAsked = DateTime.UtcNow;
        var reply = await Gateway.SendAsync("GET", PreviewPolicy.Origin + "/api/public/weather", null, null, _stop.Token); if (_stop.IsCancellationRequested) return;
        ShowSky(reply.Status == 200 ? SkyReport.Read(reply.Body) : null);
        if (Sky.Report == null) _skyAsked = DateTime.UtcNow.AddMinutes(-9); // Try again soon after no answer.
    }
    private void ShowSky(SkyReport? report)
    {
        Sky.Report = report; GateWeather.Text = NarrowWeather.Text = report?.Line ?? ""; GateWeather.Visibility = NarrowWeather.Visibility = report == null ? Visibility.Collapsed : Visibility.Visible;
        // Darker small print when the weather greys the picture behind it. High contrast has no picture.
        if (report != null && SignInScene.Visibility == Visibility.Visible) Hero.Resources["MutedBrush"] = SignInPane.FindResource("TextBrush"); else Hero.Resources.Remove("MutedBrush");
    }
}
