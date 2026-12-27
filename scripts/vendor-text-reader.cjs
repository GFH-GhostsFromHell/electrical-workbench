'use strict';
// Copies the Tesseract text reader (Apache-2.0) and its English data into the packaged pages, so pictures are read on the device in every app.
// Usage: npm install --prefix /tmp/ocr tesseract.js-core@7.0.0 @tesseract.js-data/eng@1.0.0 --ignore-scripts && node scripts/vendor-text-reader.cjs /tmp/ocr/node_modules
// The files get .js names because the app packages serve only .html, .js and .css. The English data is gzip in base64.
const fs = require('node:fs'), path = require('node:path'), from = process.argv[2], to = path.resolve(__dirname, '../portal/src/main/resources/static');
const pinned = { 'tesseract.js-core': '7.0.0', '@tesseract.js-data/eng': '1.0.0' };
for (const [name, want] of Object.entries(pinned)) { const have = JSON.parse(fs.readFileSync(path.join(from, name, 'package.json'), 'utf8')).version; if (have !== want) throw Error(name + ' should be ' + want + ', this is ' + have); }
const write = (f, s) => { fs.writeFileSync(path.join(to, f), s); console.log(f, s.length); }, core = path.join(from, 'tesseract.js-core');
write('text-reader-core.js', '/* Tesseract OCR compiled to WebAssembly, from tesseract.js-core ' + pinned['tesseract.js-core'] + '. Includes Leptonica (BSD-2-Clause).\n' + fs.readFileSync(path.join(core, 'LICENSE'), 'utf8').replace(/\*\//g, '* /') + '*/\n' + fs.readFileSync(path.join(core, 'tesseract-core-simd-lstm.wasm.js'), 'utf8'));
write('text-reader-english.js', '/* English data for Tesseract (tessdata_best, integer version). Apache-2.0. */\n(typeof self !== "undefined" ? self : globalThis).EWBTextData="' + fs.readFileSync(path.join(from, '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')).toString('base64') + '";\n');
