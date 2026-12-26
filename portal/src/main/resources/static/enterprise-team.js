(function(){
  const MEMBER_TIERS=[['TIER_1','Tier 1'],['TIER_2','Tier 2'],['TIER_3','Tier 3']];
  function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
  function option(value,label,current){const o=document.createElement('option');o.value=value;o.textContent=label;o.selected=value===current;return o}
  function tierLabel(t){return t==='TIER_4'?'Business / Enterprise':(t||'TIER_1').replace('_',' ')}
  function status(el,msg,ok=true){if(!el)return;el.textContent=msg;el.className='status '+(ok?'good':'bad')}

  function addTierFourCard(profile){
    const tiers=document.getElementById('tiers');
    if(!tiers||tiers.querySelector('[data-tier="TIER_4"]'))return;
    const card=make('div','tier');card.dataset.tier='TIER_4';
    if(profile?.subscriptionTier==='TIER_4')card.classList.add('active');
    const h=make('h3','', 'Tier 4 · Business / Enterprise');
    const d=make('div','', 'Tier 3 tools plus managed Tier 1–3 team seats and business oversight.');
    const note=make('div','photo-help','Enterprise accounts are provisioned by the platform administrator.');
    card.append(h,d,note);tiers.appendChild(card);
  }

  // Reasons come back as {"message": "..."}.
  function reason(e){try{return JSON.parse(e.message).message||e.message}catch(_){return e.message}}
  const day=v=>new Date(v).toLocaleDateString(undefined,{month:'long',day:'numeric'});
  async function loadInvitations(profile){
    let rows=[];try{rows=await api('/api/enterprise/invitations')}catch(e){return}
    document.getElementById('teamInvitations')?.remove();
    const view=document.getElementById('view-dashboard');if(!view||!Array.isArray(rows)||!rows.length)return;
    const box=make('section','card');box.id='teamInvitations';box.style.marginBottom='18px';box.setAttribute('aria-labelledby','teamInvitationsTitle');
    const h=make('h2','','Team invitation'+(rows.length>1?'s':''));h.id='teamInvitationsTitle';box.append(h);
    for(const r of rows){
      const item=make('div','admin-user');item.dataset.invitation=r.id;
      item.append(make('b','',r.businessName),make('div','muted','From the account '+r.ownerUsername+(r.roleLabel?' · Role: '+r.roleLabel:'')+' · Expires '+day(r.expiresAt)),
        make('p','','If you accept, this business sets your plan. You would have '+tierLabel(r.assignedTier)+(profile?.subscriptionTier&&profile.subscriptionTier!==r.assignedTier?' instead of '+tierLabel(profile.subscriptionTier):'')+', and the owner would see your name and email. Only accept if you know them.'));
      const bar=make('div');bar.style.cssText='display:flex;flex-wrap:wrap;gap:8px';const yes=make('button','btn','Accept'),no=make('button','btn ghost','Decline'),note=make('div','status');note.setAttribute('role','status');note.style.minHeight='0';yes.style.minHeight=no.style.minHeight='44px';
      yes.setAttribute('aria-label','Accept invitation from '+r.businessName);no.setAttribute('aria-label','Decline invitation from '+r.businessName);
      const answer=async what=>{yes.disabled=no.disabled=true;try{await api('/api/enterprise/invitations/'+encodeURIComponent(r.id)+'/'+what,{method:'POST',headers:{'X-EWB-Invitation-Action':'1'}});if(what==='accept'){location.reload();return}await loadInvitations(profile)}catch(e){status(note,reason(e),false);yes.disabled=no.disabled=false}};
      yes.addEventListener('click',()=>{if(confirm('Join '+r.businessName+'? They will manage your plan.'))answer('accept')});no.addEventListener('click',()=>answer('decline'));
      bar.append(yes,no);item.append(bar,note);box.append(item);
    }
    view.prepend(box);
  }

  function applyManagedNotice(membership){
    if(!membership?.managed)return;
    const tiers=document.getElementById('tiers');
    const card=tiers?.closest('.card');
    if(card&&!document.getElementById('enterpriseManagedNotice')){
      const n=make('div','placeholder');n.id='enterpriseManagedNotice';n.style.marginTop='14px';
      const b=make('b','', 'Business-managed account');
      const detail=make('div','muted',`${membership.businessName||membership.ownerUsername} manages this seat as ${tierLabel(membership.assignedTier)}${membership.roleLabel?' · '+membership.roleLabel:''}.`);
      const leave=make('button','btn ghost','Leave team'),note=make('div','status');leave.id='leaveTeam';leave.style.cssText='margin-top:10px;min-height:44px';note.setAttribute('role','status');note.style.minHeight='0';
      const after=membership.planAfterLeaving||'TIER_1',name=membership.businessName||membership.ownerUsername;
      const effect=make('div','muted','If you leave, your plan '+(after===membership.assignedTier?'stays at ':'goes back to ')+tierLabel(after)+' and you lose access to this team\'s jobs. Work you handed in stays with the team.');
      leave.addEventListener('click',async()=>{if(!confirm('Leave '+name+'? Only the owner can invite you back.'))return;leave.disabled=true;try{await api('/api/enterprise/membership/leave',{method:'POST',headers:{'Content-Type':'application/json','X-EWB-Invitation-Action':'1'},body:JSON.stringify({ownerUsername:membership.ownerUsername})});location.replace('/portal.html')}catch(e){status(note,reason(e),false);leave.disabled=false}});
      n.append(b,detail,effect,leave,note);card.appendChild(n);
      // The phone apps link here with #team.
      if(location.hash==='#team'){const nav=document.querySelector('.nav [data-view="profile"]');if(nav&&!n.offsetParent)nav.click();n.scrollIntoView({block:'center'})}
    }
    ['buyTier2','buyTier3'].forEach(id=>{const b=document.getElementById(id);if(b){b.disabled=true;b.textContent='Managed by business account'}});
  }

  function applyTierFourOwnerBillingState(profile){
    if(profile?.subscriptionTier!=='TIER_4')return;
    ['buyTier2','buyTier3'].forEach(id=>{const b=document.getElementById(id);if(b){b.disabled=true;b.textContent='Enterprise account'}});
  }

  function installEnterpriseView(){
    if(document.getElementById('view-enterprise'))return;
    const nav=document.querySelector('.nav');
    const adminNav=document.getElementById('adminNav');
    const button=make('button');button.id='enterpriseNav';button.dataset.view='enterprise';
    button.innerHTML='<span class="icon">♟</span><span class="label">Business Team</span>';
    button.addEventListener('click',()=>{showView('enterprise',button);const t=document.getElementById('pageTitle');if(t)t.textContent='Business Team';loadEnterprise();});
    if(adminNav)nav.insertBefore(button,adminNav);else nav.appendChild(button);

    const wrap=document.querySelector('main.wrap');
    const section=make('section','view');section.id='view-enterprise';
    section.innerHTML=`
      <div class="section-title" style="margin-top:0"><div><h2>Business / Enterprise</h2><div class="muted">Manage the electricians, apprentices and other users assigned to this business account.</div></div><span class="pill">Tier 4</span></div>
      <div class="stats">
        <div class="stat"><div class="label">Managed seats</div><div id="entSeatCount" class="value">—</div><div class="sub">Users attached to this business</div></div>
        <div class="stat"><div class="label">Tier 1 seats</div><div id="entTier1" class="value">—</div><div class="sub">Core field tools</div></div>
        <div class="stat"><div class="label">Tier 2 seats</div><div id="entTier2" class="value">—</div><div class="sub">Expanded tools</div></div>
        <div class="stat"><div class="label">Tier 3 seats</div><div id="entTier3" class="value">—</div><div class="sub">Advanced / engineering tools</div></div>
      </div>
      <div class="grid">
        <section class="card"><h2>Business profile</h2><p class="muted">This name appears to users managed by the enterprise account.</p><div class="field"><label for="entBusinessName">Business / organization name</label><input id="entBusinessName" maxlength="255"></div><button class="btn" id="entSaveBusiness">Save business name</button><div id="entBusinessStatus" class="status" role="status"></div></section>
        <section class="card"><h2>Invite someone</h2><p class="muted">They need an Electrical Workbench account. They join after they accept the invitation on their own Home page. We do not email them, so let them know.</p><div class="field"><label for="entAddUsername">Username</label><input id="entAddUsername" placeholder="employee username"></div><div class="field"><label for="entAddRole">Role / trade label</label><input id="entAddRole" maxlength="120" placeholder="Apprentice, Journeyperson, Foreperson..."></div><div class="field"><label for="entAddTier">Assigned subscription tier</label><select id="entAddTier"><option value="TIER_1">Tier 1</option><option value="TIER_2">Tier 2</option><option value="TIER_3">Tier 3</option></select></div><button class="btn" id="entAddButton">Send invitation</button><div id="entAddStatus" class="status" role="status"></div></section>
      </div>
      <section class="card" style="margin-top:18px"><div class="section-title" style="margin-top:0"><div><h2>Team roster</h2><div class="muted">Assign each managed user Tier 1, 2 or 3 and optionally label their field role.</div></div></div><div id="entTeamList"></div></section>
      <section class="card" id="entInvitedCard" style="margin-top:18px" hidden><h2>Invitations and departures</h2><div id="entInvited"></div></section>`;
    wrap.appendChild(section);
    document.getElementById('entSaveBusiness').addEventListener('click',saveBusinessName);
    document.getElementById('entAddButton').addEventListener('click',addEnterpriseMember);
  }

  async function loadEnterprise(){
    const list=document.getElementById('entTeamList');
    if(!list)return;
    try{
      const data=await api('/api/enterprise');
      document.getElementById('entBusinessName').value=data.businessName||'';
      document.getElementById('entSeatCount').textContent=String(data.seatCount??0);
      document.getElementById('entTier1').textContent=String(data.tier1Count??0);
      document.getElementById('entTier2').textContent=String(data.tier2Count??0);
      document.getElementById('entTier3').textContent=String(data.tier3Count??0);
      renderMembers(data.members||[]);renderInvited(data.invitations||[]);
    }catch(e){list.textContent=reason(e)||'Enterprise team could not be loaded.'}
  }

  function renderInvited(rows){
    const card=document.getElementById('entInvitedCard'),list=document.getElementById('entInvited');list.replaceChildren();card.hidden=!rows.length;
    for(const r of rows){
      const item=make('div','admin-user'),waiting=r.state==='PENDING';item.append(make('b','',r.username),make('div','muted',(r.state==='LEFT'?'':tierLabel(r.subscriptionTier)+(r.roleLabel?' · '+r.roleLabel:'')+' · ')+(waiting?'Waiting for an answer until '+day(r.expiresAt):r.state==='LEFT'?'Left your team on '+day(r.changedAt):'Declined. You can invite them again after '+day(r.expiresAt))));
      if(waiting){const b=make('button','btn ghost','Cancel invitation'),note=make('div','status');b.setAttribute('aria-label','Cancel invitation to '+r.username);note.setAttribute('role','status');b.addEventListener('click',async()=>{b.disabled=true;try{await api('/api/enterprise/invitations/'+encodeURIComponent(r.id),{method:'DELETE'});await loadEnterprise()}catch(e){status(note,reason(e),false);b.disabled=false}});item.append(b,note)}
      list.append(item);
    }
  }

  function renderMembers(members){
    const list=document.getElementById('entTeamList');list.innerHTML='';
    if(!members.length){const p=make('div','placeholder');p.append(make('b','', 'No managed users yet'),make('div','muted','Invite someone above. They appear here once they accept.'));list.appendChild(p);return}
    members.forEach(u=>{
      const card=make('div','admin-user');
      const title=make('b','',u.displayName||u.username);card.append(title,document.createTextNode(' · '+u.username),document.createElement('br'));
      const meta=make('span','muted',(u.email||'No email')+' · '+(u.enabled?'Enabled':'Disabled')+(u.authProvider?' · '+u.authProvider:''));card.appendChild(meta);
      const controls=make('div');controls.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px;align-items:end;margin-top:12px';
      const tierId='entSeatTier-'+u.username,roleId='entSeatRole-'+u.username;const tierWrap=make('div','field');tierWrap.style.margin='0';const tierLabelText=make('label','', 'Seat tier');tierLabelText.htmlFor=tierId;tierWrap.appendChild(tierLabelText);const tier=make('select');tier.id=tierId;MEMBER_TIERS.forEach(([v,l])=>tier.appendChild(option(v,l,u.subscriptionTier)));tierWrap.appendChild(tier);
      const roleWrap=make('div','field');roleWrap.style.margin='0';const roleLabelText=make('label','', 'Role / trade');roleLabelText.htmlFor=roleId;roleWrap.appendChild(roleLabelText);const role=make('input');role.id=roleId;role.maxLength=120;role.value=u.roleLabel||'';role.placeholder='Apprentice / Journeyperson';roleWrap.appendChild(role);
      const saveTier=make('button','btn ghost','Save tier');const saveRole=make('button','btn ghost','Save role');const remove=make('button','btn secondary','Remove');
      const rowStatus=make('div','status');rowStatus.setAttribute('role','status');rowStatus.style.gridColumn='1 / -1';
      saveTier.addEventListener('click',async()=>{try{await api('/api/enterprise/members/'+encodeURIComponent(u.username)+'/tier',jsonOpt('PUT',{subscriptionTier:tier.value}));status(rowStatus,'Tier updated.');await loadEnterprise()}catch(e){status(rowStatus,reason(e),false)}});
      saveRole.addEventListener('click',async()=>{try{await api('/api/enterprise/members/'+encodeURIComponent(u.username)+'/role',jsonOpt('PUT',{roleLabel:role.value}));status(rowStatus,'Role updated.');await loadEnterprise()}catch(e){status(rowStatus,reason(e),false)}});
      remove.addEventListener('click',async()=>{if(!confirm('Remove '+u.username+' from this business account? Their prior personal tier will be restored.'))return;try{await api('/api/enterprise/members/'+encodeURIComponent(u.username),{method:'DELETE'});await loadEnterprise()}catch(e){status(rowStatus,reason(e),false)}});
      controls.append(tierWrap,roleWrap,saveTier,saveRole,remove,rowStatus);card.appendChild(controls);const credentials=make('a','btn ghost','View shared credentials');credentials.href='/trade-credentials.html?member='+encodeURIComponent(u.username);credentials.style.marginTop='10px';card.appendChild(credentials);list.appendChild(card);
    });
  }

  async function saveBusinessName(){const s=document.getElementById('entBusinessStatus');try{await api('/api/enterprise',jsonOpt('PUT',{businessName:document.getElementById('entBusinessName').value}));status(s,'Business name saved.');await loadEnterprise()}catch(e){status(s,reason(e),false)}}
  async function addEnterpriseMember(){const s=document.getElementById('entAddStatus');try{await api('/api/enterprise/members',jsonOpt('POST',{username:document.getElementById('entAddUsername').value,subscriptionTier:document.getElementById('entAddTier').value,roleLabel:document.getElementById('entAddRole').value}));document.getElementById('entAddUsername').value='';document.getElementById('entAddRole').value='';status(s,'Invitation saved. Ask them to open their Home page and accept it.');await loadEnterprise()}catch(e){status(s,reason(e),false)}}

  async function init(){
    try{
      const p=await api('/api/profile');
      addTierFourCard(p);
      applyTierFourOwnerBillingState(p);
      await loadInvitations(p);
      let membership={managed:false};
      try{membership=await api('/api/enterprise/membership')}catch(e){}
      applyManagedNotice(membership);
      if(p.subscriptionTier==='TIER_4'){
        installEnterpriseView();
        const badge=document.getElementById('tierBadge');if(badge)badge.textContent='Business / Enterprise';
        const dash=document.getElementById('dashTier');if(dash)dash.textContent='Business / Enterprise';
      }
    }catch(e){}
  }
  if(document.readyState==='complete')init();else window.addEventListener('load',init);
})();
