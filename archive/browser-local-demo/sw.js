const version='mini-task-scheduler-20261226-1'
const assets=['./','./index.html','./style.css','./app.js','./icon.svg','./manifest.json']
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets)))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('mini-task-scheduler-')&&k!==version).map(k=>caches.delete(k)))))
self.onfetch=e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith(fetch(e.request).catch(async()=>{const cache=await caches.open(version);return await cache.match(e.request,{ignoreSearch:true})||Response.error()}))
}
self.onnotificationclick=e=>{e.notification.close();e.waitUntil(clients.openWindow(self.registration.scope))}
