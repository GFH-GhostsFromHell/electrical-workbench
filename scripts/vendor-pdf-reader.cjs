'use strict';
// Copies Mozilla PDF.js (Apache-2.0) into the packaged pages, so plans open without a connection in every app.
// Usage: npm install --prefix /tmp/pdf pdfjs-dist@6.5.438 --ignore-scripts && node scripts/vendor-pdf-reader.cjs /tmp/pdf/node_modules/pdfjs-dist
// The version must match the pdfjs-dist version in portal/pom.xml. The files get .js names because the app packages serve only .html, .js and .css.
const fs = require('node:fs'), path = require('node:path'), from = process.argv[2], to = path.resolve(__dirname, '../portal/src/main/resources/static');
const pinned = /<artifactId>pdfjs-dist<\/artifactId><version>([\d.]+)</.exec(fs.readFileSync(path.resolve(__dirname, '../portal/pom.xml'), 'utf8'))[1], have = JSON.parse(fs.readFileSync(path.join(from, 'package.json'), 'utf8')).version;
if (pinned !== have) throw Error('portal/pom.xml pins ' + pinned + ', this is ' + have);
const once = (s, a, b) => { if (s.split(a).length !== 2) throw Error('Expected one ' + a); return s.replace(a, b); }, read = f => fs.readFileSync(path.join(from, f), 'utf8'), write = (f, s) => { fs.writeFileSync(path.join(to, f), s); console.log(f, s.length); };
write('pdf-reader.js', read('legacy/build/pdf.min.mjs'));
write('pdf-reader-worker.js', once(once(read('legacy/build/pdf.worker.min.mjs'), 'jbig2_nowasm_fallback.js', 'pdf-reader-jbig2.js'), 'openjpeg_nowasm_fallback.js', 'pdf-reader-jpeg2000.js'));
const licence = f => '/*\n' + read('wasm/' + f).replace(/\*\//g, '* /') + '*/\n';
write('pdf-reader-jbig2.js', licence('LICENSE_PDFJS_JBIG2') + licence('LICENSE_JBIG2') + read('wasm/jbig2_nowasm_fallback.js'));
write('pdf-reader-jpeg2000.js', licence('LICENSE_PDFJS_OPENJPEG') + licence('LICENSE_OPENJPEG') + read('wasm/openjpeg_nowasm_fallback.js'));
