const assert=require('node:assert/strict');
require('../kyoto-game.js');require('../road-engine.js');require('../economy.js');require('../free-drive.js');
const D=RTSFreeDrive,R=RTSRoad,spec=RTSEconomy.spec('kei'),near=(a,b,e=1e-6)=>Math.abs(a-b)<e;
const old={...R.initial(),to:R.A[R.initial().node][0].to,offset:4};
let v=D.migrate(old),p=R.pose(old);assert(near(v.x,p.x)&&near(v.y,p.y)&&near(v.heading,p.heading));
function run(v,input,seconds){for(let i=0;i<seconds*20;i++)D.advance(v,.05,input,spec)}
v={...D.initial(),heading:-Math.PI/2};const start={...v};run(v,{forward:true},1);assert(v.y<start.y&&near(v.x,start.x));assert(v.speed>0);
run(v,{brake:true},1);assert.equal(v.speed,0);
const front=v.y;run(v,{reverse:true},1);assert(v.y>front&&v.speed<0);assert(near(v.heading,start.heading));
run(v,{brake:true},1);assert.equal(v.speed,0);
const a={...v},b={...v};run(a,{forward:true,steer:1},1.5);run(b,{forward:true,steer:-1},1.5);
assert(a.x>v.x&&a.heading>v.heading);assert(b.x<v.x&&b.heading<v.heading);
const r={...v};run(r,{reverse:true,steer:1},1.5);assert(r.heading<v.heading&&r.speed<0);
const held={...v};run(held,{steer:1},1);assert(near(held.heading,v.heading));assert.equal(held.speed,0);
run(a,{brake:true},3);assert.equal(a.speed,0);assert(D.valid(a));
const goal=KYOTO.depots[4].node;assert(D.remaining(a,goal).distance>0);const target=R.N[goal];assert(D.at({...a,x:target[0],y:target[1],speed:0},goal));assert(!D.at({...a,x:target[0],y:target[1],speed:6},goal));
console.log('continuous forward, reverse, left/right, reverse steering, braking, standing steering, old save migration, advisory route, stopped delivery target PASS');
