(()=>{"use strict";
const $=id=>document.getElementById(id), G=KYOTO,R=RTSRoad,D=RTSFreeDrive,C=RTSCamera,E=RTSEconomy,B=RTSBridge,S=RTSRoadSigns, yen=n=>'¥'+Math.round(n).toLocaleString('ja-JP'), key='rts.kyoto.delivery.v2';
const controls=['left','right','reverse','brake','gas'],canvas=$('map'),ctx=canvas.getContext('2d');
let fleet=E.fresh(),storageOK=true,saveError='',v=D.initial(),job=null,fuel=0,completed=0,elapsed=0,zoom=4.0,wide=false,mode="chase",pan=[0,0],gas=false,reverse=false,brake=false,left=false,right=false,modal=false,pendingJob=null,selectedSpec='kei',toastTimer,summary=null,camera=null;
const cargo=['生活用品','食品・飲料','工場部品','店舗商品','建設資材','宅配荷物'];
function activeKey(){const a=fleet.active;return a?a.kind+':'+a.specId+':'+(a.ownedId??'') : ''}
function save(){
 if(!storageOK)return;
 try{localStorage.setItem(key,JSON.stringify({schema:2,v:{...v,speed:0,turn:0,steer:0},job,fuel,completed,elapsed,active:activeKey(),summary}));}
 catch(e){storageOK=false;saveError='端末に保存できません。操作を停止しました。';toast(saveError)}
}
function cardinal(angle){const d=((Math.round((angle+Math.PI/2)/(Math.PI/4))%8)+8)%8;return ["北","北東","東","南東","南","南西","西","北西"][d]}
function currentSpec(){return E.spec(fleet.active?.specId??selectedSpec)}
function load(){
 try{fleet=B.load(localStorage);const raw=localStorage.getItem(key);let loadedFuel=false;if(raw){
  const s=JSON.parse(raw);
  if(s.schema!==2||!D.valid(s.v)||!Number.isInteger(s.completed)||s.completed<0||!Number.isFinite(s.elapsed)||s.elapsed<0)throw Error('配送セーブ形式が不正です');
  v=D.migrate(s.v);completed=s.completed;elapsed=s.elapsed;summary=s.summary??null;
  if(s.active===activeKey()&&fleet.active){
   const j=s.job;
   if(j&&(!['pickup','delivery','done'].includes(j.phase)||!G.depots[j.pickup]||!G.depots[j.drop]||j.pickup===j.drop||!Number.isInteger(j.distance)||j.distance<1||!Number.isInteger(j.cargo)||j.cargo<0||j.cargo>=cargo.length))throw Error('配送案件が不正です');
   if(!Number.isFinite(s.fuel)||s.fuel<0||s.fuel>currentSpec().tank)throw Error('燃料データが不正です');
   job=j??null;fuel=s.fuel;loadedFuel=true;
   if(fleet.active.completed&&job&&job.phase!=='done'){job={...job,phase:'done'};if(!G.depots[job.pickup]||!G.depots[job.drop])job=null;else completed++}
   if(job?.phase==='done'&&!fleet.active.completed)job=null;
  }
 }
 if(fleet.active&&!loadedFuel)fuel=fleet.active.kind==='owned'?fleet.owned.find(x=>x.id===fleet.active.ownedId).fuel:currentSpec().tank;
 }catch(e){storageOK=false;saveError='既存セーブを保持しています：'+e.message}
}
function transact(a){if(!storageOK)throw Error(saveError||'保存不可');fleet=B.commit(localStorage,fleet,a);}
function safely(fn){try{fn();save();refresh()}catch(e){toast(e.message)}}
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2800)}
function stop(){gas=reverse=brake=left=right=false;v.speed=0;v.turn=0;v.steer=0}
function open(title,html,sub='営業所'){stop();save();modal=true;$('sheetTitle').textContent=title;$('sheetSub').textContent=sub;$('sheetBody').innerHTML=html;$('modal').hidden=false;refresh()}
function close(){modal=false;$('modal').hidden=true;refresh()}
function exitModal(){close();pendingJob=null}
function setFuel(){fuel=fleet.active?.kind==='owned'?fleet.owned.find(o=>o.id===fleet.active.ownedId).fuel:currentSpec().tank}
function depot(i){return G.depots[i]}
function target(){return job&&job.phase!=='done'?depot(job.phase==='pickup'?job.pickup:job.drop).node:null}
function atTarget(){return D.at(v,target())}
function nearDepot(){let best=0,p=D.pose(v),d=Infinity;G.depots.forEach((q,i)=>{const n=R.N[q.node],l=Math.hypot(n[0]-p.x,n[1]-p.y);if(l<d){d=l;best=i}});return {i:best,d}}
function routeRemaining(){return D.remaining(v,target())}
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
function acceptJob(q){if(!fleet.active||!q)throw Error('車両または案件が未選択です');job={...q,phase:'pickup',started:elapsed,tripStart:v.distance};summary=null;pendingJob=null;close();save();toast('集荷先：'+depot(q.pickup).name);refresh();}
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
 (fleet.active?'<div class="row"><button id="returnCar">利用車を返却・解除</button>'+(fleet.active.kind==='owned'?'<button id="refuelCar">満タン給油</button>':'')+'</div>':'')+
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
 $('rentCar').onclick=()=>safely(()=>{prepareActive();if(fleet.active)transact({type:'return'});transact({type:'rent',specId:selectedSpec});setFuel();if(pjob)acceptJob(pjob);else{close();toast("自由走行できます")}});
 $('buyUsed').onclick=()=>safely(()=>{prepareActive();if(fleet.active)transact({type:'return'});transact({type:'buy',specId:selectedSpec,used:true});showFleet(forJob);toast('中古車を購入しました')});
 $('buyNew').onclick=()=>safely(()=>{prepareActive();if(fleet.active)transact({type:'return'});transact({type:'buy',specId:selectedSpec,used:false});showFleet(forJob);toast('新車を購入しました')});
 $('sheetBody').querySelectorAll('[data-own]').forEach(b=>b.onclick=()=>safely(()=>{prepareActive();if(fleet.active)transact({type:'return'});transact({type:'select',id:b.dataset.own});setFuel();if(pjob)acceptJob(pjob);else{close();toast("自由走行できます")}}));
 $('sheetBody').querySelectorAll('[data-garage]').forEach(b=>b.onclick=()=>safely(()=>{transact({type:'garage',capacity:Number(b.dataset.garage)});showFleet(forJob);toast('ガレージを購入しました')}));
 if($('refuelCar'))$('refuelCar').onclick=()=>safely(()=>{transact({type:'refuel'});setFuel();showFleet(forJob);toast('給油しました')});
 if($('returnCar'))$('returnCar').onclick=()=>safely(()=>{transact({type:'return'});fuel=0;job=null;summary=null;showFleet(forJob);});
}
function loadCargo(){if(job?.phase!=='pickup'||!atTarget())return;stop();job.phase='delivery';job.loadedAt=v.distance;save();toast(cargo[job.cargo]+' を荷積みしました。配送先へ出発！');refresh()}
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
 open('メニュー','<article class="card"><b>cache016 · 実道路の標識・信号</b><div>マップ：制限速度40/50km/hと一方通行を実道路データから配置。信号地点29か所・交差点名を追加</div><div>車両：左側通行と既存セーブを維持</div><div>ゲームバランス：自由走行を維持。交通規制表示のみ、罰則なし</div><div>標識の形状は日本式。支柱位置・信号周期はゲーム用の近似。取得した一時停止11地点は未収録道路のため未配置</div></article><div class="row"><button id="update">更新確認</button><button id="saveNow">保存</button></div>'+((job&&job.phase!=='done')?'<button id="cancelJob" style="margin-top:8px;width:100%">配送を中止する</button>':'')+'<h2>遊び方</h2><p>車両を選べば仕事を受けなくても走れます。前進・後退と左右を長押しして自由に運転します。青いルートは左側車線の案内だけです。日本の左側通行で走行してください。配送先に近づきブレーキで停止し、荷積み・荷降ろしを押してください。PCは W/↑ 前進、S/↓ 後退、A/←・D/→ ハンドル、スペース ブレーキ。</p><p class="legend">実道路を使うゲーム用簡易地図です。道路幅・通行方向・配送施設・交通・一部街並みは仮設定。実車ナビ用途不可。© OpenStreetMap contributors / PLATEAU京都 / 国土地理院。<a href="https://www.openstreetmap.org/copyright">OSMライセンス</a></p><p class="notice">全国・フェリー・運転席は未実装。旧試験版は残しています。</p><p><a href="./legacy.html">旧整備・車両試験版</a>　<a href="./drive-legacy.html">旧京都走行試験</a></p>','更新・設定');
 if($('cancelJob'))$('cancelJob').onclick=()=>{open('配送中止','<p>配送報酬は支払われず、レンタル料は戻りません。車両はそのまま利用できます。</p><button id="confirmCancel">配送を中止して自由走行</button>');$('confirmCancel').onclick=()=>safely(()=>{job=null;summary=null;close();toast('自由走行に戻りました')})};
 $('saveNow').onclick=()=>{save();toast(storageOK?'セーブしました':saveError)};
 $('update').onclick=async()=>{try{if(!('serviceWorker'in navigator))throw Error('この環境はPWA更新に非対応');const reg=await navigator.serviceWorker.getRegistration();if(!reg)throw Error('初回保存がまだ完了していません');await reg.update();toast('更新確認しました。新しい版は次回起動時に反映されます。')}catch(e){toast(e.message)}};
}
function showOffice(){
 if(job&&job.phase!=='done'){toast('配送中です。営業所に戻るには配送を完了してください。');return}
 open('営業所','<article class="card"><small>運送会社</small><div class="amount">'+yen(fleet.balance)+'</div><div>配送完了 '+completed+' 件　所有 '+fleet.owned.length+' / '+E.capacity(fleet)+' 台</div><small>売上 '+yen(fleet.gross)+' / 支出 '+yen(fleet.spent)+'</small></article><div class="row"><button class="action" id="officeJobs">配送を探す</button><button id="officeFleet">車両管理</button></div><p>車両は使った分のレンタル料または自己所有で運用できます。営業所画面を開いても車両はワープしません。</p>');
 $('officeJobs').onclick=showJobs;$('officeFleet').onclick=()=>showFleet(false);
}
function bindHold(id,on,off){const b=$(id);b.addEventListener('pointerdown',e=>{if(b.disabled)return;e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}on()});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>b.addEventListener(ev,off));b.addEventListener('contextmenu',e=>e.preventDefault())}
bindHold('gas',()=>{gas=true},()=>gas=false);
bindHold('reverse',()=>{reverse=true},()=>reverse=false);
bindHold('brake',()=>{brake=true},()=>brake=false);
bindHold('left',()=>{left=true;refresh()},()=>{left=false;refresh()});
bindHold('right',()=>{right=true;refresh()},()=>{right=false;refresh()});
$('zoomIn').onclick=()=>{wide=false;zoom=Math.min(6.8,zoom*1.25);pan=[0,0]};$('zoomOut').onclick=()=>{wide=false;zoom=Math.max(.7,zoom/1.3);pan=[0,0]};$('overview').onclick=$('mapBtn').onclick=()=>{wide=!wide;pan=[0,0];refresh()};$('viewMode').onclick=()=>{mode=wide?'chase':mode==='chase'?'tilt':mode==='tilt'?'top':'chase';wide=false;pan=[0,0];camera=null;try{localStorage.setItem('rts.kyoto.camera.v2',mode)}catch{}refresh()};
$('primary').onclick=()=>{if(!fleet.active)showFleet(false);else if(atTarget()){job.phase==='pickup'?loadCargo():unloadCargo()}};
$('jobs').onclick=showJobs;$('fleet').onclick=()=>showFleet(false);$('home').onclick=showOffice;$('menu').onclick=showMenu;$('close').onclick=exitModal;
$('modal').addEventListener('pointerdown',e=>{if(e.target===$('modal'))exitModal()});
function keyboard(e,down){if(down&&(modal||e.target.tagName==='SELECT'||e.target.tagName==='INPUT'||!fleet.active))return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();
 if(k==='w'||k==='arrowup')gas=down;if(k==='s'||k==='arrowdown')reverse=down;if(k==='a'||k==='arrowleft')left=down;if(k==='d'||k==='arrowright')right=down;if(k===' ')brake=down;
}
window.addEventListener('keydown',e=>keyboard(e,true));window.addEventListener('keyup',e=>keyboard(e,false));
window.addEventListener('blur',()=>{stop();save();refresh()});
window.addEventListener('pagehide',()=>{stop();save()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();save()}});
window.addEventListener('storage',e=>{if(e.key===B.key){stop();storageOK=false;saveError='別のRTS画面でセーブが更新されました。再読込してください。';toast(saveError);refresh()}});
function refresh(){
 const t=target(),at=atTarget(),a=fleet.active,spec=a?currentSpec():null,rem=t!==null?routeRemaining():null,near=nearDepot();
 $('overview').textContent=wide?'追従':'全体';$('viewMode').textContent=wide?'後方へ':mode==='chase'?'後方':mode==='tilt'?'北固定':'真上';$('viewMode').setAttribute('aria-label',wide||mode==='top'?'自車後方追従へ切替':mode==='chase'?'北固定斜め俯瞰へ切替':'真上俯瞰へ切替');const pose=D.pose(v),heading=pose.heading,reg=S.roadAt(pose);$('regulation').hidden=!reg||(!reg.limit&&!reg.oneway&&!reg.name);$('roadLimit').hidden=!reg?.limit;$('roadLimit').textContent=reg?.limit??'';$('roadRule').textContent=reg?[reg.name,reg.oneway?(reg.wrongWay?'一方通行・逆方向':'一方通行'):''].filter(Boolean).join(' ｜ '):'';$('regulation').classList.toggle('wrong-way',!!reg?.wrongWay);$('headingText').textContent='車両：'+cardinal(heading);$('compassMode').textContent=wide||mode!=='chase'?'北固定':'自車基準';$('cash').textContent=yen(fleet.balance);$('location').textContent='京都市 | '+(near.d<100?depot(near.i).name+'付近':'市街地');$('speed').textContent=Math.round(Math.abs(v.speed));
 $('vehicleName').textContent=spec?.name??'車両なし';$('fuel').textContent=spec?'燃料 '+fuel.toFixed(1)+' L':'燃料 --';$('gear').textContent=!a?'P':v.speed<-.1||reverse?'R':v.speed>.1||gas?'D':'N';const m=540+Math.floor(elapsed/8);$('clock').textContent=String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 $('stage').textContent=!job?(a?'自由走行':'営業所'):job.phase==='pickup'?'集荷へ移動':job.phase==='delivery'?'配送中':'配送完了';
 $('jobTitle').textContent=job?(job.phase==='done'?'配送完了':depot(job.phase==='pickup'?job.pickup:job.drop).name):a?'自由走行中':'車両を選択';
 $('jobDetail').textContent=saveError||(!job?(a?'配送なしで自由に運転できます。':'レンタル・所有車で出発できます。'):job.phase==='done'?'お疲れさまでした。報酬を受け取りました。':at?(job.phase==='pickup'?'到着。荷積みして出発してください。':'到着。荷降ろしで報酬を受け取ります。'):cargo[job.cargo]+' ｜ 残り '+Math.round(rem.distance)+' m');
 $('progress').style.width=(job?.phase==='done'?100:job?.phase==='delivery'?Math.max(2,100*(1-rem.distance/job.distance)):job?8:0)+'%';
 const enabled=storageOK&&!!a&&fuel>0&&!modal;for(const id of controls)$(id).disabled=!enabled;$('controlArea').hidden=!enabled;
 $('left').classList.toggle('selected',left);$('right').classList.toggle('selected',right);
 $('gas').classList.toggle('selected',gas);$('reverse').classList.toggle('selected',reverse);$('brake').classList.toggle('selected',brake);
 $('primary').hidden=!!a&&(!job||job.phase==='done'||!at);$('primary').disabled=!storageOK;
 $('primary').textContent=!a?'車両を選んで自由走行':job?.phase==='pickup'?'荷積みする':'荷降ろしする';
 let nav='自由走行',ar='↑',detail=a?'ナビ未設定':'レンタル・所有車を選択';
 if(t!==null){if(at){nav='目的地に到着';ar='✓';detail=depot(job.phase==='pickup'?job.pickup:job.drop).name}else{
 const pos=D.pose(v),next=rem.points.find(q=>Math.hypot(q[0]-pos.x,q[1]-pos.y)>4)??R.N[t];
 const nextHeading=Math.atan2(next[1]-pos.y,next[0]-pos.x),delta=Math.atan2(Math.sin(nextHeading-pos.heading),Math.cos(nextHeading-pos.heading));
 nav=Math.abs(delta)>2.55?'転回':delta<-.35?'左方向':delta>.35?'右方向':'直進';ar=nav==='転回'?'↶':nav==='左方向'?'↰':nav==='右方向'?'↱':'↑';
 detail=cardinal(nextHeading)+'へ ｜ 残 '+Math.round(rem.distance)+' m';
 }}
 $('navigation').hidden=t===null; $('navArrow').textContent=ar;$('navText').textContent=nav;$('navDist').textContent=detail;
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
const traffic=G.edges.filter(([a,b,w])=>w>=8&&R.dist(a,b)>45).filter((_,i)=>i%3===0).flatMap(([a,b,w],i)=>[1,-1].map(dir=>({a,b,w,d:R.dist(a,b),t:rnd(),color:['#faf4e8','#d5c5aa','#bcd3d6','#a9bac8','#d3a19a'][i%5],dir})));
const view=()=>{
 const p=D.pose(v),type=wide?'overview':mode,chase=type==='chase',ratio=chase?.35:type==='tilt'?.56:1;
 const s=wide?Math.min(W/(bounds[2]-bounds[0]+150),H*.72/(bounds[3]-bounds[1]+150)):chase?zoom*8.1*Math.min(1.25,Math.max(.8,Math.min(W,H)/390)):zoom;
 let tx,ty;if(wide){tx=(bounds[0]+bounds[2])/2+pan[0];ty=(bounds[1]+bounds[3])/2+pan[1]}else{tx=p.x;ty=p.y}
 const yaw=chase?C.yawFor(p.heading):0;
 if(!camera||camera.type!==type||Math.abs(camera.s-s)>.05)camera={x:tx,y:ty,s,type,yaw};
 else{camera.x+=(tx-camera.x)*.3;camera.y+=(ty-camera.y)*.3;camera.yaw=yaw}
 return {s,ratio,x:chase?p.x:camera.x,y:chase?p.y:camera.y,cx:W*.5,cy:wide?H*.47:chase?H*(H>W?.68:.70):H*.55,yaw:camera.yaw,chase,distance:18}
};
let lastCompassYaw=null,lastCompassHeading=null;
function compass(cam,heading){
 if(cam.yaw===lastCompassYaw&&heading===lastCompassHeading)return;
 lastCompassYaw=cam.yaw;lastCompassHeading=heading;
 const b=C.bearings(cam.yaw,27);
 ['compassN','compassE','compassS','compassW'].forEach((id,i)=>{$(id).style.transform='translate(-50%,-50%) translate('+b[i].x.toFixed(2)+'px,'+b[i].y.toFixed(2)+'px)'});
 $('headingNeedle').style.transform='rotate('+C.headingAngle(heading,cam.yaw,1)+'rad)'+' rotate(90deg)';
 $('compass').setAttribute('aria-label',cam.chase?'自車の向きに合わせて回る方位盤。進行方向は画面上へ。':'北が上、東が右、南が下、西が左の方位盤');
}
const nodeWidths=R.A.map(e=>Math.max(...e.map(x=>x.w),4));
function draw(){
 if(!W||!H)return;const cam=view(),s=cam.s,ratio=cam.ratio,p=D.pose(v),P=C.projector(cam);
 compass(cam,p.heading);
 const pt=q=>{const a=P(q[0],q[1]);return [a.x,a.y]};
 const nearWorld=(x,y,range=245)=>!cam.chase||((x-cam.x)**2+(y-cam.y)**2<range*range);
 const localY=(x,y)=>(x-cam.x)*Math.sin(cam.yaw)+(y-cam.y)*Math.cos(cam.yaw);
 // Clip roads to the visible depth interval instead of projecting geometry behind the camera.
 function segment(a,b){if(!cam.chase)return [a,b];if(distSegment([cam.x,cam.y],a,b)>240)return null;
  const ay=localY(a[0],a[1]),by=localY(b[0],b[1]),lo=-230,hi=cam.distance-3;
  if((ay<lo&&by<lo)||(ay>hi&&by>hi))return null;
  const dy=by-ay;if(Math.abs(dy)<1e-9)return [a,b];
  const t0=Math.max(0,Math.min((lo-ay)/dy,(hi-ay)/dy)),t1=Math.min(1,Math.max((lo-ay)/dy,(hi-ay)/dy));
  if(t1<t0)return null;const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];return [at(t0),at(t1)]
 }
 const edges=cam.chase?G.edges.map(([a,b,w])=>{const q=segment(R.N[a],R.N[b]);return q&&[q[0],q[1],w]}).filter(Boolean):G.edges.map(([a,b,w])=>[R.N[a],R.N[b],w]);
 const nodes=cam.chase?R.N.map((n,i)=>[n,i]).filter(([n])=>nearWorld(...n)&&localY(...n)<cam.distance-3):R.N.map((n,i)=>[n,i]);
 const vis=(a,pad=60)=>(!cam.chase||a.localY<cam.distance-2)&&a.x>-pad&&a.x<W+pad&&a.y>-pad&&a.y<H+pad;
 const polyVis=(a,pad=10)=>!(a.every(q=>q[0]<-pad)||a.every(q=>q[0]>W+pad)||a.every(q=>q[1]<-pad)||a.every(q=>q[1]>H+pad));
 ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#a9be8d';ctx.fillRect(0,0,W,H);if(cam.chase){const horizon=Math.max(0,cam.cy-cam.s*cam.ratio*cam.distance);ctx.fillStyle='#b4d7e4';ctx.fillRect(0,0,W,horizon);}
 function polygon(points,color,stroke){if(!polyVis(points,10))return;ctx.beginPath();points.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke()}}
 // World-aligned fields retain their shape as the chase camera turns.
 if(s>.38){const step=80,ex=Math.floor(cam.x/step),ey=Math.floor(cam.y/step),r=cam.chase?3:Math.min(10,Math.ceil(Math.max(W,H)/(s*step)/2+2));for(let i=ex-r;i<=ex+r;i++)for(let j=ey-r;j<=ey+r;j++){if((i+j)%3!==0)continue;const x=i*step,y=j*step;if(cam.chase&&localY(x+step/2,y+step/2)>65)continue;polygon([[x,y],[x+step-1,y],[x+step-1,y+step-1],[x,y+step-1]].map(pt),'#bed0a0')}}
 ctx.lineCap='round';ctx.lineJoin='round';
 function road(a,b,width,color){
  const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);if(!d)return;const ox=-dy/d*width/2,oy=dx/d*width/2;
  polygon([[a[0]+ox,a[1]+oy],[b[0]+ox,b[1]+oy],[b[0]-ox,b[1]-oy],[a[0]-ox,a[1]-oy]].map(pt),color);
 }
 function cap(n,width,color){const a=P(n[0],n[1]);if(!vis(a,40))return;ctx.beginPath();ctx.ellipse(a.x,a.y,Math.max(.8,width*a.scale/2),Math.max(.8,width*a.scale*ratio/2),0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()}
 for(const [a,b,w] of edges)road(a,b,w+2,'#d6d1b8');for(const [n,i] of nodes)cap(n,nodeWidths[i]+2,'#d6d1b8');
 for(const [a,b,w] of edges)road(a,b,w,w>=13?'#687373':'#7d8781');for(const [n,i] of nodes)cap(n,nodeWidths[i],nodeWidths[i]>=13?'#687373':'#7d8781');
 if(s>.8){
  if(cam.chase){for(const [a,b,w] of edges){if(w<8)continue;const d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d<.1)continue;
   for(let t=0;t<d;t+=9){const p=t/d,q=Math.min(d,t+3)/d;road([a[0]+(b[0]-a[0])*p,a[1]+(b[1]-a[1])*p],[a[0]+(b[0]-a[0])*q,a[1]+(b[1]-a[1])*q],.13,'#e5e2c7')}
  }}else{for(const [q,r,w] of edges){if(w<8)continue;const pa=P(...q),pb=P(...r);if(!polyVis([[pa.x,pa.y],[pb.x,pb.y]],10))continue;const sc=(pa.scale+pb.scale)/2;ctx.setLineDash([Math.max(1,3*sc),Math.max(3,6*sc)]);ctx.strokeStyle='#e5e2c7';ctx.lineWidth=Math.max(.7,.25*sc);ctx.beginPath();ctx.moveTo(pa.x,pa.y);ctx.lineTo(pb.x,pb.y);ctx.stroke()}ctx.setLineDash([])}
 }
 const remaining=routeRemaining(),t=target();
 if(t!==null){const points=[[p.x,p.y],...remaining.points];if(cam.chase){for(let i=1;i<points.length;i++){const q=segment(points[i-1],points[i]);if(q){road(...q,.4,'#103c60');road(...q,.2,'#58c9f5')}}}
 else{const pp=points.map(pt);ctx.beginPath();pp.forEach((n,i)=>i?ctx.lineTo(n[0],n[1]):ctx.moveTo(n[0],n[1]));ctx.strokeStyle='#103c60c9';ctx.lineWidth=Math.max(4,3*s);ctx.stroke();ctx.strokeStyle='#58c9f5';ctx.lineWidth=Math.max(2,1.5*s);ctx.stroke()}}
 for(const [x,y,r] of trees){if(!nearWorld(x,y,160))continue;const a=P(x,y),tr=r*a.scale;if(!vis(a,25)||s<.48||tr<1.5)continue;const up=ratio!==1?Math.min(8,tr*.45):0;ctx.fillStyle='#506b4245';ctx.beginPath();ctx.ellipse(a.x+2,a.y+2,Math.max(2,tr),Math.max(1,tr*ratio),0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#628449';ctx.beginPath();ctx.arc(a.x,a.y-up,Math.max(2,tr),0,Math.PI*2);ctx.fill();ctx.fillStyle='#8bac62';ctx.beginPath();ctx.arc(a.x-tr*.22,a.y-up-tr*.22,Math.max(1,tr*.65),0,Math.PI*2);ctx.fill()}
 if(s>.45)for(const a of traffic){const f=(a.t+elapsed*.0025%1)%1,from=R.N[a.dir>0?a.a:a.b],to=R.N[a.dir>0?a.b:a.a],head=Math.atan2(to[1]-from[1],to[0]-from[0]);const [x,y]=D.lanePoint(from,to,f,a.w);if(nearWorld(x,y,180))car(x,y,head,a.color)}
 // Building footprints and heights in projected world coordinates, depth sorted.
 const buildings=[];
 for(const h of houses){if(!nearWorld(h.x,h.y))continue;const a=P(h.x,h.y);if(!vis(a,120))continue;const ca=Math.cos(h.ang),sa=Math.sin(h.ang),poly=[[-h.w/2,-h.h/2],[h.w/2,-h.h/2],[h.w/2,h.h/2],[-h.w/2,h.h/2]].map(([x,y])=>[h.x+x*ca-y*sa,h.y+x*sa+y*ca]);buildings.push({poly,h:4.7,color:h.color,depth:a.localY})}
 for(let i=0;i<G.buildings.length;i++){const [poly,height]=G.buildings[i];if(!nearWorld(...poly[0],280))continue;const a=P(...poly[0]);if(!vis(a,240))continue;buildings.push({poly,h:Math.max(2,height),color:roofPal[i%roofPal.length],depth:Math.max(...poly.map(q=>P(...q).localY))})}
 buildings.sort((a,b)=>a.depth-b.depth);
 for(const b of buildings){
  const ground=b.poly.map(pt);const top=b.poly.map(q=>{const a=P(q[0],q[1],ratio===1?0:Math.min(b.h,32));return [a.x,a.y]});
  if(ratio!==1){
   polygon(ground.map((q,i)=>[q[0]+(q[1]-top[i][1])*.28,q[1]+(q[1]-top[i][1])*.22]),'#4c5f4840');
   const sides=ground.map((a,i)=>({a,z:ground[(i+1)%ground.length],ta:top[i],tz:top[(i+1)%ground.length]})).filter(p=>Math.hypot(p.z[0]-p.a[0],p.z[1]-p.a[1])>.2).sort((x,y)=>(x.a[1]+x.z[1])-(y.a[1]+y.z[1]));
   for(const {a,z,ta,tz} of sides)polygon([a,z,tz,ta],z[0]>a[0]?'#a1a998':'#879484','#68796c88');
  }else polygon(ground.map(q=>[q[0]+3,q[1]+3]),'#53685545');
  polygon(top,b.color,'#8b998b');
 }
 // Only signs derived from mapped regulations or signal control nodes. Pole locations are modeled.
 if(!wide&&s>.7){
  const signs=S.visible(p,cam.chase?105:160).map(b=>[b,P(b.x,b.y)]).filter(([b,a])=>vis(a,45)&&(!cam.chase||a.localY<cam.distance-5)).sort((a,b)=>a[1].localY-b[1].localY);
  for(const [b,a] of signs){
   // Sign face is visible only when approaching along its legal direction.
   const facing=Math.cos(b.heading-p.heading)>.35,top=P(b.x,b.y,ratio===1?0:b.kind==='signal'?4.5:b.kind==='speed'?3.05:2.15);
   const size=Math.max(10,Math.min(37,a.scale*(b.kind==='signal'?1.5:1.05)));
   if(!vis(top,45))continue;
   const x=top.x,y=top.y,r=size/2;
   ctx.save();ctx.lineWidth=Math.max(1,Math.min(4,a.scale*.08));ctx.strokeStyle='#6b7572';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(x,y);ctx.stroke();
   if(b.kind==='signal'){
    const bw=size*1.75,bh=size*.65;
    ctx.fillStyle='#394142';ctx.strokeStyle='#adb5ae';ctx.lineWidth=.8;ctx.fillRect(x-bw/2,y-bh/2,bw,bh);ctx.strokeRect(x-bw/2,y-bh/2,bw,bh);
    const color=S.signalColor(b,elapsed);
    ['green','amber','red'].forEach((light,i)=>{ctx.beginPath();ctx.fillStyle=facing||!cam.chase?light===color?['#38e5ac','#ffd54e','#ff4b41'][i]:['#255247','#61552d','#642e2d'][i]:'#626b68';ctx.arc(x+(i-1)*bw/3,y,bh*.34,0,Math.PI*2);ctx.fill()});
    if(b.name&&facing&&size>=13){ctx.font='bold '+Math.min(12,size*.5)+'px system-ui';ctx.textAlign='center';const w=ctx.measureText(b.name).width+8;ctx.fillStyle='#fff';ctx.fillRect(x-w/2,y-bh/2-16,w,15);ctx.fillStyle='#194a95';ctx.fillText(b.name,x,y-bh/2-5)}
   }else if(!facing&&cam.chase){ctx.fillStyle='#a4adaa';if(b.kind==='oneway')ctx.fillRect(x-r,y-r*.72,size,r*1.44);else{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}}
   else if(b.kind==='speed'){
    ctx.fillStyle='#fff';ctx.strokeStyle='#d82732';ctx.lineWidth=Math.max(1.7,size*.13);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.font='bold '+size*.64+'px system-ui';ctx.fillStyle='#154a89';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(b.value),x,y+.5);
   }else if(b.kind==='oneway'){
    ctx.fillStyle='#16569f';ctx.strokeStyle='#f6f8f7';ctx.lineWidth=1;ctx.fillRect(x-r,y-r*.72,size,r*1.44);ctx.strokeRect(x-r,y-r*.72,size,r*1.44);
    // Directional arrow is shown from the current driving approach.
    ctx.translate(x,y);ctx.rotate(cam.chase?-Math.PI/2:C.headingAngle(b.heading,cam.yaw,ratio));
    ctx.strokeStyle='white';ctx.fillStyle='white';ctx.lineWidth=Math.max(1,size*.14);ctx.beginPath();ctx.moveTo(-r*.7,0);ctx.lineTo(r*.3,0);ctx.stroke();
    ctx.beginPath();ctx.moveTo(r*.75,0);ctx.lineTo(r*.15,-r*.42);ctx.lineTo(r*.15,r*.42);ctx.closePath();ctx.fill();
   }else if(b.kind==='stop'){
    ctx.fillStyle='#d82732';ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1,size*.075);ctx.beginPath();ctx.moveTo(x-r,y-r*.65);ctx.lineTo(x+r,y-r*.65);ctx.lineTo(x,y+r);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#fff';ctx.font='bold '+size*.29+'px sans-serif';ctx.textAlign='center';ctx.fillText('止まれ',x,y-r*.1);
   }
   ctx.restore();
  }
 }
 function rearVehicle(x,y,head,color,long){
  const truck=long>=6,ww=truck?2.5:long>4.2?1.8:1.6,hh=truck?3.1:1.45,half=long/2,ca=Math.cos(head),sa=Math.sin(head);
  const point=(f,r,z)=>{const a=P(x+f*ca-r*sa,y+f*sa+r*ca,z);return [a.x,a.y]};
  const quad=(a,b,c,d,color,stroke)=>polygon([point(...a),point(...b),point(...c),point(...d)],color,stroke);
  const box=(rear,front,w,h,bottom,roof,side,back)=>{
   const l=-w/2,r=w/2;quad([rear,l,bottom],[front,l,bottom],[front,l,h],[rear,l,h],side,'#394742');
   quad([rear,r,bottom],[front,r,bottom],[front,r,h],[rear,r,h],side,'#394742');
   quad([rear,l,h],[front,l,h],[front,r,h],[rear,r,h],roof,'#394742');
   quad([rear,l,bottom],[rear,r,bottom],[rear,r,h],[rear,l,h],back,'#394742');
  };
  quad([-half,-ww*.6,0],[half,-ww*.6,0],[half,ww*.6,0],[-half,ww*.6,0],'#283c3266');
  box(-half,half,ww*.92,.55,.15,'#414a45','#303c39','#283533');
  if(truck){box(-half,half-2.3,ww,hh,.55,'#dbe7e2','#a6b6b1','#b6c8be');box(half-2.3,half,ww,2.8,.55,color,'#a97439','#bb8443');
   // Rear cargo-door split and bumper.
   quad([-half-.015,-.035,.6],[-half-.015,.035,.6],[-half-.015,.035,hh-.1],[-half-.015,-.035,hh-.1],'#728681');
  }else{
   box(-half,half,ww,.83,.34,color,'#ac703b','#d38842');
   box(-half+.5,half-.8,ww*.81,hh,.83,'#dcad71','#81989b','#677f84');
   quad([-half+.485,-ww*.34,.93],[-half+.485,ww*.34,.93],[-half+.485,ww*.34,hh-.13],[-half+.485,-ww*.34,hh-.13],'#34535d');
  }
  const z=truck?.8:.54;
  for(const r of [-ww*.35,ww*.35])quad([-half-.02,r-.19,z-.1],[-half-.02,r+.19,z-.1],[-half-.02,r+.19,z+.14],[-half-.02,r-.19,z+.14],brake?'#ff482c':'#b82223','#542629');
  quad([-half-.025,-.24,.37],[-half-.025,.24,.37],[-half-.025,.24,.53],[-half-.025,-.24,.53],'#e7ebd5');
 }
 function car(x,y,head,color,long=4.5,own=false){
  if(own&&cam.chase){rearVehicle(x,y,head,color,long);return}const a=P(x,y);if(!vis(a,65))return;const angle=C.headingAngle(head,cam.yaw,ratio),sc=a.scale;
  const l=own?Math.max(cam.chase?42+long*1.6:ratio===1?27:37,long*sc):Math.max(6,long*sc*Math.hypot(Math.cos(head+cam.yaw),ratio*Math.sin(head+cam.yaw)));
  const w=own?Math.max(cam.chase?21:ratio===1?13:17,2.2*sc):Math.max(3,1.8*sc);
  ctx.save();ctx.translate(a.x,a.y);ctx.rotate(angle);
  ctx.fillStyle='#26352a66';ctx.fillRect(-l/2+2,-w/2+3,l,w);
  ctx.fillStyle='#1e2b2e';ctx.fillRect(-l/2-1,-w/2-1,l+2,w+2);
  if(own&&long>=6){ctx.fillStyle='#c0d4d1';ctx.fillRect(-l/2+2,-w/2+1,l*.7-2,w-2);ctx.strokeStyle='#778c8b';ctx.strokeRect(-l/2+2,-w/2+1,l*.7-2,w-2);ctx.fillStyle=color;ctx.fillRect(l*.22,-w/2+1,l*.27,w-2)}
  else{ctx.fillStyle=color;ctx.fillRect(-l/2,-w/2,l,w);ctx.fillStyle='#d5e3dd';ctx.fillRect(-l*.13,-w*.42,l*.4,w*.84)}
  ctx.fillStyle='#3a5861';ctx.fillRect(l*.27,-w*.36,l*.13,w*.72);
  ctx.fillStyle='#f6e7a0';ctx.fillRect(l*.43,-w*.4,3,3);ctx.fillRect(l*.43,w*.4-3,3,3);
  if(own&&cam.chase){ctx.fillStyle='#696f67';ctx.fillRect(-l*.51,-w*.48,5,w*.96);ctx.fillStyle='#c5d2c6';ctx.fillRect(-l*.52,-w*.18,4,w*.36)}
  ctx.fillStyle='#ec5140';ctx.fillRect(-l*.51,-w*.43,4,4);ctx.fillRect(-l*.51,w*.43-4,4,4);ctx.restore()
 }
 for(let i=0;i<G.depots.length;i++){const d=depot(i),n=R.N[d.node];if(!nearWorld(...n))continue;const a=P(n[0],n[1]),x=a.x,y=a.y;if(!vis(a,100))continue;const special=t===d.node;ctx.fillStyle=special?'#f5d27a':'#4c705d';ctx.strokeStyle=special?'#fff3bc':'#edf6d5';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,special?13:8,0,7);ctx.fill();ctx.stroke();ctx.fillStyle=special?'#3d3c26':'#fff';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillText(special?(job.phase==='pickup'?'積':'卸'):'拠',x,y+4);
  if(special||wide||(!cam.chase&&s>1.4)){ctx.font='bold 11px system-ui';const txt=d.name,w=ctx.measureText(txt).width+12;ctx.fillStyle=special?'#fff0c8':'#243f39e8';ctx.fillRect(x-w/2,y-30,w,17);ctx.fillStyle=special?'#423822':'#fff';ctx.fillText(txt,x,y-17)}}
 const own=P(p.x,p.y);if(!cam.chase){ctx.strokeStyle='#f5ffceaa';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(own.x,own.y,cam.chase?24:20,cam.chase?30:20,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#eafacb27';ctx.fill();}
 if(fleet.active){const sp=currentSpec(),long=sp.id==='trailer'?16:sp.id==='heavy'?12:sp.id==='medium'?8:sp.id==='small'?6:4.5;car(p.x,p.y,p.heading,'#eb9c47',long,true)}else{ctx.fillStyle='#273f34';ctx.font='bold 18px system-ui';ctx.textAlign='center';ctx.fillText('拠',own.x,own.y+6)}
 if(wide){ctx.fillStyle='#234039bf';ctx.font='bold 12px system-ui';ctx.textAlign='left';ctx.fillText('京都市中心部　全体地図',14,H*.37)}
 // Scale only on non-perspective map views.
 if(!cam.chase){const scaleM=s>1.3?10:s>.5?50:250;ctx.fillStyle='#263b36dd';ctx.fillRect(W-92,H*.52,76,29);ctx.fillStyle='#fff';ctx.fillRect(W-85,H*.52+20,Math.min(58,scaleM*s),2);ctx.font='10px system-ui';ctx.textAlign='left';ctx.fillText((scaleM*s<=58?scaleM:Math.round(58/s))+' m',W-85,H*.52+12)}
}
let drag=null;canvas.addEventListener('pointerdown',e=>{if(!wide)return;drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(!drag)return;const scale=view().s;pan[0]-=(e.clientX-drag[0])/scale;pan[1]-=(e.clientY-drag[1])/scale;drag=[e.clientX,e.clientY]});['pointerup','pointercancel','lostpointercapture'].forEach(e=>canvas.addEventListener(e,()=>drag=null));
let last=performance.now(),lastDraw=-Infinity,tickUI=0,tickSave=0;
function loop(now){const dt=Math.min(.5,Math.max(0,(now-last)/1000));last=now;
 if(!modal&&!document.hidden&&storageOK&&fleet.active&&fuel>0){
  let used=0;const input={forward:gas,reverse,brake,steer:Number(right)-Number(left)},spec=currentSpec();for(let remain=dt;remain>1e-6;){const step=Math.min(.05,remain);used+=D.advance(v,step,input,spec).used;remain-=step}
  fuel=Math.max(0,fuel-used*spec.burn/1000);if(fuel<=0){stop();toast('燃料切れです。車両管理から車両を変更してください。')}
  elapsed+=dt;tickSave+=dt;if(tickSave>=2){tickSave=0;save()}
 }
 tickUI+=dt;if(tickUI>.12){tickUI=0;refresh()}if(now-lastDraw>=30){lastDraw=now;draw()}requestAnimationFrame(loop)
}
try{const preferred=localStorage.getItem('rts.kyoto.camera.v2');if(['chase','tilt','top'].includes(preferred))mode=preferred}catch{}load();refresh();if(saveError)toast(saveError);requestAnimationFrame(loop);
if('serviceWorker'in navigator){navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>toast('オフライン保存を開始できませんでした。オンラインで遊べます。'))}
})();
