(function () {
  function positive(value) { return Number.isFinite(value) && value > 0; }

  function busbar(width, thickness, material) {
    if (![width, thickness].every(positive) || !['copper', 'aluminum'].includes(material)) {
      throw new Error('Enter valid bar dimensions and material.');
    }
    const area = width * thickness;
    if (!positive(area)) throw new Error('Bar area is outside the supported range.');
    const ampacity = thickness <= 6.35 ? Math.min(1200, area / 645 * (material === 'copper' ? 1000 : 700)) : null;
    return {area, ampacity};
  }

  function standby(runKw, runKva, startKva, voltage, generatorKw, generatorKva, atsA, normalA) {
    if (![runKw, runKva, startKva, voltage, generatorKw, generatorKva, atsA, normalA].every(positive)
        || runKva < runKw || startKva < runKva) throw new Error('Check ratings. Starting scenario kVA must include concurrent loads and be at least running kVA.');
    const loadA = runKva * 1000 / voltage;
    return {loadA, startKva, runningFits: runKw <= generatorKw && runKva <= generatorKva, atsFits: atsA >= Math.max(loadA, normalA)};
  }

  function voltageDropCurrent(amps, basis) {
    if (!positive(amps) || !['connected', 'demand', 'ocpd'].includes(basis)) {
      throw new Error('Enter a positive current or OCPD rating and a valid basis.');
    }
    return basis === 'ocpd' ? amps * 0.8 : amps;
  }

  function dwellingLengthCheck(lengthM, tableLimitM) {
    if (![lengthM, tableLimitM].every(positive)) throw new Error('Enter positive lengths.');
    return {fits: lengthM <= tableLimitM, marginM: tableLimitM - lengthM};
  }

  function segmentDrop(voltage, phases, lengthM, amps, resistanceOhmsPerKm, reactance = 0, powerFactor = 1) {
    if (![voltage, lengthM, amps, resistanceOhmsPerKm].every(positive) || ![1, 3].includes(phases)) {
      throw new Error('Enter positive voltage, length, current and conductor resistance.');
    }
    if (!Number.isFinite(reactance) || reactance < 0 || !positive(powerFactor) || powerFactor > 1) {
      throw new Error('Enter non-negative reactance and a power factor greater than zero and at most one.');
    }
    const impedanceTerm = resistanceOhmsPerKm * powerFactor + reactance * Math.sqrt(1 - powerFactor ** 2);
    const factor = phases === 1 ? 2 : Math.sqrt(3);
    const percent = factor * lengthM / 1000 * amps * impedanceTerm / voltage * 100;
    if (!Number.isFinite(percent)) throw new Error('Voltage drop is outside the supported range.');
    return percent;
  }

  function voltagePath(segments) {
    if (!segments.length || segments.some(value => !Number.isFinite(value) || value < 0)) throw new Error('Enter every segment drop as a non-negative percentage.');
    const total = segments.reduce((sum, value) => sum + value, 0);
    return {total, segmentFits: segments.every(value => value <= 3), pathFits: total <= 5 + 1e-9};
  }

  function serviceCapacity(existing, additional, rating, mode, managedLimit) {
    if (![existing, additional].every(value => Number.isFinite(value) && value >= 0) || !positive(rating)) {
      throw new Error('Enter valid demand and limiting service rating values.');
    }
    if (!['unmanaged', 'managed', 'eligible-exclusion'].includes(mode)) throw new Error('Select a demand treatment.');
    if (mode === 'managed' && (!Number.isFinite(managedLimit) || managedLimit < 0 || managedLimit > additional)) {
      throw new Error('Enter an approved management limit between zero and the unmanaged added demand.');
    }
    const addedDemand = mode === 'eligible-exclusion' ? 0 : mode === 'managed' ? managedLimit : additional;
    const total = existing + addedDemand;
    if (!Number.isFinite(total)) throw new Error('Total demand is outside the supported range.');
    return {addedDemand, total, margin: rating - total};
  }

  function bondingBasis(location, ocpd, conductorAmpacity, groups) {
    if (!['jumper', 'service', 'downstream', 'upsized'].includes(location)
        || !Number.isSafeInteger(groups) || groups < 1
        || (groups > 1 && ['jumper', 'service'].includes(location))) {
      throw new Error('Select a valid bonding location and number of separate parallel groups.');
    }
    const usesAmpacity = location === 'service' || location === 'upsized';
    const basis = usesAmpacity ? conductorAmpacity : ocpd;
    if (!positive(basis)) throw new Error('Enter the rating or ampacity for the selected sizing basis.');
    return {amps: usesAmpacity ? basis : basis / groups, usesAmpacity};
  }

  function continuousLimit(device, ampacity, marking, singleConductors) {
    if (![device, ampacity].every(positive) || ![80, 100].includes(marking)) {
      throw new Error('Enter the device rating, conductor ampacity and applicable continuous-use marking.');
    }
    const deviceLimit = device * marking / 100;
    const conductorLimit = ampacity * (singleConductors ? (marking === 100 ? 0.85 : 0.70) : marking / 100);
    return {deviceLimit, conductorLimit, limit: Math.min(deviceLimit, conductorLimit)};
  }

  function terminationColumn(marking, equipmentA, conductorMarking, highVoltage) {
    if ([60, 75, 90].includes(marking)) return marking;
    if (marking !== 0 || !['none', 'small', 'large'].includes(conductorMarking)) {
      throw new Error('Select valid equipment markings.');
    }
    if (highVoltage) return null;
    if (!positive(equipmentA)) throw new Error('Enter the unmarked equipment rating.');
    const small = equipmentA <= 100 || conductorMarking === 'small';
    const large = equipmentA > 100 || conductorMarking === 'large';
    return small === large ? null : small ? 60 : 75;
  }

  function suiteDiversity(suiteDemands) {
    if (suiteDemands.length < 2 || suiteDemands.some(value => !Number.isFinite(value) || value < 0)) {
      throw new Error('Enter at least two valid suite demands.');
    }
    const sorted = [...suiteDemands].sort((a, b) => b - a);
    const tiers = [[1, 1], [2, 0.65], [2, 0.40], [15, 0.25], [Infinity, 0.10]];
    let start = 0;
    const demand = tiers.reduce((sum, [count, factor]) => {
      const tier = sorted.slice(start, start + count);
      start += count;
      return sum + tier.reduce((subtotal, value) => subtotal + value, 0) * factor;
    }, 0);
    if (!Number.isFinite(demand)) throw new Error('Demand is outside the supported range.');
    return demand;
  }

  function modelRatings(startLoad, startRating, availableFault, withstandRating, protectionMatched) {
    function compare(required, limit) {
      return [required, limit].every(positive) ? (required <= limit ? 'within' : 'exceeds') : 'unverified';
    }
    return {
      startup: compare(startLoad, startRating),
      atsFault: protectionMatched ? compare(availableFault, withstandRating) : 'unverified'
    };
  }


  // Orthographic projection of actual rectangular prism vertices, not a
  // constant-depth extrusion. Normalize before rotating to avoid overflow.
  function barProjection(width, thickness, length, yaw, pitch) {
    if (![width, thickness, length].every(positive) || ![yaw,pitch].every(Number.isFinite)) throw new Error('Enter valid dimensions and rotation.');
    const max=Math.max(width,thickness,length);
    const w=width/max/2,h=thickness/max/2,l=length/max/2;
    const a=yaw*Math.PI/180,b=pitch*Math.PI/180;
    const vertices=[[-w,-h,-l],[w,-h,-l],[w,h,-l],[-w,h,-l],[-w,-h,l],[w,-h,l],[w,h,l],[-w,h,l]].map(([x,y,z])=>{
      const X=x*Math.cos(a)+z*Math.sin(a), Z=-x*Math.sin(a)+z*Math.cos(a);
      return [X,y*Math.cos(b)-Z*Math.sin(b),y*Math.sin(b)+Z*Math.cos(b)];
    });
    const scale=174/Math.max(...vertices.map(v=>Math.abs(v[0])*2),...vertices.map(v=>Math.abs(v[1])*2));
    const points=vertices.map(v=>[180+v[0]*scale,115+v[1]*scale,v[2]]);
    const faces=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[3,2,6,7],[0,3,7,4],[1,2,6,5]].map((indices,index)=>({indices,index,depth:indices.reduce((sum,i)=>sum+points[i][2],0)/4})).sort((a,b)=>a.depth-b.depth);
    return {points,faces};
  }

  if (typeof module !== 'undefined') {
    module.exports = {busbar, standby, voltagePath, segmentDrop, voltageDropCurrent, dwellingLengthCheck, serviceCapacity, bondingBasis, continuousLimit, terminationColumn, suiteDiversity, modelRatings, barProjection};
    return;
  }

  // Record the exact successful result, original fields (including unchecked
  // confirmation boxes), and explicit arithmetic from the worksheet engine.
  const archiveActions=new WeakMap();
  function formFields(form) {
    const fields={};
    for(const input of form.elements){
      if(!input.name||input.disabled||!input.matches('input,select,textarea'))continue;
      const label=input.labels?.[0]||input.closest('label');
      const labelCopy=label?.cloneNode(true);
      labelCopy?.querySelectorAll('input,select,textarea').forEach(n=>n.remove());
      fields[input.name]={label:labelCopy?.textContent.trim()||input.name,type:input.type,value:input.type==='checkbox'||input.type==='radio'?input.checked:input.value};
    }
    return fields;
  }
  function clearArchive(output){
    const prior=archiveActions.get(output);
    if(prior){prior.action?.invalidate();prior.host.remove();archiveActions.delete(output)}
  }
  function archive(form,output,evidence){
    clearArchive(output);
    const host=document.createElement('div');output.after(host);
    const title=form.closest('section')?.querySelector('h2')?.textContent||document.title;
    const action=window.EWBProjectCalculations?.attach(host,output,evidence,null,formFields(form),{title,capture:()=>formFields(form)});
    if(action)archiveActions.set(output,{host,action});else host.remove();
  }
  function bind(id, calculate) {
    const form = document.getElementById(id);
    const output = document.getElementById(id + '-out');
    if (!form || !output) return;
    form.addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(form);
      clearArchive(output);
      try { const result=calculate(data, key => Number(data.get(key)));output.textContent=result.text;archive(form,output,result.evidence); }
      catch (error) { output.textContent = error.message; }
    });
    form.addEventListener('input', () => { clearArchive(output);output.textContent = ''; });
  }


  // Stable legacy hashes open a single worksheet. No duplicate task catalog.
  const workspace=document.getElementById('power-workspace');
  const sections=[...workspace.querySelectorAll(':scope > section')];
  const index=document.getElementById('power-index');
  for(const section of sections){
    const link=document.createElement('a');link.href='#'+section.id;link.textContent=section.querySelector('h2').textContent;index.append(link);
  }
  function route(){
    const selected=sections.find(section=>'#'+section.id===location.hash);
    sections.forEach(section=>{section.hidden=section!==selected});
    index.hidden=document.getElementById('power-print').hidden=Boolean(selected);workspace.hidden=!selected;
    const title=selected?selected.querySelector('h2').textContent:'Power worksheets';
    document.getElementById('power-title').textContent=title;
    document.getElementById('power-subtitle').textContent=selected?'Electrical Workbench · installation worksheet':'Choose a worksheet.';
    document.title=title+' · Electrical Workbench';
    if(selected)window.scrollTo(0,0);
  }
  window.addEventListener('hashchange',route);
  route();

  const barForm=document.getElementById('busbar'), drawing=document.getElementById('bar-drawing'), resultOut=document.getElementById('busbar-out');
  const orbit=document.getElementById('bar-orbit'),yawInput=document.getElementById('bar-yaw'),pitchInput=document.getElementById('bar-pitch');
  const note=document.getElementById('bar-drawing-note');
  const ns='http://www.w3.org/2000/svg';
  let mode='2d',drag=null;
  const num=(key)=>Number(barForm.elements.namedItem(key).value);
  const format=(v)=>Number(v.toPrecision(8)).toString();
  function svg(tag,attrs,txt){
    const node=document.createElementNS(ns,tag);
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
    if(txt!==undefined)node.textContent=txt;drawing.append(node);return node;
  }
  function line(x1,y1,x2,y2){svg('line',{x1,y1,x2,y2,class:'dim-line'})}
  function text(x,y,label,anchor='middle'){svg('text',{x,y,'text-anchor':anchor},label)}
  function dimension(x1,y1,x2,y2,label,tx,ty){
    line(x1,y1,x2,y2);const dx=x2-x1,dy=y2-y1,mag=Math.hypot(dx,dy)||1;
    const nx=-dy/mag*4,ny=dx/mag*4;
    line(x1-nx,y1-ny,x1+nx,y1+ny);line(x2-nx,y2-ny,x2+nx,y2+ny);
    text(tx,ty,label);
  }
  function draw(){
    drawing.replaceChildren();
    drawing.dataset.mode=mode;
    drawing.setAttribute('aria-label',mode==='2d'?'Dimensioned rectangular busbar cross-section':'Rotatable orthographic model of rectangular busbar');
    const width=num('width'),thickness=num('thickness'),length=num('length'),material=barForm.elements.material.value;
    const valid=[width,thickness,length].every(positive);
    if(!valid){note.textContent='Enter positive dimensions to display geometry.';return}
    const colors=material==='copper'?['#c47b48','#e8ad79','#96552f']:['#a5b4c1','#dae1e6','#738391'];
    if(mode==='2d'){
      const scale=Math.min(190/width,112/thickness),w=width*scale,h=thickness*scale,x=160-w/2,y=105-h/2;
      svg('rect',{x,y,width:w,height:h,fill:colors[0],stroke:colors[2],'stroke-width':1});
      line(x,y+h+4,x,y+h+26);line(x+w,y+h+4,x+w,y+h+26);
      dimension(x,y+h+22,x+w,y+h+22,format(width)+' mm',160,y+h+39);
      line(x+w+4,y,x+w+25,y);line(x+w+4,y+h,x+w+25,y+h);
      dimension(x+w+21,y,x+w+21,y+h,'',0,0);
      text(180,18,'Thickness: '+format(thickness)+' mm');
      text(180,223,'Cross-section · '+(material==='copper'?'Copper':'Aluminum'));
      note.textContent='Width and thickness are drawn proportionally. Dimension labels show the entered measurements.';
    }else{
      const model=barProjection(width,thickness,length,Number(yawInput.value),Number(pitchInput.value));
      for(const face of model.faces){svg('polygon',{points:face.indices.map(i=>model.points[i].slice(0,2).join(',')).join(' '),fill:colors[face.index%3],stroke:colors[2],'stroke-width':.8})}
      text(180,18,'Width '+format(width)+' mm · Thickness '+format(thickness)+' mm');
      text(180,224,'Length '+format(length)+' mm');
      note.textContent='Rotatable, proportionate geometry of one bare bar. No supports, holes, or assembly rating inferred.';
    }
  }
  function setMode(next){
    mode=next;orbit.hidden=mode!=='3d';
    for(const button of document.querySelectorAll('[data-bar-view]'))button.setAttribute('aria-pressed',String(button.dataset.barView===mode));
    draw();
  }
  function updateResult(){
    clearArchive(resultOut);resultOut.replaceChildren();
    try{
      if(!positive(num('length')))throw new Error('Enter a positive illustrated length.');
      const result=busbar(num('width'),num('thickness'),barForm.elements.material.value);
      const grid=document.createElement('div');grid.className='bar-result-grid';
      for(const [label,val] of [['Cross-sectional area',result.area.toFixed(2)+' mm²'],['Rule 4-036 screening ceiling',result.ampacity===null?'Not applicable':result.ampacity.toFixed(1)+' A']]){
        const tile=document.createElement('div');tile.className='bar-metric';const name=document.createElement('span'),value=document.createElement('strong');name.textContent=label;value.textContent=val;tile.append(name,value);grid.append(tile);
      }
      resultOut.append(grid);
      if(result.ampacity===null){const warning=document.createElement('p');warning.textContent='Thickness is outside the flat-bar density provision. Verify the applicable rating.';resultOut.append(warning)}
      archive(barForm,resultOut,{reference:'Rule 4-036; Rule 12-2600',areaMm2:result.area,screeningCeilingA:result.ampacity,mathSteps:[{formula:'Area = width × thickness',substitution:num('width')+' × '+num('thickness'),result:result.area,unit:'mm²'},...(result.ampacity===null?[]:[{formula:'Screening ceiling = min(1200, area / 645 × material density)',substitution:'min(1200, '+result.area+' / 645 × '+(barForm.elements.material.value==='copper'?1000:700)+')',result:result.ampacity,unit:'A'}])],limitations:'Single bare bar screening; no assembly approval. Illustrated length does not affect this calculation.'});
    }catch(error){resultOut.textContent=error.message}
    draw();
  }
  barForm.addEventListener('submit',event=>{event.preventDefault();updateResult()});
  barForm.addEventListener('input',()=>{clearArchive(resultOut);resultOut.textContent='Inputs changed — calculate again to review the screening result.';draw()});
  document.querySelectorAll('[data-bar-view]').forEach(button=>button.addEventListener('click',()=>setMode(button.dataset.barView)));
  [yawInput,pitchInput].forEach(input=>input.addEventListener('input',draw));
  document.getElementById('bar-reset').addEventListener('click',()=>{yawInput.value=35;pitchInput.value=25;draw()});
  drawing.addEventListener('pointerdown',event=>{if(mode!=='3d')return;drag={id:event.pointerId,x:event.clientX,y:event.clientY};drawing.setPointerCapture(event.pointerId)});
  drawing.addEventListener('pointermove',event=>{if(!drag||drag.id!==event.pointerId)return;
    yawInput.value=((Number(yawInput.value)+(event.clientX-drag.x)*.7+540)%360)-180;
    pitchInput.value=Math.max(-80,Math.min(80,Number(pitchInput.value)+(event.clientY-drag.y)*.7));
    drag.x=event.clientX;drag.y=event.clientY;draw();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])drawing.addEventListener(event,()=>{drag=null});
  draw();

  bind('standby', (data, n) => {
    const result = standby(n('kw'), n('kva'), n('starting'), n('voltage'), n('ratedKw'), n('ratedKva'), n('ats'), n('normal'));
    const model = modelRatings(result.startKva, n('startRating'), n('fault'), n('wcr'), data.has('protectionMatched'));
    return {text:`Running current: ${result.loadA.toFixed(1)} A. Generator running screen: ${result.runningFits ? 'within entered ratings' : 'exceeds entered ratings'}. ATS current screen: ${result.atsFits ? 'within entered rating' : 'exceeds entered rating'}. Verify motor-start capability for the ${result.startKva} kVA startup scenario against the model data.`,evidence:{...result,model,mathSteps:[{formula:'Running current = running kVA × 1000 / voltage',substitution:n('kva')+' × 1000 / '+n('voltage'),result:result.loadA,unit:'A'},{formula:'ATS current requirement = max(running current, normal source requirement)',result:Math.max(result.loadA,n('normal')),unit:'A'}],limitations:'Single-phase preliminary worksheet; verify actual manufacturer ratings and protection.'}};
  });

  bind('voltage-path', (data) => {
    const rows = data.get('segments').trim().split(/\r?\n/);
    const mathSteps=[];
    const segments = rows.map((row, index) => {
      const parts = row.split(',').map(part => part.trim());
      if (![3, 4, 6].includes(parts.length) || parts.some(part => !part)) {
        throw new Error(`Segment ${index + 1}: enter 3, 4 or 6 fields with no blanks.`);
      }
      const [length, current, resistance, basis = 'connected', reactance = '0', pf = '1'] = parts;
      try {
        const voltage=Number(data.get('voltage')),phases=Number(data.get('phases')),amps=voltageDropCurrent(Number(current),basis.toLowerCase()),r=Number(resistance),x=Number(reactance),p=Number(pf),factor=phases===1?2:Math.sqrt(3);
        const percent=segmentDrop(voltage,phases,Number(length),amps,r,x,p);
        mathSteps.push({segment:index+1,formula:'VD% = phase factor × length km × effective current × (R × PF + X × √(1 − PF²)) / V × 100',inputs:{voltage,phases,lengthM:Number(length),enteredCurrentA:Number(current),basis,effectiveCurrentA:amps,resistanceOhmsPerKm:r,reactanceOhmsPerKm:x,powerFactor:p,phaseFactor:factor},result:percent,unit:'%'});
        return percent;
      } catch (error) {
        throw new Error(`Segment ${index + 1}: ${error.message}`);
      }
    });
    const result = voltagePath(segments);
    const path = document.getElementById('drop-path');
    let cumulative = 0;
    path.replaceChildren(...segments.map((value, index) => {
      cumulative += value;
      const item = document.createElement('li');
      item.textContent = `Segment ${index + 1} · ${value.toFixed(2)}% drop · ${cumulative.toFixed(2)}% cumulative`;
      return item;
    }));
    return {text:`Total drop: ${result.total.toFixed(2)}%. Individual segments: ${result.segmentFits ? 'within 3%' : 'exceeds 3%'}. Full path: ${result.pathFits ? 'within 5%' : 'exceeds 5%'}.`,evidence:{reference:'Rule 8-102 general screen',...result,segments,mathSteps:[...mathSteps,{formula:'Total drop = sum of segment percentages',result:result.total,unit:'%'}]}};
  });
  document.getElementById('voltage-path').addEventListener('input', () => {
    document.getElementById('drop-path').replaceChildren();
  });

  bind('dwelling-drop', (data, n) => {
    if (!data.has('eligible')) throw new Error('Confirm the Table 68 conditions first.');
    const result = dwellingLengthCheck(n('length'), n('limit'));
    return {text:result.fits ? 'The measured length is within the entered Table 68 limit.' : 'The measured length exceeds the entered Table 68 limit.',evidence:{reference:'Table 68; user-verified entry',...result,mathSteps:[{formula:'Length margin = entered maximum − measured length',substitution:n('limit')+' − '+n('length'),result:result.marginM,unit:'m'}]}};
  });

  bind('bonding', (data, n) => {
    const result = bondingBasis(data.get('location'), n('ocpd'), n('ampacity'), n('groups'));
    return {text:`Table 16 lookup basis: ${Number(result.amps.toPrecision(8))} A (${result.usesAmpacity ? 'Table 16 column 2 · applicable conductor or parallel-set ampacity' : 'Table 16 column 1 · protective device rating or setting basis'}).`,evidence:{reference:'Rule 10-616 / Table 16 lookup basis',...result,mathSteps:[{formula:result.usesAmpacity?'Applicable conductor or parallel-set ampacity':'Protective device rating / separate groups',result:result.amps,unit:'A'}],limitations:'Lookup basis only; no final conductor size inferred.'}};
  });
  bind('continuous', (data, n) => {
    const result = continuousLimit(n('device'), n('ampacity'), n('marking'), data.has('single'));
    return {text:`Device limit: ${result.deviceLimit.toFixed(2)} A · Conductor limit: ${result.conductorLimit.toFixed(2)} A · Limiting continuous load: ${result.limit.toFixed(2)} A.`,evidence:{reference:'Rule 8-104 general screen',...result,mathSteps:[{formula:'Device rating × applicable continuous marking / 100',result:result.deviceLimit,unit:'A'},{formula:'Conductor ampacity × applicable continuous-load factor',result:result.conductorLimit,unit:'A'},{formula:'Limiting continuous load = min(device limit, conductor limit)',result:result.limit,unit:'A'}]}};
  });
  bind('termination', (data, n) => {
    const column = terminationColumn(n('marking'), n('equipment'), data.get('conductor'), data.has('high'));
    return {text:column === null ? 'Confirm the applicable termination temperature with the equipment documentation and Rule 4-006.' : `Equipment termination basis: ${column} °C. Confirm insulation compatibility and apply the relevant Rule 4-004 corrections.`,evidence:{reference:'Rule 4-006; Rule 4-004',terminationColumnC:column,decision:'Marked rating, or unmarked equipment basis; conflicting/high-voltage cases require verification.'}};
  });
  bind('mixed-suites', (data, n) => {
    const demands = data.get('suites').split(',').map(value => value.trim() ? Number(value) : NaN);
    const extras = ['hvac', 'evse', 'common'].map(n);
    if (extras.some(value => !Number.isFinite(value) || value < 0)) throw new Error('Enter valid additional demands.');
    const diversified = suiteDiversity(demands);
    const total = diversified + extras[0] + extras[1] + extras[2] * 0.75;
    if (!Number.isFinite(total)) throw new Error('Demand is outside the supported range.');
    return {text:`Diversified suite demand: ${diversified.toFixed(2)} kW. Total demand: ${total.toFixed(2)} kW.`,evidence:{reference:'Ontario Rule 8-202(3) worksheet',diversifiedKw:diversified,totalKw:total,sortedSuiteDemandsKw:[...demands].sort((a,b)=>b-a),mathSteps:[{formula:'Rank suite demands descending and apply tier factors 100%, 65%, 40%, 25%, 10%',result:diversified,unit:'kW'},{formula:'Total = diversified + HVAC + EVSE + 0.75 × common load',substitution:diversified+' + '+extras[0]+' + '+extras[1]+' + 0.75 × '+extras[2],result:total,unit:'kW'}]}};
  });
  const serviceForm = document.getElementById('service-capacity');
  const managedField = serviceForm.elements.managed;
  serviceForm.elements.mode.addEventListener('change', () => {
    managedField.disabled = serviceForm.elements.mode.value !== 'managed';
    managedField.required = !managedField.disabled;
  });
  bind('service-capacity', (data, n) => {
    if (!data.has('basisConfirmed')) throw new Error('Confirm the demand basis.');
    const result = serviceCapacity(n('existing'), n('additional'), n('rating'), data.get('mode'), n('managed'));
    const format = new Intl.NumberFormat(undefined, {maximumFractionDigits: 2});
    return {text:`Added demand: ${format.format(result.addedDemand)} A. Combined demand: ${format.format(result.total)} A. ${result.margin < 0 ? 'Over entered limit' : 'Remaining capacity'}: ${format.format(Math.abs(result.margin))} A.`,evidence:{reference:'Ontario Rule 8-106 / 8-500 worksheet',...result,mathSteps:[{formula:'Added demand per selected treatment',result:result.addedDemand,unit:'A'},{formula:'Combined = existing + added demand',substitution:n('existing')+' + '+result.addedDemand,result:result.total,unit:'A'},{formula:'Remaining = entered rating − combined demand',substitution:n('rating')+' − '+result.total,result:result.margin,unit:'A'}]}};
  });
})();
