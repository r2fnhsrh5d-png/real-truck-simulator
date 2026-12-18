(()=>{'use strict';
const catalog=Object.freeze([
 ['kei','軽乗用車',1200,8500,1050000,380000,30,1.7,0.55,false],
 ['kei-van','軽バン',1500,10000,1250000,480000,35,1.5,0.65,false],
 ['kei-truck','軽トラック',1700,11000,1400000,520000,35,1.4,0.72,false],
 ['car','普通乗用車',2200,12500,2200000,780000,50,1.8,0.8,false],
 ['van','商用バン',3000,15000,2800000,980000,65,1.4,1,false],
 ['small','小型トラック',5000,19000,4200000,1600000,90,1.2,1.25,false],
 ['medium','中型トラック',7500,24000,8500000,3200000,160,1,1.8,true],
 ['heavy','大型トラック',11000,32000,15000000,5700000,300,.8,2.6,true],
 ['trailer','トレーラー',16000,42000,22000000,8300000,400,.65,3.2,true]
].map(([id,name,rent,reward,newPrice,usedPrice,tank,accel,burn,tacho])=>Object.freeze({id,name,rent,reward,newPrice,usedPrice,tank,accel,burn,tacho})));
const prices=Object.freeze({3:300000,6:650000,12:1300000});
const spec=id=>{const c=catalog.find(v=>v.id===id);if(!c)throw Error('車種が不明です');return c};
const fresh=()=>({schema:1,balance:60000,gross:0,spent:0,seq:1,owned:[],garages:[],active:null});
const capacity=s=>1+s.garages.reduce((sum,g)=>sum+g.capacity,0);
const error=t=>{throw Error(t)};
const integer=(n,min=0)=>Number.isSafeInteger(n)&&n>=min;
function validate(s){
 if(!s||s.schema!==1||!integer(s.balance)||!integer(s.gross)||!integer(s.spent)||!integer(s.seq,1)||!Array.isArray(s.owned)||!Array.isArray(s.garages)||s.owned.length>capacity(s))error('セーブ形式が不正です');
 const ids=new Set(),slots=new Map([['starter',1]]);
 for(const g of s.garages){if(!g||!/^g[1-9][0-9]*$/.test(g.id)||ids.has(g.id)||!Object.hasOwn(prices,g.capacity)||Number(g.id.slice(1))>=s.seq)error('ガレージ情報が不正です');ids.add(g.id);slots.set(g.id,g.capacity)}
 for(const v of s.owned){if(!v||!/^v[1-9][0-9]*$/.test(v.id)||ids.has(v.id)||Number(v.id.slice(1))>=s.seq||typeof v.used!=='boolean'||!integer(v.mileage)||(v.distanceM!==undefined&&!integer(v.distanceM))||!integer(v.condition)||v.condition>100||!Number.isFinite(v.fuel)||v.fuel<0||v.fuel>spec(v.specId).tank||!(slots.get(v.garageId)>0))error('所有車両情報が不正です');ids.add(v.id);slots.set(v.garageId,slots.get(v.garageId)-1)}
 if(s.active!==null){const a=s.active;if(!a||!['rental','owned'].includes(a.kind)||typeof a.completed!=='boolean')error('利用車両が不正です');spec(a.specId);if(a.kind==='owned'&&!s.owned.some(v=>v.id===a.ownedId&&v.specId===a.specId))error('利用車両が不明です')}
 return s
}
function debit(s,n){if(s.balance<n)error('資金が不足しています');s.balance-=n;s.spent+=n}
function apply(previous,a){
 validate(previous);const s=JSON.parse(JSON.stringify(previous));
 switch(a.type){
 case 'rent':{if(s.active)error('先に現在の車両を返却・解除してください');const v=spec(a.specId);debit(s,v.rent);s.active={kind:'rental',specId:v.id,completed:false};break}
 case 'buy':{const v=spec(a.specId);if(typeof a.used!=='boolean')error('購入区分が不明です');const g=[{id:'starter',capacity:1},...s.garages].find(g=>s.owned.filter(v=>v.garageId===g.id).length<g.capacity);if(!g)error('駐車枠が不足しています');debit(s,a.used?v.usedPrice:v.newPrice);s.owned.push({id:'v'+s.seq++,specId:v.id,used:a.used,mileage:a.used?65000:0,condition:a.used?72:100,fuel:v.tank,garageId:g.id});break}
 case 'garage':if(!Object.hasOwn(prices,a.capacity))error('ガレージ規模が不正です');debit(s,prices[a.capacity]);s.garages.push({id:'g'+s.seq++,capacity:Number(a.capacity)});break;
 case 'select':{if(s.active?.kind==='rental')error('レンタカーを返却してください');const v=s.owned.find(v=>v.id===a.id);if(!v)error('所有車両がありません');s.active={kind:'owned',specId:v.specId,ownedId:v.id,completed:false};break}
 case 'return':if(!s.active)error('利用車両がありません');s.active=null;break;
 case 'complete':{const x=s.active;if(!x||x.completed)error('配送報酬は受取済み、または車両未選択です');const v=spec(x.specId);if(!Number.isFinite(a.fuel)||a.fuel<0||a.fuel>v.tank)error('燃料値が不正です');if(a.distanceM!==undefined&&(!integer(a.distanceM,1)||a.distanceM>10000000))error('配送距離が不正です');const reward=a.distanceM===undefined?v.reward:Math.round(v.reward*a.distanceM/1000);s.balance+=reward;s.gross+=reward;x.completed=true;if(x.kind==='owned'){const o=s.owned.find(o=>o.id===x.ownedId);if(a.distanceM!==undefined){if(!integer(a.distanceM,1)||a.distanceM>10000000)error('配送距離が不正です');const oldM=Math.max(o.distanceM??0,o.mileage*1000);o.distanceM=oldM+a.distanceM;if(!integer(o.distanceM))error('距離が不正です');o.mileage=Math.floor(o.distanceM/1000)}else{o.mileage++;if(o.distanceM!==undefined)o.distanceM+=1000}o.fuel=a.fuel;o.condition=Math.max(0,o.condition-(o.mileage%100===0?1:0))}break}
 case 'refuel':{if(s.active?.kind!=='owned')error('所有車を選択してください');const o=s.owned.find(o=>o.id===s.active.ownedId);const tank=spec(o.specId).tank;debit(s,Math.ceil((tank-o.fuel)*160));o.fuel=tank;break}
 case 'restart':if(s.active?.completed){if(s.active.kind==='rental')s.active=null;else s.active.completed=false}break;
 default:error('不明な操作');
 }
 return validate(s)
}
globalThis.RTSEconomy=Object.freeze({catalog,prices,spec,fresh,validate,apply,capacity});
})();
(()=>{'use strict';
const E=globalThis.RTSEconomy,key='rts.v09.economy.v1',oldKey='rts.kyoto.drive.v1';
function migrate(old){
 const ids={kei:'kei-van',car:'car',small:'small',medium:'medium',heavy:'heavy'},id=x=>{if(!Object.hasOwn(ids,x))throw Error('旧車種が不明です');return ids[x]};
 if(!old||old.schema!==1||!Number.isSafeInteger(old.cash)||old.cash<0||!Number.isInteger(old.capacity)||old.capacity<1||old.capacity>10||!Array.isArray(old.owned)||old.owned.length>old.capacity||!Number.isSafeInteger(old.completed)||old.completed<0)throw Error('旧セーブが不正です');
 const s=E.fresh();s.balance=old.cash;s.legacyCompleted=old.completed;
 while(E.capacity(s)<old.capacity)s.garages.push({id:'g'+s.seq++,capacity:3});
 for(const v of old.owned){if(typeof v.used!=='boolean')throw Error('旧購入区分が不正です');const spec=E.spec(id(v.classId)),g=[{id:'starter',capacity:1},...s.garages].find(g=>s.owned.filter(o=>o.garageId===g.id).length<g.capacity);s.owned.push({id:'v'+s.seq++,specId:spec.id,used:v.used,mileage:v.used?65000:0,condition:v.used?72:100,fuel:spec.tank,garageId:g.id})}
 if(old.active!==null){if(!old.active||!['rent','owned'].includes(old.active.kind))throw Error('旧契約が不正です');let a={kind:old.active.kind==='rent'?'rental':'owned',specId:id(old.active.classId),completed:false};if(a.kind==='owned'){const v=s.owned[old.active.index];if(!v||v.specId!==a.specId)throw Error('旧所有車が不明です');a.ownedId=v.id}s.active=a}
 return E.validate(s)
}
function load(storage){const raw=storage.getItem(key);if(raw!==null)return E.validate(JSON.parse(raw));const old=storage.getItem(oldKey);if(old===null)return E.fresh();const s=migrate(JSON.parse(old));storage.setItem(key,JSON.stringify(s));return s}
function commit(storage,previous,action){const latest=load(storage);if(JSON.stringify(latest)!==JSON.stringify(previous))throw Error('別画面で変更済みです。再読込してください');const next=E.apply(previous,action);if(['rent','select'].includes(action.type)&&action.routeId!==undefined){if(!['full','short'].includes(action.routeId))throw Error('案件不明');next.active.routeId=action.routeId}storage.setItem(key,JSON.stringify(next));return next}
globalThis.RTSBridge=Object.freeze({key,oldKey,load,commit,migrate});
})();

