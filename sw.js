const CACHE="rts-v09-pwa-012";
const ASSETS=["./index.html","./drive.html","./game.css","./game.js","./road-engine.js","./camera.js","./kyoto-game.js","./economy.js","./manifest.webmanifest","./icon192.png","./icon512.png","./legacy.html","./drive-legacy.html"];
// Keep the installed game intact if the CDN is still serving parts of the previous release.
const MARKERS={"./index.html":'name="rts-release" content="cache012"', "./drive.html":'name="rts-release" content="cache012"', "./game.js":"cache012 · 自車後方追従", "./game.css":"cache012 rear chase","./camera.js":"Chase camera is above and behind"};
async function install(){
 const cache=await caches.open(CACHE);
 const entries=await Promise.all(ASSETS.map(async asset=>{
  const canonical=new URL(asset,self.registration.scope).href;
  const url=new URL(canonical);url.searchParams.set("rts-bundle",CACHE);
  const response=await fetch(url.href,{cache:"reload"});
  if(!response.ok)throw Error("Incomplete RTS bundle: "+asset);
  if(MARKERS[asset]&&!(await response.clone().text()).includes(MARKERS[asset]))throw Error("Previous RTS asset still served: "+asset);
  return [canonical,response];
 }));
 await Promise.all(entries.map(([canonical,response])=>cache.put(canonical,response)));
 await self.skipWaiting();
}
self.addEventListener("install",e=>e.waitUntil(install()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
// Never remove older caches or saves. A complete new bundle is installed before activation.
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==self.location.origin)return;
 const scope=new URL(self.registration.scope);if(!u.pathname.startsWith(scope.pathname))return;
 let relative=u.pathname.slice(scope.pathname.length);
 if(!relative)relative="index.html";
 const key="./"+relative;
 if(!ASSETS.includes(key))return;
 const canonical=new URL(key,self.registration.scope).href;
 e.respondWith(caches.open(CACHE).then(c=>c.match(canonical)).then(hit=>hit||fetch(r)));
});
