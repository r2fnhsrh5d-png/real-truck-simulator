const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const path=require('node:path');const root=path.resolve(__dirname,'..');const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),js=['kyoto-game.js','economy.js','road-engine.js','camera.js','game.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8'));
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
let c=setup();for(let i=0;i<c.KYOTO.depots.length;i++)for(let j=0;j<c.KYOTO.depots.length;j++){const a=c.KYOTO.depots[i].node,b=c.KYOTO.depots[j].node,r=c.RTSRoad.path(a,b);assert(Number.isFinite(r.distance));assert.equal(r.nodes[0],a);assert.equal(r.nodes.at(-1),b)};assert.equal(el('cash').textContent,'¥60,000');assert.equal(el('primary').textContent,'配送案件を見る');
assert.equal(el('headingText').textContent,'車両：北');
assert.equal(el('viewMode').textContent,'後方');assert.equal(el('compassMode').textContent,'自車基準');
el('viewMode').onclick();assert.equal(el('viewMode').textContent,'北固定');el('viewMode').onclick();assert.equal(el('viewMode').textContent,'真上');assert.equal(store.get('rts.kyoto.camera.v2'),'top');
c=setup();assert.equal(el('viewMode').textContent,'真上');el('viewMode').onclick();assert.equal(el('viewMode').textContent,'後方');
el('overview').onclick();assert.equal(el('overview').textContent,'追従');assert.equal(el('compassMode').textContent,'北固定');el('overview').onclick();assert.equal(el('overview').textContent,'全体');assert.equal(el('viewMode').textContent,'後方');
console.log('chase compass, three view modes, saved view and overview PASS');
frame();
el('primary').onclick();let jobs=el('sheetBody').querySelectorAll('[data-job]');assert(jobs.length>=2);jobs[0].onclick();el('rentCar').onclick();assert.equal(el('cash').textContent,'¥58,800');assert.equal(el('primary').textContent,'荷積みする');el('primary').onclick();assert.equal(el('stage').textContent,'配送中');
el('cruise').onclick();for(let i=0;i<40;i++)frame();assert(Number(el('speed').textContent)>0);assert.equal(el('cruise').textContent,'定速 ON');console.log('rental, pickup, driving PASS',el('jobDetail').textContent);
let stored=JSON.parse(store.get('rts.kyoto.delivery.v2'));assert(stored.v.distance>0);c=setup();assert.equal(el('cash').textContent,'¥58,800');assert.equal(el('stage').textContent,'配送中');assert.equal(Number(el('speed').textContent),0);el('cruise').onclick();
for(let i=0;i<30000&&el('primary').hidden;i++)frame();assert.equal(el('primary').textContent,'荷降ろしする');el('primary').onclick();assert.equal(el('sheetTitle').textContent,'配送完了');const cash=el('cash').textContent;assert(Number(cash.replace(/[^0-9]/g,''))>58800);const saved=JSON.parse(store.get('rts.v09.economy.v1'));assert(saved.active.completed);c=setup();assert.equal(el('cash').textContent,cash);assert.equal(el('stage').textContent,'配送完了');console.log('reload, destination, settlement, persistence PASS',cash);
el('primary').onclick();el('nextJob').onclick();assert(el('sheetBody').querySelectorAll('[data-job]').length>=2);el('sheetBody').querySelectorAll('[data-job]')[0].onclick();el('rentCar').onclick();assert.equal(el('stage').textContent,'集荷へ移動');console.log('second job PASS');
console.log('ALL SIMULATED GAME TESTS PASS');

const previousStore=store;for(const [angle,dir] of [[-Math.PI/2,'北'],[-Math.PI/4,'北東'],[0,'東'],[Math.PI/4,'南東'],[Math.PI/2,'南'],[3*Math.PI/4,'南西'],[Math.PI,'西'],[-3*Math.PI/4,'北西']]){
 store=new Map();const v={...c.RTSRoad.initial(),heading:angle};
 store.set('rts.kyoto.delivery.v2',JSON.stringify({schema:2,v,job:null,fuel:0,completed:0,elapsed:0,active:'',summary:null}));setup();
 assert.equal(el('headingText').textContent,'車両：'+dir);frame();assert.equal(el('compassMode').textContent,'自車基準');
}
store=previousStore;console.log('all 8 geographic headings PASS');
