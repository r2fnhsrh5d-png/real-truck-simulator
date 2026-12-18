// cache016 real OSM regulation signs: rendered sign boards are illustrative, not surveyed pole coordinates.
(function(root){"use strict";
const data=root.RTSSignData,G=root.KYOTO,R=root.RTSRoad,D=root.RTSFreeDrive;
const key=(a,b)=>Math.min(a,b)+':'+Math.max(a,b),roads=new Map(data.roads.map(r=>[key(...r),r])),boards=[],seen=new Set();
const angle=(a,b)=>Math.atan2(R.N[b][1]-R.N[a][1],R.N[b][0]-R.N[a][0]);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function outgoing(a,b){const r=roads.get(key(a,b));return r&&(!r[3]||r[0]===a)}
function board(a,b,kind,value,r,offset=0){
 const p=R.N[a],q=R.N[b],d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<3)return;
 const h=angle(a,b),w=R.edge(a,b).w,dist=Math.min(d*.45,5+offset),k=[a,b,kind].join(':');if(seen.has(k))return;seen.add(k);
 boards.push({kind,value,x:p[0]+Math.cos(h)*dist+Math.sin(h)*(w/2+.75),y:p[1]+Math.sin(h)*dist-Math.cos(h)*(w/2+.75),heading:h,road:r[5],name:r[4],approx:true});
}
for(const r of data.roads){
 const [a,b,limit,oneway]=r;
 for(const [from,to] of oneway?[[a,b]]:[[a,b],[b,a]]){
  const prior=R.A[from].filter(e=>e.to!==to&&outgoing(e.to,from)).map(e=>roads.get(key(e.to,from)));
  const junction=R.A[from].length>=3;
  if(limit&&(junction||!prior.some(q=>q[2]===limit&&q[4]===r[4])))board(from,to,'speed',limit,r);
  // Only display one-way regulatory signs at actual junctions / entrances.
  if(oneway&&(junction||!prior.some(q=>q[3]&&q[4]===r[4])))board(from,to,'oneway',null,r,limit?4:0);
 }
}
for(const n of data.controls){
 const {node:a,x,y,kind}=n;if(kind!=='traffic_signals'&&kind!=='stop')continue;
 // Model a signal for each mapped approaching road; position on the left shoulder,
 // anchored to the mapped intersection rather than a random sign location.
 for(const e of R.A[a]){
  if(!outgoing(e.to,a))continue;
  const q=R.N[e.to],h=angle(e.to,a),d=Math.hypot(q[0]-x,q[1]-y),dist=Math.min(kind==='stop'?4:2,d*.4);
  if(d<3)continue;
  const off=e.w/2+.7,sx=x-Math.cos(h)*dist+Math.sin(h)*off,sy=y-Math.sin(h)*dist-Math.cos(h)*off;
  boards.push({kind:kind==='stop'?'stop':'signal',x:sx,y:sy,heading:h,sourceId:n.id,name:n.name,approx:true});
 }
}
function roadAt(p){
 const near=D.nearest(p.x,p.y);
 if(!near||near.l>near.w/2+1)return null;
 const r=roads.get(key(near.a,near.b));if(!r)return null;
 const heading=angle(r[0],r[1]),delta=Math.abs(wrap(p.heading-heading));
 // A perpendicular adjacent road or intersection must not expose a misleading sign.
 if(delta>Math.PI/3&&delta<2*Math.PI/3)return null;
 return {limit:r[2],oneway:r[3],wrongWay:r[3]&&delta>Math.PI/2,name:r[4],road:r[5]};
}
function visible(p,range=95){
 return boards.filter(b=>Math.hypot(b.x-p.x,b.y-p.y)<range);
}
function signalColor(b,seconds){
 // Illustrative, synchronized approximate timing; not a real signal phase feed.
 const phase=(seconds+(b.sourceId%37))%52,vertical=Math.abs(Math.sin(b.heading))>=Math.abs(Math.cos(b.heading));
 return vertical?(phase<23?'red':phase<26?'red':phase<49?'green':'amber'):(phase<23?'green':phase<26?'amber':'red');
}
root.RTSRoadSigns=Object.freeze({boards,roadAt,visible,signalColor,data});
})(globalThis);
