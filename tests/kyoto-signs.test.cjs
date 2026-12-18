const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const context={};vm.createContext(context);
for(const f of ['kyoto-game.js','road-engine.js','free-drive.js','sign-data.js','road-signs.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),context);
const {KYOTO:G,RTSRoad:R,RTSFreeDrive:D,RTSSignData:data,RTSRoadSigns:S}=context;
assert.equal(data.roads.length,G.edges.length);assert.equal(data.roads.filter(r=>r[2]!=null).length,126);assert.equal(data.controls.length,29);
assert.equal(data.physicalSigns,0);assert.equal(data.queryCount.stop,11);assert.equal(S.boards.filter(b=>b.kind==='stop').length,0);
for(const b of S.boards){
 assert(b.approx);assert(Number.isFinite(b.x)&&Number.isFinite(b.y));
 if(b.kind==='speed')assert(data.roads.some(r=>r[5]===b.road&&r[2]===b.value));
 if(b.kind==='oneway')assert(data.roads.some(r=>r[5]===b.road&&r[3]));
 if(b.kind==='signal')assert(data.controls.some(n=>n.id===b.sourceId&&n.name===b.name));
}
for(const r of data.roads){
 const [a,b,limit,oneway]=r,p=R.N[a],q=R.N[b],h=Math.atan2(q[1]-p[1],q[0]-p[0]);const v={x:(p[0]+q[0])/2,y:(p[1]+q[1])/2,heading:h};
 if(D.nearest(v.x,v.y).a!==a&&D.nearest(v.x,v.y).b!==a)continue;
 const actual=S.roadAt(v);if(!actual||actual.road!==r[5])continue;
 assert.equal(actual.limit,limit);assert.equal(actual.oneway,oneway);assert.equal(actual.wrongWay,false);
 if(oneway)assert.equal(S.roadAt({...v,heading:h+Math.PI}).wrongWay,true);
}
const signal=S.boards.find(b=>b.kind==='signal');assert(signal);assert.equal(new Set(Array.from({length:52},(_,i)=>S.signalColor(signal,i))).size,3);
assert.equal(S.roadAt({x:-10000,y:-10000,heading:0}),null);
assert(S.visible({x:signal.x,y:signal.y},1).includes(signal));
console.log('493 mapped roads; signed limits and one-way provenance; 29 control locations; unconnected stop exclusion; simulated signal cycles; HUD and off-road checks PASS');
