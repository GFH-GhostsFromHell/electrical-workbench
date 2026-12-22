'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=__dirname,portal=process.argv[2]||path.join(dir,'../portal/src/main/resources/static');
const project=fs.readFileSync(path.join(dir,'Workbench.WindowsPreview.csproj'),'utf8');
const policy=fs.readFileSync(path.join(dir,'PreviewPolicy.cs'),'utf8');
const listed=[...project.matchAll(/\$\(PortalAssets\)\/([a-z0-9-]+\.(?:html|js|css))/g)].map(m=>m[1]);
const manifest=policy.split('Assets = new HashSet<string>(new[] {')[1].split('}, StringComparer.Ordinal)')[0];
const permitted=[...manifest.matchAll(/"([a-z0-9-]+\.(?:html|js|css))"/g)].map(m=>m[1]);
assert.equal(new Set(listed).size,listed.length,'MSBuild asset duplicates');assert.deepEqual(listed.sort(),permitted.sort(),'Policy/MSBuild exact manifest mismatch');
const routes=[...policy.matchAll(/new Tool\([^\n]+?"([a-z0-9-]+\.html)"/g)].map(m=>m[1]);assert.equal(routes.length,11);for(const route of routes)assert.ok(permitted.includes(route),route);
let dependencies=0;for(const name of listed){const file=path.join(portal,name);assert.ok(fs.existsSync(file),`Missing: ${file}`);if(!name.endsWith('.html'))continue;const html=fs.readFileSync(file,'utf8');for(const match of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["']([^"']+)/gi)){const resource=match[1].split(/[?#]/)[0].replace(/^\//,'');assert.ok(permitted.includes(resource),`${name}: missing or remote dependency ${resource}`);dependencies++;}}
console.log(`${routes.length} worksheet routes, ${listed.length} exact assets, ${dependencies} HTML dependency references validated.`);
