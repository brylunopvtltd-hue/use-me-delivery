(() => {
  'use strict';
  const overlay=document.getElementById('usemeServicesOverlay');
  const toggle=document.querySelector('nav.bottom.ref3-bottom [data-page="services"]');
  let lastFocus=null;
  window.usemeShowServicesMenu=function(){
    if(!overlay)return;
    lastFocus=document.activeElement;
    overlay.hidden=false;
    if(toggle){toggle.setAttribute('aria-expanded','true');toggle.classList.add('active')}
    const focusTarget=overlay.querySelector('.useme-sheet-close');
    if(focusTarget)focusTarget.focus({preventScroll:true});
  };
  window.usemeHideServicesMenu=function(){
    if(!overlay||overlay.hidden)return;
    overlay.hidden=true;
    if(toggle){toggle.setAttribute('aria-expanded','false');if(!['ride','send','b2b','placeorder'].some(id=>document.getElementById(id)?.classList.contains('active')))toggle.classList.remove('active')}
    if(lastFocus && lastFocus.isConnected && typeof lastFocus.focus==='function')lastFocus.focus({preventScroll:true});
    lastFocus=null;
  };
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!overlay?.hidden)window.usemeHideServicesMenu()});
})();
