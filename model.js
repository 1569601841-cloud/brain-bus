(function(root){
const dayKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const CALIB={min:0.45,max:1.6};
// 自动结算的步长：加趟给一点，吃紧和用不满各扣一点
const AUTO={extra:1.09,tight:0.92,idle:0.93,manual:0.3,maxLog:8};
const BASE=c=>{const a=(c&&c.auto)||{};return{
  k:Number(c&&c.k)||1,n:Number(c&&c.n)||0,last:(c&&c.last)||null,dir:Number(c&&c.dir)||0,
  auto:{tight:Number(a.tight)||0,idle:Number(a.idle)||0,lastDate:a.lastDate||null},
  log:Array.isArray(c&&c.log)?c.log.slice():[]}};
const baseOf=ratings=>2+ratings.reduce((a,b)=>a+b,0)/300*18;
// 三个指标 → 座位数；k 是每个人自己的运力系数，来自收车复盘与行为结算
const suggest=(ratings,calib)=>{const k=clamp(BASE(calib).k,CALIB.min,CALIB.max);return clamp(Math.round(baseOf(ratings)*k),2,20)};
const WHY={too:'说太多了',ok:'说正好',more:'说还能多'};
const fresh=(calib)=>({date:dayKey(),capacity:suggest([55,50,55],calib),assessed:false,ratings:[55,50,55],tasks:[],outfit:'bus',driving:false,ended:false,trips:0,review:null,kBase:null});
const make=()=>({version:3,calib:{k:1,n:0,last:null,dir:0,auto:{tight:0,idle:0,lastDate:null},log:[]},day:fresh({k:1}),history:{}});
const used=d=>d.tasks.filter(t=>t.status==='onboard'||t.status==='done').reduce((n,t)=>n+t.load,0);
const pushLog=(c,e)=>{c.log=c.log.filter(x=>!(x.date===e.date&&x.kind===e.kind));c.log.push(e);c.log=c.log.slice(-AUTO.maxLog)};
const nudge=(c,date,why,k,kind='auto')=>{const before=c.k;c.k=clamp(k,CALIB.min,CALIB.max);if(Math.abs(c.k-before)>1e-4)pushLog(c,{date,kind,why,delta:Math.round((c.k-before)*100)/100})};
const archive=s=>{const d=s.day;const prev=s.history[d.date]||{};s.history[d.date]={capacity:d.capacity,assessed:d.assessed,done:(d.baseDone||0)+d.tasks.filter(t=>t.status==='done').length,load:(d.baseLoad||0)+d.tasks.filter(t=>t.status==='done').reduce((n,t)=>n+t.load,0),trips:d.trips,review:d.review||prev.review||null}};
// 跨天结算：没填复盘时，才从当天行为里学。单次不改，连着出现才动，每次最多一两座
function settle(s){
  const d=s.day;if(!d.assessed)return;
  const c=s.calib=BASE(s.calib);const a=c.auto;const now=d.date;
  if(a.lastDate===now)return;a.lastDate=now;
  if(d.review){a.tight=0;a.idle=0;return}
  const cap=Math.max(d.capacity,1),carried=used(d)+(d.baseLoad||0);
  const waitLoad=d.tasks.filter(t=>t.status==='waiting').reduce((n,t)=>n+t.load,0);
  if(d.extended)nudge(c,now,'加了趟，还有余力',c.k*AUTO.extra);
  if(waitLoad>=Math.max(2,cap*0.35)){
    a.tight++;a.idle=0;
    if(a.tight>=2){nudge(c,now,'连着有事情留在站台',c.k*AUTO.tight);a.tight=0}
  }else if(carried>0&&carried<cap*0.5){
    a.idle++;a.tight=0;
    if(a.idle>=3){nudge(c,now,'连着几天用不满一半',c.k*AUTO.idle);a.idle=0}
  }else{a.tight=Math.max(0,a.tight-1);a.idle=Math.max(0,a.idle-1)}
}
function rollover(s){if(s.day.date!==dayKey()){settle(s);archive(s);s.day=fresh(s.calib);return true}return false}
function action(s,type,p={}){rollover(s);const d=s.day;const t=d.tasks.find(t=>t.id===p.id);if(d.ended&&!['reopen','reset','review','unreview','reset-calib'].includes(type))throw Error('今天已收车，先继续今天再操作');
switch(type){
case 'assess':{
  if(p.capacity<used(d))throw Error('新容量小于已完成与已上车的总负荷，请先调整候车安排');
  const first=!d.assessed;
  d.capacity=p.capacity;d.ratings=p.ratings;d.assessed=true;
  // 手动调座位也是信息：连续两天同方向偏离 ≥2 座才学，学到一半
  if(first){
    const base=baseOf(p.ratings),off=p.capacity-suggest(p.ratings,s.calib);
    const c=s.calib=BASE(s.calib);
    if(Math.abs(off)>=2){
      const dir=Math.sign(off);
      if(c.dir===dir){
        const want=clamp(p.capacity/Math.max(base,1),CALIB.min,CALIB.max);
        nudge(c,d.date,'你手动调的座位',c.k*(1-AUTO.manual)+want*AUTO.manual,'manual');
        c.dir=0;
      }else c.dir=dir;
    }else c.dir=0;
  }
  break}
case 'add':if(!p.title.trim())throw Error('给这件事起个名字吧');d.tasks.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),title:p.title.trim(),load:p.load,urgency:p.urgency,status:'waiting'});break;
case 'edit':if(!t||t.status!=='waiting')throw Error('请先让乘客回到站台再编辑');Object.assign(t,{title:p.title.trim(),load:p.load,urgency:p.urgency});break;
case 'board':if(!d.assessed)throw Error('先评估今天的运力吧');if(!t||t.status!=='waiting')return;if(used(d)+t.load>d.capacity)throw Error('今天的座位不够啦，可以换一组乘客，或再接一程');t.status='onboard';break;
case 'leave':if(t?.status==='onboard')t.status='waiting';break;
case 'done':if(t?.status!=='onboard')return;t.status='done';if(!d.tasks.some(t=>t.status==='onboard'))d.driving=false;break;
case 'undo':if(t?.status==='done')t.status='onboard';break;
case 'delete':if(t?.status==='waiting')d.tasks=d.tasks.filter(x=>x.id!==t.id);break;
case 'start':if(!d.tasks.some(t=>t.status==='onboard'))throw Error('先送一组乘客上车吧');if(!d.driving)d.trips++;d.driving=true;break;
case 'pause':d.driving=false;break;
case 'extra':if(d.capacity>=20)throw Error('今天已是 20 座，留一点余力给自己吧');d.capacity=Math.min(20,d.capacity+2);d.extended=true;break;
// 收车复盘：强标签，调系数不动今天的安排；重选永远从当天开始时的系数重算
case 'review':{if(!d.ended)throw Error('收车之后再复盘今天的感受吧');
const base=baseOf(d.ratings);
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
nudge(c,d.date,'收车复盘：'+WHY[p.feel],k,'review');
if(first)c.n++;c.last=p.feel;d.review=p.feel;break}
case 'unreview':d.review=null;break;
case 'reset-calib':s.calib={k:1,n:0,last:null,dir:0,auto:{tight:0,idle:0,lastDate:null},log:[]};d.kBase=null;break;
case 'end':d.ended=true;d.driving=false;break;
case 'reopen':d.ended=false;break;
case 'reset':{const prev=s.history[d.date];s.day=fresh(s.calib);s.day.trips=Math.max(d.trips,prev?.trips||0);s.day.baseLoad=(d.baseLoad||0)+d.tasks.filter(t=>t.status==='done').reduce((n,t)=>n+t.load,0);s.day.baseDone=(d.baseDone||0)+d.tasks.filter(t=>t.status==='done').length;break;}
}return s}
const api={dayKey,fresh,make,used,archive,rollover,action,suggest,settle,WHY,CALIB,AUTO};root.BusModel=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
