import {ACTIONS,WHEELS,LIMITS} from './rollout.js';
import {rad} from './terrain.js';
const $=id=>document.getElementById(id),worker=new Worker('./rollout-worker.js',{type:'module'}),params=new URLSearchParams(location.search);
const num=(k,b)=>Number.isFinite(+params.get(k))&&Math.abs(+params.get(k))<=b?+params.get(k):0;
const initial=Math.floor(Math.abs(num('area',3))),start={x:num('x',30),y:num('y',30),yaw:num('yaw',10000)};
$('area').selectedIndex=initial;
if([.5,.7,.8,1].includes(+params.get('mast'))&&[...$('mast').options].some(o=>+o.value===+params.get('mast')))$('mast').value=params.get('mast');
let data,selected=0,busy=true,config;
const txt=(id,v)=>$(id).textContent=v,fmt=(n,d=1)=>n==null?'—':n.toFixed(d);
const controls=['area','mast','fault','reset','mode','plan','horizon','step','replan','export'];
function lock(on){
 busy=on;for(const k of controls)$(k).disabled=on;
 if(!on){$('step').disabled=!!data?.hold||!!data?.latched;$('replan').disabled=!data?.hold||!!data?.latched;$('export').disabled=!data}
}
function send(type,extra={}){lock(true);txt('status','Computing forecast…');worker.postMessage({type,...extra})}
function reset(){
 config={area:$('area').selectedIndex,mast:+$('mast').value,fault:$('fault').value,mode:$('mode').value,
 plan:$('plan').value,horizon:+$('horizon').value,start:$('area').selectedIndex===initial?start:{x:0,y:0,yaw:0}};
 selected=0;send('reset',{config})
}
function map(){
 const c=$('map'),ctx=c.getContext('2d'),{p,soil,rocks,rows}=data,s=100;
 const xy=v=>[c.width/2+(v[0]-p.x)*s,c.height/2-(v[1]-p.y)*s];
 ctx.fillStyle='#0b1111';ctx.fillRect(0,0,c.width,c.height);
 ctx.strokeStyle='#263331';ctx.lineWidth=1;
 for(let i=-7;i<=7;i++){ctx.beginPath();ctx.moveTo(c.width/2+i*50,0);ctx.lineTo(c.width/2+i*50,c.height);ctx.stroke()}
 for(let i=-5;i<=5;i++){ctx.beginPath();ctx.moveTo(0,c.height/2+i*50);ctx.lineTo(c.width,c.height/2+i*50);ctx.stroke()}
 ctx.fillStyle='#6a8057';for(let pt of soil){const [x,y]=xy(pt);ctx.fillRect(x-1,y-1,3,3)}
 ctx.fillStyle='#ed9f68';for(let pt of rocks){const [x,y]=xy(pt);ctx.fillRect(x-1,y-1,2,2)}
 ctx.setLineDash([5,5]);ctx.lineWidth=2;ctx.strokeStyle='#8bc4fc';ctx.beginPath();ctx.moveTo(...xy([p.x,p.y]));
 for(let r of rows)ctx.lineTo(...xy([r.pose.x,r.pose.y]));ctx.stroke();ctx.setLineDash([]);
 for(let [i,r] of rows.entries()){const [x,y]=xy([r.pose.x,r.pose.y]);ctx.fillStyle=r.admissible?'#8bc4fc':'#ff9e60';ctx.beginPath();ctx.arc(x,y,i===selected?5:3,0,Math.PI*2);ctx.fill()}
 ctx.save();ctx.translate(...xy([p.x,p.y]));ctx.rotate(p.yaw);ctx.strokeStyle='#f6f9f3';ctx.lineWidth=2;ctx.strokeRect(-20,-31,40,62);ctx.fillStyle='#f6f9f3';ctx.beginPath();ctx.moveTo(0,-39);ctx.lineTo(-7,-25);ctx.lineTo(7,-25);ctx.fill();ctx.restore();
 ctx.fillStyle='#b6c3be';ctx.font='14px monospace';ctx.fillText('N ↑',12,22);ctx.fillText('0.5 m grid',12,c.height-12)
}
function pano(){
 const c=$('pano'),ctx=c.getContext('2d'),f=data.f,img=ctx.createImageData(f.width,f.height);
 for(let i=0;i<f.range.length;i++){img.data.set(f.rgb.subarray(i*3,i*3+3),i*4);img.data[i*4+3]=255}
 ctx.putImageData(img,0,0)
}
function loadbars(pred,actual){
 const cell=(v,cls)=>'<div>'+fmt(v)+' N</div><div class="line '+cls+'"><span style="width:'+Math.min(100,(v??0)/300*100)+'%"></span></div>';
 $('loads').innerHTML=WHEELS.map((n,i)=>'<div class="load"><b>'+n+'</b>'+cell(pred?.[i],'')+cell(actual?.[i],'actual')+'</div>').join('')
}
function detail(){
 const r=data.rows[selected];if(!r)return;
 const {state}=r;
 txt('details','Step '+r.step+' · '+ACTIONS[r.command].name+' · grade '+fmt(state.grade)+'° · relief '+fmt(state.rough==null?null:state.rough*1000)+' mm · '+(r.admissible?'Preview admitted':r.reason||'Earlier step blocked'));
 loadbars(state.forces,data.measured.forces);txt('loadnote','Lime: predicted step '+r.step+' · blue: current observed loads. Both in N; bars span 300 N.');
 [...$('future').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===selected));map()
}
function paint(){
 let {rows,log,p,tick,hold,latched,total,gain}=data,last=log.at(-1)?.result;
 txt('coordinates','E '+fmt(p.x,2)+' / N '+fmt(p.y,2)+' m · '+fmt(((p.yaw/rad%360)+360)%360,0)+'°');
 txt('gain',fmt(gain,2)+'×');txt('hypothesis',data.weakHypothesis<0?'Firm prior':WHEELS[data.weakHypothesis]+' soft');txt('energy',fmt(total,0)+' J');
 $('future').replaceChildren();
 for(let [i,r] of rows.entries()){
  const b=document.createElement('button');b.className=r.admissible?'':'blocked';b.innerHTML='<strong>+'+r.step+' s</strong><span>'+ACTIONS[r.command].name+'</span><span>'+(r.admissible?'Admitted':'Blocked')+'</span>';
  b.onclick=()=>{selected=i;detail()};$('future').append(b)
 }
 $('ledger').replaceChildren();
 for(let entry of log){
  const r=entry.result,tr=document.createElement('tr'),vals=[entry.tick,ACTIONS[entry.forecast[0].command].name,r.executed?(r.stop?'Moved · held':'Moved'):r.reason,fmt(r.error),fmt(r.persistenceError),r.executed?fmt(r.odometryError*100,1)+' cm':'—'];
  for(let v of vals){let td=document.createElement('td');td.textContent=v;tr.append(td)}$('ledger').append(tr)
 }
 if(!tick){let tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.textContent='No executed trials yet.';tr.append(td);$('ledger').append(tr)}
 txt('status',latched?'Drive fault latched · reset trial':hold?(last?.reason||'Hold')+' · replan to continue':tick?'Observation updated · choose next step':'Ready · '+rows.filter(r=>r.admissible).length+' / '+rows.length+' forecast steps admitted');
 $('status').classList.toggle('warn',!!hold||!!latched||!rows[0].admissible);
 selected=Math.min(selected,rows.length-1);pano();detail();
 if(last?.executed){loadbars(log.at(-1).forecast[0].state.forces,last.actual.forces);txt('loadnote','Matched comparison for last executed step · lime forecast, blue simulated actual. Select a future step to inspect its prediction.')}
}
worker.onmessage=({data:r})=>{if(r.error){txt('status',r.error);lock(false);$('step').disabled=true;return}data=r;paint();lock(false)};
worker.onerror=()=>{txt('status','Worker failed. Reset trial or reload.');lock(false);$('step').disabled=true};
$('reset').onclick=reset;for(let k of ['area','mast','fault'])$(k).onchange=reset;
for(let k of ['mode','plan','horizon'])$(k).onchange=()=>{selected=0;const m={mode:$('mode').value,plan:$('plan').value,horizon:+$('horizon').value};Object.assign(config,m);send('plan',m)};
$('step').onclick=()=>{selected=0;send('step')};$('replan').onclick=()=>send('replan');
$('export').onclick=()=>{const file=new Blob([JSON.stringify({version:'Abyss04 v1',limits:LIMITS,config,pose:data.p,log:data.log,future:data.rows},null,2)],{type:'application/json'}),href=URL.createObjectURL(file),a=document.createElement('a');a.href=href;a.download='abyss04-trial.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),5000)};
reset()
