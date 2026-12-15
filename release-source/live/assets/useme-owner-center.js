/* USE ME OWNER CONTROL V4 — privileged operations, announcements and scoped staff.
 * Every privileged write is enforced in Supabase RPCs and RLS. Never expose service role keys.
 * Customer orders and private GPS are never delegated to staff.
 */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const db=()=>typeof usemeDb!=='undefined'?usemeDb:null;
const create=(tag,className,text)=>{const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=String(text);return e};
const row=(...elements)=>{const x=create('div','owner-flex');for(const e of elements)x.append(e);return x};
const formatLkr=v=>'LKR '+Number(v||0).toLocaleString('en-LK',{maximumFractionDigits:2});
const dt=x=>x?new Date(x).toLocaleString('en-LK'):'–';
const uuid=s=>/^[0-9a-f-]{36}$/i.test(s||'');
const normalizeError=e=>e?.message||String(e||'Unknown error');
let userRole='guest',lastUser=null,ownerLoading=false,publicData=null;
let allProfiles=[],staffGrants=new Map(),allProducts=[],allShops=[],shopLocations=new Map(),announcements=[],cataloguePage=0,catalogueTotal=0,cataloguePageSize=50,catalogueSearchTimer=null,catalogueRequest=0;
let currentTab='overview';
const defaults={min_delivery_lkr:250,reference_roundtrip_km:22,reference_delivery_lkr:750,marketplace_enabled:true,service_orders_enabled:true,owner_whatsapp:'94752351751',support_note:'USE ME confirms the total before payment.'};
window.usemePublicSettings={...defaults};
window.usemeCalculateFee=(km,extra=0)=>{
 const config=window.usemePublicSettings||defaults;
 const n=Math.max(0,Number(km)||0);
 return Math.round(Math.max(Number(config.min_delivery_lkr),n*Number(config.reference_delivery_lkr)/Math.max(1,Number(config.reference_roundtrip_km)))+Math.max(0,Number(extra)||0));
};
function toast(message,kind='info'){
 const area=$('usemeOwnerToast');if(!area)return;
 area.className='owner-toast '+kind;area.textContent=message;
}
const clear=node=>{if(node)node.replaceChildren()};
const button=(label,onClick,kind='soft')=>{
 const b=create('button','owner-btn '+kind,label);b.type='button';b.onclick=onClick;return b;
};
const link=(text,url)=>{const a=create('a','owner-link',text+' ↗');a.href=url;a.onclick=e=>{if(typeof go==='function'){e.preventDefault();const pages={'/seller':'seller','/orders':'orders','/notifications':'notifications','/shop':'buy','/owner':'owner','/team':'team'};if(pages[url])go(pages[url]);else window.location.href=url}};return a};
const metric=(label,value,sub)=>{
 const c=create('article','owner-metric'),b=create('b','',value),l=create('small','',label);
 c.append(l,b);if(sub)c.append(create('span','',sub));return c;
};
const msg=(target,headline,body)=>{
 const e=$(target);if(!e)return;
 e.replaceChildren();e.append(create('h3','',headline),create('p','',body));
};
const currentUser=async()=>db()?(await db().auth.getUser()).data?.user:null;
async function roleInfo(){
 const user=await currentUser();if(!user)return {user:null,role:'guest'};
 const {data,error}=await db().rpc('my_useme_role');
 if(error)return {user,role:'guest',error};
 return {user,role:data};
}
const staffCan=scope=>scope==='announcements'?'can_manage_announcements':'can_review_catalogue';
function setTab(tab){
 currentTab=tab;
 document.querySelectorAll('#ownerControlPanel [data-owner-tab]').forEach(b=>{
  const selected=b.dataset.ownerTab===tab;b.classList.toggle('selected',selected);b.setAttribute('aria-selected',String(selected));
 });
 document.querySelectorAll('#ownerControlPanel [data-owner-content]').forEach(p=>p.classList.toggle('hidden',p.dataset.ownerContent!==tab));
}
window.usemeOwnerTab=function(tab){setTab(tab);refreshSection(tab);const path=({'overview':'/owner/overview','orders':'/owner/orders','shops':'/owner/shops','catalogue':'/owner/products','users':'/owner/team','announcements':'/owner/announcements','promotions':'/owner/promotions','finance':'/owner/finance','b2b-v8':'/owner/b2b','delivery-v8':'/owner/delivery','settings':'/owner/settings','audit':'/owner/security','reports':'/owner/reports'})[tab]||'/owner';if(location.pathname!==path)history.pushState({useme:'owner',tab},'',path);document.title=({overview:'Business Overview',orders:'Order Management',shops:'Shop Management',catalogue:'Product Catalogue',users:'Team & Permissions',announcements:'Announcements',promotions:'Promotions',finance:'Finance & Accounts','b2b-v8':'B2B Requests','delivery-v8':'Delivery Operations',settings:'Business Settings',audit:'Security & Audit',reports:'Reports & Analytics'})[tab]+' | USE ME Owner';const canonical=document.querySelector('link[rel="canonical"]');if(canonical)canonical.href=location.origin+path;const og=document.querySelector('meta[property=\"og:url\"]');if(og)og.content=location.origin+path;};
async function fetchExactCount(table,filter){
 const q=db().from(table).select('*',{count:'exact',head:true});
 if(filter)filter(q);
 const r=await q;return r.error?null:r.count;
}
async function loadOwnerOverview(){
 const metrics=$('ownerMetricGrid');if(!metrics)return;
 metrics.replaceChildren();metrics.append(create('p','owner-muted','Loading live business health...'));
 const client=db();
 const safe=async fn=>{try{return await fn()}catch(_){return null}};
 const [recent,totalOrders,pendingOrders,activeOrders,deliveredOrders,approvedShops,totalProducts,activeProducts,lowStock,outOfStock,customers,unread]=await Promise.all([
  safe(()=>client.from('orders').select('id,status,final_items_subtotal_lkr,final_delivery_fee_lkr,items_subtotal_lkr,delivery_fee_lkr,quote_confirmed_at,created_at').order('created_at',{ascending:false}).limit(500)),
  safe(()=>fetchExactCount('orders')),
  safe(()=>fetchExactCount('orders',q=>q.eq('status','pending'))),
  safe(()=>fetchExactCount('orders',q=>q.not('status','in','(cancelled,delivered)'))),
  safe(()=>fetchExactCount('orders',q=>q.eq('status','delivered'))),
  safe(()=>fetchExactCount('shops',q=>q.eq('status','approved'))),
  safe(()=>fetchExactCount('products')),
  safe(()=>fetchExactCount('products',q=>q.eq('active',true))),
  safe(()=>fetchExactCount('products',q=>q.eq('active',true).gt('stock',0).lte('stock',5))),
  safe(()=>fetchExactCount('products',q=>q.eq('active',true).lte('stock',0))),
  safe(()=>fetchExactCount('profiles')),
  safe(()=>fetchExactCount('notifications',q=>q.is('read_at',null)))
 ]);
 const orders=recent?.data||[];
 const quoted=orders.filter(o=>o.quote_confirmed_at).reduce((sum,o)=>sum+Number(o.final_items_subtotal_lkr??o.items_subtotal_lkr??0)+Number(o.final_delivery_fee_lkr??o.delivery_fee_lkr??0),0);
 metrics.replaceChildren();
 const cards=[
  ['New orders',pendingOrders??'—','Waiting for Owner review'],
  ['Active orders',activeOrders??'—','Not cancelled or delivered'],
  ['All orders',totalOrders??'—','Exact database count'],
  ['Delivered orders',deliveredOrders??'—','Exact database count'],
  ['Approved shops',approvedShops??'—','Active marketplace partners'],
  ['Published products',activeProducts??'—','Of '+(totalProducts??'—')+' total listings'],
  ['Low-stock alerts',lowStock??'—','Published items with 1–5 units'],
  ['Out of stock',outOfStock??'—','Published items with zero stock'],
  ['Customers & accounts',customers??'—','Registered profiles'],
  ['Unread notifications',unread??'—','In-app alerts'],
  ['Recent quoted value',formatLkr(quoted),'Last '+orders.length+' orders only; not cash received']
 ];
 for(const [label,val,sub] of cards)metrics.append(metric(label,val,sub));
 const meta=$('ownerOverviewMeta');
 if(meta)meta.textContent='Operational counts are exact database counts. Quoted value uses only the latest '+orders.length+' orders and is not revenue or verified cash received. Check Finance for recorded cash and expenses.';
}
async function loadOwnerShops(){
 const node=$('ownerShopsList');if(!node)return;
 msg('ownerShopsList','Loading shops','Reading current shop applications and pickup details...');
 const [s,d]=await Promise.all([
  db().from('shops').select('id,name,status,created_at').order('created_at',{ascending:false}).limit(150),
  db().from('shop_pickup_details').select('shop_id,pickup_address,contact_phone,latitude,longitude').limit(150)
 ]);
 if(s.error){msg('ownerShopsList','Shop list unavailable',s.error.message);return}
 allShops=s.data||[];shopLocations=new Map((d.data||[]).map(x=>[x.shop_id,x]));
 node.replaceChildren();
 const filter=$('ownerShopFilter')?.value||'all';
 const matches=allShops.filter(shop=>filter==='all'||shop.status===filter);
 if(!matches.length){msg('ownerShopsList','No shops in this status','Shop partners appear after registration.');return}
 for(const shop of matches){
  const item=create('article','owner-record');
  const location=shopLocations.get(shop.id);
  const left=create('div','owner-record-body');
  left.append(create('h3','',shop.name),create('small','owner-muted',shop.status.toUpperCase()+' · '+dt(shop.created_at)));
  left.append(create('p','',location?'📍 '+location.pickup_address+' · ☎ '+location.contact_phone:'Pickup address missing — approval disabled'));
  if(location?.latitude!=null)left.append(create('small','owner-good','● GPS pickup pin shared'));
  const actions=create('div','owner-actions');
  if(shop.status!=='approved'){
   const approve=button('✓ Approve',()=>changeShop(shop.id,'approved'),'primary');
   approve.disabled=!location;approve.title=location?'Review this shop before confirming':'Pickup address and phone are required';
   actions.append(approve);
  }
  if(shop.status!=='suspended')actions.append(button('Suspend',()=>changeShop(shop.id,'suspended'),'danger'));
  if(shop.status!=='pending')actions.append(button('Pending review',()=>changeShop(shop.id,'pending')));
  item.append(left,actions);node.append(item);
 }
}
async function changeShop(shopId,status){
 const shop=allShops.find(x=>x.id===shopId);if(!shop)return;
 if(!confirm((status==='approved'?'APPROVE':status==='suspended'?'SUSPEND':'Move to pending')+' shop "'+shop.name+'"? This changes product visibility.'))return;
 const {error}=await db().rpc('set_shop_approval',{p_shop_id:shopId,p_status:status});
 if(error){toast('Shop update failed: '+error.message,'error');return}
 toast('Shop status changed to '+status+'.','success');
 await Promise.allSettled([loadOwnerShops(),loadOwnerOverview()]);
}
async function loadOwnerCatalogue(){
 const node=$('ownerCatalogList');if(!node)return;
 const request=++catalogueRequest;
 const term=($('ownerProductFilter')?.value||'').trim().toLowerCase();
 msg('ownerCatalogList','Loading products','Reading the selected page from the full product catalogue...');
 const shops=await db().from('shops').select('id,name').order('name').limit(500);
 if(shops.error){msg('ownerCatalogList','Could not load shop names',shops.error.message);return}
 if(request!==catalogueRequest)return;
 allShops=shops.data||[];
 const safeTerm=term.replace(/[\\%_,()]/g,' ').replace(/\s+/g,' ').trim().slice(0,80);
 let query=db().from('products').select('id,shop_id,name,category,price_lkr,stock,active,image_path,created_at',{count:'exact'}).order('created_at',{ascending:false});
 if(safeTerm){
  const conditions=[`name.ilike.%${safeTerm}%`,`category.ilike.%${safeTerm}%`];
  const matchingShopIds=allShops.filter(s=>String(s.name||'').toLowerCase().includes(safeTerm)).map(s=>s.id);
  if(matchingShopIds.length)conditions.push('shop_id.in.('+matchingShopIds.join(',')+')');
  query=query.or(conditions.join(','));
 }
 const offset=cataloguePage*cataloguePageSize;
 const products=await query.range(offset,offset+cataloguePageSize-1);
 if(request!==catalogueRequest)return;
 if(products.error){msg('ownerCatalogList','Could not load products',products.error.message);return}
 allProducts=products.data||[];catalogueTotal=products.count??allProducts.length;
 const names=new Map(allShops.map(x=>[x.id,x.name]));
 node.replaceChildren();
 if(!allProducts.length)msg('ownerCatalogList','No matching listings','No real products match this search. Try another product, category or shop name.');
 for(const p of allProducts){
  const line=create('article','owner-record'),info=create('div','owner-record-body');
  info.append(create('h3','',p.name),create('small','owner-muted',(names.get(p.shop_id)||'Shop unknown')+' · '+(p.category||'General')));
  info.append(create('p','',formatLkr(p.price_lkr)+' · Stock '+p.stock+' · '+(p.active?'Published':'Unpublished')));
  const actions=create('div','owner-actions');
  const toggle=button(p.active?'Unpublish':'Publish',async()=>{
   const wanted=!p.active;
   if(!confirm((wanted?'Publish':'Unpublish')+' '+p.name+'?'))return;
   const {error}=await db().rpc('useme_review_catalogue_item',{p_product:p.id,p_active:wanted});
   if(error)toast(error.message,'error');else{toast('Product review saved.','success');await Promise.allSettled([loadOwnerCatalogue(),loadOwnerOverview()])}
  },p.active?'danger':'primary');
  actions.append(toggle);
  const price=create('input','owner-small-number');price.type='number';price.min='1';price.step='.01';price.value=Number(p.price_lkr);
  price.setAttribute('aria-label','Price for '+p.name);
  const stock=create('input','owner-small-number');stock.type='number';stock.min='0';stock.step='1';stock.value=Number(p.stock);
  stock.setAttribute('aria-label','Stock for '+p.name);
  const save=button('Save price / stock',async()=>{
   const amount=Number(price.value),quantity=Number(stock.value);
   if(!Number.isFinite(amount)||amount<=0||!Number.isInteger(quantity)||quantity<0){toast('Enter a positive price and valid stock.','error');return}
   save.disabled=true;
   const {error}=await db().from('products').update({price_lkr:amount,stock:quantity}).eq('id',p.id);
   if(error){toast('Could not save: '+error.message,'error');save.disabled=false}
   else{toast('Price/stock saved.','success');await loadOwnerCatalogue()}
  });
  const edit=create('div','owner-product-editor');edit.append(price,stock,save);
  actions.append(edit);line.append(info,actions);node.append(line);
 }
 const info=$('ownerCatalogPageInfo'),prev=$('ownerCatalogPrev'),next=$('ownerCatalogNext');
 const first=catalogueTotal?offset+1:0,last=Math.min(catalogueTotal,offset+allProducts.length);
 if(info)info.textContent=first+'–'+last+' of '+catalogueTotal+' products';
 if(prev)prev.disabled=cataloguePage<=0;
 if(next)next.disabled=offset+allProducts.length>=catalogueTotal;
}
async function loadOwnerProfiles(){
 const panel=$('ownerUsersList');if(!panel)return;
 msg('ownerUsersList','Loading access list','Reading accounts and scoped permission grants...');
 const [p,staff]=await Promise.all([
  db().from('profiles').select('id,display_name,phone,role,created_at').order('created_at',{ascending:false}).limit(150),
  db().from('useme_staff_permissions').select('user_id,can_manage_announcements,can_review_catalogue,updated_at').limit(150)
 ]);
 if(p.error){msg('ownerUsersList','Users unavailable',p.error.message);return}
 allProfiles=p.data||[];staffGrants=new Map((staff.data||[]).map(g=>[g.user_id,g]));
 renderProfiles();
}
window.usemeLegacyStaffLoad=loadOwnerProfiles;
function renderProfiles(){
 const panel=$('ownerUsersList');if(!panel)return;
 panel.replaceChildren();
 const needle=($('ownerUserSearch')?.value||'').trim().toLowerCase();
 const filtered=allProfiles.filter(u=>!needle||[u.id,u.display_name,u.phone,u.role].join(' ').toLowerCase().includes(needle));
 if(!filtered.length){msg('ownerUsersList','No matching users','Search another name, phone, or account ID.');return}
 for(const u of filtered){
  const item=create('article','owner-record'),info=create('div','owner-record-body');
  info.append(create('h3','',u.display_name||'Account '+u.id.slice(0,8)));
  info.append(create('small','owner-muted',(u.role||'customer').toUpperCase()+' · '+dt(u.created_at)));
  info.append(create('p','owner-muted','Account ID: '+u.id.slice(0,8)+'…'+(u.phone?' · Phone: '+u.phone:'')));
  const permissions=create('div','owner-permissions');
  if(u.role==='owner'){
   permissions.append(create('span','owner-privileged','● Full platform Owner — protected'));
  }else{
   const existing=staffGrants.get(u.id)||{};
   const announcement=create('label','owner-checkbox');
   const a=create('input');a.type='checkbox';a.checked=!!existing.can_manage_announcements;
   announcement.append(a,create('span','','Can publish announcements'));
   const review=create('label','owner-checkbox');
   const c=create('input');c.type='checkbox';c.checked=!!existing.can_review_catalogue;
   review.append(c,create('span','','Can review products'));
   const save=button('Save permissions',async()=>{
    if(!confirm('Apply limited permissions to '+(u.display_name||u.id.slice(0,8))+'? No order/customer management rights are included.'))return;
    save.disabled=true;
    const {error}=await db().rpc('useme_owner_grant_staff',{p_user:u.id,p_announcements:a.checked,p_catalogue:c.checked});
    if(error){toast('Permission change failed: '+error.message,'error');save.disabled=false}
    else{toast('Permissions saved. Customer orders remain Owner-only.','success');await loadOwnerProfiles()}
   },'primary');
   permissions.append(announcement,review,save);
  }
  item.append(info,permissions);panel.append(item);
 }
}
async function loadOwnerAnnouncements(){
 const list=$('ownerAnnouncementsList');if(!list)return;
 const {data,error}=await db().from('useme_announcements').select('id,title,body,active,created_at').order('created_at',{ascending:false}).limit(75);
 if(error){msg('ownerAnnouncementsList','Announcements unavailable',error.message);return}
 announcements=data||[];
 list.replaceChildren();
 if(!announcements.length){msg('ownerAnnouncementsList','No announcements yet','Write an announcement and choose Publish to show it on public service pages.');return}
 for(const a of announcements){
  const entry=create('article','owner-record');const text=create('div','owner-record-body');
  text.append(create('h3','',a.title),create('small','owner-muted',(a.active?'PUBLISHED':'DRAFT')+' · '+dt(a.created_at)));
  text.append(create('p','',a.body));
  const actions=create('div','owner-actions');
  actions.append(button('Edit',()=>{ $('ownerAnnouncementTitle').value=a.title;$('ownerAnnouncementBody').value=a.body;$('ownerAnnouncementActive').checked=a.active;$('ownerAnnouncementId').value=a.id; $('ownerAnnouncementTitle').focus()}));
  actions.append(button(a.active?'Unpublish':'Publish',async()=>{
   if(!confirm((a.active?'Unpublish':'Publish')+' this announcement?'))return;
   await saveAnnouncement(a.id,a.title,a.body,!a.active);
  },a.active?'danger':'primary'));
  entry.append(text,actions);list.append(entry);
 }
}
async function saveAnnouncement(id,title,body,active){
 const {data,error}=await db().rpc('useme_save_announcement',{p_id:uuid(id)?id:null,p_title:title,p_body:body,p_active:active});
 if(error){toast('Announcement not saved: '+error.message,'error');return false}
 toast(active?'Announcement published.':'Announcement draft saved.','success');
 await loadOwnerAnnouncements();await window.usemeLoadPublicExperience();
 return true;
}
window.usemeOwnerSaveAnnouncement=async function(){
 const title=$('ownerAnnouncementTitle').value.trim(),body=$('ownerAnnouncementBody').value.trim(),id=$('ownerAnnouncementId').value;
 if(title.length<3||body.length<5){toast('Write a title and message first.','error');return}
 const ok=await saveAnnouncement(id,title,body,$('ownerAnnouncementActive').checked);
 if(ok){$('ownerAnnouncementId').value='';$('ownerAnnouncementTitle').value='';$('ownerAnnouncementBody').value='';$('ownerAnnouncementActive').checked=false}
};
window.usemeOwnerResetAnnouncement=()=>{for(const id of ['ownerAnnouncementId','ownerAnnouncementTitle','ownerAnnouncementBody'])$(id).value='';$('ownerAnnouncementActive').checked=false};
async function loadOwnerSettings(){
 const {data,error}=await db().from('useme_owner_settings')
  .select('min_delivery_lkr,reference_roundtrip_km,reference_delivery_lkr,marketplace_enabled,service_orders_enabled,owner_whatsapp,support_note,updated_at,bank_name,bank_account_name,bank_account_number,bank_branch,merchant_qr_url,bank_transfer_enabled,cod_enabled,payment_instructions').eq('id',1).single();
 if(error){toast('Settings unavailable: '+error.message,'error');return}
 const fields={ownerSettingMinimum:'min_delivery_lkr',ownerSettingReferenceKm:'reference_roundtrip_km',ownerSettingBaseFee:'reference_delivery_lkr',ownerSettingWhatsApp:'owner_whatsapp',ownerSettingSupport:'support_note'};
 for(const [id,key]of Object.entries(fields)){const x=$(id);if(x)x.value=data[key]}
 $('ownerSettingMarketplace').checked=data.marketplace_enabled;
 $('ownerSettingServices').checked=data.service_orders_enabled;
 const payFields={ownerPayBankName:'bank_name',ownerPayAccountName:'bank_account_name',ownerPayAccountNumber:'bank_account_number',ownerPayBranch:'bank_branch',ownerPayQrUrl:'merchant_qr_url',ownerPayInstructions:'payment_instructions'};for(const [id,key] of Object.entries(payFields)){const el=$(id);if(el)el.value=data[key]||''}const bt=$('ownerPayBankEnabled'),ct=$('ownerPayCodEnabled');if(bt)bt.checked=!!data.bank_transfer_enabled;if(ct)ct.checked=!!data.cod_enabled;const pu=$('ownerPayUpdated');if(pu)pu.textContent='Payment details loaded.';
 $('ownerSettingUpdated').textContent='Last updated '+dt(data.updated_at)+'. Changes affect new orders only.';
}
window.usemeOwnerSaveSettings=async function(){
 const data={
  min_delivery_lkr:Number($('ownerSettingMinimum').value),
  reference_roundtrip_km:Number($('ownerSettingReferenceKm').value),
  reference_delivery_lkr:Number($('ownerSettingBaseFee').value),
  owner_whatsapp:$('ownerSettingWhatsApp').value.trim().replace(/\D/g,''),
  support_note:$('ownerSettingSupport').value.trim(),
  marketplace_enabled:$('ownerSettingMarketplace').checked,
  service_orders_enabled:$('ownerSettingServices').checked
 };
 if(!Number.isFinite(data.min_delivery_lkr)||!Number.isFinite(data.reference_delivery_lkr)||
  !Number.isFinite(data.reference_roundtrip_km)||data.min_delivery_lkr<250||
  data.min_delivery_lkr>10000||data.reference_delivery_lkr<data.min_delivery_lkr||
  data.reference_delivery_lkr>100000||data.reference_roundtrip_km<1||data.reference_roundtrip_km>500||
  !/^94[0-9]{9}$/.test(data.owner_whatsapp)||data.support_note.length<5){
  toast('Please correct the minimum fee, reference rate, WhatsApp number or note.','error');return
 }
 if((!data.marketplace_enabled||!data.service_orders_enabled)&&
 !confirm('You are disabling new customer orders for one or more services. Existing orders stay unchanged. Continue?'))return;
 const {error}=await db().rpc('useme_owner_save_settings',{p:data});
 if(error){toast('Settings not saved: '+error.message,'error');return}
 toast('Owner settings saved in Supabase. New checkout requests use the updated fees and switches.','success');
 await Promise.allSettled([loadOwnerSettings(),window.usemeLoadPublicExperience(),loadOwnerAudit()]);
};

window.usemeOwnerSavePaymentSettings=async function(){const p={bank_name:$('ownerPayBankName').value.trim(),bank_account_name:$('ownerPayAccountName').value.trim(),bank_account_number:$('ownerPayAccountNumber').value.trim(),bank_branch:$('ownerPayBranch').value.trim(),merchant_qr_url:$('ownerPayQrUrl').value.trim(),bank_transfer_enabled:$('ownerPayBankEnabled').checked,cod_enabled:$('ownerPayCodEnabled').checked,payment_instructions:$('ownerPayInstructions').value.trim()};if(p.bank_transfer_enabled&&(!p.bank_name||!p.bank_account_name||!p.bank_account_number)){toast('Enter bank, account holder and account number before enabling transfers.','error');return}if(p.merchant_qr_url&&!p.merchant_qr_url.startsWith('https://')){toast('QR image must use a secure https URL.','error');return}const {error}=await db().rpc('useme_owner_save_payment_settings',{p});if(error){toast('Payment settings not saved: '+error.message,'error');return}toast('Bank and payment settings saved.','success');await loadOwnerSettings();};
async function loadOwnerAudit(){
 const node=$('ownerAuditList');if(!node)return;
 const {data,error}=await db().from('useme_owner_audit')
  .select('id,actor_id,action,target_kind,target_id,meta,happened_at')
  .order('happened_at',{ascending:false}).limit(75);
 if(error){msg('ownerAuditList','Audit history unavailable',error.message);return}
 node.replaceChildren();
 if(!data?.length){msg('ownerAuditList','No recorded actions','New Settings, Product Review, Shop Status and Permission changes are logged from now on.');return}
 for(const a of data){
  const row=create('article','owner-audit-record');
  const headline=create('div','owner-audit-main');headline.append(create('strong','',a.action),create('small','',dt(a.happened_at)));
  row.append(headline,create('p','owner-muted',(a.target_kind||'Record')+' · '+String(a.target_id||'—').slice(0,40)+' · actor '+String(a.actor_id||'System').slice(0,8)));
  node.append(row);
 }
}
async function refreshSection(tab){
 if(userRole!=='owner')return;
 const load={overview:loadOwnerOverview,orders:()=>window.loadManagedOrders?.(),shops:loadOwnerShops,catalogue:loadOwnerCatalogue,users:()=>window.usemeV4UsersLoad?window.usemeV4UsersLoad():loadOwnerProfiles(),
  announcements:loadOwnerAnnouncements,settings:loadOwnerSettings,audit:loadOwnerAudit};
 if(load[tab])try{await load[tab]()}catch(e){toast('Section temporarily unavailable: '+normalizeError(e),'error')}
}
window.usemeOwnerOpen=async function(){
 const gate=$('ownerAccessGate'),panel=$('ownerControlPanel');
 if(!gate||!panel||!db())return;
 if(ownerLoading)return;
 ownerLoading=true;
 try{
  const info=await roleInfo();userRole=info.role;lastUser=info.user;
  gate.classList.toggle('hidden',info.role==='owner');
  panel.classList.toggle('hidden',info.role!=='owner');


  if(info.role==='owner'){
   const name=$('ownerGreeting');
   if(name)name.textContent='Private Owner Control · authenticated';
   const deepOrder=new URLSearchParams(location.search).get('order');
   const ownerTabByPath={'/owner':'overview','/owner/overview':'overview','/owner/orders':'orders','/owner/shops':'shops','/owner/products':'catalogue','/owner/team':'users','/owner/announcements':'announcements','/owner/promotions':'promotions','/owner/finance':'finance','/owner/b2b':'b2b-v8','/owner/delivery':'delivery-v8','/owner/settings':'settings','/owner/security':'audit','/owner/reports':'reports'};
   currentTab=ownerTabByPath[location.pathname]||'overview';
   if(deepOrder&&/^[0-9a-f-]{36}$/i.test(deepOrder))currentTab='orders';
   setTab(currentTab);const ownerTitles={'overview':'Business Overview','orders':'Order Management','shops':'Shop Management','catalogue':'Product Catalogue','users':'Team & Permissions','announcements':'Announcements','promotions':'Promotions & Campaigns','finance':'Finance & Accounts','b2b-v8':'B2B Requests','delivery-v8':'Delivery Operations','settings':'Business Settings','audit':'Security & Audit','reports':'Reports & Analytics'};document.title=(ownerTitles[currentTab]||'Business Overview')+' | USE ME Owner';const ownerCanonical=location.origin+location.pathname;const canonical=document.querySelector('link[rel=\"canonical\"]');if(canonical)canonical.href=ownerCanonical;const og=document.querySelector('meta[property=\"og:url\"]');if(og)og.content=ownerCanonical;await refreshSection(currentTab);
   if(deepOrder&&/^[0-9a-f-]{36}$/i.test(deepOrder))$('usemeOwner_'+deepOrder)?.scrollIntoView({behavior:'smooth',block:'center'});
  }else if(!info.user){
   msg('ownerAccessGate','Owner login required','Please sign in to your verified USE ME Owner account in Profile before opening this control center.');
  }else{
   msg('ownerAccessGate','Private area','This account has no full platform Owner permissions. Shop partners may only manage their listings.');
  }
 }catch(e){msg('ownerAccessGate','Authorization check unavailable','Try again after signing in. No private data is displayed.')}
 finally{ownerLoading=false}
};
window.usemeOwnerReload=()=>refreshSection(currentTab);
window.usemeOwnerExportOrders=async function(){
 const info=await roleInfo();if(info.role!=='owner'){toast('Owner access required','error');return}
 if(!confirm('Download a private CSV containing customer addresses and phone numbers? Store it securely and do not share publicly.'))return;
 const {data,error}=await db().from('orders')
  .select('id,service_type,status,recipient_name,recipient_phone,delivery_address,items_subtotal_lkr,delivery_fee_lkr,final_items_subtotal_lkr,final_delivery_fee_lkr,created_at')
  .order('created_at',{ascending:false}).limit(500);
 if(error){toast(error.message,'error');return}
 const names=['id','service_type','status','recipient_name','recipient_phone','delivery_address','items_subtotal_lkr','delivery_fee_lkr','final_items_subtotal_lkr','final_delivery_fee_lkr','created_at'];
 const csv=v=>{
  let str=String(v??'');
  if(/^[=+\-@\t\r]/.test(str))str="'"+str;
  return '"'+str.replace(/"/g,'""')+'"';
 };
 const rows=[names.map(csv).join(','),...(data||[]).map(x=>names.map(k=>csv(x[k])).join(','))].join('\r\n');
 const file=new Blob([String.fromCharCode(0xfeff)+rows],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(file),anchor=document.createElement('a');
 anchor.href=url;anchor.download='useme-private-orders-'+new Date().toISOString().slice(0,10)+'.csv';
 anchor.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 toast('Private CSV prepared. Up to 500 recent order records; not a financial statement.','success');
};
function renderPublicAnnouncements(data){
 const visible=(data||[]).filter(x=>x.active).slice(0,4);
 for(const page of ['home','buy','offers','placeorder','send']){
  const section=$(page);if(!section)continue;
  let box=section.querySelector('[data-public-owner-announcements]');
  if(!box){
   box=create('div','owner-public-announcements');box.dataset.publicOwnerAnnouncements='true';
   const stage=section.querySelector('.v3-page-stage');
   const realProducts=page==='buy'?section.querySelector('#liveProducts'):null;
   if(realProducts)realProducts.insertAdjacentElement('afterend',box);
   else if(stage)stage.insertAdjacentElement('afterend',box);
   else section.append(box);
  }
  box.replaceChildren();
  for(const a of visible){
   const item=create('article','owner-public-notice');
   item.append(create('strong','','📢 '+a.title),create('p','',a.body));
   box.append(item);
  }
  box.classList.toggle('hidden',!visible.length);
 }
}
window.usemeLoadPublicExperience=async function(){
 if(!db())return;
 const [c,a]=await Promise.allSettled([
  db().rpc('useme_public_config'),
  db().from('useme_announcements').select('title,body,active').eq('active',true).order('created_at',{ascending:false}).limit(3)
 ]);
 if(c.status==='fulfilled'&&!c.value.error&&c.value.data){
  publicData={...defaults,...c.value.data};window.usemePublicSettings=publicData;
  const support=$('ownerPublicOrderingNotice');
  if(support)support.textContent=publicData.support_note;
  if(typeof renderLiveCart==='function')renderLiveCart();
  if(typeof calcFare==='function')calcFare();
  if(typeof updateServiceFee==='function')updateServiceFee();
 }
 if(a.status==='fulfilled'&&!a.value.error)renderPublicAnnouncements(a.value.data);
};
function syncWorkspaceMenuLabel(){
 const label=$('usemeWorkspaceMenuLabel');if(!label)return;
 label.hidden=!['teamMenuAccess','ownerMenuAccess'].some(id=>{const node=$(id);return node&&!node.classList.contains('hidden')});
}
function init(){
 const section=$('ownerControlPanel');if(!section)return;
 document.querySelectorAll('#ownerControlPanel [data-owner-tab]').forEach(b=>b.onclick=()=>window.usemeOwnerTab(b.dataset.ownerTab));
 $('ownerShopFilter')?.addEventListener('change',loadOwnerShops);
 $('ownerProductFilter')?.addEventListener('input',()=>{if(userRole!=='owner')return;if(catalogueSearchTimer)clearTimeout(catalogueSearchTimer);catalogueSearchTimer=setTimeout(()=>{cataloguePage=0;loadOwnerCatalogue()},300)});
 $('ownerCatalogPrev')?.addEventListener('click',()=>{if(cataloguePage>0){cataloguePage--;loadOwnerCatalogue()}});
 $('ownerCatalogNext')?.addEventListener('click',()=>{if((cataloguePage+1)*cataloguePageSize<catalogueTotal){cataloguePage++;loadOwnerCatalogue()}});
 $('ownerUserSearch')?.addEventListener('input',()=>{if(userRole==='owner')renderProfiles()});
 window.usemeLoadPublicExperience().catch(()=>{});
 if(location.pathname==='/owner')window.usemeOwnerOpen();
 roleInfo().then(r=>{
  $('ownerMenuAccess')?.classList.toggle('hidden',r.role!=='owner');
  syncWorkspaceMenuLabel();
 }).catch(()=>{});
 db()?.auth.onAuthStateChange(()=>{
  setTimeout(()=>{
   roleInfo().then(r=>{
    $('ownerMenuAccess')?.classList.toggle('hidden',r.role!=='owner');
    syncWorkspaceMenuLabel();
   }).catch(()=>{});
   if(location.pathname==='/owner')window.usemeOwnerOpen();
  },0);
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();