// CPU triangle renderer, inverse-depth buffer and world-locked surface grain.
import {min,max,abs,floor,sin,cos,PI,hypot,sqrt,rng} from './terrain.js';
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>mul(a,1/(hypot(...a)||1));
const light=unit([-.92,.35,.55]),rand=rng(1717),grain=Float32Array.from({length:65536},()=>rand()-.5);
const noise=(x,y)=>grain[(x&255)+((y&255)<<8)];
export function renderer(canvas){
 let ctx=canvas.getContext('2d',{alpha:false}),W,H,f,cx,cy,img,buf,zbuf,eye,right,up,dir,w;
 function begin(world,from,to,aspect){
  w=world;eye=from;dir=unit(sub(to,from));right=unit(cross(dir,[0,0,1]));up=cross(right,dir);
  let scale=min(1.35,sqrt(595000/(innerWidth*innerHeight)));
  let width=floor(innerWidth*scale),height=floor(innerHeight*scale);
  if(W!==width||H!==height){
   W=canvas.width=width;H=canvas.height=height;
   img=ctx.createImageData(W,H);buf=new Uint32Array(img.data.buffer);zbuf=new Float32Array(W*H);
  }
  f=min(H*1.04,W*1.05);cx=W/2;cy=H*aspect;buf.fill(0xff0b0909);zbuf.fill(0);
 }
 function project(p){
  let x=p[0]-eye[0],y=p[1]-eye[1],z=p[2]-eye[2],d=x*dir[0]+y*dir[1]+z*dir[2];
  let r=1/d;return [cx+f*(x*right[0]+y*right[1]+z*right[2])*r,cy-f*(x*up[0]+y*up[1]+z*up[2])*r,r,p[0]*r,p[1]*r]
 }
 function draw(a,b,c,col,k,tex,la,lb,lc){
  let l=max(0,Math.ceil(min(a[0],b[0],c[0]))),r=min(W-1,floor(max(a[0],b[0],c[0]))),t=max(0,Math.ceil(min(a[1],b[1],c[1]))),bot=min(H-1,floor(max(a[1],b[1],c[1])));
  if(l>r||t>bot)return;
  let ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1],det=ux*vy-uy*vx;if(abs(det)<.001)return;
  let du=vy/det,dv=-uy/det,dy=-vx/det,ey=ux/det;
  let R=(col>>16)*k,G=((col>>8)&255)*k,B=(col&255)*k,zd=b[2]-a[2],ze=c[2]-a[2];
  for(let y=t;y<=bot;y++){
   let u=(l-a[0])*du+(y-a[1])*dy,v=(l-a[0])*dv+(y-a[1])*ey,idx=y*W+l;
   for(let x=l;x<=r;x++,idx++,u+=du,v+=dv){
    if(u<-.00001||v<-.00001||u+v>1.00001)continue;
    let z=a[2]+zd*u+ze*v;if(z<=zbuf[idx])continue;
    let rr=R,gg=G,bb=B;
    if(tex){
     let X=(a[3]+(b[3]-a[3])*u+(c[3]-a[3])*v)/z,Y=(a[4]+(b[4]-a[4])*u+(c[4]-a[4])*v)/z;
     let n=noise(floor(X*83),floor(Y*83))*43+noise(floor(X*27),floor(Y*27))*21+noise(floor(X*9),floor(Y*9))*12;
     if(tex===3){let g=((1-u-v)*la*a[2]+u*lb*b[2]+v*lc*c[2])/z*(1+n*.004);rr*=g;gg*=g;bb*=g}else if(tex===1){
      let shadow=w.shade[((floor(Y*24)+768)*1536)+floor(X*24)+768]||0;
      let g=(1-shadow/290)*(1+n/155);
      if(w.id===1&&((X+.2)**2+(Y-5)**2*3)<1.3+n*.019){gg*=.61;bb*=.36;rr*=1.17}
      rr*=g;gg*=g;bb*=g
     }else{let g=1+n*.004;rr*=g;gg*=g;bb*=g}
    }
    zbuf[idx]=z;buf[idx]=0xff000000|(min(255,bb)<<16)|(min(255,gg)<<8)|min(255,rr)
   }
  }
 }
 function tri(a,b,c,col,tex=0,k=null){
  let A=a.p||project(a),B=b.p||project(b),C=c.p||project(c);
  if(A[2]<0||B[2]<0||C[2]<0||max(A[2],B[2],C[2])>18)return;
  if(min(A[0],B[0],C[0])>=W||max(A[0],B[0],C[0])<0||min(A[1],B[1],C[1])>=H||max(A[1],B[1],C[1])<0)return;
  if(tex===3)k=1;
  if(k===null){
   let n=unit(cross(sub(b,a),sub(c,a)));
   if(tex===1?n[2]<0:dot(n,sub(eye,a))<0)n=mul(n,-1);
   k=.27+.08*n[2]+.91*max(0,dot(n,light))
  }
  draw(A,B,C,col,tex===3?1:k,tex,a.light,b.light,c.light)
 }
 function quad(a,b,c,d,col,tex=0,k=null){tri(a,b,c,col,tex,k);tri(a,c,d,col,tex,k)}
 function marker(p,el){let [x,y,z]=project(p);el.hidden=z<=0||x<0||x>W||y<0||y>H;if(!el.hidden){el.style.left=x/W*100+'%';el.style.top=y/H*100+'%'}}
 function ground(p){
  let centerX=Math.round(p.x*8),centerY=Math.round(p.y*8);
  function patch(x0,x1,y0,y1,step){
   let prev=[];
   for(let j=y0;j<=y1;j+=step){
    let row=[];
    for(let i=x0;i<=x1;i+=step){
     let x=i/8,y=j/8,z=w.h(x,y),q=[x,y,z];q.p=project(q);
     let n=row.length;row.push(q);
     if(n&&prev.length){
      let a=prev[n-1],b=prev[n],c=row[n-1];
      if(a.p[2]<0&&b.p[2]<0&&c.p[2]<0)continue;
      let tone=151+12*sin(x*.91+y*.64)+6*sin(x*1.91-y*.88)+7*cos(.32*x-.3*y);
      if(w.id===3)tone+=16;
      if(w.id===1&&hypot(x-48,y-29)<50)tone-=13;
      let color=(tone|0)*65793+0x030200;
      tri(a,b,c,color,1);tri(b,q,c,color,1)
     }
    }prev=row
   }
  }
  let x=floor(centerX/8)*8,y=floor(centerY/8)*8;
  // Nested grids retain 125 mm sample spacing around the feet.
  patch(x-40,x+40,y-40,y+40,1);
  for(let [a,b,step] of [[40,120,4],[120,480,8]]){
   patch(x-b,x+b,y-b,y-a,step);patch(x-b,x+b,y+a,y+b,step);patch(x-b,x-a,y-a,y+a,step);patch(x+a,x+b,y-a,y+a,step)
  }
 }
 return {begin,tri,quad,ground,marker,finish:()=>ctx.putImageData(img,0,0)}
}
