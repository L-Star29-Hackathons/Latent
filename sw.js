
const prefix='latent-'+self.registration.scope+'-'
const key=prefix+'c91bcbdafb31e545'
const files=["./","./index.html","./licenses.txt","./latent.svg","./assets/benchmark.worker-C8EbGI2t.js","./assets/geist-latin-wght-normal-BQdwXu15.woff2","./assets/ibm-plex-mono-latin-400-normal-pQfRb10J.woff2","./assets/index-DkJBUkXg.css","./assets/index-DXQkvnZJ.js"]
self.addEventListener('install',event=>event.waitUntil(caches.open(key).then(c=>c.addAll(files))))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const old of await caches.keys())if(old.startsWith(prefix)&&old!==key)await caches.delete(old)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||!event.request.url.startsWith(self.registration.scope))return
 // Only the build's public, same-origin files are cached. Vite varies asset headers by Origin.
 event.respondWith(caches.open(key).then(async c=>(await c.match(event.request,{ignoreVary:true}))||fetch(event.request)))
})
