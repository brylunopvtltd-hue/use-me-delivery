
(function(){
'use strict';
const $=id=>document.getElementById(id);
const db=()=>window.usemeDb||(typeof usemeDb!=='undefined'?usemeDb:null);
const money=n=>'LKR '+Number(n||0).toLocaleString('en-LK',{maximumFractionDigits:0});
const safe=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=String(txt);return e};
let loaded=false,busy=false,rows=[];
function root(){return document.querySelector('#owner [data-owner-content="reports"]')}
function setStatus(t){const e=$('umReportStatus');if(e)e.textContent=t}
function addRow(parent,label,value){const r=safe('div','um-report-row');r.append(safe('span','',label),safe('b','',value));parent.append(r)}
function downloadCsv(){
 const head=['Order ID','Created At','Service','Status','Payment Status','Items Subtotal LKR','Delivery Fee LKR'];
 const lines=[head,...rows.map(o=>[o.id,o.created_at,o.service_type,o.status,o.payment_status,o.final_items_subtotal_lkr??o.items_subtotal_lkr,o.final_delivery_fee_lkr??o.delivery_fee_lkr])];
 const csv=lines.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='useme-orders-report.csv';a.click();URL.revokeObjectURL(url);
}
function renderBars(days){
 const box=$('umReportBars');if(!box)return;box.replaceChildren();const max=Math.max(1,...days.map(d=>d.count));
 days.forEach(d=>{const col=safe('div','um-report-bar');const value=safe('b','',d.count);const bar=safe('i');bar.style.height=Math.max(3,d.count/max*112)+'px';bar.title=d.label+': '+d.count+' orders';col.append(value,bar,safe('small','',d.short));box.append(col)});
}
async function load(){
 if(busy)return;const panel=root(),client=db();if(!panel||!client||!document.getElementById('owner')?.classList.contains('active'))return;busy=true;setStatus('Loading verified database records…');
 try{
  const auth=await client.auth.getUser();if(auth.error||!auth.data?.user){panel.classList.add('hidden');return}
  const role=await client.rpc('my_useme_role');if(role.error||role.data!=='owner'){panel.classList.add('hidden');return}
  const days=Number($('umReportPeriod')?.value||30),startDate=new Date();startDate.setDate(startDate.getDate()-days+1);startDate.setHours(0,0,0,0);
  const since=startDate.toISOString();
  const [ordersRes,productsRes,shopsRes,usersRes,pendingRes,activeOrdersRes,processingRes,outForDeliveryRes,deliveredRes,cancelledRes,activeProductsRes,approvedShopsRes]=await Promise.all([
   client.from('orders').select('id,status,payment_status,service_type,created_at,items_subtotal_lkr,delivery_fee_lkr,final_items_subtotal_lkr,final_delivery_fee_lkr',{count:'exact'}).gte('created_at',since).order('created_at',{ascending:false}).limit(5000),
   client.from('products').select('id,active,stock,category',{count:'exact'}).limit(5000),
   client.from('shops').select('id,status',{count:'exact'}).limit(1000),
   client.from('profiles').select('id,role',{count:'exact'}).limit(5000),
   client.from('orders').select('id',{count:'exact',head:true}).gte('created_at',since).eq('status','pending'),
   client.from('orders').select('id',{count:'exact',head:true}).gte('created_at',since).not('status','in','(delivered,cancelled)'),
   client.from('orders').select('id',{count:'exact',head:true}).gte('created_at',since).in('status',['accepted','preparing','ready']),
   client.from('orders').select('id',{count:'exact',head:true}).gte('created_at',since).eq('status','out_for_delivery'),
   client.from('orders').select('id',{count:'exact',head:true}).gte('created_at',since).eq('status','delivered'),
   client.from('orders').select('id',{count:'exact',head:true}).gte('created_at',since).eq('status','cancelled'),
   client.from('products').select('id',{count:'exact',head:true}).eq('active',true),
   client.from('shops').select('id',{count:'exact',head:true}).eq('status','approved')
  ]);
  for(const r of [ordersRes,productsRes,shopsRes,usersRes,pendingRes,activeOrdersRes,processingRes,outForDeliveryRes,deliveredRes,cancelledRes,activeProductsRes,approvedShopsRes])if(r.error)throw r.error;
  rows=ordersRes.data||[];const orderCount=ordersRes.count??rows.length,ordersLimited=orderCount>rows.length;
  const products=productsRes.data||[],productsLimited=(productsRes.count??products.length)>products.length;
  const shops=shopsRes.data||[],users=usersRes.data||[];
  const paid=rows.filter(o=>o.payment_status==='paid');
  const paidValue=ordersLimited?null:paid.reduce((sum,o)=>sum+Number(o.final_items_subtotal_lkr??o.items_subtotal_lkr??0)+Number(o.final_delivery_fee_lkr??o.delivery_fee_lkr??0),0);
  const pending=pendingRes.count??0,processing=processingRes.count??0,outForDelivery=outForDeliveryRes.count??0,delivered=deliveredRes.count??0,cancelled=cancelledRes.count??0;
  const activeOrders=activeOrdersRes.count??0;
  const activeProducts=activeProductsRes.count??products.filter(p=>p.active).length;
  const approvedShops=approvedShopsRes.count??shops.filter(s=>s.status==='approved').length;
  const grid=$('umReportKpis');grid.replaceChildren();
  const cards=[
   ['Orders',orderCount,ordersLimited?'Exact total · latest 5,000 loaded':'Created in selected period'],
   ['Paid order value',paidValue===null?'Incomplete':money(paidValue),paidValue===null?'Detail limit reached · partial total hidden':'Paid records only · not profit'],
   ['Active products',activeProducts,'Currently marked active'],
   ['Approved shops',approvedShops,'Approved shop records'],
   ['Pending orders',pending,'Status: pending'],
   ['Active orders',activeOrders,'Excludes delivered / cancelled'],
   ['Delivered orders',delivered,'Status: delivered'],
   ['Registered profiles',usersRes.count??users.length,'Profile records only']
  ];
  cards.forEach(([label,value,note])=>{const c=safe('article','um-report-kpi');c.append(safe('small','',label),safe('b','',value),safe('span','',note));grid.append(c)});
  const localKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const byDay=new Map();for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const key=localKey(d);byDay.set(key,{label:key,short:d.toLocaleDateString('en-LK',{weekday:'short'}),count:0})}
  rows.forEach(o=>{const date=new Date(o.created_at);if(!Number.isNaN(date.getTime())){const key=localKey(date);if(byDay.has(key))byDay.get(key).count++}});
  renderBars([...byDay.values()]);
  const status=$('umReportStatusBreakdown');status.replaceChildren();
  [['Pending',pending],['Processing / accepted',processing],['Out for delivery',outForDelivery],['Delivered',delivered],['Cancelled',cancelled]].forEach(x=>addRow(status,x[0],x[1]));
  const cats=new Map();products.forEach(p=>{const c=p.category||'Uncategorised';cats.set(c,(cats.get(c)||0)+1)});
  const catBox=$('umReportCategories');catBox.replaceChildren();[...cats.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6).forEach(([k,v])=>addRow(catBox,k,v));
  if(!cats.size)catBox.append(safe('p','um-report-note','No product category records available.'));
  const recent=$('umReportRecent');recent.replaceChildren();rows.slice(0,8).forEach(o=>{const tr=document.createElement('tr');[String(o.id).slice(0,8),new Date(o.created_at).toLocaleDateString('en-LK'),o.service_type||'—',o.status||'—',o.payment_status||'—'].forEach(v=>tr.append(safe('td','',v)));recent.append(tr)});
  const warnings=[];
  if(ordersLimited)warnings.push('Detailed order records are limited to the latest 5,000; exact status counts remain available and paid value is withheld.');
  if(productsLimited)warnings.push('Product category distribution uses the first 5,000 product records.');
  setStatus('Updated '+new Date().toLocaleString('en-LK')+' · '+rows.length+' of '+orderCount+' order records loaded. '+warnings.join(' ')+(warnings.length?' ':'')+'Paid order value is not net profit.');
  loaded=true;
 }catch(e){setStatus('Could not load report data: '+(e.message||String(e)))}finally{busy=false}
}
function init(){
 const panel=root();if(!panel)return;
 $('umReportRefresh')?.addEventListener('click',load);
 $('umReportPeriod')?.addEventListener('change',load);
 $('umReportExport')?.addEventListener('click',downloadCsv);
 const tab=document.querySelector('#owner [data-owner-tab="reports"]');
 if(tab)tab.addEventListener('click',()=>setTimeout(load,100));
 const owner=$('owner');if(owner)new MutationObserver(()=>{if(owner.classList.contains('active')&&document.querySelector('#owner [data-owner-content="reports"]:not(.hidden)'))load()}).observe(owner,{attributes:true,attributeFilter:['class']});
 const panelObserver=new MutationObserver(()=>{if(!panel.classList.contains('hidden'))load()});panelObserver.observe(panel,{attributes:true,attributeFilter:['class']});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
