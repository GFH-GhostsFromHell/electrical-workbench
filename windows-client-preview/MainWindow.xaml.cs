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
    private readonly UsageReports _usage=new();
    private string? _lastBlockedNavigation;
    private readonly HashSet<string> _blockedResourceOrigins = new(StringComparer.Ordinal);
    public MainWindow(bool smoke = false)
    {
        _isSmoke=smoke;
        _data = smoke ? Path.Combine(Path.GetTempPath(),"EwbPreviewSmoke",Guid.NewGuid().ToString("N")) : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GFH","ElectricalWorkbench.WindowsPreview");
        _prefsFile=Path.Combine(_data,"shortcuts.json");_prefs=LocalPreferences.Load(_prefsFile);_assets=Path.Combine(AppContext.BaseDirectory,"Assets");
        InitializeComponent();
        _ready=true;InitializeWindow();BuildShell();AccountChanged();
        Closed += (_,_)=>{_stop.Cancel();Worksheet.Dispose();Online.Dispose();_gateway?.Dispose();_usage.Dispose();};
        InitializeUpdates();
        if(!smoke)Loaded+=async(_,_)=>await RestoreSignInAsync();
    }
    private void SavePrefs(){if(!_prefs.Save(_prefsFile))StatusText.Text="Could not save local preview preferences.";}
    private void WindowSized(object s,SizeChangedEventArgs e){if(!_ready)return;Arrange();if(_shape!=Shape())Reflow();}
    private void SearchChanged(object s,TextChangedEventArgs e){if(!_ready||Locked)return;if(ToolsPane.Visibility==Visibility.Visible)RenderTools();else if(SearchBox.Text.Trim().Length>0&&SearchBox.IsKeyboardFocusWithin||_isSmoke&&SearchBox.Text.Length>0)ShowTools("all",SearchBox.Text);}
    private static TextBlock Label(string text,double size=15,bool bold=false,string? brush=null){var b=new TextBlock{Text=text,FontSize=size,FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,TextWrapping=TextWrapping.Wrap};if(brush!=null)b.SetResourceReference(TextBlock.ForegroundProperty,brush);return b;}
    private (int,bool,int) _shape;
    private int ToolColumns()=>Columns(RoomWidth);
    private void RenderFilters(){
        FilterBar.Children.Clear();
        foreach(var (key,text) in new[]{("all","All tools"),("fav","★ Favourites"),("recent","Recent")}.Concat(PreviewPolicy.AllTools.Select(t=>t.Category).Distinct().Select(c=>(c,c)))){
            var chosen=_filter==key;var b=new Button{Content=text,Style=(Style)FindResource("Chip")};if(chosen){b.SetResourceReference(BackgroundProperty,"AccentBrush");b.SetResourceReference(BorderBrushProperty,"AccentBrush");b.SetResourceReference(ForegroundProperty,"OnAccentBrush");}
            AutomationProperties.SetName(b,(chosen?"Selected filter ":"Show ")+text);b.Click+=(_,_)=>{_filter=key;RenderTools();ToolScroll.ScrollToTop();};FilterBar.Children.Add(b);
        }
    }
    private void RenderTools()
    {
        if(!_ready)return;
        RenderFilters();
        var list=PreviewPolicy.Search(SearchBox.Text).Where(t=>_access.Offers(t.Id)).ToList();
        if(_filter=="fav")list=list.Where(t=>_prefs.Favorites.Contains(t.Id)).ToList();
        else if(_filter=="recent")list=_prefs.Recent.Select(id=>list.FirstOrDefault(t=>t.Id==id)).OfType<Tool>().ToList();
        else if(_filter!="all")list=list.Where(t=>t.Category==_filter).ToList();
        ToolHost.Children.Clear();EmptyText.Visibility=list.Count==0?Visibility.Visible:Visibility.Collapsed;_shown=list.Count;CountText.Text=list.Count+" of "+PreviewPolicy.AllTools.Count(t=>_access.Offers(t.Id))+" tools shown";
        if(list.Count>0)ToolHost.Children.Add(Cards(list,ToolColumns()));
    }
    private UniformGrid Cards(IEnumerable<Tool> tools,int columns){
        var grid=new UniformGrid{Columns=columns,Margin=new Thickness(-4,0,-4,0)};
        foreach(var tool in tools){
            var card=new Grid();var row=new DockPanel{Margin=new Thickness(0,0,34,0)};
            var icon=Chip(Icons.For(tool),40,24);icon.VerticalAlignment=VerticalAlignment.Top;row.Children.Add(icon);
            var words=new StackPanel();var kind=Label(tool.Category,12,false,"MutedBrush");words.Children.Add(kind);
            var title=Label(tool.Name,15.5,true);title.Margin=new Thickness(0,0,0,2);words.Children.Add(title);var about=Label(tool.Description,13,false,"MutedBrush");words.Children.Add(about);row.Children.Add(words);
            var open=new Button{Content=row,Style=(Style)FindResource("Tile"),MinHeight=96,Margin=new Thickness(4),Padding=new Thickness(13,11,12,10),VerticalContentAlignment=VerticalAlignment.Top,FontWeight=FontWeights.Normal};AutomationProperties.SetName(open,"Open "+tool.Name);open.Click+=async (_,_)=>await LaunchAsync(tool);
            var isFav=_prefs.Favorites.Contains(tool.Id);var fav=new Button{Content=Icons.Draw("star",20,isFav?"AccentBrush":"MutedBrush",isFav),BorderThickness=new Thickness(0),Background=Brushes.Transparent,HorizontalAlignment=HorizontalAlignment.Right,VerticalAlignment=VerticalAlignment.Top,Margin=new Thickness(0,6,6,0),Padding=new Thickness(0),ToolTip=isFav?"Remove favourite":"Add favourite"};AutomationProperties.SetName(fav,(isFav?"Remove favourite ":"Add favourite ")+tool.Name);
            fav.Click+=(_,_)=>{if(!_prefs.Favorites.Remove(tool.Id))_prefs.Favorites.Insert(0,tool.Id);SavePrefs();if(HomePane.Visibility==Visibility.Visible)RenderHome();else RenderTools();};
            card.Children.Add(open);card.Children.Add(fav);grid.Children.Add(card);
        }
        return grid;
    }
    private static bool NeedsSignIn(Tool t)=>PreviewPolicy.OnlineTools.Contains(t);
    private Task LaunchAsync(Tool tool){if(!_isSmoke&&!Locked)_=_usage.ToolOpenedAsync(_prefs,InstalledPreviewVersion.ToString(),tool.Id);return StartToolAsync(tool);}
    private Task StartToolAsync(Tool tool)=>PreviewPolicy.OnlineTools.Contains(tool)?OpenOnlineAsync("/"+tool.Route,tool):OpenToolAsync(tool);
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
        web.NavigationStarting+=(_,e)=>{if(PreviewPolicy.IsLauncherRequest(e.Uri)){e.Cancel=true;ReturnToTools();return;}
            if(OnlinePolicy.OnlinePathFor(e.Uri) is "/portal.html"){e.Cancel=true;ShowHome();return;} // a worksheet's own Home link
            if(OnlineReady&&PreviewPolicy.IsSignInRequest(e.Uri)){e.Cancel=true;var back=_active;if(back==null)return;_active=null; // worksheets can redirect twice for one 401; open sign-in once
                Dispatcher.BeginInvoke(()=>{if(_username!=null)SetUser(null);ShowSignIn("Sign in to use "+back.Name+".",back,null);});return;}
            if(OnlineReady&&OnlinePolicy.OnlinePathFor(e.Uri) is { } online){e.Cancel=true;Dispatcher.BeginInvoke(async()=>await OpenOnlineAsync(online,null));return;}
            if(!PreviewPolicy.NavigationAllowed(e.Uri)){e.Cancel=true;_lastBlockedNavigation=e.Uri;if(e.IsUserInitiated)OpenExternal(e.Uri);}};
        web.FrameNavigationStarting+=(_,e)=>{e.Cancel=!PreviewPolicy.FrameAllowed(e.Uri);};
        web.NewWindowRequested+=(_,e)=>{e.Handled=true;if(e.IsUserInitiated)OpenExternal(e.Uri);};
        web.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny;
        web.DownloadStarting+=SaveDownload;
        web.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
        web.WebResourceRequested+=(_,e)=>{
            if(PreviewPolicy.ResourceAllowed(e.Request.Uri,e.Request.Method)&&PreviewPolicy.AssetName(e.Request.Uri) is { } file){
                if(PreviewPolicy.IsRouteFile(file)&&!PreviewPolicy.RoutesOpen(_profile)){e.Response=environment.CreateWebResourceResponse(new MemoryStream(),403,"Forbidden","Cache-Control: no-store");return;}
                var type=Path.GetExtension(file) switch{".html"=>"text/html",".js"=>"text/javascript",_=>"text/css"};
                e.Response=environment.CreateWebResourceResponse(new MemoryStream(files[file],false),200,"OK","Content-Type: "+type+"; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");return;
            }
            if(PreviewPolicy.IsAccountRequest(e.Request.Uri)){_=AnswerAccountRequestAsync(environment,e);return;}
            if(Uri.TryCreate(e.Request.Uri,UriKind.Absolute,out var blocked) && (blocked.Scheme is "https" or "http"))_blockedResourceOrigins.Add(blocked.GetLeftPart(UriPartial.Authority));
            e.Response=environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes("{\"error\":\"Not available\"}")),403,"Forbidden","Content-Type: application/json\r\nCache-Control: no-store");
        };
        await UseThemeScriptAsync(web,PreviewPolicy.Origin,true);
        web.ProcessFailed+=(_,e)=>{ErrorLog.Write("Worksheet process: "+e.ProcessFailedKind);StatusText.Text=e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited?"The worksheet view stopped. Close and reopen the app. Saved records are safe.":"The worksheet stopped and was reloaded.";if(e.ProcessFailedKind is CoreWebView2ProcessFailedKind.RenderProcessExited or CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)web.Reload();};
        web.NavigationCompleted+=async (_,e)=>{if(e.IsSuccess)_navigated=true;if(_active==null||e.WebErrorStatus==CoreWebView2WebErrorStatus.OperationCanceled)return;if(!e.IsSuccess){StatusText.Text="Local worksheet could not be loaded: "+e.WebErrorStatus;return;}var current=PreviewPolicy.ToolFor(web.Source);if(current!=null){OnlineVersionButton.Visibility=current.IsDesktopPage?Visibility.Collapsed:Visibility.Visible;_active=current;ShowTool(current);_prefs.Remember(current.Id);SavePrefs();StatusText.Text=NeedsSignIn(current)?"Some of these calculators need internet. Check results against the current Code.":"Works offline. Check results against the current Code and equipment markings.";}};
    }
    private void ShowTool(Tool tool)=>SetPage(Places.Any(p=>p.Key==tool.Id)?tool.Id:_place,tool.Name,tool.Description);
    private async Task OpenToolAsync(Tool tool){
        if(Locked){ShowSignIn("Sign in to use "+tool.Name+".",tool,null);return;}
        int epoch=++_epoch;_active=tool;ShowPane(WorksheetPane);OnlineVersionButton.Visibility=tool.IsDesktopPage?Visibility.Collapsed:Visibility.Visible;ShowTool(tool);StatusText.Text="Opening local worksheet…";
        try { _initialize??=InitializeWorksheetAsync();await _initialize;if(epoch!=_epoch)return;_navigated=false;
            // Tools that share a page differ only by fragment, which alone does not reload it.
            if(PreviewPolicy.ToolFor(Worksheet.CoreWebView2.Source) is { } now&&now.Page==tool.Page&&now.Query==tool.Query)await Worksheet.CoreWebView2.ExecuteScriptAsync("history.replaceState(null,'',"+JsonSerializer.Serialize("/"+tool.Route)+");location.reload()");
            else Worksheet.CoreWebView2.Navigate(PreviewPolicy.Origin+"/"+tool.Route); }
        catch(Exception ex){if(epoch==_epoch){StatusText.Text="The worksheet could not open.";if(_isSmoke)throw;_initialize=null;ErrorLog.Write(ex);MessageBox.Show(this,ex is WebView2RuntimeNotFoundException?"Worksheets need the free Microsoft Edge WebView2 Runtime. Install it from microsoft.com/edge/webview2, then open the tool again.":"The worksheet could not open. Try again, or reinstall the app if this keeps happening.\n\n"+ex.Message,"Worksheet unavailable",MessageBoxButton.OK,MessageBoxImage.Warning);}}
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
        // The app opens on sign-in, with nothing behind it, until an account is used.
        if(SignInPane.Visibility!=Visibility.Visible||Shell.Visibility==Visibility.Visible)throw new Exception("The app did not open on sign-in.");
        await OpenToolAsync(PreviewPolicy.Tools[0]);ShowTools();ShowSettings();ShowHome();if(SignInPane.Visibility!=Visibility.Visible||Shell.Visibility==Visibility.Visible)throw new Exception("A tool opened before sign-in.");
        _smokeOpen=true;SmokeUpdateNotice();SmokeIcons();
        var results=new List<object>();
        foreach(var tool in PreviewPolicy.Tools.Where(t=>t.Page!="calculators.html")){await OpenToolAsync(tool);string title=await WaitPageAsync(tool);results.Add(new{tool.Id,tool.Route,title});}
        var soil=PreviewPolicy.Tools.Single(t=>t.Id=="calc-soil-resistivity");await OpenToolAsync(soil);await WaitPageAsync(soil);
        var soilResult=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('a').value='2';document.getElementById('depth').value='';document.getElementById('b').value='5';document.getElementById('b').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('single').textContent");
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
            ("calc-service","(()=>{const set=(id,v)=>{const e=document.getElementById(id);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))},run=()=>{document.querySelector('#service .fields ~ .btn').click();return document.getElementById('o_service').textContent};set('s_occ','My own demand factors');set('s_va2','50000');const own=run();set('s_occ','Apartment / multi-suite');set('s_suites','Suites differ');set('sm_list','8, 10.5, 12');return own+run()})()",new[]{"144.34","24.03 kW","66.69 A"}),
            ("calc-neutral","document.querySelector('#neutral .fields ~ .btn').click();document.getElementById('o_neutral').textContent",new[]{"43.30"}),
            ("calc-firepump","document.querySelector('#firepump .fields ~ .btn').click();document.getElementById('o_firepump').textContent",new[]{"125.00"})
        };
        foreach(var fixture in guidedFixtures){
            var guided=PreviewPolicy.Tools.Single(t=>t.Id==fixture.Id);await OpenToolAsync(guided);await WaitPageAsync(guided);
            var section=guided.Query["?tool=".Length..];
            if(await Worksheet.CoreWebView2.ExecuteScriptAsync("document.querySelector('.module.active')?.id==='"+section+"'")!="true")throw new Exception("Wrong guided worksheet opened: "+fixture.Id);
            var guidedText=JsonSerializer.Deserialize<string>(await Worksheet.CoreWebView2.ExecuteScriptAsync(fixture.Script))??"";
            if(fixture.Expected.Any(v=>!guidedText.Contains(v)))throw new Exception("Guided worksheet fixture mismatch: "+fixture.Id+" "+guidedText);
            // Each result is also drawn as equipment, beside the inputs, using the same numbers.
            var drawn=await Worksheet.CoreWebView2.ExecuteScriptAsync("(()=>{const e=[...document.querySelectorAll('.ewb-visual')].find(v=>v.getClientRects().length);return !!e&&!e.matches('.is-waiting,.is-stale')&&e.querySelectorAll('svg rect,svg circle').length>5&&e.querySelectorAll('.ewb-visual-tiles b').length>1})()");
            if(drawn!="true")throw new Exception("Worksheet picture missing: "+fixture.Id);
        }
        // Fire alarm: the starting horn circuit works, and the page follows a change of job.
        var alarm=PreviewPolicy.Tools.Single(t=>t.Id=="calc-firealarm");await OpenToolAsync(alarm);await WaitPageAsync(alarm);
        if(await Worksheet.CoreWebView2.ExecuteScriptAsync("(()=>{const s=document.getElementById('task'),a=()=>document.getElementById('answer').textContent;s.value='horns';s.dispatchEvent(new Event('input',{bubbles:true}));const first=a();s.value='home';s.dispatchEvent(new Event('input',{bubbles:true}));return first.includes('at the farthest device')&&a().includes('3 alarms')&&!!document.querySelector('#picture svg')})()")!="true")throw new Exception("Fire alarm page did not answer.");
        // One page, two entries: buildings, and the substation tasks. Changing the task changes the picture.
        foreach(var (id,answer) in new[]{("calc-grounding","No. 6 AWG copper"),("substation-grounding","worst touch voltage")}){
            var grounding=PreviewPolicy.Tools.Single(t=>t.Id==id);await OpenToolAsync(grounding);await WaitPageAsync(grounding);
            if(await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('answer').textContent.includes('"+answer+"')&&!!document.querySelector('#picture svg .key')")!="true")throw new Exception("Grounding page did not open its task: "+id);
        }
        if(await Worksheet.CoreWebView2.ExecuteScriptAsync("(()=>{const t=document.getElementById('task');t.value='handle';t.dispatchEvent(new Event('input',{bubbles:true}));return document.getElementById('answer').textContent.includes('Mat meets the rule')&&document.querySelectorAll('#picture svg').length===2})()")!="true")throw new Exception("Switch handle and mat check failed.");
        await OpenToolAsync(PreviewPolicy.Tools.Single(t=>t.Id=="calc-transformer"));await WaitPageAsync(PreviewPolicy.Tools.Single(t=>t.Id=="calc-transformer"));
        Worksheet.CoreWebView2.Navigate(PreviewPolicy.Origin+"/start.html?category=calculations");await Task.Delay(500);
        if(ToolsPane.Visibility!=Visibility.Visible||PreviewPolicy.AssetName(Worksheet.CoreWebView2.Source)!="guided-calculators.html")throw new Exception("All tools did not return to the native launcher.");
        Worksheet.CoreWebView2.Navigate(PreviewPolicy.Origin+"/portal.html");await Task.Delay(500);if(HomePane.Visibility!=Visibility.Visible)throw new Exception("A worksheet Home link did not open the dashboard.");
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
        var sized=JsonSerializer.Deserialize<string>(await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('save').click();document.getElementById('math').textContent"))??"";
        if(!sized.Contains("With 20% spare: 50.15 kVA")||!sized.Contains("Next common size: 75 kVA"))throw new Exception("Transformer sizing fixture mismatch: "+sized);
        // The saved design must reach the report, from the same record store the design desk used.
        if(await Worksheet.CoreWebView2.ExecuteScriptAsync("JSON.parse(localStorage.getItem('ewb.records.v1.transformerDesigns')||'[]').length>0")!="true")throw new Exception("Transformer design was not saved.");
        var report=PreviewPolicy.Tools.Single(t=>t.Id=="calculation-report");await OpenToolAsync(report);await WaitPageAsync(report);
        for(int i=0;i<50&&await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('report').textContent.includes('Next common size: 75 kVA')")!="true";i++)await Task.Delay(100);
        if(await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('report').textContent.includes('Next common size: 75 kVA')")!="true")throw new Exception("Saved design is missing from the report.");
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
        await SmokePlanAsync();
        await SmokeOnlineAsync();
        ShowHome();SearchBox.Text="conduit";if(_shown<2)throw new Exception("Search did not find conduit tools.");
        // Back from a tool returns to the same search, type of work and place in the list.
        await OpenToolAsync(PreviewPolicy.Tools[0]);HomeClicked(this,new RoutedEventArgs());if(ToolsPane.Visibility!=Visibility.Visible||SearchBox.Text!="conduit"||_shown<2)throw new Exception("Back lost the search.");
        ShowTools(PreviewPolicy.Tools[0].Category);UpdateLayout();ToolScroll.ScrollToVerticalOffset(60);UpdateLayout();double wasAt=ToolScroll.VerticalOffset;await OpenToolAsync(PreviewPolicy.Tools[0]);ReturnToTools();UpdateLayout();
        if(_filter!=PreviewPolicy.Tools[0].Category||Math.Abs(ToolScroll.VerticalOffset-wasAt)>1)throw new Exception("Back lost the place in the list.");
        ShowTools("all","zzzz");UpdateLayout();if(!EmptyMark.IsVisible)throw new Exception("No drawing for an empty search.");ShowHome();var opened=PreviewPolicy.AllTools.First(t=>t.Id==_prefs.Recent[0]).Name;if(!((StackPanel)HomeHost.Children[0]).Children.OfType<UniformGrid>().First().Children.OfType<Grid>().Any(c=>c.Children.OfType<Button>().Any(b=>AutomationProperties.GetName(b)=="Open "+opened)))throw new Exception("Home does not offer the last tool.");
        string Words(DependencyObject o)=>(o is TextBlock b?b.Text+"\n":"")+string.Concat(Enumerable.Range(0,VisualTreeHelper.GetChildrenCount(o)).Select(i=>Words(VisualTreeHelper.GetChild(o,i))));
        foreach(var sky in new[]{"clear","cloudy","fog","rain","snow"}){_todaySky=new(sky,"Toronto: Test sky, −3 °C · Environment Canada",true);_todayNews="Test bulletin (December 1, 2026)";RenderHome();UpdateLayout();var home=Words(HomeHost);if(!home.Contains("Toronto: Test sky, −3 °C\nEnvironment Canada")||!home.Contains("Test bulletin"))throw new Exception("Home does not show today: "+sky);}
        _todaySky=null;_todayNews=null;RenderHome();UpdateLayout();if(Words(HomeHost).Contains("Environment Canada"))throw new Exception("Home kept old weather.");
SearchBox.Text="";
        if (UpdateStatus.Text != "Update networking disabled during smoke tests.") throw new Exception("Smoke updater was not disabled.");
        return new{passed=true,updaterNetworkDisabled=true,renderer=Worksheet.CoreWebView2.Environment.BrowserVersionString,worksheets=results,arithmetic="48",soilFixture="62.83 ohm-m",strutFixtureCutHardwareCanvas=true,torqueFixture=true,burialGeometryFixture=true,mastGeometryAndInvalidationFixture=true,overheadGeometryAndInvalidationFixture=true,guidedWorksheetFixtures=guidedFixtures.Length,launcherReturnFixture=true,sharedPageFixtures=4,recordsAndCsvFixture=true,studyBankFixture=true,pdfFixture=true,signInSyncAndAccountSeparationFixture=true,designDeskFixture=true,localTools=PreviewPolicy.Tools.Count,onlineTools=PreviewPolicy.OnlineTools.Count,externalNavigationBlocked=true,externalResourceBlocked=true,assetCount=PreviewPolicy.Assets.Count,limits="Windows CI smoke, not physical tablet verification"};
    }
}
