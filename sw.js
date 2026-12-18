const CACHE="rts-v09-pwa-009";
const BASE=["./index.html","./manifest.webmanifest","./icon192.png","./icon512.png"];
const ASSETS=[...BASE,"./drive.html"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
// Retain prior caches until a verified rollback/cleanup mechanism exists.
self.addEventListener("activate",e=>e.waitUntil(Promise.resolve()));
// Select a complete bundle once per worker lifetime; never mix cached versions.
let selected;
async function selectBundle(){
 const prior=(await caches.keys()).filter(k=>/^rts-v09-pwa-\d{3}$/.test(k)&&k<CACHE).sort().reverse();
 for(const name of [CACHE,...prior]){
  const cache=await caches.open(name);
  if((await Promise.all((name>= "rts-v09-pwa-007"?ASSETS:BASE).map(key=>cache.match(key)))).every(Boolean))return {cache,name};
 }
 return null;
}
async function cachedAsset(key){
 const bundle=await (selected??=selectBundle());
 return bundle&&!(key==="./drive.html"&&bundle.name<"rts-v09-pwa-007")?bundle.cache.match(key):undefined;
}
self.addEventListener("fetch",e=>{
 const r=e.request;
 if(r.method!=="GET"||new URL(r.url).origin!==self.location.origin)return;
 if(r.mode==="navigate"){
  const drive=new URL(r.url).pathname.endsWith("/drive.html");
  e.respondWith(cachedAsset(drive?"./drive.html":"./index.html").then(hit=>hit|| (drive?new Response("走行試験版はまだ端末に保存されていません。オンラインで再度起動してください。",{status:503,headers:{"Content-Type":"text/plain;charset=utf-8"}}):fetch(r))));
 }else{
  e.respondWith(cachedAsset(r).then(hit=>hit||fetch(r)));
 }
});
