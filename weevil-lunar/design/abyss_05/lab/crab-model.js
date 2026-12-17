// Hypothesis screen only: normal reactions on a common support plane, no hardware admission.
export const CONTACTS={
 six:[[.366066,.366066],[0,.410],[-.366066,.366066],[-.366066,-.366066],[0,-.410],[.366066,-.366066]],
 eight:[[.366066,.366066],[.122022,.410],[-.122022,.410],[-.366066,.366066],[-.366066,-.366066],[-.122022,-.410],[.122022,-.410],[.366066,-.366066]]
};
export const MASS={allocated:55.672,gross:60,reserve:3};
const G=9.80665,rad=Math.PI/180;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
export function hull(pts){
 const sorted=[...pts].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const chain=a=>{let c=[];for(let p of a){while(c.length>=2&&cross(c.at(-2),c.at(-1),p)<=0)c.pop();c.push(p)}return c};
 return chain(sorted).slice(0,-1).concat(chain(sorted.reverse()).slice(0,-1))
}
export function margin(pts,com){
 const h=hull(pts);if(h.length<3)return -Infinity;
 return Math.min(...h.map((a,i)=>{let b=h[(i+1)%h.length];return cross(a,b,com)/Math.hypot(b[0]-a[0],b[1]-a[1])}))
}
function solve3(a){
 a=a.map(r=>[...r]);
 for(let i=0;i<3;i++){
  let k=i;for(let j=i+1;j<3;j++)if(Math.abs(a[j][i])>Math.abs(a[k][i]))k=j;
  [a[i],a[k]]=[a[k],a[i]];
  const d=a[i][i];if(Math.abs(d)<1e-12)return null;
  a[i]=a[i].map(x=>x/d);
  for(let j=0;j<3;j++)if(j!==i){const f=a[j][i];a[j]=a[j].map((x,k)=>x-f*a[i][k])}
 }
 return a.map(r=>r[3])
}
// Enumerate nonnegative active sets: minimize sum F² under vertical force/moments.
export function reactions(pts,com,weight){
 let best=null,cost=Infinity;
 for(let mask=1;mask<(1<<pts.length);mask++){
  const active=pts.map((_,i)=>i).filter(i=>mask&(1<<i));if(active.length<3)continue;
  const a=active.map(i=>[1,...pts[i]]),rhs=[weight,weight*com[0],weight*com[1]];
  const q=solve3(rhs.map((v,i)=>[0,1,2].map(j=>a.reduce((s,u)=>s+u[i]*u[j],0)).concat(v)));
  if(!q)continue;
  const f=pts.map((p,i)=>mask&(1<<i)?q[0]+q[1]*p[0]+q[2]*p[1]:0);
  if(f.some(v=>v< -1e-7))continue;
  const c=f.reduce((s,v)=>s+v*v,0);if(c<cost){cost=c;best=f.map(v=>Math.max(0,v))}
 }
 return best
}
export function evaluate(kind,{lost=[],dx=0,dy=0,slope=0,bearing=0,mass=60,gravity=G}={}){
 const pts=CONTACTS[kind],active=pts.filter((_,i)=>!lost.includes(i));
 const shift=.31*Math.tan(slope*rad),com=[dx+shift*Math.cos(bearing*rad),dy+shift*Math.sin(bearing*rad)];
 const m=margin(active,com),total=mass*gravity*Math.cos(slope*rad)*1.3;
 const f=m>=-1e-9?reactions(active,com,total):null;
 let j=0;const forces=pts.map((_,i)=>lost.includes(i)?null:f?f[j++]:null);
 const peak=f?Math.max(...f):null,low=f?Math.min(...f):null;
 return {pts,lost,com,margin:Number.isFinite(m)?m:null,forces,peak,low,total,
  pass:!!f&&m>=.04&&low>=20&&peak<=300}
}
export function matrix(kind){
 const n=CONTACTS[kind].length;
 const losses=[[]];for(let i=0;i<n;i++)losses.push([i]);
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)losses.push([i,j]);
 const groups=[0,1,2].map(loss=>({loss,pass:0,total:0,worstMargin:Infinity,peak:0}));
 for(let lost of losses)for(let dx of [-.04,.04])for(let dy of [-.03,.03])for(let [slope,bearing] of [[0,0],...Array.from({length:8},(_,i)=>[5,45*i])]){
  const r=evaluate(kind,{lost,dx,dy,slope,bearing});const g=groups[lost.length];g.total++;g.pass+=Number(r.pass);
  g.worstMargin=Math.min(g.worstMargin,r.margin??-1);if(r.peak!==null)g.peak=Math.max(g.peak,r.peak)
 }
 return groups
}
export function pad(peak,diameter,offset){
 return {pressure:peak===null?null:peak/(Math.PI*(diameter/2000)**2)/1000,
 moment:peak===null?null:peak*offset/1000}
}
export function budget(pairMass){
 const allocation=MASS.allocated+pairMass;return {allocation,reserve:MASS.gross-allocation,pass:MASS.gross-allocation>=MASS.reserve-1e-9}
}
