(function(root){
const dayKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const CALIB={min:0.45,max:1.6};
const BASE=c=>({k:Number(c&&c.k)||1,n:Number(c&&c.n)||0,last:(c&&c.last)||null});
// 三个指标 → 座位数；k 是每个人自己的运力系数，来自收车复盘
const suggest=(ratings,calib)=>{const k=clamp(BASE(calib).k,CALIB.min,CALIB.max);return clamp(Math.round((2+ratings.reduce((a,b)=>a+b,0)/300*18)*k),2,20)};
const fresh=(calib)=>({date:dayKey(),capacity:suggest([55,50,55],calib),assessed:false,ratings:[55,50,55],tasks:[],outfit:'bus',driving:false,ended:false,trips:0,review:null,kBase:null});
const make=()=>({version:3,calib:{k:1,n:0,last:null},day:fresh({k:1}),history:{}});
const used=d=>d.tasks.filter(t=>t.status==='onboard'||t.status==='done').reduce((n,t)=>n+t.load,0);
const archive=s=>{const d=s.day;const prev=s.history[d.date]||{};s.history[d.date]={capacity:d.capacity,assessed:d.assessed,done:(d.baseDone||0)+d.tasks.filter(t=>t.status==='done').length,load:(d.baseLoad||0)+d.tasks.filter(t=>t.status==='done').reduce((n,t)=>n+t.load,0),trips:d.trips,review:d.review||prev.review||null}};
function rollover(s){if(s.day.date!==dayKey()){archive(s);s.day=fresh(s.calib);return true}return false}
function action(s,type,p={}){rollover(s);const d=s.day;const t=d.tasks.find(t=>t.id===p.id);if(d.ended&&!['reopen','reset','review','unreview','reset-calib'].includes(type))throw Error('今天已收车，先继续今天再操作');
switch(type){case 'assess':if(p.capacity<used(d))throw Error('新容量小于已完成与已上车的总负荷，请先调整候车安排');d.capacity=p.capacity;d.ratings=p.ratings;d.assessed=true;break;
case 'add':if(!p.title.trim())throw Error('给这件事起个名字吧');d.tasks.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),title:p.title.trim(),load:p.load,urgency:p.urgency,status:'waiting'});break;
case 'edit':if(!t||t.status!=='waiting')throw Error('请先让乘客回到站台再编辑');Object.assign(t,{title:p.title.trim(),load:p.load,urgency:p.urgency});break;
case 'board':if(!d.assessed)throw Error('先评估今天的运力吧');if(!t||t.status!=='waiting')return;if(used(d)+t.load>d.capacity)throw Error('今天的座位不够啦，可以换一组乘客，或再接一程');t.status='onboard';break;
case 'leave':if(t?.status==='onboard')t.status='waiting';break;
case 'done':if(t?.status!=='onboard')return;t.status='done';if(!d.tasks.some(t=>t.status==='onboard'))d.driving=false;break;
case 'undo':if(t?.status==='done')t.status='onboard';break;
case 'delete':if(t?.status==='waiting')d.tasks=d.tasks.filter(x=>x.id!==t.id);break;
case 'start':if(!d.tasks.some(t=>t.status==='onboard'))throw Error('先送一组乘客上车吧');if(!d.driving)d.trips++;d.driving=true;break;
case 'pause':d.driving=false;break;
case 'extra':if(d.capacity>=20)throw Error('今天已是 20 座，留一点余力给自己吧');d.capacity=Math.min(20,d.capacity+2);break;
// 收车复盘：三个答案只动「座位系数」，不动今天的安排；重选永远从当天开始时的系数重算
case 'review':{if(!d.ended)throw Error('收车之后再复盘今天的感受吧');
const base=2+d.ratings.reduce((a,b)=>a+b,0)/300*18;
const c=s.calib=BASE(s.calib);const first=d.kBase==null;if(first)d.kBase=c.k;
let k;
if(p.feel==='too'){
  // 太多：按「今天真正扛住了多少位乘客」反推，而非固定折损
  const target=clamp(used(d)*0.8/Math.max(base,1),CALIB.min,CALIB.max);
  k=d.kBase*0.35+target*0.65;
}else if(p.feel==='ok'){
  // 真好：只有手动调过座位才学，没调就说明系数本来就准
  const off=d.capacity-base*d.kBase;
  if(Math.abs(off)>=0.9){const want=clamp(d.capacity/Math.max(base,1),CALIB.min,CALIB.max);k=d.kBase*0.65+want*0.35}else k=d.kBase;
}else if(p.feel==='more'){k=d.kBase*1.12}else throw Error('先选一个今天的感觉');
c.k=clamp(k,CALIB.min,CALIB.max);if(first)c.n++;c.last=p.feel;d.review=p.feel;break}
case 'unreview':d.review=null;break;
case 'reset-calib':s.calib={k:1,n:0,last:null};d.kBase=null;break;
case 'end':d.ended=true;d.driving=false;break;
case 'reopen':d.ended=false;break;
case 'reset':{const prev=s.history[d.date];s.day=fresh(s.calib);s.day.trips=Math.max(d.trips,prev?.trips||0);s.day.baseLoad=(d.baseLoad||0)+d.tasks.filter(t=>t.status==='done').reduce((n,t)=>n+t.load,0);s.day.baseDone=(d.baseDone||0)+d.tasks.filter(t=>t.status==='done').length;break;}
}return s}
const api={dayKey,fresh,make,used,archive,rollover,action,suggest,CALIB};root.BusModel=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
