// Original fictional drawings. No real addresses, customer data or borrowed plan.
// Generates a deterministic four-page vector PDF using only ASCII PDF primitives.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const H=612, W=792;
const esc = s => s.replace(/[\\()]/g,'\\$&');
function text(x,y,s,size=10){return `BT /F1 ${size} Tf 1 0 0 1 ${x} ${H-y} Tm (${esc(s)}) Tj ET\n`;}
function line(x,y,x2,y2){return `${x} ${H-y} m ${x2} ${H-y2} l S\n`;}
function rect(x,y,w,h){return `${x} ${H-y-h} ${w} ${h} re S\n`;}
function device(x,y,label){return rect(x-14,y-11,9,9)+text(x,y,label);}
function suite(name, labels) {
  return '0.4 w 0 G\n'+text(40,35,`FICTIONAL CONDO - ${name}`,18)+text(42,53,'Illustrative annotations; not for construction.',10)+
    rect(40,75,680,450)+line(300,75,300,525)+line(300,300,720,300)+text(60,95,'BEDROOM')+text(320,95,'LIVING')+text(320,320,'HALL')+
    labels.map(([x,y,label])=>device(x,y,label)).join('')+
    rect(590,450,9,9)+ // Unlabelled geometry intentionally cannot be auto-counted.
    text(42,550,'LEGEND EXAMPLE (excluded from selection)')+device(60,570,'R-99 P1:1');
}
function schedule(){let s=text(40,35,'FICTIONAL PANEL P1 - REVIEW PRINTED VALUES',16)+rect(40,75,700,300)+line(140,75,140,375)+line(560,75,560,375);
  const rows=[['CKT','DESCRIPTION','BREAKER'],['1','Suite A receptacles','15 A'],['2','Suite A lighting','15 A'],['3','Suite B receptacles','20 A'],['4','Suite B lighting','15 A'],['5','Spare','--']];
  rows.forEach((row,i)=>{const y=96+i*35;s+=text(60,y,row[0])+text(160,y,row[1])+text(580,y,row[2])+line(40,y+9,740,y+9);});
  return s+text(42,440,'Illustrative breaker labels only. No design verification.');
}
export const fixtureLegend=Object.freeze({R:'receptacle',L:'lighting',FA:'fire-alarm'});
export const fixtureSelections=[
  {page:1,kind:'plan',region:{x:40,y:75,w:680,h:450}},
  {page:2,kind:'plan',region:{x:40,y:75,w:680,h:450}},
  {page:3,kind:'schedule',panel:'P1',region:{x:40,y:75,w:700,h:300},columns:[140,560]},
  {page:4,kind:'plan',region:{x:40,y:75,w:680,h:450}}
];
// Operator explicitly marks the first isolated shape; the three matching squares
// are fictional only. The larger rectangle/diagonal square and out-of-crop mark are decoys.
export const fixtureGraphicsSelections=fixtureSelections.map(s=>s.page===4?{...s,graphics:{category:'receptacle',template:{x:36,y:41,w:20,h:20}}}:s);
export function syntheticCondoPdf(){
  const content=[suite('SUITE A',[[80,125,'R-01 P1:1'],[80,220,'R-02 P1:1'],[360,140,'L-01 P1:2'],[360,400,'FA-01'],[370,470,'R-03']]),
    suite('SUITE B',[[80,125,'R-04 P1:3'],[360,140,'L-02 P1:4'],[360,400,'FA-02'],[370,470,'R-05 P1:9']]),schedule(),rect(40,75,680,450)+rect(80,120,12,12)+rect(200,200,12,12)+rect(500,400,12,12)+rect(400,230,24,12)+rect(320,180,12,12)+line(320,180,332,192)+rect(80,45,12,12)];
  const objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Count ${content.length} /Kids [${content.map((_,i)=>`${4+i*2} 0 R`).join(' ')}] >>`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  content.forEach((contents,i)=>{const stream=5+i*2;objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${stream} 0 R >>`,`<< /Length ${Buffer.byteLength(contents)} >>\nstream\n${contents}endstream`);});
  let pdf='%PDF-1.4\n', offsets=[0];
  objects.forEach((obj,i)=>{offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${obj}\nendobj\n`;});
  const start=Buffer.byteLength(pdf);pdf+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(x=>`${String(x).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf,'ascii'));
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){if(!process.argv[2])throw new Error('Usage: node synthetic-condo.mjs OUTPUT.pdf');writeFileSync(process.argv[2],syntheticCondoPdf());}
