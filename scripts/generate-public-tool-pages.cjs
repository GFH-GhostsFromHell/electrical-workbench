'use strict';
/* Writes the public page for each calculator: node scripts/generate-public-tool-pages.cjs
   Anyone can read these, so search engines can list them. The calculators themselves still need a sign-in.
   Rules: every number in an example must be one the tool gives, or plain arithmetic a reader can repeat. public-tool-pages.test.cjs
   repeats it. No Code tables or Code wording. Pictures are the tool's own screen, in static/tools, cropped so no table shows. */
const fs = require('node:fs'), path = require('node:path');
const PAGES = [
  { slug: 'conduit-bending-calculator', name: 'Conduit bending calculator', tool: '/bend-calcs.html', img: 'conduit-bending', alt: 'Side view of a 30 degree conduit offset with a 1 5/8 inch rise, 3 1/4 inches between marks and 7/16 inch shrink',
    title: 'Conduit bending calculator: offsets, saddles and 90s', desc: 'Get pencil marks, spacing and shrink for conduit offsets, box offsets, 3 and 4 bend saddles, 90° stub-ups and kicks. Inches to 1/16 or millimetres.',
    lead: 'Pick the bend, enter what you measured, and get the pencil marks in the order you bend them.',
    does: ['Obstruction offsets, box offsets and kicked 90s', '90° stub-ups, back-to-back 90s and goosenecks', 'Three-bend and four-bend saddles', 'Spacing, shrink and each mark from the end of the pipe, with a 2D drawing and a 3D view'],
    ex: ['An offset with a 1⅝ in rise, using 30° bends:', ['Spacing between marks = rise ÷ sin 30° = 1.625 ÷ 0.5 = 3.25 in, or 3¼ in', 'Shrink = rise × (1 ÷ sin 30° − 1 ÷ tan 30°) = 1.625 × 0.268 = 0.435 in, or about 7⁄16 in']],
    check: 'Take-up, gain and the shoe markings belong to your own bender. Use the matching shoe, try the bend on scrap, and measure the finished pipe.', more: ['conduit-fill-calculator', 'pull-box-sizing-calculator', 'box-fill-calculator'] },
  { slug: 'voltage-drop-calculator', name: 'Wire size and voltage drop calculator', tool: '/circuit-sizing.html', img: 'voltage-drop', alt: 'A 600 volt circuit with a 50 amp breaker and 40 amp load, losing 2.81 volts over 40 metres',
    title: 'Wire size and voltage drop calculator for Canada', desc: 'Enter the load, voltage and distance to compare wire sizes and see the voltage drop, for 120, 208, 347 and 600 V circuits in copper or aluminum.',
    lead: 'Enter the load and the distance. See whether the wire carries it, and how much voltage is lost on the way.',
    does: ['Single-phase and three-phase circuits, with buttons for 120, 208, 347 and 600 V', 'Copper or aluminum, from 14 AWG to 1000 kcmil', 'Voltage lost, as volts and as a percentage', 'The smallest size that fits, and the longest run it allows'],
    ex: ['A 40 A three-phase load at 600 V, 40 m away, on 4 AWG copper at about 1.014 Ω per km when warm:', ['Drop = 1.732 × current × length × resistance = 1.732 × 40 × 0.040 × 1.014 = 2.81 V', '2.81 ÷ 600 = 0.47% of the supply voltage'], 'On a single-phase circuit, use 2 in place of 1.732, because the current goes out and back.'],
    check: 'Hot rooms, crowded conduit and terminal temperature ratings all lower what a wire can carry. Confirm the size in your Code book.', more: ['motor-circuit-calculator', 'ev-charger-circuit-calculator', 'transformer-sizing-calculator'] },
  { slug: 'box-fill-calculator', name: 'Box fill calculator', tool: '/box-fill.html', img: 'box-fill', alt: 'A 4 inch square box drawn with four number 14 conductors and one device',
    title: 'Electrical box fill calculator, metric and CEC based', desc: 'Add the wires, devices, connectors and fixture studs in an outlet or junction box and see how much of the marked volume is used.',
    lead: 'Add what goes in the box and see how much of its marked volume is left.',
    does: ['Mixed wire sizes in the same box', 'Device straps, wire connectors, fixture studs and hickeys', 'Extension rings and custom marked volumes', 'A search for common boxes by name or part number, with a picture of what is inside'],
    ex: ['A 4 in square box, 1½ in deep, marked 344.1 mL, holding four No. 14 wires and one device:', ['The tool counts 98.4 mL for the wires and 49.2 mL for the device', '98.4 + 49.2 = 147.6 mL used', '344.1 − 147.6 = 196.5 mL left']],
    check: 'Use the volume marked on your box. Passing on volume does not prove everything will physically fit, so check the depth of the device too.', more: ['conduit-fill-calculator', 'pull-box-sizing-calculator', 'conduit-bending-calculator'] },
  { slug: 'conduit-fill-calculator', name: 'Conduit fill calculator', tool: '/conduit-fill.html', img: 'conduit-fill', alt: 'Cross-section of a 27 trade size EMT with three 12 AWG wires and one 10 AWG wire at 9.37 percent fill',
    title: 'Conduit fill calculator: EMT, PVC, rigid and flexible', desc: 'See if your wires fit. Mix wire sizes in EMT, rigid PVC, rigid metal, ENT, flexible or HDPE conduit and get the percentage fill with a cross-section.',
    lead: 'Mix wire sizes in one conduit and see the percentage fill, with the wires drawn inside it.',
    does: ['EMT, rigid metal, rigid PVC, ENT, HDPE and flexible conduit', 'Trade sizes from 16 to 103', 'Several wire sizes together, or your own cable area', 'A cross-section in 2D, or in 3D that you can turn'],
    ex: ['Three 12 AWG wires of 11.6 mm² and one 10 AWG wire of 15.7 mm² in EMT with a 26.2 mm inside diameter:', ['Wire area = 3 × 11.6 + 15.7 = 50.5 mm²', 'Inside area = π × 26.2² ÷ 4 = 539 mm²', 'Fill = 50.5 ÷ 539 = 9.37%']],
    check: 'The outside diameter depends on the insulation, so use the maker’s data for your wire. A legal fill can still be a hard pull on a long run with many bends.', more: ['pull-box-sizing-calculator', 'conduit-bending-calculator', 'voltage-drop-calculator'] },
  { slug: 'pull-box-sizing-calculator', name: 'Pull box sizing calculator', tool: '/pull-box-calcs.html', img: 'pull-box', alt: 'Pull box layout with one conduit entry on the left wall and one on the right wall',
    title: 'Pull box sizing calculator: straight, angle and U pulls', desc: 'Work out the smallest inside dimensions for a pull box from the conduits entering each wall. Straight, angle, U and mixed pulls, in mm or inches.',
    lead: 'Put each conduit on the wall it enters and get the smallest inside dimensions.',
    does: ['Straight pulls, angle pulls, U pulls and mixtures', 'Several conduits and several rows on a wall', 'Entries on the back wall', 'A layout in 2D and 3D, in millimetres or inches'],
    ex: ['A straight pull with one trade size 53 conduit on each side:', ['The tool uses 8 times the largest trade size for a straight pull', '8 × 53 = 424 mm, or 16.69 in, between the two walls']],
    check: 'This is for insulated wires of No. 4 AWG and larger. Also leave room for bushings and locknuts, the space between entries, and the bend radius of the cable.', more: ['conduit-fill-calculator', 'box-fill-calculator', 'conduit-bending-calculator'] },
  { slug: 'motor-circuit-calculator', name: 'Motor circuit calculator', tool: '/calculators.html?section=s28&tab=0', img: 'motor-circuit', alt: 'A motor circuit from supply to fuse, disconnect, starter and motor, sized for 34 amps',
    title: 'Motor circuit calculator: wire, fuse, overload, disconnect', desc: 'Enter the motor nameplate current to size the wire, fuse or breaker, overload and disconnect for AC and DC motors, compressors and motor groups.',
    lead: 'Start from the nameplate and get the wire, fuse or breaker, overload and disconnect for the motor.',
    does: ['Single-phase and three-phase AC motors, and DC motors', 'Time-delay fuses, non-time-delay fuses and breakers', 'Several motors on one splitter, with a tap length for each', 'Refrigeration and air conditioning compressors'],
    ex: ['A continuous-duty motor with a 34 A nameplate and a 1.15 service factor, on time-delay fuses:', ['Wire: 34 × 1.25 = 42.5 A or more', 'Overload: 34 × 1.25 = 42.5 A', 'Fuse: 34 × 1.75 = 59.5 A at most, so the tool picks the 50 A size below it', 'Disconnect: 34 × 1.15 = 39.1 A or more']],
    check: 'Use the motor’s own nameplate. Drives, soft starters, hermetic compressors and unusual duty cycles have their own instructions.', more: ['voltage-drop-calculator', 'transformer-sizing-calculator', 'one-line-diagram-tool'] },
  { slug: 'transformer-sizing-calculator', name: 'Transformer sizing calculator', tool: '/guided-calculators.html?tool=xfmr', img: 'transformer', alt: 'A 75 kVA three-phase transformer, 600 to 208 volts, with the current and wire size on each side',
    title: 'Transformer calculator: kVA to amps, wire and breakers', desc: 'Turn transformer kVA into primary and secondary amps, then see wire ampacity, fuse or breaker options and the approximate fault current.',
    lead: 'Turn kVA into amps on both sides, then see the wire, protection and fault current.',
    does: ['Single-phase and three-phase transformers', 'Banks of three equal units, and open delta', 'Wire ampacity and fuse or breaker options for both sides', 'Approximate fault current from the percent impedance'],
    ex: ['A 75 kVA three-phase transformer, 600 V to 208 V, with 3% impedance:', ['Primary = 75 000 ÷ (1.732 × 600) = 72.2 A', 'Secondary = 75 000 ÷ (1.732 × 208) = 208.2 A', 'Fault current at the secondary = 208.2 ÷ 0.03, or about 6,940 A']],
    check: 'The fault current assumes a very strong supply and leaves out the cable. Use the impedance on the nameplate, and get an engineered study where one is required.', more: ['motor-circuit-calculator', 'one-line-diagram-tool', 'voltage-drop-calculator'] },
  { slug: 'service-size-calculator', name: 'Service size calculator', tool: '/guided-calculators.html?tool=service', img: 'service-size', alt: 'A 150 square metre house with a range, giving a 24 kilowatt calculated load and a 100 amp service',
    title: 'Electrical service size calculator for Canadian homes', desc: 'Work out the calculated load and service current for a house, apartment, school, hotel, hospital or shop, including heating, air conditioning and EV charging.',
    lead: 'Pick the building, enter its size and big loads, and see the calculated load and service current.',
    does: ['Houses, apartments, schools, hospitals, hotels and industrial buildings', 'Electric heating, air conditioning and heat pumps, including interlocked ones', 'Ranges, tankless water heaters, pools, hot tubs and EV charging', 'What each part adds to the total'],
    ex: ['A house with 150 m² of living area and a 12 kW range, at 240 V:', ['The tool counts 6 kW for the area and 6 kW for the range, 12 kW in all', 'It then applies its 24 kW minimum for a house this size', '24 000 ÷ 240 = 100 A']],
    check: 'Your utility and inspection authority have the final say on a service. In Ontario, file a notification with the Electrical Safety Authority before the work.', more: ['ev-charger-circuit-calculator', 'panel-schedule-tool', 'voltage-drop-calculator'] },
  { slug: 'ev-charger-circuit-calculator', name: 'EV charger and hot tub circuit calculator', tool: '/home-circuits.html', img: 'ev-charger', alt: 'An EV charger 15 metres from the panel on 8 AWG copper with a 40 amp breaker',
    title: 'EV charger breaker and wire size calculator', desc: 'Find the breaker, wire size and voltage drop for a home EV charger or hot tub, and check whether the service has room for it.',
    lead: 'Enter the charging current and the distance from the panel to get the breaker, wire and voltage drop.',
    does: ['Wired-in chargers, plug-in chargers and hot tubs', 'Breaker type and size, and copper or aluminum wire', 'Voltage drop over the run', 'A check of the room left on the service'],
    ex: ['A 32 A wired-in charger at 240 V:', ['Power = 32 × 240 = 7680 W, or 7.7 kW', 'Breaker = 32 × 1.25 = 40 A, because a car can charge for hours']],
    check: 'Follow the charger maker’s instructions, protect the charger from vehicles, and file a notification where your province requires one. Ask a licensed electrician if you are not one.', more: ['service-size-calculator', 'voltage-drop-calculator', 'panel-schedule-tool'] },
  { slug: 'underground-cable-depth-calculator', name: 'Underground cable depth calculator', tool: '/burial-depth.html', img: 'burial-depth', alt: 'Trench cross-section showing 450 mm of cover and a trench bottom 588 mm below grade',
    title: 'Underground cable and conduit burial depth calculator', desc: 'Plan cover and trench depth for buried cable or conduit, low and high voltage, with or without vehicle traffic. Shows how deep to dig.',
    lead: 'Pick the voltage, wiring method and traffic. See the cover you need and how deep to dig.',
    does: ['Low-voltage and high-voltage circuits', 'Conduit, armoured cable and unarmoured cable', 'Areas with and without vehicles', 'Trench bottom depth, including the bedding and the size of the pipe'],
    ex: ['A 600 V circuit in conduit with no vehicle traffic. The conduit is 63 mm outside, on 75 mm of bedding:', ['The tool’s reference cover is 450 mm, measured to the top of the conduit', 'Trench bottom = 450 + 63 + 75 = 588 mm below finished grade']],
    check: 'Get your locates before you dig. Rock, slabs, pools, shared trenches and utility-owned cable have their own requirements, and local rules can ask for more cover.', more: ['conduit-fill-calculator', 'voltage-drop-calculator', 'service-size-calculator'] },
  { slug: 'panel-schedule-tool', name: 'Panel schedule and panel designer', cap: 'From the tool itself: a new panel, ready for its breakers.', tool: '/one-line.html?panel=new', img: 'panel-designer', alt: 'Panel designer with an empty 42 space, 120/240 volt panel and a list of breakers to add',
    title: 'Panel schedule maker and electrical panel designer', desc: 'Lay out breakers in a panel, balance the legs, draw the circuit wiring, feed other panels and print the panel schedule.',
    lead: 'Drop breakers into the panel, see the load on each leg, and print the schedule.',
    does: ['Single-pole, two-pole, tandem, GFCI and AFCI breakers', 'Load on each phase and on the neutral', 'Circuit wiring drawn for each breaker, and feeders to other panels', 'A schedule you can edit and print or save as a PDF'],
    ex: ['A 120/240 V panel with 40 A on one leg and 30 A on the other, all plain resistive loads such as heaters:', ['Neutral current = 40 − 30 = 10 A', 'Moving 5 A from the busy leg to the other makes both 35 A, and the neutral 0 A']],
    check: 'Electronic loads can add neutral current even when the legs balance. Use only breakers the panel label lists.', more: ['service-size-calculator', 'one-line-diagram-tool', 'ev-charger-circuit-calculator'] },
  { slug: 'one-line-diagram-tool', name: 'One-line diagram tool', tool: '/one-line.html', img: 'one-line', alt: 'One-line diagram of a small 600 volt shop with a transformer, compressor and unit heater on a splitter',
    title: 'One-line diagram tool: draw, load and fault current', desc: 'Draw a single-line electrical diagram with transformers, splitters, panels and motors, and see load, wire sizes, voltage and fault current on it.',
    lead: 'Connect the equipment and the numbers appear on the drawing: load, wire size, voltage and fault current.',
    does: ['Utilities, generators, transformers, switchgear, MCCs, splitters, panels, motors and drives', 'Load, sizes, fault current and voltage shown on the drawing', 'Ready-made examples, from a house panel to an industrial plant', 'Start from a photo or a PDF of an existing drawing'],
    ex: ['The small shop example has three circuits on a 600 V splitter: 24.3 A, 27.2 A and 19.5 A.', ['Added as plain numbers: 24.3 + 27.2 + 19.5 = 71.0 A', 'The drawing shows 69.2 A'], 'The difference is power factor. A motor’s current peaks at a different moment than a heater’s, so the total is less than the plain sum.'],
    check: 'Load, short circuit and coordination results are planning estimates. They are not a stamped study or an arc flash study.', more: ['transformer-sizing-calculator', 'motor-circuit-calculator', 'panel-schedule-tool'] }
];
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const CSS = '*{box-sizing:border-box}body{font:1.05rem/1.6 system-ui,sans-serif;margin:0;background:var(--ewb-bg,#f2f6fb);color:var(--ewb-text,#14283e)}header{background:#132a3c}header>div{max-width:62rem;margin:auto;padding:.5rem 1rem;display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center;justify-content:space-between}header a{color:#f4fbff;text-decoration:none;display:inline-flex;align-items:center;gap:10px;min-height:44px}header .home{font-weight:700}header nav{display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center}main{max-width:62rem;margin:auto;padding:1.5rem 1rem 3rem}h1{font-size:clamp(1.7rem,5vw,2.3rem);margin:.3rem 0 .6rem}h1,h2{line-height:1.2}h2{font-size:1.3rem;margin:2rem 0 .5rem}main a{color:var(--ewb-accent,#145a7f)}.lead{font-size:1.2rem;max-width:44rem;margin:0 0 1rem}p,li{max-width:44rem}li{margin:.3rem 0}.go{display:flex;flex-wrap:wrap;gap:12px;margin:1.2rem 0}.go a{display:inline-flex;align-items:center;min-height:48px;padding:10px 18px;border:1px solid var(--ewb-accent,#145a7f);border-radius:9px;font-weight:700;text-decoration:none}html[data-ewb-theme]:not([data-app]) body main .go a:first-child,.go a:first-child{background:var(--ewb-accent,#145a7f);color:var(--ewb-accent-text,#fff)!important}figure{margin:1.5rem 0}figure img{display:block;width:auto;max-width:100%;max-height:30rem;height:auto;border:1px solid var(--ewb-border,#d0dbe5);border-radius:10px;background:#fff}figcaption,.muted{color:var(--ewb-muted,#4a5d70);font-size:.95rem}.note{border-left:4px solid var(--ewb-accent,#145a7f);padding:.1rem 0 .1rem 1rem}.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr));gap:14px;padding:0;list-style:none}html[data-ewb-theme]:not([data-app]) body main .list a,.list a{display:block;height:100%;padding:14px 16px;border:1px solid var(--ewb-border,#d0dbe5);border-radius:10px;background:var(--ewb-surface,#fff);color:var(--ewb-text,#14283e)!important;text-decoration:none}html[data-ewb-theme]:not([data-app]) body main .list b,.list b{display:block;color:var(--ewb-accent,#145a7f)!important}a:focus-visible{outline:3px solid var(--ewb-focus,#bd7600);outline-offset:2px}footer{margin-top:2.5rem;display:flex;flex-wrap:wrap;gap:6px 18px}footer a{padding:10px 0}';
const SITE = 'https://electricalworkbench.ca';
/* Where the page sits, for the line above the title in search results. No SoftwareApplication: Google wants ratings with it, and there are none. */
const trail = steps => JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: steps.map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + at })) });
const page = (title, desc, at, steps, img, body) => `<!doctype html>
<html lang="en-CA"><head><meta charset="utf-8"><script src="/workbench-theme.js"></script><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | Electrical Workbench</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Electrical Workbench"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${at}"><meta property="og:image" content="${SITE}/tools/${img}"><meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large"><link rel="canonical" href="${SITE}${at}">
<script type="application/ld+json">${trail(steps)}</script>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>${CSS}</style><link rel="stylesheet" href="/workbench-themes.css"></head>
<body><header><div><a class="home" href="/"><img src="/favicon.svg" alt="" width="32" height="32">Electrical Workbench</a><nav aria-label="Site"><a href="/tools">Calculators</a><a href="/downloads">Apps</a><a href="/">Sign in</a></nav></div></header>
<main>${body}
<footer><a href="/tools">All calculators</a><a href="/blog">Blog</a><a href="/downloads">Downloads</a><a href="/support">Support</a><a href="/privacy">Privacy policy</a><a href="/terms">Terms of service</a></footer>
</main></body></html>
`;
const NOTE = 'Electrical Workbench is a planning and study aid built around the 2024 Canadian Electrical Code. It is not a Code approval, and CSA Group did not produce or approve it. Each tool says which of its values have not been confirmed against a licensed copy. Check every result against the adopted Code, the equipment markings and your inspection authority.';
/* Width and height from the file, so the page does not jump while the picture loads. WebP, lossy. */
function size(file) { const b = fs.readFileSync(file); if (b.toString('latin1', 12, 16) !== 'VP8 ') throw Error(file + ' is not a lossy WebP'); return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; }
function render(root) {
  const by = Object.fromEntries(PAGES.map(p => [p.slug, p])), out = {}, card = p => `<li><a href="/tools/${p.slug}"><b>${p.name}</b>${p.lead}</a></li>`;
  for (const p of PAGES) {
    const [w, h] = size(path.join(root, p.img + '.webp'));
    out[p.slug + '.html'] = page(p.title, p.desc, '/tools/' + p.slug, [['Electrical Workbench', '/'], ['Calculators', '/tools'], [p.name, '/tools/' + p.slug]], p.img + '.webp', `
<h1>${p.name}</h1>
<p class="lead">${p.lead}</p>
<div class="go"><a href="/account.html#signup">Create a free account</a><a rel="nofollow" href="${esc(p.tool)}">I have an account: open it</a></div>
<p class="muted">This calculator is included in the free plan. It works in your browser and in the Windows and Android apps.</p>
<figure><img src="/tools/${p.img}.webp" width="${w}" height="${h}" alt="${esc(p.alt)}"><figcaption>${p.cap || 'From the tool itself, with the numbers in the example below.'}</figcaption></figure>
<h2>What it works out</h2>
<ul>${p.does.map(x => `<li>${x}</li>`).join('')}</ul>
<h2>Worked example</h2>
<p>${p.ex[0]}</p>
<ul>${p.ex[1].map(x => `<li>${x}</li>`).join('')}</ul>${p.ex[2] ? `\n<p>${p.ex[2]}</p>` : ''}
<h2>Before you use the answer</h2>
<p>${p.check}</p>
<p class="note">${NOTE}</p>
<h2>Related calculators</h2>
<ul class="list">${p.more.map(s => card(by[s])).join('')}</ul>`);
  }
  out['index.html'] = page('Electrical calculators for Canadian electricians', 'Electrical calculators built around the 2024 Canadian Electrical Code: conduit bending, box fill, voltage drop, motors, transformers, services, EV chargers and more.', '/tools', [['Electrical Workbench', '/'], ['Calculators', '/tools']], 'share.png', `
<h1>Electrical calculators for Canadian electricians</h1>
<p class="lead">Built around the 2024 Canadian Electrical Code, for the field and the office. Each page explains one calculator and works through an example.</p>
<div class="go"><a href="/account.html#signup">Create a free account</a><a href="/">Sign in</a></div>
<ul class="list">${PAGES.map(card).join('')}</ul>
<p class="note">${NOTE}</p>`);
  return out;
}
module.exports = { PAGES, render };
if (require.main === module) {
  const root = path.join(__dirname, '../portal/src/main/resources/static/tools');
  for (const [f, html] of Object.entries(render(root))) fs.writeFileSync(path.join(root, f), html);
  console.log(PAGES.length + ' calculator pages and the list written.');
}
