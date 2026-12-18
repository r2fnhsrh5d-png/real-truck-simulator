/* Original RTS driving rules. Distances are metres, speeds km/h, layout is game-only. */
(function(root){
"use strict";
const G=root.KYOTO, N=G.nodes, A=N.map(()=>[]);
const dist=(a,b)=>Math.hypot(N[a][0]-N[b][0],N[a][1]-N[b][1]);
for(const [a,b,w] of G.edges){const d=dist(a,b);A[a].push({to:b,d,w});A[b].push({to:a,d,w});}
const edge=(a,b)=>A[a].find(x=>x.to===b);
const normalize=a=>Math.atan2(Math.sin(a),Math.cos(a));
const angle=(a,b)=>Math.atan2(N[b][1]-N[a][1],N[b][0]-N[a][0]);
function path(start,end){
 const d=N.map(()=>Infinity),prev=N.map(()=>-1),done=new Set();d[start]=0;
 for(let i=0;i<N.length;i++){
  let u=-1;for(let j=0;j<N.length;j++)if(!done.has(j)&&(u===-1||d[j]<d[u]))u=j;
  if(u<0||!Number.isFinite(d[u]))break;if(u===end)break;done.add(u);
  for(const e of A[u])if(d[u]+e.d<d[e.to]){d[e.to]=d[u]+e.d;prev[e.to]=u}
 }
 if(!Number.isFinite(d[end]))return {nodes:[],distance:Infinity};
 let nodes=[end];while(nodes[0]!==start){nodes.unshift(prev[nodes[0]])}
 return {nodes,distance:d[end]};
}
const initial=()=>({node:G.depots[0].node,to:null,offset:0,heading:-Math.PI/2,speed:0,turn:0,distance:0});
function valid(v){
 return v&&Number.isInteger(v.node)&&v.node>=0&&v.node<N.length&&(v.to===null||edge(v.node,v.to))&&Number.isFinite(v.offset)&&v.offset>=0&&(v.to===null?v.offset===0:v.offset<=edge(v.node,v.to).d+.001)&&Number.isFinite(v.heading)&&Number.isFinite(v.speed)&&v.speed>=0&&v.speed<=90&&Number.isFinite(v.distance)&&v.distance>=0;
}
function pose(v){const a=N[v.node];if(v.to===null)return {x:a[0],y:a[1],heading:v.heading};const b=N[v.to],f=v.offset/edge(v.node,v.to).d;return {x:a[0]+(b[0]-a[0])*f,y:a[1]+(b[1]-a[1])*f,heading:angle(v.node,v.to)}}
function options(v,target){
 const node=v.to===null?v.node:v.to, incoming=v.to===null?v.heading:angle(v.node,v.to), candidates=A[node].map(e=>({...e,delta:normalize(angle(node,e.to)-incoming)}));
 const guide=path(node,target).nodes[1];
 return {node,guide,candidates:candidates.sort((a,b)=>a.delta-b.delta)};
}
function choose(v,target){
 const node=v.node,incoming=v.heading,all=A[node].map(e=>({...e,delta:normalize(angle(node,e.to)-incoming)})),guided=path(node,target).nodes[1];
 if(!v.turn&&guided!==undefined)return guided;
 if(v.turn===2)return all.sort((a,b)=>Math.abs(Math.abs(a.delta)-Math.PI)-Math.abs(Math.abs(b.delta)-Math.PI))[0]?.to;
 let choices=all.filter(e=>Math.abs(e.delta)<2.75);
 if(v.turn===-1){const turn=choices.filter(e=>e.delta<-.18);if(turn.length)return turn.sort((a,b)=>a.delta-b.delta)[0].to}
 if(v.turn===1){const turn=choices.filter(e=>e.delta>.18);if(turn.length)return turn.sort((a,b)=>b.delta-a.delta)[0].to}
 return guided??all.sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))[0]?.to;
}
function advance(v,dt,input,target,spec){
 if(dt<=0||dt>.2||!valid(v)||!Number.isInteger(target))return {arrived:false,used:0};
 if(v.node===target&&v.to===null){v.speed=0;return {arrived:true,used:0}}
 const old=v.speed;
 const limit=input.cruise?36:Math.min(65,55+spec.accel*4);
 if(input.brake)v.speed=Math.max(0,old-27*dt);
 else if(input.gas||input.cruise)v.speed=Math.min(limit,old+(spec.accel*8)*dt);
 else v.speed=Math.max(0,old-5.5*dt);
 let budget=(old+v.speed)*dt/7.2,used=0,guard=0;
 while(budget>0.0001&&guard++<40){
  if(v.to===null){
   if(v.node===target){v.speed=0;return {arrived:true,used}}
   const queued=v.turn;const junction=A[v.node].length>=3||queued===2;if(!junction)v.turn=0;const next=choose(v,target);v.turn=junction?0:queued;if(next===undefined){v.speed=0;break}v.to=next;v.heading=angle(v.node,next)
  }
  const d=edge(v.node,v.to).d,remain=d-v.offset,travel=Math.min(remain,budget);
  v.offset+=travel;budget-=travel;used+=travel;v.distance+=travel;
  if(v.offset>=d-0.0001){v.node=v.to;v.to=null;v.offset=0;if(v.node===target){v.speed=0;return {arrived:true,used}}}
 }
 return {arrived:false,used};
}
function remaining(v,target){const start=v.to??v.node,p=path(start,target);return {nodes:p.nodes,distance:p.distance+(v.to===null?0:edge(v.node,v.to).d-v.offset)}}
root.RTSRoad=Object.freeze({N,A,edge,dist,angle,path,initial,valid,pose,options,advance,remaining});
})(globalThis);
