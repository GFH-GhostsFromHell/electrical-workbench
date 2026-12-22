using Workbench.WindowsPreview;
int count=0;
void Require(bool v,string why){count++;if(!v)throw new Exception(why);}
foreach(var tool in PreviewPolicy.Tools)Require(PreviewPolicy.NavigationAllowed(PreviewPolicy.Origin+"/"+tool.Page),"Local page refused: "+tool.Page);
foreach(var asset in PreviewPolicy.Assets)Require(PreviewPolicy.ResourceAllowed(PreviewPolicy.Origin+"/"+asset+"?v=2","GET"),"Local resource refused: "+asset);
foreach(var path in new[]{"https://ewb-preview.invalid.evil/box-fill.html","https://ewb-preview.invalid:444/box-fill.html","https://ewb-preview.invalid@evil.invalid/box-fill.html","https://ewb-preview.invalid/%2e%2e/box-fill.html","https://ewb-preview.invalid/foo/../box-fill.html","https://ewb-preview.invalid//box-fill.html","https://ewb-preview.invalid/portal.html","https://ewb-preview.invalid/api/profile","http://ewb-preview.invalid/box-fill.html","file:///C:/test.html","https://example.invalid/box-fill.html","https://ewb-preview.invalid/box-fill.html?online=true","javascript:alert(1)","about:blank"})Require(!PreviewPolicy.NavigationAllowed(path),"Blocked route allowed: "+path);
Require(!PreviewPolicy.ResourceAllowed(PreviewPolicy.Origin+"/box-fill.html","POST"),"Write request allowed");
Require(!PreviewPolicy.ResourceAllowed(PreviewPolicy.Origin+"/api/profile","GET"),"Account request allowed");
Require(!PreviewPolicy.NavigationAllowed(PreviewPolicy.Origin+"/workbench-theme.js"),"JS can be navigated");
Require(PreviewPolicy.FrameAllowed(PreviewPolicy.Origin+"/circuit-visual.html#demo"),"Existing circuit visual iframe blocked");
Require(!PreviewPolicy.FrameAllowed(PreviewPolicy.Origin+"/box-fill.html"),"Unexpected frame allowed");
Require(!PreviewPolicy.FrameAllowed("https://example.invalid/circuit-visual.html"),"External frame allowed");
Require(PreviewPolicy.Columns(480)==1&&PreviewPolicy.Columns(800)==2&&PreviewPolicy.Columns(1200)==3,"Responsive columns");
Require(PreviewPolicy.Tools.Count==15,"Expected fifteen exact worksheet routes");
Require(PreviewPolicy.Search("service mast").Single().Id=="service-mast","Mast launcher search");
Require(PreviewPolicy.Search("overhead line").Single().Id=="overhead-line-layout","Overhead launcher search");
Require(!PreviewPolicy.ResourceAllowed(PreviewPolicy.Origin+"/service-mast-planner.html","POST"),"Mast write request allowed");
Require(!PreviewPolicy.FrameAllowed(PreviewPolicy.Origin+"/overhead-layout.html"),"Unexpected overhead frame allowed");
Require(!PreviewPolicy.NavigationAllowed("https://esasafe.com/"),"External reference navigation allowed");
Require(PreviewPolicy.Search("conduit").Count()>=2,"Search failed");Require(!PreviewPolicy.Search("not-a-tool").Any(),"Unmatched search");
var root=Path.Combine(Path.GetTempPath(),"EwbPreviewPolicyTests",Guid.NewGuid().ToString("N"));var file=Path.Combine(root,"shortcuts.json");
try{var prefs=new LocalPreferences{Favorites=new(){"conduit-marks","unknown","conduit-marks"},Dark=true};prefs.Remember("pull-box");prefs.Remember("calc-box-fill");prefs.Remember("pull-box");Require(prefs.Save(file),"Save failed");var loaded=LocalPreferences.Load(file);Require(loaded.Favorites.SequenceEqual(new[]{"conduit-marks"}),"Bad favorite filtering");Require(loaded.Recent.SequenceEqual(new[]{"pull-box","calc-box-fill"}),"Recent order");Require(loaded.Dark,"Theme not persisted");File.WriteAllText(file,"invalid json");Require(LocalPreferences.Load(file).Favorites.Count==0,"Corrupt preferences not recovered");}finally{if(Directory.Exists(root))Directory.Delete(root,true);}
Console.WriteLine($"{count} preview policy and local preference assertions passed.");

await UpdateTests.RunAsync(args);
