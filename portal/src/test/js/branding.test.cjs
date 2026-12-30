'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const repo = path.resolve(__dirname, '../../../..');
const read = p => fs.readFileSync(path.join(repo, p), 'utf8');
const web = 'portal/src/main/resources/static/';
function png(name, width, height) {
    const data = fs.readFileSync(path.join(repo, name));
    assert.equal(data.subarray(1,4).toString(), 'PNG', name);
    assert.equal(data.readUInt32BE(16), width, name);
    assert.equal(data.readUInt32BE(20), height, name);
    assert.equal(data[25], 2, name + ' must be opaque RGB');
}
test('web marks, favicons and approved login wording use the shared identity', () => {
    const master = read('docs/branding/ewb-icon.svg');
    assert.equal(read(web+'favicon.svg'), master);
    for (const color of ['#06254B','#FFAA00','#15CDEB','#FFFFFF']) assert.ok(master.includes(color));
    for (const name of ['index.html','account.html','portal.html']) {
        assert.ok(read(web+name).includes('href="/favicon.svg"'), name);
        // Sign-in uses the plain cyan bolt of the Android app instead of the full mark.
        if (name !== 'index.html') assert.ok(read(web+name).includes('src="/favicon.svg"'), name);
    }
    assert.ok(read(web+'index.html').includes('class="brand-bolt"'));
    assert.ok(!/brandwords|WORKBENCH</.test(read(web+'index.html')), 'the orange and white banner stays off sign-in');
    assert.ok(read(web+'index.html').includes('Built for the Canadian Electrical Code'));
    assert.ok(read(web+'workbench-theme.js').includes('src="/favicon.svg"'));
});
test('every sign-in keeps the colours and plain bolt of the Android sign-in', () => {
    const windows = read('windows-client-preview/MainWindow.Settings.cs'), swift = read('ios-client/ElectricalWorkbench/CloudAccountSession.swift');
    const pages = { web: read(web+'index.html'), windows: windows.slice(windows.indexOf('SignInColours')), iphone: swift.slice(swift.indexOf('enum SignInStyle'), swift.indexOf('struct WorkbenchBolt')).replaceAll('0x', '#') }, android = read('android-client/app/src/main/java/com/gfh/electricalworkbench/WorkbenchBrand.kt');
    const scheme = android.slice(android.indexOf('darkColorScheme('), android.indexOf('val window'));
    const colors = [...scheme.matchAll(/Color\(0xFF([0-9A-F]{6})\)/g)].map(m => '#' + m[1]).filter(c => c !== '#FFE15C');
    assert.ok(colors.length >= 9);
    for (const [name, page] of Object.entries(pages)) for (const color of colors) assert.ok(page.toUpperCase().includes(color), name + ' ' + color);
    const xaml = read('windows-client-preview/MainWindow.xaml'), gate = xaml.slice(xaml.indexOf('x:Name="SignInPane"'));
    assert.ok(gate.includes('M13.5,2 L4.5,13.5') && swift.includes('WorkbenchBolt()'));
    assert.ok(!/WORKBENCH"|Workbench\.ico|#FFAA00/.test(gate) && !swift.includes('Text("WORKBENCH")'), 'the orange and white banner stays off sign-in');
});
test('native applications reference the shared branding resources', () => {
    const android='android-client/app/src/';
    for (const variant of ['main','playRelease','playQa']) {
        const manifest=read(android+variant+'/AndroidManifest.xml');
        assert.ok(manifest.includes('android:icon="@mipmap/ewb_launcher"'), variant);
        assert.ok(manifest.includes('android:roundIcon="@mipmap/ewb_launcher"'), variant);
    }
    const vector=read(android+'main/res/drawable/ewb_brand_icon.xml');
    for (const color of ['#06254B','#FFAA00','#15CDEB','#FFFFFF']) assert.ok(vector.includes(color));
    assert.equal(vector,read(android+'playRelease/res/drawable/ew_play_icon.xml'));
    assert.equal(vector,read(android+'main/res/mipmap-anydpi/ewb_launcher.xml'));
    assert.ok(read(android+'main/res/mipmap-anydpi-v26/ewb_launcher.xml').includes('@drawable/ewb_launcher_foreground'));
    const ios='ios-client/ElectricalWorkbench/Assets.xcassets/';
    assert.ok(read('ios-client/project.yml').includes('ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon'));
    assert.equal(JSON.parse(read(ios+'AppIcon.appiconset/Contents.json')).images[0].filename,'AppIcon.png');
    assert.ok(read('windows-client-preview/MainWindow.xaml').includes('Source="Workbench.ico"'));
});
test('store and native files have the correct dimensions and opaque store backgrounds', () => {
    png('docs/branding/play-store-icon.png',512,512);
    png('docs/branding/play-feature-graphic.png',1024,500);
    png('ios-client/ElectricalWorkbench/Assets.xcassets/AppIcon.appiconset/AppIcon.png',1024,1024);
    png(web+'apple-touch-icon.png',180,180);
    for (const p of [web+'favicon.ico','windows-client-preview/Workbench.ico']) {
        const data=fs.readFileSync(path.join(repo,p));
        assert.equal(data.readUInt16LE(2),1,p);
        assert.ok(data.readUInt16LE(4)>=3,p);
    }
});
