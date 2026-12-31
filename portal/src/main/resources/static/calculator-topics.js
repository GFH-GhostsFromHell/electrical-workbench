/* Single authoritative task directory for the calculator hub and tool search. */
(function(root,build){
  'use strict';
  const entries=build();
  if(typeof module==='object'&&module.exports)module.exports=entries;
  root.EWBCalculatorTopics=entries;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const G=id=>'/guided-calculators.html?tool='+id;
  const C=(section,tab)=>'/calculators.html?section='+section+(tab===undefined?'':'&tab='+tab);
  const A=id=>'/advanced-calculations.html?tool='+id;
  const L=(label,url,purpose='')=>({label,url,purpose});
  const topics=[];
  const add=(id,name,group,description,terms,primary,alternatives=[],findable=true)=>{
    topics.push({id,name,group,description,terms,primary,alternatives,findable});
  };
  add('conductor','Conductor ampacity and derating','Conductors & Wiring','Size conductors and review correction factors, terminal limits, continuous loading and OCPD.','wire cable table 5a 5c 4-006 60c 75c 90c sizing',
    L('Guided conductor sizing',G('ampacity')),[],false);
  add('voltage','Circuit sizing, ampacity & voltage drop','Conductors & Wiring','Review conductor ampacity, derating, circuit drop, maximum run and 2D/3D layout.','wire cable conductor ampacity derating sizing vd voltage drop d3 k factor appendix d maximum length',
    L('Size a circuit','/circuit-sizing.html'),[L('Conductor table / ampacity selection',G('ampacity'),'Starter table lookup for conductor selection.'),L('Guided voltage-drop example',G('conductor'),'Worked conductor selection using entered assumptions.'),L('Maximum length, K factor or circular mils',G('d3'),'Solve for length, circular mil area or K.')],false);
  add('busbar','Busbar sizing and parallel straps','Conductors & Wiring','Busbar worksheet ampacity, width, thickness and parallel bar quantity.','bus bars busbars straps copper aluminum current density 4-036',
    L('Current from bar dimensions',C('s4',1)),[L('Required width or thickness',C('s4',2),'Find the minimum bar dimensions for a given current.'),L('Number of parallel bars',C('s4',3),'Calculate a proposed quantity of parallel straps.'),L('Current density worksheet',C('s4',4),'Use a specified current-density design value.')]);
  add('neutral','Neutral current / conductor sizing','Conductors & Wiring','Split-phase imbalance and 3-phase 4-wire vector neutral calculations.','347 600 120 240 3phase vector neutral harmonic',
    L('Guided neutral sizing',G('neutral')),[],false);
  add('soil-resistivity','Earth & Soil Resistivity','Conductors & Wiring','Wenner four-point soil resistivity, inverse formulas and two-direction survey graphs.','earth ground grounding soil resistivity wenner four probe fluke 1625 test',L('Earth & soil resistivity survey','/soil-resistivity.html'));
  add('grounding','Grounding and bonding','Conductors & Wiring','Size service, equipment, transformer and second-building grounding and bonding, and check ground rods and plates.','electrode rod plate ring bond ground secondary jumper section 10 service equipment transformer building',
    L('Grounding and bonding','/grounding-bonding.html'),[L('Substation grounding','/grounding-bonding.html?task=grid','Ground grid, fence, switch handle, mat and equipment connections.'),L('Compare two conductor areas',G('ground'),'Check a chosen area against a minimum you already know.'),L('Rod, ground plate and ring geometry',A('ground')+'&focus=electrode','Calculate physical electrode dimensions and area; this is different from conductor sizing.')],false);
  add('conduit-fill','Conduit fill','Conductors & Wiring','Calculate raceway fill with editable areas, mixed conductors and 2D/3D visualization.','pipe pvc emt fill conductor count wiring raceway',
    L('Conduit fill & sizing','/conduit-fill.html'),[]);
  add('box-fill','Outlet and junction box fill','Conductors & Wiring','Mixed conductors, fixture studs, hickeys, devices, box models and 2D/3D preview.','junction box cubic volume conductor device fill',
    L('Size a Box','/box-fill.html'),[]);
  add('pull-box','Pull box dimensions','Conductors & Wiring','Straight, angle, U and back-wall pull dimensions.','12-3036 junction pull',
    L('Pull box sizing & marking','/pull-box-calcs.html'),[],false);
  add('supports','Conduit supports and cable straps','Conductors & Wiring','Estimate support spacing and fastening points for straight runs.','emt pvc bx ac90 nmd90 fastening straps supports',
    L('Conduit supports',C('s12',5)),[L('Cable straps (BX, AC90, NMD90)',C('s12',4),'Different installation: estimate cable fasteners rather than conduit supports.')]);
  add('tap','Splitter & Disconnects','Motors & Protection','Supply conductors, tap wire, fused switch or breaker, and the wire after it, for a load on a splitter or feeder.','taps and disconnects splitters rules tap conductors one third 1/3 tap 3 m 7.5 m fuse breaker feeder',
    L('Splitter and disconnect',C('s14',0)),[L('Motor tap',C('s28',0),'A motor has its own tap rule. Its tap is on the motor page.'),L('Several motors on one splitter',C('s28',2),'Each motor has its own tap length.')]);
  add('motors','Motor protection and overload','Motors & Protection','AC/DC motor conductors, overloads, fuses, breakers and starting checks, with a picture of the fuse or breaker.','flc fla ocpd motors starters section 28 fuse class j rk1 rk5 cc t l hrc hrci hrcii time delay fast acting breaker type interrupting rating kaic 14-212 14-012 moulded case inverse time instantaneous',
    L('AC motor protection',C('s28',0)),[L('DC motor branch circuit',C('s28',1),'Use for DC motors instead of AC induction motors.'),L('Select a VFD, starter or soft starter','/motor-starter-selector.html','Choose and compare controllers, not branch overcurrent protection.')],false);
  add('multi-motor','Multiple motor feeder','Motors & Protection','Several motors on one splitter: the feeder, the splitter, and the tap length, disconnect and wire for each motor.','28-204 motor feeder largest simultaneous start motors splitter tap taps disconnect',
    L('Multiple motors · Section 28',C('s28',2)),[]);
  add('transformer','Transformer sizing / protection','Motors & Protection','Primary/secondary currents, protection, transformer banks and impedance.','kva 600 208 4160 volts xfmr fusing transformer fault current',
    L('Guided transformer sizing',G('xfmr')),[L('Dry-type transformer installation',C('s26',1),'Check the equipment-installation worksheet.'),L('Medium-voltage transformer',C('s26',2),'Use the high-voltage-specific worksheet when applicable.')],false);
  add('capacitor','Capacitors / power factor','Motors & Protection','Calculate kVAR capacitor banks and power-factor correction.','pf reactive kvar power factor capacitor banks',
    L('Power factor correction',C('s26',5)),[L('Capacitor bank installation',C('s26',4),'Use when sizing a bank rather than solving for power factor.')]);
  add('drives','Starter, VFD and soft starter','Motors & Protection','Compare DOL, wye-delta, soft starting and variable-frequency drives.','motor starter star delta ac dc vfd drive softstart',
    L('Motor drive selector','/motor-starter-selector.html'),[],false);
  add('existing-service-capacity','Existing Service & Panel Capacity','Services & Equipment','Assess additional residential loads using historical utility demand or a full dwelling recalculation. Includes meter demand measurement, timed meter cycles or pulses, kW and estimated line current.','add circuit panel capacity upgrade hot tub ev charger peak hourly hydro 8-106 8-200 meter demand smart meter current instantaneous load Kh pulse stopwatch kWh',
    L('Check existing service capacity','/existing-service-capacity.html'),[]);
  add('panel-load-balancing',"Panel Schedule & Load Balancing","Services & Equipment","Visual 120/240 V breaker layout, L1/L2 current estimates, continuous-load screens, neutral estimate and kVA/kW capacity comparison.","panel schedule circuit directory load balancing split phase L1 L2 tandem breaker two pole neutral current service capacity kVA kW power factor Services & Equipment calculator",L('Plan panel and balance loads','/panel-load-balancing.html'),[]);
  add('service','Service demand / occupancy','Services & Equipment','Residential, apartment, hotel, school, hospital and industrial demand.','dwelling apartments hotel school hospital section 8 commercial industrial',
    L('Guided service demand',G('service')),[],false);
  add('refrigeration','Refrigeration / HVAC compressors','Services & Equipment','One compressor or several, from RLA, LRA, MCA and MOCP, with the tap and disconnect for each.','air conditioner compressor refrigeration hvac mca mocp tap disconnect',
    L('Compressor',C('s28',5)),[L('Several compressors on one splitter',C('s28',6),'Each compressor has its own tap length.'),L('Verify marked MCA and MOCP',A('hvac')+'&focus=nameplate','Use the equipment nameplate instead of estimating a group of compressors.')],false);
  add('heating','Electric heating / continuous load','Services & Equipment','Electric heater current, continuous-load factor and protection.','electric heater watts space heating 208 volt section 62',
    L('Electric heating worksheet',A('hvac')+'&focus=heating'),[]);
  add('lighting','Lighting Circuits','Services & Equipment','Share lights over circuits and phases, then size the disconnect and tap.','lights light fixtures luminaire led ballast driver high bay 347 120 circuits per breaker continuous load disconnect tap section 30',
    L('Lighting circuits',A('lighting')+'&focus=lights'),[]);
  add('firepump','Fire pump feeder','Services & Equipment','Motor and jockey-pump conductor plus controller/protection checks.','fire pumps jockey locked rotor section 32',
    L('Guided fire pump',G('firepump')),[],false);
  add('firealarm','Fire Alarm & Security Circuits','Services & Equipment','Horn circuits, batteries, annunciators, isolator and relay modules, sprinkler switches, loop cable, broken wires, house smoke and CO alarms, and security panels, each with a picture.','fire alarm class a class b nac idc 24v 3.9k 4.7k 5.6k eol end of line battery standby resistor horn strobe pull station smoke detector carbon monoxide co heat detector security burglar motion zone keypad annunciator booster power supply isolator isolation module relay module monitor module addressable slc loop fan shutdown door holder plug-in transformer 16.5 trouble ground fault riser floors tamper cover switch supervisory sprinkler waterflow flow switch valve loop resistance capacitance cable length mounting height mount rough-in finished floor ontario fire code inspection testing annual monthly records s536 who can test landlord symbols legend drawing duct detector speaker firefighter phone',
    L('Fire alarm and security','/fire-alarm.html'),[L('How many smoke and CO alarms a house needs','/fire-alarm.html?task=home','Counts and places them by storey and bedroom.'),L('Security panel transformer and battery','/fire-alarm.html?task=power','Device load, battery and transformer wire.')],false);
  add('welders','Welder duty cycle / feeder','Services & Equipment','Single- and multiple-welder demand and protection worksheets.','welders welding arc resistance 42a 42b 42c duty cycle',
    L('Single welder',C('s42',0)),[L('Multiple-welder feeder',C('s42',1),'Apply multi-unit demand and duty-cycle adjustments rather than a single welder.')]);
  add('class-circuits','Class 1 / Class 2 circuits','Services & Equipment','Power-limited and low-voltage control-circuit worksheets.','section 16 class one class two 24 volt low voltage',
    L('Section 16 circuit',C('s16',0)));
  add('patient-care','Patient care / isolated systems','Services & Equipment','Healthcare electrical environments and isolated-system worksheets.','hospital medical isolated patient care section 24',
    L('Patient-care environment',C('s24',0)),[L('Isolated power systems',C('s24',1),'Different patient-care worksheet for isolated electrical systems.')]);
  add('cec-reference','CEC sections and general reference','Code & Reference','Find Section 2 reminders and full section-organized worksheets.','cec canadian electrical code oesc 2024 rules 2 4 8 10 12 14 16 24 26 28 32 42',
    L('CEC Section 2 general',C('s2')));
  add('relay','Protection / relay calculations','Code & Reference','Industrial current-transformer ratios, relay pickup and commissioning.','ct pt instrument 4-20ma trip protection',
    L('Protection and relay tools','/industrial-commissioning.html'),[],false);
  return Object.freeze(topics.map(t=>Object.freeze(t)));
});