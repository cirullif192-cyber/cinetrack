self.addEventListener('install',e=>{e.waitUntil(caches.open('ct-v1').then(c=>c.addAll(['./','index.html','manifest.json','icon-192.png'])));self.skipWaiting();});
self.addEventListener('fetch',e=>{if(e.request.url.includes('api.github.com'))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));});
