// Abyss 04: auditable temporal baseline, not pretrained or learned Roll-JEPA.
import {local,point,support,setup,frame,camera} from './optics.js';
import {world,rad} from './terrain.js';
const {sin,cos,hypot,abs,max,min,atan2,floor}=Math;
export const WHEELS=['L1','L2','L3','R3','R2','R1'];
export const LIMITS=Object.freeze({grade:5,normalMin:20,normalMax:300,loadFactor:1.3,travel:.025,
 clearance:.72,forceResidual:20,poseResidual:.025,dt:1,mass:60,auxW:110,rolling:.04,efficiency:.70});
export const ACTIONS=Object.freeze({
 straight:{name:'Forward',distance:.1,turn:0},left:{name:'Arc left',distance:.1,turn:-8*rad},
 right:{name:'Arc right',distance:.1,turn:8*rad},back:{name:'Reverse',distance:-.1,turn:0}});
export function transition(p,action,gain=1,fraction=1){
 const angle=action.turn*gain*fraction,d=action.distance*gain*fraction,mid=p.yaw+angle/2;
 const scale=abs(angle)<1e-10?1:sin(angle/2)/(angle/2);
 return {x:p.x+d*scale*sin(mid),y:p.y+d*scale*cos(mid),yaw:p.yaw+angle}
}
const key=(x,y)=>floor(x/.05)+','+floor(y/.05);
export function encode(f){
 const bins=new Map(),obstacles=[];
 for(let i=0;i<f.range.length;i++){
  if(!f.label[i]||f.range[i]>4||f.label[i]===4||f.label[i]===5)continue;
  const p=point(f,i);
  if(f.label[i]===1){
   const k=key(...p);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(p)
  }else if(f.label[i]===2||f.label[i]===3)obstacles.push(p);
 }
 // A uniform cell index reduces lookups to a few nearby returns.
 return {bins,obstacles,cam:f.cam,mast:.8}
}
export function patch(encoded,x,y){
 let pts=[];
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  const k=(floor(x/.05)+i)+','+(floor(y/.05)+j);
  for(let p of encoded.bins.get(k)||[]){
   const r=hypot(x-p[0],y-p[1]);if(r<=.05)pts.push([r,p[2]])
  }
 }
 if(pts.length<3)return null;
 return pts.sort((a,b)=>a[0]-b[0]).slice(0,3).reduce((s,v)=>s+v[1]/3,0)
}
const samples=(p,contacts,h)=>contacts.map(([f,l])=>{const [x,y]=local({...p,z:0},f,l);return h(x,y)});
const angle=(v)=>atan2(abs(v),1)/rad;
function estimate(p,contacts,h,weak=-1){
 const heights=samples(p,contacts,h);
 if(heights.some(v=>v===null||!Number.isFinite(v)))return {heights,forces:null,grade:null,rough:null};
 // Fit local plane to symmetric contact coordinates. Residual is departure from this plane.
 const n=contacts.length,mean=heights.reduce((s,v)=>s+v,0)/n;
 const slope=[0,1].map(j=>contacts.reduce((s,v,i)=>s+v[j]*(heights[i]-mean),0)/contacts.reduce((s,v)=>s+v[j]**2,0));
 const grade=angle(hypot(...slope));
 const rough=max(...heights.map((z,i)=>abs(z-mean-slope[0]*contacts[i][0]-slope[1]*contacts[i][1])));
 return {heights,forces:support(contacts,heights,weak),grade,rough}
}
export function stateFromMap(p,contacts,encoded,weak=-1){
 return estimate(p,contacts,(x,y)=>patch(encoded,x,y),weak);
}
export function simState(w,p,contacts,weak=-1){
 return estimate(p,contacts,(x,y)=>w.h(x,y),weak)
}
function checks(state){
 if(!state.forces||!Number.isFinite(state.grade)||!Number.isFinite(state.rough))return 'Unobserved contacts / no equilibrium';
 if(state.grade>LIMITS.grade)return 'Grade exceeds 5°';
 if(state.rough>LIMITS.travel)return 'Contact relief exceeds 25 mm';
 if(min(...state.forces)<LIMITS.normalMin||max(...state.forces)*LIMITS.loadFactor>LIMITS.normalMax)return 'Normal load outside screening bounds';
 return null
}
function swept(p,action,gain,fn){
 for(let i=0;i<=4;i++){const r=fn(transition(p,action,gain,i/4));if(r)return r}
 return null
}
export function sensedClear(encoded,p,action,gain=1){
 return swept(p,action,gain,v=>{
  // Ignore low visual gravel, which is not a collision body in terrain.js.
  const z=patch(encoded,v.x,v.y)??(encoded.cam.eye[2]-encoded.mast);
  return encoded.obstacles.some(o=>hypot(o[0]-v.x,o[1]-v.y)<LIMITS.clearance&&
   o[2]-z>.09)?'Visible obstacle in swept envelope':null
 })
}
export function truthGate(w,p,action,contacts,gain=1,weak=-1){
 return swept(p,action,gain,v=>{
  if(abs(v.x)>31||abs(v.y)>31)return 'Terrain boundary';
  if(w.rocks.some(o=>hypot(o.x-v.x,o.y-v.y)<o.r+LIMITS.clearance))return 'Obstacle in swept envelope';
  return checks(simState(w,v,contacts,weak))
 })
}
export function energy(action,gain=1){
 const d=abs(action.distance*gain);
 // Lower-order illustrative rolling and auxiliary energy, no steering or recovery work.
 return LIMITS.auxW*LIMITS.dt+LIMITS.mass*9.80665*LIMITS.rolling*d/LIMITS.efficiency
}
export function rollout(observation,commands,gain=1){
 const {p,contacts,encoded,measured,weakHypothesis=-1}=observation;
 let pose=p,rows=[],joules=0,stopped=false;
 for(let i=0;i<commands.length;i++){
  const action=ACTIONS[commands[i]];
  if(!action)throw Error('Unknown action');
  const next=transition(pose,action,gain),state=stateFromMap(next,contacts,encoded,weakHypothesis);
  const reason=sensedClear(encoded,pose,action,gain)||checks(state);
  stopped||=!!reason;
  joules+=energy(action,gain);
  rows.push({step:i+1,command:commands[i],pose:next,state,reason,admissible:!stopped,joules,
   persistence:measured.forces,nominal:transition(pose,action)});
  pose=next
 }
 return rows
}
export function observe(area,p,cad,mast=.8,weak=-1){
 const scene=setup(area,p.x,p.y,p.yaw,cad),f=frame(scene,camera(scene.p,mast));
 return {p:scene.p,contacts:scene.contacts,f,encoded:{...encode(f),mast},measured:simState(scene.w,scene.p,scene.contacts,weak),mast}
}
export function choose(observation,horizon,gain=1){
 const candidates=['straight','left','right','back'].map(cmd=>{
  const commands=Array(horizon).fill(cmd),rows=rollout(observation,commands,gain);
  const prefix=rows.filter(r=>r.admissible).length;
  const end=prefix?rows[prefix-1].pose:observation.p;
  // Maximize admissible prefix, then forward progress along original heading.
  const p=observation.p,progress=(end.x-p.x)*sin(p.yaw)+(end.y-p.y)*cos(p.yaw);
  return {cmd,commands,rows,prefix,progress}
 });
 candidates.sort((a,b)=>b.prefix-a.prefix||b.progress-a.progress);
 return candidates[0]
}
export function mae(a,b){
 return a&&b?a.reduce((s,v,i)=>s+abs(v-b[i])/a.length,0):null
}
export function trial(area,observation,row,{fault='none',tick=0,mode='temporal',gain=1}={}){
 const w=world(area),{p,contacts}=observation,action=ACTIONS[row.command];
 const actualGain=fault==='slip'? .55:1,weak=fault==='soft'?0:-1;
 let reason=null;
 if(fault==='drive'&&tick>=2)reason='Drive torque lost · simulated halt';
 if(!reason&&mode==='temporal'&&!row.admissible)reason=row.reason||'Earlier forecast blocked';
 // Truth gate is a simulator guard, not a sensor or a physical interlock.
 if(!reason)reason=truthGate(w,p,action,contacts,actualGain,weak);
 if(reason)return {executed:false,reason,pose:p,actual:null,gain,energy:0,stop:true};
 const pose=transition(p,action,actualGain),actual=simState(w,pose,contacts,weak);
 const error=mae(row.state.forces,actual.forces),persistenceError=mae(row.persistence,actual.forces),
  odometryError=hypot(pose.x-row.pose.x,pose.y-row.pose.y);
 const stop=error!==null&&error>LIMITS.forceResidual||odometryError>LIMITS.poseResidual;
 const measuredGain=abs(action.turn)>1e-10?(pose.yaw-p.yaw)/action.turn:hypot(pose.x-p.x,pose.y-p.y)/abs(action.distance);
 return {executed:true,pose,actual,error,persistenceError,odometryError,
  gain:measuredGain,energy:energy(action,actualGain),stop,reason:stop?'Prediction residual · hold and inspect':null}
}


// Fit only the enumerated compliance hypotheses to a matched post-action force record.
// This is a synthetic model selection step, not a material property estimate.
export function fitCompliance(contacts,row,result,prior=-1){
 if(!result.executed||result.odometryError>LIMITS.poseResidual||!row.state.forces||!result.actual?.forces)return prior;
 const scored=Array.from({length:7},(_,i)=>({weak:i-1,error:mae(support(contacts,row.state.heights,i-1),result.actual.forces)}))
  .filter(x=>x.error!==null).sort((a,b)=>a.error-b.error);
 const before=scored.find(x=>x.weak===prior),best=scored[0];
 return before&&best&&best.error<5&&before.error-best.error>15?best.weak:prior
}
