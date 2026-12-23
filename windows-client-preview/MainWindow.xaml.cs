using Microsoft.Web.WebView2.Core;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;

namespace Workbench.WindowsPreview;
public partial class MainWindow : Window
{
    private readonly string _data, _prefsFile, _assets;
    private readonly LocalPreferences _prefs;
    private string _filter = "all";
    private bool _ready;
    private int _epoch;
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
        DrawingPane.Content=new DrawingWorkspace();
        Closed += (_,_)=>Worksheet.Dispose();
        InitializeUpdates();
    }
    private void SavePrefs(){if(!_prefs.Save(_prefsFile))StatusText.Text="Could not save local preview preferences.";}
    private void WindowSized(object s,SizeChangedEventArgs e){if(_ready)ToolGrid.Columns=PreviewPolicy.Columns(ActualWidth-32);}
    private void SearchChanged(object s,TextChangedEventArgs e){if(_ready)RenderTools();}
    private void AllClicked(object s,RoutedEventArgs e){_filter="all";RenderTools();}
    private void FavClicked(object s,RoutedEventArgs e){_filter="fav";RenderTools();}
    private void RecentClicked(object s,RoutedEventArgs e){_filter="recent";RenderTools();}
    private static TextBlock Label(string text,double size=15,bool bold=false,string? brush=null){var b=new TextBlock{Text=text,FontSize=size,FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,TextWrapping=TextWrapping.Wrap};if(brush!=null)b.SetResourceReference(TextBlock.ForegroundProperty,brush);return b;}
    private void RenderTools()
    {
        if(!_ready)return;
        var list=PreviewPolicy.Search(SearchBox.Text).ToList();
        if(_filter=="fav")list=list.Where(t=>_prefs.Favorites.Contains(t.Id)).ToList();
        if(_filter=="recent")list=_prefs.Recent.Select(id=>list.FirstOrDefault(t=>t.Id==id)).OfType<Tool>().ToList();
        AllFilter.FontWeight=_filter=="all"?FontWeights.Bold:FontWeights.Normal;FavFilter.FontWeight=_filter=="fav"?FontWeights.Bold:FontWeights.Normal;RecentFilter.FontWeight=_filter=="recent"?FontWeights.Bold:FontWeights.Normal;
        ToolGrid.Children.Clear();ToolGrid.Columns=PreviewPolicy.Columns(ActualWidth>0?ActualWidth-32:1168);EmptyText.Visibility=list.Count==0?Visibility.Visible:Visibility.Collapsed;
        foreach(var tool in list){
            var card=new Grid{Margin=new Thickness(4),MinHeight=112};card.ColumnDefinitions.Add(new ColumnDefinition());card.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto});
            var words=new StackPanel();words.Children.Add(Label(tool.Category,11,false,"MutedBrush"));var title=Label(tool.Name,18,true);title.Margin=new Thickness(0,4,0,4);words.Children.Add(title);words.Children.Add(Label(tool.Description,13,false,"MutedBrush"));
            var open=new Button{Content=words,HorizontalContentAlignment=HorizontalAlignment.Stretch,Margin=new Thickness(0,0,4,0),Padding=new Thickness(14,12,14,12)};AutomationProperties.SetName(open,"Open "+tool.Name);open.Click+=async (_,_)=>await OpenToolAsync(tool);
            var isFav=_prefs.Favorites.Contains(tool.Id);var fav=new Button{Content=isFav?"★":"☆",Width=48,FontSize=22,VerticalAlignment=VerticalAlignment.Top,Margin=new Thickness(0),Padding=new Thickness(4)};AutomationProperties.SetName(fav,(isFav?"Remove favourite ":"Add favourite ")+tool.Name);fav.Click+=(_,_)=>{if(!_prefs.Favorites.Remove(tool.Id))_prefs.Favorites.Add(tool.Id);SavePrefs();RenderTools();};
            card.Children.Add(open);Grid.SetColumn(fav,1);card.Children.Add(fav);ToolGrid.Children.Add(card);
        }
    }
    private void ShowHome(){++_epoch;_active=null;HomePane.Visibility=Visibility.Visible;WorksheetPane.Visibility=Visibility.Collapsed;DrawingPane.Visibility=Visibility.Collapsed;StatusText.Text="Local preview only · no cloud account, uploads or paid service";RenderTools();}
    private void HomeClicked(object s,RoutedEventArgs e)=>ShowHome();
    private void DrawingsClicked(object s,RoutedEventArgs e){++_epoch;_active=null;HomePane.Visibility=Visibility.Collapsed;WorksheetPane.Visibility=Visibility.Collapsed;DrawingPane.Visibility=Visibility.Visible;StatusText.Text="Fictional drawing · unscaled markup only · no Revit route or material estimate";}
    private void AboutClicked(object s,RoutedEventArgs e)=>MessageBox.Show(this,"This unsigned, isolated review build reuses existing worksheet source from the Workbench release candidate. It is not the signed Windows product. Use synthetic data only. No real sign-in, subscription, cloud sync, project migration, external navigation, download/export or APS/AI calls. Worksheet warnings still apply. Native accessibility and Windows tablet touch/pen QA are required before any release.","Preview limits",MessageBoxButton.OK,MessageBoxImage.Information);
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
        web.SetVirtualHostNameToFolderMapping("ewb-preview.invalid",_assets,CoreWebView2HostResourceAccessKind.Deny);
        web.NavigationStarting+=(_,e)=>{if(PreviewPolicy.IsLauncherRequest(e.Uri)){e.Cancel=true;ShowHome();return;}if(!PreviewPolicy.NavigationAllowed(e.Uri)){e.Cancel=true;_lastBlockedNavigation=e.Uri;StatusText.Text="This preview only opens local worksheets. Use the existing signed app for online features.";}};
        web.FrameNavigationStarting+=(_,e)=>{e.Cancel=!PreviewPolicy.FrameAllowed(e.Uri);};
        web.NewWindowRequested+=(_,e)=>{e.Handled=true;StatusText.Text="External links are disabled in the isolated preview.";};
        web.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny;
        web.DownloadStarting+=(_,e)=>{e.Cancel=true;StatusText.Text="File downloads are disabled in this prototype; export review remains outstanding.";};
        web.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
        web.WebResourceRequested+=(_,e)=>{
            if(PreviewPolicy.ResourceAllowed(e.Request.Uri,e.Request.Method))return;
            var isAccount=PreviewPolicy.IsUnavailableAccountRequest(e.Request.Uri);int code=isAccount?401:403;
            if(Uri.TryCreate(e.Request.Uri,UriKind.Absolute,out var blocked) && (blocked.Scheme is "https" or "http"))_blockedResourceOrigins.Add(blocked.GetLeftPart(UriPartial.Authority));
            e.Response=environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes("{\"error\":\"Offline preview only\"}")),code,isAccount?"Unauthorized":"Forbidden","Content-Type: application/json\r\nCache-Control: no-store");
        };
        // Set the existing Workbench large-touch-target preference on first use only.
        await web.AddScriptToExecuteOnDocumentCreatedAsync("if (location.origin === 'https://ewb-preview.invalid') { try { if (localStorage.getItem('ewb.touchTargets.v1') === null) localStorage.setItem('ewb.touchTargets.v1','1'); } catch {} }");
        web.NavigationCompleted+=async (_,e)=>{if(_active==null)return;if(!e.IsSuccess){StatusText.Text="Local worksheet could not be loaded: "+e.WebErrorStatus;return;}var current=PreviewPolicy.ToolFor(web.Source);if(current!=null){_active=current;WorksheetTitle.Text=current.Name;_prefs.Remember(current.Id);SavePrefs();StatusText.Text="Offline worksheet · existing calculation engine and limitations";await ApplyWorksheetThemeAsync();}};
    }
    private async Task OpenToolAsync(Tool tool){
        int epoch=++_epoch;_active=tool;HomePane.Visibility=Visibility.Collapsed;DrawingPane.Visibility=Visibility.Collapsed;WorksheetPane.Visibility=Visibility.Visible;WorksheetTitle.Text=tool.Name;StatusText.Text="Opening local worksheet…";
        try { _initialize??=InitializeWorksheetAsync();await _initialize;if(epoch!=_epoch)return;Worksheet.CoreWebView2.Navigate(PreviewPolicy.Origin+"/"+tool.Route); }
        catch(Exception ex){if(epoch==_epoch){StatusText.Text="WebView2 preview unavailable: "+ex.Message;if(_isSmoke)throw;MessageBox.Show(this,"The isolated worksheet could not initialize. Confirm Microsoft Edge WebView2 Runtime and all preview files are installed.\n\n"+ex.Message,"Worksheet unavailable",MessageBoxButton.OK,MessageBoxImage.Warning);}}
    }
    private async Task<string> WaitPageAsync(Tool tool){
        var deadline=DateTime.UtcNow.AddSeconds(25);
        while(DateTime.UtcNow<deadline){
            await Task.Delay(180);
            if(Worksheet.CoreWebView2 is not { } w||PreviewPolicy.ToolFor(w.Source)!=tool)continue;
            var result=await w.ExecuteScriptAsync("JSON.stringify({ready:document.readyState,title:document.title,body:!!document.body,path:location.pathname,search:location.search,visual:document.querySelector('#circuitVisual')?.contentDocument?.title||''})");
            var json=JsonSerializer.Deserialize<string>(result);if(json==null)continue;
            using var parsed=JsonDocument.Parse(json);var root=parsed.RootElement;
            if(root.GetProperty("ready").GetString()=="complete"&&root.GetProperty("path").GetString()=="/"+tool.Page&&root.GetProperty("search").GetString()==tool.Query&&root.GetProperty("body").GetBoolean()&&!string.IsNullOrWhiteSpace(root.GetProperty("title").GetString())){if(tool.Page=="circuit-sizing.html"&&string.IsNullOrWhiteSpace(root.GetProperty("visual").GetString()))continue;return root.GetProperty("title").GetString()!;}
        }throw new TimeoutException("Worksheet was not ready: "+tool.Route);
    }
    public async Task<object> RunSmokeAsync(){
        var results=new List<object>();
        foreach(var tool in PreviewPolicy.Tools){await OpenToolAsync(tool);string title=await WaitPageAsync(tool);results.Add(new{tool.Id,tool.Route,title});}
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
        var calc=PreviewPolicy.Tools[0];await OpenToolAsync(calc);await WaitPageAsync(calc);
        string result=await Worksheet.CoreWebView2.ExecuteScriptAsync("document.getElementById('expr').value='(120 + 24) / 3'; [...document.querySelectorAll('#keys button')].find(b=>b.textContent==='=').click(); document.getElementById('result').textContent.trim()");
        if(JsonSerializer.Deserialize<string>(result)!="48")throw new Exception("Existing calculator did not produce 48: "+result);
        Worksheet.CoreWebView2.Navigate("https://example.invalid/");await Task.Delay(500);if(_lastBlockedNavigation!="https://example.invalid/"||PreviewPolicy.AssetName(Worksheet.CoreWebView2.Source)!=calc.Page)throw new Exception("Unexpected external navigation.");
        // Block a synthetic cross-origin request before transport; it must not change the current page.
        string blocked=await Worksheet.CoreWebView2.ExecuteScriptAsync("(async()=>{try { await fetch('https://example.invalid/no-network'); return 'fulfilled'; } catch { return 'blocked'; }})()");
        // ExecuteScriptAsync does not await unresolved promises in all runtime versions;
        // check the observed WebResourceRequested event instead.
        await Task.Delay(500);if(!_blockedResourceOrigins.Contains("https://example.invalid"))throw new Exception("External resource filter was not exercised: "+blocked);
        ShowHome();SearchBox.Text="conduit";if(ToolGrid.Children.Count<2)throw new Exception("Search did not find conduit tools.");SearchBox.Text="";
        if (UpdateStatus.Text != "Update networking disabled during smoke tests.") throw new Exception("Smoke updater was not disabled.");
        return new{passed=true,updaterNetworkDisabled=true,renderer=Worksheet.CoreWebView2.Environment.BrowserVersionString,worksheets=results,arithmetic="48",soilFixture="62.83 ohm-m",strutFixtureCutHardwareCanvas=true,torqueFixture=true,burialGeometryFixture=true,mastGeometryAndInvalidationFixture=true,overheadGeometryAndInvalidationFixture=true,guidedWorksheetFixtures=guidedFixtures.Length,launcherReturnFixture=true,externalNavigationBlocked=true,externalResourceBlocked=true,assetCount=PreviewPolicy.Assets.Count,limits="Windows CI smoke, not physical tablet verification"};
    }
}
