import {sin,cos,PI,hypot,min,max,floor,abs,rng} from './terrain.js';
import {add,sub,mul,cross,unit} from './raster.js';
export function dress(w){
 let rand=rng(123+w.id),shade=w.shade=new Uint8Array(1536*1536);
 function ellipse(x,y,a,b,k){
  let u=(32+x)*24,v=(32+y)*24;
  for(let i=max(0,floor(u-24*a));i<=min(1535,u+24*a);i++)for(let j=max(0,floor(v-24*b));j<=min(1535,v+24*b);j++)
  if(((i-u)/a)**2+((j-v)/b)**2<=576)shade[j*1536+i]=max(shade[j*1536+i],k)
 }
 w.stones=[...w.rocks];
 for(let i=0;i<5200;i++){
  let x=rand()*57-28.5,y=rand()*57-28.5,r=.014+rand()**3*.068;
  w.stones.push({x,y,r,z:w.h(x,y),t:r*(.4+rand()*.7),kind:'gravel'})
 }
 for(let o of w.stones){
  let {x,y,z,r,t,kind}=o;
  if(kind==='lander'){for(let a=0;a<6;a+=.28)ellipse(x+a,y-a*.39,2,1.85,200);continue}
  if(kind==='flag')continue;
  for(let a=0;a<=t*1.5;a+=max(.03,t/9))ellipse(x+a,y-a*.39,r*.91,r*.84,186);
  let n=r<.1?4:9,points=[];
  for(let j=0;j<n;j++){
   let th=j*PI*2/n+rand()*.24,l=r*(.81+.19*rand()),u=cos(th)*l,v=sin(th)*l,k=.46+rand()*.36;
   points.push([[x+u,y+v,z-r*.38],[x+u*.96,y+v*.96,z+t*(.18+.33*rand())],[x+u*k-.1*r,y+v*k,z+t*(.72+.24*rand())]])
  }
  o.points=points;o.top=[x-.1*r,y,z+t];o.color=floor(90+rand()*67)*65793+0x040200
 }
 w.ridges=[];
 for(let layer=0;layer<2;layer++){
  let ridge=[];
  for(let i=0;i<241;i++){
   let a=2*PI*i/240,ring=[],h=(layer?22:10)*(1+.41*cos(3*a+.8+layer)+.18*sin(a*8)+.068*cos(a*15)+.032*sin(a*32)+.017*rand());
   for(let j=0;j<=10;j++){
    let t=j/10,r=(layer?93:57)+t*(layer?84:54)+sin(7*a+layer)*6+cos(19*a+.45*j)*1.35;
    ring.push([r*sin(a),r*cos(a),-10*(1-t)**3+h*(1-cos(t*PI))*.5+rand()*.14])
   }ridge.push(ring)
  }for(let i=0;i<=240;i++)for(let j=0;j<=10;j++){
   let a=sub(ridge[(i+1)%240][j],ridge[(i+239)%240][j]),b=sub(ridge[i][min(10,j+1)],ridge[i][max(0,j-1)]),n=unit(cross(a,b));
   ridge[i][j].light=.19+1.15*max(0,-n[0]*.86+n[1]*.3+n[2]*.34)
  }w.ridges.push(ridge)
 }
}
export function primitives({tri,quad}){
 const steel=0xa2a8ac,dark=0x30343a,gold=0xdba146,white=0xe6e4dd,orange=0xe68331;
 function tube(a,b,r,col,n=8,r2=r){
  let d=unit(sub(b,a)),u=unit(cross(d,abs(d[2])>.95?[1,0,0]:[0,0,1])),v=cross(d,u),p=add(a,mul(u,r)),q=add(b,mul(u,r2));
  for(let i=1;i<=n;i++){
   let t=i*2*PI/n,k=add(mul(u,cos(t)),mul(v,sin(t))),s=add(a,mul(k,r)),e=add(b,mul(k,r2));
   quad(p,s,e,q,col);tri(a,p,s,col);tri(b,q,e,col);p=s;q=e
  }
 }
 function box(spot,x,y,z,a,b,h,col){
  let p=spot(x-a/2,y-b/2,z),q=spot(x+a/2,y-b/2,z),r=spot(x+a/2,y+b/2,z),s=spot(x-a/2,y+b/2,z);
  let u=[0,0,h],P=add(p,u),Q=add(q,u),R=add(r,u),S=add(s,u);
  quad(p,q,Q,P,col);quad(q,r,R,Q,col);quad(r,s,S,R,col);quad(s,p,P,S,col);quad(P,Q,R,S,col);quad(p,q,r,s,col)
 }
 function lander(o){
  let at=(x,y,z)=>[o.x+x,o.y+y,o.z+z],vert=(z,h,r,c,n=8,b=r)=>tube(at(0,0,z),at(0,0,z+h),r,c,n,b);
  vert(.8,1.75,2.04,gold);vert(2.52,.19,2.08,dark);
  box(at,0,0,2.71,3.1,2.75,1.5,steel);box(at,0,0,4.2,2.5,2.2,1.18,white);
  vert(5.36,.41,1.38,steel,8,.98);vert(5.76,.8,.038,white);
  tube(at(0,0,6.2),at(.55,0,6.55),.1,steel,12,.53);
  for(let i=0;i<4;i++){
   let t=i*PI/2,a=cos(t),b=sin(t),p=at(a*4.15,b*4.15,.15);
   tube(p,at(a*1.76,b*1.76,2.5),.102,white);
   tube(add(p,[0,0,-.2]),p,.46,gold);
   for(let l of [-1,1])tube(at(a*1.6-l*b,b*1.6+l*a,1.06),at(a*3.52,b*3.52,.8),.059,steel)
  }
  for(let i of [-1,1]){
   box(at,i*.67,-1.39,3.79,.83,.05,.52,0x171b21);box(at,i*1.55,.3,2.78,.53,1.45,1.44,dark);
   tube(at(i*.26,-2,2.53),at(i*.26,-3.85,.33),.033,steel)
  }
  for(let j=0;j<9;j++)tube(at(-.26,-2-j*.2,2.53-j*.24),at(.26,-2-j*.2,2.53-j*.24),.023,white)
 }
 function flag(o){
  let at=(x,y,z)=>[o.x+x,o.y+y,o.z+z];tube(at(0,0,-.1),at(0,0,1.93),.018,white);
  for(let i=0;i<13;i++)quad(at(0,0,1.89-i*.048),at(-1.02,0,1.89-i*.048),at(-1.02,0,1.842-i*.048),at(0,0,1.842-i*.048),i%2?white:0xc44539,0,.85);
  quad(at(0,-.006,1.89),at(-.45,-.006,1.89),at(-.45,-.006,1.55),at(0,-.006,1.55),0x244678,0,1);
  for(let j=0;j<9;j++)for(let i=0;i<(j%2?5:6);i++){
   let x=-.039-i*.074-(j%2)*.037,z=1.87-j*.037;
   quad(at(x-.007,-.009,z-.007),at(x+.007,-.009,z-.007),at(x+.007,-.009,z+.007),at(x-.007,-.009,z+.007),white,0,1)
  }
 }
 return {tube,box,lander,flag,steel,dark,gold,white,orange}
}
