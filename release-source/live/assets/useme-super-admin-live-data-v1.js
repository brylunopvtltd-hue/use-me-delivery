/* USE ME EXECUTIVE COMMAND CENTER V2 — real owner-only data, automatic sync, no demo metrics. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const node=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=String(txt);return e};
const fmt=n=>'LKR '+Number(n||0).toLocaleString('en-LK',{maximumFractionDigits:0});
const dayKey=d=>{const x=new Date(d);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const dayLabel=d=>new Date(d+'T12:00:00').toLocaleDateString('en-LK',{day:'numeric',month:'short'});
const statusText=s=>String(s||'unknown').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const valid=(a,b)=>Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a))<=90&&Math.abs(Number(b))<=180&&(Number(a)!==0||Number(b)!==0);
const db=()=>{try{return typeof usemeDb!=='undefined'&&usemeDb?usemeDb:window.usemeDb||null}catch(_){return window.usemeDb||null}};
let busy=false,lastFull=0,lastFast=0,lastSeenOrder='',rangeDays=7,interval=null,observer=null,realtimeChannel=null,realtimeConnecting=false,lastRealtimeAttempt=0,realtimeDebounce=null;
let state={orders:[],paidOrders:[],paidUnavailable:false,paidRangeLimited:false,counts:{},dispatch:[],dispatchUnavailable:false,shopPins:0,shopPinsUnavailable:false,paidValue:0,paidRows:0,rangeLimited:false,updatedAt:null};
function countQuery(client,table,filter){let q=client.from(table).select('id',{count:'exact',head:true});if(filter)q=filter(q);return q.then(r=>r.error?null:r.count).catch(()=>null)}
function setSync(label,kind){const el=$('usemeExecSync');if(!el)return;el.className='useme-exec-sync '+(kind||'');el.replaceChildren(node('i',''),node('span','',label))}
function makeKpi(label,value,note,kind){const e=node('article','useme-exec-kpi '+(kind||''));e.append(node('small','',label),node('strong','',value===null||value===undefined?'—':value),node('span','',note));return e}
function makePanel(title,subtitle){const p=node('section','useme-exec-panel');const h=node('div','useme-exec-panel-head');h.append(node('div','',title));if(subtitle)h.append(node('small','',subtitle));p.append(h);return p}
function svgEl(name,attrs){const e=document.createElementNS('http://www.w3.org/2000/svg',name);Object.entries(attrs||{}).forEach(([k,v])=>e.setAttribute(k,String(v)));return e}
function ensure(){
 const root=document.querySelector('#owner [data-owner-content="overview"]');if(!root)return null;
 const legacy=$('ownerMetricGrid'),meta=$('ownerOverviewMeta');
 if(legacy)legacy.hidden=true;if(meta)meta.hidden=true;
 let wrap=$('usemeExecutiveCommand');if(wrap)return wrap;
 wrap=node('div','useme-exec');wrap.id='usemeExecutiveCommand';
 const head=node('div','useme-exec-head');
 const brand=node('div','useme-exec-brand');brand.append(node('span','useme-exec-eyebrow','USE ME · EXECUTIVE COMMAND CENTER'),node('h2','','Business at a glance'),node('p','','Verified operational metrics from your live USE ME database.'));
 const controls=node('div','useme-exec-controls');
 const sync=node('div','useme-exec-sync');sync.id='usemeExecSync';sync.append(node('i',''),node('span','','Connecting…'));
 const range=node('div','useme-exec-range');range.setAttribute('role','group');range.setAttribute('aria-label','Analytics date range');
 [[7,'7 days'],[30,'30 days'],[90,'90 days']].forEach(([n,label])=>{const b=node('button','',label);b.type='button';b.dataset.days=String(n);b.setAttribute('aria-pressed',String(n===rangeDays));b.addEventListener('click',()=>{rangeDays=n;range.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(Number(x.dataset.days)===n)));fullLoad(true)});range.append(b)});
 const refresh=node('button','useme-exec-refresh','↻ Sync now');refresh.type='button';refresh.addEventListener('click',()=>fullLoad(true));
 controls.append(sync,range,refresh);head.append(brand,controls);
 const stamp=node('p','useme-exec-stamp','');stamp.id='usemeExecStamp';
 const kpis=node('div','useme-exec-kpis');kpis.id='usemeExecKpis';
 const mid=node('div','useme-exec-mid');
 const orders=makePanel('Order activity','Daily orders created in selected period');orders.id='usemeExecOrdersPanel';const ordersChart=node('div','useme-exec-chart');ordersChart.id='usemeExecOrdersChart';orders.append(ordersChart);
 const paid=makePanel('Confirmed paid order value','Only orders marked paid · LKR');paid.id='usemeExecPaidPanel';const paidChart=node('div','useme-exec-chart');paidChart.id='usemeExecPaidChart';paid.append(paidChart);mid.append(orders,paid);
 const lower=node('div','useme-exec-lower');
 const pipeline=makePanel('Order pipeline','Current order status distribution');const pipelineBody=node('div','useme-exec-pipeline');pipelineBody.id='usemeExecPipeline';pipeline.append(pipelineBody);
 const dispatch=makePanel('Dispatch readiness','Saved GPS coverage · not live rider tracking');const dispatchBody=node('div','useme-exec-dispatch');dispatchBody.id='usemeExecDispatch';dispatch.append(dispatchBody);
 const activity=makePanel('Latest order activity','Most recent records');const activityBody=node('div','useme-exec-activity');activityBody.id='usemeExecActivity';activity.append(activityBody);
 lower.append(pipeline,dispatch,activity);
 const alerts=makePanel('Operational attention','Items that may need an Owner action');const alertBody=node('div','useme-exec-alerts');alertBody.id='usemeExecAlerts';alerts.append(alertBody);
 const actions=makePanel('Quick actions','Jump directly to the relevant workspace');const actionGrid=node('div','useme-exec-actions');
 [['📦','Review new orders','orders'],['🏪','Shop partners','shops'],['🛍️','Product catalogue','catalogue'],['💰','Finance & payments','finance'],['🗺️','Dispatch map','/owner/map'],['🛡️','Security & audit','audit'],['📈','Reports & analytics','reports'],['⚙️','Business settings','settings']].forEach(([ic,label,dest])=>{const b=node('button','useme-exec-action');b.type='button';b.append(node('span','',ic),node('b','',label),node('i','','↗'));b.addEventListener('click',()=>dest.startsWith('/')?location.href=dest:window.usemeOwnerTab?.(dest));actionGrid.append(b)});
 actions.append(actionGrid);
 wrap.append(head,stamp,kpis,mid,lower,alerts,actions);
 if(meta)meta.insertAdjacentElement('afterend',wrap);else root.append(wrap);
 return wrap
}
function drawBars(targetId,rows,key,color,aria){
 const box=$(targetId);if(!box)return;box.replaceChildren();
 if(!rows.length){box.append(node('p','useme-exec-empty','No records in this period yet.'));return}
 const width=900,height=230,left=35,right=20,base=178,top=24,slot=(width-left-right)/rows.length,bar=Math.max(4,slot*.58),max=Math.max(1,...rows.map(x=>Number(x[key])||0));
 const svg=svgEl('svg',{viewBox:'0 0 '+width+' '+height,role:'img','aria-label':aria});
 svg.append(svgEl('line',{x1:left,x2:width-right,y1:base,y2:base,class:'useme-exec-axis'}));
 rows.forEach((r,i)=>{const v=Number(r[key])||0,h=v?Math.max(3,(v/max)*(base-top)):2,x=left+i*slot+(slot-bar)/2,y=base-h;svg.append(svgEl('rect',{x,y,width:bar,height:h,rx:Math.min(7,bar/3),fill:color,opacity:v?'.95':'.18'}));if(rows.length<=14||i%Math.ceil(rows.length/10)===0||i===rows.length-1){const t=svgEl('text',{x:x+bar/2,y:199,'text-anchor':'middle',class:'useme-exec-axis-label'});t.textContent=r.label;svg.append(t)}if(v&&rows.length<=14){const t=svgEl('text',{x:x+bar/2,y:Math.max(15,y-7),'text-anchor':'middle',class:'useme-exec-value-label'});t.textContent=key==='value'?Math.round(v).toLocaleString('en-LK'):String(v);svg.append(t)}});box.append(svg);
 const total=rows.reduce((s,r)=>s+(Number(r[key])||0),0),limited=key==='value'?state.paidRangeLimited:state.rangeLimited;box.append(node('p','useme-exec-chart-note','Total in chart: '+(key==='value'?fmt(total):total.toLocaleString('en-LK'))+(limited?' · chart sample reached 1,500-row limit':'')))
}
function drawPipeline(orders){
 const box=$('usemeExecPipeline');if(!box)return;box.replaceChildren();
 const stages=[['Pending','pending'],['Accepted','accepted'],['Preparing','preparing'],['Ready','ready'],['Out for delivery','out_for_delivery'],['Delivered','delivered'],['Cancelled','cancelled']];
 const counts=new Map(stages.map(x=>[x[1],0]));orders.forEach(o=>counts.set(o.status,(counts.get(o.status)||0)+1));
 const total=orders.length||0;
 stages.forEach(([label,key])=>{const row=node('div','useme-exec-stage');const top=node('div','useme-exec-stage-top');top.append(node('span','',label),node('b','',counts.get(key)||0));const track=node('div','useme-exec-track');const fill=node('i','');fill.style.width=(total?Math.min(100,(counts.get(key)||0)/total*100):0)+'%';fill.dataset.stage=key;track.append(fill);row.append(top,track);box.append(row)});
 box.append(node('p','useme-exec-chart-note','Pipeline uses orders loaded for the selected period; total order KPI uses an exact database count.'))
}
function drawDispatch(){
 const box=$('usemeExecDispatch');if(!box)return;box.replaceChildren();
 const active=state.dispatch;const withPin=active.filter(o=>valid(o.delivery_latitude,o.delivery_longitude)).length;
 const stats=[[state.dispatchUnavailable?'—':active.length,'Active orders sampled'],[state.dispatchUnavailable?'—':withPin,'Customer GPS pins'],[state.shopPinsUnavailable?'—':state.shopPins,'Shop pickup GPS pins'],[state.dispatchUnavailable?'—':Math.max(0,active.length-withPin),'Active orders missing GPS']];
 const grid=node('div','useme-exec-dispatch-grid');stats.forEach(([v,l])=>{const c=node('div','useme-exec-dispatch-stat');c.append(node('b','',v),node('small','',l));grid.append(c)});box.append(grid);
 const a=node('a','useme-exec-map-link','Open private dispatch map ↗');a.href='/owner/map';box.append(a,node('p','useme-exec-chart-note','GPS coverage only. USE ME does not claim live rider GPS tracking unless a rider tracking session is actually active.'))
}
function drawActivity(rows){
 const box=$('usemeExecActivity');if(!box)return;box.replaceChildren();
 if(!rows.length){box.append(node('p','useme-exec-empty','No orders have been recorded in this period.'));return}
 rows.slice(0,8).forEach(o=>{const r=node('div','useme-exec-activity-row');const info=node('div','');info.append(node('b','','#'+String(o.id).slice(0,8)+' · '+(o.service_type||'Order')),node('small','',new Date(o.created_at).toLocaleString('en-LK')));r.append(info,node('span','useme-exec-status',statusText(o.status)));box.append(r)})
}
function drawAlerts(){
 const box=$('usemeExecAlerts');if(!box)return;box.replaceChildren();
 const c=state.counts;
 const items=[
  [c.pending,'Pending orders','Review customer orders awaiting action','warning','orders'],
  [c.lowStock,'Low-stock products','Active products with 1–5 units','warning','catalogue'],
  [c.outOfStock,'Out-of-stock products','Active products with zero stock','danger','catalogue'],
  [state.dispatchUnavailable?null:state.dispatch.filter(o=>!valid(o.delivery_latitude,o.delivery_longitude)).length,'Active orders missing GPS','Confirm delivery location before dispatch','warning','orders'],
  [c.unread,'Unread notifications','In-app notifications awaiting review','info','orders']
 ];
 items.forEach(([n,title,desc,kind,tab])=>{const a=node('button','useme-exec-alert '+kind);a.type='button';a.addEventListener('click',()=>window.usemeOwnerTab?.(tab));const count=node('strong','',n===null||n===undefined?'—':n);a.append(count,node('span','',title),node('small','',desc));box.append(a)});
 if(items.every(x=>x[0]===0))box.append(node('p','useme-exec-empty','No outstanding operational alerts were found in the checked data.'))
}
function renderKpis(){
 const box=$('usemeExecKpis');if(!box)return;box.replaceChildren();const c=state.counts;
 [
  ['Orders today',c.today,'Exact count · Sri Lanka local day',''],
  ['Pending review',c.pending,'Awaiting Owner action','warning'],
  ['Active orders',c.active,'Not delivered or cancelled',''],
  ['Total orders',c.total,'All records · exact count',''],
  ['Paid orders',c.paid,'Payment status = paid','money'],
  ['Paid order value',state.paidValue===null?'Unavailable':fmt(state.paidValue),'Selected period · loaded paid records only','money'],
  ['Approved shops',c.shops,'Approved marketplace partners',''],
  ['Active products',c.products,'Published listings',''],
  ['Customer accounts',c.customers,'Registered profiles',''],
  ['Low stock',c.lowStock,'1–5 units remaining','warning'],
  ['Out of stock',c.outOfStock,'Zero stock · active listings','danger'],
  ['Unread alerts',c.unread,'Unread in-app notifications','']
 ].forEach(x=>box.append(makeKpi(...x)))
}
function renderCharts(){
 const days=[];const start=new Date();start.setHours(0,0,0,0);start.setDate(start.getDate()-(rangeDays-1));
 for(let i=0;i<rangeDays;i++){const d=new Date(start);d.setDate(start.getDate()+i);const key=dayKey(d);days.push({key,label:rangeDays>30?(i%7===0?dayLabel(key):''):dayLabel(key),count:0,value:0})}
 const map=new Map(days.map(x=>[x.key,x]));state.orders.forEach(o=>{const d=map.get(dayKey(o.created_at));if(d)d.count++});state.paidOrders.forEach(o=>{const d=map.get(dayKey(o.payment_verified_at));if(!d)return;d.value+=Number(o.final_items_subtotal_lkr??o.items_subtotal_lkr??0)+Number(o.final_delivery_fee_lkr??o.delivery_fee_lkr??0)});
 drawBars('usemeExecOrdersChart',days,'count','#27dc7b','Orders created per day in selected period');
 drawBars('usemeExecPaidChart',days,'value','#b7ed69','Paid order value by payment verification date in Sri Lankan rupees')
}
function renderAll(){
 renderKpis();renderCharts();drawPipeline(state.orders);drawDispatch();drawActivity(state.orders);drawAlerts();
 const stamp=$('usemeExecStamp');if(stamp&&state.updatedAt)stamp.textContent='Last full sync: '+new Date(state.updatedAt).toLocaleString('en-LK')+' · New orders/pending every 15s · Full metrics every 60s.';
}
function localStart(days){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(days-1));return d.toISOString()}
async function ownerClient(){
 const c=db();if(!c)throw new Error('Database connection unavailable');
 const auth=await c.auth.getUser();if(auth.error||!auth.data?.user)throw new Error('Owner sign-in required');
 const role=await c.rpc('my_useme_role');if(role.error||role.data!=='owner')throw new Error('Verified Owner permission required');
 return c
}
async function fullLoad(force){
 if(busy)return;const root=ensure();const overview=document.querySelector('#owner [data-owner-content="overview"]');if(!root||!overview||overview.classList.contains('hidden')||!document.querySelector('#owner')?.classList.contains('active')||document.visibilityState==='hidden')return;
 busy=true;const btn=root.querySelector('.useme-exec-refresh');if(btn){btn.disabled=true;btn.textContent='Syncing…'}setSync('Verifying Owner access and syncing…','loading');
 try{
  const c=await ownerClient(),since=localStart(rangeDays),today=localStart(1);
  const [ordersRes,paidRes,dispatchRes,shopPinsRes,total,todayCount,pending,active,delivered,paid,shops,products,customers,lowStock,outStock,unread]=await Promise.all([
   c.from('orders').select('id,service_type,status,created_at,delivery_latitude,delivery_longitude,shop_id,payment_status,final_items_subtotal_lkr,final_delivery_fee_lkr,items_subtotal_lkr,delivery_fee_lkr').gte('created_at',since).order('created_at',{ascending:false}).limit(1500),
   c.from('orders').select('id,payment_verified_at,final_items_subtotal_lkr,final_delivery_fee_lkr,items_subtotal_lkr,delivery_fee_lkr').eq('payment_status','paid').gte('payment_verified_at',since).order('payment_verified_at',{ascending:false}).limit(1500),
   c.from('orders').select('id,status,delivery_latitude,delivery_longitude').not('status','in','(cancelled,delivered)').order('created_at',{ascending:false}).limit(500),
   c.from('shop_pickup_details').select('shop_id,latitude,longitude').limit(500),
   countQuery(c,'orders'),
   countQuery(c,'orders',q=>q.gte('created_at',today)),
   countQuery(c,'orders',q=>q.eq('status','pending')),
   countQuery(c,'orders',q=>q.not('status','in','(cancelled,delivered)')),
   countQuery(c,'orders',q=>q.eq('status','delivered')),
   countQuery(c,'orders',q=>q.eq('payment_status','paid')),
   countQuery(c,'shops',q=>q.eq('status','approved')),
   countQuery(c,'products',q=>q.eq('active',true)),
   countQuery(c,'profiles',q=>q.eq('role','customer')),
   countQuery(c,'products',q=>q.eq('active',true).gt('stock',0).lte('stock',5)),
   countQuery(c,'products',q=>q.eq('active',true).lte('stock',0)),
   countQuery(c,'notifications',q=>q.is('read_at',null))
  ]);
  if(ordersRes.error)throw ordersRes.error;
  state.orders=ordersRes.data||[];state.rangeLimited=state.orders.length===1500;state.paidUnavailable=!!paidRes.error;state.paidOrders=paidRes.error?[]:(paidRes.data||[]);state.paidRangeLimited=state.paidOrders.length===1500;state.dispatchUnavailable=!!dispatchRes.error;state.dispatch=dispatchRes.error?[]:(dispatchRes.data||[]);state.shopPinsUnavailable=!!shopPinsRes.error;state.shopPins=shopPinsRes.error?null:new Set((shopPinsRes.data||[]).filter(p=>valid(p.latitude,p.longitude)).map(p=>p.shop_id)).size;
  state.counts={total:total??null,today:todayCount??null,pending:pending??null,active:active??null,delivered:delivered??null,paid:paid??null,shops:shops??null,products:products??null,customers:customers??null,lowStock:lowStock??null,outOfStock:outStock??null,unread:unread??null};
  state.paidRows=state.paidOrders.length;
  state.paidValue=state.paidUnavailable||state.paidRangeLimited?null:state.paidOrders.reduce((s,o)=>s+Number(o.final_items_subtotal_lkr??o.items_subtotal_lkr??0)+Number(o.final_delivery_fee_lkr??o.delivery_fee_lkr??0),0);
  state.updatedAt=new Date().toISOString();lastFull=Date.now();lastFast=lastFull;lastSeenOrder=state.orders[0]?.id||lastSeenOrder;renderAll();setSync(realtimeChannel?'REALTIME CONNECTED · LIVE DATA':'POLLING FALLBACK · FULL 60s','live');
 }catch(e){setSync('Data sync needs attention','error');const a=$('usemeExecActivity');if(a)a.replaceChildren(node('p','useme-exec-error',e.message||'Could not load live dashboard data.'));}finally{busy=false;if(btn){btn.disabled=false;btn.textContent='↻ Sync now'}}
}

function realtimeVisible(){const panel=document.querySelector('#owner [data-owner-content="overview"]');return !!(panel&&!panel.classList.contains('hidden')&&document.querySelector('#owner')?.classList.contains('active')&&document.visibilityState!=='hidden')}
function stopRealtime(){if(realtimeDebounce){clearTimeout(realtimeDebounce);realtimeDebounce=null}const channel=realtimeChannel;realtimeChannel=null;if(channel){const c=db();if(c&&typeof c.removeChannel==='function')c.removeChannel(channel).catch(()=>{})}}
function scheduleRealtimeRefresh(table){if(!realtimeVisible())return;setSync('REALTIME EVENT · '+String(table).toUpperCase(),'live');if(realtimeDebounce)clearTimeout(realtimeDebounce);realtimeDebounce=setTimeout(()=>{realtimeDebounce=null;if(realtimeVisible())fullLoad(true)},350)}
async function connectRealtime(){
 if(!realtimeVisible()||realtimeChannel||realtimeConnecting||Date.now()-lastRealtimeAttempt<15000)return;
 realtimeConnecting=true;lastRealtimeAttempt=Date.now();
 try{
  const c=await ownerClient();
  if(!realtimeVisible())return;
  const channel=c.channel('useme-owner-executive-live-v1')
   .on('postgres_changes',{event:'*',schema:'public',table:'orders'},()=>scheduleRealtimeRefresh('orders'))
   .on('postgres_changes',{event:'*',schema:'public',table:'shops'},()=>scheduleRealtimeRefresh('shops'))
   .on('postgres_changes',{event:'*',schema:'public',table:'products'},()=>scheduleRealtimeRefresh('products'))
   .on('postgres_changes',{event:'*',schema:'public',table:'useme_payment_submissions'},()=>scheduleRealtimeRefresh('payments'))
   .subscribe((status,error)=>{
    if(status==='SUBSCRIBED'){setSync('REALTIME CONNECTED · LIVE DATA','live');}
    else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){
     setSync('REALTIME RECONNECTING · POLLING FALLBACK','error');
     if(realtimeChannel===channel)realtimeChannel=null;
     if(error)console.warn('USE ME Owner Realtime:',error.message||error);
    }
   });
  realtimeChannel=channel;
 }catch(e){setSync('REALTIME UNAVAILABLE · POLLING FALLBACK','error');console.warn('USE ME Owner Realtime connection failed:',e.message||e)}
 finally{realtimeConnecting=false}
}

async function fastLoad(){
 if(busy||!document.querySelector('#owner')?.classList.contains('active')||document.visibilityState==='hidden')return;
 const panel=document.querySelector('#owner [data-owner-content="overview"]');if(!panel||panel.classList.contains('hidden'))return;
 busy=true;
 try{
  const c=db();if(!c)return;const auth=await c.auth.getUser();if(auth.error||!auth.data?.user)return;
  const role=await c.rpc('my_useme_role');if(role.error||role.data!=='owner')return;
  const [pending,latest]=await Promise.all([
   countQuery(c,'orders',q=>q.eq('status','pending')),
   c.from('orders').select('id,service_type,status,created_at,payment_status,final_items_subtotal_lkr,final_delivery_fee_lkr,items_subtotal_lkr,delivery_fee_lkr').order('created_at',{ascending:false}).limit(8)
  ]);
  if(latest.error)throw latest.error;
  const changed=(latest.data||[])[0]?.id&&((latest.data||[])[0].id!==lastSeenOrder);
  state.counts.pending=pending??state.counts.pending;
  if(changed){lastSeenOrder=latest.data[0].id;state.orders=[...(latest.data||[]),...state.orders.filter(o=>!(latest.data||[]).some(n=>n.id===o.id))].slice(0,1500);drawActivity(state.orders)}
  renderKpis();drawAlerts();lastFast=Date.now();setSync(realtimeChannel?'REALTIME CONNECTED · LIVE DATA':(changed?'NEW ACTIVITY DETECTED · POLLING':'POLLING FALLBACK · FULL 60s'),'live');
 }catch(_){setSync('Auto-sync retrying…','error')}finally{busy=false}
}
function start(){
 const root=ensure();if(!root)return;
 const panel=document.querySelector('#owner [data-owner-content="overview"]');
 const run=()=>{if(!panel||panel.classList.contains('hidden')||!document.querySelector('#owner')?.classList.contains('active')||document.visibilityState==='hidden')return;if(!realtimeChannel)connectRealtime();if(Date.now()-lastFull>60000)fullLoad(false);else if(!realtimeChannel&&Date.now()-lastFast>14000)fastLoad()};
 if(observer)observer.disconnect();
 if(panel&&typeof MutationObserver!=='undefined'){observer=new MutationObserver(()=>{if(!panel.classList.contains('hidden')){fullLoad(false);connectRealtime()}else stopRealtime()});observer.observe(panel,{attributes:true,attributeFilter:['class']})}
 if(interval)clearInterval(interval);interval=setInterval(run,5000);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){fullLoad(false);connectRealtime()}else stopRealtime()});
 document.querySelectorAll('#owner [data-owner-tab]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.ownerTab==='overview')setTimeout(()=>fullLoad(false),120)}));
 const owner=$('owner');if(owner&&typeof MutationObserver!=='undefined')new MutationObserver(()=>{if(owner.classList.contains('active')){fullLoad(false);connectRealtime()}else stopRealtime()}).observe(owner,{attributes:true,attributeFilter:['class']});
 setTimeout(()=>{if(panel&&!panel.classList.contains('hidden')){fullLoad(false);connectRealtime()}},500)
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();