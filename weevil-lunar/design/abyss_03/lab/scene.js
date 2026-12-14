import {guides} from './rover.js';
import {sin,cos,PI,hypot,min,max,floor,abs,rng} from './terrain.js';
import {renderer,add,sub,mul,cross,unit} from './raster.js';
import {primitives} from './objects.js';
export {dress} from './objects.js';
export function scene(canvas){
 const out=renderer(canvas),{tri,quad}=out;
 const {tube,box,lander,flag,steel,dark,gold,white,orange}=primitives(out);
 function robot(w,p){
  let at=(a,b,z)=>[...p.at(a,b),p.base+z];
  function shadow(a,b,r){
   let ground=v=>[v[0]+(v[2]-p.base)*1.5,v[1]-(v[2]-p.base)*.6],A=ground(a),B=ground(b);
   let n=max(1,Math.ceil(hypot(A[0]-B[0],A[1]-B[1])/.06));
   for(let i=0;i<n;i++){
    let pt=(t,d)=>{let x=A[0]+(B[0]-A[0])*t/n+d*sin(p.yaw),y=A[1]+(B[1]-A[1])*t/n+d*cos(p.yaw);return [x,y,w.h(x,y)+.004]};
    quad(pt(i,-r),pt(i,r),pt(i+1,r),pt(i+1,-r),0x22211f,0,1)
   }
  }
  shadow(at(0,.23,.28),at(0,-.23,.28),.33);
  box(at,0,0,.2,.62,.4,.16,0x596463);box(at,0,0,.355,.64,.42,.024,steel);
  for(let s of [-1,1]){
   box(at,0,s*.148,.38,.53,.105,.074,0x667d7d);
   box(at,0,s*.149,.454,.51,.107,.007,white);
   for(let x of [-.2,.2])box(at,x,s*.15,.38,.022,.116,.086,dark);
   box(at,-.316,s*.137,.255,.014,.084,.043,orange);
   for(let [x,y] of guides.centers_mm){
    if(Math.sign(y)!==s)continue;
    let a=x/1000,b=y/1000;
    tube(at(a,b,.08),at(a,b,.11),.015,steel);
    tube(at(a,b,.11),at(a,b,.205),.018,0x78838a);
    box(at,a,b,.07,.065,.055,.01,dark)
   }
  }
  box(at,0,0,.381,.38,.128,.033,dark);
  for(let i=-4;i<=4;i++)box(at,i*.038,0,.415,.018,.124,.005,steel);
  for(let l of p.legs){
   let a=cos(l.angle),b=sin(l.angle),f=l.a+.12*a,g=l.b+.12*b;
   let H=at(l.a,l.b,.3),J=at(f,g,.3),K=at(f+.18*cos(l.q1)*a,g+.18*cos(l.q1)*b,.3-.18*sin(l.q1)),F=[l.px,l.py,l.z+l.lift+.055];
   shadow(H,K,.04);shadow(K,F,.025);
   tube(at(l.a,l.b*.7,.3),H,.036,dark);
   for(let [u,v] of [[H,J],[J,K],[K,F]]){tube(u,v,.019,white,4);tube(add(u,[0,0,.014]),add(v,[0,0,.014]),.006,dark,5)}
   for(let q of [H,J,K]){
    let d=q===H?[0,0,1]:[-b*sin(p.yaw)-a*cos(p.yaw),-b*cos(p.yaw)+a*sin(p.yaw),0];
    let off=t=>add(q,mul(d,t));tube(off(-.031),off(.031),.049,orange,10);
    for(let j of [-1,1]){tube(off(.031*j),off(.038*j),.043,dark,10);tube(off(.038*j),off(.04*j),.024,steel,8)}
   }
   tube(F,add(F,[0,0,-.032]),.027,0x678987);
   tube(add(F,[0,0,-.046]),add(F,[0,0,-.025]),.08,steel,12,.032);
   tube(add(F,[0,0,-.056]),add(F,[0,0,-.046]),.08,dark,12)
  }
 }
 return (w,p,eye,look,goal,marker)=>{
  out.begin(w,eye,look,innerWidth<640?.55:.59);
  for(let ridge of w.ridges)for(let i=0;i<240;i++)for(let j=0;j<10;j++)quad(ridge[i][j],ridge[i+1][j],ridge[i+1][j+1],ridge[i][j+1],0xbab7b4,3);
  out.ground(p);
  for(let o of w.stones){
   if(o.kind==='lander'){lander(o);continue}
   if(o.kind==='flag'){flag(o);continue}
   if((o.x-eye[0])**2+(o.y-eye[1])**2>(o.r<.1?10:39)**2)continue;
   let m=o.points;
   for(let j=0;j<m.length;j++){
    let a=m[j],b=m[(j+1)%m.length];quad(a[0],b[0],b[1],a[1],o.color,2);quad(a[1],b[1],b[2],a[2],o.color,2);tri(a[2],b[2],o.top,o.color,2)
   }
  }
  robot(w,p);
  if(goal)out.marker([goal[0],goal[1],w.h(...goal)+.09],marker);else marker.hidden=true;
  out.finish()
 }
}
