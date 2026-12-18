(()=>{"use strict";
const $=id=>document.getElementById(id), G=KYOTO,R=RTSRoad,E=RTSEconomy,B=RTSBridge, yen=n=>'¥'+Math.round(n).toLocaleString('ja-JP'), key='rts.kyoto.delivery.v2';
const controls=['left','right','uturn','brake','gas','cruise'],canvas=$('map'),ctx=canvas.getContext('2d');
let fleet=E.fresh(),storageOK=true,saveError='',v=R.initial(),job=null,fuel=0,completed=0,elapsed=0,zoom=3.4,wide=false,tilted=true,pan=[0,0],gas=false,brake=false,cruise=false,modal=false,pendingJob=null,selectedSpec='kei',toastTimer,summary=null,camera=null,cachedPath=null;
const cargo=['生活用品','食品・飲料','工場部品','店舗商品','建設資材','宅配荷物'];
function activeKey(){const a=fleet.active;return a?a.kind+':'+a.specId+':'+(a.ownedId??'') : ''}
function save(){
 if(!storageOK)return;
 try{localStorage.setItem(key,JSON.stringify({schema:2,v:{...v,speed:0,turn:0},job,fuel,completed,elapsed,active:activeKey(),summary}));}
 catch(e){storageOK=false;saveError='端末に保存できません。操作を停止しました。';toast(saveError)}
}
function cardinal(angle){const d=((Math.round((angle+Math.PI/2)/(Math.PI/4))%8)+8)%8;return ["北","北東","東","南東","南","南西","西","北西"][d]}
function currentSpec(){return E.spec(fleet.active?.specId??selectedSpec)}
function load(){
 try{fleet=B.load(localStorage);const raw=localStorage.getItem(key);if(raw){
  const s=JSON.parse(raw);
  if(s.schema!==2||!R.valid(s.v)||!Number.isInteger(s.completed)||s.completed<0||!Number.isFinite(s.elapsed)||s.elapsed<0)throw Error('配送セーブ形式が不正です');
  v={...s.v,speed:0,turn:0};completed=s.completed;elapsed=s.elapsed;summary=s.summary??null;
  if(s.active===activeKey()&&fleet.active){
   const j=s.job;
   if(j&&(!['pickup','delivery','done'].includes(j.phase)||!G.depots[j.pickup]||!G.depots[j.drop]||j.pickup===j.drop||!Number.isInteger(j.distance)||j.distance<1||!Number.isInteger(j.cargo)||j.cargo<0||j.cargo>=cargo.length))throw Error('配送案件が不正です');
   if(!Number.isFinite(s.fuel)||s.fuel<0||s.fuel>currentSpec().tank)throw Error('燃料データが不正です');
   job=j??null;fuel=s.fuel;
   if(fleet.active.completed&&job?.phase!=='done'){job={...job,phase:'done'};if(!G.depots[job.pickup]||!G.depots[job.drop])job=null;else completed++}
   if(job?.phase==='done'&&!fleet.active.completed)job=null;
  }
 }
 if(fleet.active&&!job)fuel=fleet.active.kind==='owned'?fleet.owned.find(x=>x.id===fleet.active.ownedId).fuel:currentSpec().tank;
 }catch(e){storageOK=false;saveError='既存セーブを保持しています：'+e.message}
}
function transact(a){if(!storageOK)throw Error(saveError||'保存不可');fleet=B.commit(localStorage,fleet,a);}
function safely(fn){try{fn();save();refresh()}catch(e){toast(e.message)}}
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2800)}
function stop(){gas=brake=cruise=false;v.speed=0;v.turn=0}
function open(title,html,sub='営業所'){stop();save();modal=true;$('sheetTitle').textContent=title;$('sheetSub').textContent=sub;$('sheetBody').innerHTML=html;$('modal').hidden=false;refresh()}
function close(){modal=false;$('modal').hidden=true;refresh()}
function exitModal(){close();pendingJob=null}
function setFuel(){fuel=fleet.active?.kind==='owned'?fleet.owned.find(o=>o.id===fleet.active.ownedId).fuel:currentSpec().tank}
function depot(i){return G.depots[i]}
function target(){return job&&job.phase!=='done'?depot(job.phase==='pickup'?job.pickup:job.drop).node:null}
function atTarget(){return target()!==null&&v.to===null&&v.node===target()}
function nearDepot(){let best=0,p=R.pose(v),d=Infinity;G.depots.forEach((q,i)=>{const n=R.N[q.node],l=Math.hypot(n[0]-p.x,n[1]-p.y);if(l<d){d=l;best=i}});return {i:best,d}}
function routeRemaining(){const t=target();if(t===null)return {nodes:[],distance:0};const k=[v.node,v.to,t].join(':');if(!cachedPath||cachedPath.k!==k){cachedPath={k,r:R.path(v.to??v.node,t)}}return {nodes:cachedPath.r.nodes,distance:cachedPath.r.distance+(v.to===null?0:R.edge(v.node,v.to).d-v.offset)}}
function contracts(){
 const near=nearDepot().i, all=[];
 for(let i=0;i<G.depots.length;i++)for(let j=0;j<G.depots.length;j++)if(i!==j){const d=Math.round(R.path(depot(i).node,depot(j).node).distance);if(d>80&&d<5000)all.push({pickup:i,drop:j,distance:d,cargo:(i*3+j+completed)%cargo.length})}
 const nearList=all.filter(q=>q.pickup===near).sort((a,b)=>a.distance-b.distance);let start=nearList[completed%Math.min(nearList.length,3)],long=nearList.at(-1),other=all.filter(q=>q.pickup!==near&&q.distance>350&&q.distance<1750)[(completed*7+3)%all.filter(q=>q.pickup!==near&&q.distance>350&&q.distance<1750).length];return [...new Map([start,long,other].filter(Boolean).map(q=>[q.pickup+':'+q.drop,q])).values()]
}
function reward(j,spec=currentSpec()){return Math.round(spec.reward*j.distance/1000)}
function showJobs(){
 if(job&&job.phase!=='done'){toast('配送中です。目的地に向かってください。');return}
 const js=contracts(),sp=currentSpec();
 open('配送案件', '<p>車両の種類で報酬が変わります。集荷先で荷積みし、配送先で荷降ろししてください。</p>'+js.map((q,i)=>'<article class="card"><div class="card-head"><b>'+cargo[q.cargo]+'</b><span class="amount">'+yen(reward(q,sp))+'</span></div><div>'+depot(q.pickup).name+' → '+depot(q.drop).name+'</div><small>荷物輸送 '+(q.distance/1000).toFixed(2)+' km'+(q.pickup===nearDepot().i?' ・現在地付近':' ・集荷へ移動')+'</small><button class="action" data-job="'+i+'">この案件を受ける</button></article>').join(''),'配車センター · 報酬はゲーム内金額');
 $('sheetBody').querySelectorAll('[data-job]').forEach(b=>b.onclick=()=>{pendingJob=js[Number(b.dataset.job)];chooseVehicleForJob()})
}
function prepareActive(){
 if(fleet.active?.completed){if(fleet.active.kind==='rental')transact({type:'return'});else transact({type:'restart'});job=null;}
}
function acceptJob(q){if(!fleet.active||!q)throw Error('車両または案件が未選択です');job={...q,phase:'pickup',started:elapsed,tripStart:v.distance};summary=null;cachedPath=null;pendingJob=null;close();save();toast('集荷先：'+depot(q.pickup).name);refresh();}
function chooseVehicleForJob(){
 if(!storageOK){toast(saveError);return}
 if(fleet.active&&!fleet.active.completed){safely(()=>acceptJob(pendingJob));return}
 showFleet(true)
}
function showFleet(forJob=false){
 if(job&&job.phase!=='done'){toast('配送中は車両を変更できません');return}
 const sp=currentSpec(),avail=fleet.balance,owned=fleet.owned,cap=E.capacity(fleet);
 const opts=E.catalog.map(c=>'<option value="'+c.id+'"'+(c.id===selectedSpec?' selected':'')+'>'+c.name+'</option>').join('');
 const pjob=forJob&&pendingJob;
 open(forJob?'出発車両を選択':'車両・ガレージ',
 '<div class="row"><span>所持金 <b class="amount">'+yen(avail)+'</b></span><span>保有 '+owned.length+' / '+cap+' 台</span></div>'+
 (pjob?'<p>'+cargo[pjob.cargo]+' ｜ '+depot(pjob.pickup).name+' → '+depot(pjob.drop).name+'</p>':'')+
 '<h2>レンタカー・販売店</h2><select id="specSelect" aria-label="車種">'+opts+'</select>'+
 '<article class="card"><div class="vehicle-card"><span class="truck-icon"></span><div><b id="specName"></b><div id="specInfo"></div></div></div>'+
 '<div class="row"><button id="rentCar" class="action"></button><button id="buyUsed"></button><button id="buyNew"></button></div><small id="payInfo"></small></article>'+
 '<h2>所有車</h2>'+(owned.length?owned.map(o=>'<article class="card"><div class="card-head"><b>'+E.spec(o.specId).name+(o.used?'（中古）':'')+'</b><small>'+o.condition+'% / '+o.fuel.toFixed(1)+' L</small></div><button data-own="'+o.id+'">この車両を利用</button></article>').join(''):'<p>配送で資金を貯め、中古車・新車を購入できます。</p>')+
 (fleet.active&&!fleet.active.completed?'<div class="row"><button id="returnCar">利用車を返却・解除</button>'+(fleet.active.kind==='owned'?'<button id="refuelCar">満タン給油</button>':'')+'</div>':'')+
 '<h2>ガレージを増設</h2><div class="row">'+[3,6,12].map(n=>'<button data-garage="'+n+'" '+(avail<E.prices[n]?'disabled':'')+'>'+n+'台 '+yen(E.prices[n])+'</button>').join('')+'</div><p class="legend">金額は試験用のゲーム内設定。車種による順番・レベル制限はありません。</p>','車両管理');
 function updateSpec(){
  const c=E.spec(selectedSpec),busy=!!fleet.active&&!fleet.active.completed;
  $('specName').textContent=c.name;$('specInfo').textContent='燃料タンク '+c.tank+' L';
  $('rentCar').textContent='レンタル '+yen(c.rent);$('rentCar').disabled=busy||avail<c.rent;
  $('buyUsed').textContent='中古 '+yen(c.usedPrice);$('buyUsed').disabled=busy||avail<c.usedPrice||owned.length>=cap;
  $('buyNew').textContent='新車 '+yen(c.newPrice);$('buyNew').disabled=busy||avail<c.newPrice||owned.length>=cap;
  $('payInfo').textContent=pjob?'この案件の報酬：'+yen(reward(pjob,c)):'1 kmあたり配送報酬 '+yen(c.reward);
 }
 $('specSelect').onchange=e=>{selectedSpec=e.target.value;updateSpec()};updateSpec();
 $('rentCar').onclick=()=>safely(()=>{prepareActive();if(fleet.active)transact({type:'return'});transact({type:'rent',specId:selectedSpec});setFuel();if(pjob)acceptJob(pjob);else{close();showJobs()}});
 $('buyUsed').onclick=()=>safely(()=>{prepareActive();if(fleet.active)transact({type:'return'});transact({type:'buy',specId:selectedSpec,used:true});showFleet(forJob);toast('中古車を購入しました')});
 $('buyNew').onclick=()=>safely(()=>{prepareActive();if(fleet.active)transact({type:'return'});transact({type:'buy',specId:selectedSpec,used:false});showFleet(forJob);toast('新車を購入しました')});
 $('sheetBody').querySelectorAll('[data-own]').forEach(b=>b.onclick=()=>safely(()=>{prepareActive();if(fleet.active)transact({type:'return'});transact({type:'select',id:b.dataset.own});setFuel();if(pjob)acceptJob(pjob);else{close();showJobs()}}));
 $('sheetBody').querySelectorAll('[data-garage]').forEach(b=>b.onclick=()=>safely(()=>{transact({type:'garage',capacity:Number(b.dataset.garage)});showFleet(forJob);toast('ガレージを購入しました')}));
 if($('refuelCar'))$('refuelCar').onclick=()=>safely(()=>{transact({type:'refuel'});setFuel();showFleet(forJob);toast('給油しました')});
 if($('returnCar'))$('returnCar').onclick=()=>safely(()=>{transact({type:'return'});fuel=0;showFleet(forJob);});
}
function loadCargo(){if(job?.phase!=='pickup'||!atTarget())return;stop();job.phase='delivery';job.loadedAt=v.distance;cachedPath=null;save();toast(cargo[job.cargo]+' を荷積みしました。配送先へ出発！');refresh()}
function unloadCargo(){
 if(job?.phase!=='delivery'||!atTarget()||!fleet.active||fleet.active.completed)return;
 safely(()=>{stop();const earned=reward(job),trip=Math.round(v.distance-job.tripStart),name=currentSpec().name;
  transact({type:'complete',fuel:Math.max(0,fuel),distanceM:job.distance});job.phase='done';completed++;summary={earned,trip,name,cargo:cargo[job.cargo],place:depot(job.drop).name};save();showReceipt();})
}
function showReceipt(){
 if(!summary){showJobs();return}
 open('配送完了','<article class="card"><div class="card-head"><b>荷降ろし完了</b><span class="amount">＋'+yen(summary.earned)+'</span></div><div>'+summary.place+' ｜ '+summary.cargo+'</div><small>'+summary.name+' / 走行 '+(summary.trip/1000).toFixed(2)+' km</small><div>所持金 <b class="amount">'+yen(fleet.balance)+'</b></div></article><button id="nextJob" class="action" style="width:100%">次の配送を探す</button><p>配送完了数 '+completed+' 件</p>','運送実績');
 $('nextJob').onclick=()=>{close();showJobs()}
}
function showMenu(){
 open('メニュー','<article class="card"><b>cache011 · 斜め俯瞰・方角表示</b><div>マップ：京都の既存道路網、配送施設と街並み</div><div>車両：旧版の9車種・所持金・ガレージを引継ぎ</div><div>ゲームバランス：集荷・荷降ろし・複数案件・報酬</div><div>操作：斜め俯瞰・真上切替・北固定の方位盤と進行方角</div></article><div class="row"><button id="update">更新確認</button><button id="saveNow">保存</button></div>'+((job&&job.phase!=='done')?'<button id="cancelJob" style="margin-top:8px;width:100%">配送を中止する</button>':'')+'<h2>遊び方</h2><p>配送を受け、集荷所まで走ります。アクセル長押しまたは定速。ナビの青いルートに自動追従しますが、交差点で左折・右折・転回を選べます。指定場所で自動停止し、荷積み・荷降ろしを押してください。PCは W/↑、S/↓、A/←、D/→。</p><p class="legend">実道路を使うゲーム用簡易地図です。道路幅・通行方向・配送施設・交通・一部街並みは仮設定。実車ナビ用途不可。© OpenStreetMap contributors / PLATEAU京都 / 国土地理院。<a href="https://www.openstreetmap.org/copyright">OSMライセンス</a></p><p class="notice">全国・フェリー・運転席は未実装。旧試験版は残しています。</p><p><a href="./legacy.html">旧整備・車両試験版</a>　<a href="./drive-legacy.html">旧京都走行試験</a></p>','更新・設定');
 if($('cancelJob'))$('cancelJob').onclick=()=>{open('配送中止','<p>配送報酬は支払われず、レンタル料は戻りません。車両は返却されます。現在地は保存します。</p><button id="confirmCancel">配送を中止して返却</button>');$('confirmCancel').onclick=()=>safely(()=>{if(fleet.active)transact({type:'return'});job=null;fuel=0;summary=null;close();toast('配送を中止しました')})};
 $('saveNow').onclick=()=>{save();toast(storageOK?'セーブしました':saveError)};
 $('update').onclick=async()=>{try{if(!('serviceWorker'in navigator))throw Error('この環境はPWA更新に非対応');const reg=await navigator.serviceWorker.getRegistration();if(!reg)throw Error('初回保存がまだ完了していません');await reg.update();toast('更新確認しました。新しい版は次回起動時に反映されます。')}catch(e){toast(e.message)}};
}
function showOffice(){
 if(job&&job.phase!=='done'){toast('配送中です。営業所に戻るには配送を完了してください。');return}
 open('営業所','<article class="card"><small>運送会社</small><div class="amount">'+yen(fleet.balance)+'</div><div>配送完了 '+completed+' 件　所有 '+fleet.owned.length+' / '+E.capacity(fleet)+' 台</div><small>売上 '+yen(fleet.gross)+' / 支出 '+yen(fleet.spent)+'</small></article><div class="row"><button class="action" id="officeJobs">配送を探す</button><button id="officeFleet">車両管理</button></div><p>車両は使った分のレンタル料または自己所有で運用できます。営業所画面を開いても車両はワープしません。</p>');
 $('officeJobs').onclick=showJobs;$('officeFleet').onclick=()=>showFleet(false);
}
function setTurn(direction){if(!fleet.active||!job||target()===null||atTarget())return;v.turn=v.turn===direction?0:direction;refresh()}
function bindHold(id,on,off){const b=$(id);b.addEventListener('pointerdown',e=>{if(b.disabled)return;e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}on()});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>b.addEventListener(ev,off));b.addEventListener('contextmenu',e=>e.preventDefault())}
bindHold('gas',()=>{gas=true;brake=false},()=>gas=false);
bindHold('brake',()=>{brake=true;gas=cruise=false;refresh()},()=>brake=false);
$('left').onclick=()=>setTurn(-1);$('right').onclick=()=>setTurn(1);$('uturn').onclick=()=>setTurn(2);
$('cruise').onclick=()=>{cruise=!cruise;brake=false;refresh()};
$('zoomIn').onclick=()=>{wide=false;zoom=Math.min(6.2,zoom*1.3);pan=[0,0]};$('zoomOut').onclick=()=>{wide=false;zoom=Math.max(.7,zoom/1.3);pan=[0,0]};$('overview').onclick=$('mapBtn').onclick=()=>{wide=!wide;pan=[0,0];refresh()};$('viewMode').onclick=()=>{tilted=!tilted;wide=false;pan=[0,0];camera=null;try{localStorage.setItem('rts.kyoto.viewMode',tilted?'tilt':'top')}catch{}refresh()};
$('primary').onclick=()=>{if(!job)showJobs();else if(job.phase==='done')showReceipt();else if(atTarget()){job.phase==='pickup'?loadCargo():unloadCargo()}};
$('jobs').onclick=showJobs;$('fleet').onclick=()=>showFleet(false);$('home').onclick=showOffice;$('menu').onclick=showMenu;$('close').onclick=exitModal;
$('modal').addEventListener('pointerdown',e=>{if(e.target===$('modal'))exitModal()});
window.addEventListener('keydown',e=>{if(modal||e.target.tagName==='SELECT'||e.target.tagName==='INPUT')return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();if(k==='w'||k==='arrowup')gas=true;if(k==='s'||k==='arrowdown'){brake=true;cruise=false}if(!e.repeat&&(k==='a'||k==='arrowleft'))setTurn(-1);if(!e.repeat&&(k==='d'||k==='arrowright'))setTurn(1);if(!e.repeat&&k===' ')cruise=!cruise;refresh()});
window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();if(k==='w'||k==='arrowup')gas=false;if(k==='s'||k==='arrowdown')brake=false});
window.addEventListener('blur',()=>{gas=brake=cruise=false;v.speed=0;save();refresh()});
window.addEventListener('pagehide',()=>{stop();save()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();save()}});
window.addEventListener('storage',e=>{if(e.key===B.key){stop();storageOK=false;saveError='別のRTS画面でセーブが更新されました。再読込してください。';toast(saveError);refresh()}});
function refresh(){
 const t=target(),at=atTarget(),a=fleet.active,spec=a?currentSpec():null,rem=t!==null?routeRemaining():null,near=nearDepot();
 $('overview').textContent=wide?'追従':'全体';$('viewMode').textContent=wide?'斜めへ':tilted?'斜め':'真上';$('viewMode').setAttribute('aria-label',wide||!tilted?'斜め俯瞰へ切替':'真上俯瞰へ切替');const heading=R.pose(v).heading;$('headingText').textContent='車両：'+cardinal(heading);$('headingNeedle').style.transform='rotate('+(heading+Math.PI/2)+'rad)';$('cash').textContent=yen(fleet.balance);$('location').textContent='京都市 | '+(near.d<100?depot(near.i).name+'付近':'市街地');$('speed').textContent=Math.round(v.speed);
 $('vehicleName').textContent=spec?.name??'車両なし';$('fuel').textContent=spec?'燃料 '+fuel.toFixed(1)+' L':'燃料 --';$('gear').textContent=v.speed>.1?'D':(a?'N':'P');const m=540+Math.floor(elapsed/8);$('clock').textContent=String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 $('stage').textContent=!job?'営業所':job.phase==='pickup'?'集荷へ移動':job.phase==='delivery'?'配送中':'配送完了';
 $('jobTitle').textContent=job?(job.phase==='done'?'配送完了':depot(job.phase==='pickup'?job.pickup:job.drop).name):'配送案件を選択';
 $('jobDetail').textContent=saveError||(!job?'配送を選ぶとナビが案内します。':job.phase==='done'?'お疲れさまでした。報酬を受け取りました。':at?(job.phase==='pickup'?'到着。荷積みして出発してください。':'到着。荷降ろしで報酬を受け取ります。'):cargo[job.cargo]+' ｜ 残り '+Math.round(rem.distance)+' m');
 $('progress').style.width=(job?.phase==='done'?100:job?.phase==='delivery'?Math.max(2,100*(1-rem.distance/job.distance)):job?8:0)+'%';
 let enabled=storageOK&&!!a&&!!job&&t!==null&&!at&&fuel>0&&!modal;for(const id of controls)$(id).disabled=!enabled;$('controlArea').hidden=!enabled;
 $('cruise').textContent=cruise?'定速 ON':'定速 OFF';$('cruise').setAttribute('aria-pressed',String(cruise));
 $('left').classList.toggle('selected',v.turn===-1);$('right').classList.toggle('selected',v.turn===1);$('uturn').classList.toggle('selected',v.turn===2);
 $('primary').hidden=!!job&&job.phase!=='done'&&!at;$('primary').disabled=!storageOK;$('primary').textContent=!job?'配送案件を見る':job.phase==='done'?'配送結果・次の案件':job.phase==='pickup'?'荷積みする':'荷降ろしする';
 let nav='配送先未設定',ar='↑',detail='ナビ案内';if(t!==null){if(at){nav='目的地に到着';ar='✓';detail=depot(job.phase==='pickup'?job.pickup:job.drop).name}else{
 const nextNode=v.to??v.node,next=rem.nodes[1],heading=v.to===null?v.heading:R.angle(v.node,v.to),delta=next===undefined?0:Math.atan2(Math.sin(R.angle(nextNode,next)-heading),Math.cos(R.angle(nextNode,next)-heading));
 if(v.turn){nav=v.turn===-1?'左折を予約':v.turn===1?'右折を予約':'転回を予約';ar=v.turn===-1?'↰':v.turn===1?'↱':'↶'}else{nav=next===undefined?'目的地まで進む':Math.abs(delta)>2.55?'転回':delta<-.35?'左方向':delta>.35?'右方向':'直進';ar=nav==='転回'?'↶':nav==='左方向'?'↰':nav==='右方向'?'↱':'↑'}
 const nextHeading=next===undefined?heading:R.angle(nextNode,next);detail=(v.turn?'予約中':cardinal(nextHeading)+'へ')+' ｜ 残 '+Math.round(rem.distance)+' m'}}
 $('navArrow').textContent=ar;$('navText').textContent=nav;$('navDist').textContent=detail;
}
// World display: true sampled roads, original game scenery where coverage is sparse.
let W=0,H=0,DPR=1;
const bounds=R.N.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[Infinity,Infinity,-Infinity,-Infinity]);
function resize(){W=canvas.clientWidth;H=canvas.clientHeight;DPR=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR)}
new ResizeObserver(resize).observe(canvas);resize();
let randomState=91542;function rnd(){randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296}
const houses=[],trees=[],roofPal=['#dbd2b8','#d5b9a2','#b0bdad','#e5dbc5','#b6c5c3','#c5bea8','#b6a4a5'],parks=[];
const distSegment=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l)):0;return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)};
const realBounds=G.buildings.map(([p,h])=>{const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]});
function free(x,y,r){if(realBounds.some(b=>x>b[0]-r&&x<b[2]+r&&y>b[1]-r&&y<b[3]+r))return false;if(G.depots.some(d=>Math.hypot(x-R.N[d.node][0],y-R.N[d.node][1])<17+r))return false;return !G.edges.some(([a,b,w])=>distSegment([x,y],R.N[a],R.N[b])<w*.5+r)}
for(const [a,b,w] of G.edges){const p=R.N[a],q=R.N[b],d=R.dist(a,b),ang=R.angle(a,b);if(d<14)continue;const count=Math.min(9,Math.round(d/16));for(let i=0;i<count;i++)for(const sign of [-1,1]){
 const t=(i+.5)/count,off=w/2+8+rnd()*8,x=p[0]+(q[0]-p[0])*t+Math.sin(ang)*off*sign,y=p[1]+(q[1]-p[1])*t-Math.cos(ang)*off*sign;
 if(!free(x,y,6)||houses.some(h=>Math.hypot(x-h.x,y-h.y)<14))continue;
 if(rnd()<.24){trees.push([x,y,2.4+rnd()*2.1]);continue}
 houses.push({x,y,w:8+rnd()*6,h:7+rnd()*5,ang,color:roofPal[Math.floor(rnd()*roofPal.length)]});
}}
for(let i=0;i<250;i++){const x=bounds[0]+rnd()*(bounds[2]-bounds[0]),y=bounds[1]+rnd()*(bounds[3]-bounds[1]);if(free(x,y,9))trees.push([x,y,2+rnd()*4])}
const traffic=G.edges.filter(([a,b,w])=>w>=8&&R.dist(a,b)>45).slice(0,36).map(([a,b,w],i)=>({a,b,d:R.dist(a,b),t:rnd(),color:['#faf4e8','#d5c5aa','#bcd3d6','#a9bac8','#d3a19a'][i%5],dir:i%2?1:-1}));
const view=()=>{const p=R.pose(v),ratio=wide||!tilted?1:.56;const s=wide?Math.min(W/(bounds[2]-bounds[0]+150),H*.72/(bounds[3]-bounds[1]+150)):zoom;let tx,ty;if(wide){tx=(bounds[0]+bounds[2])/2+pan[0];ty=(bounds[1]+bounds[3])/2+pan[1]}else{const lead=tilted?9:0;tx=p.x+pan[0]+Math.cos(p.heading)*lead;ty=p.y+pan[1]+Math.sin(p.heading)*lead}
 if(!camera||wide!==camera.wide||ratio!==camera.ratio||Math.abs(camera.s-s)>.05)camera={x:tx,y:ty,s,wide,ratio};else{camera.x+=(tx-camera.x)*.17;camera.y+=(ty-camera.y)*.17}
 return {s,ratio,x:camera.x,y:camera.y,cx:W*.5,cy:wide?H*.47:H*.55}}
function draw(){
 if(!W||!H)return;const cam=view(),s=cam.s,ratio=cam.ratio,p=R.pose(v),sx=x=>cam.cx+(x-cam.x)*s,sy=y=>cam.cy+(y-cam.y)*s*ratio;
 const visible=(x,y,pad=30)=>sx(x)>-pad&&sx(x)<W+pad&&sy(y)>-pad&&sy(y)<H+pad;
 ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#a9be8d';ctx.fillRect(0,0,W,H);
 // Subtle park/field patches under the streets.
 ctx.fillStyle='#bed0a0';let tile=80*s,ty=tile*ratio;if(ty>24){const ox=((sx(0)%tile)+tile)%tile,oy=((sy(0)%ty)+ty)%ty;for(let x=ox-tile;x<W;x+=tile)for(let y=oy-ty;y<H;y+=ty){if((Math.round((x-sx(0))/tile)+Math.round((y-sy(0))/ty))%3===0)ctx.fillRect(x+1,y+1,tile-2,ty-2)}}
 ctx.lineCap='round';ctx.lineJoin='round';
 function line(a,b,color,w){ctx.strokeStyle=color;const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);ctx.lineWidth=Math.max(1,w*(len?ratio*len/Math.hypot(dx,dy*ratio):1));ctx.beginPath();ctx.moveTo(sx(a[0]),sy(a[1]));ctx.lineTo(sx(b[0]),sy(b[1]));ctx.stroke()}
 // Border and curb, then pavement; intersections are road-colored.
 for(const [a,b,w] of G.edges)line(R.N[a],R.N[b],'#d6d1b8',Math.max(2,(w+2)*s));
 for(const [a,b,w] of G.edges)line(R.N[a],R.N[b],w>=13?'#687373':'#7d8781',Math.max(1.5,w*s));
 if(s>.8){ctx.setLineDash([4*s,7*s]);for(const [a,b,w] of G.edges)if(w>=10)line(R.N[a],R.N[b],'#e5e2c7',Math.max(1,.25*s));ctx.setLineDash([])}
 // Existing PLATEAU and generated roofs are drawn as projected building volumes.
 function polygon(points,color,stroke){ctx.beginPath();points.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke()}}
 const buildings=[];
 for(const h of houses){if(!visible(h.x,h.y,100))continue;const ca=Math.cos(h.ang),sa=Math.sin(h.ang),poly=[[-h.w/2,-h.h/2],[h.w/2,-h.h/2],[h.w/2,h.h/2],[-h.w/2,h.h/2]].map(([x,y])=>[h.x+x*ca-y*sa,h.y+x*sa+y*ca]);buildings.push({poly,h:4.7,color:h.color,y:h.y})}
 for(let i=0;i<G.buildings.length;i++){const [poly,height]=G.buildings[i],a=poly[0];if(!visible(a[0],a[1],220))continue;buildings.push({poly,h:Math.max(2,height),color:roofPal[i%roofPal.length],y:Math.max(...poly.map(p=>p[1]))})}
 buildings.sort((a,b)=>a.y-b.y);
 for(const b of buildings){
  const ground=b.poly.map(q=>[sx(q[0]),sy(q[1])]);const extrude=ratio===1?0:Math.min(66,b.h*s*.73);
  if(extrude>0){
   polygon(ground.map(q=>[q[0]+extrude*.3,q[1]+extrude*.23]),'#4c5f4840');
   const sides=ground.map((a,i)=>({a,z:ground[(i+1)%ground.length]})).filter(p=>Math.hypot(p.z[0]-p.a[0],p.z[1]-p.a[1])>.2).sort((x,y)=>(x.a[1]+x.z[1])-(y.a[1]+y.z[1]));
   for(const {a,z} of sides){const dx=z[0]-a[0];polygon([a,z,[z[0],z[1]-extrude],[a[0],a[1]-extrude]],dx>0?'#a1a998':'#879484','#68796c88')}
  }else polygon(ground.map(q=>[q[0]+3,q[1]+3]),'#53685545');
  polygon(ground.map(q=>[q[0],q[1]-extrude]),b.color,'#8b998b');
 }
 for(const [x,y,r] of trees){if(!visible(x,y,20)||s<.48)continue;ctx.fillStyle='#506b4245';ctx.beginPath();ctx.arc(sx(x)+2,sy(y)+3,Math.max(2,r*s),0,Math.PI*2);ctx.fill();ctx.fillStyle='#628449';ctx.beginPath();ctx.arc(sx(x),sy(y),Math.max(2,r*s),0,Math.PI*2);ctx.fill();ctx.fillStyle='#8bac62';ctx.beginPath();ctx.arc(sx(x)-r*s*.22,sy(y)-r*s*.22,Math.max(1,r*s*.65),0,Math.PI*2);ctx.fill()}
 const remaining=routeRemaining(),t=target();if(t!==null){let points=[[p.x,p.y],...remaining.nodes.map(n=>R.N[n])];ctx.beginPath();points.forEach((n,i)=>i?ctx.lineTo(sx(n[0]),sy(n[1])):ctx.moveTo(sx(n[0]),sy(n[1])));ctx.strokeStyle='#103c60c9';ctx.lineWidth=Math.max(4,3*s);ctx.stroke();ctx.strokeStyle='#58c9f5';ctx.lineWidth=Math.max(2,1.5*s);ctx.stroke()}
 function car(x,y,head,color,long=4.5,own=false){if(!visible(x,y,40))return;let l=own?Math.max(ratio===1?27:37,long*s):Math.max(7,long*s),w=own?Math.max(ratio===1?13:17,2.3*s):Math.max(4,1.8*s);ctx.save();ctx.translate(sx(x),sy(y));ctx.rotate(Math.atan2(Math.sin(head)*ratio,Math.cos(head)));ctx.fillStyle='#26352a66';ctx.fillRect(-l/2+2,-w/2+2,l,w);ctx.fillStyle=own?'#192e35':'#414c49';ctx.fillRect(-l/2-1,-w/2-1,l+2,w+2);ctx.fillStyle=color;ctx.fillRect(-l/2,-w/2,l,w);ctx.fillStyle=own?'#d5e6cf':'#d1e0df';ctx.fillRect(l*.12,-w*.41,l*.27,w*.82);ctx.fillStyle='#44636a';ctx.fillRect(l*.29,-w*.35,l*.075,w*.7);ctx.fillStyle='#f6e7a0';ctx.fillRect(l*.44,-w*.4,2,3);ctx.fillRect(l*.44,w*.4-3,2,3);ctx.fillStyle='#b94642';ctx.fillRect(-l*.5,-w*.4,2,3);ctx.fillRect(-l*.5,w*.4-3,2,3);ctx.restore()}
 if(s>.45)for(const a of traffic){const f=(a.t+elapsed*.0025*a.dir%1+1)%1,from=R.N[a.a],to=R.N[a.b],head=R.angle(a.a,a.b)+(a.dir<0?Math.PI:0);car(from[0]+(to[0]-from[0])*f+Math.sin(head)*2,from[1]+(to[1]-from[1])*f-Math.cos(head)*2,head,a.color)}
 for(let i=0;i<G.depots.length;i++){const d=depot(i),n=R.N[d.node],x=sx(n[0]),y=sy(n[1]);if(!visible(n[0],n[1],100))continue;const special=t===d.node;ctx.fillStyle=special?'#f5d27a':'#4c705d';ctx.strokeStyle=special?'#fff3bc':'#edf6d5';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,special?13:8,0,7);ctx.fill();ctx.stroke();ctx.fillStyle=special?'#3d3c26':'#fff';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillText(special?(job.phase==='pickup'?'積':'卸'):'拠',x,y+4);
  if(special||wide||s>1.4){ctx.font='bold 11px system-ui';const txt=d.name,w=ctx.measureText(txt).width+12;ctx.fillStyle=special?'#fff0c8':'#243f39e8';ctx.fillRect(x-w/2,y-30,w,17);ctx.fillStyle=special?'#423822':'#fff';ctx.fillText(txt,x,y-17)}}
 // Vehicle highlight is fixed readable size on mobile even when zooming out.
 const px=sx(p.x),py=sy(p.y);ctx.strokeStyle='#f5ffceaa';ctx.lineWidth=2;ctx.beginPath();ctx.arc(px,py,ratio===1?20:25,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#eafacb47';ctx.fill();
 if(fleet.active){const sp=currentSpec(),long=sp.id==='trailer'?16:sp.id==='heavy'?12:sp.id==='medium'?8:sp.id==='small'?6:4.5;car(p.x,p.y,p.heading,'#eb9c47',long,true)}else{ctx.fillStyle='#273f34';ctx.font='bold 18px system-ui';ctx.textAlign='center';ctx.fillText('拠',px,py+6)}
 if(wide){ctx.fillStyle='#234039bf';ctx.font='bold 12px system-ui';ctx.textAlign='left';ctx.fillText('京都市中心部　全体地図',14,H*.37)}
 // Map scale is horizontal; fixed bearings are displayed in the compass HUD.
 const scaleM=s>1.3?10:s>.5?50:250;ctx.fillStyle='#263b36dd';ctx.fillRect(W-92,H*.52,76,29);ctx.fillStyle='#fff';ctx.fillRect(W-85,H*.52+20,Math.min(58,scaleM*s),2);ctx.font='10px system-ui';ctx.textAlign='left';ctx.fillText((scaleM*s<=58?scaleM:Math.round(58/s))+' m',W-85,H*.52+12)

}
let drag=null;canvas.addEventListener('pointerdown',e=>{if(!wide)return;drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(!drag)return;const scale=view().s;pan[0]-=(e.clientX-drag[0])/scale;pan[1]-=(e.clientY-drag[1])/scale;drag=[e.clientX,e.clientY]});['pointerup','pointercancel','lostpointercapture'].forEach(e=>canvas.addEventListener(e,()=>drag=null));
let last=performance.now(),tickUI=0,tickSave=0;
function loop(now){const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
 if(!modal&&!document.hidden&&storageOK&&fleet.active&&job&&target()!==null&&!atTarget()&&fuel>0){
  const was=v.distance;const ret=R.advance(v,dt,{gas,brake,cruise},target(),currentSpec());fuel=Math.max(0,fuel-ret.used*currentSpec().burn/1000);if(fuel<=0){stop();toast('燃料切れです。メニューから旧セーブを保持できます。')}if(ret.arrived){stop();save();toast(job.phase==='pickup'?'集荷先に到着しました':'配送先に到着しました')}elapsed+=dt;tickSave+=dt;if(tickSave>=2){tickSave=0;save()}
 }
 tickUI+=dt;if(tickUI>.12){tickUI=0;refresh()}draw();requestAnimationFrame(loop)
}
try{tilted=localStorage.getItem('rts.kyoto.viewMode')!=='top'}catch{}load();refresh();if(saveError)toast(saveError);requestAnimationFrame(loop);
if('serviceWorker'in navigator){navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>toast('オフライン保存を開始できませんでした。オンラインで遊べます。'))}
})();
