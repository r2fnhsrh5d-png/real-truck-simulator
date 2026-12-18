const assert=require('node:assert/strict');
require('../kyoto-game.js');require('../road-engine.js');require('../economy.js');require('../free-drive.js');
const D=RTSFreeDrive,R=RTSRoad,spec=RTSEconomy.spec('kei'),near=(a,b,e=1e-6)=>Math.abs(a-b)<e;
const old={...R.initial(),to:R.A[R.initial().node][0].to,offset:4};
let v=D.migrate(old),p=R.pose(old);assert(near(v.heading,p.heading));assert(near(Math.hypot(v.x-p.x,v.y-p.y),R.edge(old.node,old.to).w/4));assert.equal(v.laneVersion,1);assert.deepEqual(D.migrate(v),v);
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

// Independent sign convention: for eastbound driving the left lane is north;
// for southbound driving the left lane is east, and reversing direction swaps sides.
for(const [a,b,expect] of [
 [[0,0],[10,0],[5,-2]], [[10,0],[0,0],[5,2]],
 [[0,0],[0,10],[2,5]], [[0,10],[0,0],[-2,5]]
]){
 const pt=D.lanePoint(a,b,.5,8);assert(near(pt[0],expect[0])&&near(pt[1],expect[1]));
 const opposite=D.lanePoint(b,a,.5,8);assert(near(Math.hypot(pt[0]-opposite[0],pt[1]-opposite[1]),4));
}
const init=D.initial(),road=D.nearest(init.x,init.y);
assert(near(road.l,road.w/4));assert((init.x-road.x)*Math.sin(init.heading)-(init.y-road.y)*Math.cos(init.heading)>0);
const startNode=R.initial().node,e=R.A[startNode].slice().sort((a,b)=>b.d-a.d)[0],from=R.N[startNode],to=R.N[e.to],heading=R.angle(startNode,e.to),mid=D.lanePoint(from,to,.5,e.w);
for(const [target,h,pos] of [[e.to,heading,mid],[startNode,heading+Math.PI,D.lanePoint(to,from,.5,e.w)]]){
 const r=D.remaining({...init,x:pos[0],y:pos[1],heading:h},target);assert(r.points.length>=2);
 assert(Math.hypot(r.points[0][0]-pos[0],r.points[0][1]-pos[1])<.01,'nav begins in the correct lane');
 const center=R.N[target],end=r.points[1];assert((end[0]-center[0])*Math.sin(h)-(end[1]-center[1])*Math.cos(h)>0,'nav stays left up to next node');
}
const off={...init,x:init.x+10,y:init.y+10,laneVersion:1};assert.equal(D.migrate(off).x,off.x);assert.equal(D.migrate(off).y,off.y);
console.log('left lane four bearings, paired opposing traffic separation, spawn offset, one-time migration, left-lane navigation both directions PASS');
