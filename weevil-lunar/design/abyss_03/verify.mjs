import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ray,project,setup,frame,camera,compare,point,reactions,support,mesh} from './lab/optics.js';
import {sub,dot} from './lab/raster.js';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const cad=read('lab/compact.json'),screen=read('screen.json');
assert.equal(screen.trials.length,90);
assert.deepEqual(cad.camera,screen.compact);
assert.equal(cad.groups.length,86);
assert.deepEqual(screen.trials.find(r=>r.reach===150&&!r.forward&&r.height===500).clear,[2,2,2]);
const close=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,a+' != '+b);
for(let yaw of [-3,0,.53,7])for(let pitch of [-.4,0,.4]){
 const c={yaw,pitch};
 for(let u of [0,.00001,.25,.5,.999999])for(let v of [.00001,.25,.5,.75,.99999]){
  const d=ray(u,v,c),[x,y]=project(d,c);
  close(Math.sin(Math.PI*(x-u)),0);close(y,v);close(dot(d,d),1)
 }
}
// A front slab intercepts the translated line to a point on the rear wall.
const m=mesh();
for(let [y,x,r,id] of [[4,0,4,1],[2,1,.2,2]])m.quad([x-r,y,-1],[x+r,y,-1],[x+r,y,1],[x-r,y,1],0xffffff,id);
const visit=m.build(),fixture={trace(o,d,t=8){let hit={id:0,t};visit(o,d,hit);return hit}};
const c0={eye:[0,0,0],yaw:0},c1={eye:[2,0,0],yaw:0};
const wall={cam:c0,width:1,height:1,label:[1],range:[4]};
assert.equal(compare(fixture,wall,{cam:c1}).blocked,1);
assert.equal(compare(fixture,wall,{cam:c0}).visible,1);
function equilibrium(contacts,forces){
 assert(forces&&forces.every(f=>f>=0));
 close(forces.reduce((a,b)=>a+b),60*9.80665);
 for(let k of [0,1])close(forces.reduce((s,f,i)=>s+f*contacts[i][k],0),0)
}
let rows=[];
for(let area=0;area<4;area++){
 const scene=setup(area,0,0,0,cad),a=frame(scene,camera(scene.p,.8));
 const turn=camera(scene.p,.8,0,0,90),shift=camera(scene.p,.8,0,.24,30);
 const b=frame(scene,shift),pair=compare(scene,a,b);
 assert(pair.blocked>100&&pair.nearDeg>pair.farDeg*10);
 const firm=reactions(scene,a,.3),soft=reactions(scene,a,.3,0);
 assert.deepEqual(firm.prediction,soft.prediction);
 assert(firm.mae!==null&&firm.mae<3&&soft.mae>20);
 for(let f of [firm.prediction,firm.simulation,soft.simulation])equilibrium(scene.contacts,f);
 for(let f of [a,b]){
  const n=512*256;
  assert.deepEqual([f.label.length,f.range.length,f.rgb.length,f.normal.length],[n,n,3*n,3*n]);
  for(let i=0;i<n;i+=13){
   assert.equal(f.range[i]===0,f.label[i]===0);
   if(f.label[i])close(Math.hypot(...f.normal.slice(i*3,i*3+3)),1);
   if(f.label[i]===1){
    let [x,y,z]=point(f,i);close(z,scene.w.h(x,y),.00002)
   }
   if(f===a&&pair.status[i]===1){
    const d=ray(pair.uv[2*i],pair.uv[2*i+1],shift);
    const target=sub(point(a,i),shift.eye);
    close(dot(d,target),Math.hypot(...target),1e-8)
   }
  }
 }
 if(!area){
  const rot=frame(scene,turn),check=compare(scene,a,rot);
  assert.equal(check.blocked,0);assert(check.meanDeg<1e-5);
  for(let i=0;i<a.range.length;i++){
   const j=(i>>9)*512+((i+384)%512);
   assert.equal(a.label[i],rot.label[j]);close(a.range[i],rot.range[j],1e-4)
  }
  const low=reactions(scene,frame(scene,camera(scene.p,.5)));
  assert.equal(low.prediction,null);assert(low.sensed.includes(null));
  for(let f of support(scene.contacts,scene.contacts.map(([x,y])=>.02*x-.03*y+.1)))close(f,60*9.80665/6)
 }
 const {visible,blocked,unknown,nearDeg,farDeg}=pair;
 rows.push({area,visible,blocked,unknown,nearDeg,farDeg,firmMAE:firm.mae,softMAE:soft.mae,hits:firm.hits,
            predicted:firm.prediction,firm:firm.simulation,soft:soft.simulation})
}
console.log(JSON.stringify(rows,(_,v)=>typeof v==='number'?+v.toFixed(5):v,2));
