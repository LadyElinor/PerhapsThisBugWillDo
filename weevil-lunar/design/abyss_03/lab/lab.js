import {world,pose,areas,rad,min,max,sin,cos,hypot,PI,abs} from './terrain.js';
import {scene,dress as dressPatch} from './scene.js';
const $=id=>document.getElementById(id),draw=scene($('world')),map=$('map').getContext('2d');
let w,p,trip,goal,log,mode=0,orbit=0,tilt=0,zoom=1,guard=false,dirty=true,msg='',lastBlock='',tick=0,pressed=new Set(),touches=new Map(),buttons=new Map();
const stop=()=>{pressed.clear();buttons.clear();touches.clear();document.querySelectorAll('.on').forEach(b=>b.classList.remove('on'))};
const legs=[0,5,1,4,2,3].map(i=>{let e=document.createElement('i');e.title='Leg '+(i+1);$('feet').append(e);return [i,e]});
function record(event,q=p){
 log.push([w.id,log.length,event,trip,q.x,q.y,(q.yaw/rad%360+360)%360,q.grade,q.gap*1000,q.sw+1,...q.legs.map(l=>l.z),Number(guard),...q.gaps.map(g=>g*1000),"COTS-1.2-G"].map(v=>typeof v==='number'&&!Number.isInteger(v)?v.toFixed(5):v).join(','))
}
function init(){
 stop();w=world($('area').selectedIndex);dressPatch(w);p=pose(w,0,0,0,0);trip=goal=0;log=[];msg=lastBlock='';orbit=tilt=0;zoom=1;mode=0;dirty=true;record('start');
 $('station').textContent=areas[w.id][0];$('description').textContent=areas[w.id][1];$('load').hidden=true
}


let elapsed=0,auto=false,segment=0,step=0,turnStep=0,angle0=0;
function running(on){
 auto=on;$('auto').textContent=on?'Stop route':'Run route';
 if(on){elapsed=0;segment=step=turnStep=angle0=0;record('reference start')}
}
function reference(dt){
 let end=w.goals[segment],start=w.goals[segment-1]||[0,0],dx=end[0]-start[0],dy=end[1]-start[1],distance=hypot(dx,dy),angle=Math.atan2(dx,dy);
 elapsed+=dt;const n=Math.floor(elapsed*100);elapsed-=n/100;
 for(let j=0;j<n;j++){
  let t=step/600,yaw=angle,advance=0;
  if(turnStep<100&&abs(angle-angle0)>.001){
   turnStep=min(100,turnStep+1.35/abs(angle-angle0));
   yaw=angle0+(angle-angle0)*turnStep/100;
  }else{
   let old=step;step=min(600,step+6.3/distance);advance=(step-old)*distance/600;t=step/600
  }
  let q=pose(w,start[0]+dx*t,start[1]+dy*t,yaw,(p.phase+advance*5)%6);
  if(!accept(q,advance)){running(false);return}
  if(step===600){
   angle0=angle;step=turnStep=0;segment++;record('segment end');
   if(segment===3){running(false);record('reference end')}
   break
  }
 }
 record('reference')
}
function move(dt){
 let held=k=>pressed.has(k)||[...buttons.values()].includes(k);
 let v=(held('w')-held('s'))*1.05,turn=(held('d')-held('a'))*1.38;
 if(!v&&!turn){if(auto)reference(dt);return}
 if(auto)running(false);
 let n=Math.ceil(dt/.018);
 for(let j=0;j<n;j++){
  let yaw=p.yaw+turn*dt/n,d=v*dt/n,phase=(p.phase+d*5+6)%6;
  let q=pose(w,p.x+d*sin(yaw),p.y+d*cos(yaw),yaw,phase);
  if(!accept(q,d))break
 }
 if(!lastBlock)record('move')
}
function accept(q,d){
  let block=q.invalid||(guard&&q.grade>5&&q.grade>=p.grade?'5° study limit':'');
  if(block&&block===lastBlock)return false;
  dirty=true;
  if(block){
   if(block!==lastBlock)record('blocked: '+block,q);
   lastBlock=block;msg=block+' · reverse or change course';return false
  }
  lastBlock=msg='';trip+=abs(d);p=q;
  let g=w.goals[goal];
  if(g&&hypot(g[0]-p.x,g[1]-p.y)<.85){goal++;record('waypoint '+goal)}
  return true
}
function radar(g){
 let c=map;c.clearRect(0,0,360,360);c.save();c.translate(180,180);
 const disc=(x,y,r,col,stroke=false)=>{c.beginPath();c.arc(x,y,r,0,2*PI);if(stroke){c.strokeStyle=col;c.stroke()}else{c.fillStyle=col;c.fill()}};
 disc(0,0,175,'#0b110ff0');disc(0,0,174,'#ddddcc99',true);
 c.beginPath();c.arc(0,0,170,0,2*PI);c.clip();
 for(let r of [50,100,150])disc(0,0,r,'#74857566',true);
 c.save();c.scale(10,-10);c.translate(-p.x,-p.y);c.lineWidth=.14;
 if(w.id===1)disc(48,29,50,'#ad7b5755');
 for(let o of w.rocks){disc(o.x,o.y,o.r+.64,'#81857955');disc(o.x,o.y,o.r,'#999b96')}
 c.strokeStyle='#c5db9c';c.beginPath();for(let xy of trail)c.lineTo(...xy);c.stroke();
 if(g){let x=g[0]-p.x,y=g[1]-p.y,r=max(1,hypot(x,y)/15);c.translate(p.x+x/r,p.y+y/r);c.rotate(.785);c.fillStyle='#dbfc87';c.fillRect(-.77,-.77,1.54,1.54)}
 c.restore();c.fillStyle='#fff';c.font='bold 23px monospace';c.fillText('N',-7,-139);c.font='20px monospace';c.fillText('5 m',-16,148);c.rotate(p.yaw);c.beginPath();c.moveTo(0,-15);c.lineTo(10,12);c.lineTo(0,7);c.lineTo(-10,12);c.fill();c.restore()
}
let trail=[];
function render(){
 let g=w.goals[goal],a=p.yaw+orbit,dist=[2.82,8.7,1.75][mode]*zoom,angle=min(1.565,max(.12,[.235,1.56,.17][mode]+tilt)),d=dist*cos(angle);
 let x=p.x-d*sin(a),y=p.y-d*cos(a),z=max(w.h(x,y)+.24,p.base+.22+dist*sin(angle));
 for(let r of w.rocks){let dx=r.x-p.x,dy=r.y-p.y,t=-(dx*sin(a)+dy*cos(a))/d;
  if(t>0&&t<1.12&&abs(dx*cos(a)-dy*sin(a))<r.r+.13)z=max(z,p.base+.22+(r.z+r.t+.15-p.base-.22)/t)}
 let eye=[x,y,z],look=[p.x,p.y,p.base+.22];
 draw(w,p,eye,look,g,$('marker'));radar(g);
 $('cam').textContent=['Chase','Overhead','Close'][mode];
 $('trip').textContent=trip.toFixed(1)+' m';$('grade').textContent=p.grade.toFixed(1)+'°';$('gap').textContent=Math.floor(p.gap*1000)+' mm';$('gap').title='Minimum at '+['aft right','aft left','front right','front left'][p.gaps.indexOf(p.gap)]
 $('grade').style.color=p.grade>5?'#ffbd71':'';$('stance').textContent=p.sw<0?'6 / 6':'5 / 6';
 for(let [i,e] of legs)e.classList.toggle('up',i===p.sw);
 $('target').textContent=g?g[2]:'Traverse complete';
 $('progress').textContent=g?('Point '+(goal+1)+' / 3  ·  '+hypot(g[0]-p.x,g[1]-p.y).toFixed(1)+' m'):'3 / 3 recorded · Free drive';
 if(g)$('range').textContent=hypot(g[0]-p.x,g[1]-p.y).toFixed(1)+' m';
 $('alert').textContent=msg||(p.grade>5?'Outside the 5° nominal study':'');
 dirty=false
}
$('auto').onclick=()=>{if(auto){running(false);record('reference paused')}else{reset();running(true)}};
function reset(){running(false);trail=[[0,0]];init()}
function camera(){mode=(mode+1)%3;zoom=1;orbit=tilt=0;dirty=true}
$('cam').onclick=camera;$('reset').onclick=reset;$('area').onchange=reset;
$('guide').onclick=()=>{stop();$('book').showModal()};
$('guard').onclick=()=>{guard=!guard;$('guard').textContent='5° stop: '+(guard?'on':'off');$('guard').setAttribute('aria-pressed',guard);msg=lastBlock='';dirty=true;record('guard change')};
$('save').onclick=()=>{
 let csv='patch_id,sequence,event,distance_m,east_m,north_m,heading_deg,grade_deg,catch_gap_mm,swing_leg_0_none,pad1_ground_m,pad2_ground_m,pad3_ground_m,pad4_ground_m,pad5_ground_m,pad6_ground_m,guard_enabled,aft_right_mm,aft_left_mm,front_right_mm,front_left_mm,guide_design\n'+log.join('\n')+'\n';
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='weevil-'+['plain','shorty','camelot','massif'][w.id]+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
};
const keys={arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'};
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||$('book').open)return;
 let k=e.key.toLowerCase();if(e.target===$('area')&&keys[k])return;
 k=keys[k]||k;if(['a','d','s','w'].includes(k)){pressed.add(k);e.preventDefault()}else if(!e.repeat){if(k==='c')camera();if(k==='r')reset()}
});
addEventListener('keyup',e=>{let k=e.key.toLowerCase();pressed.delete(keys[k]||k)});
$('area').addEventListener('change',()=>$('area').blur());
addEventListener('blur',stop);addEventListener('visibilitychange',stop);addEventListener('resize',()=>dirty=true);
document.querySelectorAll('[data-move]').forEach(b=>{
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);buttons.set(e.pointerId,b.dataset.move);b.classList.add('on');e.preventDefault()};
 b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{buttons.delete(e.pointerId);b.classList.remove('on')};
 b.onclick=e=>{if(e.detail===0){buttons.set(-1,b.dataset.move);setTimeout(()=>buttons.delete(-1),250)}};
 b.oncontextmenu=e=>e.preventDefault()
});
let cv=$('world'),pinch=()=>{let [a,b]=[...touches.values()];return hypot(a.x-b.x,a.y-b.y)||1};
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);touches.set(e.pointerId,e)};
cv.onpointermove=e=>{
 let old=touches.get(e.pointerId);if(!old)return;
 if(touches.size>1){let k=pinch();touches.set(e.pointerId,e);zoom=min(2.6,max(.55,zoom*k/pinch()))}
 else{orbit-=(e.x-old.x)*.007;tilt=min(1.56,max(.12,[.235,1.56,.17][mode]+tilt+(e.y-old.y)*.006))-[.235,1.56,.17][mode];touches.set(e.pointerId,e)}dirty=true
};
cv.onpointerup=cv.onpointercancel=cv.onlostpointercapture=e=>touches.delete(e.pointerId);
cv.onwheel=e=>{e.preventDefault();zoom=max(.55,min(2.6,zoom*Math.exp(e.deltaY*.001)));dirty=true};
function frame(t){
 let dt=min(.18,(t-tick)/1000);tick=t;
 if(!$('book').open)move(dt);
 if(dirty){let q=trail.at(-1);if(hypot(q[0]-p.x,q[1]-p.y)>.15)trail.push([p.x,p.y]);render()}
 requestAnimationFrame(frame)
}
reset();requestAnimationFrame(frame)

$('vision').onclick=()=>{
 stop();running(false);
 const params=new URLSearchParams({area:w.id,x:p.x,y:p.y,yaw:p.yaw});
 window.open('vision.html?'+params,'_blank','noopener')
};
