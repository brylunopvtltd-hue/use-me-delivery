(() => {
  'use strict';
  function initGuidedCheckout(){
    const host=document.getElementById('liveCartItems')?.closest('.card');
    if(!host || host.dataset.guidedCheckout==='ready') return;
    const byId=id=>document.getElementById(id);
    const nodes={
      cart:byId('liveCartItems'),summary:byId('liveCartSummary'),
      name:byId('liveCheckoutName')?.closest('label'),
      phone:byId('liveCheckoutPhone')?.closest('label'),
      address:byId('liveCheckoutAddress')?.closest('label'),
      gps:byId('usemeRoadFeeCart')?.parentElement,
      km:byId('liveCheckoutKm')?.closest('label'),
      road:byId('liveCheckoutRoad')?.closest('label'),
      payment:byId('livePaymentMethod')?.closest('label'),
      submit:byId('liveCheckoutButton'),status:byId('liveCheckoutStatus'),
      wa:byId('waOrderNotice'),fine:host.querySelector('small')
    };
    if(Object.values(nodes).some(n=>!n)) return;
    host.dataset.guidedCheckout='ready';
    const stepper=document.createElement('div');
    stepper.className='useme-checkout-progress';
    stepper.setAttribute('aria-label','Checkout progress');
    const steps=['Review','Delivery','Payment'];
    const panels=steps.map((label,i)=>{
      const p=document.createElement('section');
      p.className='useme-checkout-step';
      p.dataset.step=String(i);
      p.setAttribute('aria-label',label+' step');
      const h=document.createElement('h3');h.textContent=['Review your items','Delivery details','Choose payment'][i];
      const d=document.createElement('p');d.className='useme-checkout-step-note';d.textContent=[
        'Check the selected shop, products, quantities and current prices.',
        'Tell us who will receive the order and where it should be delivered.',
        'Choose an available payment method and submit your order.'
      ][i];
      p.append(h,d);return p;
    });
    const progressItems=steps.map((label,i)=>{
      const item=document.createElement('div');item.className='useme-checkout-progress-item';
      const n=document.createElement('span');n.textContent=String(i+1);
      const t=document.createElement('b');t.textContent=label;
      item.append(n,t);return item;
    });
    progressItems.forEach(x=>stepper.append(x));
    const actions=document.createElement('div');actions.className='useme-checkout-actions';
    const back=document.createElement('button');back.type='button';back.className='btn soft';back.textContent='← Back';
    const next=document.createElement('button');next.type='button';next.className='btn';next.textContent='Continue →';
    actions.append(back,next);
    const progressText=document.createElement('p');progressText.className='useme-checkout-progress-text';progressText.setAttribute('aria-live','polite');
    const before=nodes.cart;
    before.parentNode.insertBefore(stepper,before);
    panels.forEach(p=>host.insertBefore(p,nodes.cart));
    panels[0].append(nodes.cart,nodes.summary);
    [nodes.name,nodes.phone,nodes.address,nodes.gps,nodes.km,nodes.road].forEach(n=>panels[1].append(n));
    [nodes.payment,nodes.submit,nodes.status,nodes.wa,nodes.fine].forEach(n=>panels[2].append(n));
    host.insertBefore(progressText,panels[0]);
    host.insertBefore(actions,panels[2].nextSibling);
    let active=0;
    function show(index){
      active=Math.max(0,Math.min(2,index));
      panels.forEach((p,i)=>p.hidden=i!==active);
      progressItems.forEach((p,i)=>{p.classList.toggle('active',i===active);p.classList.toggle('complete',i<active);});
      back.hidden=active===0;
      next.hidden=active===2;
      progressText.textContent='Step '+(active+1)+' of 3 · '+steps[active];
      if(active===2){nodes.submit.scrollIntoView?.({block:'nearest',behavior:'smooth'});}
    }
    function validateDelivery(){
      const fields=[byId('liveCheckoutName'),byId('liveCheckoutPhone'),byId('liveCheckoutAddress')];
      for(const f of fields){
        f.required=true;
        if(!f.value.trim()){f.focus();f.reportValidity?.();return false;}
      }
      if(fields[0].value.trim().length<2||fields[1].value.trim().length<7||fields[2].value.trim().length<5){
        byId('liveCheckoutStatus').textContent='Please check the recipient name, phone number and complete delivery address.';
        return false;
      }
      const km=Number(byId('liveCheckoutKm').value),road=Number(byId('liveCheckoutRoad').value);
      if(!Number.isFinite(km)||km<0||km>10000||!Number.isFinite(road)||road<0){
        byId('liveCheckoutStatus').textContent='Please enter a valid delivery distance and road surcharge.';
        byId('liveCheckoutKm').focus();return false;
      }
      return true;
    }
    back.addEventListener('click',()=>show(active-1));
    next.addEventListener('click',()=>{
      if(active===0&&!host.querySelector('.v3-cart-row')){byId('liveCheckoutStatus').textContent='Add at least one product before checkout.';return;}
      if(active===1&&!validateDelivery())return;
      show(active+1);
    });
    show(0);
  }

  function initSellerProductWizard(){
    const root=document.getElementById('sellerProductPanel');
    if(!root||root.dataset.productWizard==='ready')return;
    const byId=id=>document.getElementById(id);
    const labels={
      shop:byId('sellerProductShop')?.closest('label'),
      name:byId('sellerProductName')?.closest('label'),
      category:byId('sellerProductCategory')?.closest('label'),
      description:byId('sellerProductDescription')?.closest('label'),
      price:byId('sellerProductPrice')?.closest('label'),
      stock:byId('sellerProductStock')?.closest('label'),
      photo:byId('sellerProductPhoto')?.closest('label'),
      preview:byId('sellerProductPhotoPreview')?.parentElement,
      save:byId('sellerProductSaveButton'),
      status:byId('sellerProductStatus')
    };
    if(Object.values(labels).some(n=>!n))return;
    root.dataset.productWizard='ready';
    const steps=['Details','Price & Stock','Product Photo'];
    const progress=document.createElement('div');progress.className='useme-checkout-progress';progress.setAttribute('aria-label','Product setup progress');
    const progressItems=steps.map((label,i)=>{const n=document.createElement('div');n.className='useme-checkout-progress-item';const c=document.createElement('span');c.textContent=String(i+1);const b=document.createElement('b');b.textContent=label;n.append(c,b);progress.append(n);return n});
    const panels=steps.map((label,i)=>{const p=document.createElement('section');p.className='useme-checkout-step';p.dataset.productStep=String(i);p.setAttribute('aria-label',label);const h=document.createElement('h3');h.textContent=['Product details','Set your price and available stock','Add a genuine product photo'][i];const d=document.createElement('p');d.className='useme-checkout-step-note';d.textContent=['Choose the shop and describe the exact product.','Set the customer selling price and the real quantity available.','Upload a clear photo of the exact item before saving the draft.'][i];p.append(h,d);return p});
    const actions=document.createElement('div');actions.className='useme-checkout-actions';
    const back=document.createElement('button');back.type='button';back.className='btn soft';back.textContent='← Back';
    const next=document.createElement('button');next.type='button';next.className='btn';next.textContent='Continue →';actions.append(back,next);
    const note=document.createElement('p');note.className='useme-checkout-progress-text';note.setAttribute('aria-live','polite');
    const anchor=labels.shop.parentNode;anchor.insertBefore(progress,labels.shop);
    panels.forEach(p=>anchor.insertBefore(p,labels.shop));
    panels[0].append(labels.shop,labels.name,labels.category,labels.description);
    panels[1].append(labels.price,labels.stock);
    panels[2].append(labels.photo,labels.preview,labels.save,labels.status);
    anchor.insertBefore(note,panels[0]);anchor.insertBefore(actions,panels[2].nextSibling);
    let active=0;
    function show(i){active=Math.max(0,Math.min(2,i));panels.forEach((p,j)=>p.hidden=j!==active);progressItems.forEach((p,j)=>{p.classList.toggle('active',j===active);p.classList.toggle('complete',j<active)});back.hidden=active===0;next.hidden=active===2;note.textContent='Step '+(active+1)+' of 3 · '+steps[active]}
    function validate(){if(active===0){if(!byId('sellerProductShop').value){byId('sellerProductShop').focus();return false}if(byId('sellerProductName').value.trim().length<2){byId('sellerProductName').focus();byId('sellerProductName').reportValidity?.();return false}}if(active===1){const price=Number(byId('sellerProductPrice').value),stock=Number(byId('sellerProductStock').value);if(!(price>0)){byId('sellerProductPrice').focus();return false}if(!Number.isInteger(stock)||stock<0){byId('sellerProductStock').focus();return false}}if(active===2){const f=byId('sellerProductPhoto').files?.[0];if(!f){byId('sellerProductPhoto').focus();byId('sellerProductStatus').textContent='Choose a genuine product photo before saving.';return false}}return true}
    back.addEventListener('click',()=>show(active-1));next.addEventListener('click',()=>{if(validate())show(active+1)});show(0);
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{initGuidedCheckout();initSellerProductWizard()},{once:true});
  else{initGuidedCheckout();initSellerProductWizard()}
  window.addEventListener('pageshow',()=>{initGuidedCheckout();initSellerProductWizard()});
  const originalGo=window.go;
  if(typeof originalGo==='function'&&!originalGo.__guidedCheckout){
    const wrapped=function(page,...args){const result=originalGo.call(this,page,...args);if(page==='cart')requestAnimationFrame(initGuidedCheckout);if(page==='seller')requestAnimationFrame(initSellerProductWizard);return result;};
    wrapped.__guidedCheckout=true;window.go=wrapped;
  }
})();