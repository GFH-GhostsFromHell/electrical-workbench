/* Runs inside packaged worksheets before they start. Improves reading and keyboard use only:
   it never changes an input, a formula or a result. The portal files stay exactly as published.
   The layout applies on screen only, so printed worksheets keep their own headings. */
(function () {
  'use strict';
  if (location.pathname === '/circuit-visual.html') return; // drawing shown inside Size a circuit
  const css = `
@media screen{
html[data-app]{--a-bg:#f2f6fb;--a-card:#fff;--a-in:#fff;--a-text:#14283e;--a-soft:#455b70;--a-line:#c3d2df;--a-accent:#145a7f;--a-on:#fff;--a-raise:#e8f1f8;--a-warn:#664000;--a-warnbg:#fff3dc;color-scheme:light}
html[data-app-theme=midnight]{--a-bg:#0a1625;--a-card:#14273a;--a-in:#0a1625;--a-text:#f2f7ff;--a-soft:#c3d3e2;--a-line:#3b566d;--a-accent:#78dff2;--a-on:#08222e;--a-raise:#1f364b;--a-warn:#ffdfb3;--a-warnbg:#3a2a1a;color-scheme:dark}
html[data-app-theme=workshop]{--a-bg:#f8f0e6;--a-card:#fffaf2;--a-in:#fffdf8;--a-text:#392b20;--a-soft:#604e3c;--a-line:#d6c4ad;--a-accent:#79411c;--a-raise:#f0e2cf;--a-warn:#684000;--a-warnbg:#fff0d5}
html[data-app-theme=contrast]{--a-bg:#000;--a-card:#080808;--a-in:#000;--a-text:#fff;--a-soft:#fff;--a-line:#ffe15c;--a-accent:#ffe15c;--a-on:#000;--a-raise:#161616;--a-warn:#ffe15c;--a-warnbg:#1c1600;color-scheme:dark}
html[data-app],html[data-app] body{background:var(--a-bg)!important;color:var(--a-text)}
html[data-app] body{margin:0!important;max-width:none!important;width:auto!important;padding:0!important;font-family:"Segoe UI",system-ui,Arial,sans-serif!important}
html[data-app] :is(input,select,textarea,button){font-family:inherit!important}
/* One page width. The app window already shows the title and navigation. */
html[data-app]:not([data-app=calculators]) :is(main,.wrap,.main,.page):not(.wrap .main),html[data-app=calculators] .shell{max-width:none!important;width:auto!important;margin:0!important;padding:18px 26px 40px!important;box-sizing:border-box}
html[data-app] body:not(:has(>main,>.wrap,>.shell)){padding:18px 26px 40px!important}
html[data-app] :is(body>header,main>header,body>nav,.power-header,header.top){display:none!important}
html[data-app] :is(body,main,.wrap,section.active)>h1:first-of-type,html[data-app] :is(main,body)>a:first-child,html[data-app] .page>.lead,html[data-app] #worksheetIntro,html[data-app] #offlineState{display:none!important}
html[data-app] .ewb-links,html[data-app] .ewb-steps{display:none!important}
/* Cards */
html[data-app] :is(.card,.panel,section.panel,fieldset.card,.box-panel,.topbar,#ewbWorksheetAssist,.app-col>section,body>section,main>section:not(.module):not(.active):not(.view):not([role=tabpanel]):not(.screen)){background:var(--a-card)!important;border:1px solid var(--a-line)!important;border-radius:14px!important;box-shadow:none!important;padding:18px 20px!important;color:var(--a-text)!important;box-sizing:border-box}
html[data-app] :is(.card,.panel) :is(.card,.panel){background:var(--a-raise)!important}
html[data-app] :is(h2,.card>h3,.panel>h3){font-size:17px!important;line-height:1.35!important;margin:0 0 10px!important;font-weight:650!important}
html[data-app] :is(.lead,.subtle,.small,.note:not(.warning):not(details)){color:var(--a-soft)!important}
html[data-app] legend{font-size:17px!important;font-weight:650!important;padding:0 8px!important;color:var(--a-text)!important}
/* Where a page marks the selected tab, the others go quiet so the choice is visible */
html[data-app] :is(.tabs,.controls,.tray-focus,.workspace-tabs,[role=tablist],[role=group]):has(>:is(.active,[aria-selected=true],[aria-pressed=true]))>button:not(.active):not([aria-selected=true]):not([aria-pressed=true]){background:transparent!important;color:var(--a-text)!important;border:1px solid var(--a-line)!important}
html[data-app] :is(.tabs,.controls,.tray-focus,.workspace-tabs,[role=tablist],[role=group])>button:is(.active,[aria-selected=true],[aria-pressed=true]){background:var(--a-accent)!important;color:var(--a-on)!important;border:1px solid var(--a-accent)!important}
html[data-app] .tabs{background:none!important;border:0!important;box-shadow:none!important;padding:0!important;gap:8px!important;margin:0 0 14px!important}
html[data-app] #ewbWorksheetAssist{margin-top:16px!important}
html[data-app] #ewbWorksheetAssist button:not(:disabled){background:transparent!important;color:var(--a-text)!important;border:1px solid var(--a-line)!important}
/* Fields */
html[data-app] :is(input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]),select,textarea){background:var(--a-in)!important;color:var(--a-text)!important;border:1px solid var(--a-line)!important;border-radius:9px!important;padding:8px 12px!important;min-height:42px!important;font-size:15px!important;box-sizing:border-box;margin-top:5px;margin-bottom:0}
html[data-app] textarea{min-height:84px!important}
html[data-app] :is(input[type=checkbox],input[type=radio]){accent-color:var(--a-accent);width:18px!important;height:18px!important;min-height:0!important;flex:none}
html[data-app] :is(input,select,textarea):focus-visible{outline:3px solid var(--a-accent)!important;outline-offset:1px}
html[data-app] label{font-size:14px;line-height:1.35}
/* Buttons: one strong action, the others quiet */
html[data-app] button{border-radius:9px!important;min-height:42px;font-size:14.5px!important;font-weight:600!important}
html[data-app] :is(.actions,.tray-actions,.field-actions,.ewb-controls,#worksheetActions) button:not(:first-of-type):not(.primary):not([aria-pressed]):not([aria-selected]):not(.active):not(:disabled),html[data-app] button.quiet{background:transparent!important;color:var(--a-text)!important;border:1px solid var(--a-line)!important;box-shadow:none!important}
html[data-app] :is(.actions,.tray-actions,.field-actions,.ewb-controls) button:hover:not(:disabled){border-color:var(--a-accent)!important}
html[data-app] :is(.actions,.field-actions){display:flex!important;flex-wrap:wrap;gap:8px;margin-top:14px}
html[data-app] :is(.fields,.grid:not(:has(>.card,>.panel,>section))){gap:14px 16px!important}
html[data-app] :is(pre,.result:is(div,pre),.out){background:var(--a-in)!important;border:1px solid var(--a-line)!important;border-radius:10px!important;color:var(--a-text)!important;padding:14px 16px!important;font-family:"Cascadia Mono",Consolas,monospace;font-size:14.5px!important;line-height:1.55!important;box-sizing:border-box}
html[data-app] table{color:var(--a-text)}
html[data-app] summary{cursor:pointer;font-weight:600}
.app-col{display:grid;gap:16px;align-content:start;min-width:0}
.app-col>*{margin:0!important}
.app-cols{display:grid;gap:16px;align-items:start}
/* Portal colours that were unreadable in the dark themes */
html[data-app] .device{background:var(--a-raise)!important;border-color:var(--a-line)!important}
html[data-app] :is(#warnings,#warnings li){color:var(--a-warn)!important}
html[data-app] .wrap>.footer{color:var(--a-soft)!important}
.tablewrap:focus-visible{outline:3px solid var(--a-accent);outline-offset:2px}

html[data-app] :is(main,.wrap,body>section,body>p) a:not([class]):not([role=button]){color:var(--a-accent)!important}
html[data-app] :is(.workspace-tabs,#spliceViews,.filters){background:none!important}

html[data-app]{--v-ink:var(--a-text);--v-soft:var(--a-soft);--v-card:var(--a-card);--v-edge:#5d7080;--v-light:#e6ecf1;--v-mid:#b9c5cf;--v-dark:#34424f;--v-l2:#20272e;--v-track:#dbe4ec;--v-ok:#1c7a43;--v-bad:#b3282b}
html[data-app]:is([data-app-theme=midnight],[data-app-theme=contrast]){--v-edge:#8fa3b5;--v-light:#93a5b5;--v-mid:#6d8193;--v-dark:#22303d;--v-l2:#e6ebf0;--v-track:#2b4258;--v-ok:#7fe0a5;--v-bad:#ff9c97}
html[data-app-theme=workshop]{--v-track:#eadbc6}
.ewb-visual{scroll-margin-top:12px;background:var(--a-card);border:1px solid var(--a-line);border-radius:14px;padding:14px 16px 10px;margin:0 0 14px;box-sizing:border-box;min-width:0;break-inside:avoid}
.ewb-visual-col{min-width:0;align-self:start}.ewb-visual-col>*{max-width:100%}
html[data-app] .ewb-visual~.ewb-result-panel .ewb-result-diagram,.ewb-result-metric[hidden],.ewb-result-metrics[hidden],.ewb-result-row[hidden]{display:none!important}
.ewb-visual-cols{gap:16px 22px}
html[data-app] label[hidden]{display:none!important}
html[data-app]:is([data-app=service-mast-planner],[data-app=overhead-layout]) output{display:block;white-space:pre-line;margin:0 0 14px;line-height:1.5}
html[data-app=overhead-layout] #pole-plan g{fill:var(--a-text)}html[data-app=overhead-layout] #pole-route{stroke:var(--a-accent)}
.ewb-visual[hidden]{display:none!important}
.card>.ewb-visual,.panel>.ewb-visual,section>.ewb-visual{background:var(--a-in)}
.ewb-visual svg{display:block;width:100%;height:auto;max-height:470px}
.ewb-visual p{margin:6px 0 0!important;font-size:13px!important;color:var(--a-soft)!important;text-align:center}
.ewb-visual text{fill:var(--v-ink);font-family:"Segoe UI",system-ui,sans-serif}
.ewb-visual .v-cap{font-size:14px;fill:var(--v-soft)}.ewb-visual .v-name{font-size:15px;font-weight:600}.ewb-visual .v-num{font-size:21px;font-weight:700}
.ewb-visual .v-plate{font-size:13.5px;font-weight:700;fill:#14283e}.ewb-visual .v-onDark{font-size:13px;font-weight:700;fill:#fff}.ewb-visual .v-onMetal{font-size:15px;font-weight:700;fill:#14202b}.ewb-visual .v-light{font-size:14px;font-weight:600;fill:#fff}.ewb-visual .v-lcd{font-size:19px;font-weight:700;fill:#7ff0b0;font-family:Consolas,monospace}
.ewb-visual .ok{fill:var(--v-ok)}.ewb-visual .bad{fill:var(--v-bad)}
.ewb-visual-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:0 0 12px}.ewb-visual-tiles[hidden]{display:none}
.ewb-visual-tiles>div{background:var(--a-raise);border-radius:10px;padding:9px 13px;border-left:4px solid var(--a-accent);min-width:0}
.ewb-visual-tiles span{display:block;font-size:13px;color:var(--a-soft);line-height:1.3}.ewb-visual-tiles b{display:block;font-size:20px;line-height:1.3;color:var(--a-text);overflow-wrap:anywhere}
.ewb-visual-tiles .ok{border-left-color:var(--v-ok)}.ewb-visual-tiles .bad{border-left-color:var(--v-bad)}.ewb-visual-tiles .ok b{color:var(--v-ok)}.ewb-visual-tiles .bad b{color:var(--v-bad)}
.ewb-visual.is-stale svg,.ewb-visual.is-stale .ewb-visual-tiles{opacity:.45}

html[data-app=calculators] .workspace details{margin:4px 0 14px!important}
/* Page by page */
html[data-app=box-fill] #summary{background:var(--a-raise)!important;color:var(--a-text)!important;border:1px solid var(--a-line)!important;border-radius:12px!important;padding:12px 16px!important}
html[data-app=box-fill] #boxLayout section{background:var(--a-card)!important;color:var(--a-text)!important;border:1px solid var(--a-line)!important;border-radius:14px!important;padding:16px 18px!important;margin:0 0 14px!important}
html[data-app=box-fill] #boxLayout button{background:var(--a-raise)!important;color:var(--a-text)!important;border:1px solid var(--a-line)!important}html[data-app=box-fill] #boxLayout button[aria-pressed=true]{background:var(--a-accent)!important;color:var(--a-on)!important;border-color:var(--a-accent)!important}
html[data-app=circuit-sizing] body>header,html[data-app=industrial-commissioning] body>header{display:block!important;background:none!important;border:0!important;padding:12px 26px 0!important;margin:0!important;color:var(--a-text)!important}
html[data-app=circuit-sizing] body>header>*,html[data-app=industrial-commissioning] body>header>*{max-width:none!important;margin:0!important}
html[data-app=circuit-sizing] body>header>:is(h1,p,.subtle),html[data-app=industrial-commissioning] body>header>:is(h1,p,small),html[data-app=circuit-sizing] header nav a:not([href*=reference-status]),html[data-app=industrial-commissioning] header nav a:not([href*=reference-status]){display:none!important}
html[data-app=circuit-sizing] body>header{display:flex!important;align-items:center;gap:12px}html[data-app=circuit-sizing] body>header>details{flex:1;order:-1}
html[data-app] body>header nav a{color:var(--a-text)!important}
html[data-app=guided-calculators] body>header{display:block!important;background:none!important;border:0!important;padding:10px 26px 0!important}
html[data-app=guided-calculators] body>header>:not(.toolbar),html[data-app=guided-calculators] body>header button{display:none!important}
html[data-app=guided-calculators] body>header .toolbar{margin:0!important;color:var(--a-text)!important;background:none!important}
html[data-app]:is([data-app=guided-calculators],[data-app=advanced-calculations]) .wrap{padding:0!important}
html[data-app]:is([data-app=guided-calculators],[data-app=advanced-calculations]) .main{max-width:none!important;margin:0!important;padding:12px 26px 40px!important}
html[data-app=calculators] .shell{background:none!important;display:block!important}html[data-app=calculators] .main{max-width:none!important;margin:0!important;padding:0!important}
html[data-app=calculators] section.active>h1{display:block!important;font-size:18px!important;margin:0 0 2px!important}
html[data-app=electrician-calculator] main>div.tabs{max-width:520px}
html[data-app=power-design] form{max-width:none!important}
html[data-app=news] .empty{background:var(--a-card)!important;color:var(--a-soft)!important;border:1px solid var(--a-line)!important}
html[data-app=calculators] .lead,html[data-app=calculators] section.active{background:none!important}
html[data-app=field-suite] .topbar{padding:10px 16px!important;margin-bottom:14px!important;align-items:center}
html[data-app=news] body main.wrap section.hero{border-radius:14px!important;border:1px solid var(--a-line)!important;background:var(--a-card)!important;color:var(--a-text)!important}
html[data-app=bend-calcs] body .wrap .hero{background:none!important;padding:0 0 6px!important;border:0!important;min-height:0!important;box-shadow:none!important}
html[data-app=bend-calcs] body .wrap .hero h1{font-size:22px!important;color:var(--a-text)!important}html[data-app=bend-calcs] body .wrap .hero p{color:var(--a-soft)!important}
html[data-app]:is([data-app=service-mast-planner],[data-app=overhead-layout],[data-app=existing-service-capacity]) :is(section,form) label:has(>input:not([type=checkbox])),html[data-app=existing-service-capacity] label:has(>select){display:block!important}
html[data-app]:is([data-app=service-mast-planner],[data-app=overhead-layout],[data-app=existing-service-capacity]) label :is(input:not([type=checkbox]),select){width:100%!important;max-width:none!important}
html[data-app=overhead-layout] label>span{display:grid!important;grid-template-columns:1fr 1fr;gap:8px}
html[data-app=overhead-layout] :is(label>span input){width:100%!important;max-width:none!important}
html[data-app] :is(#mast,#layout,#torque-form)>button{justify-self:start;background:var(--a-accent)!important;color:var(--a-on)!important;border:0!important;padding:0 20px!important}
html[data-app=existing-service-capacity] button,html[data-app=receptacle-planner] button{background:var(--a-raise)!important;color:var(--a-text)!important;border:1px solid var(--a-line)!important;padding:0 16px!important}
html[data-app]:is([data-app=existing-service-capacity] #calculate,[data-app=receptacle-planner] button.primary),html[data-app=existing-service-capacity] #calculate,html[data-app=receptacle-planner] button.primary{background:var(--a-accent)!important;color:var(--a-on)!important}
html[data-app=receptacle-planner] section section{background:var(--a-raise)!important;border:1px solid var(--a-line)!important;border-radius:10px!important;padding:12px 14px!important;color:var(--a-text)!important}
html[data-app=electrician-calculator] button:not(.primary):not([aria-selected=true]):not([aria-pressed=true]):not(.active){background:var(--a-raise)!important;color:var(--a-text)!important;border:1px solid var(--a-line)!important}
html[data-app=electrician-calculator] :is(button.primary,button[aria-selected=true],button[aria-pressed=true],button.active){background:var(--a-accent)!important;color:var(--a-on)!important;border-color:var(--a-accent)!important}
html[data-app=electrician-calculator] .keypad button{min-height:52px!important;font-size:18px!important}
}
@media print{
.ewb-visual{--v-ink:#14283e;--v-soft:#455b70;--v-card:#fff;--v-edge:#5d7080;--v-light:#e6ecf1;--v-mid:#b9c5cf;--v-dark:#34424f;--v-l2:#20272e;--v-track:#dbe4ec;--v-ok:#1c7a43;--v-bad:#b3282b;border:1px solid #aabfd0;border-radius:10px;padding:10px;margin:12px 0;break-inside:avoid;background:#fff;color:#14283e}
.ewb-visual svg{width:100%;height:auto}.ewb-visual text{fill:#14283e;font-family:"Segoe UI",Arial,sans-serif}.ewb-visual .v-cap{font-size:14px}.ewb-visual .v-name{font-size:15px;font-weight:600}.ewb-visual .v-num{font-size:21px;font-weight:700}.ewb-visual :is(.v-onDark,.v-light){fill:#fff;font-size:13px}.ewb-visual .v-lcd{fill:#7ff0b0;font-size:19px}.ewb-visual .v-plate{font-size:13.5px;font-weight:700}
.ewb-visual-tiles{display:flex;flex-wrap:wrap;gap:8px 22px}.ewb-visual-tiles b{display:block}.ewb-visual.is-waiting,.ewb-visual.is-stale{display:none}
}
@media screen and (min-width:600px){html[data-app] .fields{grid-template-columns:repeat(auto-fit,minmax(200px,1fr))!important}}
@media screen and (min-width:1080px){
html[data-app] .fields,html[data-app] .grid:not(:has(>.card,>.panel,>section)){grid-template-columns:repeat(auto-fit,minmax(210px,1fr))!important}
.app-cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.app-cols.wide-left{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)}
.app-cols.wide-right{grid-template-columns:minmax(0,1fr) minmax(0,1.35fr)}
.app-cols.three{grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr) minmax(0,1fr)}
html[data-app=bend-calcs] #menu{grid-template-columns:repeat(4,minmax(0,1fr))!important}
html[data-app=bender-calibration] .cards{grid-template-columns:repeat(3,minmax(0,1fr))!important}html[data-app=bender-calibration] .cards>.full{grid-column:1/-1!important}
html[data-app=pull-box-calcs] .app-col>.grid{grid-template-columns:1fr!important}
html[data-app=wire-connector-selector] .gauges{grid-template-columns:repeat(12,minmax(0,1fr))!important}
html[data-app=box-fill] #boxLayout{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)!important}
html[data-app=box-fill] #boxInputs{display:grid!important;grid-template-columns:1fr 1fr;gap:14px;align-content:start}html[data-app=box-fill] #boxInputs>details{grid-column:1/-1}
html[data-app]:is([data-app=service-mast-planner],[data-app=overhead-layout]) form{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(230px,1fr))!important;gap:14px 16px!important;align-items:end}
html[data-app]:is([data-app=service-mast-planner],[data-app=overhead-layout]) form>:is(p,details,button){grid-column:1/-1}
html[data-app=termination-torque] #torque-form{max-width:none!important;display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:14px 16px!important;padding:20px!important;border-radius:14px!important;background:var(--a-card)!important;border:1px solid var(--a-line)!important;align-items:end}
html[data-app=termination-torque] #torque-form>:is(button,output,p,div){grid-column:1/-1}
html[data-app=power-design] section:not([hidden])>form{display:grid!important;align-content:start;grid-template-columns:repeat(auto-fit,minmax(230px,1fr))!important;gap:14px 16px!important;align-items:end}
html[data-app=power-design] form>label:not(:has([type=checkbox])) :is(input,select,textarea){width:100%!important;max-width:none!important}
html[data-app=power-design] form>:is(button,label:has(textarea),label:has([type=checkbox])){grid-column:1/-1;justify-self:start}
html[data-app=power-design] form>label:has(textarea){justify-self:stretch}
html[data-app=existing-service-capacity] .app-col:first-child>section:first-child{display:grid;grid-template-columns:1fr 1fr;gap:12px 16px;align-items:end}html[data-app=existing-service-capacity] .app-col:first-child>section:first-child>:is(h2,#history){grid-column:1/-1}
html[data-app=news] .feed{grid-template-columns:repeat(auto-fill,minmax(420px,1fr))!important}
html[data-app=calculators] .workspace{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)!important}
html[data-app=receptacle-planner] #wallInputs{display:grid;grid-template-columns:1fr 1fr;gap:12px}
html[data-app=receptacle-planner] #wallInputs>section{margin:0!important}
html[data-app] :is(.fields,.grid):not(:has(>.card,>.panel,>section)):not(:has(small,p,.help,.hint)){align-items:end}
html[data-app]:is([data-app=guided-calculators],[data-app=advanced-calculations]) .card:has(>.fields):has(>.btn){display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:14px 20px;align-items:start;grid-auto-rows:min-content}
html[data-app]:is([data-app=guided-calculators],[data-app=advanced-calculations]) .card:has(>.fields):has(>.btn)>:is(h2,h3){grid-column:1/-1}
html[data-app]:is([data-app=guided-calculators],[data-app=advanced-calculations]) .card:has(>.btn)>:is(.fields,.btn){grid-column:1;margin:0!important;justify-self:start}
html[data-app]:is([data-app=guided-calculators],[data-app=advanced-calculations]) .card:has(>.btn)>.fields{justify-self:stretch}
html[data-app]:is([data-app=guided-calculators],[data-app=advanced-calculations]) .card:has(>.fields):has(>.btn)>:not(.fields):not(.btn):not(h2):not(h3){grid-column:2;margin:0!important}
html[data-app]:is([data-app=guided-calculators],[data-app=advanced-calculations]) .card:has(>.fields)>:is(h2,h3)~:not(.fields):not(.btn){grid-row:2/span 6}
html[data-app=guided-calculators] .card:has(>.fields)>.btn+*{grid-row:1/span 6;min-height:220px}
html[data-app=power-design] section:not([hidden]):not(:has(.bar-layout)):has(>form){display:grid!important;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:12px 28px;align-content:start}
html[data-app=power-design] section:has(>form):not(:has(.bar-layout))>h2,html[data-app=power-design] section:has(>form):not(:has(.bar-layout))>h2+p{grid-column:1/-1;margin:0!important}
html[data-app=power-design] section:has(>form):not(:has(.bar-layout))>form{grid-column:1;grid-row:3/span 8}
html[data-app=power-design] section:has(>form):not(:has(.bar-layout))>h2+form{grid-row:2/span 9}
html[data-app=power-design] section:has(>form):not(:has(.bar-layout))>:not(form):not(h2):not(h2+p){grid-column:2;margin:0!important}
html[data-app=field-suite] #view-commission .card:has(.check) .check{padding:8px 0!important}
html[data-app=field-suite] #codeResults{grid-template-columns:repeat(auto-fill,minmax(290px,1fr))!important}
html[data-app=study-centre] [role=radiogroup]{display:grid;grid-template-columns:1fr 1fr;gap:10px}html[data-app=study-centre] [role=radiogroup]>*{margin:0!important}
html[data-app=troubleshooting-kb] .layout{grid-template-columns:360px minmax(0,1fr)!important}
}
`;
  const page = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  const stored = () => { try { return localStorage.getItem('ewb.theme.v1') || 'system'; } catch (e) { return 'system'; } };
  const dark = matchMedia('(prefers-color-scheme: dark)'), contrast = matchMedia('(forced-colors: active)');
  function mark() {
    const root = document.documentElement, chosen = stored();
    root.dataset.app = page; root.dataset.appTheme = chosen !== 'system' ? chosen : contrast.matches ? 'contrast' : dark.matches ? 'midnight' : 'daylight';
  }
  const style = document.createElement('style'); style.id = 'ewb-app-layout'; style.textContent = css;
  // Side-by-side columns on a wide window. Elements keep their order, IDs and listeners; only their place on the page changes.
  const columns = {
    'electrician-calculator': ['main', 'three', ['#math', '#tape', '#electrical'], ['.card:has(#result)'], ['.card:has(#records)']],
    'circuit-sizing': ['main', '', ['#circuitAssistantOffer', '#circuitAssistantReview', ':scope>div.card:nth-of-type(1)', ':scope>div.card:nth-of-type(2)', ':scope>details:nth-of-type(1)', '#calculate'], ['.card:has(#result)', '.field-visual', '.field-project', ':scope>div.card:last-of-type']],
    'pull-box-calcs': ['main', '', [':scope>.grid', '.field-checks', '#fieldFab'], [':scope>.field-visual', '.foot']],
    'conduit-fill': ['main', 'wide-right', ['#setup', '#contextAssistantFill', '#conductors'], ['#results']],
    'soil-resistivity': ['main', '', [':scope>section:nth-of-type(1)', ':scope>section:nth-of-type(2)'], [':scope>section:nth-of-type(3)']],
    'existing-service-capacity': ['main', 'wide-left', [':scope>section:nth-of-type(1)', '#proposed'], [':scope>section:nth-of-type(3)']],
    'receptacle-planner': ['body', 'wide-left', [':scope>section:nth-of-type(1)'], [':scope>section:nth-of-type(2)', ':scope>section:nth-of-type(3)']],
    'industrial-commissioning': ['main', '', [':scope>.panel:nth-of-type(1)', ':scope>.panel:nth-of-type(2)'], [':scope>.panel:nth-of-type(3)']]
  };
  function arrange() {
    const plan = columns[page]; if (!plan) return;
    const [host, kind, ...groups] = plan, root = document.querySelector(host); if (!root) return;
    const sets = groups.map(list => [...new Set(list.map(q => root.querySelector(q)).filter(Boolean))]);
    if (sets.some(s => !s.length)) return;
    const grid = document.createElement('div'); grid.className = 'app-cols ' + kind; sets[0][0].before(grid);
    for (const set of sets) { const col = document.createElement('div'); col.className = 'app-col'; grid.append(col); col.append(...set); }
  }
  let next = 0;
  // A visible label sits beside each field but is not connected to it, so screen readers announce the field without a name.
  function nameFields(root) {
    for (const field of root.querySelectorAll('input,select,textarea')) {
      if (field.type === 'hidden' || field.labels?.length || field.hasAttribute('aria-label') || field.hasAttribute('aria-labelledby') || field.title) continue;
      const label = field.previousElementSibling;
      if (label?.tagName !== 'LABEL' || label.htmlFor || label.querySelector('input,select,textarea') || !label.textContent.trim()) continue;
      if (!label.id) label.id = 'ewb-label-' + ++next;
      field.setAttribute('aria-labelledby', label.id);
    }
    for (const box of root.querySelectorAll('.tablewrap:not([tabindex])')) { box.tabIndex = 0; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Table, scrolls sideways'); }
  }
  function start() {
    mark(); document.head.append(style); arrange();
    nameFields(document);
    let queued = false;
    new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; nameFields(document); }); }).observe(document.body, { childList: true, subtree: true });
  }
  // Style the page before it first paints, then keep the rules after the page's own.
  if (document.documentElement) { mark(); document.documentElement.append(style); }
  else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); mark(); document.documentElement.append(style); } }).observe(document, { childList: true });
  dark.addEventListener('change', mark);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
