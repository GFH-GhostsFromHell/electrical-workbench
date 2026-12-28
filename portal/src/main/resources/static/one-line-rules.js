/*
 * Panel designer: the Code rules its checks lean on. Summaries in our own words, never Code text.
 * status: 'published'  the rule number and meaning were compared with a published source, not with the licensed Code.
 *         'in-app'     already used by an Electrical Workbench worksheet; see docs/CEC2024_CALCULATOR_VERIFICATION_REGISTER.md.
 *         'verify'     the practice is sound but no rule number is confirmed, so none is given.
 * Nothing here is marked verified: that needs the licensed CSA C22.1:24 text and the Ontario amendments.
 */
(function (root) {
'use strict';
const EDITION = 'CSA C22.1:24', PLACE = 'Canada. Check the Ontario Electrical Safety Code amendments';
const row = (id, rule, topic, applies, does, exceptions, status, source) => ({ id, edition: EDITION, jurisdiction: PLACE, rule, topic, applies, does, exceptions, status, source });
const LIST = [
  row('disconnect', '14-010(b)', 'One operation opens every hot of a circuit', 'Multi-wire branch circuits, split receptacles, two-pole and three-pole loads', 'Asks for a common-trip breaker or handle tie on circuits that share a neutral', 'Multi-wire circuits that feed only fixed lighting or receptacles that are not split, each on one hot and the neutral', 'published', 'Rule 14-010 as quoted by IAEI Magazine (2015) and summarized in the 26th edition road map, Electrical Industry News Week'),
  row('handle', '14-302', 'A breaker opens all its hots with one handle', 'Two-pole and three-pole breakers', 'Holds multi-pole breakers and ties to adjacent spaces', 'Single-pole breakers where 14-010(b) allows them', 'published', 'Published quotations of Rule 14-302'),
  row('continuity', '4-022(3), 4-030(4)', 'A shared neutral does not run through a device', 'Multi-wire branch circuits', 'Marks every device the shared neutral passes, so it is spliced and pigtailed', 'None used here', 'published', 'CSA memorandum of revisions MOR-26-1 for the 2024 CE Code'),
  row('neutral', '4-018', 'Neutral carries the unbalanced load', 'Shared and feeder neutrals', 'Compares neutral current with its wire, and the panel neutral with the largest load on any one phase. No reduction for non-linear load on a three-phase four-wire system', 'Demand factor over 200 A is not applied here', 'published', 'Technical Safety BC bulletin IB-EL 2016-06 and published summaries'),
  row('counted', '4-004', 'When a neutral counts as a current-carrying conductor', 'Two hots and a neutral from a three-phase four-wire system, and triplen harmonics', 'Says when to count the neutral before correcting for grouping. The factor is entered by the user', 'A neutral that carries only unbalanced current is not counted', 'published', 'IAEI Magazine, July 2013, and Alberta STANDATA 21-ECB-004'),
  row('receptacle', '14-600', 'A receptacle is not on a larger breaker', 'Receptacles', 'Stops a 15 A receptacle on a 20 A circuit', 'Where another section allows it, such as some welder receptacles', 'published', 'IAEI Magazine, Canadian Corner'),
  row('continuous', '8-104', 'Continuous load against the breaker', 'Loads marked continuous', 'Breaker at least load ÷ 0.8 for equipment not marked for 100 %', 'Equipment marked for continuous operation at 100 %', 'in-app', 'Verification register, one-line branch circuits'),
  row('outlets', '8-304', 'Outlets on a circuit', 'Lighting and receptacle circuits without a known load', 'Up to 12 outlets on 15 A and 16 on 20 A', 'Circuits where the connected load is known', 'in-app', 'Verification register, one-line branch circuits'),
  row('drop', '8-102', 'Voltage drop', 'Feeders and branch circuits', 'Flags over 3 % on the branch and 5 % in total', 'Demonstrated load and other cases in the rule', 'in-app', 'Verification register, circuit sizing'),
  row('small', '14-104', 'Breaker against wire ampacity', 'Small wire', 'Holds #14, #12 and #10 copper to 15, 20 and 30 A', 'Motor, transformer and other circuits with their own rules', 'in-app', 'Verification register, one-line branch circuits'),
  row('dwelling', '8-200', 'Dwelling demand', 'Single dwellings', 'Uses the dwelling worksheet in the app', 'See the worksheet', 'in-app', 'Verification register, service demand'),
  row('interrupt', null, 'Breaker fault rating', 'Every breaker and the panel', 'Compares the entered rating with the fault level from the drawing. Series ratings are not considered', 'Tested series combinations', 'verify', 'Section 14 of the Code and the equipment marking'),
  row('listing', null, 'Breaker fits the panel', 'Every breaker', 'Compares with what the panel label allows, as entered by the user', 'None', 'verify', 'The panel label and the maker’s data'),
  row('ahead', '14-606', 'What protects a panel', 'Panels with main lugs only, or with no main entered', 'Compares the breaker or fuse ahead with the bus rating. Through a transformer it is converted by the voltage ratio', 'A main breaker in the panel, and panels that mostly feed motors or feeders', 'published', 'Manitoba Hydro inspection notice on Rule 14-606 and IAEI Magazine, May 2009'),
  row('marking', '2-100', 'Marking what each breaker controls', 'Every breaker, fuse and switch in a panel', 'Lists circuits with no clear description, and nameplate details left blank. This rule alone does not set everything a schedule needs', 'Other rules, the equipment standard, the job specification and the inspector may ask for more', 'published', 'Electrical Business Magazine, July 2016, and ESA Toolbox Talk, July 2025'),
  row('smoke', '32-200', 'Power to a smoke alarm', 'Smoke alarms wired to a house circuit', 'Stops a switch being put ahead of an alarm', 'See the fire alarm tool for the rest of the rule', 'in-app', 'docs/FIRE_ALARM_TOOL.md'),
  row('fire', null, 'Fire alarm wiring', 'Detectors, manual stations and signals', 'Keeps them on the control unit and off branch circuits, load and wire counts', 'None', 'verify', 'Section 32 of the Code, CAN/ULC-S524 and the maker’s instructions'),
  row('gfciNeutral', null, 'Ground-fault and arc-fault protection with a shared neutral', 'One-pole GFCI or AFCI breakers', 'Stops one-pole devices on a shared neutral, because the return current would not match', 'A two-pole device made for a shared neutral', 'verify', 'The maker’s instructions'),
  row('location', '26-658, 26-704', 'Where arc-fault and ground-fault protection is needed', 'Homes, sinks and outdoors', 'Not decided here. The receptacle tool has the location questions', 'See docs/RECEPTACLE_SELECTOR.md', 'in-app', 'Receptacle selector')
];
const STATUS = { published: 'Number and meaning compared with published sources. Confirm in your Code book', 'in-app': 'Used by an app worksheet. Not compared with the licensed Code here', verify: 'No rule number confirmed. Check it yourself' };
const get = id => LIST.find(r => r.id === id) || null, name = id => { const r = get(id); return r && r.rule ? 'Rule ' + r.rule : ''; };
const api = { LIST, STATUS, EDITION, get, name };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBPanelRules = api;
})(typeof globalThis === 'object' ? globalThis : this);
