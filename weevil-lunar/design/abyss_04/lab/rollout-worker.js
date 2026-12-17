import {observe,rollout,choose,trial,fitCompliance} from './rollout.js';
let cad,obs,area,config,rows=[],tick=0,gain=1,log=[],hold=false,latched=false,total=0,weakHypothesis=-1,moves=0;
function message(){
 const {p,f,measured,encoded}=obs;
 postMessage({p,f,measured,rows,tick,gain,log,hold,latched,total,weakHypothesis,soil:[...encoded.bins.values()].map(a=>a[0]),rocks:encoded.obstacles.filter((_,i)=>i%5===0)})
}
function forecast(){
 rows=config.plan==='auto'&&config.mode==='temporal'?choose(obs,config.horizon,gain).rows:
  rollout(obs,Array(config.horizon).fill(config.plan==='auto'?'straight':config.plan),gain)
}
self.onmessage=async({data:m})=>{
 try{
  cad??=await fetch('./compact.json').then(r=>{if(!r.ok)throw Error('CAD unavailable');return r.json()});
  if(m.type==='reset'){
   config=m.config;area=config.area;gain=1;tick=0;log=[];hold=false;latched=false;total=0;weakHypothesis=-1;moves=0;
   obs=observe(area,config.start,cad,config.mast);forecast();message();return
  }
  if(!obs)return;
  if(m.type==='plan'){
   config.plan=m.plan;config.horizon=m.horizon;config.mode=m.mode;forecast();message();return
  }
  if(m.type==='replan'){
   if(latched)return;
   hold=false;forecast();message();return
  }
  if(m.type==='step'&&!hold&&!latched){
   const q=rows[0],r=trial(area,obs,q,{fault:config.fault,mode:config.mode,tick:moves,gain});
   log.push({tick:tick+1,mode:config.mode,forecast:rows,result:r});tick++;total+=r.energy;hold=r.stop;
   if(config.fault==='drive'&&moves>=2&&!r.executed)latched=true;
   if(r.executed){
    moves++;
    gain=r.gain;
    weakHypothesis=fitCompliance(obs.contacts,q,r,weakHypothesis);
    obs=observe(area,r.pose,cad,config.mast,config.fault==='soft'?0:-1);
    obs.weakHypothesis=weakHypothesis;
   }
   forecast();message();
  }
 }catch(e){postMessage({error:e.message})}
}
