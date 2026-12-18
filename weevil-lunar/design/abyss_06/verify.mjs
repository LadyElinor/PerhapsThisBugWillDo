import assert from 'node:assert/strict';
import {experiment,counterfactual,screen,traverse} from './lab/grounded-model.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const clean=experiment({noise:0});const [bg,task,nuisance]=clean.variants;
near(bg.control,.5);near(task.control,1);near(nuisance.control,.5);near(task.loss,nuisance.loss);
near(task.nextAccuracy,clean.fullAccuracy);assert.ok(bg.loss<task.loss);assert.ok(task.anchoredScore<bg.anchoredScore);
const noAnchor=experiment({targetWeight:0});assert.ok(noAnchor.variants[0].anchoredScore<noAnchor.variants[1].anchoredScore);
const zero=experiment({taskWeight:0});zero.variants.forEach(v=>near(v.control,.5));
const noise=experiment({taskWeight:.1,noise:.2});assert.ok(noise.variants[1].control<1);near(noise.variants[2].control,.5);
const both=experiment({taskWeight:.1,quantum:.5,noise:0});near(both.variants[1].control,.5);
for(const a of [.5,.9,.995,.999])for(const b of [.5,.9,.999])for(const t of [0,.01,.1,.4])for(const n of [0,.04,.2,.5])for(const q of [0,.02,.5]){
 const e=experiment({alpha:a,beta:b,taskWeight:t,noise:n,quantum:q});
 near(e.variants[1].loss,e.variants[2].loss);near(e.variants[2].control,.5);
 for(const v of e.variants){assert.ok(v.control>=.5&&v.control<=1);assert.ok(v.nextAccuracy<=e.fullAccuracy+1e-9)}
}
for(const condition of ['firm','weak','slip'])for(const sensor of ['available','missing']){
 const c=counterfactual(condition,sensor);
 assert.equal(c.hardwareMotionAllowed,false);assert.equal(c.screen.hardwareMotionAllowed,false);
 assert.equal(c.screen.pass,condition==='firm'&&sensor==='available');
 const r=traverse({condition,sensor,steps:6});
 assert.equal(r.hardwareMotionAllowed,false);
 if(c.screen.pass)near(r.rows.at(-1).guarded,.6);else{near(r.rows.at(-1).guarded,0);assert.equal(r.rows.at(-1).outcome,'Latched hold')}
}
assert.equal(screen({grade:0,relief:0,poseResidual:0,normals:[NaN,90,90,90,90,90]}).pass,false);
assert.equal(screen({grade:5.1,relief:.01,poseResidual:0,normals:Array(6).fill(98)}).pass,false);
assert.throws(()=>experiment({noise:-1}));
console.log('Abyss 06: 576 parameter combinations, six counterfactuals, readout and fail-closed regression checks passed.');
