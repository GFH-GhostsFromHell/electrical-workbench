'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.resolve(__dirname,'../../main/resources/static',p),'utf8');
function extract(p,begin,end,name){const s=read(p),i=s.indexOf(begin),j=s.indexOf(end,i);assert.ok(i>=0&&j>i);return vm.runInNewContext(s.slice(i,j)+'\n'+name);}
const meter=extract('existing-service-capacity.html','function meterDemand','const g=id','meterDemand'),panel=extract('panel-load-balancing.html','function assessPanel','(function(){','assessPanel');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
test('meter cycle and pulse, single and balanced three phase',()=>{near(meter('cycle',7.2,1,8.4,1,'split',240,1).amps,12.857142857142858);near(meter('pulse',1000,10,36,1,'power',0,0).kw,1);near(meter('cycle',1,10,36,1,'three',600,1).amps,1000/(600*Math.sqrt(3)));assert.throws(()=>meter('cycle',7.2,1,0,1,'split',240,1));});
test('panel leg mapping, two pole, overlap and unknown loads',()=>{const a={rating:20,pf:1,continuous:'no',device:80,unit:'VA',value:1200};const rows=[{slot:1,type:'single',a},{slot:3,type:'double',a}];const q=panel(rows,20,1,100,[]);near(q.l1,15);near(q.l2,5);near(q.neutral,10);assert.throws(()=>panel([...rows,{slot:5,type:'single',a}],20,1,100,[]));assert.throws(()=>panel([{slot:1,type:'tandem',a,b:a}],20,1,100,[]));});
