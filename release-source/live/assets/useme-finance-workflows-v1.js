(async () => {
 'use strict';
 const db=()=>typeof usemeDb!=='undefined'?usemeDb:null;
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n};
 const fmt=v=>'LKR '+Number(v||0).toLocaleString('en-LK',{maximumFractionDigits:2});
 const money=o=>Number(o.final_items_subtotal_lkr??o.items_subtotal_lkr??0)+Number(o.final_delivery_fee_lkr??o.delivery_fee_lkr??0);
 const status=(box,msg,bad=false)=>{box.textContent=msg;box.classList.toggle('error',!!bad)};
 const userRole=async()=>{const c=db();if(!c)return 'guest';const auth=await c.auth.getUser();if(auth.error||!auth.data?.user)return 'guest';const r=await c.rpc('my_useme_role');if(r.error)throw r.error;return r.data||'guest'};
 async function ownerFinance(){
  const c=db(),root=document.querySelector('[data-owner-content="finance"]');
  if(!c||!root)return;try{if(await userRole()!=='owner')return}catch(_roleError){return}
  const localYmd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  async function loadFinanceOverview(){
   const grid=document.getElementById('usemeFinanceMetrics'),note=document.getElementById('usemeFinanceOverviewStatus');
   const from=document.getElementById('usemeFinanceFrom'),to=document.getElementById('usemeFinanceTo');
   if(!grid||!note||!from||!to)return;
   if(!from.value||!to.value||from.value>to.value){status(note,'Choose a valid date range.',true);return}
   const startDate=new Date(from.value+'T00:00:00'),endDate=new Date(to.value+'T23:59:59.999');
   const startIso=startDate.toISOString(),endIso=endDate.toISOString();
   grid.replaceChildren(el('p','useme-money-note','Loading verified finance records…'));status(note,'Reading payment-verified orders and actual payout records…');
   try{
    const [ordersRes,settlementsRes,refundsRes,missingVerifiedRes,itemsRes]=await Promise.all([
     c.from('orders').select('id,status,final_items_subtotal_lkr,final_delivery_fee_lkr,items_subtotal_lkr,delivery_fee_lkr,payment_verified_at',{count:'exact'}).eq('payment_status','paid').gte('payment_verified_at',startIso).lte('payment_verified_at',endIso).order('payment_verified_at',{ascending:false}).limit(5000),
     c.from('useme_seller_settlements').select('payable_lkr,paid_at',{count:'exact'}).eq('status','paid').gte('paid_at',startIso).lte('paid_at',endIso).limit(5000),
     c.from('useme_refund_requests').select('decision_amount_lkr,refund_paid_at',{count:'exact'}).not('refund_paid_at','is',null).gte('refund_paid_at',startIso).lte('refund_paid_at',endIso).limit(5000),
     c.from('orders').select('id',{count:'exact',head:true}).eq('payment_status','paid').is('payment_verified_at',null),
     c.from('order_items').select('order_id,source_snapshot,commission_amount_snapshot_lkr,seller_payable_snapshot_lkr',{count:'exact'}).limit(10000)
    ]);
    if(ordersRes.error)throw ordersRes.error;
    const orders=ordersRes.data||[],paidCount=ordersRes.count??orders.length,ordersLimited=paidCount>orders.length;
    const ids=new Set(orders.map(o=>o.id)),deliveredIds=new Set(orders.filter(o=>o.status==='delivered').map(o=>o.id));
    const items=itemsRes.error?[]:(itemsRes.data||[]);
    const partnerItems=items.filter(x=>ids.has(x.order_id)&&deliveredIds.has(x.order_id)&&x.source_snapshot==='partner');
    const itemsLimited=!itemsRes.error&&(itemsRes.count??items.length)>items.length;
    const missingSnapshots=partnerItems.filter(x=>x.commission_amount_snapshot_lkr==null||x.seller_payable_snapshot_lkr==null).length;
    const gross=orders.reduce((sum,o)=>sum+money(o),0);
    const delivery=orders.reduce((sum,o)=>sum+Number(o.final_delivery_fee_lkr??o.delivery_fee_lkr??0),0);
    const commission=partnerItems.reduce((sum,x)=>sum+Number(x.commission_amount_snapshot_lkr||0),0);
    const sellerPayable=partnerItems.reduce((sum,x)=>sum+Number(x.seller_payable_snapshot_lkr||0),0);
    const settlements=settlementsRes.data||[],refunds=refundsRes.data||[];
    const settlementTotal=settlements.reduce((sum,x)=>sum+Number(x.payable_lkr||0),0);
    const refundTotal=refunds.reduce((sum,x)=>sum+Number(x.decision_amount_lkr||0),0);
    const incompleteOrders=ordersLimited,commissionUnavailable=!!itemsRes.error||itemsLimited||missingSnapshots>0;
    const payoutUnavailable=!!settlementsRes.error||(settlementsRes.count??settlements.length)>settlements.length;
    const refundUnavailable=!!refundsRes.error||(refundsRes.count??refunds.length)>refunds.length;
    const metrics=[
     ['Verified paid orders',paidCount,'Payment verified in the selected period'],
     ['Gross amount collected',incompleteOrders?'Incomplete':fmt(gross),'Items + delivery fee · not net revenue'],
     ['Delivery fees collected',incompleteOrders?'Incomplete':fmt(delivery),'Paid orders only'],
     ['Partner commission',commissionUnavailable?'Unavailable':fmt(commission),commissionUnavailable?(itemsRes.error?'Order items could not be read':missingSnapshots+' missing snapshot(s) or result limit reached'):'Delivered partner items · saved commission snapshots'],
     ['Partner seller payable',commissionUnavailable?'Unavailable':fmt(sellerPayable),'Delivered partner items · before payout'],
     ['Seller payouts actually paid',payoutUnavailable?'Unavailable':fmt(settlementTotal),'Settlement records marked paid'],
     ['Refunds actually paid',refundUnavailable?'Unavailable':fmt(refundTotal),'Refund records with a recorded payout date'],
     ['Business expenses','Not tracked','No verified expense ledger exists yet'],
     ['Net profit / loss','Not available','Requires expense records and cost reconciliation']
    ];
    grid.replaceChildren();
    metrics.forEach(([label,value,sub])=>{const card=el('article','useme-finance-metric');card.append(el('small','',label),el('strong','',value),el('span','',sub));grid.append(card)});
    const warnings=[];
    if(missingVerifiedRes.error)warnings.push('Could not check for paid orders missing verification timestamps.');
    else if(Number(missingVerifiedRes.count||0)>0)warnings.push(missingVerifiedRes.count+' paid order(s) have no payment verification timestamp and are excluded from this date range.');
    if(incompleteOrders)warnings.push('Paid order totals exceed the 5,000-row detail limit; monetary totals are withheld to avoid showing partial figures.');
    if(commissionUnavailable)warnings.push('Partner commission totals are withheld because snapshots are incomplete or unavailable.');
    if(payoutUnavailable)warnings.push('Seller payout query was incomplete or unavailable.');
    if(refundUnavailable)warnings.push('Refund payout query was incomplete or unavailable.');
    status(note,'Updated '+new Date().toLocaleString('en-LK')+' · '+(warnings.length?warnings.join(' '):'All displayed amounts are based on recorded payment and payout rows. Net profit is intentionally not estimated.'));
   }catch(err){grid.replaceChildren(el('p','useme-money-status error','Finance summary unavailable: '+(err.message||String(err))));status(note,'Could not verify finance records. Retry after checking Owner access.',true)}
  }
  let panel=document.getElementById('usemeOwnerMoneyWorkflow');
  if(!panel){
   panel=el('section','useme-money-workflow');panel.id='usemeOwnerMoneyWorkflow';
   const head=el('div','useme-money-head');head.append(el('h2','','Payment, Refunds & Seller Settlements'),el('p','','Record actual cash collection, review refund requests and prepare seller payouts from verified order snapshots.'));
   const overview=el('section','useme-finance-overview');
   const overviewHead=el('div','useme-finance-overview-head');overviewHead.append(el('strong','','Verified Finance Overview'),el('p','','Recorded collections, commission snapshots, actual payouts and refunds. No estimated profit.'));
   const filters=el('div','useme-finance-filters');
   const from=el('input');from.type='date';from.id='usemeFinanceFrom';from.setAttribute('aria-label','Finance period start');
   const to=el('input');to.type='date';to.id='usemeFinanceTo';to.setAttribute('aria-label','Finance period end');
   const refresh=el('button','btn soft','↻ Refresh summary');refresh.type='button';refresh.addEventListener('click',loadFinanceOverview);
   const financeToday=new Date();to.value=localYmd(financeToday);from.value=localYmd(new Date(financeToday.getFullYear(),financeToday.getMonth(),1));
   filters.append(el('label','','From'),from,el('label','','To'),to,refresh);
   const metrics=el('div','useme-finance-metrics');metrics.id='usemeFinanceMetrics';
   const overviewStatus=el('p','useme-money-status','');overviewStatus.id='usemeFinanceOverviewStatus';overviewStatus.setAttribute('role','status');overviewStatus.setAttribute('aria-live','polite');
   from.addEventListener('change',loadFinanceOverview);to.addEventListener('change',loadFinanceOverview);
   overview.append(overviewHead,filters,metrics,overviewStatus);
   const bank=el('div','useme-money-card');bank.append(el('h3','','Bank Transfers — awaiting verification'),el('p','useme-money-note','Open the uploaded receipt and compare the transfer with your actual bank account before approving.'),el('div','',''));bank.lastChild.id='usemeBankTransferReviewList';
   const cod=el('div','useme-money-card');cod.append(el('h3','','Cash on Delivery — awaiting collection'),el('p','useme-money-note','Only mark an order as collected after the full cash amount has physically been received.'),el('div','', ''));cod.lastChild.id='usemeCodCollectionList';
   const refunds=el('div','useme-money-card');refunds.append(el('h3','','Customer Refund Requests'),el('p','useme-money-note','Owner approval records the decision only. Actual bank/cash refund must be paid separately and documented.'),el('div','',''));refunds.lastChild.id='usemeRefundReviewList';
   const commission=el('div','useme-money-card');commission.append(el('h3','','Product Commission Settings'),el('p','useme-money-note','Set a percentage of selling price or a fixed LKR amount per unit. These settings are snapshotted on new orders only; existing orders are not recalculated.'));
   const commissionForm=el('form','useme-settlement-form'),commissionProduct=el('select'),commissionType=el('select'),commissionValue=el('input');
   commissionProduct.id='usemeCommissionProduct';commissionProduct.required=true;commissionProduct.append(new Option('Choose active product',''));
   commissionType.id='usemeCommissionType';commissionType.append(new Option('Percentage','percent'),new Option('Fixed LKR per unit','fixed'));
   commissionValue.id='usemeCommissionValue';commissionValue.type='number';commissionValue.min='0';commissionValue.step='0.01';commissionValue.value='0';commissionValue.required=true;
   const commissionLabel=(name,input)=>{const l=el('label','',name);l.append(input);commissionForm.append(l)};
   commissionLabel('Active product',commissionProduct);commissionLabel('Commission type',commissionType);commissionLabel('Commission value',commissionValue);
   const commissionSave=el('button','btn','Save product commission');commissionSave.type='submit';commissionForm.append(commissionSave);
   const commissionStatus=el('p','useme-money-status','');commissionStatus.id='usemeCommissionStatus';commissionForm.append(commissionStatus);
   const commissionProducts=new Map();
   commissionProduct.addEventListener('change',()=>{const p=commissionProducts.get(commissionProduct.value);if(!p)return;commissionType.value=p.commission_type||'percent';commissionValue.value=String(p.commission_value??0);status(commissionStatus,'Current setting: '+commissionType.value+' · '+commissionValue.value)});
   commissionForm.addEventListener('submit',async e=>{e.preventDefault();const p=commissionProducts.get(commissionProduct.value),value=Number(commissionValue.value);if(!p)return status(commissionStatus,'Choose a product.',true);if(!Number.isFinite(value)||value<0||value>100000||(commissionType.value==='percent'&&value>100)||(commissionType.value==='fixed'&&value>Number(p.price_lkr)))return status(commissionStatus,'Enter a valid commission value for this product price.',true);commissionSave.disabled=true;status(commissionStatus,'Saving commission…');try{const {error}=await c.rpc('useme_owner_set_product_commission',{p_product_id:p.id,p_commission_type:commissionType.value,p_commission_value:value});if(error)throw error;status(commissionStatus,'Commission saved. It applies to future orders only.');await loadCommissionProducts()}catch(err){status(commissionStatus,err.message||'Unable to save commission',true)}finally{commissionSave.disabled=false}});
   commission.append(commissionForm);
   const payouts=el('div','useme-money-card');payouts.append(el('h3','','Approved Refunds — awaiting actual payout'),el('p','useme-money-note','After sending the refund, record the actual bank or cash reference here.'),el('div','',''));payouts.lastChild.id='usemeRefundPayoutList';
   const settle=el('div','useme-money-card');settle.append(el('h3','','Create Seller Settlement'),el('p','useme-money-note','Only paid and delivered orders with commission snapshots are included. Historical rows without snapshots are excluded.'));
   const form=el('form','useme-settlement-form');
   const shop=el('select');shop.id='usemeSettlementShop';shop.required=true;
   const start=el('input');start.type='date';start.id='usemeSettlementStart';start.required=true;
   const end=el('input');end.type='date';end.id='usemeSettlementEnd';end.required=true;
   const adj=el('input');adj.type='number';adj.step='0.01';adj.value='0';adj.id='usemeSettlementAdjust';
   const note=el('input');note.maxLength=1000;note.id='usemeSettlementNote';note.placeholder='Optional adjustment explanation';
   const addField=(label,input)=>{const l=el('label','',label);l.append(input);form.append(l)};
   addField('Approved shop',shop);addField('Period start',start);addField('Period end',end);addField('Adjustments (LKR)',adj);addField('Note',note);
   const create=el('button','btn','Create settlement statement');create.type='submit';form.append(create);
   const formStatus=el('p','useme-money-status','');formStatus.id='usemeSettlementStatus';form.append(formStatus);
   settle.append(form);
   const list=el('div','');list.id='usemeSettlementList';settle.append(el('h3','','Recent Seller Settlements'),list);
   const topStatus=el('p','useme-money-status','');topStatus.id='usemeMoneyStatus';
   panel.append(head,overview,bank,cod,refunds,payouts,commission,settle,topStatus);
   root.append(panel);
   const today=new Date(),ymd=d=>d.toISOString().slice(0,10);
   end.value=ymd(today);start.value=ymd(new Date(today.getFullYear(),today.getMonth(),1));
   form.addEventListener('submit',async e=>{
    e.preventDefault();create.disabled=true;status(formStatus,'Calculating paid and delivered orders…');
    try{const {data,error}=await c.rpc('useme_owner_create_seller_settlement',{p_shop_id:shop.value,p_period_start:start.value,p_period_end:end.value,p_adjustments_lkr:Number(adj.value||0),p_note:note.value.trim()});if(error)throw error;status(formStatus,'Settlement statement created: '+data);note.value='';await loadSettlements();}
    catch(err){status(formStatus,err.message||'Unable to create settlement',true)}
    finally{create.disabled=false}
   });
  }
  async function loadCommissionProducts(){
   const r=await c.from('products').select('id,name,price_lkr,commission_type,commission_value').eq('active',true).order('name').limit(500);
   if(r.error){status(document.getElementById('usemeCommissionStatus'),'Could not load active products: '+r.error.message,true);return}
   commissionProducts.clear();const selected=commissionProduct.value;commissionProduct.replaceChildren(new Option('Choose active product',''));
   (r.data||[]).forEach(p=>{commissionProducts.set(p.id,p);commissionProduct.append(new Option(p.name+' · '+fmt(p.price_lkr),p.id))});
   if(commissionProducts.has(selected))commissionProduct.value=selected;
   const p=commissionProducts.get(commissionProduct.value);if(p){commissionType.value=p.commission_type||'percent';commissionValue.value=String(p.commission_value??0)}
   else if(!r.data?.length)status(document.getElementById('usemeCommissionStatus'),'No active products are available.');
  }
  async function loadBankTransfers(){
   const box=document.getElementById('usemeBankTransferReviewList');box.replaceChildren(el('p','useme-money-note','Loading bank transfer submissions…'));
   const r=await c.from('useme_payment_submissions').select('id,order_id,customer_id,amount_lkr,transfer_reference,receipt_path,created_at,status').eq('status','pending').order('created_at',{ascending:false}).limit(100);
   box.replaceChildren();if(r.error){box.append(el('p','useme-money-status error','Could not load bank transfer submissions: '+r.error.message));return}
   if(!r.data?.length){box.append(el('p','useme-money-note','No bank transfers are awaiting verification.'));return}
   for(const item of r.data){
    const card=el('article','useme-money-record'),info=el('div','');
    info.append(el('b','',fmt(item.amount_lkr)+' · Order '+item.order_id.slice(0,8)),el('small','', 'Reference: '+item.transfer_reference+' · '+new Date(item.created_at).toLocaleString('en-LK')));
    if(item.receipt_path){const signed=await c.storage.from('useme-payment-receipts').createSignedUrl(item.receipt_path,300);if(!signed.error&&signed.data?.signedUrl){const a=el('a','useme-receipt-link','Open private receipt ↗');a.href=signed.data.signedUrl;a.target='_blank';a.rel='noopener noreferrer';info.append(a)}else info.append(el('small','useme-money-status error','Receipt file could not be opened.'))}
    else info.append(el('small','useme-money-status error','No receipt file was attached.'));
    const controls=el('div','useme-refund-controls'),note=el('input');note.maxLength=500;note.placeholder='Verification note';
    const approve=el('button','btn soft','Verify transfer');approve.type='button';
    const reject=el('button','btn soft','Reject transfer');reject.type='button';
    const decide=async(ok)=>{if(ok&&!confirm('Have you checked your actual bank account and confirmed this transfer?'))return;if(!ok&&!note.value.trim()){status(document.getElementById('usemeMoneyStatus'),'Add a reason before rejecting the transfer.',true);return}const b=ok?approve:reject;b.disabled=true;try{const {error}=await c.rpc('useme_owner_review_bank_payment',{p_order_id:item.order_id,p_approved:ok,p_note:note.value.trim()||(ok?'Owner checked bank account':'' )});if(error)throw error;status(document.getElementById('usemeMoneyStatus'),ok?'Bank transfer verified.':'Bank transfer rejected.');await loadBankTransfers()}catch(err){status(document.getElementById('usemeMoneyStatus'),err.message||'Payment review failed',true);b.disabled=false}};
    approve.onclick=()=>decide(true);reject.onclick=()=>decide(false);controls.append(note,approve,reject);card.append(info,controls);box.append(card);
   }
  }
  async function loadCod(){
   const box=document.getElementById('usemeCodCollectionList');box.replaceChildren(el('p','useme-money-note','Loading delivered COD orders…'));
   const r=await c.from('orders').select('id,recipient_name,recipient_phone,final_items_subtotal_lkr,final_delivery_fee_lkr,items_subtotal_lkr,delivery_fee_lkr,created_at,payment_status').eq('status','delivered').eq('payment_method','cod').neq('payment_status','paid').order('created_at',{ascending:false}).limit(100);
   box.replaceChildren();if(r.error){box.append(el('p','useme-money-status error','Could not load COD collection list: '+r.error.message));return}
   if(!r.data?.length){box.append(el('p','useme-money-note','No delivered COD orders are awaiting collection.'));return}
   r.data.forEach(o=>{
    const card=el('article','useme-money-record'),info=el('div','');
    info.append(el('b','',fmt(money(o))+' · '+(o.recipient_name||'Customer')),el('small','', 'Order '+o.id.slice(0,8)+' · '+new Date(o.created_at).toLocaleDateString('en-LK')+' · '+(o.payment_status||'pending')));
    const b=el('button','btn soft','Confirm cash received');b.type='button';
    b.addEventListener('click',async()=>{
     if(!confirm('Have you physically received the full '+fmt(money(o))+' for this delivered order?'))return;
     b.disabled=true;try{const {error}=await c.rpc('useme_owner_mark_cod_collected',{p_order_id:o.id,p_note:'Confirmed by platform owner'});if(error)throw error;status(document.getElementById('usemeMoneyStatus'),'Cash collection recorded and linked to the order.');await loadCod();}
     catch(err){status(document.getElementById('usemeMoneyStatus'),err.message||'Unable to record cash collection',true);b.disabled=false}
    });
    card.append(info,b);box.append(card);
   });
  }
  async function loadRefundPayouts(){
   const box=document.getElementById('usemeRefundPayoutList');box.replaceChildren(el('p','useme-money-note','Loading approved refunds…'));
   const r=await c.from('useme_refund_requests').select('id,order_id,decision_amount_lkr,decision,created_at').in('decision',['approved','partial']).is('refund_paid_at',null).order('created_at',{ascending:false}).limit(100);
   box.replaceChildren();if(r.error){box.append(el('p','useme-money-status error','Could not load refund payouts: '+r.error.message));return}
   if(!r.data?.length){box.append(el('p','useme-money-note','No approved refunds are awaiting payout.'));return}
   r.data.forEach(x=>{const card=el('article','useme-money-record'),info=el('div','');info.append(el('b','',fmt(x.decision_amount_lkr)+' · Order '+x.order_id.slice(0,8)),el('small','',x.decision+' refund'));const controls=el('div','useme-settlement-pay'),ref=el('input');ref.maxLength=120;ref.placeholder='Actual bank/cash refund reference';const b=el('button','btn soft','Confirm refund sent');b.type='button';b.onclick=async()=>{if(ref.value.trim().length<3){status(document.getElementById('usemeMoneyStatus'),'Enter the actual refund payment reference.',true);return}if(!confirm('Have you actually sent '+fmt(x.decision_amount_lkr)+' to the customer?'))return;b.disabled=true;try{const {error}=await c.rpc('useme_owner_mark_refund_paid',{p_refund_id:x.id,p_payment_reference:ref.value.trim(),p_owner_note:'Actual refund sent by USE ME'});if(error)throw error;status(document.getElementById('usemeMoneyStatus'),'Actual refund payout recorded.');await loadRefundPayouts()}catch(err){status(document.getElementById('usemeMoneyStatus'),err.message||'Unable to record refund payout',true);b.disabled=false}};controls.append(ref,b);card.append(info,controls);box.append(card)});
  }
  async function loadRefunds(){
   const box=document.getElementById('usemeRefundReviewList');box.replaceChildren(el('p','useme-money-note','Loading refund requests…'));
   const r=await c.from('useme_refund_requests').select('id,order_id,customer_id,shop_id,reason,requested_amount_lkr,seller_recommendation,seller_note,created_at,decision').eq('decision','pending').order('created_at',{ascending:false}).limit(100);
   box.replaceChildren();if(r.error){box.append(el('p','useme-money-status error','Could not load refund requests: '+r.error.message));return}
   if(!r.data?.length){box.append(el('p','useme-money-note','No pending refund requests.'));return}
   r.data.forEach(x=>{
    const card=el('article','useme-money-record'),info=el('div','');
    info.append(el('b','',fmt(x.requested_amount_lkr)+' · Order '+x.order_id.slice(0,8)),el('small','', 'Reason: '+x.reason),el('small','', 'Seller: '+(x.seller_recommendation||'No recommendation')+(x.seller_note?' · '+x.seller_note:'')));
    const controls=el('div','useme-refund-controls'),amount=el('input');amount.type='number';amount.step='0.01';amount.min='0.01';amount.max=String(x.requested_amount_lkr);amount.placeholder='Partial amount LKR';
    const note=el('input');note.maxLength=1000;note.placeholder='Owner decision note';
    const act=async(decision)=>{let value=decision==='rejected'?0:decision==='approved'?Number(x.requested_amount_lkr):Number(amount.value);if(decision==='partial'&&!(value>0&&value<x.requested_amount_lkr)){status(document.getElementById('usemeMoneyStatus'),'Enter a partial amount below the requested total.',true);return}
     const b=controls.querySelector('[data-decision="'+decision+'"]');b.disabled=true;
     try{const {error}=await c.rpc('useme_owner_decide_refund',{p_refund_id:x.id,p_decision:decision,p_decision_amount_lkr:value,p_owner_note:note.value.trim()});if(error)throw error;status(document.getElementById('usemeMoneyStatus'),'Refund decision saved. Coordinate the actual refund separately.');await loadRefunds();}
     catch(err){status(document.getElementById('usemeMoneyStatus'),err.message||'Refund decision failed',true);b.disabled=false}
    };
    const approve=el('button','btn soft','Approve full');approve.type='button';approve.dataset.decision='approved';approve.onclick=()=>act('approved');
    const reject=el('button','btn soft','Reject');reject.type='button';reject.dataset.decision='rejected';reject.onclick=()=>act('rejected');
    const partial=el('button','btn soft','Approve partial');partial.type='button';partial.dataset.decision='partial';partial.onclick=()=>act('partial');
    controls.append(amount,note,approve,partial,reject);card.append(info,controls);box.append(card);
   });
  }
  async function loadSettlements(){
   const box=document.getElementById('usemeSettlementList');box.replaceChildren(el('p','useme-money-note','Loading settlement records…'));
   const r=await c.from('useme_seller_settlements').select('id,shop_id,period_start,period_end,gross_sales_lkr,commission_lkr,adjustments_lkr,payable_lkr,status,payment_reference,note,created_at').order('created_at',{ascending:false}).limit(100);
   box.replaceChildren();if(r.error){box.append(el('p','useme-money-status error','Could not load settlements: '+r.error.message));return}
   if(!r.data?.length){box.append(el('p','useme-money-note','No seller settlement statements yet.'));return}
   const shops=await c.from('shops').select('id,name');const names=new Map((shops.data||[]).map(s=>[s.id,s.name]));
   r.data.forEach(x=>{
    const card=el('article','useme-money-record'),info=el('div','');
    info.append(el('b','',(names.get(x.shop_id)||'Shop')+' · '+fmt(x.payable_lkr)),el('small','',x.period_start+' to '+x.period_end+' · '+x.status),el('small','', 'Gross '+fmt(x.gross_sales_lkr)+' · Commission '+fmt(x.commission_lkr)+' · Adjustments '+fmt(x.adjustments_lkr)));
    if(x.status==='pending'||x.status==='approved'){
     const ref=el('input');ref.maxLength=120;ref.placeholder='Actual transfer reference';
     const b=el('button','btn soft','Mark actually paid');b.type='button';b.onclick=async()=>{if(ref.value.trim().length<3){status(document.getElementById('usemeMoneyStatus'),'Enter the actual bank/cash payment reference.',true);return}if(!confirm('Confirm you have actually paid '+fmt(x.payable_lkr)+' to this seller?'))return;b.disabled=true;try{const {error}=await c.rpc('useme_owner_mark_seller_settlement_paid',{p_settlement_id:x.id,p_payment_reference:ref.value.trim(),p_note:'Actual seller payout confirmed by Owner'});if(error)throw error;status(document.getElementById('usemeMoneyStatus'),'Seller payout recorded.');await loadSettlements()}catch(err){status(document.getElementById('usemeMoneyStatus'),err.message||'Unable to mark paid',true);b.disabled=false}};
     const wrap=el('div','useme-settlement-pay');wrap.append(ref,b);card.append(info,wrap);
    }else card.append(info);
    box.append(card);
   });
  }
  async function loadShops(){
   const r=await c.from('shops').select('id,name').eq('status','approved').order('name');
   shop.replaceChildren();if(r.error){shop.append(new Option('Unable to load shops',''));return}
   (r.data||[]).forEach(x=>shop.append(new Option(x.name,x.id)));
   if(!shop.options.length)shop.append(new Option('No approved shops',''));
  }
  panel._load=async()=>{try{await Promise.all([loadFinanceOverview(),loadBankTransfers(),loadCod(),loadRefunds(),loadRefundPayouts(),loadCommissionProducts(),loadShops(),loadSettlements()]);
   const pcount=await c.from('products').select('id',{count:'exact',head:true}).eq('active',true).eq('commission_value',0);
   if(pcount.count>0)status(document.getElementById('usemeMoneyStatus'),pcount.count+' active products currently have 0 commission. Configure product commissions before seller payouts.');
  }catch(err){status(document.getElementById('usemeMoneyStatus'),err.message||'Owner finance workflow unavailable',true)}};
 }
 if(panel._load)await panel._load();
 async function customerRefunds(){
  const c=db(),orders=document.getElementById('orders');if(!c||!orders)return;
  if(document.getElementById('usemeCustomerRefundPanel'))return;
  const anchor=document.getElementById('myOrders');if(!anchor)return;
  const panel=el('section','useme-refund-customer');panel.id='usemeCustomerRefundPanel';
  panel.append(el('h2','','Request a Marketplace Refund'),el('p','useme-money-note','Available for delivered marketplace orders after payment is recorded. Approval is reviewed by USE ME; the actual refund is coordinated separately.'));
  const form=el('form','useme-refund-form'),pick=el('select');pick.required=true;pick.append(new Option('Loading eligible orders…',''));
  const reason=el('textarea');reason.required=true;reason.minLength=8;reason.maxLength=1000;reason.rows=3;reason.placeholder='Explain the issue with your order…';
  const amount=el('input');amount.type='number';amount.step='0.01';amount.min='0.01';amount.placeholder='Requested amount (leave blank for full order total)';
  const label=(s,x)=>{const l=el('label','',s);l.append(x);return l};
  form.append(label('Delivered order',pick),label('Reason for refund',reason),label('Requested amount LKR (optional)',amount));
  const send=el('button','btn','Submit refund request');send.type='submit';form.append(send);
  const msg=el('p','useme-money-status','');msg.id='usemeCustomerRefundStatus';form.append(msg);panel.append(form);orders.insertBefore(panel,anchor);
  const u=await c.auth.getUser();if(u.error||!u.data.user){pick.replaceChildren(new Option('Sign in to request a refund',''));send.disabled=true;return}
  const [r,existing]=await Promise.all([
   c.from('orders').select('id,shop_id,created_at,final_items_subtotal_lkr,final_delivery_fee_lkr,items_subtotal_lkr,delivery_fee_lkr,refund_status').eq('customer_id',u.data.user.id).eq('status','delivered').eq('payment_status','paid').not('shop_id','is',null).order('created_at',{ascending:false}).limit(100),
   c.from('useme_refund_requests').select('order_id,decision').eq('customer_id',u.data.user.id)
  ]);
  pick.replaceChildren(new Option('Choose an eligible order',''));
  if(r.error){status(msg,'Could not load eligible orders: '+r.error.message,true);return}
  const already=new Set((existing.data||[]).filter(x=>x.decision==='pending').map(x=>x.order_id));
  const ordersMap=new Map();
  (r.data||[]).filter(x=>!already.has(x.id)&&!['requested','approved','partial'].includes(x.refund_status)).forEach(o=>{ordersMap.set(o.id,o);pick.append(new Option('Order '+o.id.slice(0,8)+' · '+fmt(money(o)),o.id))});
  if(!ordersMap.size){pick.replaceChildren(new Option('No eligible delivered paid orders',''));send.disabled=true;return}
  form.addEventListener('submit',async e=>{e.preventDefault();const o=ordersMap.get(pick.value);if(!o)return;send.disabled=true;status(msg,'Submitting refund request…');try{const {data,error}=await c.rpc('useme_customer_request_refund',{p_order_id:o.id,p_reason:reason.value.trim(),p_requested_amount_lkr:amount.value?Number(amount.value):null});if(error)throw error;status(msg,'Refund request submitted. Reference '+data);form.reset();send.disabled=true;}
   catch(err){status(msg,err.message||'Refund request could not be submitted',true);send.disabled=false}
  });
 }
 async function sellerRefunds(){
  const c=db(),root=document.getElementById('seller');if(!c||!root||document.getElementById('usemeSellerRefundPanel'))return;
  const role=await userRole().catch(()=> 'guest');if(!['seller','shop_owner'].includes(role))return;
  const panel=el('section','useme-money-card');panel.id='usemeSellerRefundPanel';panel.append(el('h2','','Refund Recommendations'),el('p','useme-money-note','Review customer issues from your shop and send a recommendation to USE ME Owner. Final decisions remain with the platform owner.'));
  const list=el('div','');list.id='usemeSellerRefundList';panel.append(list);root.append(panel);
  const r=await c.from('useme_refund_requests').select('id,order_id,reason,requested_amount_lkr,created_at').eq('decision','pending').order('created_at',{ascending:false}).limit(100);
  list.replaceChildren();if(r.error){list.append(el('p','useme-money-status error',r.error.message));return}
  if(!r.data?.length){list.append(el('p','useme-money-note','No refund requests for your shop.'));return}
  r.data.forEach(x=>{const card=el('article','useme-money-record'),info=el('div','');info.append(el('b','',fmt(x.requested_amount_lkr)+' · Order '+x.order_id.slice(0,8)),el('small','',x.reason));const note=el('input');note.maxLength=1000;note.placeholder='Seller explanation';const controls=el('div','useme-refund-controls');for(const [v,t] of [['approve','Recommend approve'],['partial','Recommend partial'],['reject','Recommend reject'],['needs_info','Need more info']]){const b=el('button','btn soft',t);b.type='button';b.onclick=async()=>{b.disabled=true;try{const {error}=await c.rpc('useme_seller_recommend_refund',{p_refund_id:x.id,p_recommendation:v,p_note:note.value.trim()});if(error)throw error;card.remove();}catch(err){status(note,err.message||'Recommendation failed',true);b.disabled=false}};controls.append(b)}card.append(info,note,controls);list.append(card)});
 }
 function init(){
  if(!db())return;
  const go=window.go;if(typeof go==='function'&&!go.__financeWorkflows){const wrapped=function(page,...args){const r=go.apply(this,[page,...args]);if(page==='orders')setTimeout(customerRefunds,50);if(page==='seller')setTimeout(sellerRefunds,50);return r};wrapped.__financeWorkflows=true;window.go=wrapped}
  const tab=window.usemeOwnerTab;if(typeof tab==='function'&&!tab.__financeWorkflows){const wrapped=function(name,...args){const r=tab.apply(this,[name,...args]);if(name==='finance')setTimeout(ownerFinance,80);return r};wrapped.__financeWorkflows=true;window.usemeOwnerTab=wrapped}
  document.querySelector('[data-owner-tab="finance"]')?.addEventListener('click',()=>setTimeout(ownerFinance,120));
  const fin=document.querySelector('[data-owner-content="finance"]');if(fin)new MutationObserver(()=>{if(!fin.classList.contains('hidden'))ownerFinance()}).observe(fin,{attributes:true,attributeFilter:['class']});
  const seller=document.getElementById('seller');if(seller)new MutationObserver(()=>{if(seller.classList.contains('active'))sellerRefunds()}).observe(seller,{attributes:true,attributeFilter:['class']});
  const ord=document.getElementById('orders');if(ord)new MutationObserver(()=>{if(ord.classList.contains('active'))customerRefunds()}).observe(ord,{attributes:true,attributeFilter:['class']});
  if(fin&&!fin.classList.contains('hidden'))ownerFinance();
  if(seller?.classList.contains('active'))sellerRefunds();
  if(ord?.classList.contains('active'))customerRefunds();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();