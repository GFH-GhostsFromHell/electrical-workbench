(function(root,factory){const a=factory();if(typeof module==="object"&&module.exports)module.exports=a;else root.EWBTimesheet=a;})(globalThis,function(){"use strict";
function validInt(n,min,max){return Number.isInteger(n)&&n>=min&&n<=max}
function calculate(s){if(!s||!Array.isArray(s.days)||s.days.length!==7||!validInt(s.weeklyThresholdMinutes,0,10080)||!validInt(s.dailyThresholdMinutes,0,1440)||!validInt(s.rateCents,0,100000)||!validInt(s.multiplierHundredths,100,500)||!validInt(s.paidRegularMinutes,-1,10080)||!validInt(s.paidOvertimeMinutes,-1,10080)||!validInt(s.paidBaseCents,-1,100000000)||s.days.some(d=>!validInt(d.workedMinutes,0,1440)||!validInt(d.apprenticeMinutes,0,d.workedMinutes)))throw Error("Check hours, rate and thresholds");
 const worked=s.days.reduce((a,d)=>a+d.workedMinutes,0),apprentice=s.days.reduce((a,d)=>a+d.apprenticeMinutes,0);
 const weekly=Math.max(0,worked-s.weeklyThresholdMinutes),daily=s.dailyThresholdMinutes===0?0:s.days.reduce((a,d)=>a+Math.max(0,d.workedMinutes-s.dailyThresholdMinutes),0);
 const overtime=Math.max(weekly,daily),regular=worked-overtime;
 const expectedCents=Math.round((regular*s.rateCents*100+overtime*s.rateCents*s.multiplierHundredths)/6000);
 return {worked,apprentice,regular,overtime,expectedCents,regularDifference:s.paidRegularMinutes<0?null:regular-s.paidRegularMinutes,overtimeDifference:s.paidOvertimeMinutes<0?null:overtime-s.paidOvertimeMinutes,baseDifference:s.paidBaseCents<0?null:expectedCents-s.paidBaseCents};
}
function suggest(text,dates){const results=[];for(const line of String(text).split(/\r?\n/)){const d=line.match(/\b(\d{4}-\d{2}-\d{2})\b/),h=line.match(/\b(\d{1,2}(?:\.\d{1,2})?)\s*(?:hours?|hrs?|h)\b/i);if(d&&h&&dates.includes(d[1])&&Number(h[1])<=24)results.push({date:d[1],minutes:Math.round(Number(h[1])*60),line});}return results;}
function publicSummary(s){return {employer:s.employer,project:s.project,week:s.week,days:s.days.map(d=>({date:d.date,workedMinutes:d.workedMinutes,apprenticeMinutes:d.apprenticeMinutes})),reviewed:s.reviewed,corrects:s.corrects};}
function ledger(records){
 const ids=new Set(records.map(r=>r.id)),superseded=new Set(records.map(r=>r.summary.corrects).filter(id=>ids.has(id)));
 const active=records.filter(r=>!superseded.has(r.id)),groups=new Map();
 for(const r of active){const s=r.summary,key=s.employer.trim().toLowerCase()+"|"+s.week;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 const duplicates=[...groups.values()].filter(g=>g.length>1),unique=[...groups.values()].filter(g=>g.length===1).flat();
 let worked=0,apprentice=0,baseDifference=0,compared=0;
 for(const r of unique){const a=calculate(r.summary);worked+=a.worked;apprentice+=a.apprentice;if(a.baseDifference!==null){baseDifference+=a.baseDifference;compared++;}}
 return {worked,apprentice,baseDifference,compared,uniqueWeeks:unique.length,duplicateWeeks:duplicates.length,superseded:superseded.size};
}
function clockActions(state){return ({OFF:["IN"],WORK:["UNPAID_BREAK","PAID_BREAK","OUT"],UNPAID:["RESUME","OUT"],PAID:["RESUME","OUT"]})[state]||[];}
function clockDuration(seconds){const n=Math.max(0,Math.floor(Number(seconds)||0));return Math.floor(n/3600)+":"+String(Math.floor(n/60)%60).padStart(2,"0")+":"+String(n%60).padStart(2,"0");}
// Weeks kept on this device. One employer and week is one record, the same rule ledger() uses.
// A week with another first day that has hours on the same day is the same work again, and would be counted twice.
const weekEmployer=s=>s.employer.trim().toLowerCase(),workedDays=s=>s.days.filter(d=>d.workedMinutes||d.apprenticeMinutes);
/** The saved weeks that these hours would replace, other than the one that is open. */
function weekClashes(rows,summary,openId){
 const dates=new Set(workedDays(summary).map(d=>d.date));
 return rows.filter(r=>r.id!==openId&&readable(r)&&weekEmployer(r.summary)===weekEmployer(summary)&&(r.summary.week===summary.week||workedDays(r.summary).some(d=>dates.has(d.date))));
}
/** Days with hours in a saved week that are outside the week replacing it. */
function daysLost(saved,summary){const dates=new Set(summary.days.map(d=>d.date));return workedDays(saved).filter(d=>!dates.has(d.date));}
/** Saves the open week, or a new one when the work week was changed after opening. */
function putWeek(rows,summary,openId,id,at){
 calculate(summary);const open=rows.find(r=>r.id===openId&&readable(r)&&r.summary.week===summary.week),clashes=weekClashes(rows,summary,open&&open.id),keep=(open||clashes[0]||{id}).id;
 return {id:keep,rows:rows.filter(r=>r!==open&&!clashes.includes(r)).concat({id:keep,summary,savedAt:at})};
}
function readable(r){try{if(typeof r.id!=="string"||typeof r.summary.employer!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(r.summary.week))return false;calculate(r.summary);return true}catch(e){return false}}
const newestWeek=rows=>rows.filter(readable).sort((a,b)=>b.summary.week.localeCompare(a.summary.week)||String(b.savedAt).localeCompare(String(a.savedAt)));
/** Hours as typed, for a box that takes steps of 0.01 h. It rounds back to the same minute. */
const hoursText=m=>String(Math.round(m/60*100)/100);
/** Hours only: no pay, no notes. A leading = + - or @ would run as a formula in a spreadsheet. */
function hoursCsv(summaries){
 const quote=v=>'"'+String(v).replace(/^\s*[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"';
 return [["Employer","Project","Date","Worked hours","Self-reported apprenticeship hours"]].concat(...summaries.map(s=>s.days.map(d=>[s.employer,s.project,d.date,(d.workedMinutes/60).toFixed(2),(d.apprenticeMinutes/60).toFixed(2)]))).map(r=>r.map(quote).join(",")).join("\r\n");
}
return {calculate,suggest,publicSummary,ledger,clockActions,clockDuration,weekClashes,daysLost,putWeek,readable,newestWeek,hoursText,hoursCsv};
});