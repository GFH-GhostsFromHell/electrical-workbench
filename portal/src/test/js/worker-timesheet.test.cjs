'use strict';
const a=require('../../main/resources/static/worker-timesheet.js'),assert=require('node:assert/strict');
const s={days:Array.from({length:7},(_,i)=>({date:'2026-12-0'+(i+1),workedMinutes:i<5?600:0,apprenticeMinutes:i<5?480:0})),weeklyThresholdMinutes:2640,dailyThresholdMinutes:0,rateCents:4000,multiplierHundredths:150,paidRegularMinutes:2640,paidOvertimeMinutes:0,paidBaseCents:176000,employer:'Test',project:'Site',week:'2026-12-01',reviewed:true,corrects:'',notes:'private'};
const r=a.calculate(s);assert.equal(r.worked,3000);assert.equal(r.apprentice,2400);assert.equal(r.regular,2640);assert.equal(r.overtime,360);assert.equal(r.expectedCents,212000);assert.equal(r.baseDifference,36000);assert.equal(r.overtimeDifference,360);assert.equal(a.calculate({...s,dailyThresholdMinutes:480}).overtime,600);assert.equal(a.calculate({...s,paidBaseCents:-1}).baseDifference,null);assert.throws(()=>a.calculate({...s,days:[]}));assert.throws(()=>a.calculate({...s,days:[{workedMinutes:1,apprenticeMinutes:2},...s.days.slice(1)]}));assert.deepEqual(a.suggest('2026-12-01 8.5 hrs\n2026-12-02 30 hrs\n8 hrs',['2026-12-01','2026-12-02']).map(x=>x.minutes),[510]);assert(!('rateCents' in a.publicSummary(s)));assert(!('notes' in a.publicSummary(s)));
console.log('Timesheet calculation, OCR suggestion and privacy projection checks passed');

const rec=(id,summary)=>({id,summary});const newer={...s,corrects:'old'};const l=a.ledger([rec('old',s),rec('new',newer),rec('dupe',{...s,week:'2026-12-08'}),rec('dupe2',{...s,week:'2026-12-08'})]);assert.equal(l.worked,3000);assert.equal(l.apprentice,2400);assert.equal(l.duplicateWeeks,1);assert.equal(l.superseded,1);assert.equal(l.baseDifference,36000);
assert.deepEqual(a.clockActions('OFF'),['IN']);assert.deepEqual(a.clockActions('WORK'),['UNPAID_BREAK','PAID_BREAK','OUT']);assert.deepEqual(a.clockActions('UNPAID'),['RESUME','OUT']);assert.deepEqual(a.clockActions('PAID'),['RESUME','OUT']);assert.deepEqual(a.clockActions('CLOSED'),[]);assert.equal(a.clockDuration(3661),'1:01:01');assert.equal(a.clockDuration(-1),'0:00:00');

// Weeks kept on the device: one record per employer and week, and saving again gives the same minutes.
const first=a.putWeek([],s,'','a','t1');assert.equal(first.id,'a');assert.equal(a.putWeek(first.rows,{...s,project:'Two'},'a','b','t2').rows.length,1);
const clash=(...v)=>a.weekClashes(...v).map(r=>r.id);assert.deepEqual(clash(first.rows,{...s,employer:' test '},''),['a']);assert.deepEqual(clash(first.rows,s,'a'),[]);
const moved={...s,week:'2026-12-08',days:s.days.map((d,i)=>({...d,date:'2026-12-'+String(8+i).padStart(2,'0')}))};
assert.deepEqual(a.putWeek(first.rows,moved,'a','b','t2').rows.map(r=>r.id),['a','b'],'a week that was moved is a new record');
// The same days under another first day are the same work. Shared days without hours in both are not.
const from=(day,on)=>({...s,week:'2026-12-'+String(day).padStart(2,'0'),days:Array.from({length:7},(_,i)=>({date:'2026-12-'+String(day+i).padStart(2,'0'),workedMinutes:on.includes(day+i)?480:0,apprenticeMinutes:0}))});
assert.deepEqual(clash(first.rows,from(4,[5]),''),['a']);assert.deepEqual(clash(first.rows,from(4,[6]),''),[]);assert.deepEqual(clash(first.rows,{...from(4,[5]),employer:'Other'},''),[]);
const both=a.putWeek(first.rows,from(8,[8]),'','b','t2').rows;assert.deepEqual(a.putWeek(both,from(4,[4,8]),'','c','t3').rows.map(r=>[r.id,r.summary.week]),[['a','2026-12-04']],'both weeks it covers are replaced');
assert.deepEqual(a.daysLost(s,from(4,[4])).map(d=>d.date),['2026-12-01','2026-12-02','2026-12-03']);
assert.throws(()=>a.putWeek([],{...s,days:[]},'','a','t'));assert.deepEqual(a.newestWeek([{id:'x',summary:{}},null,{id:'a',summary:s},{id:'b',summary:moved}]).map(r=>r.id),['b','a']);
for(let m=0;m<=1440;m++)assert.equal(Math.round(Number(a.hoursText(m))*60),m);
