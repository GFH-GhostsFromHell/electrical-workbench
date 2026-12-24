using Microsoft.Web.WebView2.Core;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;

namespace Workbench.WindowsPreview;
public partial class MainWindow : Window
{
    private readonly string _data, _prefsFile, _assets;
    private readonly LocalPreferences _prefs;
    private string _filter = "all";
    private bool _ready;
    private int _epoch,_shown;
    private bool _navigated;
    private readonly CancellationTokenSource _stop=new();
    private string? _smokeSave;
    private Task? _initialize;
    private Tool? _active;
    private bool _isSmoke;
    private string? _lastBlockedNavigation;
    private readonly HashSet<string> _blockedResourceOrigins = new(StringComparer.Ordinal);
    public MainWindow(bool smoke = false)
    {
        _isSmoke=smoke;
        _data = smoke ? Path.Combine(Path.GetTempPath(),"EwbPreviewSmoke",Guid.NewGuid().ToString("N")) : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GFH","ElectricalWorkbench.WindowsPreview");
        _prefsFile=Path.Combine(_data,"shortcuts.json");_prefs=LocalPreferences.Load(_prefsFile);_assets=Path.Combine(AppContext.BaseDirectory,"Assets");
        InitializeComponent();
        _ready=true;ApplyTheme();RenderTools();
        Closed += (_,_)=>{_stop.Cancel();Worksheet.Dispose();Online.Dispose();_gateway?.Dispose();};
        InitializeUpdates();
    }
    private void SavePrefs(){if(!_prefs.Save(_prefsFile))StatusText.Text="Could not save local preview preferences.";}
    private void WindowSized(object s,SizeChangedEventArgs e){if(!_ready)return;ArrangeHome();foreach(var g in ToolHost.Children.OfType<UniformGrid>())g.Columns=ToolColumns();}
    private void SearchChanged(object s,TextChangedEventArgs e){if(_ready)RenderTools();}
    private static TextBlock Label(string text,double size=15,bool bold=false,string? brush=null){var b=new TextBlock{Text=text,FontSize=size,FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,TextWrapping=TextWrapping.Wrap};if(brush!=null)b.SetResourceReference(TextBlock.ForegroundProperty,brush);return b;}
    // Categories sit beside the tools on a wide window and above them on a narrow one.
    private const double SidebarWidth=214;
    private bool Wide=>(ActualWidth>0?ActualWidth:Width)>=860;
    private int ToolColumns()=>PreviewPolicy.Columns((ActualWidth>0?ActualWidth:Width)-48-(Wide?SidebarWidth:0));
    private void ArrangeHome(){
        bool wide=Wide;FilterHost.Width=wide?SidebarWidth:double.NaN;
        Grid.SetRowSpan(FilterHost,wide?2:1);Grid.SetColumnSpan(FilterHost,wide?1:2);
        Grid.SetRow(ToolScroll,wide?1:2);Grid.SetRowSpan(ToolScroll,wide?2:1);Grid.SetColumn(ToolScroll,wide?1:0);Grid.SetColumnSpan(ToolScroll,wide?1:2);
        foreach(var b in FilterBar.Children.OfType<Button>()){b.Width=wide?SidebarWidth-22:double.NaN;b.HorizontalContentAlignment=wide?HorizontalAlignment.Left:HorizontalAlignment.Center;}
    }
    private void RenderFilters(){
        FilterBar.Children.Clear();
        foreach(var (key,text) in new[]{("all","All"),("fav","☆  Favourites"),("recent","Recent")}.Concat(PreviewPolicy.AllTools.Select(t=>t.Category).Distinct().Select(c=>(c,c)))){
            var chosen=_filter==key;var b=new Button{Content=text,FontWeight=chosen?FontWeights.Bold:FontWeights.Normal};if(chosen){b.SetResourceReference(BorderBrushProperty,"AccentBrush");b.SetResourceReference(ForegroundProperty,"AccentBrush");}
            AutomationProperties.SetName(b,(chosen?"Selected filter ":"Show ")+text);b.Click+=(_,_)=>{_filter=key;RenderTools();ToolScroll.ScrollToTop();};FilterBar.Children.Add(b);
        }
        ArrangeHome();
    }
    private void RenderTools()
    {
        if(!_ready)return;
        RenderFilters();
        var list=PreviewPolicy.Search(SearchBox.Text).ToList();
        if(_filter=="fav")list=list.Where(t=>_prefs.Favorites.Contains(t.Id)).ToList();
        else if(_filter=="recent")list=_prefs.Recent.Select(id=>list.FirstOrDefault(t=>t.Id==id)).OfType<Tool>().ToList();
        else if(_filter!="all")list=list.Where(t=>t.Category==_filter).ToList();
        ToolHost.Children.Clear();EmptyText.Visibility=list.Count==0?Visibility.Visible:Visibility.Collapsed;_shown=list.Count;
        if(_filter=="recent"){ToolHost.Children.Add(Cards(list));return;}
        foreach(var group in list.GroupBy(t=>t.Category)){
            var head=Label(group.Key,17,true);head.Margin=new Thickness(6,14,4,4);AutomationProperties.SetHeadingLevel(head,AutomationHeadingLevel.Level2);ToolHost.Children.Add(head);ToolHost.Children.Add(Cards(group));
        }
    }
    private UniformGrid Cards(IEnumerable<Tool> tools){
        var grid=new UniformGrid{Columns=ToolColumns()};
        foreach(var tool in tools){
            var card=new Grid{Margin=new Thickness(4),MinHeight=96};card.ColumnDefinitions.Add(new ColumnDefinition());card.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto});
            var words=new StackPanel();var title=Label(tool.Name,17,true);title.Margin=new Thickness(0,0,0,4);words.Children.Add(title);words.Children.Add(Label(tool.Description,13,false,"MutedBrush"));
            if(NeedsSignIn(tool)&&_username==null){var tag=Label("Sign in needed",12,true,"AccentBrush");tag.Margin=new Thickness(0,5,0,0);words.Children.Add(tag);}
            var open=new Button{Content=words,HorizontalContentAlignment=HorizontalAlignment.Stretch,Margin=new Thickness(0,0,4,0),Padding=new Thickness(14,12,14,12)};AutomationProperties.SetName(open,"Open "+tool.Name);open.Click+=async (_,_)=>await LaunchAsync(tool);
            var isFav=_prefs.Favorites.Contains(tool.Id);var fav=new Button{Content=isFav?"★":"☆",Width=48,FontSize=22,VerticalAlignment=VerticalAlignment.Top,Margin=new Thickness(0),Padding=new Thickness(4)};AutomationProperties.SetName(fav,(isFav?"Remove favourite ":"Add favourite ")+tool.Name);fav.Click+=(_,_)=>{if(!_prefs.Favorites.Remove(tool.Id))_prefs.Favorites.Add(tool.Id);SavePrefs();RenderTools();};
            card.Children.Add(open);Grid.SetColumn(fav,1);card.Children.Add(fav);grid.Children.Add(card);
        }
        return grid;
    }
    private static bool NeedsSignIn(Tool t)=>t.Page=="calculators.html"||PreviewPolicy.OnlineTools.Contains(t);
    private Task LaunchAsync(Tool tool)=>PreviewPolicy.OnlineTools.Contains(tool)?OpenOnlineAsync("/"+tool.Route,tool):OpenToolAsync(tool);
    private void ShowPane(UIElement pane){foreach(var p in new UIElement[]{HomePane,WorksheetPane,OnlinePane})p.Visibility=ReferenceEquals(p,pane)?Visibility.Visible:Visibility.Collapsed;}
    private void ShowHome(){++_epoch;_active=null;ShowPane(HomePane);StatusText.Text="Local tools work offline. Results still need qualified review.";RenderTools();}
    private void HomeClicked(object s,RoutedEventArgs e)=>ShowHome();
    private void AboutClicked(object s,RoutedEventArgs e)=>MessageBox.Show(this,"Electrical Workbench for Windows, C# preview "+InstalledPreviewVersion+".\n\nThe calculators are the same worksheets as the web app. Local tools and records work offline. Sign in to use the CEC calculators and online tools, and to sync records with your account.\n\nThis is an unsigned preview, installed separately from the JavaFX app. Results are planning aids: check them against the current CEC/OESC, equipment markings and your inspection authority.","About",MessageBoxButton.OK,MessageBoxImage.Information);
    private async void ThemeClicked(object s,RoutedEventArgs e){_prefs.Dark=!_prefs.Dark;ApplyTheme();SavePrefs();await ApplyWorksheetThemeAsync();}
    private void ApplyTheme(){
        var c=_prefs.Dark?new[]{"#0D1A28","#182C40","#F4F8FF","#C3D3E2","#648299","#70C9E2"}:new[]{"#EEF3F8","#FFFFFF","#142438","#52677B","#CCD9E4","#126C85"};
        var names=new[]{"BackgroundBrush","SurfaceBrush","TextBrush","MutedBrush","BorderBrush","AccentBrush"};for(int i=0;i<names.Length;i++)Application.Current.Resources[names[i]]=new SolidColorBrush((Color)ColorConverter.ConvertFromString(c[i]));
        ThemeButton.Content=_prefs.Dark?"◐  Light theme":"◐  Dark theme";
    }
    private async Task ApplyWorksheetThemeAsync(){try{if(Worksheet.CoreWebView2!=null&&_active!=null&&PreviewPolicy.NavigationAllowed(Worksheet.CoreWebView2.Source))await Worksheet.CoreWebView2.ExecuteScriptAsync(_prefs.Dark?"window.EWBTheme?.set('midnight')":"window.EWBTheme?.set('daylight')");}catch{/* theme fallback remains worksheet-local */}}
    private async Task InitializeWorksheetAsync(){
        if(!Directory.Exists(_assets) || PreviewPolicy.Assets.Any(n=>!File.Exists(Path.Combine(_assets,n))))throw new IOException("A required preview worksheet file is missing.");
        // Fail closed if packaging accidentally adds anything beyond the explicitly reviewed files.
        var actual=Directory.GetFiles(_assets).Select(Path.GetFileName).ToHashSet(StringComparer.Ordinal);if(!actual.SetEquals(PreviewPolicy.Assets)||Directory.GetDirectories(_assets).Length!=0)throw new IOException("Preview asset manifest mismatch.");
        var environment=await CoreWebView2Environment.CreateAsync(userDataFolder:Path.Combine(_data,"webview"));
        await Worksheet.EnsureCoreWebView2Async(environment);
        var web=Worksheet.CoreWebView2;
        web.Settings.AreHostObjectsAllowed=false;web.Settings.IsWebMessageEnabled=false;web.Settings.AreDevToolsEnabled=false;web.Settings.AreDefaultContextMenusEnabled=false;web.Settings.IsPasswordAutosaveEnabled=false;web.Settings.IsGeneralAutofillEnabled=false;
        // Pages are answered here rather than through SetVirtualHostNameToFolderMapping: a folder mapping handles the
        // whole host itself, so /api/ requests would get "not found" and never reach AnswerAccountRequestAsync.
        var files=PreviewPolicy.Assets.ToDictionary(n=>n,n=>File.ReadAllBytes(Path.Combine(_assets,n)),StringComparer.Ordinal);
        web.NavigationStarting+=(_,e)=>{if(PreviewPolicy.IsLauncherRequest(e.Uri)){e.Cancel=true;ShowHome();return;}
            if(OnlineReady&&PreviewPolicy.IsSignInRequest(e.Uri)){e.Cancel=true;var back=_active;if(back==null)return;_active=null; // worksheets can redirect twice for one 401; open sign-in once
                Dispatcher.BeginInvoke(async()=>{_username=null;AccountChanged();_returnTool=back;await OpenOnlineAsync("/",null);});return;}
            if(OnlineReady&&OnlinePolicy.OnlinePathFor(e.Uri) is { } online){e.Cancel=true;Dispatcher.BeginInvoke(async()=>await OpenOnlineAsync(online,null));return;}
            if(!PreviewPolicy.NavigationAllowed(e.Uri)){e.Cancel=true;_lastBlockedNavigation=e.Uri;if(e.IsUserInitiated)OpenExternal(e.Uri);}};
        web.FrameNavigationStarting+=(_,e)=>{e.Cancel=!PreviewPolicy.FrameAllowed(e.Uri);};
        web.NewWindowRequested+=(_,e)=>{e.Handled=true;if(e.IsUserInitiated)OpenExternal(e.Uri);};
        web.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny;
        web.DownloadStarting+=SaveDownload;
        web.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
        web.WebResourceRequested+=(_,e)=>{
            if(PreviewPolicy.ResourceAllowed(e.Request.Uri,e.Request.Method)&&PreviewPolicy.AssetName(e.Request.Uri) is { } file){
                var type=Path.GetExtension(file) switch{".html"=>"text/html",".js"=>"text/javascript",_=>"text/css"};
                e.Response=environment.CreateWebResourceResponse(new MemoryStream(files[file],false),200,"OK","Content-Type: "+type+"; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");return;
            }
            if(PreviewPolicy.IsAccountRequest(e.Request.Uri)){_=AnswerAccountRequestAsync(environment,e);return;}
            if(Uri.TryCreate(e.Request.Uri,UriKind.Absolute,out var blocked) && (blocked.Scheme is "https" or "http"))_blockedResourceOrigins.Add(blocked.GetLeftPart(UriPartial.Authority));
            e.Response=environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes("{\"error\":\"Not available\"}")),403,"Forbidden","Content-Type: application/json\r\nCache-Control: no-store");
        };
        // Set the existing Workbench large-touch-target preference on first use only.
        await web.AddScriptToExecuteOnDocumentCreatedAsync("if (location.origin === 'https://ewb-preview.invalid') { try { if (localStorage.getItem('ewb.touchTargets.v1') === null) localStorage.setItem('ewb.touchTargets.v1','1'); } catch {} }");
        web.NavigationCompleted+=async (_,e)=>{if(e.IsSuccess)_navigated=true;if(_active==null||e.WebErrorStatus==CoreWebView2WebErrorStatus.OperationCanceled)return;if(!e.IsSuccess){StatusText.Text="Local worksheet could not be loaded: "+e.WebErrorStatus;return;}var current=PreviewPolicy.ToolFor(web.Source);if(current!=null){OnlineVersionButton.Visibility=current.IsDesktopPage?Visibility.Collapsed:Visibility.Visible;_active=current;WorksheetTitle.Text=current.Name;_prefs.Remember(current.Id);SavePrefs();StatusText.Text=NeedsSignIn(current)?"Uses the portal calculators. Check results against the current Code.":"Works offline. Check results against the current Code and equipment markings.";await ApplyWorksheetThemeAsync();}};
    }
    private async Task OpenToolAsync(Tool tool){
        int epoch=++_epoch;_active=tool;ShowPane(WorksheetPane);OnlineVersionButton.Visibility=tool.IsDesktopPage?Visibility.Collapsed:Visibility.Visible;WorksheetTitle.Text=tool.Name;StatusText.Text="Opening local worksheet…";
        try { _initialize??=InitializeWorksheetAsync();await _initialize;if(epoch!=_epoch)return;_navigated=false;
            // Tools that share a page differ only by fragment, which alone does not reload it.
            if(PreviewPolicy.ToolFor(Worksheet.CoreWebView2.Source) is { } now&&now.Page==tool.Page&&now.Query==tool.Query)await Worksheet.CoreWebView2.ExecuteScriptAsync("history.replaceState(null,'',"+JsonSerializer.Serialize("/"+tool.Route)+");location.reload()");
            else Worksheet.CoreWebView2.Navigate(PreviewPolicy.Origin+"/"+tool.Route); }
        catch(Exception ex){if(epoch==_epoch){StatusText.Text="WebView2 preview unavailable: "+ex.Message;if(_isSmoke)throw;MessageBox.Show(this,"The isolated worksheet could not initialize. Confirm Microsoft Edge WebView2 Runtime and all preview files are installed.\n\n"+ex.Message,"Worksheet unavailable",MessageBoxButton.OK,MessageBoxImage.Warning);}}
    }
    private async Task<string> WaitPageAsync(Tool tool){
        var deadline=DateTime.UtcNow.AddSeconds(25);
        while(DateTime.UtcNow<deadline){
            await Task.Delay(180);
            if(Worksheet.CoreWebView2 is not { } w||!_navigated||PreviewPolicy.ToolFor(w.Source) is not { } at||at.Page!=tool.Page||at.Query!=tool.Query)continue;
            var result=await w.ExecuteScriptAsync("JSON.stringify({ready:document.readyState,title:document.title,body:!!document.body,path:location.pathname,search:location.search,visual:document.querySelector('#circuitVisual')?.contentDocument?.title||''})");
            var json=JsonSerializer.Deserialize<string>(result);if(json==null)continue;
            using var parsed=JsonDocument.Parse(json);var root=parsed.RootElement;
            if(root.GetProperty("ready").GetString()=="complete"&&root.GetProperty("path").GetString()=="/"+tool.Page&&root.GetProperty("search").GetString()==tool.Query&&root.GetProperty("body").GetBoolean()&&!string.IsNullOrWhiteSpace(root.GetProperty("title").GetString())){if(tool.Page=="circuit-sizing.html"&&string.IsNullOrWhiteSpace(root.GetProperty("visual").GetString()))continue;return root.GetProperty("title").GetString()!;}
        }throw new TimeoutException("Worksheet was not ready: "+tool.Route);
    }
    public async Task<object> RunSmokeAsync(){
        var results=new List<object>();
        foreach(var tool in PreviewPolicy.Tools.Where(t=>t.Page!="calculators.html")){await OpenToolAsync(tool);string title=await WaitPageAsync(tool);results.Add(new{tool.Id,tool.Route,title});}
        var soil=PreviewPolicy.Tools.Single(t=>t.Id=="calc-soil-resistivity");await OpenToolAsync(soil);await WaitPageAsync(soil);
        var soilResult=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('a').value='2';document.getElementById('b').value='5';document.getElementById('depth').value='';document.getElementById('calc').click();document.getElementById('single').textContent");
        if(!(JsonSerializer.Deserialize<string>(soilResult)??"").Contains("62.83"))throw new Exception("Soil worksheet arithmetic did not match fixture: "+soilResult);
        var rack=PreviewPolicy.Tools.Single(t=>t.Id=="strut-rack");await OpenToolAsync(rack);await WaitPageAsync(rack);
        var rackResult=await Worksheet.CoreWebView2.ExecuteScriptAsync("JSON.stringify({status:document.getElementById('status').textContent,cuts:document.querySelectorAll('#cutBody tr').length,hardware:document.querySelectorAll('#hardwareBody tr').length,canvas:document.getElementById('rackCanvas').width>0,summary:document.getElementById('cutSummary').textContent})");
        using(var rackJson=JsonDocument.Parse(JsonSerializer.Deserialize<string>(rackResult)!)){var rr=rackJson.RootElement;if(!rr.GetProperty("status").GetString()!.StartsWith("Preview updated")||rr.GetProperty("cuts").GetInt32()<1||rr.GetProperty("hardware").GetInt32()<1||!rr.GetProperty("canvas").GetBoolean()||!rr.GetProperty("summary").GetString()!.Contains("Total channel required"))throw new Exception("Strut worksheet fixture incomplete: "+rackResult);}
        var torque=PreviewPolicy.Tools.Single(t=>t.Id=="termination-torque");await OpenToolAsync(torque);await WaitPageAsync(torque);
        var torqueResult=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.querySelector('[name=torque]').value='10';document.getElementById('torque-form').requestSubmit();document.getElementById('torque-result').textContent");
        if(!(JsonSerializer.Deserialize<string>(torqueResult)??"").Contains("10 N·m"))throw new Exception("Torque conversion fixture did not calculate: "+torqueResult);
        var burial=PreviewPolicy.Tools.Single(t=>t.Id=="burial-depth");await OpenToolAsync(burial);await WaitPageAsync(burial);
        var burialResult=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('diameter').value='63';document.getElementById('bedding').value='75';document.getElementById('diameter').dispatchEvent(new Event('input'));JSON.stringify({cover:parseInt(document.getElementById('requiredCover').textContent),bottom:parseInt(document.getElementById('trenchBottom').textContent),alerts:document.querySelectorAll('#alerts li').length})");
        using(var burialJson=JsonDocument.Parse(JsonSerializer.Deserialize<string>(burialResult)!)){var br=burialJson.RootElement;if(br.GetProperty("bottom").GetInt32()-br.GetProperty("cover").GetInt32()!=138||br.GetProperty("alerts").GetInt32()<1)throw new Exception("Burial worksheet geometry and warnings missing: "+burialResult);}
        var mast=PreviewPolicy.Tools.Single(t=>t.Id=="service-mast");await OpenToolAsync(mast);await WaitPageAsync(mast);
        var mastResult=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.querySelector('[name=span]').value='25';document.getElementById('mast').requestSubmit();JSON.stringify({result:document.getElementById('mast-result').textContent,visible:!document.getElementById('mast-visual').hidden,marks:document.querySelectorAll('#mast-drawing line').length,materials:document.querySelectorAll('#mast-materials tr').length})");
        using(var mastJson=JsonDocument.Parse(JsonSerializer.Deserialize<string>(mastResult)!)){var mr=mastJson.RootElement;var description=mr.GetProperty("result").GetString()!;if(!description.Contains("Vertical raceway route estimate: 2.9 m")||!description.Contains("Weather-loaded tension is unknown")||!mr.GetProperty("visible").GetBoolean()||mr.GetProperty("marks").GetInt32()<1||mr.GetProperty("materials").GetInt32()<2)throw new Exception("Mast geometry, schematic or warnings missing: "+mastResult);}
        var mastStale=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.querySelector('[name=span]').value='26';document.querySelector('[name=span]').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('mast-visual').hidden && document.getElementById('mast-result').textContent.includes('Recalculate')");
        if(mastStale!="true")throw new Exception("Mast result did not invalidate after input change.");
        var overhead=PreviewPolicy.Tools.Single(t=>t.Id=="overhead-line-layout");await OpenToolAsync(overhead);await WaitPageAsync(overhead);
        var overheadResult=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.querySelector('[name=by]').value='0';document.getElementById('layout').requestSubmit();JSON.stringify({result:document.getElementById('layout-result').textContent,visible:!document.getElementById('pole-plan').hasAttribute('hidden'),route:document.getElementById('pole-route').getAttribute('points')})");
        using(var overheadJson=JsonDocument.Parse(JsonSerializer.Deserialize<string>(overheadResult)!)){var overheadRoot=overheadJson.RootElement;var description=overheadRoot.GetProperty("result").GetString()!;if(!description.Contains("Horizontal spans: 30.00 m / 33.54 m")||!description.Contains("Straight-line guy length: 10.00 m")||!overheadRoot.GetProperty("visible").GetBoolean()||string.IsNullOrEmpty(overheadRoot.GetProperty("route").GetString()))throw new Exception("Overhead geometry or plan missing: "+overheadResult);}
        var overheadStale=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.querySelector('[name=rise]').value='9';document.querySelector('[name=rise]').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('pole-plan').hasAttribute('hidden') && !document.getElementById('layout-result').textContent");
        if(overheadStale!="true")throw new Exception("Overhead plan did not invalidate after input change.");
        // Existing worksheet formulas, checked against independently worked arithmetic. Not code verification.
        var guidedFixtures=new (string Id,string Script,string[] Expected)[]{
            ("calc-transformer","document.querySelector('#xfmr .fields ~ .btn').click();document.getElementById('o_xfmr').textContent",new[]{"72.17","208.18"}),
            ("calc-service","document.querySelector('#service .fields ~ .btn').click();document.getElementById('o_service').textContent",new[]{"96.23"}),
            ("calc-grounding","document.getElementById('g_sel').value='10';document.querySelector('#ground .fields ~ .btn').click();document.getElementById('o_ground').textContent",new[]{"DOES NOT PASS"}),
            ("calc-neutral","document.querySelector('#neutral .fields ~ .btn').click();document.getElementById('o_neutral').textContent",new[]{"43.30"}),
            ("calc-refrigeration","document.querySelector('#refrig .fields ~ .btn').click();document.getElementById('o_refrig').textContent",new[]{"53.00"}),
            ("calc-firepump","document.querySelector('#firepump .fields ~ .btn').click();document.getElementById('o_firepump').textContent",new[]{"125.00"}),
            ("calc-firealarm","document.querySelector('#firealarm .fields ~ .btn').click();document.getElementById('o_firealarm').textContent",new[]{"6.15","13.14"})
        };
        foreach(var fixture in guidedFixtures){
            var guided=PreviewPolicy.Tools.Single(t=>t.Id==fixture.Id);await OpenToolAsync(guided);await WaitPageAsync(guided);
            var section=guided.Query["?tool=".Length..];
            if(await Worksheet.CoreWebView2.ExecuteScriptAsync("document.querySelector('.module.active')?.id==='"+section+"'")!="true")throw new Exception("Wrong guided worksheet opened: "+fixture.Id);
            var guidedText=JsonSerializer.Deserialize<string>(await Worksheet.CoreWebView2.ExecuteScriptAsync(fixture.Script))??"";
            if(fixture.Expected.Any(v=>!guidedText.Contains(v)))throw new Exception("Guided worksheet fixture mismatch: "+fixture.Id+" "+guidedText);
        }
        Worksheet.CoreWebView2.Navigate(PreviewPolicy.Origin+"/start.html?category=calculations");await Task.Delay(500);
        if(HomePane.Visibility!=Visibility.Visible||PreviewPolicy.AssetName(Worksheet.CoreWebView2.Source)!="guided-calculators.html")throw new Exception("All tools did not return to the native launcher.");
        // Tools that share one page must each open their own section.
        foreach(var (id,script) in new[]{("quote","document.querySelector('#view-quote.active')!==null"),("motor-control","document.querySelector('#view-controls.active')!==null"),("full-path-voltage-drop","!document.querySelector('#drop').hidden"),("standby-generator","!document.querySelector('#generator').hidden")}){
            var shared=PreviewPolicy.Tools.Single(t=>t.Id==id);await OpenToolAsync(shared);await WaitPageAsync(shared);if(await Worksheet.CoreWebView2.ExecuteScriptAsync(script)!="true")throw new Exception("Shared page opened the wrong tool: "+id);
        }
        var career=PreviewPolicy.Tools.Single(t=>t.Id=="trade-career");await OpenToolAsync(career);await WaitPageAsync(career);
        var hours=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('hrs').value='7.5';document.getElementById('hSave').click();document.getElementById('tot').textContent");
        if(!(JsonSerializer.Deserialize<string>(hours)??"").StartsWith("7.5"))throw new Exception("Trade hours did not save: "+hours);
        _smokeSave=Path.Combine(_data,"hours.csv");await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('hCsv').click()");
        for(int i=0;i<50&&!(File.Exists(_smokeSave)&&new FileInfo(_smokeSave).Length>0);i++)await Task.Delay(100);
        if(!File.Exists(_smokeSave)||!File.ReadAllText(_smokeSave).Contains("\"7.5\""))throw new Exception("CSV export was not saved.");
        await OpenToolAsync(career);await WaitPageAsync(career);if(!(await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('tot').textContent")).Contains("7.5"))throw new Exception("Saved hours were lost after reopening.");
        var study=PreviewPolicy.Tools.Single(t=>t.Id=="study-centre");await OpenToolAsync(study);await WaitPageAsync(study);
        var bank=await Worksheet.CoreWebView2.ExecuteScriptAsync("window.EWBQuestionBank.length===165&&document.querySelectorAll('#dq input').length>=3");if(bank!="true")throw new Exception("Study bank did not load.");
        var transformer=PreviewPolicy.Tools.Single(t=>t.Id=="transformer-from-loads");await OpenToolAsync(transformer);await WaitPageAsync(transformer);
        var sized=JsonSerializer.Deserialize<string>(await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('tCalc').click();document.getElementById('tOut').textContent"))??"";
        if(!sized.Contains("With 20% spare: 50.15 kVA")||!sized.Contains("Next common size: 75 kVA"))throw new Exception("Transformer sizing fixture mismatch: "+sized);
        var pdf=Path.Combine(_data,"smoke.pdf");if(!await Worksheet.CoreWebView2.PrintToPdfAsync(pdf)||new FileInfo(pdf).Length<1000)throw new Exception("PDF export failed.");
        var calc=PreviewPolicy.Tools[0];await OpenToolAsync(calc);await WaitPageAsync(calc);
        string result=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('expr').value='(120 + 24) / 3'; [...document.querySelectorAll('#keys button')].find(b=>b.textContent==='=').click(); document.getElementById('result').textContent.trim()");
        if(JsonSerializer.Deserialize<string>(result)!="48")throw new Exception("Existing calculator did not produce 48: "+result);
        Worksheet.CoreWebView2.Navigate("https://example.invalid/");await Task.Delay(500);if(_lastBlockedNavigation!="https://example.invalid/"||PreviewPolicy.AssetName(Worksheet.CoreWebView2.Source)!=calc.Page)throw new Exception("Unexpected external navigation.");
        // Block a synthetic cross-origin request before transport; it must not change the current page.
        string blocked=await Worksheet.CoreWebView2.ExecuteScriptAsync("(async()=>{try { await fetch('https://example.invalid/no-network'); return 'fulfilled'; } catch { return 'blocked'; }})()");
        // ExecuteScriptAsync does not await unresolved promises in all runtime versions;
        // check the observed WebResourceRequested event instead.
        await Task.Delay(500);if(!_blockedResourceOrigins.Contains("https://example.invalid"))throw new Exception("External resource filter was not exercised: "+blocked);
        await SmokeOnlineAsync();
        ShowHome();SearchBox.Text="conduit";if(_shown<2)throw new Exception("Search did not find conduit tools.");SearchBox.Text="";
        if (UpdateStatus.Text != "Update networking disabled during smoke tests.") throw new Exception("Smoke updater was not disabled.");
        return new{passed=true,updaterNetworkDisabled=true,renderer=Worksheet.CoreWebView2.Environment.BrowserVersionString,worksheets=results,arithmetic="48",soilFixture="62.83 ohm-m",strutFixtureCutHardwareCanvas=true,torqueFixture=true,burialGeometryFixture=true,mastGeometryAndInvalidationFixture=true,overheadGeometryAndInvalidationFixture=true,guidedWorksheetFixtures=guidedFixtures.Length,launcherReturnFixture=true,sharedPageFixtures=4,recordsAndCsvFixture=true,studyBankFixture=true,pdfFixture=true,signInSyncAndAccountSeparationFixture=true,designDeskFixture=true,localTools=PreviewPolicy.Tools.Count,onlineTools=PreviewPolicy.OnlineTools.Count,externalNavigationBlocked=true,externalResourceBlocked=true,assetCount=PreviewPolicy.Assets.Count,limits="Windows CI smoke, not physical tablet verification"};
    }
}
