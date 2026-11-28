const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'../portal/src/main/resources/static');
const ctx={window:{}};for(const name of ['calculator-topics.js','tool-catalog.js'])vm.runInNewContext(fs.readFileSync(path.join(root,name),'utf8'),ctx);
const w=ctx.window;fs.writeFileSync(path.join(root,'tool-directory.json'),JSON.stringify(w.EWBTaskCatalog.filter(t=>w.EWBCanonicalToolId(t.id)===t.id&&!['cec-sections','advanced-code'].includes(t.id)),null,2)+'\n');
