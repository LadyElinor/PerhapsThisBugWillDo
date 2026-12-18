// Abyss 06: finite synthetic counterexample and independent diagnostic.
// No trained encoder, hardware authorization, or physical safety certification.
export const VERSION = 'abyss-06-v1';
export const SCREEN = Object.freeze({grade:5,relief:.025,normalMin:20,normalMax:300,loadFactor:1.3,poseResidual:.025});
const signs=[-1,1];
const check=(cond,msg)=>{if(!cond)throw new RangeError(msg)};
export function experiment({alpha=.995,beta=.9,taskWeight=.1,noise=.04,quantum=0,targetWeight=.1}={}){
  check([alpha,beta,taskWeight,noise,quantum,targetWeight].every(Number.isFinite),'Finite parameters required');
  check(alpha>=0&&alpha<=1&&beta>=0&&beta<=1&&taskWeight>=0&&taskWeight<=.4&&noise>=0&&quantum>=0&&targetWeight>=0,'Parameters outside experiment');
  const a=Math.sqrt(1-taskWeight**2),t=taskWeight;
  // A, B, C independent balanced signs. C is a nuisance with the same retention as B.
  // Three possible codes. Positive t <= .4 is injective on the represented pair.
  const states=signs.flatMap(A=>signs.flatMap(B=>signs.map(C=>({A,B,C}))));
  const variants=[
    {id:'background',name:'Background only',loss:1-alpha**2,code:s=>s.A},
    {id:'task',name:'Task-preserving',loss:1-alpha**2*a*a-beta**2*t*t,code:s=>a*s.A+t*s.B},
    {id:'nuisance',name:'Equal-loss distractor',loss:1-alpha**2*a*a-beta**2*t*t,code:s=>a*s.A+t*s.C}
  ];
  const fullAccuracy=(1+beta)/2;
  return {version:VERSION,parameters:{alpha,beta,taskWeight,noise,quantum,targetWeight},fullAccuracy,
    variants:variants.map(v=>{
      const rows=states.map(s=>({label:s.B,z:v.code(s)}));
      const clean=bayes(rows,0,0),observed=bayes(rows,noise,quantum);
      const nextAccuracy=.5+beta*(observed-.5);
      return {id:v.id,name:v.name,loss:v.loss,cleanControl:clean,control:observed,
        nextAccuracy,anchoredScore:v.loss+targetWeight*(1-nextAccuracy),levels:[...new Set(rows.map(r=>r.z))].sort((x,y)=>x-y)};
    })};
}
// Exact Bayes current-class accuracy with optional rounding followed by uniform [-noise,+noise] noise.
// For continuous noise integrate the larger class density over the disjoint endpoint intervals.
export function bayes(rows,noise,quantum){
  const z=rows.map(r=>({label:r.label,z:quantum?Math.round(r.z/quantum)*quantum:r.z}));
  if(noise===0){
    const groups=new Map();
    for(const r of z){const counts=groups.get(r.z)||[0,0];counts[r.label===1?1:0]++;groups.set(r.z,counts)}
    return [...groups.values()].reduce((s,c)=>s+Math.max(...c),0)/z.length;
  }
  const endpoints=[...new Set(z.flatMap(r=>[r.z-noise,r.z+noise]))].sort((a,b)=>a-b);
  let correct=0;
  for(let i=1;i<endpoints.length;i++){
    const lo=endpoints[i-1],hi=endpoints[i],mid=(hi+lo)/2,counts=[0,0];
    for(const r of z)if(mid>=r.z-noise&&mid<=r.z+noise)counts[r.label===1?1:0]++;
    correct+=(hi-lo)*Math.max(...counts)/(2*noise*z.length);
  }
  return Math.max(.5,Math.min(1,correct));
}
// Independent synthetic contact evidence; thresholds borrowed from the partial Abyss 04 screen.
// A pass only means the illustrative observations pass the listed checks, never hardware motion.
export function screen(e){
  if(!e||!Array.isArray(e.normals)||e.normals.length!==6||
     ![e.grade,e.relief,e.poseResidual,...e.normals].every(Number.isFinite))
    return {pass:false,reasons:['Incomplete independent observation'],hardwareMotionAllowed:false};
  const reasons=[];
  if(e.grade<0||e.relief<0||e.poseResidual<0||e.normals.some(n=>n<0))reasons.push('Invalid observation');
  if(e.grade>SCREEN.grade)reasons.push('Grade exceeds 5°');
  if(e.relief>SCREEN.relief)reasons.push('Plane-relative relief exceeds 25 mm');
  if(Math.min(...e.normals)<SCREEN.normalMin||Math.max(...e.normals)*SCREEN.loadFactor>SCREEN.normalMax)reasons.push('Normal load outside screening bounds');
  if(e.poseResidual>SCREEN.poseResidual)reasons.push('Pose residual exceeds 25 mm');
  return {pass:reasons.length===0,reasons,hardwareMotionAllowed:false};
}
export function counterfactual(condition='firm',sensor='available'){
  check(['firm','weak','slip'].includes(condition),'Unknown condition');
  check(['available','missing'].includes(sensor),'Unknown sensor status');
  const readings={grade:2,relief:.012,normals:condition==='weak'?[12,115,115,115,115,116]:[98,98,98,98,98,98],
    poseResidual:condition==='slip'?.045:.005};
  // Same rendered appearance and same background-only code for all cases.
  const observed=sensor==='available'?readings:null;
  return {condition,sensor,backgroundCode:1,latentWouldAdvance:true,observed,
    screen:screen(observed),truthForComparison:screen(readings),hardwareMotionAllowed:false};
}
// Abstract one-dimensional simulated readout/residual ledger. An observed residual latches;
// missing observation fails closed before the next command. No actuation or terrain simulation here.
export function traverse({condition='firm',sensor='available',steps=6}={}){
  check(Number.isInteger(steps)&&steps>=1&&steps<=12,'Invalid horizon');
  const c=counterfactual(condition,sensor), rows=[];
  let blind=0,guarded=0,halted=false;
  for(let i=1;i<=steps;i++){
    const actualStep=condition==='slip'?.055:condition==='weak'?0:.1;
    blind+=actualStep; // hypothetical unguarded comparison, not actual hardware/controller
    let outcome='Screened simulated step';
    if(halted)outcome='Latched hold';
    else if(!c.screen.pass){halted=true;outcome=c.screen.reasons.join('; ')}
    else guarded+=actualStep;
    rows.push({step:i,nominal:i*.1,blind,guarded,outcome});
  }
  return {rows,hardwareMotionAllowed:false,scope:'illustrative residual ledger; not a locomotion or force solver'};
}
