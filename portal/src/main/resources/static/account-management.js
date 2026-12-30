'use strict';
const AccountDashboard = (() => {
  const TIERS=['TIER_1','TIER_2','TIER_3','TIER_4'];
  function summarize(rows) {
    const counts={total:rows.length,enabled:0,disabled:0,TIER_1:0,TIER_2:0,TIER_3:0,TIER_4:0};
    for(const r of rows){counts[r.enabled===true?'enabled':'disabled']++;if(TIERS.includes(r.subscriptionTier))counts[r.subscriptionTier]++;}
    return counts;
  }
  function filter(rows,query,tier,state) {
    const q=String(query||'').trim().toLowerCase();
    return rows.filter(r=>(!tier||r.subscriptionTier===tier)&&(!state||(state==='enabled'?r.enabled===true:r.enabled!==true))&&
      (!q||[r.username,r.displayName,r.email,r.roleLabel].some(v=>String(v||'').toLowerCase().includes(q))));
  }
  function mode(search) {return new URLSearchParams(search).get('scope')==='admin'?'admin':'enterprise';}
  const TICKET_STATUS={NEW:'New',REVIEWING:'Reviewing',CONFIRMED:'Confirmed defect',FIXED:'Fixed',NOT_A_DEFECT:'Not a defect'},TICKET_SOURCE={USER:'a person',AI_ASSIST:'AI Assist',AI_MODEL:'an AI model'};
  const closed=t=>t.status==='FIXED'||t.status==='NOT_A_DEFECT';
  function tickets(rows,show){return rows.filter(t=>!show||(show==='closed')===closed(t));}
  return {summarize,filter,mode,tickets,TICKET_STATUS,TICKET_SOURCE};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AccountDashboard;
if(typeof document!=='undefined')(() => {
  const $=id=>document.getElementById(id);
  const admin=AccountDashboard.mode(location.search)==='admin';
  let rows=[],editing=null,busy=false,ready=false;
  const TIERS_FOR_EDIT=isAdmin=>isAdmin?['TIER_1','TIER_2','TIER_3','TIER_4']:['TIER_1','TIER_2','TIER_3'];
  const tierName=t=>String(t||'Unknown').replace('_',' ');
  function text(id,value){$(id).textContent=value;}
  function status(msg,error=false){text('status',msg);$('status').classList.toggle('error',error);}
  function element(tag,value){const el=document.createElement(tag);if(value!==undefined)el.textContent=String(value??'');return el;}
  async function api(path,method='GET',body) {
    const options={method,credentials:'same-origin',cache:'no-store',redirect:'manual',headers:{Accept:'application/json'}};
    if(body!==undefined){options.headers['Content-Type']='application/json';options.body=JSON.stringify(body);}
    const r=await fetch(path,options);
    if(r.status===400){let why='';try{why=(await r.json()).message}catch(e){/* No reason given. */}if(why)throw Error(why);}
    if(r.status===401||r.status===403||r.type==='opaqueredirect')throw Error('Access denied. Sign in with the appropriate account.');
    if(!r.ok)throw Error('Request failed (HTTP '+r.status+'). No success has been confirmed.');
    return r.json();
  }
  function metric(label,value){const box=element('div');box.className='card';const number=element('div',value);number.className='metric';const caption=element('div',label);caption.className='muted';box.append(number,caption);$('metrics').append(box);}
  function render(){
    $('metrics').replaceChildren();const c=AccountDashboard.summarize(rows);
    metric(admin?'Customer accounts':'Managed workers',c.total);metric('Enabled',c.enabled);metric('Disabled',c.disabled);
    metric('Tier 1',c.TIER_1);metric('Tier 2',c.TIER_2);metric('Tier 3',c.TIER_3);if(admin)metric('Enterprise owners',c.TIER_4);
    renderRows();
  }
  function renderRows(){
    const found=AccountDashboard.filter(rows,$('search').value,$('tierFilter').value,$('stateFilter').value);
    text('resultCount',found.length+' of '+rows.length+' accounts');$('roster').replaceChildren();
    for(const r of found){
      const tr=element('tr'),account=element('td'),name=element('strong',r.displayName||r.username),user=element('div',r.username);user.className='muted';account.append(name,user);
      const control=element('td'),edit=element('button','Manage');edit.type='button';edit.addEventListener('click',()=>open(r));control.append(edit);
      tr.append(account,element('td',r.email||'—'),element('td',tierName(r.subscriptionTier)),element('td',admin?r.authProvider||'—':r.roleLabel||'—'),element('td',r.enabled===true?'Enabled':'Disabled'),control);$('roster').append(tr);
    }
    if(!found.length){const tr=element('tr'),td=element('td','No matching accounts.');td.colSpan=6;tr.append(td);$('roster').append(tr);}
  }
  function renderInvitations(list){
    $('invited').hidden=!list.length;$('invitations').replaceChildren();
    for(const r of list){const day=new Date(r.expiresAt).toLocaleDateString(undefined,{month:'long',day:'numeric'}),waiting=r.state==='PENDING',li=element('li',r.state==='LEFT'?r.username+' · left your team on '+new Date(r.changedAt).toLocaleDateString(undefined,{month:'long',day:'numeric'}):r.username+' · '+tierName(r.subscriptionTier)+(r.roleLabel?' · '+r.roleLabel:'')+' · '+(waiting?'waiting for an answer until '+day:'declined; you can invite them again after '+day)+' ');
      if(waiting){const b=element('button','Cancel invitation');b.type='button';b.setAttribute('aria-label','Cancel invitation to '+r.username);b.addEventListener('click',()=>{if(confirm('Cancel the invitation to '+r.username+'?'))mutate(()=>api('/api/enterprise/invitations/'+encodeURIComponent(r.id),'DELETE'));});li.append(b);}
      $('invitations').append(li);}
  }
  let ticketRows=[];
  function renderTickets(){
    const D=AccountDashboard,found=D.tickets(ticketRows,$('ticketFilter').value);text('ticketCount',found.length+' of '+ticketRows.length+' tickets'+(ticketRows.length===500?' (newest 500)':''));$('tickets').replaceChildren();
    for(const t of found){
      const box=element('details'),x=t.detail||{},part=(name,value)=>{if(value&&value.length){box.append(element('h3',name));if(Array.isArray(value)){const ul=element('ul');for(const v of value)ul.append(element('li',v));box.append(ul);}else box.append(element('p',value));}};
      box.append(element('summary',t.reference+' · '+t.toolName+' · '+(D.TICKET_STATUS[t.status]||t.status)+(t.sameCount>1?' · '+t.sameCount+' with the same inputs and result':'')));
      box.append(element('p',new Date(t.createdAt).toLocaleString()+' · '+t.username+' · found by '+(D.TICKET_SOURCE[t.source]||t.source)+' · '+t.platform+(t.appVersion?' '+t.appVersion:'')+' · '+t.route));
      part('Why it looks wrong',x.reason);part('AI reasoning, unverified',x.findings);part('Expected',x.expected);part('Based on',x.reference);part('Inputs',(x.inputs||[]).map(i=>i.label+': '+i.value));part('Result shown',x.results);
      const state=element('select'),stateLabel=element('label','Status'),note=element('textarea'),noteLabel=element('label','Developer note'),save=element('button','Save ticket'),told=element('p');save.type='button';told.setAttribute('role','status');const goes=element('p');const showGoes=()=>{goes.hidden=!t.deletedOn;goes.textContent=t.deletedOn?'Deleted on '+t.deletedOn+', six months after it was closed. Reopen it to keep it.':'';};showGoes();note.maxLength=2000;note.value=t.note||'';
      for(const [k,v] of Object.entries(D.TICKET_STATUS)){const o=element('option',v);o.value=k;state.append(o);}state.value=t.status;stateLabel.append(state);noteLabel.append(note);
      save.addEventListener('click',async()=>{save.disabled=true;try{const saved=await api('/api/admin/calculation-tickets/'+encodeURIComponent(t.id),'POST',{status:state.value,note:note.value});t.status=state.value;t.note=note.value.trim();t.deletedOn=saved.deletedOn;showGoes();box.querySelector('summary').textContent=t.reference+' · '+t.toolName+' · '+D.TICKET_STATUS[t.status];told.textContent='Saved.';}catch(e){told.textContent=e.message;}finally{save.disabled=false;}});
      box.append(stateLabel,noteLabel,save,told,goes);$('tickets').append(box);
    }
    if(!found.length)$('tickets').append(element('p','No tickets here.'));
  }
  async function loadTickets(){
    $('ticketSection').hidden=false;
    try{const got=await api('/api/admin/calculation-tickets');if(!Array.isArray(got))throw Error();ticketRows=got;renderTickets();}
    catch(e){ticketRows=[];text('ticketCount','');$('tickets').replaceChildren(element('p','Calculation tickets are unavailable. Refresh to try again.'));}
  }
  $('ticketFilter').addEventListener('change',renderTickets);
  async function refresh(){
    ready=false;$('dashboard').hidden=true;status('Loading account data…');
    try{
      if(admin){
        const data=await api('/api/admin/users');if(!Array.isArray(data))throw Error('Unexpected account response.');rows=data;
        $('deletionSection').hidden=false;$('deletions').replaceChildren(element('li','Loading requests…'));
      }else{
        const data=await api('/api/enterprise');if(!Array.isArray(data.members))throw Error('Unexpected enterprise response.');rows=data.members;renderInvitations(Array.isArray(data.invitations)?data.invitations:[]);
        $('businessName').value=data.businessName||'';text('subtitle','Business owner · '+(data.ownerUsername||''));$('business').hidden=false;
        $('fieldLink').hidden=true;
        try{const context=await api('/api/enterprise/field/context');if(context.manager===true)$('fieldLink').hidden=false;}catch(e){/* Field module is optional. */}
      }
      render();ready=true;$('dashboard').hidden=false;status('Account data loaded.');
      if(admin)loadTickets();
      if(admin){try{const pending=await api('/api/admin/account-deletion-requests');if(!Array.isArray(pending))throw Error();$('deletions').replaceChildren();for(const item of pending)$('deletions').append(element('li',String(item.username||'Unknown account')+' · '+String(item.requested_at||item.REQUESTED_AT||'Date not supplied')));if(!pending.length)$('deletions').append(element('li','No pending requests.'));}catch(e){$('deletions').replaceChildren(element('li','Deletion request list unavailable. Check existing admin intake.'));}}
    }catch(e){rows=[];status(e.message,true);}
  }
  function open(r){
    if(!ready||busy)return;editing=r;const existing=Boolean(r);
    $('editForm').reset();$('username').readOnly=existing;$('username').value=r?.username||'';$('username').maxLength=existing?255:40;
    $('displayName').value=r?.displayName||'';$('email').value=r?.email||'';$('tier').value=r?.subscriptionTier||'TIER_1';$('roleLabel').value=r?.roleLabel||'';$('enabled').value=String(r?.enabled!==false);
    $('password').required=admin&&!existing;$('remove').hidden=admin||!existing;
    text('editorTitle',existing?'Manage '+r.username:admin?'Create customer account':'Invite a worker');
    text('editNote',admin?'Account changes affect sign-in and entitlements, not provider subscription charges. Verify billing before changing paid tiers or resetting a password.':existing?'Changing a seat tier changes the worker’s managed entitlement. Removing membership returns the account to its prior tier; it does not delete the worker’s personal account.':'Use the exact username of an existing account. The worker joins after accepting the invitation on their own Home page. We do not email them, so let them know.');
    text('save',!admin&&!existing?'Send invitation':'Save changes');$('editor').hidden=false;$('editor').scrollIntoView({block:'start'});$('username').focus();
  }
  async function mutate(action){
    if(!ready||busy)return;busy=true;$('save').disabled=true;$('remove').disabled=true;$('refresh').disabled=true;$('newAccount').disabled=true;
    try{await action();$('editor').hidden=true;editing=null;await refresh();if(ready)status('Change saved.');}
    catch(e){status(e.message+' Refresh to check whether a partial change occurred.',true);}
    finally{busy=false;$('save').disabled=false;$('remove').disabled=false;$('refresh').disabled=false;$('newAccount').disabled=false;$('password').value='';}
  }
  $('editForm').addEventListener('submit',e=>{
    e.preventDefault();if(!ready||busy)return;
    const username=$('username').value.trim(),tier=$('tier').value,roleLabel=$('roleLabel').value.trim();
    if(!editing&&!/^[A-Za-z0-9._-]{3,40}$/.test(username)){status('Use a username with 3–40 letters, numbers, periods, underscores or hyphens.',true);return;}
    if(!TIERS_FOR_EDIT(admin).includes(tier)){status('Choose an allowed account tier.',true);return;}
    if(!confirm(!admin&&!editing?'Invite '+username+' to your business?':'Save these account changes for '+username+'?'))return;
    const original=editing;
    mutate(async()=>{
      if(admin)await api('/api/admin/users/'+encodeURIComponent(username),'PUT',{displayName:$('displayName').value.trim(),email:$('email').value.trim(),password:$('password').value,enabled:$('enabled').value==='true',subscriptionTier:tier});
      else if(!original)await api('/api/enterprise/members','POST',{username,subscriptionTier:tier,roleLabel});
      else{
        const base='/api/enterprise/members/'+encodeURIComponent(original.username);
        if(tier!==original.subscriptionTier)await api(base+'/tier','PUT',{subscriptionTier:tier});
        if(roleLabel!==(original.roleLabel||''))await api(base+'/role','PUT',{roleLabel});
      }
    });
  });
  $('remove').addEventListener('click',()=>{if(admin||!editing||!ready||busy)return;const username=editing.username;if(confirm('Remove '+username+' from this business? Their personal account will not be deleted.'))mutate(()=>api('/api/enterprise/members/'+encodeURIComponent(username),'DELETE'));});
  $('businessForm').addEventListener('submit',e=>{e.preventDefault();if(!admin&&ready&&!busy)mutate(()=>api('/api/enterprise','PUT',{businessName:$('businessName').value.trim()}));});
  $('cancel').addEventListener('click',()=>{if(!busy){$('editor').hidden=true;$('password').value='';editing=null;}});
  $('newAccount').addEventListener('click',()=>open(null));$('refresh').addEventListener('click',()=>{if(!busy){$('editor').hidden=true;refresh();}});
  ['search','tierFilter','stateFilter'].forEach(id=>$(id).addEventListener('input',()=>{if(ready)renderRows();}));
  text('title',admin?'Platform administration':'Enterprise workforce');
  text('subtitle',admin?'Restricted to authorized Electrical Workbench platform administrators.':'Restricted to verified Tier 4 business owners.');
  text('rosterTitle',admin?'Customer account directory':'Worker directory');text('newAccount',admin?'Create account':'Invite worker');text('roleHeading',admin?'Sign-in provider':'Job title');
  text('operationsText',admin?'Calculation tickets are listed above. Other support requests arrive in the support mailbox; ratings, refund requests and issue metrics are not yet stored in this dashboard.':'Manage company seats and worker roles. Project access and assignments use the separate field operations module when available.');
  for(const id of ['nameField','emailField','enabledField','passwordField','tier4Filter','tier4Edit'])$(id).hidden=!admin;$('tier4Edit').disabled=!admin;$('tier4Filter').disabled=!admin;$('roleField').hidden=admin;
  refresh();
})();
