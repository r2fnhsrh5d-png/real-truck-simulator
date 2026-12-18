// cache013 free driving: continuous coordinates, signed velocity, navigation is advisory.
(function(root){"use strict";
const R=root.RTSRoad,G=root.KYOTO,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const bounds=R.N.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[Infinity,Infinity,-Infinity,-Infinity]);
function nearest(x,y){
 let best=null;
 for(const [a,b,w] of G.edges){const p=R.N[a],q=R.N[b],dx=q[0]-p[0],dy=q[1]-p[1],d=Math.hypot(dx,dy);
  if(!d)continue;const f=clamp(((x-p[0])*dx+(y-p[1])*dy)/(d*d),0,1),px=p[0]+f*dx,py=p[1]+f*dy,l=Math.hypot(x-px,y-py);
  if(!best||l<best.l)best={a,b,w,d,f,x:px,y:py,l};
 }return best
}
function initial(){const v=migrate(R.initial()),e=R.A[v.node].slice().sort((a,b)=>b.d-a.d)[0];if(e)v.heading=R.angle(v.node,e.to);return v}
function valid(v){
 if(v?.x===undefined&&v?.y===undefined)return R.valid(v);
 return !!v&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&v.x>=bounds[0]-20&&v.x<=bounds[2]+20&&v.y>=bounds[1]-20&&v.y<=bounds[3]+20&&Number.isFinite(v.heading)&&Number.isFinite(v.speed)&&v.speed>=-20&&v.speed<=90&&Number.isFinite(v.distance)&&v.distance>=0;
}
function migrate(v){
 if(!valid(v))throw Error('走行セーブが不正です');
 const p=v.x===undefined?R.pose(v):v;
 return {...v,x:p.x,y:p.y,heading:wrap(p.heading),speed:0,turn:0,steer:0}
}
const pose=v=>({x:v.x,y:v.y,heading:v.heading});
const towards=(old,wanted,max)=>old+clamp(wanted-old,-max,max);
function advance(v,dt,input,spec){
 if(!valid(v)||!Number.isFinite(dt)||dt<=0||dt>.2)return {used:0};
 const old=v.speed,road=nearest(v.x,v.y),offroad=road.l>road.w/2+1.2,forwardLimit=offroad?18:Math.min(65,55+spec.accel*4);
 const direction=input.forward&&!input.reverse?1:input.reverse&&!input.forward?-1:0;
 const target=input.brake?0:direction===1?forwardLimit:direction===-1?-14:0;
 const opposed=direction!==0&&old*direction<0;
 const wanted=opposed?0:target;
 v.speed=towards(old,wanted,dt*(input.brake||opposed?32:direction?spec.accel*(direction===1?8:6):5.5));
 v.steer=towards(Number.isFinite(v.steer)?v.steer:0,clamp(input.steer||0,-1,1),dt*5);
 const move=(old+v.speed)*dt/7.2;
 const wheelbase=spec.id==='trailer'?5:spec.id==='heavy'?5.8:spec.id==='medium'?4.5:spec.id==='small'?3.4:2.5;
 const delta=move*Math.tan(v.steer*.58/(1+Math.abs(v.speed)/100))/wheelbase;
 const mid=v.heading+delta/2;
 const x=clamp(v.x+Math.cos(mid)*move,bounds[0]-18,bounds[2]+18),y=clamp(v.y+Math.sin(mid)*move,bounds[1]-18,bounds[3]+18);
 const used=Math.hypot(x-v.x,y-v.y);
 v.x=x;v.y=y;v.heading=wrap(v.heading+delta);v.distance+=used;
 if(used<Math.abs(move)*.1&&Math.abs(move)>.001)v.speed=0;
 const a=nearest(x,y);
 // Keep the previous schema's road anchor fields for backwards compatibility.
 v.node=a.a;v.to=a.b;v.offset=a.f*a.d;
 return {used,offroad:a.l>a.w/2+1.2}
}
const at=(v,target)=>Number.isInteger(target)&&Math.hypot(v.x-R.N[target][0],v.y-R.N[target][1])<=12&&Math.abs(v.speed)<1.5;
let routeCache=new Map(),cacheTarget=null;
function path(a,t){if(cacheTarget!==t){routeCache.clear();cacheTarget=t}if(!routeCache.has(a))routeCache.set(a,R.path(a,t));return routeCache.get(a)}
function remaining(v,target){
 if(!Number.isInteger(target))return {points:[],distance:0};
 const goal=R.N[target],straight=Math.hypot(v.x-goal[0],v.y-goal[1]);
 if(straight<=12)return {points:[goal],distance:straight};
 const n=nearest(v.x,v.y),pa=path(n.a,target),pb=path(n.b,target),da=n.f*n.d+pa.distance,db=(1-n.f)*n.d+pb.distance,chosen=da<=db?pa:pb;
 return {points:[[n.x,n.y],...chosen.nodes.map(i=>R.N[i])],distance:n.l+Math.min(da,db)};
}
root.RTSFreeDrive=Object.freeze({initial,migrate,valid,pose,advance,at,remaining,nearest,bounds});
})(globalThis);
