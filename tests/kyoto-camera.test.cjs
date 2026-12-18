const assert=require('node:assert/strict');require('../camera.js');const C=RTSCamera;
for(const dir of [-Math.PI/2,-Math.PI/4,0,Math.PI/4,Math.PI/2,Math.PI]){
 const yaw=C.yawFor(dir),p=C.projector({x:100,y:200,s:32,ratio:.35,cx:195,cy:570,yaw,chase:true,distance:18});
 const own=p(100,200),front=p(100+Math.cos(dir)*5,200+Math.sin(dir)*5),rear=p(100-Math.cos(dir)*5,200-Math.sin(dir)*5);
 assert(Math.abs(front.x-own.x)<1e-8);assert(front.y<own.y&&rear.y>own.y);assert(front.scale<own.scale&&rear.scale>own.scale);
 assert(Math.abs(C.headingAngle(dir,yaw,.35)+Math.PI/2)<1e-8);
 const b=C.bearings(yaw);assert.equal(b.length,4);for(const a of b)assert(Math.abs(Math.hypot(a.x,a.y)-27)<1e-8);
}
let east=C.bearings(C.yawFor(0));assert(east[0].x<-26&&Math.abs(east[0].y)<1e-8);assert(east[1].y<-26);let south=C.bearings(C.yawFor(Math.PI/2));assert(south[0].y>26);assert(south[2].y<-26);
assert(Math.abs(C.lerpYaw(Math.PI-.05,-Math.PI+.05,.5))>3.1);
console.log('6 headings face screen-up, front/rear perspective, 4 cardinal directions, shortest-angle camera rotation PASS');
