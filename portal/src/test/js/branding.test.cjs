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
        assert.ok(read(web+name).includes('src="/favicon.svg"'), name);
    }
    assert.ok(!/brandwords|WORKBENCH</.test(read(web+'index.html')), 'the orange and white banner stays off sign-in');
    assert.ok(read(web+'index.html').includes('Built for the Canadian Electrical Code'));
    // The shared bar draws the mark itself, because the phone apps do not pack favicon.svg. It must stay the same mark.
    assert.ok(read(web+'workbench-theme.js').includes(master.split('</title>')[1].split('</svg>')[0].trim()) && !read(web+'workbench-theme.js').includes('/favicon.svg'));
});
test('every sign-in follows the theme, with the EW logo and that theme\'s picture', () => {
    const page = read(web+'index.html'), swift = read('ios-client/ElectricalWorkbench/CloudAccountSession.swift'), settings = read('windows-client-preview/MainWindow.Settings.cs');
    const xaml = read('windows-client-preview/MainWindow.xaml'), gate = xaml.slice(xaml.indexOf('x:Name="SignInPane"')), project = read('windows-client-preview/Workbench.WindowsPreview.csproj');
    const brand = read('android-client/app/src/main/java/com/gfh/electricalworkbench/WorkbenchBrand.kt'), security = read('portal/src/main/java/com/example/remoteportal/config/SecurityConfig.java');
    // The iPhone keeps its own copy of the shared sign-in colours; it must match the website's themes.
    const themes = read(web+'workbench-themes.css'), iphone = swift.slice(swift.indexOf('enum SignInStyle'), swift.indexOf('struct CloudSignInView'));
    ['daylight','midnight','workshop'].forEach((theme, i) => {
        const block = themes.slice(themes.indexOf('[data-ewb-theme='+theme+']{')).split('}')[0];
        for (const [name, token] of [['background','bg'],['surface','surface'],['text','text'],['muted','muted'],['accent','accent'],['onAccent','accent-text'],['outline','field'],['error','bad']]) {
            const row = [...iphone.match(new RegExp('var '+name+': Color \\{ pick\\((.*?)\\)'))[1].matchAll(/0x([0-9A-F]{6})/g)].map(m => m[1]);
            assert.equal('#'+row[i].toLowerCase(), block.match(new RegExp('--ewb-'+token+':(#[0-9a-f]{6})'))[1], theme+' '+name);
        }
    });
    assert.ok(!page.includes('--ewb-surface:') && !settings.includes('SignInColours') && brand.includes('surface = EWColors.card'), 'no fixed sign-in colours');
    assert.ok(page.includes('class="brand-logo" src="/favicon.svg"') && gate.includes('Source="Workbench.ico"') && swift.includes('Image("WorkbenchBrand")') && brand.includes('painterResource(R.drawable.ewb_brand_icon)'));
    // The same picture in all four apps. The website must serve it before anyone signs in.
    for (const theme of ['', 'midnight', 'workshop']) {
        const file = '/sign-in-scene'+(theme && '-'+theme)+'.webp', name = 'SignInScene'+theme.replace(/^./, c => c.toUpperCase()), droid = 'sign_in_scene'+(theme && '_'+theme);
        assert.ok(page.includes('url("'+file+'")') && security.split('"'+file+'"').length === 3, file);
        assert.ok(fs.readFileSync(path.join(repo, web+file)).equals(fs.readFileSync(path.join(repo, 'android-client/app/src/main/res/drawable-nodpi/'+droid+'.webp'))), droid);
        assert.ok(fs.readFileSync(path.join(repo, 'windows-client-preview/'+name+'.jpg')).equals(fs.readFileSync(path.join(repo, 'ios-client/ElectricalWorkbench/Assets.xcassets/'+name+'.imageset/'+name+'.jpg'))), name);
        assert.ok(brand.includes('R.drawable.'+droid+'\n') && iphone.includes('"'+name+'"') && project.includes(name+'.jpg'), theme);
    }
});
test('home shows the theme picture once in all four apps, and High Contrast has none', () => {
    const web = 'portal/src/main/resources/static/', droid = 'android-client/app/src/main/java/com/gfh/electricalworkbench/';
    for (const page of ['portal.html','start.html']) {
        const text = read(web+page), style = text.slice(text.indexOf('<style id="home-scene">')).split('</style>')[0];
        for (const file of ['home-scene','home-scene-midnight','home-scene-workshop']) assert.equal(style.split('url("/'+file+'.webp")').length, 2, page+' '+file);
        assert.ok(style.includes('html[data-ewb-theme=contrast]{--scene:none}') && style.includes('@media print'), page);
    }
    const android = read(droid+'HomeScene.kt'), swift = read('ios-client/ElectricalWorkbench/WorkbenchRoot.swift'), windows = read('windows-client-preview/MainWindow.Settings.cs');
    for (const theme of ['', 'midnight', 'workshop']) {
        assert.ok(android.includes('R.drawable.sign_in_scene'+(theme && '_'+theme)+'\n'), theme);
        assert.ok(swift.includes('"SignInScene'+theme.replace(/^./, c => c.toUpperCase())+'"'), theme);
    }
    assert.ok(android.includes('"contrast") return this') && swift.includes('case "contrast": return nil') && windows.includes('HomeScene.Visibility = id == "contrast"'));
    assert.equal([...read(droid+'MobileWorkbenchActivity.kt').matchAll(/scene = true/g)].length, 1, 'only Home has the picture on Android');
});
test('every sign-in draws the same five kinds of Toronto weather', () => {
    const web4 = read(web+'index.html'), android = read('android-client/app/src/main/java/com/gfh/electricalworkbench/SignInWeather.kt'), iphone = read('ios-client/ElectricalWorkbench/SignInWeather.swift'), windows = read('windows-client-preview/SignInSky.cs');
    for (const [name, code] of Object.entries({ web4, android, iphone, windows })) {
        for (const sky of ['clear', 'cloudy', 'fog', 'rain', 'snow']) assert.ok(code.includes("'"+sky+"'") || code.includes('"'+sky+'"'), name+' '+sky);
        for (const number of ['7548777', '6180339', '.0022', '.036']) assert.ok(code.includes(number), name+' '+number);
        assert.ok(code.includes('Environment Canada'), name+' names the source');
    }
    for (const [name, code] of Object.entries({ web4, android, iphone, windows: read('windows-client-preview/MainWindow.Shell.cs') })) assert.ok(code.includes('api/public/weather'), name);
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
