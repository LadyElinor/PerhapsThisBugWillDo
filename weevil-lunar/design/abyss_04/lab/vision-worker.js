import {setup,frame,camera,compare} from './optics.js';
let scene,at,lastA,base,cad;
self.onmessage=async({data:q})=>{
 try{
  cad??=await fetch('./compact.json').then(r=>r.json());
  const id=JSON.stringify(q.pose);
  if(at!==id){scene=setup(...q.pose,cad);at=id;lastA=null}
  if(lastA!==q.height){
   base=frame(scene,camera(scene.p,q.height));lastA=q.height
  }
  const b=frame(scene,camera(scene.p,q.height,0,q.shift,q.turn,q.tilt));
  postMessage({a:base,b,match:compare(scene,base,b),contacts:scene.contacts,p:scene.p,q})
 }catch(e){postMessage({error:e.message})}
}
