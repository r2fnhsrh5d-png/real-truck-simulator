const CACHE="rts-v09-pwa-010";
const ASSETS=["./index.html","./drive.html","./game.css","./game.js","./road-engine.js","./kyoto-game.js","./economy.js","./manifest.webmanifest","./icon192.png","./icon512.png","./legacy.html","./drive-legacy.html"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
// Never remove older caches or saves. A complete new bundle is installed before activation.
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==self.location.origin)return;
 const scope=new URL(self.registration.scope);if(!u.pathname.startsWith(scope.pathname))return;
 let relative=u.pathname.slice(scope.pathname.length);
 if(!relative)relative="index.html";
 const key="./"+relative;
 if(!ASSETS.includes(key))return;
 e.respondWith(caches.open(CACHE).then(c=>c.match(key)).then(hit=>hit||fetch(r)));
});
