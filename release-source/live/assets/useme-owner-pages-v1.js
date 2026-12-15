/* USE ME Owner Pages V1 — route-aware page shell, existing secure loaders retained */
(function(){
'use strict';
const root=()=>document.getElementById('ownerControlPanel');
const route={
 overview:{path:'/owner',title:'Owner Dashboard',tab:'overview'},
 orders:{path:'/owner/orders',title:'Orders Management',tab:'orders'},
 shops:{path:'/owner/shops',title:'Shop Management',tab:'shops'},
 catalogue:{path:'/owner/products',title:'Product Catalogue',tab:'catalogue'},
 users:{path:'/owner/team',title:'Users & Staff',tab:'users'},
 announcements:{path:'/owner/announcements',title:'Announcements',tab:'announcements'},
 promotions:{path:'/owner/promotions',title:'Marketing & Promotions',tab:'promotions'},
 finance:{path:'/owner/finance',title:'Finance & Accounts',tab:'finance'},
 'b2b-v8':{path:'/owner/b2b',title:'B2B Management',tab:'b2b-v8'},
 'delivery-v8':{path:'/owner/delivery',title:'Delivery Operations',tab:'delivery-v8'},
 settings:{path:'/owner/settings',title:'Business Settings',tab:'settings'},
 audit:{path:'/owner/security',title:'Security & Audit',tab:'audit'},
 reports:{path:'/owner/reports',title:'Reports & Analytics',tab:'reports'}
};
let nativeTabClick=false;
const modules=[
 ['orders','📦','Orders Management','Review, accept and track customer orders.'],
 ['shops','🏪','Shop Management','Approve partners and manage shop status.'],
 ['catalogue','🛍️','Product Catalogue','Review listings, prices and stock.'],
 ['users','👥','Users & Staff','Manage staff roles and scoped permissions.'],
 ['finance','💰','Finance & Accounts','Review recorded payments and finances.'],
 ['delivery-v8','🛵','Delivery Operations','Manage delivery workflow and OTP controls.'],
 ['b2b-v8','🏭','B2B Management','Handle business-to-business requests.'],
 ['reports','📈','Reports & Analytics','Explore business performance reports.'],
 ['promotions','🎟️','Marketing & Promotions','Manage campaigns, ads and offers.'],
 ['announcements','📢','Announcements','Publish official customer updates.'],
 ['audit','🛡️','Security & Audit','Review security events and access history.'],
 ['settings','⚙️','Business Settings','Configure service and payment settings.']
];
function activeTab(){const path=location.pathname;if(path==='/owner/overview')return 'overview';return Object.keys(route).find(k=>route[k].path===path)||null}
function isOwnerRoute(){return activeTab()!==null}
function notifyTab(tab){
 if(nativeTabClick||!['promotions','b2b-v8','delivery-v8'].includes(tab))return;
 const panel=root();if(!panel)return;
 const button=[...panel.querySelectorAll('[data-owner-tab]')].find(x=>x.dataset.ownerTab===tab);if(!button)return;
 const handler=button.onclick;button.onclick=null;
 try{button.dispatchEvent(new Event('click',{bubbles:true,cancelable:true}))}finally{button.onclick=handler}
}
function ensureShell(){
 const panel=root();if(!panel||document.getElementById('ownerPageNav'))return;
 const nav=document.createElement('div');nav.id='ownerPageNav';nav.hidden=true;
 nav.innerHTML='<div class="owner-page-crumb"><span>USE ME</span><span aria-hidden="true">/</span><strong id="ownerPageCurrent">Owner Dashboard</strong></div><button class="owner-page-home" type="button" data-owner-home>← Dashboard Home</button>';
 const toast=document.getElementById('usemeOwnerToast');
 if(toast)toast.insertAdjacentElement('afterend',nav);else panel.prepend(nav);
 const strip=panel.querySelector('.owner-tab-strip');
 if(strip&&!strip.querySelector('.owner-nav-brand')){
  const brand=document.createElement('div');brand.className='owner-nav-brand';
  brand.innerHTML='<span class="owner-nav-mark">U</span><span><strong>USE ME</strong><small>OWNER WORKSPACE</small></span>';
  strip.prepend(brand);
  const addLabel=(tab,label)=>{const button=strip.querySelector('[data-owner-tab="'+tab+'"]');if(!button)return;const el=document.createElement('div');el.className='owner-nav-label';el.textContent=label;button.before(el)};
  addLabel('overview','DASHBOARD');
  addLabel('orders','OPERATIONS');
  addLabel('shops','MARKETPLACE');
  addLabel('promotions','GROWTH & CONTENT');
  addLabel('finance','FINANCE & LOGISTICS');
  addLabel('settings','SYSTEM');
 }
 const overview=panel.querySelector('[data-owner-content="overview"]');
 if(overview&&!overview.querySelector('.owner-module-grid')){
  const section=document.createElement('section');section.className='owner-module-launcher';section.innerHTML='<div class="owner-module-heading"><div><h2>Workspace Modules</h2><p>Choose a module to open its dedicated Owner workspace.</p></div></div><div class="owner-module-grid"></div>';
  const grid=section.querySelector('.owner-module-grid');
  modules.forEach(([key,icon,title,desc])=>{
   const card=document.createElement('button');card.type='button';card.className='owner-module-card';card.dataset.ownerOpen=key;
   const ic=document.createElement('span');ic.className='owner-module-icon';ic.textContent=icon;
   const name=document.createElement('strong');name.textContent=title;
   const detail=document.createElement('small');detail.textContent=desc;
   const open=document.createElement('span');open.className='owner-module-open';open.textContent='Open module →';
   card.append(ic,name,detail,open);grid.append(card);
  });
  overview.append(section);
 }
}
function syncView(){
 const panel=root();if(!panel)return;
 const key=activeTab();if(!key)return;
 const info=route[key];
 panel.querySelectorAll('[data-owner-content]').forEach(section=>{
  const show=section.dataset.ownerContent===info.tab;
  section.classList.toggle('hidden',!show);section.hidden=!show;
 });
 panel.querySelectorAll('[data-owner-tab]').forEach(button=>{
  const selected=button.dataset.ownerTab===info.tab;
  button.classList.toggle('selected',selected);button.setAttribute('aria-selected',String(selected));if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
 });
 const nav=document.getElementById('ownerPageNav');
 if(nav){nav.hidden=false;const label=document.getElementById('ownerPageCurrent');if(label)label.textContent=info.title;
  const back=nav.querySelector('[data-owner-home]');if(back)back.hidden=key==='overview';
 }
 document.title=info.title+' | USE ME Owner';
 const canonical=document.querySelector('link[rel="canonical"]');if(canonical)canonical.href=location.origin+info.path;
 const og=document.querySelector('meta[property="og:url"]');if(og)og.content=location.origin+info.path;
}
function go(key){
 if(!route[key])return;
 const info=route[key];
 const before=location.pathname,original=window.__usemeOwnerTabV1;
 if(original)original(info.tab);
 if(location.pathname!==info.path){
  if(location.pathname===before)history.pushState({useme:'owner',tab:info.tab},'',info.path);
  else history.replaceState({useme:'owner',tab:info.tab},'',info.path);
 }
 syncView();notifyTab(info.tab);window.scrollTo({top:0,behavior:'auto'});
}
function install(){
 ensureShell();
 const panel=root();if(!panel)return;
 panel.addEventListener('click',event=>{
  if(event.target.closest('[data-owner-tab]')){nativeTabClick=true;queueMicrotask(()=>{nativeTabClick=false})}
 },true);
 if(!window.__usemeOwnerTabV1&&typeof window.usemeOwnerTab==='function')window.__usemeOwnerTabV1=window.usemeOwnerTab;
 window.usemeOwnerTab=function(tab){const key=Object.keys(route).find(k=>route[k].tab===tab)||tab;go(key)};
 panel.addEventListener('click',event=>{
  const card=event.target.closest('[data-owner-open]');
  if(card){go(card.dataset.ownerOpen);return}
  if(event.target.closest('[data-owner-home]'))go('overview');
 });
 window.addEventListener('popstate',()=>{
  if(!isOwnerRoute())return;
  if(typeof window.usemeOwnerOpen==='function')window.usemeOwnerOpen();
  else{syncView();notifyTab(activeTab())}
 });
 const originalOpen=window.usemeOwnerOpen;
 if(originalOpen&&!originalOpen.__ownerPagesWrapped){
  const wrapped=async function(){const result=await originalOpen.apply(this,arguments);if(isOwnerRoute()){ensureShell();const panel=root();if(panel&&!panel.classList.contains('hidden')){syncView();notifyTab(activeTab())}}return result};
  wrapped.__ownerPagesWrapped=true;window.usemeOwnerOpen=wrapped;
 }
 if(isOwnerRoute()&&typeof window.usemeOwnerOpen==='function'){
  window.usemeOwnerOpen();
 }else if(document.getElementById('ownerControlPanel')&&!document.getElementById('ownerAccessGate')?.classList.contains('hidden')){syncView()}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();