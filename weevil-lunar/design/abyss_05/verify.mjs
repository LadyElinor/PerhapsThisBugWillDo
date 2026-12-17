import assert from 'node:assert/strict';
import {CONTACTS,evaluate,matrix,pad,budget} from './lab/crab-model.js';
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} ≠ ${b}`);
for(const k of Object.keys(CONTACTS)){
 const r=evaluate(k);
 assert.ok(r.pass);
 for(const f of r.forces)near(f,r.total/r.pts.length);
 const s=evaluate(k,{lost:[1],dx:.04,dy:.03,slope:5,bearing:45});
 assert.equal(s.forces[1],null);
 assert.ok(s.peak!==null);
 near(s.forces.reduce((a,b)=>a+(b??0),0),s.total);
 for(let axis=0;axis<2;axis++)near(s.forces.reduce((a,b,i)=>a+(b??0)*s.pts[i][axis],0),s.total*s.com[axis]);
}
assert.equal(evaluate('six',{lost:[0,1],dx:.04,dy:.03,slope:5,bearing:45}).peak,null);
const results={six:matrix('six'),eight:matrix('eight')};
assert.deepEqual(results.six.map(({pass,total})=>[pass,total]),[[36,36],[184,216],[208,540]]);
assert.deepEqual(results.eight.map(({pass,total})=>[pass,total]),[[36,36],[272,288],[864,1008]]);
assert.ok(results.six[2].worstMargin<0);
assert.ok(results.eight[2].worstMargin<.04);
near(pad(200,60,25).moment,5);
near(pad(200,60,25).pressure,4*pad(200,120,25).pressure);
assert.equal(pad(null,60,25).pressure,null);
assert.ok(budget(1.328).pass);
assert.ok(!budget(1.329).pass);
console.log(JSON.stringify(results,null,2));

