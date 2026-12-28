'use strict';
// Copies the ZXing-C++ barcode reader (zxing-wasm, MIT; ZXing-C++, Apache-2.0) into the packaged pages, so codes are read on the device in every app.
// Usage: npm install --prefix /tmp/codes zxing-wasm@3.1.9 --ignore-scripts && node scripts/vendor-barcode-reader.cjs /tmp/codes/node_modules
// The WebAssembly is held as base64 in a .js file because the app packages serve only .html, .js and .css.
const fs = require('node:fs'), path = require('node:path'), from = path.join(process.argv[2], 'zxing-wasm'), to = path.resolve(__dirname, '../portal/src/main/resources/static'), want = '3.1.9';
const have = JSON.parse(fs.readFileSync(path.join(from, 'package.json'), 'utf8')).version; if (have !== want) throw Error('zxing-wasm should be ' + want + ', this is ' + have);
const licence = fs.readFileSync(path.join(from, 'LICENSE'), 'utf8').replace(/\*\//g, '* /');
const text = '/* ZXing-C++ barcode reader compiled to WebAssembly, from zxing-wasm ' + want + '. ZXing-C++ is Apache-2.0 (https://github.com/zxing-cpp/zxing-cpp).\n' + licence + '*/\n' + fs.readFileSync(path.join(from, 'dist/iife/reader/index.js'), 'utf8') + '\n(typeof self !== "undefined" ? self : globalThis).EWBCodeData="' + fs.readFileSync(path.join(from, 'dist/reader/zxing_reader.wasm')).toString('base64') + '";\n';
fs.writeFileSync(path.join(to, 'barcode-reader-core.js'), text); console.log('barcode-reader-core.js', text.length);
