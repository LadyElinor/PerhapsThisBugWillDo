import {add,sub,mul,unit,dot,cross} from './raster.js';
import {dress,primitives} from './objects.js';
import {world,rad} from './terrain.js';

const {abs,sin,cos,PI,min,max,floor,hypot}=Math;
export const labels=['Sky','Soil','Rock','Hardware','Rover','Ridge'];
export const local=(p,f,l,z=0)=>[p.x+f*sin(p.yaw)-l*cos(p.yaw),p.y+f*cos(p.yaw)+l*sin(p.yaw),p.z+z];
export function ray(u,v,{yaw,pitch=0}){
 const a=(u-.5)*2*PI,b=(.5-v)*PI,r=sin(a)*cos(b),f=cos(a)*cos(b);
 const along=f*cos(pitch)-sin(b)*sin(pitch);
 return [r*cos(yaw)+along*sin(yaw),along*cos(yaw)-r*sin(yaw),sin(b)*cos(pitch)+f*sin(pitch)]
}
export function project(d,{yaw,pitch=0}){
 const r=d[0]*cos(yaw)-d[1]*sin(yaw),f=d[1]*cos(yaw)+d[0]*sin(yaw);
 const a=f*cos(pitch)+d[2]*sin(pitch),b=d[2]*cos(pitch)-f*sin(pitch);
 return [(.5+Math.atan2(r,a)/(2*PI)+1)%1,.5-Math.atan2(b,hypot(a,r))/PI]
}
// Two-sided triangles. The nearest surface normal faces the viewing ray origin.
export function mesh(){
 let faces=[];
 function tri(a,b,c,color,id){
  let e=sub(b,a),f=sub(c,a),n=cross(e,f);
  if(dot(n,n)<1e-22)return;
  faces.push({a,e,f,n:unit(n),color,id,lo:a.map((x,i)=>min(x,b[i],c[i])),hi:a.map((x,i)=>max(x,b[i],c[i]))})
 }
 function quad(a,b,c,d,color,id){tri(a,b,c,color,id);tri(a,c,d,color,id)}
 function tree(items){
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
  for(let t of items)for(let j=0;j<3;j++){lo[j]=min(lo[j],t.lo[j]);hi[j]=max(hi[j],t.hi[j])}
  if(items.length<10)return {lo,hi,items};
  const span=sub(hi,lo),k=span.indexOf(max(...span)),m=items.length>>1;
  items.sort((a,b)=>a.lo[k]+a.hi[k]-b.lo[k]-b.hi[k]);
  return {lo,hi,left:tree(items.slice(0,m)),right:tree(items.slice(m))}
 }
 function visit(node,o,d,hit){
  let low=0,high=hit.t;
  for(let k=0;k<3;k++){
   if(abs(d[k])<1e-13){if(o[k]<node.lo[k]||o[k]>node.hi[k])return;continue}
   let a=(node.lo[k]-o[k])/d[k],b=(node.hi[k]-o[k])/d[k];
   low=max(low,min(a,b));high=min(high,max(a,b));if(low>high+1e-10)return
  }
  if(!node.items){visit(node.left,o,d,hit);visit(node.right,o,d,hit);return}
  for(let face of node.items){
   const {a,e,f,n,color,id}=face,p=cross(d,f),det=dot(e,p);
   if(abs(det)<1e-13)continue;
   const w=sub(o,a),u=dot(w,p)/det;if(u<0||u>1)continue;
   const q=cross(w,e),v=dot(d,q)/det;if(v<0||u+v>1)continue;
   const t=dot(f,q)/det;
   if(t>1e-6&&t<hit.t){hit.t=t;hit.n=dot(n,d)>0?mul(n,-1):n;hit.color=color;hit.id=id}
  }
 }
 return {tri,quad,build(){const root=tree(faces);faces=[];return (o,d,hit)=>visit(root,o,d,hit)}}
}
// Traverse the exact two triangular planes used in terrain.h, cell by cell.
function ground(w,o,d,hit){
 const x=(o[0]+32)*8,y=(o[1]+32)*8,dx=d[0]*8,dy=d[1]*8;
 let i=floor(x),j=floor(y),start=0;
 const sx=dx>=0?1:-1,sy=dy>=0?1:-1;
 let tx=dx?(i+(dx>0)-x)/dx:Infinity,ty=dy?(j+(dy>0)-y)/dy:Infinity;
 const g=w.grid;
 while(i>=0&&i<512&&j>=0&&j<512&&start<hit.t){
  const end=min(tx,ty,hit.t),k=i+513*j;
  for(let upper=0;upper<=1;upper++){
   const h=upper?g[k+514]:g[k],a=upper?h-g[k+513]:g[k+1]-h,b=upper?h-g[k+1]:g[k+513]-h;
   const denom=d[2]-a*dx-b*dy;if(abs(denom)<1e-12)continue;
   const t=(h-o[2]+a*(x-i-upper)+b*(y-j-upper))/denom;
   if(t<start-1e-9||t>end+1e-9||t>=hit.t||t<1e-6)continue;
   const side=x-i+y-j+t*(dx+dy)-1;
   if(upper?side< -1e-9:side>1e-9)continue;
   hit.t=t;hit.n=unit([-8*a,-8*b,1]);hit.id=1;hit.color=0xcac6bf
  }
  if(end>=hit.t||end===Infinity)return;
  start=end;
  if(tx<=end){i+=sx;tx+=1/abs(dx)}
  if(ty<=end){j+=sy;ty+=1/abs(dy)}
 }
}
export function setup(area,x,y,yaw,cad){
 const w=world(area);dress(w);
 const p={x,y,yaw,z:w.h(x,y)},m=mesh();
 const props=primitives({tri:(a,b,c,col)=>m.tri(a,b,c,col,3),quad:(a,b,c,d,col)=>m.quad(a,b,c,d,col,3)});
 for(let o of w.stones){
  if(!o.points){props[o.kind](o);continue}
  if(o.kind==='gravel'&&hypot(x-o.x,y-o.y)>5)continue;
  for(let j=0;j<o.points.length;j++){
   let a=o.points[j],b=o.points[(j+1)%o.points.length];
   m.quad(a[0],b[0],b[1],a[1],o.color,2);m.quad(a[1],b[1],b[2],a[2],o.color,2);m.tri(a[2],b[2],o.top,o.color,2)
  }
 }
 for(let ridge of w.ridges)for(let i=0;i<240;i++)for(let j=0;j<10;j++)
  m.quad(ridge[i][j],ridge[i+1][j],ridge[i+1][j+1],ridge[i][j+1],0xbab7b4,5);
 for(let [,color,verts,faces] of cad.groups){
  const pts=verts.map(v=>local(p,...mul(v,.001))),col=color.reduce((s,k)=>s*256+k,0);
  for(let [a,b,c] of faces)m.tri(pts[a],pts[b],pts[c],col,4)
 }
 const visit=m.build();
 function trace(o,d,limit=240){
  let hit={t:limit,id:0};
  visit(o,d,hit);ground(w,o,d,hit);return hit
 }
 return {w,p,trace,contacts:cad.contacts.map(v=>mul(v,.001))}
}
export function camera(p,height,forward=0,shift=0,turn=0,tilt=0){
 return {eye:local(p,forward,-shift,height),yaw:p.yaw+turn*rad,pitch:tilt*rad}
}

export function frame(scene,cam,width=512){
 const height=width/2,N=width*height;
 const range=new Float32Array(N),normal=new Float32Array(N*3),rgb=new Uint8ClampedArray(N*3),label=new Uint8Array(N);
 for(let i=0;i<N;i++){
  const d=ray((i%width+.5)/width,(floor(i/width)+.5)/height,cam);
  const {id,t,n,color}=scene.trace(cam.eye,d);
  if(!id)continue;
  label[i]=id;range[i]=t;normal.set(n,i*3);
  const [x,y]=add(cam.eye,mul(d,t));
  const shadow=id===1?(scene.w.shade[floor((y+32)*24)*1536+floor((x+32)*24)]||0)/255:0;
  let sun=.21+1.14*max(0,dot(n,[-.83,.31,.46]))*(1-shadow);
  let grain=id===1?23*((sin(floor(x*180)*12.9898+floor(y*180)*78.233)*43758.5453%1+1)%1-.5):0;
  const orange=id===1&&scene.w.id===1&&hypot(x,y-5)<.9;
  const c=orange?0xd88741:color;
  for(let k=0;k<3;k++)rgb[3*i+k]=((c>>(16-8*k))&255)*sun+grain
 }
 return {cam,width,height,range,rgb,normal,label}
}
export function point(f,i){
 const d=ray((i%f.width+.5)/f.width,(floor(i/f.width)+.5)/f.height,f.cam);
 return add(f.cam.eye,mul(d,f.range[i]))
}
// Recast the continuous target ray: nearest-neighbour ERP sampling biases silhouette edges.
export function compare(scene,a,b){
 const N=a.range.length,status=new Uint8Array(N),uv=new Float32Array(N*2).fill(-1);
 let visible=0,blocked=0,unknown=0,angular=0,near=0,nearN=0,far=0,farN=0;
 for(let i=0;i<N;i++){
  if(!a.label[i])continue;
  const pt=point(a,i),delta=sub(pt,b.cam.eye),dist=hypot(...delta),dir=unit(delta);
  const xy=project(dir,b.cam);uv.set(xy,i*2);
  const hit=scene.trace(b.cam.eye,dir,dist+.0001);
  if(!hit.id){status[i]=3;unknown++;continue}
  if(hit.t<dist-.0001){status[i]=2;blocked++;continue}
  status[i]=1;visible++;
  const err=Math.acos(min(1,max(-1,dot(unit(sub(pt,a.cam.eye)),dir))))/rad;
  angular+=err;
  if(a.range[i]<2){near+=err;nearN++}
  if(a.range[i]>5){far+=err;farN++}
 }
 return {status,uv,visible,blocked,unknown,meanDeg:visible?angular/visible:null,nearDeg:nearN?near/nearN:null,farDeg:farN?far/farN:null}
}

// Solve chassis heave and two small tilts subject to force and moment balance.
export function support(contacts,z,weak=-1){
 if(z.some(v=>!Number.isFinite(v)))return null;
 const arms=contacts.map(([f,l])=>[1,f,l]),k=z.map((_,i)=>i===weak?1000:4000);
 let active=k.map(()=>true);
 for(let pass=0;pass<12;pass++){
  let mat=[0,1,2].map(r=>[0,1,2,3].map(c=>arms.reduce((s,v,i)=>
   s+(active[i]?k[i]*v[r]*(c===3?-z[i]:v[c]):0),c===3&&!r?60*9.80665:0)));
  for(let j=0;j<3;j++){
   let diag=mat[j][j];if(abs(diag)<1e-8)return null;
   mat[j]=mat[j].map(x=>x/diag);
   for(let i=0;i<3;i++)if(i!==j)mat[i]=mat[i].map((x,c)=>x-mat[i][j]*mat[j][c])
  }
  let pose=mat.map(row=>row[3]),forces=arms.map((v,i)=>k[i]*(z[i]+dot(v,pose)));
  if(forces.every((f,i)=>active[i]?f>=-1e-7:f<=1e-7))return forces.map(f=>max(0,f));
  active=forces.map(f=>f>0)
 }
 return null
}
export function reactions(scene,a,ahead=.3,weak=-1){
 const {p,contacts,w}=scene;
 const targets=contacts.map(([f,l])=>local(p,f+ahead,l));
 const samples=targets.map(()=>[]),truth=targets.map(([x,y])=>w.h(x,y)-p.z);
 const blocked=targets.map(([x,y])=>w.rocks.some(o=>hypot(o.x-x,o.y-y)<o.r+.055));
 for(let i=0;i<a.range.length;i++){
  if(a.label[i]!==1||a.range[i]>2)continue;
  const [x,y,z]=point(a,i);
  for(let j=0;j<6;j++){
   let dx=x-targets[j][0],dy=y-targets[j][1],r=dx*dx+dy*dy;
   if(r<.035**2)samples[j].push([r,z-p.z])
  }
 }
 const sensed=samples.map(s=>s.length<3?null:s.sort((a,b)=>a[0]-b[0]).slice(0,3).reduce((v,r)=>v+r[1]/3,0));
 const valid=!blocked.some(Boolean);
 const prediction=valid?support(contacts,sensed):null,simulation=valid?support(contacts,truth,weak):null;
 const mae=prediction&&simulation?prediction.reduce((s,v,i)=>s+abs(v-simulation[i])/6,0):null;
 return {ahead,weak,targets,blocked,truth,sensed,hits:samples.map(s=>s.length),prediction,simulation,mae}
}
