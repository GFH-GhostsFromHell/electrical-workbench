const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'../portal/src/main/resources/static');
const ctx={window:{}};for(const name of ['calculator-topics.js','tool-catalog.js'])vm.runInNewContext(fs.readFileSync(path.join(root,name),'utf8'),ctx);
const w=ctx.window;fs.writeFileSync(path.join(root,'tool-directory.json'),JSON.stringify(w.EWBTaskCatalog.filter(t=>w.EWBCanonicalToolId(t.id)===t.id&&!['cec-sections','advanced-code'].includes(t.id)),null,2)+'\n');
// The same list, smaller, for AI Assist. A script, because the app packages do not all serve JSON files.
const list=JSON.parse(fs.readFileSync(path.join(root,'tool-directory.json'),'utf8')).map(({id,name,description,category,keywords,path})=>({id,name,description,category,keywords,path}));
fs.writeFileSync(path.join(root,'ai-assist-tools.js'),'/* Made by scripts/generate-tool-directory.cjs. Do not edit. */\nwindow.EWBAssistTools='+JSON.stringify(list)+';\n');
