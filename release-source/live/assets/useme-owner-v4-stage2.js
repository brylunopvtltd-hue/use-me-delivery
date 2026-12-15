(function v4App(){
'use strict';
const ID=id=>document.getElementById(id);
const db=()=>typeof usemeDb!=='undefined'?usemeDb:null;
const p={loaded:false,active:'accounts',accounts:[],total:0,offset:0,limit:20,filter:'all',search:'',version:0,selected:null,membership:null,assignments:[],scopes:[],roles:[],permissions:[],rolePermissions:[],shops:[],products:[],busy:false};
function el(tag,cls,txt){const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=String(txt);return x}
const fmt=d=>d?new Date(d).toLocaleString('en-LK',{dateStyle:'medium',timeStyle:'short'}):'Never';
function when(d){if(!d)return '';const date=new Date(d);if(Number.isNaN(date.getTime()))return '';return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function expires(id){const val=(ID(id)?.value||'').trim();if(!val)return null;const date=new Date(val);if(!Number.isFinite(date.getTime())||date.getTime()<=Date.now()+60000)throw Error('Choose a future expiry date and time.');return date.toISOString()}
function feedback(text,kind='info'){const x=ID('v4UserStatus');if(x){x.textContent=String(text);x.dataset.kind=kind}}
function blank(text){return el('div','v4-empty',text)}
function text(id,value){if(ID(id))ID(id).textContent=String(value)}
function val(id){return(ID(id)?.value||'').trim()}
function btn(title,fn,cls='v4-ghost'){const b=el('button','v4-action '+cls,title);b.type='button';b.addEventListener('click',fn);return b}
function chip(label,className=''){return el('span','v4-chip '+className,label)}
async function ownerOnly(){
 if(!db())throw Error('Website account connection unavailable.');
 const {data,error}=await db().auth.getUser();
 if(error||!data?.user)throw Error('Sign in with the verified USE ME Owner account.');
 const role=await db().rpc('my_useme_role');
 if(role.error||role.data!=='owner')throw Error('This area requires the verified Platform Owner.');
 return data.user;
}
async function call(name,args){await ownerOnly();const result=await db().rpc(name,args);if(result.error)throw Error(result.error.message);return result.data}
function markup(){
 return `
 <div class="v4-intro"><div><span class="v4-eyebrow">🔒 PRIVATE V4 · OWNER CONTROL</span><h2>Users & Staff Command Center</h2><p>Manage registered accounts, staff roles, restricted permissions, scopes and security history.</p></div><button type="button" class="v4-action v4-ghost" id="v4Refresh">↻ Refresh</button></div>
 <div class="v4-stats"><div><span>Registered Accounts</span><strong id="v4CountAccounts">—</strong><small>Verified database total</small></div><div><span>Active Staff</span><strong id="v4CountStaff">—</strong><small>Time-limited memberships</small></div><div><span>Approved Sellers</span><strong id="v4CountSellers">—</strong><small>Shop account access</small></div><div><span>Owner Security</span><strong>Locked</strong><small>Never delegable</small></div></div>
 <p id="v4UserStatus" role="status" aria-live="polite" class="v4-user-status">Checking Owner access…</p>
 <nav class="v4-subnav" aria-label="Staff and account sections"><button type="button" data-v4-tab="accounts" aria-selected="true">👥 Accounts</button><button type="button" data-v4-tab="staff" aria-selected="false">🪪 Staff</button><button type="button" data-v4-tab="roles" aria-selected="false">🔑 Roles</button><button type="button" data-v4-tab="audit" aria-selected="false">🛡 Audit</button></nav>
 <section data-v4-page="accounts" class="v4-content">
  <div class="v4-section-head"><h3>User Directory</h3><p>Find accounts by verified email, name, phone or account ID. Search is Owner-only.</p></div>
  <div class="v4-search-controls"><label class="v4-field"><span>Search Users</span><input id="v4Search" maxlength="100" type="search" autocomplete="off" placeholder="Name, email, phone, ID"></label><label class="v4-field"><span>Account Type</span><select id="v4Filter"><option value="all">All Accounts</option><option value="owners">Platform Owner</option><option value="sellers">Shop Sellers</option><option value="customers">Customers Only</option><option value="staff">Active Staff</option><option value="suspended">Suspended / Revoked</option></select></label></div>
  <div id="v4People" class="v4-list" aria-live="polite"></div>
  <div class="v4-pager"><button class="v4-action v4-ghost" id="v4Previous" type="button">← Previous</button><span id="v4PageInfo">—</span><button class="v4-action v4-ghost" id="v4Next" type="button">Next →</button></div>
  <section id="v4Details" class="v4-details hidden" aria-label="Account staff permissions">
   <div class="v4-detail-title"><div><span class="v4-eyebrow">ACCOUNT ACCESS</span><h3 id="v4DetailName">Account</h3><p id="v4DetailEmail"></p></div><button type="button" class="v4-action v4-ghost" id="v4CloseDetails">Close ✕</button></div>
   <div id="v4DetailFacts" class="v4-facts"></div>
   <section id="v4CustomerActivity" class="v4-customer-activity hidden" aria-label="Customer order activity">
    <div class="v4-customer-activity-head"><div><h4>Customer Activity & Order History</h4><p>Owner-only summary from verified order records.</p></div></div>
    <div id="v4CustomerStats" class="v4-customer-stats"></div>
    <div id="v4CustomerOrders" class="v4-customer-orders"></div>
    <p id="v4CustomerActivityStatus" class="v4-help" role="status" aria-live="polite"></p>
   </section>
   <div class="v4-protected hidden" id="v4Protected">👑 Protected Platform Owner: Staff membership and delegated roles cannot be assigned to this account.</div>
   <div id="v4Editors" class="v4-editors hidden">
    <article class="v4-editor"><h4>Staff Membership</h4><p class="v4-help">Activate, suspend or revoke access. Access is checked live by the server.</p>
     <div class="v4-fields"><label class="v4-field"><span>Membership Status</span><select id="v4MemberState"><option value="pending">Pending</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="revoked">Revoked</option></select></label><label class="v4-field"><span>Expiry (optional)</span><input id="v4MemberExpires" type="datetime-local"></label></div>
     <label class="v4-field"><span>Owner reason / internal note</span><input id="v4MemberReason" maxlength="300" placeholder="Why are you changing access?"></label>
     <button type="button" class="v4-action v4-primary" id="v4SaveMember">Save Membership</button>
    </article>
    <article class="v4-editor"><h4>Assigned Staff Roles</h4><div id="v4AssignedRoles" class="v4-grants"></div>
     <div class="v4-fields"><label class="v4-field"><span>New Role</span><select id="v4RoleGrant"></select></label><label class="v4-field"><span>Role Expiry (optional)</span><input id="v4RoleExpires" type="datetime-local"></label></div>
     <button type="button" class="v4-action v4-primary" id="v4AddRole">Assign Restricted Role</button>
    </article>
    <article class="v4-editor"><h4>Shop / Product Scope</h4><div id="v4AssignedScopes" class="v4-grants"></div>
     <div class="v4-fields"><label class="v4-field"><span>Assigned Role</span><select id="v4ScopeRole"></select></label><label class="v4-field"><span>Resource Type</span><select id="v4ScopeType"><option value="shop">Shop</option><option value="product">Product</option></select></label><label class="v4-field"><span>Exact Resource</span><select id="v4ScopeResource"></select></label><label class="v4-field"><span>Scope Expiry (optional)</span><input id="v4ScopeExpires" type="datetime-local"></label></div>
     <button type="button" class="v4-action v4-primary" id="v4AddScope">Grant Scope</button>
     <p class="v4-help">V4 scopes affect only V4 permission checks. Private customer Orders, phone numbers, GPS and payments remain Owner-only.</p>
    </article>
   </div>
  </section>
 </section>
 <section data-v4-page="staff" class="v4-content hidden"><div class="v4-section-head"><h3>Staff Management</h3><p>View memberships, suspension and expiry. Select a staff member to manage access.</p></div><div id="v4StaffList" class="v4-list"></div></section>
 <section data-v4-page="roles" class="v4-content hidden"><div class="v4-section-head"><h3>Roles & Permissions</h3><p>Owner-only permissions cannot be delegated. Scoped permissions require an assigned Shop or Product.</p></div>
  <div class="v4-editor"><label class="v4-field"><span>Staff Role</span><select id="v4RoleEditor"></select></label><p class="v4-help" id="v4RoleAbout"></p><div id="v4PermissionOptions" class="v4-permission-list"></div></div>
  <div class="v4-editor"><h4>Create Custom Restricted Role</h4><div class="v4-fields"><label class="v4-field"><span>Role Key</span><input id="v4NewRoleKey" maxlength="60" placeholder="dispatch_helper"></label><label class="v4-field"><span>Display Name</span><input id="v4NewRoleName" maxlength="90" placeholder="Dispatch Helper"></label></div><label class="v4-field"><span>Description</span><input id="v4NewRoleDesc" maxlength="500" placeholder="Scope and responsibilities"></label><button type="button" class="v4-action v4-primary" id="v4CreateRole">Create Staff Role</button></div>
 </section>
 <section data-v4-page="audit" class="v4-content hidden"><div class="v4-section-head"><h3>Owner Staff Audit</h3><p>Permission grants, revocations, role changes and memberships, recorded by the server.</p></div><button type="button" class="v4-action v4-ghost" id="v4ReloadAudit">↻ Refresh</button><div id="v4AuditList" class="v4-list"></div></section>`;
}
function selectOptions(id,items,valueField,labelField,placeholder='Select an option'){
 const elem=ID(id);if(!elem)return;const selected=elem.value;
 elem.replaceChildren(new Option(placeholder,''));
 for(const item of items){
  const k=String(item[valueField]??'');
  const label=typeof labelField==='function'?labelField(item):String(item[labelField]??k);
  elem.append(new Option(label,k));
 }
 if(items.some(x=>String(x[valueField])===selected))elem.value=selected;
}
async function refreshLookup(){
 const reqs=[
  db().from('useme_v4_staff_roles').select('role_key,display_name,description,active,system_template').order('display_name').limit(250),
  db().from('useme_v4_permissions').select('permission_key,description,scope_required,owner_only').order('permission_key').limit(250),
  db().from('useme_v4_role_permissions').select('role_key,permission_key').limit(1000),
  db().from('shops').select('id,name,status').order('name').limit(250),
  db().from('products').select('id,name,shop_id').order('name').limit(400)
 ];
 const all=await Promise.all(reqs);
 for(const r of all)if(r.error)throw Error('Cannot load staff configuration: '+r.error.message);
 [p.roles,p.permissions,p.rolePermissions,p.shops,p.products]=all.map(x=>x.data||[]);
 selectOptions('v4RoleGrant',p.roles.filter(x=>x.active),'role_key','display_name','Select role');
 selectOptions('v4RoleEditor',p.roles.filter(x=>x.active),'role_key',x=>x.display_name+' · '+x.role_key,'Select role to configure');
 const sel=ID('v4RoleEditor');if(sel&&!sel.value&&p.roles.length)sel.value=p.roles[0].role_key;
 renderRoleRules();resourceOptions();
}
async function refreshStats(){
 const [staff,sellers]=await Promise.all([
  db().from('useme_v4_staff_memberships').select('user_id',{count:'exact',head:true}).eq('state','active'),
  call('useme_v4_owner_directory',{p_search:'',p_filter:'sellers',p_offset:0,p_limit:1})
 ]);
 if(staff.error)throw Error(staff.error.message);
 text('v4CountStaff',staff.count??0);
 text('v4CountSellers',sellers.total??'—');
}
async function directory(){
 const version=++p.version,search=p.search,filter=p.filter,offset=p.offset;
 text('v4PageInfo','Loading…');
 const resp=await call('useme_v4_owner_directory',{p_search:search,p_filter:filter,p_offset:offset,p_limit:p.limit});
 if(version!==p.version)return;
 p.accounts=Array.isArray(resp.items)?resp.items:[];
 p.total=Number(resp.total)||0;
 text('v4CountAccounts',p.filter==='all'&&!p.search?p.total:ID('v4CountAccounts')?.textContent||'—');
 renderDirectory();
}
function renderDirectory(){
 const list=ID('v4People');if(!list)return;
 list.replaceChildren();
 if(!p.accounts.length)list.append(blank('No accounts match this search. Try a different name, email or filter.'));
 for(const a of p.accounts){
  const button=el('button','v4-person');button.type='button';button.addEventListener('click',()=>chooseAccount(a));
  const isOwner=a.base_role==='owner';
  const ava=el('span','v4-avatar'+(isOwner?' owner':''),isOwner?'♛':(a.display_name||a.email||'U').trim().charAt(0).toUpperCase());
  const body=el('span','v4-person-text'),name=el('strong','',a.display_name||a.email||'USE ME Member'),sub=el('small','',a.email||'No verified email');
  const chips=el('span','v4-chips');chips.append(chip(isOwner?'OWNER':a.is_seller?'SELLER':(a.base_role||'CUSTOMER').toUpperCase(),isOwner?'protected':''));
  if(a.staff_status&&a.staff_status!=='none')chips.append(chip(a.staff_status.toUpperCase(),a.staff_status==='active'?'active':a.staff_status==='pending'?'warn':'danger'));
  body.append(name,sub,chips);button.append(ava,body,el('span','v4-chevron','›'));list.append(button);
 }
 const start=p.total?p.offset+1:0,end=Math.min(p.total,p.offset+p.limit);
 text('v4PageInfo',start+'–'+end+' of '+p.total);
 ID('v4Previous').disabled=p.offset<=0;
 ID('v4Next').disabled=p.offset+p.limit>=p.total;
}
function fact(label,value){const x=el('div','v4-fact');x.append(el('small','',label),el('strong','',value||'—'));return x}
function roleName(key){return p.roles.find(r=>r.role_key===key)?.display_name||key}
function resName(scope){
 if(scope.scope_kind==='shop')return p.shops.find(x=>x.id===scope.resource_id)?.name||scope.resource_id.slice(0,8);
 if(scope.scope_kind==='product')return p.products.find(x=>x.id===scope.resource_id)?.name||scope.resource_id.slice(0,8);
 return scope.resource_id.slice(0,8);
}
async function loadCustomerActivity(userId){
 const panel=ID('v4CustomerActivity'),stats=ID('v4CustomerStats'),ordersBox=ID('v4CustomerOrders'),note=ID('v4CustomerActivityStatus');
 if(!panel||!stats||!ordersBox||!note)return;
 panel.classList.remove('hidden');stats.replaceChildren(blank('Loading customer activity…'));ordersBox.replaceChildren();note.textContent='Checking Owner access and reading order history…';
 try{
  await ownerOnly();
  const [ordersRes,paidRes,deliveredRes,cancelledRes]=await Promise.all([
   db().from('orders').select('id,status,payment_status,service_type,created_at',{count:'exact'}).eq('customer_id',userId).order('created_at',{ascending:false}).limit(100),
   db().from('orders').select('id',{count:'exact',head:true}).eq('customer_id',userId).eq('payment_status','paid'),
   db().from('orders').select('id',{count:'exact',head:true}).eq('customer_id',userId).eq('status','delivered'),
   db().from('orders').select('id',{count:'exact',head:true}).eq('customer_id',userId).eq('status','cancelled')
  ]);
  for(const r of [ordersRes,paidRes,deliveredRes,cancelledRes])if(r.error)throw Error(r.error.message);
  if(!p.selected||p.selected.id!==userId)return;
  const rows=ordersRes.data||[],total=ordersRes.count??rows.length;
  stats.replaceChildren();
  [['All orders',total],['Paid orders',paidRes.count??'—'],['Delivered',deliveredRes.count??'—'],['Cancelled',cancelledRes.count??'—']].forEach(([label,value])=>{
   const card=el('article','v4-customer-stat');card.append(el('small','',label),el('strong','',value));stats.append(card);
  });
  ordersBox.replaceChildren();
  if(!rows.length)ordersBox.append(blank('No customer orders have been recorded yet.'));
  else rows.slice(0,8).forEach(o=>{
   const row=el('article','v4-customer-order'),main=el('div','v4-customer-order-main');
   main.append(el('strong','','Order '+String(o.id).slice(0,8)),el('small','',fmt(o.created_at)));
   const tags=el('div','v4-customer-order-tags');tags.append(chip(String(o.service_type||'service').replace(/_/g,' ').toUpperCase()),chip(String(o.status||'unknown').replace(/_/g,' ')),chip(String(o.payment_status||'unpaid').replace(/_/g,' ')));
   row.append(main,tags);ordersBox.append(row);
  });
  note.textContent=total>rows.length?'Showing the latest '+rows.length+' of '+total+' orders. Summary counts are exact.':'Showing all '+total+' recorded customer order(s).';
 }catch(err){
  if(!p.selected||p.selected.id!==userId)return;
  stats.replaceChildren();ordersBox.replaceChildren(blank('Customer activity could not be loaded.'));
  note.textContent='Customer activity unavailable: '+(err.message||String(err));
 }
}
async function chooseAccount(a){
 p.selected=a;
 setTab('accounts');
 ID('v4Details').classList.remove('hidden');
 text('v4DetailName',a.display_name||a.email||'USE ME Member');
 text('v4DetailEmail',a.email||'No email');
 const facts=ID('v4DetailFacts');facts.replaceChildren(
  fact('Identity',a.id),
  fact('Platform role',a.base_role||'customer'),
  fact('Shop membership',String(a.shop_count||0)+' shop(s)'),
  fact('Email verification',a.email_verified?'Verified':'Unverified'),
  fact('Phone',a.phone||'Not provided'),
  fact('Last sign-in',fmt(a.last_sign_in_at)),
  fact('Created',fmt(a.created_at)),
  fact('V4 staff status',a.staff_status||'none')
 );
 const protectedOwner=a.base_role==='owner',isCustomer=a.base_role==='customer';
 ID('v4Protected').classList.toggle('hidden',!protectedOwner);
 ID('v4Editors').classList.toggle('hidden',protectedOwner);
 ID('v4CustomerActivity')?.classList.toggle('hidden',!isCustomer);
 if(!protectedOwner)await loadMember(a.id);
 if(isCustomer)await loadCustomerActivity(a.id);
 ID('v4Details').scrollIntoView({behavior:'smooth',block:'nearest'});
}
async function loadMember(userId){
 const all=await Promise.all([
  db().from('useme_v4_staff_memberships').select('user_id,state,starts_at,expires_at,reason,updated_at').eq('user_id',userId).maybeSingle(),
  db().from('useme_v4_staff_role_assignments').select('user_id,role_key,starts_at,expires_at,assigned_at').eq('user_id',userId).order('assigned_at',{ascending:false}),
  db().from('useme_v4_staff_scopes').select('user_id,role_key,scope_kind,resource_id,expires_at').eq('user_id',userId)
 ]);
 for(const res of all)if(res.error)throw Error('Membership details unavailable: '+res.error.message);
 if(!p.selected||p.selected.id!==userId)return;
 p.membership=all[0].data||null;p.assignments=all[1].data||[];p.scopes=all[2].data||[];
 ID('v4MemberState').value=p.membership?.state||'pending';
 ID('v4MemberExpires').value=when(p.membership?.expires_at);
 ID('v4MemberReason').value=p.membership?.reason||'';
 renderAssignments();
}
function renderAssignments(){
 const roles=ID('v4AssignedRoles'),scopes=ID('v4AssignedScopes');roles.replaceChildren();scopes.replaceChildren();
 if(!p.assignments.length)roles.append(blank('No staff roles assigned.'));
 for(const assignment of p.assignments){
  const row=el('div','v4-grant'),textBox=el('div');
  textBox.append(el('strong','',roleName(assignment.role_key)),el('small','','Expires: '+fmt(assignment.expires_at)));
  row.append(textBox,btn('Revoke',()=>revokeRole(assignment.role_key),'v4-danger'));roles.append(row);
 }
 if(!p.scopes.length)scopes.append(blank('No Shop or Product scopes assigned.'));
 for(const scope of p.scopes){
  const row=el('div','v4-grant'),txt=el('div');
  txt.append(el('strong','',scope.scope_kind.toUpperCase()+' · '+resName(scope)),el('small','',roleName(scope.role_key)+' · '+fmt(scope.expires_at)));
  row.append(txt,btn('Remove',()=>removeScope(scope),'v4-danger'));scopes.append(row);
 }
 selectOptions('v4ScopeRole',p.assignments,'role_key',a=>roleName(a.role_key),'Assigned role');
 resourceOptions();
 ID('v4AddRole').disabled=p.membership?.state!=='active';
 ID('v4AddScope').disabled=p.membership?.state!=='active'||!p.assignments.length;
}
function resourceOptions(){
 const k=val('v4ScopeType'),list=k==='product'?p.products:p.shops;
 selectOptions('v4ScopeResource',list,'id',x=>x.name+(k==='shop'?' · '+x.status:''),'Select '+(k==='product'?'Product':'Shop'));
}
async function mutate(label,fn){
 if(p.busy)return; p.busy=true;
 try{
  feedback(label+'…');
  await fn();
  feedback(label+' completed. Changes logged and enforced by the server.','ok');
 }catch(e){feedback((e?.message||String(e)),'error')}
 finally{p.busy=false}
}
async function refreshAfterEdit(){
 if(p.selected)await loadMember(p.selected.id);
 await Promise.all([directory(),refreshStats()]);
}
async function saveMember(){
 if(!p.selected||p.selected.base_role==='owner')return;
 let until;try{until=expires('v4MemberExpires')}catch(e){feedback(e.message,'error');return}
 const status=val('v4MemberState'),reason=val('v4MemberReason');
 if(['suspended','revoked'].includes(status)&&reason.length<3){feedback('Add an administrative reason before suspending or revoking access.','error');return}
 if(!window.confirm('Change '+(p.selected.email||'this account')+' staff status to '+status+'? All affected permissions are checked immediately by the server.'))return;
 await mutate('Membership update',async()=>{
  await call('useme_v4_owner_set_membership',{p_user:p.selected.id,p_state:status,p_expires_at:until,p_reason:reason});
  await refreshAfterEdit();
 });
}
async function grantRole(){
 if(!p.selected||p.membership?.state!=='active')return feedback('Activate this staff membership first.','error');
 const role=val('v4RoleGrant');if(!role)return feedback('Select a staff role.','error');
 let until;try{until=expires('v4RoleExpires')}catch(e){feedback(e.message,'error');return}
 if(!window.confirm('Assign '+roleName(role)+' to '+(p.selected.email||'selected account')+'? This does not grant access to private Orders.'))return;
 await mutate('Role assignment',async()=>{
  await call('useme_v4_owner_assign_role',{p_user:p.selected.id,p_role_key:role,p_expires_at:until,p_note:'Owner granted via V4 Staff Console'});
  await refreshAfterEdit();
 });
}
async function revokeRole(role){
 if(!p.selected||!window.confirm('Revoke '+roleName(role)+' from '+(p.selected.email||'this account')+'? All related scopes are removed immediately.'))return;
 await mutate('Role revocation',async()=>{
  await call('useme_v4_owner_revoke_role',{p_user:p.selected.id,p_role_key:role,p_reason:'Owner revoked via V4 Staff Console'});
  await refreshAfterEdit();
 });
}
async function grantScope(){
 if(!p.selected)return;
 const role=val('v4ScopeRole'),kind=val('v4ScopeType'),resource=val('v4ScopeResource');
 if(!role||!resource)return feedback('Select an assigned role and a Shop or Product.','error');
 let until;try{until=expires('v4ScopeExpires')}catch(e){feedback(e.message,'error');return}
 const name=kind==='shop'?p.shops.find(x=>x.id===resource)?.name:p.products.find(x=>x.id===resource)?.name;
 if(!window.confirm('Grant '+roleName(role)+' permission scope only for '+(name||resource)+'?'))return;
 await mutate('Scope grant',async()=>{
  await call('useme_v4_owner_set_scope',{p_user:p.selected.id,p_role_key:role,p_scope_kind:kind,p_resource_id:resource,p_enabled:true,p_expires_at:until});
  await refreshAfterEdit();
 });
}
async function removeScope(scope){
 if(!p.selected||!window.confirm('Remove exact '+scope.scope_kind+' scope '+resName(scope)+'?'))return;
 await mutate('Scope removal',async()=>{
  await call('useme_v4_owner_set_scope',{p_user:p.selected.id,p_role_key:scope.role_key,p_scope_kind:scope.scope_kind,p_resource_id:scope.resource_id,p_enabled:false,p_expires_at:null});
  await refreshAfterEdit();
 });
}
function renderRoleRules(){
 const role=val('v4RoleEditor'),holder=ID('v4PermissionOptions');if(!holder)return;holder.replaceChildren();
 text('v4RoleAbout',p.roles.find(x=>x.role_key===role)?.description||'Choose a role to review its permissions.');
 if(!role){holder.append(blank('Choose a staff role.'));return}
 for(const x of p.permissions){
  const checked=p.rolePermissions.some(v=>v.role_key===role&&v.permission_key===x.permission_key);
  const row=el('label','v4-permission-row'),textBox=el('span');
  textBox.append(el('strong','',x.permission_key),el('small','',x.description+(x.scope_required?' · Shop/Product scope required':'')));
  const checkbox=el('input');checkbox.type='checkbox';checkbox.checked=checked;checkbox.disabled=x.owner_only;checkbox.setAttribute('aria-label','Permission '+x.permission_key);
  checkbox.addEventListener('change',()=>toggleRoleRule(x,role,checkbox));
  row.append(textBox,checkbox);
  if(x.owner_only)row.append(chip('OWNER ONLY','protected'));
  holder.append(row);
 }
}
async function toggleRoleRule(rule,role,cb){
 const enabled=cb.checked;cb.disabled=true;
 if(!window.confirm((enabled?'Grant ':'Remove ')+rule.permission_key+' '+(enabled?'to':'from')+' '+roleName(role)+'?')){
  cb.checked=!enabled;cb.disabled=!!rule.owner_only;return;
 }
 await mutate('Permission '+(enabled?'grant':'removal'),async()=>{
  await call('useme_v4_owner_set_role_permission',{p_role_key:role,p_permission:rule.permission_key,p_enabled:enabled});
  const result=await db().from('useme_v4_role_permissions').select('role_key,permission_key').limit(1000);
  if(result.error)throw Error(result.error.message);
  p.rolePermissions=result.data||[];
 });
 renderRoleRules();
}
async function createRole(){
 const key=val('v4NewRoleKey'),name=val('v4NewRoleName'),desc=val('v4NewRoleDesc');
 if(!/^[a-z][a-z0-9_]{2,60}$/.test(key)||name.length<3||name.length>90)return feedback('Use a lowercase role key and a display name of at least 3 characters.','error');
 if(!window.confirm('Create new restricted staff role '+name+'? Owner-only powers are never delegable.'))return;
 await mutate('Create role',async()=>{
  await call('useme_v4_owner_create_role',{p_role_key:key,p_display_name:name,p_description:desc});
  await refreshLookup();
  ID('v4RoleEditor').value=key;renderRoleRules();
  ID('v4NewRoleKey').value='';ID('v4NewRoleName').value='';ID('v4NewRoleDesc').value='';
 });
}
async function team(){
 const out=ID('v4StaffList');out.replaceChildren(blank('Loading staff memberships…'));
 const r=await db().from('useme_v4_staff_memberships').select('user_id,state,expires_at,updated_at').order('updated_at',{ascending:false}).limit(200);
 if(r.error)throw Error(r.error.message);
 out.replaceChildren();
 if(!(r.data||[]).length){out.append(blank('No staff accounts are active or pending. Choose Accounts to activate a staff membership.'));return}
 for(const row of r.data){
  const matching=p.accounts.find(x=>x.id===row.user_id),button=el('button','v4-person');button.type='button';
  button.append(el('span','v4-avatar','🪪'));
  const body=el('span','v4-person-text');
  body.append(el('strong','',matching?.display_name||matching?.email||'Staff account '+row.user_id.slice(0,8)),el('small','',row.user_id.slice(0,8)+' · '+fmt(row.expires_at)));
  const c=el('span','v4-chips');c.append(chip(row.state.toUpperCase(),row.state==='active'?'active':'warn'));body.append(c);
  button.append(body,el('span','v4-chevron','›'));
  button.addEventListener('click',async()=>{
   try{
    const found=await call('useme_v4_owner_directory',{p_search:row.user_id,p_filter:'all',p_offset:0,p_limit:1});
    const account=found.items?.find(x=>x.id===row.user_id);
    if(account)await chooseAccount(account);else feedback('Account is unavailable.','error');
   }catch(e){feedback(e.message,'error')}
  });
  out.append(button);
 }
}
async function audit(){
 const box=ID('v4AuditList');box.replaceChildren(blank('Loading secured activity history…'));
 const r=await db().from('useme_owner_audit').select('id,actor_id,action,target_kind,target_id,meta,happened_at').like('action','staff.v4.%').order('happened_at',{ascending:false}).limit(80);
 if(r.error)throw Error(r.error.message);
 box.replaceChildren();
 if(!(r.data||[]).length){box.append(blank('No V4 staff access changes have been recorded yet.'));return}
 for(const evt of r.data){
  const c=el('article','v4-audit');
  c.append(el('strong','',evt.action.replace('staff.v4.','').replace(/\./g,' · ')));
  c.append(el('small','',fmt(evt.happened_at)+' · '+(evt.target_kind||'Staff')+' '+String(evt.target_id||'').slice(0,16)));
  const meta=evt.meta||{};
  const summary=Object.entries(meta).filter(([k])=>['role','newState','permission','enabled','scope','granted','expiresAt','resourceId'].includes(k)).map(([k,v])=>k+': '+String(v).slice(0,65)).join(' · ');
  if(summary)c.append(el('small','',summary));
  box.append(c);
 }
}
function setTab(page){
 if(!['accounts','staff','roles','audit'].includes(page))return;
 p.active=page;
 document.querySelectorAll('#v4UsersRoot [data-v4-tab]').forEach(x=>{
  const yes=x.dataset.v4Tab===page;
  x.classList.toggle('selected',yes);
  x.setAttribute('aria-selected',String(yes));
 });
 document.querySelectorAll('#v4UsersRoot [data-v4-page]').forEach(x=>x.classList.toggle('hidden',x.dataset.v4Page!==page));
 if(page==='staff')team().catch(e=>feedback(e.message,'error'));
 if(page==='audit')audit().catch(e=>feedback(e.message,'error'));
 if(page==='roles')renderRoleRules();
}
function wire(){
 ID('v4Refresh').onclick=()=>window.usemeV4UsersLoad(true);
 document.querySelectorAll('#v4UsersRoot [data-v4-tab]').forEach(button=>button.addEventListener('click',()=>setTab(button.dataset.v4Tab)));
 let delay=null;
 ID('v4Search').addEventListener('input',()=>{clearTimeout(delay);delay=setTimeout(()=>{p.search=val('v4Search');p.offset=0;directory().catch(e=>feedback(e.message,'error'))},350)});
 ID('v4Filter').onchange=()=>{p.filter=val('v4Filter');p.offset=0;directory().catch(e=>feedback(e.message,'error'))};
 ID('v4Previous').onclick=()=>{p.offset=Math.max(0,p.offset-p.limit);directory().catch(e=>feedback(e.message,'error'))};
 ID('v4Next').onclick=()=>{if(p.offset+p.limit<p.total){p.offset+=p.limit;directory().catch(e=>feedback(e.message,'error'))}};
 ID('v4CloseDetails').onclick=()=>{p.selected=null;ID('v4Details').classList.add('hidden')};
 ID('v4SaveMember').onclick=saveMember;
 ID('v4AddRole').onclick=grantRole;
 ID('v4AddScope').onclick=grantScope;
 ID('v4ScopeType').onchange=resourceOptions;
 ID('v4RoleEditor').onchange=renderRoleRules;
 ID('v4CreateRole').onclick=createRole;
 ID('v4ReloadAudit').onclick=()=>audit().catch(e=>feedback(e.message,'error'));
 const legacy=ID('v4LegacyStaffControls');
 if(legacy)legacy.addEventListener('toggle',()=>{if(legacy.open)window.usemeLegacyStaffLoad?.()});
}
async function load(force=false){
 const root=ID('v4UsersRoot');if(!root)return;
 // No User Directory query is made before confirming the Owner role.
 try{
  await ownerOnly();
  if(!p.loaded){
   root.innerHTML=markup();wire();p.loaded=true;
  }
  feedback('Loading Owner-only accounts and permission settings…');
  await refreshLookup();
  await Promise.all([directory(),refreshStats()]);
  if(p.selected&&p.selected.base_role!=='owner')await loadMember(p.selected.id);
  if(p.active==='staff')await team();
  if(p.active==='audit')await audit();
  feedback('Owner verification successful · account data and permissions secured by Supabase.','ok');
 }catch(e){
  feedback('Access or data error: '+(e?.message||String(e)),'error');
  if(root && p.loaded===false){root.textContent='🔒 V4 User Directory is restricted to the verified USE ME Owner account.'}
 }
}
window.usemeV4UsersLoad=load;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{if(ID('v4UsersRoot')){const legacy=ID('v4LegacyStaffControls');if(legacy)legacy.addEventListener('toggle',()=>{if(legacy.open)window.usemeLegacyStaffLoad?.()})}});
else {const legacy=ID('v4LegacyStaffControls');if(legacy)legacy.addEventListener('toggle',()=>{if(legacy.open)window.usemeLegacyStaffLoad?.()})}
})();