import {rover as R,guides} from './rover.js';
export const {sin,cos,hypot,abs,min,max,PI,exp,floor,sqrt,atan2}=Math,rad=PI/180;
export const areas=[
 ['LM · Valley floor','The landing plain mixes fine mare-rich soil, shallow hollows and isolated rocks. Pass the flag, skirt the lander and inspect the hollow.',[[0,6,'Flag approach'],[-1.5,12,'Challenger overlook'],[3,18,'Shallow hollow']]],
 ['Station 4 · Shorty','A localized orange patch marks a glass-rich exposure on the rim. Follow the contour rather than crossing the steep inner wall.',[[0,5,'Orange soil'],[-5,11,'Rim traverse'],[-10,16,'West shoulder']]],
 ['Station 5 · Camelot','The southwest rim is strewn with basalt blocks. Navigate the gaps and compare the paths between the larger outcrops.',[[0,5,'Block entrance'],[4,10,'Basalt corridor'],[1,17,'Rim lookout']]],
 ['Station 6 · North Massif','A broken boulder cluster and a shallow downslope track interrupt the highland slope. Approach below the fragments, then traverse across the grade.',[[0,5,'Boulder track'],[-5,9,'Split Rock'],[-10,14,'Massif traverse']]]
];
export function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
export function world(id){
 let rand=rng(1720+id),goals=areas[id][2],rocks=[],craters=[];
 const bump=t=>exp(-t*t);
 for(let i=0;i<42;i++){
  let x=rand()*60-30,y=rand()*60-30,r=.4+rand()**2*3.3;
  if(hypot(x,y)<r+2||goals.some(([a,b])=>hypot(a-x,b-y)<r+1))continue;
  craters.push([x,y,r,.06+rand()*.1])
 }
 if(id===0)craters.push([5.7,14,3.2,.18],[-4,3.5,1.6,.12]);
 let grid=new Float32Array(513*513);
 for(let j=0;j<=512;j++)for(let i=0;i<=512;i++){
  let x=i/8-32,y=j/8-32;
  let z=.036*sin(.62*x+.23*y)+.049*cos(.52*y-.1*x)+.012*sin(1.77*x)*cos(1.45*y)+.005*cos(3.5*x+2.3*y)+.003*rand();
  if(id===1){let d=hypot(x-48,y-29)-50;z+=.48*bump(d/6)-min(10,max(0,-d)*.48)}
  if(id===2)z+=.024*y+.07*sin(x*.77+y*.5);
  if(id===3)z+=.047*y+.0026*max(0,y)**2+.035*x-.095*bump((x-1.7-.12*y)/.7);
  grid[j*513+i]=z
 }
 for(let [x,y,r,d] of craters){
  for(let j=max(0,floor((32+y-r*1.7)*8));j<=min(512,(32+y+r*1.7)*8);j++)
  for(let i=max(0,floor((32+x-r*1.7)*8));i<=min(512,(32+x+r*1.7)*8);i++){
   let t=hypot(i/8-32-x,j/8-32-y)/r;grid[j*513+i]+=r*d*(.28*bump((t-1)/.22)-max(0,1-t*t)**1.5)
  }
 }
 function h(x,y){
  let u=min(511.999,max(0,(x+32)*8)),v=min(511.999,max(0,(y+32)*8)),i=floor(u),j=floor(v),k=j*513+i;u-=i;v-=j;
  return u+v<=1?grid[k]*(1-u-v)+grid[k+1]*u+grid[k+513]*v:grid[k+514]*(u+v-1)+grid[k+1]*(1-v)+grid[k+513]*(1-u)
 }
 const rock=(x,y,r,t,kind='rock')=>rocks.push({x,y,r,t,kind,z:h(x,y)});
 if(!id){rock(-7.5,12.3,4.65,6.6,'lander');rock(-1.7,6,.13,1.9,'flag');rock(2.4,3,.54,.56);rock(1.06,8,.56,.57);rock(3,11,1,.76)}
 if(id===1){rock(2,6,.54,.46);rock(-1,9,.43,.42)}
 if(id===2){for(let [x,y,r] of [[-2,4,1.25],[3.3,5,1.35],[-.9,8,1.7],[6,9,1.05],[.35,13,1.14],[5.7,15,1.4],[-3,12,2]])rock(x,y,r,r*1.35)}
 if(id===3)for(let [x,y,r,t] of [[.6,11,2.5,3.3],[-2.3,12,1.8,2.8],[3.6,11,1.4,2.2],[2.4,8.5,1,1.3],[-.8,8.7,.8,1]])rock(x,y,r,t)
 const route=[[0,0],...goals];
 for(let k=0;k<[110,105,270,125][id];k++){
  let x=rand()*54-27,y=rand()*54-27,r=.1+rand()**3*(id===2?1.05:.56);
  if(route.some(([a,b],i)=>{let [c,d]=route[i+1]||[a,b],t=min(1,max(0,((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2+(d-b)**2||1)));return hypot(x-a-t*(c-a),y-b-t*(d-b))<r+1.25}))continue;
  if(rocks.every(p=>hypot(x-p.x,y-p.y)>p.r+r))rock(x,y,r,r*(.58+rand()*.9))
 }
 return {id,rocks,goals,h,grid}
}
export function pose(w,x,y,yaw,phase){
 let s=sin(yaw),c=cos(yaw),at=(f,l)=>[x+f*s-l*c,y+f*c+l*s],legs=[],sum=0,sw=-1;
 for(let i=0;i<6;i++){
  let [a,b]=R.hips_xy_m[i],az=R.leg_azimuth_deg[i]*rad,u=(phase-[0,2,4,1,3,5][i]+12)%6;
  let dx=.06*(u<1?u-.5:.5-(u-1)/5),lift=u<1?.04*sin(PI*u)**2:0;
  if(lift>.00001)sw=i;
  let f=a+.24*cos(az)+dx,l=b+.24*sin(az),[px,py]=at(f,l),z=w.h(px,py);
  legs.push({a,b,f,l,px,py,z,lift,az});sum+=z
 }
 let base=sum/6,ff=0,ll=0,fl=0,fz=0,lz=0,mf=legs.reduce((v,p)=>v+p.f,0)/6,invalid='';
 for(let p of legs){
  let f=p.f-mf,l=p.l;ff+=f*f;ll+=l*l;fl+=f*l;fz+=f*(p.z-base);lz+=l*(p.z-base);
  let a=p.f-p.a,b=p.l-p.b,r=hypot(a,b)-R.coxa_m,down=base+R.hip_height_m-p.z-p.lift-R.foot_pivot_height_m,A=R.femur_m,B=R.tibia_m;
  let k=(r*r+down*down-A*A-B*B)/(2*A*B),q2=Math.acos(max(-1,min(1,k))),q1=atan2(down,r)-atan2(B*sin(q2),A+B*cos(q2));
  p.angle=atan2(b,a);p.q1=q1;
  if(abs(k)>1||[p.angle-p.az,q1,q2].some((q,i)=>q/rad<R.joint_limits_deg[i][0]||q/rad>R.joint_limits_deg[i][1]))invalid='Leg reach'
 }
 let det=ff*ll-fl*fl,grade=Math.atan(hypot(fz*ll-lz*fl,lz*ff-fz*fl)/det)/rad;
 let gaps=guides.centers_mm.map(([a,b])=>{
  let value=Infinity;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   let xy=at((a+i*guides.shoe_size_mm[0]/2)/1000,(b+j*guides.shoe_size_mm[1]/2)/1000);
   value=min(value,base+R.landing.clearance_m-w.h(...xy))
  }
  return value
 });
 let gap=min(...gaps);
 if(gap<=0)invalid='Catch contact';
 if(max(abs(x),abs(y))>27.4)invalid='Patch edge';
 if(w.rocks.some(o=>(o.x-x)**2+(o.y-y)**2<(o.r+.64)**2))invalid='Obstacle';
 return {x,y,yaw,phase,legs,sw,grade,gap,gaps,base,at,invalid}
}
