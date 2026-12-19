const CACHE="rts-v09-pwa-017";
const ASSETS=["./index.html","./drive.html","./game.css","./game.js","./sign-data.js","./road-signs.js","./road-engine.js","./camera.js","./free-drive.js","./kyoto-game.js","./economy.js","./manifest.webmanifest","./icon192.png","./icon512.png","./legacy.html","./drive-legacy.html"];
// Keep the installed game intact if the CDN is still serving parts of the previous release.
const MARKERS={"./index.html":'name="rts-release" content="cache017"', "./drive.html":'name="rts-release" content="cache017"', "./game.js":"cache017 · 真上俯瞰・実道路の標識・信号", "./game.css":"cache016 real regulation HUD","./sign-data.js":"cache016 OSM road regulations","./road-signs.js":"cache016 real OSM regulation signs","./camera.js":"cache013 low rear camera","./free-drive.js":"cache015 left-hand traffic"};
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
