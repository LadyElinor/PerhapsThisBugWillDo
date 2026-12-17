import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ACTIONS,LIMITS,transition,observe,rollout,choose,trial,fitCompliance,truthGate,simState} from './lab/rollout.js';
import {world} from './lab/terrain.js';
const cad=JSON.parse(fs.readFileSync(new URL('lab/compact.json',import.meta.url)));
const close=(a,b,e=1e-8)=>assert(Math.abs(a-b)<e,a+' != '+b);
const origin={x:0,y:0,yaw:0};
let p=transition(origin,ACTIONS.straight);close(p.y,.1);close(p.x,0);
let l=transition(origin,ACTIONS.left),r=transition(origin,ACTIONS.right);close(l.x,-r.x);close(l.y,r.y);
let a=transition(transition(origin,ACTIONS.left),ACTIONS.right),b=transition(transition(origin,ACTIONS.right),ACTIONS.left);
assert(Math.abs(a.x-b.x)>.01);
const cases=[];
let first;
for(let area=0;area<4;area++){
 const o=observe(area,origin,cad),rows=rollout(o,Array(4).fill('straight'));
 if(!area)first=o;
 assert.equal(rows.length,4);close(rows[3].pose.y,.4);
 assert(rows.some(r=>!r.admissible));assert(rows.every((r,i)=>!i||!r.admissible||rows[i-1].admissible));
 const auto=choose(o,4);assert(auto.prefix>=rows.filter(r=>r.admissible).length);
 for(const state of rows.map(r=>r.state))if(state.forces){
  close(state.forces.reduce((a,b)=>a+b),LIMITS.mass*9.80665);
  for(const j of [0,1])close(state.forces.reduce((s,v,i)=>s+v*o.contacts[i][j],0),0)
 }
 const planned=trial(area,o,rows[0]),nominal=trial(area,o,rows[0],{mode:'nominal'});
 assert.equal(planned.executed,nominal.executed);
 cases.push({area,prefix:rows.filter(r=>r.admissible).length,auto:auto.cmd,autoPrefix:auto.prefix,
 first:planned.executed?'executed':planned.reason,forceMAE:planned.error??null,persistenceMAE:planned.persistenceError??null})
}
const rows=rollout(first,Array(4).fill('straight')),results={};
assert.equal(rows.filter(r=>r.admissible).length,3);
for(const fault of ['none','soft','slip','drive']){
 let r=trial(0,first,rows[0],{fault,tick:2});
 results[fault]={executed:r.executed,hold:r.stop,reason:r.reason,error:r.error??null,persistence:r.persistenceError??null,poseError:r.odometryError??null};
 if(fault==='none'){assert(r.executed&&!r.stop);assert(r.error<r.persistenceError)}
 if(fault==='soft'){assert(r.executed&&r.stop&&r.error>20);assert.equal(fitCompliance(first.contacts,rows[0],r),0);
  const fresh=observe(0,r.pose,cad,.8,0);fresh.weakHypothesis=0;
  const next=rollout(fresh,['straight'])[0],nextResult=trial(0,fresh,next,{fault});
  assert(nextResult.executed&&!nextResult.stop&&nextResult.error<3);results.soft.afterReplanMAE=nextResult.error
 }
 if(fault==='slip'){assert(r.executed&&r.stop);close(r.odometryError,.045);close(r.gain,.55);
  const fresh=observe(0,r.pose,cad);const next=rollout(fresh,['straight'],r.gain)[0],nextResult=trial(0,fresh,next,{fault,gain:r.gain});
  assert(nextResult.executed&&!nextResult.stop);close(nextResult.odometryError,0);results.slip.afterReplanPoseError=nextResult.odometryError
 }
 if(fault==='drive'){assert(!r.executed&&r.stop);assert.equal(r.energy,0)}
}
const blind=observe(0,origin,cad,.5),blindRow=rollout(blind,['straight'])[0];
assert(!blindRow.admissible);assert(!trial(0,blind,blindRow).executed);
assert(trial(0,blind,blindRow,{mode:'nominal'}).executed);
const w=world(0),rock=w.rocks.find(o=>o.kind==='rock');
assert(truthGate(w,{x:rock.x,y:rock.y,yaw:0},ACTIONS.straight,first.contacts).includes('Obstacle'));
assert(truthGate(w,{x:0,y:31.1,yaw:0},ACTIONS.straight,first.contacts).includes('boundary'));
assert.equal(trial(0,first,{...rows[0],admissible:false}, {mode:'nominal',fault:'drive',tick:2}).executed,false);
console.log(JSON.stringify({model:'Abyss 04 explicit simulation baseline',limits:LIMITS,cases,results,blind:{temporal:'withheld',nominal:'executed by simulator guard'}},(_,v)=>typeof v==='number'?+v.toFixed(6):v,2));
