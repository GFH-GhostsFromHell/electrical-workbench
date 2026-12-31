# Find a Part

`part-finder.html` (`part-finder.js`, `part-finder-engine.js`, `barcode-reader-core.js`). Catalogue ID `part-finder`. Three ways in: Photo, Type it, Measure.

## What it does
- **Photo:** reads every barcode in the picture (UPC, EAN, ITF, Code 128/39, GS1, QR, Data Matrix), then the words. Levels a leaning label, tries all four ways up and handles light print on a dark jacket. More pictures of the same part add to the result.
- **Type it:** a barcode number, part number, cable legend or label words. A USB or Bluetooth barcode scanner that types works here.
- **Measure:** a loose screw, bolt, nut, washer, rod or anchor from its size, thread, length, head marks and drive.
- **From a worksheet:** a tool can hand over a part it suggests, already filled in ([SUGGESTED_PARTS.md](SUGGESTED_PARTS.md)).
- Shows the maker, part number, printed ratings, usual use, and links to the maker's page, manual and web results. The links are searches.
- **Saved parts** go in `designReports` (`tool: part-finder`), so they sync like other saved work. A saved barcode or part number is recognized on the next scan, with its notes and manual link.

## What stays on the device
Pictures are read on the device with ZXing-C++ and Tesseract, both packaged in the apps. Nothing is sent until a button is pressed. Searches carry the maker, part number, name and barcode number. Serial, lot, order, date and customer lines are left out of searches and of the ChatGPT question.

## ChatGPT
The question is shown and can be edited first. It can be sent through the person's own connected ChatGPT account on the website (existing `/api/chatgpt` routes, not set up as of 2026-12-27), opened in ChatGPT, copied, or shared with the photo where the browser allows it. There is no paid AI service and no key in this tool. ChatGPT opens with the question in its web address, so the question is only the part details shown.

## Limits
- A barcode holds a number, not a description. No product database is connected, so an unknown barcode with no label gives a search, not a name.
- A loose screw or washer cannot be recognized from a photo. Measure it.
- "Usual use" describes that kind of part. The maker's sheet gives the intended use and limits.
- Only printed or measured values are shown. A mark read as CSA or UL is text that was read, not proof of approval.
- Tested on made-up labels, not real photos. Real labels, curved cable jackets and glare still need field testing.
- Live video scanning is not included. The apps have no camera permission; the phone's camera app takes the picture.

## Data
- Threads: standard UNC, UNF and ISO coarse sizes. Tap drill is outside diameter less one thread pitch, shown as "about".
- Wrench sizes are the usual hex heads. Heavy and older hardware differs.
- Head marks: SAE J429 (3 lines Grade 5, 6 lines Grade 8), ISO 898-1 classes, and ASTM and stainless stamps. Compared with published charts from Portland Bolt, Albany County Fasteners and Mutual Screw on 2026-12-27.
- Cable types: short descriptions of construction. No Code table or permission is reproduced or implied. **Unverified** against the current CSA cable standards.
- Maker names, brand ownership and website names are from general knowledge and are used only to aim a search.

## Apps
| App | State |
| --- | --- |
| Web | Works; browser tested |
| Android | Packaged, offline reading. The Play edition may now open `www.google.com` and `chatgpt.com`; that widening needs the owner's review |
| Windows | Packaged, offline reading. Links open in the browser |
| iPhone | App Store branch (#228): packaged, offline reading. The two sites were added there too; that widening needs the owner's review |

`scripts/vendor-barcode-reader.cjs` makes `barcode-reader-core.js`. Tests: `part-finder.test.cjs`, `scripts/test-part-finder-browser.cjs`.

## Next, needs owner approval
1. An AI lookup in the app that reads the photo, searches the web and returns the exact part with sources. Needs a paid key, a monthly limit, and a privacy notice.
2. A product database for barcodes. Usually a monthly fee; check its coverage of electrical parts first.
