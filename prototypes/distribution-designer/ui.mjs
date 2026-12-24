import {plan, arrange} from './distribution.mjs';
const $ = id => document.getElementById(id);
const fmt = n => n === null ? 'No sample match' : Number(n).toFixed(1).replace(/\.0$/, '');
const fields = ['scope','demandKva','reserve','mode','sourceV','outputV','panelMinimumA'];
let rows = [];
let current = 'demand';
function element(tag, text, cls) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function show(view) {
  current = view;
  for (const id of ['demand','distribution','panel']) $(id).hidden = id !== view;
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
  render();
}
function equipment(title, symbol, details) {
  const root = element('div', undefined, 'equipment');
  root.append(element('div',symbol,'symbol'),element('strong',title),element('small',details));
  return root;
}
function rowField(index, key, title, type) {
  const label=element('label',title), node=element('input');
  node.type=type; node.value=rows[index][key] ?? ''; node.dataset.index=index; node.dataset.key=key;
  if(type==='number'){node.min='1';node.step='1';}
  if(key==='poles'){node.max='3';}
  if(key==='name')label.className='wide';
  label.append(node);return label;
}
function drawRows() {
  $('circuits').replaceChildren();
  rows.forEach((row,index)=>{
    const root=element('div',undefined,'circuit-row');
    root.append(rowField(index,'name','Circuit name','text'),rowField(index,'poles','Poles (1–3)','number'),rowField(index,'minA','Reviewed min A','number'),rowField(index,'maxA','Reviewed max A','number'));
    const remove=element('button','Remove');remove.type='button';remove.dataset.remove=index;root.append(remove);
    $('circuits').append(root);
  });
  $('add').disabled=rows.length>=72;
}
function drawPanel(result, layout) {
  const d=$('panelDrawing');d.replaceChildren();
  d.append(element('div', (result.panelCandidateA===null?'No sample bus':result.panelCandidateA+' A bus candidate')+' · '+(layout.spaces===null?'Space count unselected':layout.spaces+' spaces'), 'panel-name'));
  if (!layout.spaces){d.append(element('p',layout.count?'No sample layout fits.':'Add branch circuit details to populate positions.'));return;}
  const slots=element('div',undefined,'slots');
  slots.style.gridTemplateRows='repeat('+(layout.spaces/2)+', minmax(34px, auto))';
  const taken=new Set();
  for(const p of layout.placements){
    const start=2*p.start+p.col+1;
    const cell=element('div',start+' · '+p.name+' · '+p.poles+'P · '+(p.rating===null?p.status:p.rating+' A'),'slot');
    cell.style.gridColumn=String(p.col+1);cell.style.gridRow=(p.start+1)+' / span '+p.poles;slots.append(cell);
    for(let i=0;i<p.poles;i++) taken.add(p.col+':'+(p.start+i));
  }
  for(let r=0;r<layout.spaces/2;r++)for(let c=0;c<2;c++)if(!taken.has(c+':'+r)){
    const cell=element('div',String(r*2+c+1)+' · Spare','slot empty');cell.style.gridColumn=String(c+1);cell.style.gridRow=String(r+1);slots.append(cell);
  }
  d.append(slots);
}
function render() {
  const input=Object.fromEntries(fields.map(k=>[k,$(k).value]));
  $('outputLabel').hidden=input.mode==='direct';
  $('error').hidden=true;
  try {
    const r=plan(input);
    $('demandSummary').textContent=fmt(r.demandKva)+' kVA reviewed demand → '+fmt(r.designKva)+' kVA planning target.';
    const line=$('oneLine');line.replaceChildren(equipment('Source panel','▥',fmt(r.sourceV)+' V · '+fmt(r.sourceDemandA)+' A demand'));
    line.append(element('span','→','arrow'));
    if(input.mode==='transformer'){
      line.append(equipment('Transformer','⌁',r.transformerKva===null?'No sample size matches':fmt(r.transformerKva)+' kVA candidate'),element('span','→','arrow'));
    }
    line.append(equipment('Load panel','▥',fmt(r.outputV)+' V · '+fmt(r.demandA)+' A demand'));
    const type=$('panelType').value;
    $('checks').textContent=(r.transformerKva!==null?'Rated line current: primary '+fmt(r.primaryA)+' A / secondary '+fmt(r.secondaryA)+' A. 125% reference: '+fmt(r.primary125A)+' A / '+fmt(r.secondary125A)+' A (not OCPD selections). ':'')+
      (type==='mlo'?'MLO selected: verify upstream protection, secondary conductor protection and bus rating; not automatically permitted.':'Main breaker selected: verify rating, protection coordination and equipment compatibility.');
    const layout=arrange(rows);
    $('panelSummary').textContent=fmt(r.capacityFloorA)+' A nominal planning floor · '+(r.panelCandidateA===null?'No sample panel match':r.panelCandidateA+' A sample bus candidate')+' · '+(layout.spaces===null?'Space count unselected':layout.used+' of '+layout.spaces+' conceptual spaces')+'.';
    drawPanel(r,layout);
  } catch(e) {
    for(const id of ['demandSummary','oneLine','checks','panelSummary','panelDrawing']) $(id).replaceChildren();
    $('error').textContent=e.message;$('error').hidden=false;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.view)show(b.dataset.view);
  if(b.dataset.go)show(b.dataset.go);
  if(b.id==='add'&&rows.length<72){rows.push({name:'Circuit '+(rows.length+1),poles:1,minA:'',maxA:''});drawRows();render();}
  if(b.id==='sample'){rows=[{name:'Lighting (example)',poles:1,minA:15,maxA:15},{name:'Receptacles (example)',poles:1,minA:20,maxA:20},{name:'Equipment (example)',poles:3,minA:25,maxA:30}];drawRows();render();}
  if(b.dataset.remove!==undefined){rows.splice(Number(b.dataset.remove),1);drawRows();render();}
});
document.addEventListener('input', e=>{if(e.target.dataset.index!==undefined)rows[Number(e.target.dataset.index)][e.target.dataset.key]=e.target.value;render();});
document.addEventListener('change', render);
drawRows();show(current);
