'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const a='android-client/app/src/main/java/com/gfh/electricalworkbench/';
const read=(s)=>fs.readFileSync(path.join(root,s),'utf8');
const palette=read(a+'ElectricalUiTheme.kt');
const common=read(a+'MobileWorkspaceCommon.kt');
const finder=read(a+'MobileToolFinder.kt');
const shell=read(a+'MobileWorkbenchActivity.kt');
const more=read(a+'MoreWorkspaces.kt');
const safety=read(a+'SafetyWorkspace.kt');
const circuit=read(a+'CircuitSizingActivity.kt');
const transformer=read(a+'TransformerSizingActivity.kt');
const field=read(a+'FieldSizingActivity.kt');
const web=read(a+'MobileWebStyle.kt');
const must=(src,s,label)=>assert.ok(src.includes(s),label+': '+s);
function rgb(hex){return[0,2,4].map(n=>parseInt(hex.slice(n,n+2),16)/255);}
function luminance(hex){
  const linear=rgb(hex).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return linear[0]*.2126+linear[1]*.7152+linear[2]*.0722;
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
// Validate every selectable native theme, not just the former static Daylight values.
const fields=['background','raised','card','outline','primary','onPrimary','secondary','warning','text','muted','good','danger'];
for(const name of ['daylight','midnight','workshop','contrast']){
  const marker='private val '+name+' = EWPalette(';
  const position=palette.indexOf(marker);
  assert.ok(position>=0,'Missing selectable palette '+name);
  const body=palette.slice(position+marker.length,palette.indexOf('\n    )',position));
  const hex=[...body.matchAll(/Color\(0xFF([0-9A-Fa-f]{6})\)|Color\.(White|Black)/g)]
    .map(m=>m[1]||(m[2]==='White'?'FFFFFF':'000000'));
  assert.equal(hex.length,fields.length,'Palette '+name+' must have '+fields.length+' named colours');
  const colors=Object.fromEntries(fields.map((key,index)=>[key,hex[index]]));
  for(const [front,back,min] of [
    ['text','background',7],['text','raised',7],['text','card',7],
    ['muted','card',4.5],['muted','raised',4.5],['primary','raised',4.5],
    ['onPrimary','primary',4.5],['warning','card',4.5],['danger','card',4.5]
  ]){
    assert.ok(contrast(colors[front],colors[back])>=min,
      name+': '+front+' on '+back+' fails contrast: '+contrast(colors[front],colors[back]).toFixed(2));
  }
}
must(palette,'var selectedTheme by mutableStateOf','Theme changes trigger Compose recomposition');
must(palette,'getSharedPreferences("ewb.appearance.v1"','Selected theme persists on device');
must(shell,'ElectricalUiTheme(content)','One shared Android theme');
must(palette,'Surface(modifier = Modifier.fillMaxSize(), color = scheme.background, contentColor = scheme.onBackground)','Opaque themed surface for all native activities');
assert.ok(!/private val Mobile\\w+ = EWColors\\./.test(shell),'Shell colors must react to theme changes');
for(const src of [circuit,transformer,read(a+'IndustrialFieldActivity.kt')]){
  must(src,'EWColors.load(this)','Directly opened activity loads saved theme');
  assert.ok(!/Color\\(0xFF(?:B6C4D4|FFCF75|F5B942|10253A|C5DAE9|FFD996|112E40)\\)/.test(src),'No stale fixed dark palette');
}
must(common,'Card(onClick=onClick','Compact one-tap cards, no redundant Open button');
must(common,'MWSectionPicker(','One bounded section picker');
for(const area of ['Study','Field','Projects & Saved Work','Career'])must(more,'MWSectionPicker("'+area+'"','No scrolling tab bars for '+area);
must(safety,'MWSectionPicker("Safety"','No scrolling safety tabs');
assert.ok(!more.includes('ScrollableTabRow(')&&!safety.includes('ScrollableTabRow('),'Remove horizontal section tab scrolling');
must(finder,'Search tools by job or calculation','Task query');
must(finder,'val featured=listOf(','Common tasks visible first in explicit field order');
must(finder,'visibleTasks.chunked(columns)','Adaptive field tool grid');
must(finder,'quickToolColumns(maxWidth.value,LocalDensity.current.fontScale)','Grid adapts to width and accessibility font scale');
must(finder,'ToolShortcutCard(task','Consistent tool card presentation');
must(finder,'IconButton(onClick=onFavourite','Separate favourite action');
const quickLayout=read(a+'QuickToolLayout.kt');
must(quickLayout,'availableWidthDp >= 320f && fontScale <= 1.15f','Two columns only when readable');
must(finder,'featured.mapNotNull','Preserve configured featured order');
must(finder,'Show all ','Explicit expansion of rest of catalog');
assert.ok(!finder.includes('FilterChip(selected=offlineOnly'),'Connectivity must not be a tool mode');
assert.equal((finder.match(/MobileTask\("fault"/g)||[]).length,1,'One troubleshooting catalog entry');
assert.ok(!finder.includes('MobileTask("fault-offline"'),'No duplicate troubleshooting entry');
must(finder,'getSharedPreferences("ewb.tool.shortcuts.v1."','Account-scoped favourites');
assert.ok(!finder.includes('.horizontalScroll('),'The tool finder must not require sideways scrolling');
for(const task of ['conduit-marks','conductor-drop','pull-box','motor','fault','commission']){
  must(finder,'"'+task+'"','Common field task '+task);
}
for(const area of ['LEARN','FIELD','PROJECTS','CAREER'])must(finder,'MoreArea.'+area,'Direct section links');
must(shell,'onOpenWeb("/bend-calcs.html")','Home opens the full conduit bender with 3D');
must(shell,'MWHubCard("Size a circuit"','Native circuit quick start');
must(shell,'TextButton(onClick = { onSelected(MobileTab.Assistant) }','AI Assist is visible from the signed-in toolbar including Play');
must(shell,'MWHubCard("Ask ChatGPT"','Assistant has a distinct live chat entry');
must(shell,'onOpenChat = { onSelected(MobileTab.ChatGPT) }','ChatGPT navigation is reachable');
must(shell,'AskChatGptWorkspace(session.username, onClose = { onSelected(MobileTab.Assistant) })','ChatGPT returns to the AI Assist hub');
must(shell,'Electrical Assistant (rules-based preview)','Deterministic assistant remains explicitly labelled');
const chat=read(a+'ChatGptWorkspace.kt');
must(chat,'if (!BuildConfig.PLAY_DISTRIBUTION) OutlinedButton','Keep Play external usage-management link hidden');
must(chat,'scopes.contains("chatgpt.tokens.use.direct")','Require provider-authorized plan access');
must(chat,'Messages you choose to send go to OpenAI','Explicit data-sharing disclosure');
must(circuit,'if (showArchive) CircuitInputCard','Hide long history until requested');
must(circuit,'if(currentStep==0) {','First wizard page must contain circuit inputs');
must(circuit,'if(currentStep==1) {','Second wizard page must contain conductor inputs');
must(circuit,'if(currentStep==2) {','Third wizard page must contain result and save controls');
must(circuit,'Next · Results','Clear next-step navigation');
must(circuit,'CircuitWorkspaceDiagram(voltage,phases,device,run,load)','Show conceptual diagram in the main worksheet');
must(circuit,'CircuitWorkspacePolicy.reviewMatches','Only current reviewed values may appear');
must(circuit,'Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(workspaceScroll)','Constrain scrolling to the working pane');
must(circuit,'if(currentStep<2) currentStep++ else reviewCircuit()','Fixed primary step/review action');
must(circuit,'if(showWorked) CircuitInputCard','Worked calculation collapses on demand');
const diagram=read(a+'CircuitWorkspaceDiagram.kt');
must(diagram,'onEdit(part)','Independent diagram edit actions');
must(diagram,'CircuitReviewSummary','Compact reviewed arithmetic');
must(diagram,'not a Code or installation approval','Retain limitations');
must(circuit,'DropdownMenu(expanded=presetMenu','System choices do not need sideways swipe');
assert.ok(!circuit.includes('.horizontalScroll('),'No horizontal scrolling in circuit wizard');
must(transformer,'var editing by remember(load.id)','Editable but collapsed transformer loads');
must(transformer,'if (editing) {','Long load fields must be deliberate');
must(field,'var showMeasureSteps by remember(type)','Conduit guide can expand when needed');
must(field,'Text(datum,color=EWColors.text','Never hide measurement reference datum');
must(field,'EWColors.load(this)','Field tools load the saved theme when opened directly');
must(field,'color = MaterialTheme.colorScheme.background','Field tools paint an opaque themed background');
must(field,'contentColor = MaterialTheme.colorScheme.onBackground','Field tool headings inherit readable theme text');
must(web,'flex: 1 1 155px','Reduce mobile web action stacking');
for(const screen of ['CircuitSizingActivity.kt','TransformerSizingActivity.kt','IndustrialFieldActivity.kt','FieldSizingActivity.kt','UpdateGateActivity.kt']){
  must(read(a+screen),'ElectricalUiTheme','Unify workspace screen palette in '+screen);
}
// The owner asked for a white signed-out screen with the EW logo (2026-12-29) regardless of
// the workspace theme. Both entry points share that same palette and keep
// High Contrast; do not regress the other screens to fixed colours.
const entry=read(a+'AccountEntryActivity.kt'), brand=read(a+'WorkbenchBrand.kt');
for(const screen of [entry,shell]){
  must(screen,'WorkbenchSignInTheme {','Shared signed-out palette');
  must(screen,'.verticalScroll(scroll, enabled = scroll.maxValue > 0)','Only scroll if actual sign-in content overflows');
}
must(brand,'EWColors.selectedTheme == "contrast"','Respect explicit high contrast on sign-in');
must(brand,'Icons.Default.ElectricBolt','Restore original in-app bolt');
must(brand,'R.drawable.ewb_brand_icon','EW logo on sign-in');
const signInStart=brand.indexOf('val scheme = (if (contrast) darkColorScheme() else lightColorScheme()).copy(');
assert.ok(signInStart>=0,'Shared white sign-in palette');
const signInBody=brand.slice(signInStart,brand.indexOf('\n    )',signInStart));
const signInFields=['background','surface','surfaceVariant','onBackground','onSurface','onSurfaceVariant','primary','onPrimary','outline','error'];
for(const highContrast of [false,true]){
  const colors={};
  for(const field of signInFields){
    const line=signInBody.split('\n').find(s=>s.trim().startsWith(field+' = '));
    assert.ok(line,'Missing sign-in colour '+field);
    const hex=[...line.matchAll(/Color\(0xFF([0-9A-Fa-f]{6})\)|Color\.(White|Black)/g)]
      .map(m=>m[1]||(m[2]==='White'?'FFFFFF':'000000'));
    assert.ok(hex.length===1||hex.length===2,'Invalid sign-in palette colour '+field);
    colors[field]=highContrast?hex[0]:hex[hex.length-1];
  }
  for(const [front,back,min] of [
    ['onBackground','background',7],['onSurface','surface',7],['onSurface','surfaceVariant',7],
    ['onSurfaceVariant','surface',4.5],['onSurfaceVariant','surfaceVariant',4.5],
    ['primary','surface',4.5],['primary','surfaceVariant',4.5],['onPrimary','primary',4.5],
    ['outline','surface',3],['error','surface',4.5]
  ])assert.ok(contrast(colors[front],colors[back])>=min,
    'Sign-in '+(highContrast?'high contrast':'white')+': '+front+' on '+back+' fails contrast: '+contrast(colors[front],colors[back]).toFixed(2));
}
const remembered=read(a+'RememberedMobileSession.kt');
for(const token of ['AndroidKeyStore','AES/GCM/NoPadding','setRandomizedEncryptionRequired(true)','noBackupFilesDir','cipher.updateAAD(aad)','deleteEntry(ALIAS)','AtomicFile']){
  must(remembered,token,'Secure remembered session storage');
}
for(const token of ['RememberedMobileSession.restore(context)','RememberedMobileSession.save(context, parsed)','RememberedMobileSession.clear(context)','failure is MobileAuthenticationRejected','hasUsableInternet(context)','MobileAccountSync.waitForConnection()']){
  must(shell,token,'Offline sign-in lifecycle');
}
must(read(a+'AccountEntryActivity.kt'),'RememberedMobileSession.exists(this)','Returning user bypasses account chooser');
must(read(a+'UpdateGateActivity.kt'),'RememberedMobileSession.exists(this) || !hasUsableInternet(this)','Startup never waits on updates for remembered or offline users');
must(read('android-client/app/src/main/AndroidManifest.xml'),'android.permission.ACCESS_NETWORK_STATE','Connectivity detection');
// A web view Compose adds without a size reports a 0-high screen, and pages laid out to the screen height are blank.
// CalculationPicture sets its own measured height; AccountAccessActivity fills the window through setContentView.
for(const file of fs.readdirSync(path.join(root,a)).filter(f=>f.endsWith('.kt')&&!['CalculationPicture.kt','AccountAccessActivity.kt'].includes(f))){
  for(const made of read(a+file).matchAll(/\bWebView\((?:context|ctx|this)\)([^\n]*\n[^\n]*)/g))must(made[1],'fillsScreen()','Full-screen web view needs its size in '+file);
}
// "anywhere" lets a narrow row squeeze a button until its word breaks into letters ("L o a d"). Both apps add this style to every tool page.
for(const [name,src] of [['Android',web],['iPhone',read('ios-client/ElectricalWorkbench/PortalBrowser.swift')]]){
  const rule=/\n\s*button,\s*\.btn,\s*\.bendbtn,[^{]*\{([^}]*)\}/.exec(src);
  assert.ok(rule&&/overflow-wrap:\s*break-word/.test(rule[1])&&!/anywhere/.test(rule[1]),name+' tool buttons keep whole words');
}
console.log('Android visual navigation and remembered-login source contracts passed.');
