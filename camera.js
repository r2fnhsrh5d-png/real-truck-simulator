// World: east +X, south +Y. Chase camera is above and behind the vehicle.
(function(root){"use strict";
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const yawFor=heading=>wrap(-Math.PI/2-heading);
function lerpYaw(current,target,f){return wrap(current+wrap(target-current)*Math.max(0,Math.min(1,f)))}
function projector(c){
 const ca=Math.cos(c.yaw),sa=Math.sin(c.yaw),sx=c.s,ratio=c.ratio;
 return (x,y,z=0)=>{
  const dx=x-c.x,dy=y-c.y,localX=dx*ca-dy*sa,localY=dx*sa+dy*ca;
  const depth=c.chase?Math.max(.35,Math.min(4.5,1-localY/320)):1;
  const scale=sx/depth;
  return {x:c.cx+localX*scale,y:c.cy+(localY*ratio-z*(c.chase?.83:ratio===1?0:.73))*scale,scale,localY};
 }
}
const headingAngle=(heading,yaw,ratio)=>Math.atan2(Math.sin(heading+yaw)*ratio,Math.cos(heading+yaw));
function bearings(yaw,radius=27){return [-Math.PI/2,0,Math.PI/2,Math.PI].map(a=>({x:Math.cos(a+yaw)*radius,y:Math.sin(a+yaw)*radius}))}
root.RTSCamera=Object.freeze({yawFor,lerpYaw,projector,headingAngle,bearings});
})(globalThis);
