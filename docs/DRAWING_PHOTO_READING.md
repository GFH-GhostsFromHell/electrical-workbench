# Reading drawings from a photo or PDF

A one-line and a panel schedule can be read from a photo, screenshot or PDF. The conduit planner and the plan tool start from a photo or drawing with the rooms highlighted. Everything is read on the device. Nothing is uploaded, no outside AI service is used, and there is no charge.

## Files
| File | Holds |
| --- | --- |
| `text-reader.js` | Runs the text reader in a worker, or in the page where a worker cannot start |
| `text-reader-core.js`, `text-reader-english.js` | Tesseract 5 as WebAssembly and its English data (Apache-2.0), about 8 MB, made by `scripts/vendor-text-reader.cjs`. Loaded only when a picture is read |
| `drawing-read-engine.js` | Straightening, lines and letters, the panel schedule and one-line readers. No page code |
| `drawing-read.js`, `.css` | Choose, square up the corners, read, check |

## How it works
1. The person drags four corners around the drawing. The page is then straightened again by its own long lines.
2. Lines and symbols are wiped before the words are read, twice, and the two readings are compared. Doubtful numbers in a ruled schedule are read again one at a time, larger. A PDF with its own text is not read as a picture.
3. Panel schedule: the heading row gives the columns. Spaces that were not read follow from the even row spacing.
4. One-line: words such as PANEL, KVA, HP or 100A/3P give the equipment. Each one is followed up its line to the next equipment or bus.
5. Every value is shown beside the picture for checking. Doubtful or missing ones are orange. Nothing reaches the drawing until the person accepts it.

## Measured on made-up drawings
`scripts/test-drawing-read-browser.cjs`: two one-lines and two schedules, each as a PDF and as a rough photo (angled, unevenly lit, noisy).

| Drawing | PDF | Rough photo |
| --- | --- | --- |
| One-line, 12 items | 12 items, 12 connections | 12 items, 12 connections |
| One-line with switchboard and transfer switch, 18 items | 18, 18 | 17 (one rating not read, marked), 18 |
| Ruled schedule, 13 circuits | 13 | 13 |
| Schedule without lines, 10 circuits | 10 | 10 |

The reader was adjusted on these same four drawings, so expect worse on others.

## Limits
- Not tried on real drawings or real phone photos. Handwriting is not read.
- One-lines must run from the supply at the top down. Sideways drawings and symbols with no words need connections set by hand.
- Wire sizes on a one-line are listed as not used.
- Loads from a schedule are planning values. Circuit kinds are guessed from names.
- HEIC files are refused with a message.

## Rooms
- **Plan a conduit run**: Take a photo or Open a drawing, highlight the room (or one box around several), enter one real length. Corners can be moved to straighten a photo.
- **Count symbols on a plan**: Highlight a room, as many as needed. Only symbols inside are counted, with a count for each room. Runs then use those devices.

## Apps
Web, Android (both editions) and Windows carry the files. On Android the photo is taken by the phone's own camera app, so the app asks for no camera permission. Android versions from before this change keep the typed conduit planner, because they cannot open a file there. The iPhone app from `main` shows the hosted pages without the Take a photo button, because opening the camera needs `NSCameraUsageDescription`, which is on the iOS release branch. That branch's `prepare-ios-worksheets.py` must add these files.
