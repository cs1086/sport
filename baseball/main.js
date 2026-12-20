import * as field from './ballpark.js?v=sport12';
import {cancelInput,installGame, paint,reset,precision,setPrecision} from './match.js?v=sport12';
import {unlockAudio,setSound,setMusic,setStadium,playSound} from './audio.js?v=sport12';
import { DRILLS, DRILL_KEY, dailyTrack, drillBest, readChallenge, slamLine, slamTarget } from './drills.mjs?v=sport12';
import { drillMenu,bindDrills,trainingBook,drillReport,bindChallenge,grandIntro,grandReport } from './practice-ui.js?v=sport12';
import { completionCoins, playerBuild, careerStore, completeGame, completionXP, datestring, CLUBS, cleanName, SAVE_KEY, CHECKPOINT } from './career.mjs?v=sport12';
import { careerPanel, safe, download, symbol } from './career-ui.js?v=sport12';
import {leaderboard} from './rankings.js?v=sport12';
import { boxscore, gameLineups, pitchList, finalReport, scoreCard } from './recap.js?v=sport12';
import { receiveFrames, streamVersion } from './stream.js?v=sport12';
import { installReplay } from './replay.js?v=sport12';
import { createHighlights } from './highlights.js?v=sport12';
import { gameSlots } from './season-game.mjs?v=sport12';
import { localGameSocket } from './local-game.js?v=sport12';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const icons={
 music:'M9 18V6l12-3v12 M9 10l12-3 M9 18a3 3 0 1 0-6 0 3 3 0 0 0 6 0 M21 15a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
 moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
 sound:'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 5q7 7 0 14',
 off:'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 2.82q-1 .35-1 2 M12 17h.01',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
 person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2Z',
 pen:'M3 17 17 3q1-1 2 0l2 2q1 1 0 2L7 21l-5 1z M15 5l4 4',
 plus:'M12 5v14M5 12h14',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
 check:'m4 13 5 5L20 6',
 group:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M17 4q6 4 0 8m2 3q3 1 3 5',
 play:'M6 3 21 12 6 21Z',bot:'M4 7H20Q22 7 22 9V18Q22 20 20 20H4Q2 20 2 18V9Q2 7 4 7 M12 3V7M8 12v3m8-3v3',
 exit:'M9 4H3v16h6m-1-8h13m-5-5 5 5-5 5',close:'M5 5l14 14M19 5 5 19',
 camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 chat:'M3 4h18v13H9l-6 4zM8 10h8',
 copy:'M8 8h13v13H8zM4 16H3V3h13v1'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(k==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
all('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const names={P:['投手','PITCHER'],C:['捕手','CATCHER'],'1B':['一壘手','FIRST BASE'],'2B':['二壘手','SECOND BASE'],'3B':['三壘手','THIRD BASE'],SS:['游擊手','SHORTSTOP'],LF:['左外野','LEFT FIELD'],CF:['中外野','CENTER FIELD'],RF:['右外野','RIGHT FIELD']};
const labels=Object.keys(names);
const modal=$('#modal'),nickname=$('#nickname input');
const pages=document.documentElement.hasAttribute('data-pages');
let offline,peer,busy=false;
let ws,id,room,team=1,pos='SS',innings=3,ready=false,sound=true,music=true,snapshot=null,timer;
const stadium={voice:true,crowd:true};
let storage,initialName;
try{storage=window.localStorage;initialName=storage.getItem('sunportName')}catch{}
const career=careerStore(storage,initialName);
nickname.value=career.current.name;
let seasonKey=null,award=null,history=[],lastPitchNumber=-1,pace=false,soloPause=false;
let finishedKey=null,returnTab=null;
const query=new URLSearchParams(location.search);
const challenge=query.get('challenge');
const invitation=(query.get('room')||'').toUpperCase();
let race=null;
let training=null,oldSelection=null;
const setTempo=v=>{
  pace=v;
  $('#tempo').setAttribute('aria-pressed',v);
  $('#tempo').textContent='隊友打擊 ×'+(v?5:1);
  if(room?.solo)send({type:'tempo',fast:v});
};
$('#tempo').onclick=()=>setTempo(!pace);
const playerName=()=>nickname.value.trim()||'小海';
const say=text=>{clearTimeout(timer);$('#toast').hidden=false;$('#toast').textContent=text;timer=setTimeout(()=>$('#toast').hidden=true,2600)};
function send(m){
  if(ws?.readyState===1)ws.send(JSON.stringify(m));
  else say('連線中，請稍候');
}
const slots=gameSlots(storage,say);
function pauseSolo(value) {
  if(!room?.solo||!snapshot||snapshot.phase==='over'||soloPause===value)return;
  soloPause=value;
  send({type:'pause',paused:value});
  field.setPaused(value);
}
const library=createHighlights(datestring);
const films=installReplay(field,active=>{
  if(active)cancelInput();
  if(active||!modal.open)pauseSolo(active);
},download,library,()=>id);
function reviewButton(){
  return films.available&&(room?.solo||snapshot?.phase==='over')?'<button id="showFilm" class="recap-button">'+icon('play')+' 精采重播</button>':'';
}
function enableReview(){
  const button=$('#showFilm');
  if(button)button.onclick=films.open;
}
function statusNote(){
  return room?.solo?'已暫停，關閉後繼續。':'連線比賽仍在進行。';
}
const show=(k,title,body)=>{
  cancelInput();
  pauseSolo(true);
  modal.classList.toggle('postgame',k.startsWith('FINAL')||k.startsWith('REPORT'));
  modal.classList.toggle('match-book',k.startsWith('BOX'));
  modal.scrollTop=0;
  $('#content').innerHTML='<div class="eyebrow">'+k+'</div><h2>'+title+'</h2>'+body;
  if(!modal.open)modal.showModal();
};
$('.close').onclick=()=>modal.close();
modal.addEventListener('close',()=>{if(!modal.open&&!films.active)pauseSolo(false)});
modal.addEventListener('click',e=>{if(e.target===modal)modal.close()});
const periods={day:'日場',sunset:'夕照',night:'夜場'};
const settings={high:'高畫質',lite:'流暢'};
const timeLabel={day:'日場　・　晴朗',sunset:'夕照　・　日落',night:'夜場　・　燈光'};
function refreshControls(){
  $('#weather').textContent=timeLabel[field.timeOfDay];
  $('#location span[data-icon]').innerHTML=field.timeOfDay==='night'?icon('moon'):icon('sun');
  for(const el of all('[data-time],[data-quality],[data-stadium]')){
    const current=el.dataset.stadium?stadium[el.dataset.stadium]:
      el.dataset.time?el.dataset.time===field.timeOfDay:el.dataset.quality===field.quality;
    el.classList.toggle('on',current);
    el.setAttribute('aria-pressed',String(current));
  }
  for(const el of all('[data-delivery]')){
    const active=el.dataset.delivery===(precision?'meter':'direct');
    el.classList.toggle('on',active);
    el.setAttribute('aria-pressed',active);
  }
  document.documentElement.dataset.period=field.timeOfDay;
}
function changeView(time,quality){
  field.setVisuals(time,quality);
  refreshControls();
}
$('#weather').onclick=()=>{
  const times=Object.keys(periods);
  changeView(times[(times.indexOf(field.timeOfDay)+1)%times.length],field.quality);
};
$('#visuals').onclick=()=>{
  const choices=(type,map)=>'<div class="choices">'+Object.entries(map).map(([id,name])=>
    '<button data-'+type+'="'+id+'">'+name+'</button>').join('')+'</div>';
  show('BROADCAST  /  SETTINGS','畫面與聲音設定',
    '<h3>球場時段</h3>'+choices('time',periods)+
    '<h3>畫質</h3>'+choices('quality',settings)+
    '<p>高畫質提供即時陰影。流暢模式降低解析度並保留球路和落點提示。</p>'+
    '<h3>單人投球方式</h3>'+choices('delivery',{direct:'直接投球',meter:'精準投球'})+
    '<p>精準投球需按兩次。白圈縮進綠圈時按出手，完美出手增加 3 km/h。偏早或偏晚都可能失投。連線賽統一為直接投球。</p>'+
    '<h3>球場聲音</h3>'+choices('stadium',{voice:'中文播報',crowd:'球迷應援'})+
    '<p>點按可分別開關。'+(sound?'':'目前已靜音，按喇叭開啟聲音。')+'設定會儲存在此瀏覽器。'+(snapshot?statusNote():'')+'</p>');
  refreshControls();
  for(const el of all('[data-time],[data-quality]'))el.onclick=()=>changeView(el.dataset.time||field.timeOfDay,el.dataset.quality||field.quality);
  for(const el of all('[data-delivery]'))el.onclick=()=>{setPrecision(el.dataset.delivery==='meter');refreshControls()};
  for(const el of all('[data-stadium]'))el.onclick=()=>{
    const key=el.dataset.stadium;
    stadium[key]=!stadium[key];
    try{localStorage.setItem('baseball.'+key,stadium[key]?'on':'off')}catch{}
    setStadium(stadium.voice,stadium.crowd);
    refreshControls();
  };
};
refreshControls();

const statNumber=n=>Number.isFinite(n)?n:0;
const metrics=items=>'<div class="metrics">'+items.map(([n,label])=>'<div><b>'+statNumber(n)+'</b>'+label+'</div>').join('')+'</div>';
const matchStats=st=>metrics([[st.ab,'打數'],[st.h,'安打'],[st.rbi,'打點'],[st.r,'得分'],[st.sb,'盜壘成功'],[st.cs,'盜壘失敗'],[st.k,'被三振'],[st.pitches,'投球數'],[st.so,'奪三振'],[st.outs,'投球出局數'],[st.putouts,'刺殺'],[st.assists,'助殺']]);
$('#identity').onclick=()=>{
  if(!snapshot)return;
  const st=snapshot.stats[id];
  const traits=snapshot.traits;
  const features=traits?'<h3>球員能力</h3>'+metrics([[traits.run,'跑壘 m/s'],[traits.field,'守備 m/s'],[traits.reach,'接球半徑 m']])+
    '<p>按住接球鍵時可擴大接球範圍。打擊力道越高，瞄準容許誤差越小。</p>':'';
  const stamina=snapshot.pitcher===id&&snapshot.condition?'<h3>投手體力　'+snapshot.condition.energy+'%</h3><p>全力投球與快投消耗較多體力。低於 55% 後，球速與變化幅度會逐漸下降。</p>':'';
  show('PLAYER  /  '+pos,'本場表現',matchStats(st)+stamina+features+'<p>'+statusNote()+'</p>');
};
function book(){
  if(!snapshot)return;
  if(snapshot.phase==='over')return finish(snapshot);
  if(snapshot.practice){
    const d=snapshot.practice;
    show('BOX  /  TRAINING',DRILLS[d.kind],trainingBook(d)+reviewButton()+pitchList(history));
    enableReview();return;
  }
  show('BOX  /  SCORE','本場紀錄',boxscore(snapshot)+reviewButton()+gameLineups(snapshot,id)+
    '<h3>本打席球路</h3>'+pitchList(history)+
    '<h3>你的數據</h3>'+matchStats(snapshot.stats[id])+
    '<h3>最近攻防</h3>'+snapshot.log.map(s=>'<p>'+safe(s)+'</p>').join('')+'<p>'+statusNote()+'</p>');
  enableReview();
}
$('#board').onclick=book;
$('#board').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();book()}};
$('#retry').onclick=()=>location.reload();
function loadFailure(text){
  $('#load').hidden=false;
  $('#load b').textContent=text;
  $('#retry').hidden=false;
}
$('#scene').addEventListener('webglcontextlost',()=>loadFailure('顯示裝置中斷，請重新載入球場'));

$('#how').onclick=()=>show('HOW TO PLAY','比賽指南',`
<h3>第一次玩</h3><p>點「入門先攻一局」，自動瞄準後按空白鍵或「揮棒」打出第一球。也可以按難度選單切換成標準或職業。也能到練習場選「開始打擊」練慢速正中直球。今天想和朋友比遠，試試今日十球。也可直接挑戰「再見滿貫」，一棒決勝。打完能複製挑戰連結。控球挑戰要先投球，等白圈縮進綠圈再按出手。</p>
<h3>球員生涯與球季</h3><p>完成比賽即可累積經驗、個人紀錄和球團經費，落敗或和局也有完賽獎勵。初始 1 級，八項能力均為 0。每升一級得 1 點，最高 99 級。球威、打擊力道和打擊框等能力在下一場單人或連線賽生效。到「球員生涯」選擇主守位和難度，到「球團賽季」選隊、升級設施、爭取冠軍。</p>
<h3>全服排行榜</h3><p>在賽後或「球員生涯 → 排行」查看打擊率、全壘打、打點、安打、球幣和完賽場次。按「公開成績」並同意後才會上榜，之後自動更新。按「圖卡」可邀朋友比同一項。撤下成績不會影響本機進度，換裝置或清除網站資料前請先撤下。</p>
<h3>球種商城與連動</h3><p>開局只有直球。到「球員生涯 → 商城」花 20,000 球幣學習球種，最高練至 10 級，每級增加初始位移的 5%。升級頁也可花 40,000 球幣購買 1 點技能點。每場完賽領取球幣與經驗，真人對戰額外依參與人數、對方等級加給。連動活動會核對同一瀏覽器裡的貓哥夢道館、四天王和貓哥群俠傳隊友，自動入帳。</p>
<h3>局數與續打</h3><p>可選 1、3、6、9 局。九局平手從第十局開始放跑者在二壘，最多打到十二局。點比分牌打開逐局得分和打席圖。單人比賽打開選單會暫停，每一球之後自動暫存。比賽結束才計算經驗。</p>
<h3>選一個守位，帶隊上場</h3><p>烈日橘隊先攻，港灣藍隊先守。單人可直接開打，或建立房間，按邀請複製連結。朋友開啟後先確認房號，再按進入房間。等候開賽時，先發名單會顯示兩隊球員。金色是你的守位，點任一隊的 AI 即可換位。已由玩家選擇的守位會鎖定。每隊最多 9 人，每半局 3 出局換邊。</p>
<h3>守備　W 跳接，S 撲球</h3><p>用方向鍵或左側搖桿移向橘圈，按住空白鍵擴大接球範圍。高球按 W 跳接，低球按 S 往移動方向撲球。站定時會朝球撲出，落地後需要時間起身。按 V 切換視角，點球員名牌查看本場數據。</p>
<h3>傳球　D 一壘、W 二壘、A 三壘、S 本壘</h3><p>持球後可跑去踩壘，或按對應鍵、點場上壘包標籤傳球。壘包按鈕下方的青綠線表示已有隊友補位。距離太遠時，按 E 傳給沒在守壘的二壘手或游擊手中繼。</p>
<h3>打擊　F 強振，空白鍵揮棒</h3><p>入門與標準難度有藍色菱形預告進壘位置。職業難度需自行判讀球路。移動滑鼠、按方向鍵或觸碰九宮格，讓黃圈套住菱形。觀察球路，按空白鍵、點擊畫面或按揮棒出手。按 F 可將力道調為 100%，降低力道則能放大命中範圍。</p>
<h3>短打　按住 C 配合方向鍵</h3><p>按住 C 或短打鈕，對準來球並保持到球碰棒。用方向鍵調整，往左點向三壘，往右點向一壘。手機用另一指瞄準。球到本壘前放開可收棒。兩好球後短打界外會三振。</p>
<h3>跑壘　W 進壘，S 退壘</h3><p>擊球後自動起跑。按 W 多跑一個壘包，按住連續推進，按 S 退回前一壘。被迫進壘時必須先踩壘。接近壘包時按 R 滑壘或 G 撲壘。深遠飛球可在原壘等待，按 W 預約接殺後起跑，S 取消。</p>
<h3>盜壘　W 起跑，S 取消或回壘</h3><p>下一壘空著時，投球前按 W 會在投手抬腿時起跑，等投手出手再按也能跑。提早離壘要小心牽制，按 G 可撲回壘包。輪到你再打時，可用 W、S 或盜壘鈕指揮代跑，方向鍵照常瞄準。</p>
<h3>捕手配球與投球</h3><p>只能用投手學過的球種，灰色鎖頭表示尚未學會。按 1 直球、2 曲球、3 變速球、4 滑球、5 伸卡球或 6 指叉球，調整力道，用方向鍵或點九宮格瞄準。捕手按空白鍵送暗號。投手按 Q 採用建議或自行選球，再按空白鍵投球。注意投球數與體力，全力投球會提早疲勞。按 V 可在投手與本壘視角切換。AI 投手會依暗號投球。</p>
<h3>牽制與阻殺</h3><p>壘上有人時，投手可按 F 切換快投，縮短抬腿，球速降低 5 km/h。抬腿前按 D 牽制一壘、W 二壘、A 三壘。跑者起跑後，捕手接球就能按壘包鍵阻殺。低球和變化球需要較長的換手時間。</p>
<h3>看懂判決與回顧</h3><p>上一球的白色小球會留在實際進壘點，旁邊列出球速和球種。擊球進場後還能查看擊球初速、仰角與距離。盜壘時可查看離壘距離和捕手傳到壘包的時間。主審和三位壘審會在場上判決，張開雙臂表示安全上壘，握拳表示出局。</p>
<h3>精采重播</h3><p>單人賽判決後按 R 或點比分牌選「精采重播」。左右鍵逐格檢查，也可拖曳、選機位或慢放。每場保留上一球與最多三段精采攻防。連線賽在賽後開放回看。</p>
<h3>留下你的好球</h3><p>回到選位前按 ☆ 珍藏，日後可到「球員生涯」的「紀錄」重看。單人完賽自動珍藏首安、首轟、第一次打點、盜壘成功與奪三振。按「存影片」會依所選機位和速度下載整段，切換頁面或轉動手機會中止錄製。支援格式依瀏覽器而定。</p>
<h3>聲音與聊天</h3><p>喇叭控制全部聲音，音符控制背景音樂。畫面與聲音設定裡可分別開關中文播報、球迷應援。按 Enter 傳送訊息。</p>
${pages?'<h3>連線方式</h3><p>單人賽切到背景會暫停。多人房用 PeerJS 配對，同一瀏覽器可開兩個分頁測試。跨裝置使用 WebRTC 直連，若連線逾時可改用其他網路。請只與信任的朋友分享房號。房主請保持分頁開啟，離開後房間會關閉。</p>':''}`);
try {
  sound=(localStorage.getItem('sport.sound')??localStorage.getItem('rr.sound'))!=='off';
  music=(localStorage.getItem('sport.music')??localStorage.getItem('baseball.music'))!=='off';
  for(const key of Object.keys(stadium))stadium[key]=localStorage.getItem('baseball.'+key)!=='off';
}catch{}
function mixer(){
  setSound(sound);setMusic(music);
  setStadium(stadium.voice,stadium.crowd);
  $('#audio').innerHTML=icon(sound?'sound':'off');
  $('#audio').setAttribute('aria-pressed',sound);
  $('#music').setAttribute('aria-pressed',music);
  $('#music').title=music?'關閉背景音樂':'開啟背景音樂';
}
mixer();
window.addEventListener('storage',event=>{
  if(event.key==='sport.music'){music=event.newValue!=='off';mixer()}
});
for(const type of ['pointerdown','keydown'])document.addEventListener(type,unlockAudio,true);
$('#audio').onclick=()=>{
  sound=!sound;
  try{localStorage.setItem('sport.sound',sound?'on':'off')}catch{}
  mixer();
  if(sound)unlockAudio();
  say(sound?'聲音開啟':'全部靜音');
};
$('#music').onclick=()=>{
  music=!music;
  try{localStorage.setItem('sport.music',music?'on':'off')}catch{}
  mixer();
  say(!music?'背景音樂關閉':sound?'背景音樂開啟':'音樂已開啟，按喇叭解除靜音');
};
document.addEventListener('click',e=>{if(sound&&e.target.closest('button'))playSound('tap')});
// Keep the same buttons across room broadcasts so keyboard focus survives a
// teammate joining. Only confirmed seats are highlighted, even on slow links.
const teamNames=['烈日橘隊','港灣藍隊'];
const lineupCells=[];
for(const p of labels){
  const row=document.createElement('div');
  row.className='position';
  row.innerHTML='<div class="role"><b>'+p+'</b><span>'+names[p][0]+'</span></div>';
  for(const t of [1,0]){
    const el=document.createElement('button');
    el.className=t?'harbor':'solar';
    el.dataset.slot=t+'-'+p;
    el.innerHTML='<span class="occupant"></span><span class="status"></span><i></i>';
    el.onclick=()=>pick(t,p);
    if(t)row.prepend(el);else row.append(el);
    lineupCells.push({el,t,p});
  }
  $('#positions').append(row);
}
function renderLineup(players){
  for(const {el,t,p} of lineupCells){
    const player=players.find(o=>o.team===t&&o.pos===p);
    const mine=player?.id===id;
    const host=player?.id===room.host;
    const role=host?'房主':'玩家';
    const status=mine?(host?'你・房主':'你'):role;
    const label=teamNames[t]+' '+names[p][0]+'　'+(player?
      (mine?'你，':'')+role+' '+player.name+'，已選取':'AI，可選擇');
    el.disabled=!!player;
    el.classList.toggle('mine',mine);
    el.setAttribute('aria-pressed',String(mine));
    el.setAttribute('aria-label',label);
    el.title=player?label+'　LV. '+(player.level||1):label;
    el.querySelector('.occupant').textContent=player?player.name:'AI';
    el.querySelector('.status').textContent=player?status:'';
    el.querySelector('i').innerHTML=icon(mine?'check':player?'lock':'plus');
  }
  $('#blueCount').textContent=players.filter(p=>p.team===1).length+' / 9';
  $('#orangeCount').textContent=players.filter(p=>p.team===0).length+' / 9';
  if(modal.open&&$('#roster'))renderMembers();
}
function renderSeats(){
  document.body.classList.toggle('orange',team===0);
  const r=room?.players||[];
  const waiting=!!room&&!room.solo&&!room.started;
  $('#lobby').classList.toggle('waiting',waiting);
  $('#lineup').hidden=!waiting;
  $('#seats').hidden=waiting;
  $('.topline b').textContent=waiting?'我的守位':'選擇守位';
  if(waiting)renderLineup(r);
  for(const p of labels){
    const occupant=r.find(o=>o.team===team&&o.pos===p&&o.id!==id);
    const el=$('#seat-'+p);
    el.className='seat'+(p===pos?' picked':'')+(occupant?' is-human':'');
    el.disabled=!!occupant;
    el.setAttribute('aria-pressed',String(p===pos));
    el.querySelector('span').textContent=occupant?occupant.name.slice(0,4):names[p][0];
  }
  $('#soloLevel').hidden=!!room||busy;
  $('#people').hidden=!room&&!busy;
  $('#people').textContent=busy?'連線中…':room?r.length+' / 18 人':'單人對戰';
  $('#people').classList.remove('off');
  $('#short').textContent=pos;$('#posName').textContent=names[pos][0];$('#english').textContent=names[pos][1];
  all('[data-team]').forEach(el=>{
    const active=+el.dataset.team===team;
    el.classList.toggle('on',active);el.setAttribute('aria-pressed',String(active));
    el.disabled=!active&&r.filter(p=>p.team===+el.dataset.team).length===labels.length;
  });
  const host=room?.host===id;
  $('#setup').hidden=!!room&&!host;
  $('#roomInfo').hidden=!room;
  $('#multi').hidden=!!room;
  $('#careerDock').hidden=!!room||busy;
  $('#roomKey').textContent=room?.code||'';
  $('#start').disabled=busy||!!room&&!host;
  $('#start b').textContent=!room?'快速開打':host?'開始比賽':'等候房主開賽';
  $('#fill').innerHTML=icon('bot')+(room?(pages?'房主請保持分頁開啟，空位由 AI 補上':'分享房號邀請隊友，空位由 AI 補上'):'空缺守位由 AI 自動補上');
  field.choose(team,pos);
}
function pick(t,p){
  if(room?.players.some(o=>o.team===t&&o.pos===p&&o.id!==id))return;
  if(room)send({type:'seat',team:t,pos:p,name:playerName()});
  else {team=t;pos=p;renderSeats();}
}
for(const p of labels){
  const b=document.createElement('button');b.id='seat-'+p;
  b.innerHTML='<small>'+p+'</small><span></span>';b.className='seat';b.onclick=()=>pick(team,p);
  $('#seats').append(b);
}
all('[data-team]').forEach(el=>el.onclick=()=>{
  const t=+el.dataset.team;
  const available=[pos,...labels].find(k=>!room?.players.some(p=>p.team===t&&p.id!==id&&p.pos===k));
  if(available)pick(t,available);else say('這一隊已滿');
});
function setLength(n){
  innings=n;
  $('#setup b').textContent='完賽 +'+completionXP[n]+' XP';
  $('#setup b').title='另得至少 '+completionCoins[n]+' 球幣';
  all('[data-inn]').forEach(e=>{
    e.classList.toggle('on',+e.dataset.inn===n);
    e.setAttribute('aria-pressed',String(+e.dataset.inn===n));
  });
}
setLength(innings);
all('[data-inn]').forEach(el=>el.onclick=()=>setLength(+el.dataset.inn));
nickname.onchange=()=>{
  nickname.value=cleanName(playerName())||'小海';
  try{storage.setItem('sunportName',playerName())}catch{}
  career.update(c=>{c.name=nickname.value});
  if(room)pick(team,pos)
};
const ranks=leaderboard({store:career,storage});
const clubhouse=careerPanel({store:career,ranks,inform:say,slots,storage,library,showClip:films.open,roles:names,portrait:field.careerPortrait,getLength:()=>innings,setLength,
  profileChanged:c=>{nickname.value=c.name;pick(team,c.position)},
  enter:game=>{
    setLength(game.innings);
    enter('solo',undefined,game)
  }});
window.addEventListener('storage',e=>{
  if(e.key===SAVE_KEY||e.key?.startsWith(CHECKPOINT)||e.key?.startsWith(DRILL_KEY)){
    career.refresh();
    if(!snapshot&&!room){clubhouse.drawDock();nickname.value=career.current.name;if(e.key===SAVE_KEY)clubhouse.externalUpdate()}
  }
});
function pending(value){
  busy=value;
  $('#soloLevel').hidden=!!room||busy;
  $('#people').hidden=!room&&!busy;
  $('#careerDock').hidden=!!room||busy;
  for(const el of all('#firstAtBat,#create,#join,#joinForm button'))el.disabled=value;
  $('#start').disabled=value||!!room&&room.host!==id;
  if(value){
    $('#people').textContent='連線中…';
    if($('#joinForm')&&modal.open)$('#error').textContent='正在連線…';
  }else if(!room)$('#people').textContent='單人對戰';
}
function restoreLocal(){
  if(!peer)return;
  peer.close();
  peer=null;
  ws=offline;
  ws.send('{"type":"hello"}');
  pending(false);
}
async function enter(type,code,custom){
  if(busy)return;
  if(type==='solo'||type==='start'&&room?.solo){
    career.refresh();
    const c=career.current;
    seasonKey=custom?.options?.seasonKey||null;
    const solo=custom??{name:playerName(),pos,team,innings,options:{...playerBuild(c),number:c.number,stance:c.stance,difficulty:c.difficulty}};
    send({type:'solo',...solo});
    return;
  }
  seasonKey=null;
  career.refresh();
  const build=playerBuild(career.current);
  if(!pages&&(type==='join'||type==='create')){
    pending(true);
    const active=peer=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');
    const expand=receiveFrames();
    active.onopen=()=>{if(active===peer)send({type,code,build,stream:streamVersion,team:type==='join'?undefined:team,pos,name:playerName(),innings})};
    active.onmessage=e=>{
      if(active!==peer)return;
      const msg=expand(JSON.parse(e.data));
      if(!msg)return;
      if(msg.type==='room'||msg.type==='error')pending(false);
      handle(msg);
      if(msg.type==='left'||msg.type==='error'&&!room)restoreLocal();
    };
    active.onclose=()=>{
      if(active!==peer)return;
      if(room){room=null;back()}
      restoreLocal();say('連線中斷，請重新加入房間');
    };
    return;
  }
  if(pages&&(type==='join'||type==='create')){
    pending(true);
    try{
      await import('./peerjs.min.js');
      const {peerGameSocket}=await import('./peer-game.js?v=sport12');
      peer=peerGameSocket();
      ws=peer;
      const active=peer;
      active.onmessage=e=>{
        if(active!==peer)return;
        const msg=JSON.parse(e.data);
        if(msg.type==='room'||msg.type==='error')pending(false);
        handle(msg);
        // Let the transport deliver its reason for leaving before closing it.
        if(msg.type==='left')queueMicrotask(()=>{if(peer===active)restoreLocal()});
        else if(msg.type==='error'&&!room)restoreLocal();
      };
    }catch(e){
      console.error(e);
      restoreLocal();
      pending(false);
      handle({type:'error',text:'多人連線載入失敗，可先選單人對戰'});
      return;
    }
  }
  send({type,code,build,team:type==='join'?undefined:team,pos,name:playerName(),innings});
}
function openDrills(){
  if(snapshot||room||busy)return;
  show('TRAINING　/　SUNPORT','練習場',drillMenu(storage,readChallenge(query)));
  bindDrills(beginPractice,openGrand);
}
function openGrand(){
  if(snapshot||room||busy)return;
  show('WALK-OFF　/　9TH','再見滿貫',grandIntro(storage,slamTarget(query)));
  const play=()=>{
    $('#grandFilm')?.pause();
    beginPractice({kind:'grand'});
  };
  $('#grandStart').onclick=play;
  bindChallenge({kind:'grand',day:datestring()});
  $('#watchGrand').onclick=()=>{
    show('REPLAY  /  17 SEC','九局下的最後一棒',
      '<div id="spotWrap"><video id="grandFilm" src="./grand.mp4" playsinline controls aria-label="貓哥野球實機滿貫挑戰"></video>'+
      '<div><button id="spotStart" class="primary">換我挑戰</button>'+
      '<a href="./grand.mp4" download="貓哥野球-再見滿貫.mp4">下載實戰短片</a></div></div>');
    const video=$('#grandFilm');
    video.muted=!sound;
    video.play().catch(()=>{});
    $('#spotStart').onclick=play;
    modal.addEventListener('close',()=>{
      video.pause();video.removeAttribute('src');video.load();
    },{once:true});
  };
}
function beginPractice(settings){
  if(!oldSelection)oldSelection={pos,team,innings};
  training=settings;
  race=null;
  if(settings.kind==='daily'){
    settings={...settings,day:datestring()};
    const target=readChallenge(query,settings.day);
    const best=dailyTrack(storage,settings.day).current;
    race=target&&!target.expired?{...target,label:'朋友'}:best?{...best,label:'最佳'}:null;
  }
  const pitch=settings.kind==='pitch';
  modal.close();
  career.refresh();
  const c=career.current;
  enter('solo',undefined,{name:playerName(),pos:pitch?'P':oldSelection.pos,team:pitch||settings.kind==='grand'?1:0,innings:settings.kind==='grand'?9:1,
    options:{...playerBuild(c),number:c.number,stance:c.stance,practice:settings}});
}
function endPractice(){
  if(oldSelection){
    pos=oldSelection.pos;team=oldSelection.team;setLength(oldSelection.innings);
    training=oldSelection=race=null;
  }
}
$('#trainNow').onclick=openDrills;
$('#grandNow').onclick=openGrand;
function selectLevel(level){
  career.update(c=>{c.difficulty=level});
  clubhouse.drawDock();modal.close();
}
function rookieGame(){
  if(room||busy)return;
  selectLevel('rookie');pick(0,pos);setLength(1);$('#start').click();
}
$('#firstAtBat').onclick=rookieGame;
function chooseLevel(){
  if(room||busy)return;
  const selected=career.current.difficulty;
  const levels=[
    ['rookie','入門','自動瞄準。挑好球，球到本壘前按揮棒。'],
    ['standard','標準','自己移動打擊框，藍色菱形提示進壘點。'],
    ['pro','職業','自行判讀球路，完賽基礎經驗增加 25%。']
  ];
  show('PLAY  /  SOLO','選擇單人難度',
    '<div class="levelMenu">'+levels.map(([key,name,copy])=>
      '<button data-level="'+key+'" aria-pressed="'+(key===selected)+'"><strong>'+name+'</strong><span>'+copy+'</span></button>'
    ).join('')+'</div><p>續打沿用開賽設定。連線對戰帶入個人能力及球種，雙方採標準難度。</p>'+
    '<button class="primary" id="rookieStart">入門先攻一局　·　完賽 +55 XP</button>');
  all('[data-level]').forEach(b=>b.onclick=()=>selectLevel(b.dataset.level));
  $('#rookieStart').onclick=rookieGame;
}
$('#soloLevel').onclick=$('#miniLevel').onclick=chooseLevel;
$('#start').onclick=()=>{
  if(room)return enter('start');
  const saved=slots.read(false);
  if(!saved)return enter('solo');
  show('RESUME','有一場未完的單人賽','<p>第 '+saved.game.inning+' 局'+(saved.game.batting?'下':'上')+'　'+saved.game.score.join(' – ')+'。開始新比賽將取代舊進度。</p><button id="resumeQuick" class="primary">繼續比賽</button><button id="newQuick" class="link">重新開打</button>');
  $('#resumeQuick').onclick=()=>{modal.close();clubhouse.launch(false,saved)};
  $('#newQuick').onclick=()=>{library.discard(saved.game);modal.close();enter('solo')};
};
$('#create').onclick=()=>enter('create');
$('#join').onclick=()=>{
  show('JOIN ROOM','加入房間','<form id="joinForm"><input placeholder="房間代碼" name="room" aria-label="房間代碼" maxlength="5" minlength="5" required autocomplete="off"><p id="error"></p><button class="primary">進入房間</button></form>');
  $('#joinForm input').focus();
  $('#joinForm').onsubmit=e=>{e.preventDefault();enter('join',$('#joinForm input').value.toUpperCase())};
};
$('#invite').onclick=async()=>{
  if(!room||room.solo||room.started)return;
  const link=new URL(location.pathname,location.origin);
  link.searchParams.set('room',room.code);
  const message='來貓哥野球一起打 '+room.innings+' 局！房號 '+room.code+'　'+link.href;
  try{
    await navigator.clipboard.writeText(message);
    say('已複製邀請連結，可貼給朋友');
  }catch{
    if(!room||room.started)return;
    show('INVITE','邀請朋友入場','<p>複製下方邀請，朋友開啟後可直接填入房號。請保持分頁開啟。</p><textarea id="roomLink" aria-label="房間邀請連結" readonly></textarea>');
    $('#roomLink').value=message;
    $('#roomLink').select();
  }
};
$('#copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(room.code);say('已複製房間代碼 '+room.code)}
  catch{say('房間代碼 '+room.code)}
};
function renderMembers(){
  $('#roster').replaceChildren();
  for(const p of room.players){
    const el=document.createElement('div');el.className='entry';
    el.textContent=teamNames[p.team]+'　'+names[p.pos][0]+'　LV. '+(p.level||1)+'　'+p.name+(p.id===id?'（你）':'')+(p.id===room.host?'（房主）':'');
    $('#roster').append(el);
  }
}
$('#members').onclick=()=>{
  show('ROSTER','房間成員','<p>真人對戰加成看實際人數與對手平均等級，輸贏都能領。本場自己和至少一位對手各須在 '+Math.ceil(innings/3)+' 個不同局數中參與投球、配球、打擊、跑壘或守備。</p><div id="roster"></div>');
  renderMembers();
};
$('#exitRoom').onclick=()=>send({type:'leave'});
$('#quit').onclick=()=>{
  if(!snapshot||!room)return;
  if(snapshot.phase==='over')return finish(snapshot);
  const solo=room.solo;
  const notice=snapshot.practice?'練習暫停。離開後會結束本輪，已儲存的比賽不受影響。':solo?'單人賽已暫停。續打會從上一球結束後開始，完賽才會發放經驗。':pages&&room.host===id?'你是房主。離開將結束所有人的比賽。':'離開後將由 AI 接替你的守位。';
  const saved=!snapshot.practice&&solo&&slots.read(snapshot.league)?.game.matchId===snapshot.matchId;
  show('BREAK  /  GAME',solo?'比賽暫停':'離開比賽？','<p>'+notice+'</p>'+
    (solo?'<button class="primary" id="resumeGame">繼續比賽</button><button id="viewBox" class="recap-button">'+(snapshot.practice?'本次特訓紀錄':'本場紀錄與逐局比分')+'</button>':'')+
    reviewButton()+(saved?'<button id="saveLeave" class="recap-button">暫存並離開</button>':'')+
    '<button class="'+(solo?'link':'primary')+'" id="leave">'+(snapshot.practice?'結束練習':solo?'放棄比賽':'離開比賽')+'</button>');
  enableReview();
  if(solo){
    $('#resumeGame').onclick=()=>modal.close();
    $('#viewBox').onclick=book;
    if(saved)$('#saveLeave').onclick=()=>send({type:'leave'});
  }
  $('#leave').onclick=()=>{
    if(solo&&!snapshot.practice){slots.clear(snapshot.league,snapshot.matchId);library.discard(snapshot)}
    send({type:'leave'});
  };
};
function finishDrill(g){
  const d=g.practice;
  const grand=d.kind==='grand';
  if(finishedKey!==g.matchId){
    award=grand?slamLine(storage,g):drillBest(storage,d.kind,d.day,d.score);
    if(d.kind==='daily')award.record=dailyTrack(storage,d.day,d);
    finishedKey=g.matchId;
  }
  const saved=slots.read(false);
  const title=grand?(d.last?.hr&&g.score[1]===4?'再見滿貫！':g.score[1]?'追回 '+g.score[1]+' 分':d.last?.message||'挑戰結束'):DRILLS[d.kind]+'完成';
  const report=grand?grandReport(g,award,slamTarget(query)):drillReport(d,award,d.kind==='daily'?race:null);
  show('REPORT  /  TRAINING',safe(title),report+reviewButton()+
    '<button class="primary" id="againDrill">'+(grand?'再挑戰一棒':'再練十球')+'</button>'+
    '<button class="recap-button" id="fromDrill">'+(saved?'繼續單人賽':'挑戰一局　·　完賽 +55 XP')+'</button>'+
    '<button id="home" class="link">回到選位</button>');
  enableReview();
  $('#againDrill').onclick=()=>beginPractice(training);
  if($('#sendChallenge'))bindChallenge(d);
  $('#fromDrill').onclick=()=>{
    modal.close();endPractice();
    if(saved)return clubhouse.launch(false,saved);
    team=d.kind==='pitch'?1:0;
    if(team===1)pos='P';
    setLength(1);enter('solo');
  };
  $('#home').onclick=()=>send({type:'leave'});
}
function finish(g){
  if(!room)return;
  if(g.practice)return finishDrill(g);
  if(finishedKey!==g.matchId){
    award=career.update(c=>completeGame(c,g,id,{key:g.matchId,seasonKey}));
    finishedKey=g.matchId;
    if(!room.solo&&award)send({type:'build',build:playerBuild(career.current)});
    if(room.solo){
      slots.clear(g.league,g.matchId);
      library.settle(g,award).then(saved=>{
        if(saved.length&&finishedKey===g.matchId&&$('#savedPlays')){
          $('#savedPlays').textContent='已自動珍藏　'+saved.flatMap(m=>m.stars).join('、')+'　·　在生涯紀錄重看';
        }
      }).catch(()=>{
        if(finishedKey===g.matchId&&$('#savedPlays'))$('#savedPlays').textContent='無法自動珍藏。可在重播下載影片，獎章和經驗不受影響。';
      });
    }
  }
  const host=room.host===id;
  const result=g.score[team]===g.score[1-team]?'平手':g.score[team]>g.score[1-team]?'你贏了！':'惜敗';
  show('FINAL  /  '+g.inning+' INNINGS',result,finalReport(g,id,award,career.temporary)+'<div id="savedPlays" role="status"></div>'+
    '<div class="result-actions"><button id="rankNow" class="recap-button">'+symbol('trophy')+' 全服排行榜</button>'+
    '<button id="scoreCard" class="recap-button">'+symbol('shield')+' 儲存賽果圖卡</button>'+reviewButton()+
    (room.solo&&award?'<button id="shopNow" class="recap-button">球種商城 <small>'+career.current.coins.toLocaleString('en-US')+' 球幣</small></button>':'')+
    (room.solo&&award?.after.points?'<button id="upgradeNow" class="recap-button">分配 '+award.after.points+' 點技能</button>':'')+'</div>'+
    (host?'<button class="primary" id="replay">'+(g.league?'返回球季':'再打一場')+'</button>':'<p>等待房主決定下一場</p>')+
    '<button id="home" class="link">回到選位</button>');
  enableReview();
  $('#rankNow').onclick=()=>clubhouse.open('ranks',true);
  $('#scoreCard').onclick=()=>scoreCard(g,id,award);
  if($('#shopNow'))$('#shopNow').onclick=()=>{returnTab='shop';send({type:'leave'})};
  if($('#upgradeNow'))$('#upgradeNow').onclick=()=>{returnTab='training';send({type:'leave'})};
  if(host)$('#replay').onclick=()=>{
    modal.close();
    if(g.league){returnTab='league';send({type:'leave'})}
    else enter('start');
  };
  $('#home').onclick=()=>send({type:host&&!room.solo?'lobby':'leave'});
}
function back(){
  clubhouse.closeResult();
  films.clear();modal.close();endPractice();snapshot=null;reset();$('#toast').hidden=true;
  soloPause=false;field.setPaused(false);
  $('#lobby').hidden=false;$('#hud').hidden=$('#quit').hidden=true;
  renderSeats();field.frame(null);
  clubhouse.drawDock();
  if(returnTab){clubhouse.open(returnTab);returnTab=null}
}
function handle(m){
  if(m.type==='hello'){
    id=m.id;
    if(!ready){
      renderSeats();
      try{field.init(m.positions);ready=true}
      catch(e){console.error(e);loadFailure('球場載入失敗，請確認 WebGL 2 已啟用');return;}
      $('#load').hidden=true;
      if(clubhouse.initial)say('連動獎勵　+'+clubhouse.initial.toLocaleString('en-US')+' 球幣');
      if(/^[A-HJ-NP-Z2-9]{5}$/.test(invitation)){
        $('#join').click();
        $('#joinForm input').value=invitation;
        $('#joinForm button').focus();
      }else if(challenge||query.get('play')==='daily')openDrills();
      else if(query.get('play')==='grand')openGrand();
      else if(query.get('play')==='bat')chooseLevel();
      else if(['ranks','rankings','leaderboard'].includes(query.get('play')))clubhouse.open('ranks');
      else if(query.get('play')==='events')clubhouse.open('events');
      else if(query.get('play')==='shop')clubhouse.open('shop');
    }else renderSeats();
  }else if(m.type==='error'){
    if($('#error')&&modal.open)$('#error').textContent=m.text;
    else say(m.text);
  }else if(m.type==='left'){if(!room&&!snapshot)return;room=null;back();}
  else if(m.type==='room'){
    room=m;
    const p=m.players.find(p=>p.id===id);
    if(!p)return;
    team=p.team;pos=p.pos;
    if(m.innings&&m.started)setLength(m.innings);
    if(!m.started){
      if(snapshot)back();
      if($('#joinForm'))modal.close();
      renderSeats();
    }else if(snapshot?.phase==='over'&&room.host===id)finish(snapshot);
  }else if(m.type==='frame'){
    const g=m.s;
    if(!snapshot||snapshot.phase==='over'&&g.phase!=='over'){
      clubhouse.closeResult();films.clear();
      history=g.recent?.slice(-9)||[];lastPitchNumber=-1;pace=false;soloPause=false;field.setPaused(false);
      $('#tempo').setAttribute('aria-pressed','false');$('#tempo').textContent='隊友打擊 ×1';
      modal.close();reset();$('#lobby').hidden=true;$('#hud').hidden=$('#quit').hidden=false;
    }
    if(!g.practice&&g.phase==='ready'&&snapshot?.phase!=='ready'&&!g.recent&&g.strikes===0&&g.balls===0)history=[];
    if(g.phase==='result'&&g.pitch&&lastPitchNumber!==g.sequence){
      lastPitchNumber=g.sequence;
      history.push({type:g.pitch.type,aim:g.pitch.aim,speed:g.pitch.speed,swung:g.swung||g.bunted,message:g.message});
      if(history.length>9)history.shift();
    }
    films.record(g);
    library.observe(g,id,career.current.badges,films.latest);
    $('#instant').hidden=!(room?.solo&&g.phase==='result'&&films.available);
    field.frame(g,id);
    paint(g,id,race);
    $('#tempo').hidden=!(room?.solo&&g.league&&$('#hud').dataset.mode==='watch');
    snapshot=g;if(g.phase==='over')finish(g);
  }else if(m.type==='chat'){
    const item=document.createElement('div');item.textContent=(m.teamOnly?'隊伍 · ':'')+m.name+'　'+m.text;
    $('#chatLog').append(item);setTimeout(()=>item.remove(),6000);
  }
}
function connect(){
  // A solo game can pause and resume on either deployment. Room creation
  // selects the WebSocket host in development and a WebRTC host on Pages.
  offline=ws=localGameSocket(slots);
  offline.onframe=message=>{if(ws===offline)handle(message)};
  offline.onmessage=e=>{if(ws===offline)handle(JSON.parse(e.data))};
}
window.addEventListener('keydown',e=>{
  if(films.active)return;
  if(e.code==='KeyR'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&room?.solo&&snapshot?.phase==='result'&&!modal.open&&$('#say').hidden){
    e.preventDefault();films.open();return;
  }
  if(e.key==='Escape'&&snapshot&&!modal.open&&$('#say').hidden&&!e.defaultPrevented){
    e.preventDefault();$('#quit').click()
  }
});
installGame(send,say,names);
connect();
