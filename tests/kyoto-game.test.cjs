const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const path=require('node:path');const root=path.resolve(__dirname,'..');const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),js=['kyoto-game.js','economy.js','road-engine.js','free-drive.js','camera.js','sign-data.js','road-signs.js','game.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8'));
let store=new Map(), clock=0, lastFrame, elems, dynamics, errors=[];
const noop=()=>{};
const ctx=new Proxy({}, {get(o,k){if(k==='measureText')return t=>({width:String(t).length*7});return ()=>{}},set(){return true}});
function setup(){
 elems=new Map();dynamics=new Map();
 class El{
  constructor(id){this.id=id;this.textContent='';this.style={};this.hidden=false;this.disabled=false;this.dataset={};this.classList={add:noop,remove:noop,toggle:noop};this.listeners={};this.value='';this.tagName='BUTTON'}
  addEventListener(name,fn){this.listeners[name]=fn}setAttribute(k,v){this[k]=v}setPointerCapture(){}
  set innerHTML(h){this._html=h;dynamics.clear();for(let m of h.matchAll(/id="([^"]+)"/g))dynamics.set(m[1],new El(m[1]));this.dynamic=[];for(let m of h.matchAll(/data-(job|own|garage)="([^"]+)"/g)){let b=new El('');b.dataset[m[1]]=m[2];this.dynamic.push(b)}}
  get innerHTML(){return this._html}querySelectorAll(q){let k=q.match(/data-([^\]]+)/)[1];return this.dynamic?.filter(b=>b.dataset[k]!==undefined)??[]}
 }
 for(let m of html.matchAll(/id="([^"]+)"/g))elems.set(m[1],new El(m[1]));
 let canvas=elems.get('map');canvas.clientWidth=390;canvas.clientHeight=844;canvas.getContext=()=>ctx;
 const doc={getElementById:id=>dynamics.get(id)??elems.get(id)??null,addEventListener:noop,hidden:false};
 const context={console,JSON,Math,Set,Map,document:doc,window:{addEventListener:noop},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},ResizeObserver:class{observe(){}},navigator:{},performance:{now:()=>clock},requestAnimationFrame:fn=>{lastFrame=fn},devicePixelRatio:1,setTimeout:()=>1,clearTimeout:noop};
 vm.createContext(context);for(let script of js)vm.runInContext(script,context);
 return context;
}
function el(id){return dynamics.get(id)??elems.get(id)}
function frame(dt=.1){clock+=dt*1000;lastFrame(clock)}
const event={pointerId:1,preventDefault:noop};
const hold=id=>el(id).listeners.pointerdown(event),release=id=>el(id).listeners.pointerup(event);
const run=n=>{for(let i=0;i<n;i++)frame()};
const saved=()=>JSON.parse(store.get('rts.kyoto.delivery.v2'));
const persist=()=>{el('menu').onclick();el('saveNow').onclick();el('close').onclick()};
let c=setup();for(let i=0;i<c.KYOTO.depots.length;i++)for(let j=0;j<c.KYOTO.depots.length;j++){const a=c.KYOTO.depots[i].node,b=c.KYOTO.depots[j].node,r=c.RTSRoad.path(a,b);assert(Number.isFinite(r.distance));assert.equal(r.nodes[0],a);assert.equal(r.nodes.at(-1),b)}
assert.equal(el('cash').textContent,'¥60,000');assert.equal(el('primary').textContent,'車両を選んで自由走行');
assert.equal(el('viewMode').textContent,'後方');assert.equal(el('compassMode').textContent,'自車基準');
el('viewMode').onclick();assert.equal(el('viewMode').textContent,'北固定');el('viewMode').onclick();assert.equal(el('viewMode').textContent,'真上');assert.equal(store.get('rts.kyoto.camera.v2'),'top');
c=setup();assert.equal(el('viewMode').textContent,'真上');el('viewMode').onclick();assert.equal(el('viewMode').textContent,'後方');
el('overview').onclick();assert.equal(el('compassMode').textContent,'北固定');el('overview').onclick();assert.equal(el('compassMode').textContent,'自車基準');
el('primary').onclick();el('rentCar').onclick();assert.equal(el('cash').textContent,'¥58,800');assert.equal(el('stage').textContent,'自由走行');assert.equal(el('controlArea').hidden,false);assert.equal(el('navigation').hidden,true);
const start=saved().v;hold('gas');frame(.4);assert(Number(el('speed').textContent)>=4,'slow frame must not slow acceleration');run(8);release('gas');hold('brake');run(12);release('brake');persist();const f=saved().v;assert(f.distance>0);assert(Math.hypot(f.x-start.x,f.y-start.y)>1);assert(Math.abs(f.heading-start.heading)<1e-7);
hold('reverse');run(10);assert.equal(el('gear').textContent,'R');release('reverse');hold('brake');run(12);release('brake');persist();const b=saved().v;assert(Math.cos(f.heading)*(b.x-f.x)+Math.sin(f.heading)*(b.y-f.y)<0);
hold('gas');hold('right');run(10);release('right');release('gas');hold('brake');run(12);release('brake');persist();const r=saved();assert(Math.abs(r.v.heading-b.heading)>.02);assert.equal(r.job,null);assert(r.fuel<30);
c=setup();assert.equal(el('cash').textContent,'¥58,800');assert.equal(el('stage').textContent,'自由走行');assert.equal(el('gear').textContent,'N');persist();assert.equal(saved().fuel,r.fuel);assert.equal(saved().v.x,r.v.x);assert.equal(saved().v.y,r.v.y);console.log('free rental, forward/reverse/brake, simultaneous steering, free roam save/reload and fuel PASS');
el('jobs').onclick();el('sheetBody').querySelectorAll('[data-job]')[0].onclick();assert(saved().job);assert.equal(el('navigation').hidden,false);assert.equal(el('gas').disabled,false);
let jobSave=saved(),heading=jobSave.v.heading;hold('gas');run(8);release('gas');hold('brake');run(12);release('brake');persist();assert(Math.abs(saved().v.heading-heading)<1e-7);
el('menu').onclick();el('cancelJob').onclick();el('confirmCancel').onclick();assert.equal(el('stage').textContent,'自由走行');assert.equal(el('cash').textContent,'¥58,800');assert.equal(el('gas').disabled,false);console.log('job nav does not steer, cancel retains rental PASS');
// Actual UI collection and payment, using valid saved positions at the facility.
el('jobs').onclick();el('sheetBody').querySelectorAll('[data-job]')[0].onclick();
let snapshot=saved(),dest=c.RTSRoad.N[c.KYOTO.depots[snapshot.job.pickup].node];snapshot.v.x=dest[0];snapshot.v.y=dest[1];store.set('rts.kyoto.delivery.v2',JSON.stringify(snapshot));c=setup();
assert.equal(el('primary').textContent,'荷積みする');assert.equal(el('gas').disabled,false);el('primary').onclick();assert.equal(el('stage').textContent,'配送中');
snapshot=saved();dest=c.RTSRoad.N[c.KYOTO.depots[snapshot.job.drop].node];snapshot.v.x=dest[0];snapshot.v.y=dest[1];store.set('rts.kyoto.delivery.v2',JSON.stringify(snapshot));c=setup();
assert.equal(el('primary').textContent,'荷降ろしする');el('primary').onclick();assert.equal(el('sheetTitle').textContent,'配送完了');const cash=el('cash').textContent;assert(Number(cash.replace(/[^0-9]/g,''))>58800);assert(JSON.parse(store.get('rts.v09.economy.v1')).active.completed);
c=setup();assert.equal(el('cash').textContent,cash);assert.equal(el('stage').textContent,'配送完了');assert.equal(el('gas').disabled,false);console.log('pickup/unload UI, reward, retained completed vehicle and reload PASS');
for(const [angle,dir] of [[-Math.PI/2,'北'],[-Math.PI/4,'北東'],[0,'東'],[Math.PI/4,'南東'],[Math.PI/2,'南'],[3*Math.PI/4,'南西'],[Math.PI,'西'],[-3*Math.PI/4,'北西']]){
 store=new Map();const v={...c.RTSRoad.initial(),heading:angle};store.set('rts.kyoto.delivery.v2',JSON.stringify({schema:2,v,job:null,fuel:0,completed:0,elapsed:0,active:'',summary:null}));setup();assert.equal(el('headingText').textContent,'車両：'+dir);frame();assert.equal(el('compassMode').textContent,'自車基準');
}
console.log('all 8 geographic headings and backward-compatible old saves PASS');
