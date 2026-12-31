using Workbench.WindowsPreview;
if(args is ["--portal",var portal]){await PortalTests.RunAsync(portal);return;}
int count=0;
void Require(bool v,string why){count++;if(!v)throw new Exception(why);}
foreach(var tool in PreviewPolicy.Tools)Require(PreviewPolicy.NavigationAllowed(PreviewPolicy.Origin+"/"+tool.Route),"Local page refused: "+tool.Route);
foreach(var asset in PreviewPolicy.Assets)Require(PreviewPolicy.ResourceAllowed(PreviewPolicy.Origin+"/"+asset+"?v=2","GET"),"Local resource refused: "+asset);
foreach(var path in new[]{"https://ewb-preview.invalid.evil/box-fill.html","https://ewb-preview.invalid:444/box-fill.html","https://ewb-preview.invalid@evil.invalid/box-fill.html","https://ewb-preview.invalid/%2e%2e/box-fill.html","https://ewb-preview.invalid/foo/../box-fill.html","https://ewb-preview.invalid//box-fill.html","https://ewb-preview.invalid/portal.html","https://ewb-preview.invalid/api/profile","http://ewb-preview.invalid/box-fill.html","file:///C:/test.html","https://example.invalid/box-fill.html","https://ewb-preview.invalid/box-fill.html?online=true","javascript:alert(1)","about:blank"})Require(!PreviewPolicy.NavigationAllowed(path),"Blocked route allowed: "+path);
Require(!PreviewPolicy.ResourceAllowed(PreviewPolicy.Origin+"/box-fill.html","POST"),"Write request allowed");
Require(PreviewPolicy.Assets.Count(PreviewPolicy.IsRouteFile)==6,"Route files are not all covered");
foreach(var (profile,open) in new (string?,bool)[]{(null,false),("",false),("[]",false),("{}",false),("{\"subscriptionTier\":3}",false),("{\"subscriptionTier\":\"TIER_1\"}",false),("{\"subscriptionTier\":\"TIER_2\"}",false),("{\"subscriptionTier\":\"TIER_3\"}",true),("{\"subscriptionTier\":\"TIER_4\"}",true)})Require(PreviewPolicy.RoutesOpen(profile)==open,"Route access is wrong for "+profile);
{ var usage=new LocalPreferences();
Require(UsageReports.Body(usage,"tool_open","box-fill","0.8.34",1)==null,"Usage sent before the person agreed");
UsageReports.Choose(usage,true);var first=usage.UsageId;
Require(UsageReports.Body(usage,"tool_open","box-fill","0.8.34",1)=="{\"event\":\"tool_open\",\"platform\":\"windows\",\"version\":\"0.8.34\",\"client\":\""+first+"\",\"session\":1,\"tool\":\"box-fill\"}","Usage report holds something unexpected");
Require(UsageReports.Body(usage,"tool_open","Smith house 12","0.8.34",1)==null,"Typed text accepted as a tool");
UsageReports.Choose(usage,false);Require(usage.UsageId==null&&UsageReports.Body(usage,"workbench_open",null,"0.8.34",1)==null,"Usage identifier kept after no");
UsageReports.Choose(usage,true);Require(usage.UsageId!=first,"Old usage identifier came back"); }
Require(!PreviewPolicy.ResourceAllowed(PreviewPolicy.Origin+"/api/profile","GET"),"Account request allowed");
Require(!PreviewPolicy.NavigationAllowed(PreviewPolicy.Origin+"/workbench-theme.js"),"JS can be navigated");
Require(PreviewPolicy.FrameAllowed(PreviewPolicy.Origin+"/circuit-visual.html#demo"),"Existing circuit visual iframe blocked");
Require(!PreviewPolicy.FrameAllowed(PreviewPolicy.Origin+"/box-fill.html"),"Unexpected frame allowed");
Require(!PreviewPolicy.FrameAllowed("https://example.invalid/circuit-visual.html"),"External frame allowed");
Require(PreviewPolicy.Columns(480)==1&&PreviewPolicy.Columns(800)==2&&PreviewPolicy.Columns(1200)==3,"Responsive columns");
Require(PreviewPolicy.Tools.Count==93,"Expected ninety-three exact worksheet routes");
Require(PreviewPolicy.Tools.Select(t=>t.Id).Distinct().Count()==93&&PreviewPolicy.Tools.Select(t=>t.Route).Distinct().Count()==93,"Duplicate tool ID or route");
foreach(var tool in PreviewPolicy.Tools)Require(PreviewPolicy.ToolFor(PreviewPolicy.Origin+"/"+tool.Route)==tool,"Route opens a different tool: "+tool.Route);
foreach(var query in new[]{"","?","?tool=","?tool=XFMR","?tool=motor","?tool=xfmr&tool=service","?tool=xfmr&next=https://example.invalid","?tool=%78fmr","?category=calculations"})Require(!PreviewPolicy.NavigationAllowed(PreviewPolicy.Origin+"/guided-calculators.html"+query),"Unregistered query allowed: "+query);
Require(!PreviewPolicy.NavigationAllowed(PreviewPolicy.Origin+"/box-fill.html?tool=xfmr"),"Query accepted on another worksheet");
Require(PreviewPolicy.ToolFor(PreviewPolicy.Origin+"/part-finder.html#part=CS18126&maker=Hammond+Manufacturing")?.Id=="part-finder"&&!PreviewPolicy.NavigationAllowed(PreviewPolicy.Origin+"/part-finder.html?part=CS18126"),"A suggested part does not open in Find a part");
Require(PreviewPolicy.IsLauncherRequest(PreviewPolicy.Origin+"/start.html?category=calculations")&&!PreviewPolicy.IsLauncherRequest("https://example.invalid/start.html")&&!PreviewPolicy.IsLauncherRequest(PreviewPolicy.Origin+"/start.html.evil")&&!PreviewPolicy.NavigationAllowed(PreviewPolicy.Origin+"/start.html"),"Launcher return policy");
Require(PreviewPolicy.AllTools.Select(t=>t.Id).Distinct().Count()==PreviewPolicy.AllTools.Count,"Duplicate ID across local and online tools");
Require(PreviewPolicy.OnlineTools.All(t=>!PreviewPolicy.NavigationAllowed(PreviewPolicy.Origin+"/"+t.Route)&&OnlinePolicy.OnlinePathFor(PreviewPolicy.Origin+"/"+t.Route)=="/"+t.Route),"Online tool treated as local");
Require(PreviewPolicy.ToolFor(PreviewPolicy.Origin+"/field-suite.html#quote")!.Id=="quote"&&PreviewPolicy.ToolFor(PreviewPolicy.Origin+"/field-suite.html#anything")!.Page=="field-suite.html","Fragment route");
Require(PreviewPolicy.ToolFor(PreviewPolicy.Origin+"/fuse-selector.html#task=motor&amps=60&sized=td")?.Id=="calc-fuse-type","Worksheet size handed to fuse type"); Require(PreviewPolicy.CanonicalId("calc-fuse-type")=="calc-motors"&&PreviewPolicy.Search("fuse class").Any(t=>t.Id=="calc-motors"),"Fuse type folded into the sizing tools");
Require(PreviewPolicy.Search("service mast").First().Id=="service-mast","Mast launcher search");
Require(PreviewPolicy.Search("overhead line").First().Id=="overhead-line-layout","Overhead launcher search");
foreach(var (typed,id) in new[]{("wire size","calc-voltage"),("pipe bending","conduit-marks"),("ground rod","calc-grounding"),("octagon box","calc-box-fill"),("megger","commission")})Require(PreviewPolicy.Search(typed).Any(t=>t.Id==id),"Everyday search words: "+typed);
Require(PreviewPolicy.SearchWords.Count>50&&PreviewPolicy.Search("").Count()==PreviewPolicy.AllTools.Count,"Shared search words");
Require(PreviewPolicy.Folded.All(f=>PreviewPolicy.AllTools.All(t=>t.Id!=f.Key)&&PreviewPolicy.AllTools.Any(t=>t.Id==f.Value)&&PreviewPolicy.CanonicalId(f.Key)==f.Value&&PreviewPolicy.Tools.Any(t=>t.Id==f.Key)),"Folded tools open but are not listed twice");
Require(PreviewPolicy.Search("splitter").Any(t=>t.Id=="one-line")&&PreviewPolicy.Search("splitter").Any(t=>t.Id=="calc-tap")&&PreviewPolicy.Search("disconnect").Any(t=>t.Id=="calc-lighting")&&PreviewPolicy.Search("hospital grade").Any(t=>t.Id=="receptacle-selector")&&PreviewPolicy.Search("mud ring").Any(t=>t.Id=="hardware-lookup"),"Splitter and disconnect search");
Require(!PreviewPolicy.ResourceAllowed(PreviewPolicy.Origin+"/service-mast-planner.html","POST"),"Mast write request allowed");
Require(!PreviewPolicy.FrameAllowed(PreviewPolicy.Origin+"/overhead-layout.html"),"Unexpected overhead frame allowed");
Require(!PreviewPolicy.NavigationAllowed("https://esasafe.com/"),"External reference navigation allowed");
Require(PreviewPolicy.Search("conduit").Count()>=2,"Search failed");Require(!PreviewPolicy.Search("not-a-tool").Any(),"Unmatched search");
var root=Path.Combine(Path.GetTempPath(),"EwbPreviewPolicyTests",Guid.NewGuid().ToString("N"));var file=Path.Combine(root,"shortcuts.json");
try{var prefs=new LocalPreferences{Favorites=new(){"conduit-marks","unknown","conduit-marks"},Dark=true};prefs.Remember("pull-box");prefs.Remember("calc-box-fill");prefs.Remember("pull-box");Require(prefs.Save(file),"Save failed");var loaded=LocalPreferences.Load(file);Require(loaded.Favorites.SequenceEqual(new[]{"conduit-marks"}),"Bad favorite filtering");Require(loaded.Recent.SequenceEqual(new[]{"pull-box","calc-box-fill"}),"Recent order");Require(loaded.Dark,"Theme not persisted");File.WriteAllText(file,"{\"Favorites\":[\"soil-resistivity\",\"calc-soil-resistivity\"],\"Recent\":[\"soil-resistivity\"]}");var migrated=LocalPreferences.Load(file);Require(migrated.Favorites.SequenceEqual(new[]{"calc-soil-resistivity"})&&migrated.Recent.SequenceEqual(new[]{"calc-soil-resistivity"}),"Legacy soil shortcut not migrated");File.WriteAllText(file,"invalid json");Require(LocalPreferences.Load(file).Favorites.Count==0,"Corrupt preferences not recovered");}finally{if(Directory.Exists(root))Directory.Delete(root,true);}
Console.WriteLine($"{count} preview policy and local preference assertions passed.");

OnlineTests.Run(Require);await OnlineTests.RunGatewayAsync(Require);Console.WriteLine($"{count} assertions including online policy and gateway passed.");
await UpdateTests.RunAsync(args);
