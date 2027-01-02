/* Shared task catalog for web navigation. Keep stable IDs in other clients. */
(function(g){'use strict';const base=[
{"id": "conductor-weight", "name": "Conductor Weight & Hoist Load", "description": "Weight carried by a pole, crossarm or hoist from the two spans beside it.", "category": "utility", "keywords": "overhead powerline conductor weight span acsr aluminum copper hoist rigging crossarm load pole lineman", "path": "/conductor-weight.html", "steps": ["Choose the conductor and enter both spans.", "Read the weight on the pole or hoist.", "Confirm the conductor data and rigging plan before lifting."]},
{"id": "sag-tension", "name": "Sag & Line Tension", "description": "Line tension, support pull, ruling span, clearance, and sag change with temperature, ice and wind.", "category": "utility", "keywords": "overhead powerline sag tension span catenary ruling span ice wind temperature clearance conductor lineman", "path": "/sag-tension.html", "steps": ["Enter the span, sag and conductor weight.", "Read the horizontal and support tension.", "Check loading and clearance against utility standards."]},
{"id": "pole-guy-loading", "name": "Pole Pull & Guy Tension", "description": "Angle and dead-end pull on a pole, with guy tension, anchor load and down force.", "category": "utility", "keywords": "overhead powerline pole angle dead end deadend guy wire anchor tension bisect lineman", "path": "/pole-guy.html", "steps": ["Choose a line angle or dead end and enter the tension.", "Enter the guy height and anchor lead.", "Compare guy tension with approved hardware ratings."]},
{"id": "transformer-taps", "name": "Transformer Tap Selector", "description": "See the secondary voltage at every tap and which tap is closest.", "category": "utility", "keywords": "transformer tap changer voltage adjust primary secondary ratio oltc high low voltage", "path": "/transformer-taps.html", "steps": ["Enter the nameplate voltages and your reading.", "Compare the voltage at each tap.", "Follow the isolation steps and nameplate before moving a tap."]},
{"id": "transformer-connections", "name": "Transformer Connections & Banking", "description": "Join bushings, bank three units or parallel two, and see voltages, polarity and faults.", "category": "utility", "keywords": "transformer polarity additive subtractive x1 x2 x3 x4 h1 h2 series parallel bank delta wye open delta phasor backfeed", "path": "/transformer-connections.html", "steps": ["Choose one unit, a three-phase bank or parallel units.", "Join terminals and read the voltages.", "Use it for training, not as a switching procedure."]},
{"id": "service-voltage-feasibility", "name": "Service Voltage Feasibility", "description": "Compare voltages from 120/240 V to 44 kV for a load, feeder and distance.", "category": "utility", "keywords": "utility service voltage feeder capacity medium voltage 4160 13800 27600 substation mva dedicated feeder load connection", "path": "/service-voltage.html", "steps": ["Enter the load, power factor and feeder data.", "Compare current, loading and voltage drop.", "Ask the utility to confirm voltage and capacity."]},
{"id":"substation-grounding","name":"Substation Grounding & Bonding","description":"Ground grid touch and step voltage, fence and gate bonds, switch handle and mat, rods, and equipment connections.","category":"utility","keywords":"substation station ground grid mat gradient fence gate bonding switch handle gang operated touch step potential gpr ground potential rise ieee 80 electrode loop arrester structure section 36","path":"/grounding-bonding.html?task=grid","steps":["Choose the grid, rods, fence, switch handle or equipment.","Enter the site measurements and your code book limits.","Have the station engineer confirm the design and test it."]},
{"id":"lightning-tracker","name":"Lightning Tracker","description":"Live lightning map, distance to your site, alarm and 30-minute stand-down timer.","category":"safety","keywords":"lightning storm thunder thunderstorm weather radar strike map alarm alert distance stand down standdown 30-30 rule 108 outdoor substation","path":"/lightning.html","steps":["Choose your site and alarm distance.","Read the distance to the nearest lightning, and play the last 3 hours.","Press Thunder heard or Lightning seen to start the 30-minute timer."]},
{"id":"equipment-checks","name":"Equipment Pre-Use Checks","description":"Checklists for harnesses, lanyards, lifelines, forklifts, skid steers and lifts, saved with the date.","category":"safety","keywords":"harness lanyard srl self-retracting lifeline fall protection fall arrest working at heights gear inspection forklift lift truck skid steer skidsteer bobcat scissor lift boom lift zoom boom telehandler aerial genie jlg circle check pre-use pre-shift daily equipment inspection checklist log","path":"/equipment-checks.html","steps":["Choose the machine and enter its unit number.","Mark each item OK, Defect or N/A while looking at the machine.","Save the check. It keeps the date and time."]},
{"id":"health-safety","name":"Health & Safety","description":"Draft working-at-heights inspections and hazard planning; unverified calculators disabled.","category":"safety","keywords":"harness lanyard srl scissor lift boom ladder fall protection inspection safety rescue","path":"/health-safety.html","steps":["Choose worksheet or equipment.","Verify the exact manual and site procedures.","Export the inspection or planning record."]},
  {"id":"worker-timesheets","name":"My Timesheets & Pay Review","description":"Review worked and apprenticeship hours, compare pay and download private or employer records. Cloud pilot disabled.","category":"projects","keywords":"timesheet payroll overtime pay wages apprentice hours photo OCR trade records employer evidence","path":"/worker-timesheets.html","steps":["Photograph or enter a weekly timesheet.","Review hours and compare expected base earnings with payroll.","Save privately or export a reviewed employer summary."]},
{"id":"cable-tray-planner","name":"Cable Tray Field Planner","description":"Straight-run support layout, material takeoff, 30/45/90-degree bend geometry and tray fabrication guide.","category":"installation","keywords":"cable tray perforated ladder wire basket stainless motor trough trapeze unistrut threaded rod beam clamp spot weld tig bend offset","path":"/cable-tray-planner.html","steps":["Enter measured run dimensions and approved support spacing.","Calculate support stations, material takeoff or bend geometry.","Review the tray-specific guide and confirm manufacturer and engineering details."]},
{"id":"installation-route-planner","name":"Plan a Conduit Run","description":"Online Tier 4 concept planner: mark measured endpoints and obstructions, compare routes, estimate materials and save a local concept PDF. Autodesk sample only when enabled.","category":"installation","keywords":"conduit pipe routing layout floor plan revit obstruction clearance bank material takeoff","path":"/installation-route.html","steps":["Enter measured room and conduit dimensions, clearances and support limits.","Mark endpoints, walls and keep-outs on the grid.","Compare proposed routes and quantities; save a clearly marked concept PDF and verify before installation."]},
{"id":"service-mast","name":"Service Mast Installation Planner","description":"Plan Ontario service mast heights, supports, guying, 2D/3D diagrams and preliminary material takeoff.","category":"installation","keywords":"service mast weatherhead service entrance overhead meter roof flashing clamp support guy wire utility OESC 6-118 specification 28","path":"/service-mast-planner.html","steps":["Enter measured installation geometry and utility-approved layout details.","Review guying triggers, support geometry and 2D/3D schematic.","Export the preliminary material list and confirm utility and code requirements."]},
{"id":"overhead-line-layout","name":"Overhead Line Layout","description":"Calculate pole spans, deflection, guy geometry and phase separation for overhead distribution planning.","category":"utility","keywords":"overhead distribution powerline pole span angle guy anchor phase spacing","path":"/overhead-layout.html","steps":["Enter measured pole coordinates and phase separation.","Calculate span, deflection and guy geometry.","Review utility clearance and structural requirements."]},
  {"id":"wire-connector-selector","name":"Wire Nut & Connector Sizing","description":"Testing preview: compare catalog wire nuts, winged, push-in and lever splices. Verify manufacturer instructions before use.","category":"installation","keywords":"wire nut wire nuts wire connector selector sizing marrette marrettes marette marets splice connector wagos wago ideal lever push in twist on wing awg stranded solid pigtail","path":"/wire-connector-selector.html","steps":["Tap a gauge and conductor type for each wire.","Review candidate combinations and voltage.","Verify the actual connector markings and manufacturer instructions; testing preview only."]},
{"id":"part-finder","name":"Find a Part","description":"Scan a barcode or photograph a label, cable, reel or box to find the part, its use and its manual. Measure loose screws, nuts and washers.","category":"installation","keywords":"part finder identify lookup look up scan scanner barcode bar code qr upc ean gtin label photo picture cable reel spool jacket legend part number catalogue catalog model manual data sheet datasheet spec sheet manufacturer screw screws bolt bolts nut nuts washer washers anchor anchors hardware fastener thread threaded rod tapcon robertson grade head marking what is this chatgpt ai","path":"/part-finder.html","steps":["Take a photo of the barcode, label or cable, type the number, or measure the hardware.","Check the part number and ratings that were read.","Open the maker's page or manual, then save the part."]},
{"id":"hardware-lookup","name":"Part Names & Pictures","description":"Type what a part is called on site and see a picture of it, its other names, its real size and the parts it gets mixed up with.","category":"installation","keywords":"hardware material equipment lookup viewer identify picture what is this name slang apprentice boss parts fitting fittings condulet lb ll lr mud ring plaster ring 4 square 1900 octagon handy device box emt connector coupling set screw compression locknut bushing myers hub minerallac minnie strap strut unistrut spring nut beam clamp threaded rod anchor tapcon wedge toggle marrette bx teck loomex connector lug split bolt acorn ground clamp disconnect splitter contactor overload relay breaker","path":"/hardware-lookup.html","steps":["Type what the boss called it, or look through a group.","Compare the picture and the parts it gets mixed up with.","Pick the size and ask the questions listed before you grab it."]},
{"id":"receptacle-selector","name":"Pick a Receptacle","description":"Find the right receptacle by job, supply or chart, see its slots, plug and wiring, and add hospital grade, isolated ground or another special type.","category":"installation","keywords":"receptacle outlet plug socket nema csa configuration chart table diagram 1 diagram 2 5-15r 5-20r 5-20ra 6-20r 6-50r 14-30r 14-50r l5-30r l6-30r l14-30r l21-30r tt-30 twist lock locking hospital grade isolated ground ig orange tamper resistant tr weather resistant wr gfci afci red emergency surge usb dryer range welder generator rv shore power 347","path":"/receptacle-selector.html","steps":["Pick the job, or the supply and load, or look at the chart.","Tick where it goes. Special types the place calls for are added.","Check the slots, wiring and notes, then copy it for the order."]},
{"id":"receptacle-installation","name":"Receptacle Installation Planner","description":"Plan dwelling room, hallway and kitchen outlet locations from measured dimensions, with 2D/3D views and preliminary material schedule.","category":"installation","keywords":"receptacle outlet socket hallway kitchen bedroom living room floor plan wall counter island peninsula","path":"/receptacle-planner.html","steps":["Enter measured wall lengths and exclusions.","Review candidate outlet spacing and placement.","Export the planning record and confirm code and circuit protection."]},
{"id":"power-quality","name":"Harmonics, High Current & Low Voltage","description":"Read a harmonic meter and see if harmonics are the issue, or follow steps to find why current is high or voltage is low.","category":"testing","keywords":"harmonic harmonics thd tdd meter analyzer power quality distortion k-factor k factor neutral hot triplen 3rd 5th 7th current rise high amps overcurrent trips tripping overload low voltage drop sag loose connection unbalance imbalance single phasing resonance capacitor troubleshoot","path":"/power-quality.html","steps":["Choose Harmonics, High current or Low voltage.","Enter what your meter shows. Leave blank what you did not measure.","Read the findings, then work through the steps."]},
{"id":"unit-conversions","name":"Unit Conversions & Current","description":"Length, wire area, torque, power, temperature, weight, pressure and light, plus amps from kVA or kW.","category":"calculations","keywords":"unit units convert conversion converter metric imperial feet metres meters inches mm mm2 kcmil mcm hp horsepower kw btu nm lb-ft lb-in torque celsius fahrenheit psi kpa lux foot-candle kva amps current","path":"/unit-conversions.html","steps":["Choose what to convert and type the value.","Read the answer and the same value in the other units.","For line current, open Amps from kVA or kW."]},
{"id":"electrician-calculator","name":"Electrician's Calculator","description":"Offline feet-inch-fraction arithmetic, electrical quick formulas, saved calculations and history.","category":"calculations","keywords":"calculator fractions tape measure feet inches math ohms law power transformer resistance history memory offline","path":"/electrician-calculator.html","steps":["Choose calculator, tape measures or electrical formulas.","Enter measurements and verify units.","Save or reopen your calculation locally."]},
  {
    "id": "conduit-marks",
    "name": "Conduit Bender · Field Marks",
    "description": "Bend diagrams, tape marks, shoe-facing cues and optional step-by-step field view.",
    "category": "installation",
    "keywords": "offset saddle kick 90 stub gooseneck shepherd shepherds sheppard mark hook flip pipe",
    "path": "/bend-calcs.html",
    "steps": [
      "Enter the conduit size and required bend measurements.",
      "Confirm every mark and shoe orientation against your bender.",
      "Save or export the bend instructions from the tool."
    ]
  },
  {
    "id": "bend-guide",
    "name": "Conduit Bend Diagrams",
    "description": "See common bends and step-by-step field marking instructions.",
    "category": "installation",
    "keywords": "conduit emt offset saddle 90 kick rolling bend",
    "path": "/bend-calcs.html",
    "steps": [
      "Choose the bend type and dimensions.",
      "Check shrink, gain, deduct and shoe orientation.",
      "Record final marks for the job."
    ]
  },
  {
    "id": "bender-calibrate",
    "name": "Calibrate a Conduit Bender",
    "description": "Measure and save shoe deduct and gain for your bender.",
    "category": "installation",
    "keywords": "hand bender profile shoe deduct gain",
    "path": "/bender-calibration.html",
    "steps": [
      "Choose conduit size and bender.",
      "Measure your actual trial bend.",
      "Save the verified calibration profile."
    ]
  },
  {
    "id": "pull-box",
    "name": "Pull Box Dimensions",
    "description": "Determine straight, angle, U-pull and back-wall dimensions.",
    "category": "installation",
    "keywords": "box fill pull junction splice cable raceway",
    "path": "/pull-box-calcs.html",
    "steps": [
      "Select the pull layout and raceways.",
      "Verify required clearances and code assumptions.",
      "Save dimensions in your project."
    ]
  },
  {
    "id": "termination-torque",
    "name": "Termination Torque · Table D7 / D6",
    "description": "Convert a manufacturer-specified or verified Appendix D torque between N·m, lbf·in and lbf·ft.",
    "category": "installation",
    "keywords": "torque tightening lug connector d7 d6 newton metre inch pounds foot pounds",
    "path": "/termination-torque.html",
    "steps": ["Find the value for the exact connection.", "Enter the torque and unit.", "Read the converted value."]
  },
  {"id": "standby-generator", "name": "Standby Generator & ATS", "description": "Standby Generator & ATS", "category": "installation", "keywords": "generator generac standby  transfer switch motor start", "path": "/power-design.html#generator", "steps": ["Enter simultaneous running and starting demand.", "Enter the exact generator and ATS ratings.", "Review current, startup and fault-rating results."]},
  {"id": "bare-busbar-review", "name": "Bare Busbar Review \u00b7 2D / 3D", "description": "Bare Busbar Review \u00b7 2D / 3D", "category": "installation", "keywords": "busbar sizing copper aluminum 4-036", "path": "/power-design.html#bar", "steps": ["Choose the material.", "Enter width and thickness.", "Review the section view and screening ceiling."]},
  {"id":"termination-temperature","name":"Termination Temperature Basis","description":"Determine the marked or default Rule 4-006 temperature basis.","category":"installation","keywords":"terminals conductors 4-006 60 75 90 ampacity","path":"/power-design.html#termination-review","steps":["Read the equipment markings.", "Enter the equipment rating and conductor marking.", "Review the termination temperature basis."]},
  {"id":"bonding-lookup-basis","name":"Bonding Conductor Lookup Basis","description":"Determine the Rule 10-616 current basis for Table 16.","category":"installation","keywords":"bond grounding jumper parallel service 10-616 table 16","path":"/power-design.html#bond","steps":["Choose the bonding location.", "Enter the relevant current and parallel groups.", "Use the displayed basis with Table 16."]},
  {"id":"continuous-load-limit","name":"Continuous Load Limit","description":"Compare continuous device and conductor limits under Rule 8-104.","category":"installation","keywords":"ampacity 80 100 70 85 breaker continuous 8-104","path":"/power-design.html#continuous-load","steps":["Enter device rating and corrected ampacity.", "Select continuous-operation marking and conductor treatment.", "Review the limiting continuous load."]},
  {"id":"ontario-service-capacity","name":"Ontario Service Capacity & Managed EV Charging","description":"Compare existing and added demand against the limiting service rating.","category":"installation","keywords":"evse evems energy management demand service 8-106 8-500","path":"/power-design.html#service","steps":["Confirm the existing demand basis.", "Enter rated capacity and additional demand treatment.", "Review the remaining margin."]},
  {"id": "full-path-voltage-drop", "name": "Full-Path Voltage Drop", "description": "Full-Path Voltage Drop", "category": "installation", "keywords": "feeder branch cumulative voltage drop 8-102", "path": "/power-design.html#drop", "steps": ["Select one common voltage base.", "Enter length, current and conductor resistance for each segment.", "Review individual and cumulative limits."]},
  {
    "id": "burial-depth",
    "name": "Underground Burial Depth · Low & High Voltage",
    "description": "CEC 2024 Table 53 cover for underground cables and conduits; plan trench bottom depth, high-voltage checks and utility requirements.",
    "category": "installation",
    "keywords": "underground burial depth cover trench dig excavation pvc conduit cable armoured unarmoured teck90 electrical duct bank high voltage 4160 13800 27600 44kv 600 347 table 53 12-012 section 36 utility underground feeder",
    "path": "/burial-depth.html",
    "steps": [
      "Select voltage, location and burial wiring method.",
      "Compare CEC Table 53 cover with site or utility requirements.",
      "Estimate trench depth and review excavation safety before installation."
    ]
  },
  {
    "id": "strut-rack",
    "name": "3D Strut Rack Builder",
    "description": "Lay out panel and disconnect racks in 3D, with a channel cut list, stock cutting plan and hardware estimate.",
    "category": "installation",
    "keywords": "unistrut strut channel panelboard disconnect rack stand wall floor frame bracket cut length 3d",
    "path": "/strut-rack-builder.html",
    "steps": [
      "Enter enclosure sizes, quantities and the rack mounting arrangement.",
      "Rotate the 3D frame and verify mounting holes, supports and clearances.",
      "Export the cut list and estimated hardware bill of materials."
    ]
  },
  {
    "id": "conductor-drop",
    "name": "Circuit Sizing & Voltage Drop",
    "description": "Check conductor ampacity, grouping, ambient and voltage drop.",
    "category": "calculations",
    "keywords": "cable wire k factor ampacity feeder table d3 length",
    "path": "/guided-calculators.html?tool=conductor",
    "steps": [
      "Enter load, voltage, phase, length and conductor facts.",
      "Review ampacity, voltage drop and CEC table selections.",
      "Save the calculation draft or export it."
    ]
  },
  {
    "id": "service-demand",
    "name": "Service Load Calculations",
    "description": "Calculate demand for dwellings, apartments, schools, hotels and hospitals.",
    "category": "calculations",
    "keywords": "residential apartment school hotel hospital service load demand",
    "path": "/guided-calculators.html?tool=service",
    "steps": [
      "Choose the building type and measured loads.",
      "Check demand assumptions and any Code table values.",
      "Save the demand worksheet."
    ]
  },
  {
    "id": "transformer",
    "name": "Transformer Sizing",
    "description": "Calculate transformer currents, ratios and protection checks.",
    "category": "calculations",
    "keywords": "transformer kva volts primary secondary ocpd fuse",
    "path": "/guided-calculators.html?tool=xfmr",
    "steps": [
      "Enter kVA, voltage and phase.",
      "Verify primary/secondary current and protection limits.",
      "Save the worksheet for review."
    ]
  },
  {
    "id": "motor",
    "name": "Motor Protection & Starter Sizing",
    "description": "Choose motor protection and starting methods.",
    "category": "calculations",
    "keywords": "motor flc overload fuse breaker disconnect starter ocpd",
    "path": "/calculators.html?section=s28",
    "steps": [
      "Enter motor type, nameplate and system values.",
      "Verify FLC/FLA sources and protection selections.",
      "Save the calculation or export the inputs."
    ]
  },
  {
    "id": "motor-drive-select",
    "name": "Motor Starter & Drive Selector",
    "description": "Compare DOL, wye–delta, soft starters, VFDs, capacitor-start and DC controllers by motor nameplate and duty.",
    "category": "calculations",
    "keywords": "motor starter soft start softstarter softstarter vfd variable frequency drive inverter star delta wye delta capacitor start psc dc brushed brushless selection sizing current",
    "path": "/motor-starter-selector.html",
    "steps": [
      "Enter motor construction, supply, nameplate voltage and rated full-load current.",
      "Compare compatible methods and validate starting load, duty, wiring and controller current.",
      "Export the provisional shortlist and verify manufacturer data and CEC/OESC requirements."
    ]
  },
  {
    "id": "refrigeration",
    "name": "Refrigeration Motor Sizing",
    "description": "Size compressor circuits using MCA/MOCP and motor data.",
    "category": "calculations",
    "keywords": "hvac compressor rla lra mca mocp air conditioner",
    "path": "/calculators.html?section=s28&tab=5",
    "steps": [
      "Enter compressor and nameplate data.",
      "Check MCA, MOCP and special motor rules.",
      "Save the compressor worksheet."
    ]
  },
  {
    "id": "grounding",
    "name": "Grounding & Bonding",
    "description": "Review grounding electrodes and equipment bonding conductors.",
    "category": "calculations",
    "keywords": "ground electrode bond jumper cec section 10",
    "path": "/grounding-bonding.html",
    "steps": [
      "Choose the grounding or bonding task.",
      "Confirm conductor sizes against the correct CEC table.",
      "Save the verified design notes."
    ]
  },
  {
    "id": "fire-pump",
    "name": "Fire Pump Circuit",
    "description": "Review fire-pump motor, controller and feeder values.",
    "category": "calculations",
    "keywords": "fire pump jockey locked rotor controller",
    "path": "/guided-calculators.html?tool=firepump",
    "steps": [
      "Enter motor and controller values.",
      "Check locked-rotor and applicable Code requirements.",
      "Save the worksheet."
    ]
  },
  {
    "id": "neutral",
    "name": "Neutral Sizing",
    "description": "Evaluate neutral and 347/600 V vector-current calculations.",
    "category": "calculations",
    "keywords": "neutral conductor 3 phase 347 600",
    "path": "/guided-calculators.html?tool=neutral",
    "steps": [
      "Enter phase currents and load details.",
      "Check non-linear loads and neutral requirements.",
      "Save your calculations."
    ]
  },
  {
    "id": "fire-alarm",
    "name": "Fire Alarm Circuits",
    "description": "Work through EOL and other fire-alarm circuit checks.",
    "category": "calculations",
    "keywords": "fire alarm eol resistor notification class",
    "path": "/fire-alarm.html",
    "steps": [
      "Enter source voltage and device values.",
      "Verify output and panel manufacturer instructions.",
      "Save the worksheet."
    ]
  },
  {
    "id": "advanced-code",
    "name": "Previous Advanced CEC Shortcut",
    "description": "Older favourite: opens the unified calculator finder. Different specialist checks are available under their own calculation tasks.",
    "category": "calculations",
    "keywords": "advanced electrical conductor welders fire pumps protection",
    "path": "/start.html?category=calculations",
    "steps": [
      "Choose the job you need to calculate.",
      "Check the cited Code path and equipment data.",
      "Save calculations before leaving."
    ]
  },
  {
    "id": "cec-sections",
    "name": "CEC Calculators",
    "description": "Open the CEC Calculators category inside Find a Tool.",
    "category": "calculations",
    "keywords": "cec 2024 ontario oesc code calculators advanced regular guided sections conductor wire derating voltage drop busbar motor service transformer fire pump alarm welder capacitor conduit box fill hvac hospital hotel school apartment breaker fuse",
    "path": "/start.html?category=calculations",
    "steps": [
      "Search the job or equipment name, not the worksheet level.",
      "Open the recommended calculation or choose another method.",
      "Verify the Code inputs and save your worksheet."
    ]
  },
  {
    "id": "relay",
    "name": "Protection & Relay Calculators",
    "description": "Instrument transformer ratios, relay pickup and field math.",
    "category": "engineering",
    "keywords": "ct pt current transformer ratio protection relay 4 20ma",
    "path": "/industrial-commissioning.html",
    "steps": [
      "Enter CT/PT ratio and test data.",
      "Verify relay settings against approved settings sheets.",
      "Record and export your findings."
    ]
  },
  {
    "id": "power",
    "name": "Power System Analysis",
    "description": "Per-unit, impedance, sequence components and fault studies.",
    "category": "engineering",
    "keywords": "short circuit three phase fault transmission lines symmetrical",
    "path": "/engineering-power.html",
    "steps": [
      "Pick a network analysis method.",
      "Check assumptions and equipment ratings.",
      "Save your study records."
    ]
  },
  {
    "id": "fault",
    "name": "Equipment Troubleshooting",
    "description": "Step-by-step diagnostic guides for motors, drives, PLCs and relays.",
    "category": "troubleshooting",
    "keywords": "fault isolation mine mining ep iroc vfd plc no start",
    "path": "/troubleshooting-kb.html",
    "steps": [
      "Identify the symptom and safe isolation procedure.",
      "Follow a documented fault-finding path.",
      "Record findings in a work order."
    ]
  },
  {
    "id": "jobsite",
    "name": "Projects & Saved Work (legacy shortcut)",
    "description": "Takeoffs, control diagrams, quotes, commissioning and nameplates.",
    "category": "projects",
    "keywords": "field drawings controls one line jobsite quote project",
    "path": "/field-suite.html#projects",
    "steps": [
      "Choose the task you need on site.",
      "Complete the worksheet or diagram.",
      "Save it to the active project."
    ]
  },
  {"id":"splitter-planner","name":"Splitters, Taps & Disconnects","description":"One feeder to any mix of motors, welders, transformers and panels, with the tap wire and disconnect for each.","category":"installation","keywords":"splitter box trough feeder tap taps tap conductor one third 3 m 7.5 m 14-100 28-110 multiple disconnects fused switch gutter motor welder transformer panel group","path":"/splitter-planner.html","steps":["Add each motor, welder, transformer or panel.","Enter the distance from the splitter to its disconnect.","Read the feeder, splitter, tap wire and disconnect sizes, then clear anything marked Fix."]},
  {"id":"complete-circuit","name":"Complete Circuit","description":"Fuse or breaker, wire, voltage drop, conduit and fault current for one load or motor, worked out together.","category":"installation","keywords":"whole complete load motor circuit conduit start to finish branch feeder transformer overload disconnect voltage drop short circuit kaic interrupting rating pump fan compressor","path":"/complete-circuit.html","steps":["Choose load, motor, or motor and transformer.","Enter the current, voltage and run.","Clear anything marked Fix, then open How each number was found."]},
  {"id":"lighting-control","name":"Lighting Control Panels","description":"Relay, dimming, LED driver and contactor panels: loads, circuits, switches, wire limits and wiring, ready for the one-line. Practise wiring Douglas and GE relays.","category":"engineering","keywords":"wiring practice training apprentice school lighting control panel lcp relay panel low voltage switching douglas 2 wire 3 wire ge rr7 rr9 wr-6161 lutron homeworks grafik xp gp lp keypad palladiom dimming led driver mean well eldoled dali lighting contactor square d 8903 wattstopper greenmax nlight master switch 24 v transformer","path":"/lighting-control.html","steps":["Choose the system, supply and size.","Tap each relay and enter its lights, circuit and breaker.","Add the switches, clear anything marked Fix, then add it to the one-line."]},
  {"id":"relay-trainer","name":"Relay Ladder Trainer","description":"Work seven relay circuits on a live ladder: alarms, two-hand run, start in order, tank fill and a timer. Then find a hidden fault.","category":"engineering","keywords":"relay ladder logic diagram trainer training practice apprentice school control relay seal in holding contact latch reset push button normally open normally closed timer on delay float switch alarm circuit two hand sequence interlock troubleshooting fault","path":"/relay-trainer.html","steps":["Choose a circuit and tap its buttons.","Watch the live wire, or follow the walk-through.","Hide a fault, then tap the part that failed."]},
  {"id":"home-circuits","name":"EV Charger & Hot Tub Circuits","description":"Breaker, wire, voltage drop, room on the service and placement checks for a car charger or hot tub at a house.","category":"installation","keywords":"ev charger evse electric vehicle car charging level 2 tesla autel wall connector hot tub spa swim spa jacuzzi gfci disconnect bonding ring service capacity load management house residential","path":"/home-circuits.html","steps":["Choose EV charger or hot tub and enter its nameplate.","Enter each wire run, then check the room on the service.","Clear the items marked Fix and Check before you start."]},
  {"id":"transformer-from-loads","name":"Transformer From Connected Loads","description":"Add up lighting, motors, heat, receptacles and EV charging with demand and spare, then pick the next common transformer size.","category":"calculations","keywords":"transformer kva size connected load list demand factor continuous spare capacity add up loads secondary primary current","path":"/transformer-loads.html","steps":["Enter the voltages and spare capacity.","Add each load with its demand and continuous use.","Check the size, then confirm protection and the manufacturer rating."]},
  {"id":"generator-install","name":"Install a Standby Generator","description":"Add up the loads, check the generator, transfer switch, neutral, gas and clearances, then follow every step to a tested start, with a material list.","category":"installation","keywords":"generator install installation standby backup emergency power generac kohler cummins briggs transfer switch ats automatic manual whole house home outage size sizing kw motor starting lra locked rotor neutral floating bonded bonding switched 3 pole 4 pole load shedding gas natural propane diesel btu clearance carbon monoxide pad procedure steps checklist planner material list commissioning","path":"/generator-install.html","steps":["List the loads with their nameplate amps.","Enter the generator, transfer switch and distances, then clear anything marked Fix.","Follow the steps and compare your first readings."]},
  {"id":"transformer-install","name":"Install a Transformer","description":"Every step for your connection, from placing and wiring to grounding, testing and turning on, with breaker sizes and the voltages you should read.","category":"installation","keywords":"transformer install installation procedure steps checklist hook up wire connect step down step up reverse feed backfeed delta wye x0 h0 neutral bond system bonding jumper grounding dry type 600 208 120/240 bank open corner commissioning energize test","path":"/transformer-install.html","steps":["Choose the connection and enter the nameplate.","Follow the steps and tick each one.","Turn it on and compare your readings."]},
  {"id":"calculation-report","name":"Calculation Report","description":"One printable report from your saved calculations, designs, test sheets and projects.","category":"projects","keywords":"report print pdf save saved calculations client site package test sheets inspections summary","path":"/calculation-report.html","steps":["Name the report and add the client and site.","Choose what to include.","Print it or save it as a PDF."]},
  {"id":"symbol-count","name":"Count Symbols on a Plan","description":"Find and count receptacles, lights, switches and other symbols on a PDF, photo or screenshot, then plan conduit, BX or cable tray routes around obstructions and between floors.","category":"projects","keywords":"symbol count recognition detect ai takeoff blueprint pdf photo screenshot drawing receptacle outlet light fixture switch legend estimate bx ac90 armoured cable conduit routing home run material list route obstruction beam duct riser multi floor cable tray fire alarm hallway 3d revit wall photo teck teck90 walkdown walk site measure laser tape","path":"/plan-takeoff.html","steps":["Open a PDF, photo or screenshot of the plan.","Read the legend or show one symbol, then check the matches.","Set the scale, plan the runs and send the list to a quote."]},
{
    "id": "takeoff",
    "name": "Drawing Takeoff",
    "description": "Scale blueprint runs and estimate material quantities.",
    "category": "projects",
    "keywords": "blueprint measure plan drawings scale quantities",
    "path": "/field-suite.html#blueprint",
    "steps": [
      "Load a drawing and set its scale.",
      "Verify each measured conduit run.",
      "Add takeoff lines to the project."
    ]
  },
  {
    "id": "quote",
    "name": "Build a Job Quote",
    "description": "Estimate materials, labour, markup and tax.",
    "category": "projects",
    "keywords": "estimating contractor price quote invoice labour materials",
    "path": "/field-suite.html#quote",
    "steps": [
      "Enter labour and material items.",
      "Review assumptions and tax/markup.",
      "Save or print the quote."
    ]
  },
  {
    "id": "commission",
    "name": "Testing & Commissioning",
    "description": "Record test measurements, sign-off and inspection details.",
    "category": "testing",
    "keywords": "commission testing test report insulation resistance voltage",
    "path": "/field-suite.html#commission",
    "steps": [
      "Choose the equipment and test list.",
      "Enter measured values and verification notes.",
      "Save the report to the project."
    ]
  },
  {
    "id": "saved",
    "name": "Saved Work & Exports",
    "description": "Open cloud-synced records and export saved data.",
    "category": "projects",
    "keywords": "save records sync cloud backup reports export pdf",
    "path": "/account-records.html",
    "steps": [
      "Choose a record collection.",
      "Review synchronized records and any conflicts.",
      "Export or reuse the saved work."
    ]
  },
  {
    "id": "code-updates",
    "name": "Code Updates & Bulletins",
    "description": "Ontario electrical code announcements and notices.",
    "category": "reference",
    "keywords": "cec oesc esa news changes bulletin",
    "path": "/news.html",
    "steps": [
      "Choose the relevant Code update.",
      "Verify publication date and applicability.",
      "Keep the official reference for the job."
    ]
  }
];
 const direct=[
  {
    "id": "motor-control",
    "name": "Motor Control Simulator",
    "description": "Simulate starter logic, interlocks and timers.",
    "category": "engineering",
    "keywords": "motor ladder control simulator plc interlock",
    "path": "/field-suite.html#controls",
    "steps": [
      "Choose the equipment or project.",
      "Enter and verify the required information.",
      "Review the result or save the record."
    ]
  },
  {
    "id": "panel-designer",
    "name": "Panel Designer",
    "description": "Lay out breakers, feed other panels, draw the wiring and print the panel schedule",
    "category": "engineering",
    "keywords": "panel board panelboard breaker slots branch wiring receptacles lights switches three-way smoke alarm fire alarm subpanel sub panel feeder main lug schedule directory pdf balance",
    "path": "/one-line.html?panel=new",
    "steps": ["Choose the panel system and spaces, or open a panel you saved.", "Place breakers, feed other panels and draw the wiring.", "Save the schedule as a PDF, or open the one-line for studies."]
  },
  {
    "id": "one-line",
    "name": "One-line Drawing",
    "description": "Draw a one-line, design panels breaker by breaker with their branch circuits and shared neutrals, size transformers, then run load flow and fault studies. Works with ETAP.",
    "category": "engineering",
    "keywords": "panel designer panelboard breaker layout tandem quad shared neutral multi-wire multiwire split receptacle balance phases panel schedule branch circuit lighting receptacle size transformer sld single line one line diagram distribution etap xml excel import export drag drop short circuit fault load flow voltage drop transformer motor bus switchgear mcc switch recloser relay coordination tcc time current curve capacitor transmission line per unit",
    "path": "/one-line.html",
    "steps": [
      "Choose the equipment or project.",
      "Enter and verify the required information.",
      "Review the result or save the record."
    ]
  },
  {
    "id": "nameplates",
    "name": "Equipment Nameplates",
    "description": "Capture and verify equipment ratings and save records.",
    "category": "testing",
    "keywords": "motor transformer nameplate asset photo",
    "path": "/field-suite.html#capture",
    "steps": [
      "Choose the equipment or project.",
      "Enter and verify the required information.",
      "Review the result or save the record."
    ]
  },
  {
    "id": "code-reference",
    "name": "Electrical Code Reference",
    "description": "Search CEC/OESC rule starting points and open related calculators.",
    "category": "reference",
    "keywords": "cec oesc code rule section reference navigator",
    "path": "/field-suite.html#code",
    "steps": [
      "Choose the equipment or project.",
      "Enter and verify the required information.",
      "Review the result or save the record."
    ]
  },
  {
    "id": "projects",
    "name": "Projects & Saved Work",
    "description": "Create projects, continue local worksheets and review records.",
    "category": "projects",
    "keywords": "saved work project history record export",
    "path": "/field-suite.html#projects",
    "steps": [
      "Choose the equipment or project.",
      "Enter and verify the required information.",
      "Review the result or save the record."
    ]
  }
];
 const extra=(g.EWBCalculatorTopics||[]).map(t=>({
   id:'calc-'+t.id, name:t.name, description:t.description, category:'calculations',
   keywords:t.terms+' '+t.group+' calculator', path:t.primary.url,
   primaryLabel:t.primary.label, alternatives:t.alternatives,
   steps:['Enter the equipment and circuit data.','Confirm applicable CEC/OESC tables and manufacturer data.','Review and save the result.']
 }));
 // Stable aliases preserve favourites and recent history without exposing duplicate cards.
 g.EWBToolAliases=Object.freeze({'jobsite':'projects','saved':'projects','bend-guide':'conduit-marks','calc-pull-box':'pull-box','conductor-drop':'calc-voltage','calc-conductor':'calc-voltage','calc-cec-reference':'code-reference','calc-relay':'relay','service-demand':'calc-service','transformer':'calc-transformer','motor':'calc-motors','motor-drive-select':'calc-drives','refrigeration':'calc-refrigeration','grounding':'calc-grounding','fire-pump':'calc-firepump','neutral':'calc-neutral','fire-alarm':'calc-firealarm','splitter-planner':'one-line','calc-fuse-type':'calc-motors','fuse-type':'calc-motors','advanced-code':'cec-sections'});
 // Everyday words people type that the names above do not use. Search only; nothing here is shown.
 const everydayWords={
  'calc-voltage':'wire size cable gauge awg temperature correction ambient breaker',
  'conduit-marks':'emt conduit pipe bending bends bender rolling back to back',
  'calc-conduit-fill':'pipe conduit size sizing',
  'calc-box-fill':'octagon 1900 device box size sizing',
  'pull-box':'size sizing',
  'calc-motors':'full load amps current fuse breaker size sizing disconnect fused switch tap fuses breakers selector selection recommended overcurrent device kind which',
  'calc-welders':'disconnect fused switch tap',
  'calc-heating':'heater disconnect fused switch tap',
  'calc-tap':'fused switch disconnect size splitter',
  'calc-drives':'soft starter softstarter disconnect tap',
  'calc-transformer':'fuse breaker size sizing disconnect tap',
  'calc-grounding':'ground rod bonding jumper earthing',
  'calc-service':'mixed suites diversity 8-200 8-202 8-204 8-206 8-210 occupancy house home residential schools hotels hospitals dwellings load calculation service size',
  'calc-supports':'strap spacing distance support',
  'receptacle-installation':'receptacles plugs spacing',
  'receptacle-selector':'receptacles receptical recepticals recepticle outlets plugs types which configurations nema chart speciality specialty twistlock',
  'burial-depth':'buried cable underground wire',
  'commission':'megger meggering',
  'motor-control':'ladder diagram schematic wiring',
  'service-mast':'service mast height'
 };
 const allTools=base.concat(direct,extra);
 const resolve=id=>g.EWBToolAliases[id];
 // A folded duplicate hands its own search words to the tool that replaced it, so no search goes empty.
 const all=allTools.map(tool=>{
  if(resolve(tool.id))return tool;
  const known=new Set((tool.name+' '+tool.description+' '+tool.keywords).toLowerCase().split(/[^a-z0-9.-]+/)),added=[];
  const folded=allTools.filter(t=>resolve(t.id)===tool.id&&t.id!=='jobsite').map(t=>t.keywords.replace(/ [^ ]+ & [^ ]+ calculator$/,''));
  for(const word of folded.concat(everydayWords[tool.id]||[]).join(' ').toLowerCase().split(/[^a-z0-9.-]+/)){
   if(word.length<3||/^\d{1,3}$/.test(word)||known.has(word))continue;
   known.add(word);added.push(word);
  }
  return added.length?Object.assign({},tool,{keywords:tool.keywords+' '+added.join(' ')}):tool;
 });
 // What each tool is for, in the words of the job. Every app's finder shows this. The earlier wording stays searchable.
 const plainUse={
   "conductor-weight": "How much wire weight a pole, crossarm or hoist carries",
   "sag-tension": "How far a line hangs, and how hard it pulls, in heat, ice and wind",
   "pole-guy-loading": "The pull on a corner or end pole, and the guy wire to hold it",
   "transformer-taps": "Voltage too high or low? See which tap brings it closest",
   "transformer-connections": "Which bushings to join, and what voltage you get",
   "service-voltage-feasibility": "Which supply voltage makes sense for this load and distance",
   "substation-grounding": "Ground grid, fence, gate, switch handle and mat, drawn from your numbers",
   "lightning-tracker": "See live lightning near your site, how far it is and whether it is getting closer",
   "power-quality": "Read a harmonic meter, or find out why current is high or voltage is low",
   "equipment-checks": "Check a harness, lanyard, lifeline, forklift, skid steer or lift before use, and keep the date",
   "health-safety": "Working-at-heights checklists and hazard notes for the job",
   "worker-timesheets": "Your hours, apprenticeship hours and a check on your pay",
   "cable-tray-planner": "Lengths, supports and bends for a cable tray run",
   "installation-route-planner": "Lay out a conduit path around obstacles and compare options. Online",
   "service-mast": "Heights, supports and guying for an overhead service mast",
   "overhead-line-layout": "Pole spacing, angles and wire separation for an overhead line",
   "wire-connector-selector": "Which wire nut, push-in or lever connector may fit your wires",
   "part-finder": "Scan or photograph a part, cable, reel or screw to find what it is, its use and its manual",
   "hardware-lookup": "Type what the boss called it and see what the part looks like",
   "receptacle-selector": "Which receptacle fits the job, with a picture of every slot shape, plug and special type",
   "receptacle-installation": "Where plugs go in rooms, hallways and kitchens",
   "unit-conversions": "Feet to metres, AWG to mm², torque, power, and amps from kVA or kW",
   "electrician-calculator": "A calculator for feet, inches and fractions, with quick electrical formulas",
   "conduit-marks": "Where to put your pencil marks, and how to make each bend",
   "bender-calibrate": "Find the real deduct and gain of your own bender",
   "pull-box": "How big the pull box has to be for your conduits",
   "termination-torque": "Change a lug torque between N·m, inch-pounds and foot-pounds",
   "standby-generator": "Check a generator and transfer switch against the load",
   "bare-busbar-review": "See a bare busbar in 3D and check its size against the current",
   "termination-temperature": "Which temperature column your terminations let you use",
   "bonding-lookup-basis": "Which current to use when you look up the bonding wire",
   "continuous-load-limit": "How much steady load a breaker and wire can carry",
   "ontario-service-capacity": "Is there room on the service for an EV charger or new load?",
   "full-path-voltage-drop": "Voltage drop added up from the service to the last outlet",
   "burial-depth": "How deep to bury cable or conduit, low and high voltage",
   "strut-rack": "Lay out a strut rack for panels and get the cut list",
   "relay": "CT and PT ratios, relay pickup and 4–20 mA scaling",
   "power": "Fault current, impedance and per-unit work for power systems",
   "fault": "Step-by-step help finding what is wrong with motors, drives and PLCs",
   "takeoff": "Measure runs on a drawing and list the material",
   "splitter-planner": "Size a splitter, its feeder, and every tap and disconnect",
   "complete-circuit": "Size everything for one load or motor, from the panel to the end",
   "relay-trainer": "Practise relay circuits on a working ladder, then find a hidden fault",
   "lighting-control": "Lay out a relay, dimming or LED driver panel, try its switches and check the wiring",
   "home-circuits": "Wire a car charger or hot tub at a house, start to finish",
   "generator-install": "Plan a backup generator from the load list to the first outage test",
   "transformer-install": "Hook up a transformer from start to finish, one step at a time",
   "transformer-from-loads": "Add up your loads and see which transformer size carries them",
   "calculation-report": "Turn your saved work into one report to print or send",
   "quote": "Add up material, labour, markup and tax for a price",
   "commission": "Record test readings and sign-off",
   "code-updates": "Ontario electrical code news and bulletins",
   "motor-control": "Try a start/stop circuit and watch it work",
   "one-line": "Put motors, welders, heaters and panels on a splitter or bus, and size every wire, tap and disconnect",
   "nameplates": "Save equipment nameplate ratings",
   "code-reference": "Find the right Code section and the tool that goes with it",
   "projects": "Your saved jobs and calculations",
   "calc-voltage": "Pick a wire and breaker, and check voltage drop over the distance",
   "calc-busbar": "Size of busbar for the current",
   "calc-neutral": "How much current the neutral carries",
   "calc-soil-resistivity": "Turn ground test readings into soil resistivity",
   "calc-grounding": "Size the ground wire, bonding jumper or ground rods, with a picture of each",
   "calc-conduit-fill": "Will these wires fit in this conduit?",
   "calc-box-fill": "Will these wires and devices fit in this box?",
   "calc-supports": "How far apart to strap conduit and cable",
   "calc-tap": "Splitter supply, tap wire and disconnect for a panel, receptacle or other load",
   "calc-motors": "Wire, fuse or breaker, overload, tap and disconnect for one motor",
   "calc-multi-motor": "Several motors on one splitter, with a tap length for each",
   "calc-transformer": "Wire and breakers on both sides of a transformer",
   "calc-capacitor": "Capacitors to bring up a low power factor",
   "calc-drives": "Across-the-line, soft starter or VFD: compare for your motor",
   "calc-existing-service-capacity": "Can this house service take more load?",
   "calc-panel-load-balancing": "Lay out panel breakers and even out the two legs",
   "calc-service": "Service size for a house, apartment, school, hotel or shop",
   "calc-refrigeration": "Wire, breaker, tap and disconnect for AC and refrigeration units, from the nameplate",
   "calc-heating": "Wire, breaker, tap and disconnect for electric heat",
   "calc-lighting": "How many circuits your lights need, and the disconnect that feeds them",
   "calc-firepump": "Wire and protection for a fire pump",
   "calc-firealarm": "Fire alarm circuits, house smoke and CO alarms, and security panels",
   "calc-welders": "Wire, protection, tap and disconnect for welders, using duty cycle",
   "calc-class-circuits": "Low-voltage and control wiring limits",
   "calc-patient-care": "Checks for hospital patient areas and isolated power"
 };
 const plain=all.map(tool=>{
  const use=plainUse[tool.id];if(!use)return tool;
  const known=new Set((tool.name+' '+use+' '+tool.keywords).toLowerCase().split(/[^a-z0-9.-]+/)),kept=[...new Set(tool.description.toLowerCase().split(/[^a-z0-9.-]+/))].filter(w=>w.length>2&&!known.has(w));
  return Object.assign({},tool,{description:use,keywords:(tool.keywords+' '+kept.join(' ')).trim()});
 });
 g.EWBTaskCatalog=Object.freeze(plain);
 g.EWBCanonicalToolId=function(id){const next=g.EWBToolAliases[id];return next&&plain.some(t=>t.id===next)?next:id;};
})(window);
/* Line drawings shared with the Windows app (Icons.cs) and Android (ToolIcons.kt): one per tool, or one per kind of work. */
(function(g){'use strict';
 var ICONS={"bend":"M3 21V14A10 10 0 0 1 13 4H21M8 21V14A5 5 0 0 1 13 9H21M3 21H8M21 4V9","bolt":"M13.5 2L4.5 13.5H11L9.5 22L19.5 9.5H12.5Z","box":"M12 2.5L20.5 7V17L12 21.5L3.5 17V7ZM3.5 7L12 11.5L20.5 7M12 11.5V21.5","calculator":"M5 2.5H19V21.5H5ZM8 6H16V9.5H8ZM8.5 13.5H8.6M12 13.5H12.1M15.5 13.5H15.6M8.5 17.5H8.6M12 17.5H12.1M15.5 17.5H15.6","career":"M12 2.5A9.5 9.5 0 1 1 12 21.5A9.5 9.5 0 1 1 12 2.5M12 6.5V12L16 14.5","chat":"M3 4H21V17H11L6.5 21V17H3ZM7.5 9H16.5M7.5 12.5H13","check":"M5 3.5H19V21.5H5ZM9 2H15V5.5H9ZM8.5 13L11 15.5L15.5 10.5","code":"M4 4.5C7 3 10 3.5 12 5.5C14 3.5 17 3 20 4.5V19.5C17 18 14 18.5 12 20.5C10 18.5 7 18 4 19.5ZM12 5.5V20.5","conduit":"M12 2.5A9.5 9.5 0 1 1 12 21.5A9.5 9.5 0 1 1 12 2.5M12 5.5A3 3 0 1 1 12 11.5A3 3 0 1 1 12 5.5M8 12A3 3 0 1 1 8 18A3 3 0 1 1 8 12M16 12A3 3 0 1 1 16 18A3 3 0 1 1 16 12","drawing":"M3 21V3L21 21ZM7.5 16.5V12.5L11.5 16.5Z","folder":"M2.5 5H9.5L11.5 7.5H21.5V19.5H2.5ZM2.5 11H21.5","ground":"M12 3V12M4 12H20M7 16H17M10 20H14","line":"M12 2.5V8M7 8H17M7 8V12.5M17 8V12.5M5 12.5H9V16.5H5ZM15 12.5H19V16.5H15ZM7 16.5V21.5M17 16.5V21.5","meter":"M5 2.5H19V21.5H5ZM8 5.5H16V10H8ZM12 12.5A3 3 0 1 1 12 18.5A3 3 0 1 1 12 12.5M12 15.5L13.8 13.7","motor":"M12 4A8 8 0 1 1 12 20A8 8 0 1 1 12 4M8.5 15.5V8.8L12 13L15.5 8.8V15.5M1.5 12H4M20 12H22.5","news":"M3 4.5H17.5V19.5H5A2 2 0 0 1 3 17.5ZM17.5 9H21V17.5A2 2 0 0 1 17.5 18.5M6.5 8.5H14M6.5 12H14M6.5 15.5H11","panel":"M5 2.5H19V21.5H5ZM8 6.5H11M13 6.5H16M8 10.5H11M13 10.5H16M8 14.5H11M13 14.5H16M12 5V16M9.5 18.8H14.5","pole":"M12 2.5V21.5M5 6H19M7.5 10.5H16.5M5 6V4M19 6V4M8 21.5H16","power":"M2 12C4 4 7 4 9 12C11 20 14 20 16 12C17.5 6 19.5 5 22 9M2 21H22","pullbox":"M5 5H19V19H5ZM1.5 9.5H5M1.5 14.5H5M19 9.5H22.5M19 14.5H22.5M9 9H15V15H9Z","quote":"M5 2.5H15L19 6.5V21.5H5ZM15 2.5V6.5H19M12 9.5V18.5M14.3 11.3C13.5 10.2 9.7 10.2 9.7 12.2C9.7 14.4 14.3 13.6 14.3 15.9C14.3 17.9 10.3 17.9 9.5 16.6","shield":"M12 2.5L20 5.5V11.5C20 16.5 16.8 20 12 21.5C7.2 20 4 16.5 4 11.5V5.5ZM8.5 12L11 14.5L15.5 9.5","study":"M1.5 9L12 4L22.5 9L12 14ZM6 11.5V16.5C8 19.2 16 19.2 18 16.5V11.5M22.5 9V15","transformer":"M8.7 6A6 6 0 1 1 8.7 18A6 6 0 1 1 8.7 6M15.3 6A6 6 0 1 1 15.3 18A6 6 0 1 1 15.3 6","tray":"M4 3V21M20 3V21M4 6H20M4 12H20M4 18H20","trench":"M2 7H7L9 20H15L17 7H22M12 14.5A2.5 2.5 0 1 1 12 19.5A2.5 2.5 0 1 1 12 14.5M10.5 3L12 4.5L13.5 3"},
  BY_TOOL={"generator-install":"bolt","transformer-install":"transformer","transformer-from-loads":"transformer","calculation-report":"quote","electrician-calculator":"calculator","conduit-marks":"bend","bender-calibrate":"bend","calc-voltage":"bolt","pull-box":"pullbox","calc-box-fill":"box","calc-conduit-fill":"conduit","cable-tray-planner":"tray","strut-rack":"tray","calc-soil-resistivity":"ground","burial-depth":"trench","service-mast":"pole","overhead-line-layout":"pole","calc-transformer":"transformer","cec-transformer":"transformer","calc-service":"panel","ontario-service-capacity":"panel","calc-existing-service-capacity":"panel","calc-grounding":"ground","substation-grounding":"ground","bonding-lookup-basis":"ground","calc-refrigeration":"motor","calc-firepump":"motor","calc-drives":"motor","motor-control":"motor","calc-motors":"motor","calc-multi-motor":"motor","guided-motor-tap":"motor","fault":"meter","relay":"meter","one-line":"line","panel-designer":"panel","nameplates":"meter","takeoff":"drawing","quote":"quote","code-reference":"code","study-centre":"study","electrical-safety":"shield","trade-career":"career","code-updates":"news","ask-chatgpt":"chat","power":"power","installation-route-planner":"bend","system-designer":"line","trade-credentials":"shield","full-path-voltage-drop":"bolt","bare-busbar-review":"tray","wire-connector-selector":"conduit"},
  BY_KIND={"installation":"bend","utility":"pole","calculations":"calculator","engineering":"line","troubleshooting":"meter","projects":"folder","reference":"code","testing":"check","safety":"shield"};
 g.EWBToolIcon=function(item){var s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',ICONS[BY_TOOL[item.id]||BY_KIND[item.category]]||ICONS.calculator);s.append(p);return s;};
})(window);
