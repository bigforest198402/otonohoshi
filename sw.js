const BUILD_VERSION = "1.4.1-pwa.2-073a2d398ac1e1df";
const APP_FILES = ["app.js","audio-timing.js","backup.js","data.js","engine.js","icon-192.png","icon-512.png","icon-maskable-512.png","index.html","manifest.webmanifest","materials.js","midi-input.js","pitch.js","pwa-status.js","score-tools.js","score-view.js","style.css","timing-import.js"];
const scope = self.registration.scope;
const cachePrefix = 'otonohoshi-pwa:'+scope+':';
const cacheName = cachePrefix+BUILD_VERSION;
const files = new Set(APP_FILES.map(file=>new URL(file,scope).href));

self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll([...files].map(url=>new Request(url,{cache:'reload'})));
 })());
});

self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys()){
   if(key.startsWith(cachePrefix)&&key!==cacheName) await caches.delete(key);
  }
  await self.clients.claim();
 })());
});

self.addEventListener('message',event=>{
 if (event.data?.update===true) event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET') return;
 const url=new URL(request.url);
 const root=new URL(scope);
 if(url.origin!==root.origin) return;
 if(request.mode==='navigate'&&(url.pathname===root.pathname||url.pathname===root.pathname+'index.html')){
  event.respondWith(caches.open(cacheName).then(async cache=>
   (await cache.match(new URL('index.html',scope).href))??fetch(request)));
 }else if(files.has(url.href)){
  event.respondWith(caches.open(cacheName).then(async cache=>
   (await cache.match(request))??fetch(request)));
 }
});
