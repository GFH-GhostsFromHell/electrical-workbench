/* Consistency checks for the iOS offline 309A bank and native/tool navigation. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const ios = path.join(root, 'ios-client', 'ElectricalWorkbench');
const bank = JSON.parse(fs.readFileSync(path.join(ios, 'Resources', 'question-bank.json'), 'utf8'));
const expected = [
  'A — Common Occupational Skills',
  'B — Generating, Distribution and Service Systems',
  'C — Wiring Systems',
  'D — Motors and Control Systems',
  'E — Signalling and Communication Systems'
];
if (!Array.isArray(bank) || bank.length !== 25) throw new Error('iOS daily quiz must contain 25 questions');
for (const category of expected) {
  if (bank.filter(q => q.category === category).length !== 5) {
    throw new Error('Each of the five task categories must have five questions: ' + category);
  }
}
for (const [i, q] of bank.entries()) {
  if (!q.question || !q.explanation || !q.reference ||
      !Array.isArray(q.options) || q.options.length !== 4 ||
      !Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) {
    throw new Error('Invalid question record ' + i);
  }
}
const reference = fs.readFileSync(
  path.join(ios, '..', '..', 'android-client', 'app', 'src', 'main', 'java',
    'com', 'gfh', 'electricalworkbench', 'MobileQuestionBank.kt'), 'utf8');
for (const q of bank) {
  if (!reference.includes(q.question)) {
    throw new Error('Android study bank divergence: ' + q.question.slice(0, 70));
  }
}
const rootUI = fs.readFileSync(path.join(ios, 'WorkbenchRoot.swift'), 'utf8');
const navigation = fs.readFileSync(path.join(ios, 'WorkbenchTools.swift'), 'utf8');
for (const screen of ['BenderCalibrationView','PracticeQuizView','FabricationView','TroubleshootingOfflineView']) {
  if (!rootUI.includes(screen) && !navigation.includes(screen)) {
    throw new Error('Missing native iOS screen link: ' + screen);
  }
}
if (!rootUI.includes('PortalScreen(title: "Conduit Bender", path: "/bend-calcs.html")') ||
    !fs.readFileSync(path.join(ios, 'PortalBrowser.swift'), 'utf8').includes('browser.loadFileURL(local')) {
  throw new Error('The main iOS bender must open the bundled calculator.');
}
const pullRoute='PortalScreen(title: "Pull Box Dimensions", path: "/pull-box-calcs.html")';
if(!rootUI.includes(pullRoute)||!navigation.includes(pullRoute)||
 !fs.readFileSync(path.join(ios,'AppStorePolicy.swift'),'utf8').includes('"/pull-box-calcs.html"') || !fs.readFileSync(path.join(ios,'PortalBrowser.swift'),'utf8').includes('AppStorePolicy.allowsWorksheet(path)')||
 !fs.readFileSync(path.join(ios,'..','project.yml'),'utf8').includes('GeneratedWorksheets/pull-box-calcs.html')){
 throw new Error('The iOS pull box must use the bundled shared worksheet.');
}
// WebKit answers confirm() with Cancel, and hides alert(), unless the app shows them itself.
const browserCode = fs.readFileSync(path.join(ios, 'PortalBrowser.swift'), 'utf8');
for (const panel of ['runJavaScriptAlertPanelWithMessage', 'runJavaScriptConfirmPanelWithMessage']) {
  if (!browserCode.includes(panel)) throw new Error('Bundled worksheet questions would be ignored on iPhone: ' + panel);
}
// The page view ignores downloads and window.print(), so Export and Print need app-output.js and its two handlers.
const sharing = fs.readFileSync(path.join(ios, 'WorksheetFileSharing.swift'), 'utf8');
if (!browserCode.includes('WorksheetFileSharing.connect(') || !['"app-output.js"', '"ewbFiles"', '"ewbPrint"'].every(x => sharing.includes(x)) ||
    !fs.readFileSync(path.join(ios, '..', 'project.yml'), 'utf8').includes('GeneratedWorksheets/app-output.js')) {
  throw new Error('Export and Print would do nothing in the bundled iPhone worksheets.');
}
// A button to a page the App Store edition does not hold would only reach "unavailable in this edition".
const editionPages = fs.readFileSync(path.join(ios, 'AppStorePolicy.swift'), 'utf8').match(/bundledPaths: Set<String> = \[([^\]]+)\]/)[1].match(/\/[a-z0-9-]+\.html/g);
// These two screens show other choices in the App Store edition.
const otherChoice = { 'AccountCentreView.swift': ['/portal.html', '/account.html'], 'CloudAccountSession.swift': ['/account.html'] };
for (const file of fs.readdirSync(ios).filter(f => f.endsWith('.swift'))) {
  const code = fs.readFileSync(path.join(ios, file), 'utf8');
  for (const [, page] of code.matchAll(/PortalScreen\(title: "[^"]*", path: "([^"]+)"/g)) {
    if (!editionPages.includes(page.split(/[?#]/)[0]) && !otherChoice[file]?.includes(page) && !code.includes(`AppStorePolicy.opensPage("${page}")`)) {
      throw new Error(`${file} has a button to ${page}, which the App Store edition does not hold.`);
    }
  }
}
// The app shows alert() and confirm() only, so a bundled page must not depend on prompt().
const packaged = fs.readFileSync(path.join(root, 'scripts', 'prepare-ios-worksheets.py'), 'utf8').match(/^(?:PAGES|ASSETS)=.*$/gm).join().match(/[a-z0-9-]+\.(?:html|js)\b/g);
for (const file of packaged) {
  // The conduit planner is served only to accounts that hold it, so it is not with the public files.
  const code = fs.readFileSync(path.join(root, 'portal', 'src', 'main', 'resources', file === 'installation-route.html' ? 'enterprise' : 'static', file), 'utf8');
  if (/(?:^|[^\w.$])(?:window\.)?prompt\(/m.test(code)) throw new Error('Bundled iPhone worksheet uses prompt(): ' + file);
}
const requiredNative = [
  ['CloudAccountSession.swift', ['api/client/bootstrap', 'ELECTRICAL_CALCULATORS', 'CloudSignInView']],
  ['OfflinePowerCalculatorsView.swift', ['case transformer', 'case motor', 'case voltageDrop', 'case capacitor', 'case powerFactor', 'case fault']],
  ['NativeSafetyWorkspaceView.swift', ['Thunderstorm', 'PPEComparisonView', 'ApproachComparisonView', 'GloveInspectionView', 'SafetyMaintenanceView']],
  ['NativeWorkspacesView.swift', ['NativeLearnView', 'NativeFieldToolsView', 'NativeProjectView', 'NativeCareerView']],
  ['NativeChatGPTWorkspaceView.swift', ['/api/chatgpt/status', '/api/chatgpt/models', '/api/chatgpt/respond']],
  ['EnterpriseTeamView.swift', ['/api/enterprise/membership', '/api/enterprise/invitations', 'ENTERPRISE_TEAM_MANAGEMENT']],
];
for (const [file, required] of requiredNative) {
  const code = fs.readFileSync(path.join(ios, file), 'utf8');
  for (const symbol of required) {
    if (!code.includes(symbol)) throw new Error(file + ' missing ' + symbol);
  }
}
const androidSafety = fs.readFileSync(
  path.join(root, 'android-client', 'app', 'src', 'main', 'java',
            'com', 'gfh', 'electricalworkbench', 'SafetyWorkspace.kt'), 'utf8');
for (const name of ['Thunderstorm', 'PPE', 'Approach', 'Unsafe', 'Gloves', 'Maintenance']) {
  if (!androidSafety.includes(name)) throw new Error('Missing Android safety source ' + name);
}
const portal = JSON.parse(fs.readFileSync(
  path.join(root, 'portal', 'src', 'main', 'resources', 'static', 'ios-release.json'), 'utf8'));
if (portal.platform !== 'ios' || !/^\d+\.\d+\.\d+$/.test(portal.latestVersion) ||
    (portal.appStoreUrl && !/^https:\/\/apps\.apple\.com\//.test(portal.appStoreUrl))) {
  throw new Error('Invalid iOS release manifest');
}
// Safety/field-parity guard: stock and tool-clearance checks must not be
// silently dropped from one native client or from account profile sync.
function checkFile(relative,expected){
  const code=fs.readFileSync(path.join(root,relative),'utf8');
  for(const literal of expected){
    if(!code.includes(literal))throw new Error(relative+' missing bender parity feature: '+literal);
  }
}
checkFile('ios-client/ElectricalWorkbench/QuickBender.swift',
  ['savedMinMarkGapMm','physical bend marks overlap','marks are closer than the verified shoe spacing','10-ft stock']);
checkFile('ios-client/ElectricalWorkbench/UnifiedCircuitMath.swift',
  ['minimumCircularMilsForDrop','maximumOneWayLengthM','codeComplianceVerified = false','selectedOcpdA']);
checkFile('ios-client/ElectricalWorkbench/UnifiedCircuitSizingView.swift',
  ['UnifiedCircuitMath.calculate(input)','NOT CODE VERIFIED','Ampacity from termination column']);
checkFile('ios-client/ElectricalWorkbench/WorkbenchTools.swift',
  ['UnifiedCircuitSizingView()']);
checkFile('ios-client/ElectricalWorkbench/BenderCalibrationView.swift',
  ['minMarkGap.mm','minimumMarkGap','measuredGap * factor <= 3048']);
checkFile('ios-client/ElectricalWorkbench/AccountRecordSync.swift',
  ['"minMarkGap":defaults.double','match["minMarkGap"]']);
checkFile('android-client/app/src/main/java/com/gfh/electricalworkbench/ConduitFabricationMobile.kt',
  ['CALCULATION NOT POSSIBLE on one 10 ft EMT stick','maxStock','marks.all']);
checkFile('android-client/app/src/main/java/com/gfh/electricalworkbench/BenderCalibrationMobile.kt',
  ['minMarkGap','gapValid']);
checkFile('android-client/app/src/main/java/com/gfh/electricalworkbench/MobileAccountSync.kt',
  ['"minMarkGap"']);
checkFile('desktop-client/src/main/java/com/example/desktop/QuickConduitBendPane.java',
  ['shop marks overlap','minMarkGap','BENDS TOO CLOSE']);
checkFile('desktop-client/src/main/java/com/example/desktop/Conduit3DPreviewPane.java',
  ['has no straight length between bend arcs','Math.abs(bend.angle)<1e-8']);
checkFile('desktop-client/src/main/java/com/example/desktop/BenderCalibrationPane.java',
  ['minMarkGap','Verified minimum shoe mark spacing']);
checkFile('desktop-client/src/main/java/com/example/desktop/DesktopAccountSync.java',
  ['"minMarkGap"']);
checkFile('portal/src/main/resources/static/bender-calibration.html',
  ['id="minMarkGap"','id="minStraight"','Verified shoe clearance']);
checkFile('portal/src/main/resources/static/bend-calcs.html',
  ['id="mbGap"','id="singleShoeGap"','function mbCompute()','function applySavedCalibration()','function mbFocusUpdate()']);
console.log('Cross-platform bender safety contract passed: 10 ft stock, same-datum spacing and measured shoe profile sync.');
console.log('iOS parity validation passed: 25 questions across five categories, native safety/field/account/ChatGPT/enterprise links, release manifest valid.');
require('./validate-cross-platform-catalog.cjs').validate({iosOnly:true, requireStore:true});
