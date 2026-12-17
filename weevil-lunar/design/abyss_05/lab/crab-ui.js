import {CONTACTS,evaluate,hull,matrix,pad,budget} from './crab-model.js';
const $=s=>document.getElementById(s),fmt=(x,d=1)=>x===null?'—':x.toFixed(d),corners={center:[0,0],fl:[.04,.03],fr:[.04,-.03],rl:[-.04,.03],rr:[-.04,-.03]};
let lost=[1],r;
const names={six:['L1','L2','L3','R3','R2','R1'],eight:['L1','L2','L3','L4','R4','R3','R2','R1']};
function render(){
 const kind=$('layout').value,[dx,dy]=corners[$('com').value],n=names[kind];
 r=evaluate(kind,{lost,dx,dy,slope:+$('slope').value,bearing:+$('bearing').value});
 const xy=p=>[220-p[1]*300,180-p[0]*300],pair=p=>xy(p).join(',');
 const active=r.pts.filter((_,i)=>!lost.includes(i)),polygon=hull(active).map(pair).join(' ');
 let svg='<g stroke="#293936" stroke-width="1">';
 for(let k=-4;k<=4;k++){let d=k*30;svg+='<path d="M'+(220+d)+' 20 V340 M40 '+(180+d)+' H400"/>'}svg+='</g>';
 svg+='<polygon points="'+polygon+'" fill="#51683b" fill-opacity=".36" stroke="#b9d583" stroke-width="2"/><rect x="160" y="87" width="120" height="186" rx="9" fill="#2a3a38" fill-opacity=".84" stroke="#a2b2a8"/><path d="M220 97 l-8 13 h16 Z" fill="#f0f4eb"/>';
 r.pts.forEach((v,i)=>{let [x,y]=xy(v),dead=lost.includes(i),f=r.forces[i];svg+='<path d="M220 '+y+' H'+x+'" stroke="#738780" stroke-dasharray="3 5"/><circle cx="'+x+'" cy="'+y+'" r="20" fill="'+(dead?'#59382c':f!==null&&f>300?'#ba7953':'#304b44')+'" stroke="'+(dead?'#ff9e60':'#d9ecb2')+'" stroke-width="2"/><text x="'+x+'" y="'+(y+4)+'" fill="#f4f7ec" text-anchor="middle" font-size="12">'+n[i]+'</text>';if(dead)svg+='<path d="M'+(x-13)+' '+(y-13)+' l26 26 m0 -26 l-26 26" stroke="#ff9e60" stroke-width="2"/>'});
 const [x,y]=xy(r.com);svg+='<path d="M'+(x-9)+' '+y+' h18 M'+x+' '+(y-9)+' v18" stroke="#fff" stroke-width="3"/><text x="17" y="20" fill="#b6c3be" font-size="12">FORWARD ↑ · LEFT ←</text>';
 $('footprint').innerHTML=svg;
 $('loss').replaceChildren();
 n.forEach((v,i)=>{let b=document.createElement('button');b.textContent=v;b.setAttribute('aria-label','Lose support '+v);b.setAttribute('aria-pressed',lost.includes(i));b.disabled=lost.length===2&&!lost.includes(i);b.onclick=()=>{lost=lost.includes(i)?lost.filter(j=>i!==j):[...lost,i];render()};$('loss').append(b)});
 $('readout').textContent=(r.pass?'Screen passes':'Screen fails')+' · margin '+fmt(r.margin===null?null:r.margin*1000)+' mm · peak '+fmt(r.peak)+' N';
 $('readout').classList.toggle('fail',!r.pass);
 $('forces').innerHTML=n.map((v,i)=>{const f=r.forces[i];return '<div class="force"><b>'+v+'</b><div class="track '+(f>300?'over':'')+'"><span style="width:'+Math.min(100,(f??0)/450*100)+'%"></span></div><span>'+(lost.includes(i)?'Lost':fmt(f)+' N')+'</span></div>'}).join('');
 tips()
}
function tips(){const d=+$('diam').value,o=+$('offset').value,p=pad(r.peak,d,o);
 $('diamOut').textContent=d+' mm';$('offsetOut').textContent=o+' mm';
 $('pressure').textContent=fmt(p.pressure)+' kPa';$('moment').textContent=fmt(p.moment,2)+' N·m'}
function mass(){let v=+$('mass').value,b=budget(v);$('massOut').textContent=v.toFixed(2)+' kg';$('budget').textContent=b.allocation.toFixed(3)+' kg allocated · '+b.reserve.toFixed(3)+' kg reserve · '+(b.pass?'Budget passes':'Reserve fails');$('budget').classList.toggle('fail',!b.pass)}
$('layout').onchange=()=>{lost=[1];render()};for(let k of ['slope','bearing','com'])$(k).onchange=render;
$('diam').oninput=$('offset').oninput=tips;$('mass').oninput=mass;
$('matrix').innerHTML=Object.keys(CONTACTS).map(k=>{let g=matrix(k);return '<tr><th>'+k+'</th>'+g.map(v=>'<td>'+v.pass+' / '+v.total+'</td>').join('')+'<td>'+fmt(g[2].worstMargin*1000)+' mm</td></tr>'}).join('');
render();mass()
