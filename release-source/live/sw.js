const CACHE='use-me-static-v27-owner-standalone';const CORE=['/index.html','/owner-app.html','/manifest.webmanifest','/owner-manifest.webmanifest','/icon.svg','/assets/useme-reference.svg'];self.addEventListener('install',event=>{event.waitUntil((async()=>{const cache=await caches.open(CACHE);await Promise.allSettled(CORE.map(async path=>{const r=await fetch(path,{cache:'reload'});if(r.ok)await cache.put(path,r)}));await self.skipWaiting()})())});self.addEventListener('activate',event=>{event.waitUntil((async()=>{const names=await caches.keys();await Promise.all(names.filter(n=>n!==CACHE&&n.startsWith('use-me-')).map(n=>caches.delete(n)));await self.clients.claim()})())});self.addEventListener('fetch',event=>{const request=event.request;if(request.method!=='GET')return;const url=new URL(request.url);if(url.origin!==self.location.origin)return;if(request.mode==='navigate'){event.respondWith((async()=>{const ownerPath=url.pathname==='/owner'||url.pathname.startsWith('/owner/');const cacheKey=ownerPath?'/owner-app.html':'/index.html';try{const response=await fetch(request);if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(cacheKey,copy)).catch(()=>{}))}return response}catch(e){return(await caches.match(cacheKey))||Response.error()}})());return}if(url.pathname.startsWith('/assets/')||url.pathname==='/icon.svg'||url.pathname==='/manifest.webmanifest'){event.respondWith((async()=>{try{const response=await fetch(request,{cache:'no-store'});if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,copy)).catch(()=>{}))}return response}catch(e){return(await caches.match(request))||Response.error()}})())}});
self.addEventListener('push', event => {
 let data={};
 try{if(event.data)data=event.data.json()||{}}catch(e){data={}}
 const title=typeof data.title==='string'&&data.title.length<110?data.title:'USE ME · Order alert';
 const body=typeof data.body==='string'?data.body.slice(0,240):'New USE ME order update. Open your Owner Dashboard.';
 const path=typeof data.url==='string'&&(/^\/seller(\?|$)|^\/owner$/.test(data.url))?data.url:'/owner';
 event.waitUntil(self.registration.showNotification(title,{
  body,icon:'/icon.svg',badge:'/icon.svg',tag:'useme-order-'+path.slice(-40),
  renotify:true,data:{url:path}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const path=event.notification.data?.url||'/owner';
  const safe=/^\/seller(\?|$)|^\/owner$/.test(path)?path:'/owner';
  const target=new URL(safe,self.location.origin);
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=windows.find(w=>new URL(w.url).origin===target.origin);
  if(existing){if('navigate'in existing)await existing.navigate(target.href);return existing.focus()}
  return self.clients.openWindow(target.href);
 })());
});
