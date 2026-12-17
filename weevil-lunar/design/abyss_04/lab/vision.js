import {labels,reactions} from './optics.js';
import {world,rad} from './terrain.js';
const $=id=>document.getElementById(id),q=new URLSearchParams(location.search);
const num=(k,b)=>Math.abs(+q.get(k))<=b?+q.get(k):0;
const initial=Math.trunc(Math.abs(num('area',3)));
$('area').selectedIndex=initial;
const colors=[[2,5,9],[211,205,184],[211,127,75],[242,193,66],[73,188,182],[134,134,186]];
const channels=['RGB','Depth','Normals','Labels','Occlusion'];
const worker=new Worker('./vision-worker.js',{type:'module'});
let data,channel=0,selected=null,w,loads;
channels.forEach((name,k)=>{
 const b=document.createElement('button');b.textContent=name;b.onclick=()=>{channel=k;paint()};$('tabs').append(b)
});
function paint(){
 [...$('tabs').children].forEach((b,k)=>b.setAttribute('aria-pressed',k===channel));
 $('legend').innerHTML=['Synthetic color · 360° × 180°','Radial range · lime nearby → navy at 20 m and beyond','East / north / up → red / green / blue',
 labels.map((s,j)=>'<i style="background:rgb('+colors[j]+')"></i> '+s).join(' &nbsp; '),
 'A: green visible · orange hidden in B · gray unresolved &nbsp; / &nbsp; B: target RGB'][channel];
 if(!data)return;
 const {a,b,match}=data;
 for(let [id,f] of [['a',a],['b',b]]){
  const ctx=$(id).getContext('2d'),image=ctx.createImageData(f.width,f.height);
  for(let i=0;i<f.range.length;i++){
   const z=f.range[i],s=match.status[i];
   let rgb=colors[0];
   if(z){
    const t=Math.min(1,Math.log(1+z)/Math.log(21));
    if(channel===0||channel===4&&id==='b')rgb=f.rgb.subarray(3*i,3*i+3);
    if(channel===1)rgb=[225-203*t,255-222*t,90+150*Math.sin(t*Math.PI)-20*t];
    if(channel===2)rgb=Array.from(f.normal.subarray(i*3,i*3+3),v=>127.5*(1+v));
    if(channel===3)rgb=colors[f.label[i]];
    if(channel===4&&id==='a')rgb=s===2?[255,124,61]:s===3?[145,145,145]:[124,174,120]
   }
   image.data.set(rgb,i*4);image.data[i*4+3]=255
  }
  ctx.putImageData(image,0,0);
  if(selected!==null&&a.label[selected]){
   const i=selected,x=id==='a'?i%512+.5:match.uv[2*i]*512,y=id==='a'?Math.floor(i/512)+.5:match.uv[2*i+1]*256;
   ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.strokeStyle='black';ctx.lineWidth=4;ctx.stroke();
   ctx.lineWidth=2;ctx.strokeStyle=match.status[i]===2?'#ff873c':'#edff59';ctx.stroke()
  }
 }
 const i=selected;
 $('pick').textContent=i===null?'Select a point in A to find it in B.':!a.label[i]?'Sky · no surface to track.':
  labels[a.label[i]]+' · '+a.range[i].toFixed(3)+' m from A · '+['','visible in B','hidden by a closer surface in B','unresolved'][match.status[i]]
}
$('a').onclick=e=>{
 const box=$('a').getBoundingClientRect();
 selected=Math.floor((e.clientY-box.top)/box.height*256)*512+Math.floor((e.clientX-box.left)/box.width*512);paint()
};
function wheel(){
 if(!data)return;
 loads=reactions({...data,w},data.a,+$('ahead').value,+$('weak').value);
 const {mae,prediction,simulation,sensed,blocked}=loads;
 $('mae').textContent=mae===null?'No comparison':'Mean absolute error: '+mae.toFixed(1)+' N';
 const bar=v=>'<span style="--v:'+Math.min(100,(v||0)/2)+'%">'+(v==null?'—':v.toFixed(1))+'</span>';
 $('wheel').innerHTML=['L1','L2','L3','R3','R2','R1'].map((name,i)=>'<div>'+name+' <small>'+(sensed[i]===null?'blind':Math.round(sensed[i]*1000)+' mm')+'</small>'+bar(prediction?.[i])+bar(simulation?.[i])+'</div>').join('');
 $('reason').textContent=blocked.some(Boolean)?'Obstacle in the wheel patch. Soil-only comparison withheld.':
 sensed.includes(null)?'Insufficient soil returns. All six patches are required to predict the load distribution.':
 mae===null?'No supported equilibrium found.':'Heights relative to the rover origin. L1 and R1 are the front wheels. Bars span 0–200 N.'
}
function busy(on){
 for(let id of ['turn','tilt','shift','area','mast','save','weak','ahead'])$(id).disabled=on;
 $('state').textContent=on?'Tracing rays…':'512 × 256 · synchronized'
}
function run(){
 busy(true);selected=null;
 const area=$('area').selectedIndex,pose=area===initial?[area,num('x',30),num('y',30),num('yaw',10000)]:[area,0,0,0];
 const turn=parseFloat($('turn').value),tilt=parseFloat($('tilt').value.replace('−','-')),shift=+$('shift').value;
 worker.postMessage({pose,height:+$('mast').value,turn,tilt,shift})
}
worker.onerror=()=>{$('state').textContent='Frame failed · reload to retry'};
worker.onmessage=({data:result})=>{
 if(result.error){$('state').textContent=result.error;return}
 data=result;const {q,match,p}=data;
 if(w?.id!==q.pose[0])w=world(q.pose[0]);
 $('predict').href='rollout.html?'+new URLSearchParams({area:q.pose[0],x:p.x,y:p.y,yaw:p.yaw,mast:$('mast').value});
 const deg=n=>n===null?'—':n.toFixed(2)+'°';
 $('coords').textContent='E '+p.x.toFixed(2)+' m  /  N '+p.y.toFixed(2)+' m  /  heading '+((p.yaw/rad%360+360)%360).toFixed(1)+'°  ·  Compact wheel rover, frozen pose';
 $('second').textContent='B  /  '+q.turn+'° yaw · '+q.tilt+'° tilt · '+q.shift*100+' cm right';
 $('hiddenCount').textContent=match.blocked.toLocaleString('en-US');
 $('near').textContent=deg(match.nearDeg);$('far').textContent=deg(match.farDeg);
 paint();wheel();busy(false)
};
$('save').onclick=()=>{
 const metadata={format:'Abyss 03 v1',labels,frame:'Row-major pixel centers; RGB8 and ENU normal XYZ interleaved; radial range m, 0 invalid. Camera yaw clockwise from north, pitch up (radians); pose [area,east m,north m,yaw rad].',match:'A to B normalized UV, -1 invalid. Status 0 sky, 1 visible, 2 occluded, 3 unresolved. Tolerance 0.1 mm.',wheel:'front left via rear left: L1,L2,L3,R3,R2,R1; 60 kg; g 9.80665; k 4000 N/m except weak index (1000 N/m); heights m relative to p.z; forces N'};
 const blob=new Blob([JSON.stringify({metadata,...data,loads},(_,v)=>ArrayBuffer.isView(v)?Array.from(v):v)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='abyss-03-area-'+w.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
};
for(let id of ['turn','tilt','shift','area','mast'])$(id).onchange=run;
$('weak').onchange=$('ahead').onchange=wheel;
paint();run()
