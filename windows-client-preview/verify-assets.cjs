'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=__dirname,roots={PortalAssets:process.argv[2]||path.join(dir,'../portal/src/main/resources/static'),DesktopPages:path.join(dir,'Pages')};
const project=fs.readFileSync(path.join(dir,'Workbench.WindowsPreview.csproj'),'utf8');
const policy=fs.readFileSync(path.join(dir,'PreviewPolicy.cs'),'utf8');
const entries=[...project.matchAll(/\$\((PortalAssets|DesktopPages)\)\/([a-z0-9-]+\.(?:html|js|css))/g)].map(m=>({root:m[1],name:m[2]}));
const listed=entries.map(e=>e.name);
const set=name=>[...policy.split(name+' = new HashSet<string>(new[] {')[1].split('}, StringComparer.Ordinal)')[0].matchAll(/"([a-z0-9-]+\.(?:html|js|css))"/g)].map(m=>m[1]);
const permitted=set('Assets'),desktop=set('DesktopPages');
assert.equal(new Set(listed).size,listed.length,'MSBuild asset duplicates');assert.deepEqual([...listed].sort(),[...permitted].sort(),'Policy/MSBuild exact manifest mismatch');
assert.deepEqual(entries.filter(e=>e.root==='DesktopPages').map(e=>e.name).sort(),[...desktop].sort(),'Desktop page list mismatch');
// These scripts are embedded in the app and added to worksheets, not served as pages.
assert.deepEqual(fs.readdirSync(roots.DesktopPages).filter(f=>!['page-fixes.js','worksheet-visuals.js'].includes(f)).sort(),[...desktop].sort(),'Unlisted file in Pages');assert.ok(fs.readFileSync(path.join(__dirname,'Workbench.WindowsPreview.csproj'),'utf8').includes('EmbeddedResource Include="Pages/page-fixes.js"')&&fs.readFileSync(path.join(__dirname,'Workbench.WindowsPreview.csproj'),'utf8').includes('EmbeddedResource Include="Pages/worksheet-visuals.js"'),'Page scripts are not embedded');
for(const name of desktop)assert.ok(!fs.existsSync(path.join(roots.PortalAssets,name)),'Desktop page shadows a portal file: '+name);
const local=policy.split('Tools = Array.AsReadOnly(new[] {')[1].split('});')[0];
const routes=[...local.matchAll(/new Tool\([^\n]+?"([a-z0-9-]+\.html)"/g)].map(m=>m[1]);assert.equal(routes.length,69);for(const route of routes)assert.ok(permitted.includes(route),route);
// Local tools that exist in the shared web catalog must keep its ID and its exact path.
global.window=globalThis;require(path.join(roots.PortalAssets,'calculator-topics.js'));require(path.join(roots.PortalAssets,'tool-catalog.js'));
const rows=[...policy.matchAll(/new Tool\("([^"]+)", "[^"]+", "[^"]*", "([^"]+)", "[^"]+"(?:, "([^"]*)")?(?:, "([^"]*)")?\)/g)].map(m=>({id:m[1],route:'/'+m[2]+(m[3]||'')+(m[4]||'')}));
const byId=new Map(rows.map(r=>[r.id,r.route]));assert.equal(byId.size,rows.length,'Duplicate tool ID');
const canonical=window.EWBTaskCatalog.filter(t=>!window.EWBToolAliases[t.id]&&t.id!=='cec-sections');
for(const t of canonical){assert.ok(byId.has(t.id),'Web tool missing from the Windows app: '+t.id);if(!['calc-voltage','calc-box-fill','calc-conduit-fill'].includes(t.id))assert.equal(byId.get(t.id),t.path,'Route differs from the web catalog: '+t.id);}
let dependencies=0;for(const {root,name} of entries){const file=path.join(roots[root],name);assert.ok(fs.existsSync(file),`Missing: ${file}`);if(!name.endsWith('.html'))continue;const html=fs.readFileSync(file,'utf8');for(const match of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["']([^"']+)/gi)){const resource=match[1].split(/[?#]/)[0].replace(/^\//,'');assert.ok(permitted.includes(resource),`${name}: missing or remote dependency ${resource}`);dependencies++;}}
console.log(`${routes.length} worksheet routes, ${canonical.length} of ${canonical.length} web catalog tools covered, ${listed.length} exact assets, ${dependencies} HTML dependency references validated.`);
