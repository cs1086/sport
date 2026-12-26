import {GAME_LEVEL,PITCH_PRICE,BREAKING_PRICE,POINT_PRICE,POINTS_FOR_SALE,spendable} from './economy.mjs?v=sport52';
import * as field from './ballpark.js?v=sport52';
import {cancelInput,installGame, paint,reset,twoStep,setTwoStep} from './match.js?v=sport52';
import {unlockAudio,setSound,setMusic,setStadium,setAnnouncer,meetAnnouncer,playSound} from './audio.js?v=sport52';
import { isVenue, venue, VENUES } from './venues.mjs?v=sport52';
import { ANNOUNCERS, ANNOUNCER_KEY, isAnnouncer } from './announcers.js?v=sport52';
import { bindVenue, markVenue, preloadPictures, venueSheet } from './venue-ui.js?v=sport52';
import { DRILLS, DRILL_KEY, dailyTrack, drillBest, readChallenge } from './drills.mjs?v=sport52';
import { drillMenu,bindDrills,trainingBook,drillReport,bindChallenge } from './practice-ui.js?v=sport52';
import { completionCoins, playerBuild, careerStore, completeGame, completionXP, datestring, CLUBS, cleanName, SAVE_KEY, CHECKPOINT } from './career.mjs?v=sport52';
import { careerPanel, safe, download, symbol } from './career-ui.js?v=sport52';
import {leaderboard} from './rankings.js?v=sport52';
import { boxscore, gameLineups, pitchList, finalReport, scoreCard } from './recap.js?v=sport52';
import { receiveFrames, streamVersion } from './stream.js?v=sport52';
import { installReplay } from './replay.js?v=sport52';
import { createHighlights } from './highlights.js?v=sport52';
import { gameSlots } from './season-game.mjs?v=sport52';
import { localGameSocket } from './local-game.js?v=sport52';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const icons={
 tools:'M4 12h.08M12 12h.08M20 12h.08 M4 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2 M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2 M20 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2',
 music:'M9 18V6l12-3v12 M9 10l12-3 M9 18a3 3 0 1 0-6 0 3 3 0 0 0 6 0 M21 15a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
 moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
 sound:'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 5q7 7 0 14',
 off:'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 2.82q-1 .35-1 2 M12 17h.01',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
 person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2Z',
 pen:'M3 17 17 3q1-1 2 0l2 2q1 1 0 2L7 21l-5 1z M15 5l4 4',
 plus:'M12 5v14M5 12h14',
 roof:'M2 14Q12 1 22 14ZM4 14v6h16v-6M8 9.5l4 4.5 4-4.500M12 14v6',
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
// 訪客沒有登入，見 scripts/login-gate.mjs：可以打球、練習和連線，不記經驗、球幣、紀錄和排行榜。
const visitor='guest' in document.documentElement.dataset;
// While the lobby waits, `busy` holds the words it shows.
const CONNECTING='連線中…',DRESSING='造型準備中…';
let offline,peer,busy='';
let ws,id,room,team=1,pos='SS',innings=3,ready=false,sound=true,music=true,snapshot=null,timer;
const stadium={voice:true,umpire:true,crowd:true};
let announcer='hai';
let storage,initialName,renamed;
try{
  storage=window.localStorage;
  // 在商城改名後，生涯才跟著換名字。其他球類留下的暱稱只給第一次來的新球員。
  renamed=cleanName(storage.getItem('sport.renamed.baseball')||'');
  initialName=renamed||storage.getItem('sunportName')||storage.getItem('sport.nickname');
}catch{}
const career=careerStore(storage,initialName);
if(renamed){
  if(renamed!==career.current.name)career.update(c=>{c.name=renamed});
  try{storage.removeItem('sport.renamed.baseball')}catch{}
}
nickname.value=career.current.name;
const shareName=()=>{try{storage.setItem('sunportName',nickname.value);storage.setItem('sport.nickname',nickname.value)}catch{}};
let seasonKey=null,award=null,history=[],lastPitchNumber=-1,pace=false,soloPause=false;
let finishedKey=null,returnTab=null;
const waiting=[];                    // states the picture has not reached yet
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
// 賽後貓幣與角色小卡來自大廳共用的商城模組，只有從貓哥體育開啟時才載入。
const platform=!!document.querySelector('link[href*=home-link]');
const closet=platform?import('../closet/reward.js?v=9').catch(()=>null):Promise.resolve(null);
// The login gate lets the game start after 2.5s. The portrait must still
// wait for the original sync, including a delayed change of wardrobe.
const syncLink=document.querySelector('link[rel="modulepreload"][href*="/login/sync.js"]');
const profile=syncLink?import(syncLink.href).then(m=>m.initial).catch(()=>false):Promise.resolve(true);
field.watchPortrait(platform);
let shop=null;
const myLook=()=>shop?.look();
// 商城買的造型穿上場：3D 紙娃娃和上場動畫，載入前先用原本的球員。
const wardrobe=platform?Promise.all([import('../closet/avatar.js?v=8'),import('../closet/entrance.js?v=8'),import('../closet/wardrobe.js?v=8')]).catch(()=>null):Promise.resolve(null);
let staging=null,stage=null;
const dressUp=()=>field.dressPlayers({
  me:shop?{look:shop.look(),name:playerName(),number:career.current.number}:null,
  guests:new Map((room?.players||[]).filter(p=>p.id!==id&&p.look).map(p=>[p.id,{look:p.look}]))
});
const opening=()=>staging?staging.entranceMode():undefined;
// Settles with the work or when time is up, whichever comes first.
const soon=(work,ms)=>Promise.race([work,new Promise(done=>setTimeout(done,ms))]).catch(()=>{});
// Downloads come in the order they are missed: the player's own outfit, then
// the turf and the crowd, then the other thirty-six players. `asked` settles
// as soon as the outfit is on its way.
let outfit=null;
const asked=Promise.all([closet,wardrobe]).then(([m,parts])=>{
  if(!m||!parts){
    if(platform)field.portraitFailed();
    return;
  }
  const [avatar,entrance,goods]=parts;
  staging=entrance;
  stage=entrance.createStage(()=>send({type:'input',act:'skip'}));
  field.dressPlayers({module:{createAvatar:avatar.createAvatar,prepare:avatar.prepare,isReady:avatar.isReady,kit:avatar.kit,printed:avatar.printed,stage:avatar.stage,shot:entrance.shot,themes:goods.THEMES}});
  dressUp();
  m.subscribe(dressUp);
  profile.then(ok=>{
    if(!ok&&!storage?.getItem('sport.closet'))return field.portraitFailed();
    field.profileReady();
  }).catch(field.portraitFailed);
  outfit=avatar.prepare(m.look()).catch(()=>{});
  outfit.then(()=>import('../closet/squad.js?v=8')).then(field.dressClubs).catch(()=>{});
}).catch(field.portraitFailed);
// A walk-up shows off the outfit, so the first match waits for it. `warming`
// is null once there is nothing to wait for, also after a failed download.
let warming=asked.then(()=>outfit).finally(()=>{warming=null});
const walkOff=()=>{try{return storage.getItem('sport.entrance')==='off'}catch{return false}};
// Only for a match started right after the page opens. After four seconds the
// club model plays the part, and nobody waits a second time.
async function changeKit(){
  pending(DRESSING);
  field.leaveLobby(true);
  await soon(warming,4000);
  warming=null;
  pending('');
  // By then the match is on. If it could not open, the lobby card catches up.
  setTimeout(()=>field.leaveLobby(false),1000);
}
// 上場時蓋掉計分板和按鈕，報上名字和身上最貴的行頭。
function introduce(g){
  const cue=g.phase==='ready'&&g.entrance?.find(e=>g.elapsed<e.to);
  const show=!!cue&&!!stage&&!films.active;
  document.body.classList.toggle('on-stage',show);
  if(!show)return stage?.hide();
  const mine=cue.ids.includes(id),lead=g.players.find(p=>p.id===(mine?id:cue.ids[0]));
  const look=mine?myLook():room?.players.find(p=>p.id===lead.id)?.look;
  stage.show({key:g.matchId+g.turn+cue.kind,look,name:lead.name,watching:!mine,brief:cue.again,
    title:cue.kind==='bat'?'上場打擊':'上場守備　'+names[lead.pos][0]});
}
// 角色小卡：頭像和貓幣，點了進商城；比賽中隱藏。連線房間會互相看到稱號。
closet.then(m=>{
  if(!m)return;
  shop=m;
  if(room&&!room.started)renderSeats();
  const chip=document.createElement('span');
  chip.className='me';
  document.querySelector('nav').prepend(chip);
  m.mountChip(chip,{compact:true});
});
const playerName=()=>nickname.value.trim()||'小海';
const say=text=>{clearTimeout(timer);$('#toast').hidden=false;$('#toast').textContent=text;timer=setTimeout(()=>$('#toast').hidden=true,2600)};
function send(m){
  if(ws?.readyState===1)ws.send(JSON.stringify(m));
  else say('連線中，請稍候');
}
const slots=visitor?{read:()=>null,save(){},clear(){}}:gameSlots(storage,say);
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
  delete modal.dataset.result;
  $('#content').innerHTML='<div class="eyebrow">'+k+'</div><h2>'+title+'</h2>'+body;
  if(!modal.open)modal.showModal();
};
$('.close').onclick=()=>modal.close();
modal.addEventListener('close',()=>{if(!modal.open&&!films.active)pauseSolo(false)});
modal.addEventListener('click',e=>{if(e.target===modal)modal.close()});
// Both ends validate the current ready window. Solo time stops in the
// sheet. In a room the pitcher can still begin the delivery at the deadline.
function askForWalk(){
  if(modal.open||films.active||!$('#say').hidden||!snapshot?.walkToken)return;
  const g=snapshot,token=g.walkToken,batter=g.players.find(p=>p.id===g.batter);
  const next=g.bases.map(Boolean);
  const empty=next.indexOf(false),loaded=empty<0;
  if(!loaded)next[empty]=true;
  const endsGame=loaded&&g.batting===1&&g.inning>=g.innings&&g.score[1]===g.score[0];
  const result=endsGame?'對手將擠回再見分，這場比賽會結束。':
    loaded?'滿壘敬遠，對手將得 1 分。':
    empty===2?'一、二壘跑者各進一壘，形成滿壘。':
    empty===1?'一壘跑者推進二壘。':'打者直接上到一壘。';
  const diamond=(bases,title)=>{
    const occupied=bases.map((v,i)=>v?['一壘','二壘','三壘'][i]:'').filter(Boolean);
    return '<div class="walk-bases" aria-label="'+title+'，'+(occupied.length?occupied.join('、')+'有人':'壘上無人')+'">'+
      '<span aria-hidden="true">'+bases.map(v=>'<i class="'+(v?'on':'')+'"></i>').join('')+'<i></i></span><small>'+title+'</small></div>';
  };
  show('INTENTIONAL WALK','申告敬遠',
    '<div id="walkDecision"'+(loaded?' class="costs-run"':'')+'>'+
      '<div class="walk-batter"><div><small>打者</small><strong>'+safe(batter.name)+'</strong></div>'+
      '<span>'+g.balls+' 壞　'+g.strikes+' 好　'+g.outs+' 出局</span></div>'+
      '<div class="walk-map">'+diamond(g.bases,'目前')+symbol('next')+diamond(next,'敬遠後')+'</div>'+
      '<p id="walkOutcome">'+result+'</p>'+
      '<p id="walkClock"></p>'+
      '<div class="walk-buttons"><button id="cancelWalk">取消</button>'+
      '<button id="confirmWalk" class="primary" aria-describedby="walkOutcome">確認敬遠</button></div></div>');
  $('#walkDecision').dataset.turn=token;
  walkClock(g);
  $('#cancelWalk').onclick=()=>modal.close();
  $('#confirmWalk').onclick=()=>{
    if(!modal.open||snapshot?.walkToken!==token)return;
    $('#confirmWalk').disabled=true;
    modal.close();
    pauseSolo(false);
    send({type:'input',act:'intentionalWalk',walkToken:token});
  };
  $('#confirmWalk').focus({preventScroll:true});
}
function walkClock(g){
  if(!modal.open)return;
  const panel=$('#walkDecision');
  if(!panel)return;
  if(g.walkToken!==panel.dataset.turn){
    modal.close();
    if(g.winding||g.phase==='pitch')say('已開始投球，敬遠已取消');
    return;
  }
  const left=Math.ceil(g.duration-g.elapsed-g.windup);
  const label='不用投球，記一次保送。'+(room?.solo?'':'連線中，還有 '+left+' 秒。');
  if($('#walkClock').textContent!==label)$('#walkClock').textContent=label;
}
$('#intentionalWalk').onclick=askForWalk;
const periods={day:'日場',sunset:'夕照',night:'夜場'};
const settings={high:'高畫質',lite:'流暢'};
const timeLabel={day:'日場　・　晴朗',sunset:'夕照　・　日落',night:'夜場　・　燈光'};
function refreshControls(){
  const here=VENUES[venue()],roofed=!!here.indoors;
  $('#parkName').firstChild.data=here.name;
  $('#parkName small').textContent=here.english;
  $('#voiceName span').textContent=ANNOUNCERS[announcer].name;
  $('#onAir').setAttribute('aria-label','球場 '+here.name+'，主播 '+ANNOUNCERS[announcer].name+'，點選更換');
  $('#scene').setAttribute('aria-label',here.name);
  // Nobody can see the weather from under a roof.
  $('#weather').textContent=roofed?'室內　・　恆溫':timeLabel[field.timeOfDay];
  $('#weather').disabled=roofed;
  $('#location span[data-icon]').innerHTML=icon(roofed?'roof':field.timeOfDay==='night'?'moon':'sun');
  if($('#changeVenue'))$('#changeVenue').innerHTML=here.name+'　・　主播 '+ANNOUNCERS[announcer].name;
  markVenue(venue(),announcer);
  for(const el of all('[data-time],[data-quality],[data-stadium]')){
    const current=el.dataset.stadium?stadium[el.dataset.stadium]:
      el.dataset.time?el.dataset.time===field.timeOfDay:el.dataset.quality===field.quality;
    el.classList.toggle('on',current);
    el.setAttribute('aria-pressed',String(current));
  }
  for(const el of all('[data-throwing]')){
    const active=el.dataset.throwing===(twoStep?'meter':'direct');
    el.classList.toggle('on',active);
    el.setAttribute('aria-pressed',active);
  }
  for(const el of all('[data-runner]')){
    const active=(el.dataset.runner==='on')===field.runnerView;
    el.classList.toggle('on',active);
    el.setAttribute('aria-pressed',active);
  }
  for(const el of all('[data-entrance]')){
    const active=el.dataset.entrance===staging?.entranceMode();
    el.classList.toggle('on',active);
    el.setAttribute('aria-pressed',active);
  }
  document.documentElement.dataset.period=roofed?'dome':field.timeOfDay;
}
function changeView(time,quality){
  field.setVisuals(time,quality);
  refreshControls();
}
$('#weather').onclick=()=>{
  const times=Object.keys(periods);
  changeView(times[(times.indexOf(field.timeOfDay)+1)%times.length],field.quality);
};
// Rooms play in the host's park. Everybody keeps an announcer of their own.
const inRoom=()=>!!room&&!room.solo;
function openVenue(){
  const guest=inRoom()&&room.host!==id;
  show('BALLPARK  /  ON AIR','球場與主播',venueSheet({
    locked:guest?'這個房間的球場由房主決定。離開房間後會換回你選的球場。':inRoom()&&room.started?'連線比賽開打後不能換球場。':''}));
  bindVenue({
    pickPark(choice){
      field.setVenue(choice);
      if(inRoom())send({type:'venue',venue:choice});
      refreshControls();
    },
    pickVoice(choice){
      announcer=choice;
      try{localStorage.setItem(ANNOUNCER_KEY,choice)}catch{}
      if(!stadium.voice){
        stadium.voice=true;
        try{localStorage.setItem('baseball.voice','on')}catch{}
        setStadium(stadium.voice,stadium.crowd,stadium.umpire);
      }
      refreshControls();
      return meetAnnouncer(choice);
    },
    note:(choice,seconds)=>!sound?'目前已靜音，按喇叭開啟聲音就能試聽。':
      !choice?'點一下主播，聽他打招呼。比賽中也能換人。':
      seconds?ANNOUNCERS[choice].note+'。':'這次聲音沒有載入成功，請檢查網路後再點一次。',
  });
  refreshControls();
}
$('#onAir').onclick=openVenue;
const moreTools=$('#moreTools');
const expandTools=open=>moreTools.setAttribute('aria-expanded',String(open));
const toolsOpen=()=>moreTools.getAttribute('aria-expanded')==='true';
moreTools.onclick=()=>expandTools(!toolsOpen());
$('#toolOptions').addEventListener('click',()=>expandTools(false));
window.addEventListener('pointerdown',event=>{
  if(toolsOpen()&&!event.target.closest('nav'))expandTools(false);
},true);
$('nav').addEventListener('focusout',event=>{
  if(event.relatedTarget&&!event.relatedTarget.closest('nav'))expandTools(false);
});
$('#visuals').onclick=()=>{
  const choices=(type,map)=>'<div class="choices">'+Object.entries(map).map(([id,name])=>
    '<button data-'+type+'="'+id+'">'+name+'</button>').join('')+'</div>';
  show('BROADCAST  /  SETTINGS','畫面與聲音設定',
    '<h3>球場與主播</h3><button id="changeVenue" class="recap-button"></button>'+
    '<h3>球場時段</h3>'+(VENUES[venue()].indoors?'<p>大巨蛋在室內，全天開燈。換到港灣球場就能選日場、夕照或夜場。</p>':choices('time',periods))+
    '<h3>畫質</h3>'+choices('quality',settings)+
    '<p>高畫質提供即時陰影。流暢模式降低解析度並保留球路和落點提示。</p>'+
    '<h3>跑者小視窗</h3>'+choices('runner',{on:'開',off:'關'})+
    '<p>球打進場內後，跑者離開主畫面或太小時，在小地圖下方另外顯示。守備時顯示對方跑者。</p>'+
    '<h3>守備傳球方式</h3>'+choices('throwing',{meter:'傳球讀條',direct:'直接傳球'})+
    '<p>傳球讀條和投球一樣：選壘包後讀條就開始跑，往上時按第一下定力道，不按就是全力；折返進黃色區時按第二下出手。力道越大球越快，準的範圍越窄。太早會傳高，太晚會傳低，差太多就是暴傳。直接傳球由球員自己出手，偶爾會傳偏。</p>'+
    (staging?'<h3>上場動畫</h3>'+choices('entrance',staging.MODES)+
    '<p>輪到你打擊或守備時走上場，亮出商城買的造型。點畫面可跳過。單人賽改了馬上生效，連線賽由房主決定，下一場生效。</p>':'')+
    '<h3>球場聲音</h3>'+choices('stadium',{voice:'中文播報',umpire:'英文裁判',crowd:'球迷應援'})+
    '<p>點按可分別開關。'+(sound?'':'目前已靜音，按喇叭開啟聲音。')+'設定會儲存在此瀏覽器。'+(snapshot?statusNote():'')+'</p>');
  refreshControls();
  $('#changeVenue').onclick=openVenue;
  for(const el of all('[data-time],[data-quality]'))el.onclick=()=>changeView(el.dataset.time||field.timeOfDay,el.dataset.quality||field.quality);
  for(const el of all('[data-entrance]'))el.onclick=()=>{
    staging.setEntranceMode(el.dataset.entrance);
    if(room?.solo)send({type:'entrances',mode:opening()});
    refreshControls();
  };
  for(const el of all('[data-runner]'))el.onclick=()=>{field.setRunnerView(el.dataset.runner==='on');refreshControls()};
  for(const el of all('[data-throwing]'))el.onclick=()=>{setTwoStep(el.dataset.throwing==='meter');refreshControls()};
  for(const el of all('[data-stadium]'))el.onclick=()=>{
    const key=el.dataset.stadium;
    stadium[key]=!stadium[key];
    try{
      localStorage.setItem('baseball.'+key,stadium[key]?'on':'off');
      if(key==='voice')localStorage.setItem('baseball.umpire',stadium.umpire?'on':'off');
    }catch{}
    setStadium(stadium.voice,stadium.crowd,stadium.umpire);
    refreshControls();
  };
};
refreshControls();

const statNumber=n=>Number.isFinite(n)?n:0;
const metrics=items=>'<div class="metrics">'+items.map(([n,label])=>'<div><b>'+statNumber(n)+'</b>'+label+'</div>').join('')+'</div>';
const matchStats=st=>metrics([[st.ab,'打數'],[st.h,'安打'],[st.rbi,'打點'],[st.r,'得分'],[st.bb,'四壞球'],[st.ibb,'其中敬遠'],[st.hbp,'觸身球'],[st.sb,'盜壘成功'],[st.cs,'盜壘失敗'],[st.k,'被三振'],[st.pitches,'投球數'],[st.so,'奪三振'],[st.outs,'投球出局數'],[st.bbAllowed,'投出保送'],[st.ibbAllowed,'投出敬遠'],[st.putouts,'刺殺'],[st.assists,'助殺']]);
$('#identity').onclick=()=>{
  if(!snapshot)return;
  const st=snapshot.stats[id];
  const traits=snapshot.traits;
  const features=traits?'<h3>球員能力</h3>'+metrics([[traits.run,'跑壘 m/s'],[traits.field,'守備 m/s'],[traits.reach,'接球半徑 m']])+
    '<p>按住接球鍵時可擴大接球範圍。打擊力道越高，瞄準容許誤差越小。能力在「球員生涯 → 升級」分配，下一場生效。</p>':'';
  const stamina=snapshot.pitcher===id&&snapshot.condition?'<h3>投手體力　'+snapshot.condition.energy+'%</h3><p>力道越大越耗體力，快投再多一點。體力越低，控球讀條跑得越快；低於 60% 後，球速最多會掉 12%，位移也會變小。</p>':'';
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

$('#how').onclick=()=>show('HOW TO PLAY','比賽指南',`${visitor?'<p>訪客模式不計經驗、球幣和排行榜。登入後才有球員生涯、球季和商店。</p>':''}
<h3>第一次玩</h3><p>封測採最簡單的入門規則。打擊時把黃圈移到藍色落點上，罩住就會自動瞄準，再抓時機揮棒。選擇球隊和守位，按「封測開打」。想先打擊就選烈日橘隊。也能到練習場選「開始打擊」練慢速正中直球。今天想和朋友比遠，試試今日十球。打完能複製挑戰連結。控球挑戰按投球後，讀條往上跑時按第一下定力道，折返進綠黃區間時按第二下出手。</p>
<h3>球場與主播</h3><p>在大廳點球場名稱，可選港灣球場或大巨蛋，再從海叔、小晴、阿翔挑一位主播。兩座球場大小相同，球路和全壘打距離一樣，成績一起排名。單人賽中途也能到「畫面與聲音設定」更換。連線比賽使用房主的球場，主播各選各的。</p>
<h3>球員生涯與球季</h3><p>完成比賽即可累積經驗、個人紀錄和球團經費，落敗或和局也有完賽獎勵。每升一級得 1 點技能點，最高 99 級。到「球員生涯」選擇主守位，到「球團賽季」選隊、升級設施、爭取冠軍。</p>
<h3>五項能力與六種球路</h3><p>每項都從 1 級開始，最高 10 級，在「球員生涯 → 升級」分配，隨時可以取回重配，下一場生效。力量決定打擊力道、傳球和投球球速：1 級直球最快 130 km/h，全力打中也飛不到全壘打牆；10 級是 170 km/h。速度管跑壘、追球和跳多高。柔軟度讓瞄準圈和傳球的準區變大，撲球起身、落地站穩和接到球後出手都更快。投球體力決定能投多久，控球讓投球讀條的綠區變寬。球路等級越高位移越大，直球則是尾勁越強。單項上限會隨球員等級開放，Lv. 30 全部開放。電腦球員的總點數跟著你的等級走，兩隊相同。</p>
<h3>球場轉蛋與經驗水</h3><p>從「球員生涯 → 商城 → 球場轉蛋」查看完整機率。每抽花費 1,000 球幣，獎品自動入帳。500 球幣可直接買一瓶小經驗水，每瓶增加目前等級升級門檻的 1%。</p>
<h3>全服排行榜</h3><p>在賽後或「球員生涯 → 排行」查看打擊率、全壘打、打點、安打、球幣和完賽場次。封測成績與標準榜分開。完賽或取得球幣後，暱稱、球團、等級、本期打擊成績、完賽場次及本期球幣餘額會自動上榜。改版前已開始的比賽只記入個人生涯。請用遊戲暱稱。斷線時先留在本機，恢復連線後自動補傳。按「圖卡」可邀朋友比同一項。</p>
<h3>球種商城與連動</h3><p>封測期間六種球路都能用，尚未購買的暫借 1 級。到「球員生涯 → 商城」學習曲球、滑球各需 ${BREAKING_PRICE} 球幣，其他新球種各 ${PITCH_PRICE} 球幣。學會後用技能點升級。${POINTS_FOR_SALE?'升級頁也可花 '+POINT_PRICE+' 球幣購買 1 點技能點。':''}每場完賽領取球幣與經驗，真人對戰額外依參與人數、對方等級加給。連動活動會核對同一瀏覽器裡的貓哥夢道館、四天王和貓哥群俠傳隊友，自動入帳。</p>
<h3>局數與續打</h3><p>可選 1、3、6、9 局。九局平手從第十局開始放跑者在二壘，最多打到十二局。點比分牌打開逐局得分和打席圖。單人比賽打開選單會暫停，每一球之後自動暫存。比賽結束才計算經驗。</p>
<h3>選一個守位，帶隊上場</h3><p>烈日橘隊先攻，港灣藍隊先守。單人可直接開打，或建立房間，按邀請複製連結。朋友開啟後先確認房號，再按進入房間。等候開賽時，先發名單會顯示兩隊球員。金色是你的守位，點任一隊的 AI 即可換位。已由玩家選擇的守位會鎖定。每隊最多 9 人，每半局 3 出局換邊。</p>
<h3>守備　W 跳接，S 撲球，360° 轉視角</h3><p>用方向鍵或左側搖桿移向橘圈，按住空白鍵擴大接球範圍。高球按 W 跳接，低球按 S 往移動方向撲球。跳起來就不能再改變方向，落地要蹲一下才站得穩；撲出去之後要 1 到 2 秒才爬得起來，沒把握時用跑的比較安全。柔軟度越高，兩種都恢復得越快。腳下的灰色圈跑完就能再動。拖曳球場畫面或按住 Z / X 可 360 度旋轉守備視角查看身後的球，按 Q 可立即轉向球的位置，按 C 回正面向本壘。按 V 切換全場視角，點球員名牌查看本場數據。</p>
<h3>傳球　D 一壘、W 二壘、A 三壘、S 本壘，再按兩下</h3><p>持球後按壘包鍵或點場上壘包標籤，球員會先煞車、墊步、轉身，把重心移向目標，傳球讀條同時開始跑。往上跑時再按一次同一個鍵定力道，越接近滿格球越快、準的範圍越窄；不按就是全力。折返進到黃色區時按最後一下出手，是完美傳球，球速多 5%；落在綠區也傳得準。太早出手會傳高，太晚會傳低，差太多會拉開隊友甚至暴傳。讀條跑完還沒按，球員只好勉強傳出。撲球後還沒站穩就能先定力道，起身後才傳得出去。</p><p>逆著跑動方向或距離很遠時，準的範圍會變窄；「柔軟度」越高就越寬，「力量」越高球越快。讀條跑動時按別的壘包可改傳，按 E 收手。球快進手套時先按 D、A 或數字 1 到 4，接到球就會開始傳。離壘包很近又沒人補位時，按那個壘包會直接跑去踩壘。短傳不用讀條。壘包按鈕下方的青綠線表示已有隊友補位，距離太遠時按 E 傳給沒在守壘的二壘手或游擊手中繼。不想讀條可到「畫面與聲音設定」改成直接傳球。</p>
<h3>左右投打　H　　投球姿勢　J</h3><p>投手開始動作前，點選左投、右投或左打、右打，也可以按 H 換邊。投手點姿勢或按 J 可切換上肩、四分之三、低肩側投和下勾。放球高度與位置跟著姿勢改變，左右投的橫向變化相反。這場比賽會分別記住你的投球手與打擊側。</p>
<h3>打擊　F 切換強振 / Contact，空白鍵揮棒</h3><p>球一出手，藍色菱形就標出現在看起來的落點。變化球的菱形會一路移到真正的進壘點，位移越大越難打扎實；尾勁強的直球像往上竄，容易打成高飛球。用滑鼠或方向鍵移動黃圈，罩住菱形會變綠並自動跟著它，再按空白鍵、點擊畫面或按揮棒出手。沒罩住就照黃圈的位置打，球會比較弱。手機可直接點落點，或用拇指在九宮格旁拖曳黃圈，另一手按揮棒。按一下 F 立即切換為 100% 最強力道，會用上全部力量，黃圈也會變小；一般揮棒只用上四成力量。再按一次 F 恢復原來的 Contact 力道。練習場全程手動瞄準。打出全壘打會播放繞壘慶祝動畫。</p>
<h3>短打　按住 C 配合方向鍵</h3><p>按住 C 或短打鈕，對準來球並保持到球碰棒。用方向鍵調整，往左點向三壘，往右點向一壘。手機用另一指瞄準。球到本壘前放開可收棒。兩好球後短打界外會三振。</p>
<h3>跑壘　W 進壘，S 退壘</h3><p>擊球後自動起跑。按 W 多跑一個壘包，按住連續推進，按 S 退回前一壘。被迫進壘時必須先踩壘。接近壘包時按 R 滑壘或 G 撲壘。深遠飛球可在原壘等待，按 W 預約接殺後起跑，S 取消。對方捕手漏接時，也能按 W 搶下一個壘包。</p>
<h3>盜壘　W 起跑，S 取消或回壘</h3><p>下一壘空著時，投球前按 W 會在投手抬腿時起跑，等投手出手再按也能跑。提早離壘要小心牽制，按 G 可撲回壘包。輪到你再打時，可用 W、S 或盜壘鈕指揮代跑，方向鍵照常瞄準。</p>
<h3>捕手配球與投球控球讀條</h3><p>封測免費開放全部六種球路。按 1 直球、2 曲球、3 變速球、4 滑球、5 伸卡球或 6 指叉球，用方向鍵或點九宮格瞄準。捕手按空白鍵送暗號，出多少力由投手決定。投手按 Q 採用建議或自行選球，按空白鍵投球，讀條馬上開始跑。往上跑時按第一下定力道，越接近滿格球越快，也越耗體力、綠區越窄；不按就是全力。折返進入綠黃區間時按第二下出手，越接近中心越準。控球越高，區間越寬；體力越低，讀條跑得越快。按 V 可在投手與本壘視角切換。</p>
<h3>捕手接球　用手套罩住落點</h3><p>投手出手後，藍色菱形標出這球會進來的位置。用滑鼠或方向鍵移動手套圈，手機用手指拖曳，在球到之前罩住落點，圈變綠就接得牢。手套圈一開始停在你送的暗號位置，投手投偏了就要跟過去。差一點沒接到，球會掉在身前；差太多，球會滾到後面的擋網，壘上跑者會趁機進壘。球漏掉以後用方向鍵或搖桿跑過去撿，撿到就能傳壘。</p><p>第三個好球漏接時，如果一壘沒人或已經兩人出局，打者可以跑上一壘，這叫不死三振。撿起球傳到一壘，才算抓到這個出局。輪到你當跑者時，對方漏接的球滾到擋網才值得跑，掉在捕手身前就先別動。</p>
<h3>敬遠　I</h3><p>投手抬腿前按 I 或點「敬遠」，確認壘位後直接保送。滿壘會擠回一分。由電腦投球時，玩家捕手也可以申告。連線比賽不會暫停。</p>
<h3>內角近身球</h3><p>瞄準打者一側的九宮格外可投近身球。打者會試著閃開，躲過是壞球，沒閃過就保送一壘。觸身時死球，盜壘取消，只有被迫進壘的跑者前進。如果已經揮棒或短打，這一球算好球。</p>
<h3>牽制與阻殺</h3><p>壘上有人時，投手可按 F 切換快投，縮短抬腿，球速降低 5 km/h。抬腿前按 D 牽制一壘、W 二壘、A 三壘。跑者起跑後，捕手把球接牢就能按壘包鍵阻殺，漏接就只能先去撿球。低球和變化球需要較長的換手時間。</p>
<h3>看懂判決與回顧</h3><p>上一球的白色小球會留在實際進壘點，旁邊列出球速和球種。擊球進場後還能查看擊球初速、仰角與距離。盜壘時可查看離壘距離和捕手傳到壘包的時間。主審和三位壘審會在場上判決，張開雙臂表示安全上壘，握拳表示出局。三振時主審會跨步拉弓。同時有人盜壘時，鏡頭會繼續追蹤跑者。</p>
<h3>精采重播</h3><p>單人賽判決後按 R 或點比分牌選「精采重播」。左右鍵逐格檢查，也可拖曳、選機位或慢放。選「投手側面」可看清抬腿、跨步、放球和收尾。每場保留上一球與最多三段精采攻防。連線賽在賽後開放回看。</p>
<h3>留下你的好球</h3><p>回到選位前按 ☆ 珍藏，日後可到「球員生涯」的「紀錄」重看。單人完賽自動珍藏首安、首轟、第一次打點、盜壘成功與奪三振。按「存影片」會依所選機位和速度下載整段，切換頁面或轉動手機會中止錄製。支援格式依瀏覽器而定。</p>
<h3>聲音與聊天</h3><p>喇叭控制全部聲音，音符控制背景音樂。畫面與聲音設定裡可分別開關中文播報、英文裁判和球迷應援。按 Enter 傳送訊息。</p>
${pages?'<h3>連線方式</h3><p>單人賽切到背景會暫停。多人房用 PeerJS 配對，同一瀏覽器可開兩個分頁測試。跨裝置使用 WebRTC 直連，若連線逾時可改用其他網路。請只與信任的朋友分享房號。房主請保持分頁開啟，離開後房間會關閉。</p>':''}`);
try {
  sound=(localStorage.getItem('sport.sound')??localStorage.getItem('rr.sound'))!=='off';
  music=(localStorage.getItem('sport.music')??localStorage.getItem('baseball.music'))!=='off';
  for(const key of Object.keys(stadium))stadium[key]=localStorage.getItem('baseball.'+key)!=='off';
  if(localStorage.getItem('baseball.umpire')===null)stadium.umpire=stadium.voice;
  const chosen=localStorage.getItem(ANNOUNCER_KEY);
  if(isAnnouncer(chosen))announcer=chosen;
}catch{}
setAnnouncer(announcer);
refreshControls();
function mixer(){
  setSound(sound);setMusic(music);
  setStadium(stadium.voice,stadium.crowd,stadium.umpire);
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
// 名字旁邊的稱號，沒登入的人掛訪客標籤。
function rankTag(player){
  const rank=player?.guest?{name:'訪客'}:player?.look&&shop?.rankOf(player.look);
  if(!rank)return null;
  const tag=document.createElement('em');
  tag.className=player.guest?'rank guest':'rank';tag.textContent=rank.name;
  if(rank.color)tag.style.setProperty('--mg-rank',rank.color);
  return tag;
}
function renderLineup(players){
  for(const {el,t,p} of lineupCells){
    const player=players.find(o=>o.team===t&&o.pos===p);
    const mine=player?.id===id;
    const host=player?.id===room.host;
    const role=host?'房主':'玩家';
    const status=mine?(host?'<span>你・</span>房主':'你'):role;
    const label=teamNames[t]+' '+names[p][0]+'　'+(player?
      (mine?'你，':'')+role+(player.guest?' 訪客 ':' ')+player.name+'，已選取':'AI，可選擇');
    el.disabled=!!player;
    el.classList.toggle('mine',mine);
    el.setAttribute('aria-pressed',String(mine));
    el.setAttribute('aria-label',label);
    el.title=player?label+'　LV. '+(player.level||1):label;
    el.querySelector('.occupant').textContent=player?player.name:'AI';
    el.querySelector('.status').innerHTML=player?status:'';
    el.querySelector('.rank')?.remove();
    const tag=rankTag(player);
    if(tag)el.querySelector('.occupant').after(tag);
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
  $('#roomKey').textContent=room?.code||'';
  renderWait();
  $('#fill').innerHTML=icon('bot')+(room?(pages?'房主請保持分頁開啟，空位由 AI 補上':'分享房號邀請隊友，空位由 AI 補上'):'空缺守位由 AI 自動補上');
  field.choose(team,pos);
}
function pick(t,p){
  if(room?.players.some(o=>o.team===t&&o.pos===p&&o.id!==id))return;
  if(room)send({type:'seat',team:t,pos:p,name:playerName(),look:myLook()});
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
  $('#setup b').textContent=visitor?'選擇局數':'完賽 +'+completionXP[n]+' XP';
  $('#setup b').title=visitor?'':'另得至少 '+completionCoins[n]+' 球幣';
  all('[data-inn]').forEach(e=>{
    e.classList.toggle('on',+e.dataset.inn===n);
    e.setAttribute('aria-pressed',String(+e.dataset.inn===n));
  });
}
setLength(innings);
all('[data-inn]').forEach(el=>el.onclick=()=>setLength(+el.dataset.inn));
nickname.onchange=()=>{
  nickname.value=cleanName(playerName())||'小海';
  shareName();
  career.update(c=>{c.name=nickname.value});
  dressUp();
  if(room)pick(team,pos)
};
const ranks=visitor?{panel:()=>'',mount(){},status(){}}:leaderboard({store:career,storage});
const clubhouse=careerPanel({store:career,ranks,inform:say,slots,storage,library,showClip:films.open,roles:names,portrait:field.careerPortrait,getLength:()=>innings,setLength,
  profileChanged:c=>{nickname.value=c.name;shareName();dressUp();pick(team,c.position)},
  enter:game=>{
    setLength(game.innings);
    enter('solo',undefined,game)
  }});
if(visitor){
  $('#rankNotice').textContent='訪客';
  $('#rankNotice').title='訪客模式不計經驗、球幣和排行榜';
  clubhouse.open=()=>say('登入後才有球員生涯、排行榜和商店');
}
window.addEventListener('storage',e=>{
  if(e.key===SAVE_KEY||e.key?.startsWith(CHECKPOINT)||e.key?.startsWith(DRILL_KEY)){
    career.refresh();
    if(!snapshot&&!room){clubhouse.drawDock();nickname.value=career.current.name;if(e.key===SAVE_KEY)clubhouse.externalUpdate()}
  }
});
// A room shows the host's park. An older page does not send one, and that is
// the harbor. Back in the own lobby the own choice returns.
function housePark(){
  if(field.setVenue(!inRoom()?field.stadium:isVenue(room.venue)?room.venue:'harbor',true))refreshControls();
}
// The parts of the lobby that change while it waits.
function renderWait(){
  const host=room?.host===id;
  $('#people').hidden=!room&&!busy;
  $('#people').textContent=busy||(room?room.players.length+' / 18 人':'單人對戰');
  $('#careerDock').hidden=!!(room||busy);
  $('#start').disabled=!!busy||!!room&&!host;
  $('#start b').textContent=busy===DRESSING?busy:!room?'封測開打':host?'開始比賽':'等候房主開賽';
}
function pending(reason){
  busy=reason;
  renderWait();
  for(const el of all('#create,#join,#joinForm button'))el.disabled=!!busy;
  if(busy===CONNECTING&&$('#joinForm')&&modal.open)$('#error').textContent='正在連線…';
}
function restoreLocal(){
  if(!peer)return;
  peer.close();
  peer=null;
  ws=offline;
  ws.send('{"type":"hello"}');
  pending('');
}
async function enter(type,code,custom){
  if(busy)return;
  if(warming&&(type==='solo'||type==='start')&&!custom?.options?.practice&&!walkOff()){
    await changeKit();
    if(type==='start'&&!room)return;       // the room closed in the meantime
  }
  if(type==='solo'||type==='start'&&room?.solo){
    career.refresh();
    const c=career.current;
    seasonKey=custom?.options?.seasonKey||null;
    const solo=custom??{name:playerName(),pos,team,innings,options:{...playerBuild(c),number:c.number,stance:c.stance,difficulty:GAME_LEVEL}};
    send({type:'solo',...solo,entrances:opening()});
    return;
  }
  seasonKey=null;
  career.refresh();
  const build=playerBuild(career.current);
  if(!pages&&(type==='join'||type==='create')){
    pending(CONNECTING);
    const active=peer=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');
    const expand=receiveFrames();
    active.onopen=()=>{if(active===peer)send({type,code,build,stream:streamVersion,team:type==='join'?undefined:team,pos,name:playerName(),innings,look:myLook(),guest:visitor,venue:field.stadium})};
    active.onmessage=e=>{
      if(active!==peer)return;
      const msg=expand(JSON.parse(e.data));
      if(!msg)return;
      if(msg.type==='room'||msg.type==='error')pending('');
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
    pending(CONNECTING);
    try{
      await import('./peerjs.min.js');
      const {peerGameSocket}=await import('./peer-game.js?v=sport52');
      peer=peerGameSocket();
      ws=peer;
      const active=peer;
      active.onmessage=e=>{
        if(active!==peer)return;
        const msg=JSON.parse(e.data);
        if(msg.type==='room'||msg.type==='error')pending('');
        handle(msg);
        // Let the transport deliver its reason for leaving before closing it.
        if(msg.type==='left')queueMicrotask(()=>{if(peer===active)restoreLocal()});
        else if(msg.type==='error'&&!room)restoreLocal();
      };
    }catch(e){
      console.error(e);
      restoreLocal();
      pending('');
      handle({type:'error',text:'多人連線載入失敗，可先選單人對戰'});
      return;
    }
  }
  send({type,code,build,team:type==='join'?undefined:team,pos,name:playerName(),innings,look:myLook(),guest:visitor,entrances:opening(),venue:field.stadium});
}
function openDrills(){
  if(snapshot||room||busy)return;
  show('TRAINING　/　'+VENUES[venue()].english,'練習場',drillMenu(storage,readChallenge(query),visitor));
  bindDrills(beginPractice);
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
  enter('solo',undefined,{name:playerName(),pos:pitch?'P':oldSelection.pos,team:pitch?1:0,innings:1,
    options:{...playerBuild(c),number:c.number,stance:c.stance,practice:settings}});
}
function endPractice(){
  if(oldSelection){
    pos=oldSelection.pos;team=oldSelection.team;setLength(oldSelection.innings);
    training=oldSelection=race=null;
  }
}
$('#trainNow').onclick=openDrills;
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
    el.textContent=teamNames[p.team]+'　'+names[p.pos][0]+'　LV. '+(p.level||1)+'　'+p.name+(p.id===id?'（你）':'')+(p.id===room.host?'（房主）':'')+'　';
    el.append(rankTag(p)??'');
    $('#roster').append(el);
  }
}
$('#members').onclick=()=>{
  show('ROSTER','房間成員','<p>'+(visitor?'訪客不計經驗和球幣，登入的人照常領取。':'真人對戰加成看實際人數與對手平均等級，輸贏都能領。本場自己和至少一位對手各須在 '+Math.ceil(innings/3)+' 個不同局數中參與投球、配球、打擊、跑壘或守備。')+'</p><div id="roster"></div>');
  renderMembers();
};
$('#exitRoom').onclick=()=>send({type:'leave'});
$('#quit').onclick=()=>{
  if(!snapshot||!room)return;
  if(snapshot.phase==='over')return finish(snapshot);
  const solo=room.solo;
  const notice=snapshot.practice?'練習暫停。離開後會結束本輪，已儲存的比賽不受影響。':solo?visitor?'單人賽已暫停。訪客的比賽不會留下紀錄，離開就結束。':'單人賽已暫停。續打會從上一球結束後開始，完賽才會發放經驗。':pages&&room.host===id?'你是房主。離開將結束所有人的比賽。':'離開後將由 AI 接替你的守位。';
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
  if(finishedKey!==g.matchId){
    award=visitor?{temporary:true}:drillBest(storage,d.kind,d.day,d.score);
    if(!visitor&&d.kind==='daily')award.record=dailyTrack(storage,d.day,d);
    finishedKey=g.matchId;
  }
  const saved=slots.read(false);
  const title=DRILLS[d.kind]+'完成';
  const report=drillReport(d,award,d.kind==='daily'?race:null);
  show('REPORT  /  TRAINING',safe(title),report+reviewButton()+
    '<button class="primary" id="againDrill">再練十球</button>'+
    '<button class="recap-button" id="fromDrill">'+(saved?'繼續單人賽':visitor?'挑戰一局':'挑戰一局　·　完賽 +55 XP')+'</button>'+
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
    award=visitor?null:career.update(c=>completeGame(c,g,id,{key:g.matchId,seasonKey}));
    finishedKey=g.matchId;
    if(!room.solo&&award)send({type:'build',build:playerBuild(career.current)});
    keptNote='';
    if(room.solo&&!visitor){
      slots.clear(g.league,g.matchId);
      const note=text=>{
        if(finishedKey!==g.matchId)return;
        keptNote=text;
        if($('#savedPlays'))$('#savedPlays').textContent=text;
      };
      library.settle(g,award).then(saved=>{
        if(saved.length)note('已自動珍藏　'+saved.flatMap(m=>m.stars).join('、')+'　·　在生涯紀錄重看');
      }).catch(()=>note('無法自動珍藏。可在重播下載影片，獎章和經驗不受影響。'));
    }
  }
  // The winners slap hands first. Any key or tap brings the result down.
  const wait=field.curtain(g);
  if(wait&&curtain?.key!==g.matchId){
    closeCurtain();
    const down=e=>{
      e?.preventDefault?.();
      closeCurtain();
      if(snapshot?.phase==='over'&&snapshot.matchId===g.matchId)report(snapshot);
    };
    curtain={key:g.matchId,timer:setTimeout(down,wait*1000),down};
    window.addEventListener('keydown',down,true);window.addEventListener('pointerdown',down,true);
    return;
  }
  if(!curtain?.timer)report(g);
}
// The note about saved plays can arrive before the card is up.
let curtain=null,keptNote='';
function closeCurtain(){
  if(!curtain?.timer)return;
  clearTimeout(curtain.timer);curtain.timer=null;
  window.removeEventListener('keydown',curtain.down,true);window.removeEventListener('pointerdown',curtain.down,true);
}
function report(g){
  if(!room)return;
  const host=room.host===id;
  const outcome=g.score[team]===g.score[1-team]?'tie':g.score[team]>g.score[1-team]?'win':'loss';
  const result={tie:'平手',win:'你贏了！',loss:'惜敗'}[outcome];
  // #resultExtra 放賽後貓幣面板，空的時候隱藏。
  show('FINAL  /  '+g.inning+(g.inning===1?' INNING':' INNINGS'),result,finalReport(g,id,award,career.temporary)+'<div id="resultExtra" class="mg-slot"></div><div class="result-status"><div id="savedPlays" role="status"></div><div id="rankSync" role="status"></div></div>'+
    '<div class="result-actions"><button id="rankNow" class="recap-button">'+symbol('trophy')+' 全服排行榜</button>'+
    '<button id="scoreCard" class="recap-button">'+symbol('shield')+' 儲存賽果圖卡</button>'+reviewButton()+
    (room.solo&&award?'<button id="shopNow" class="recap-button">球種商城 <small>'+spendable(career.current).toLocaleString('en-US')+' 球幣</small></button>':'')+
    (room.solo&&award?.after.points?'<button id="upgradeNow" class="recap-button">分配 '+award.after.points+' 點技能</button>':'')+'</div>'+
    '<div class="result-footer">'+(host?'<button class="primary" id="replay">'+(g.league?'返回球季':'再打一場')+'</button>':'<p>等待房主決定下一場</p>')+
    '<button id="home" class="link">回到選位</button></div>');
  modal.dataset.result=outcome;
  $('#savedPlays').textContent=keptNote;
  enableReview();
  if(g.rankingSeason)ranks.status()
  else {$('#rankSync').dataset.legacy='true';$('#rankSync').textContent='改版前開始的比賽只計入個人生涯。'}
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
  // 每場比賽有固定編號，續打、重看賽果或再開一次紀錄都只發一次貓幣。
  const st=g.stats[id]||{},count=v=>Number.isFinite(v)?v:0,lead=g.score[team]-g.score[1-team];
  const perf=count(st.h)*.15+count(st.r)*.1+count(st.rbi)*.12+count(st.so)*.05+(count(st.putouts)+count(st.assists))*.04+lead*.04;
  closet.then(m=>m?.settle(modal.querySelector('.mg-slot'),{game:'棒球',key:'baseball-'+g.matchId,won:outcome==='win',draw:outcome==='tie',perf,mode:room?.solo?'cpu':'online'}));
}
function back(){
  closeCurtain();
  clubhouse.closeResult();
  stage?.hide();document.body.classList.remove('on-stage');
  films.clear();modal.close();endPractice();snapshot=null;reset();$('#toast').hidden=true;
  soloPause=false;field.setPaused(false);
  expandTools(false);
  $('#lobby').hidden=false;$('#hud').hidden=$('#quit').hidden=true;
  renderSeats();field.frame(null);
  housePark();
  clubhouse.drawDock();
  if(returnTab){clubhouse.open(returnTab);returnTab=null}
}
function handle(m){
  if(m.type==='hello'){
    id=m.id;
    if(!ready){
      renderSeats();
      try{field.init(m.positions,soon(warming,3000));ready=true}
      catch(e){console.error(e);loadFailure('球場載入失敗，請確認 WebGL 2 已啟用');return;}
      $('#load').hidden=true;
      preloadPictures();
      if(clubhouse.initial)say('連動獎勵　+'+clubhouse.initial.toLocaleString('en-US')+' 球幣');
      if(/^[A-HJ-NP-Z2-9]{5}$/.test(invitation)){
        $('#join').click();
        $('#joinForm input').value=invitation;
        $('#joinForm button').focus();
      }else if(challenge||query.get('play')==='daily')openDrills();
      else if(query.get('play')==='bat')pick(0,pos);
      else if(['ranks','rankings','leaderboard'].includes(query.get('play')))clubhouse.open('ranks');
      else if(query.get('play')==='events')clubhouse.open('events');
      else if(query.get('play')==='shop')clubhouse.open('shop');
      else if(query.get('play')==='capsule')clubhouse.open('capsule');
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
    dressUp();
    housePark();
    if(m.innings&&m.started)setLength(m.innings);
    if(!m.started){
      if(snapshot)back();
      if($('#joinForm'))modal.close();
      renderSeats();
    }else if(snapshot?.phase==='over'&&room.host===id)finish(snapshot);
  }else if(m.type==='frame'){
    const g=m.s;
    if(!snapshot||snapshot.phase==='over'&&g.phase!=='over'){
      closeCurtain();clubhouse.closeResult();films.clear();
      history=g.recent?.slice(-9)||[];lastPitchNumber=-1;pace=false;soloPause=false;field.setPaused(false);
      $('#tempo').setAttribute('aria-pressed','false');$('#tempo').textContent='隊友打擊 ×1';
      expandTools(false);
      $('#hud').classList.toggle('solo',!!room?.solo);
      waiting.length=0;
      modal.close();reset();$('#lobby').hidden=true;$('#hud').hidden=$('#quit').hidden=false;
    }
    if(!g.practice&&g.phase==='ready'&&snapshot?.phase!=='ready'&&!g.recent&&g.strikes===0&&g.balls===0)history=[];
    if(g.phase==='result'&&g.pitch&&lastPitchNumber!==g.sequence){
      lastPitchNumber=g.sequence;
      history.push({type:g.pitch.type,aim:g.pitch.aim,speed:g.pitch.speed,swung:g.swung||g.bunted,message:g.message});
      if(history.length>9)history.shift();
    }
    walkClock(g);
    films.record(g);
    library.observe(g,id,career.current.badges,films.latest);
    $('#instant').hidden=!(room?.solo&&g.phase==='result'&&(!g.walkFrom||g.pitch)&&films.available);
    // A close-up of an out starts a moment before it. The scoreboard and the
    // loudspeakers only know what the picture has shown.
    const behind=field.frame(g,id,m.ahead);
    waiting.push(g);
    let shown=null;
    while(waiting.length&&(!behind||waiting[0].time<=g.time-behind+1e-6))shown=waiting.shift();
    if(shown)paint(shown,id,race);
    $('#hud').classList.toggle('closeup',!!behind||field.cutaway());
    introduce(g);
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
  if(e.code==='KeyR'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&room?.solo&&snapshot?.phase==='result'&&(!snapshot.walkFrom||snapshot.pitch)&&!modal.open&&$('#say').hidden){
    e.preventDefault();films.open();return;
  }
  if(e.key==='Escape'&&toolsOpen()){
    e.preventDefault();expandTools(false);moreTools.focus({preventScroll:true});return;
  }
  if(e.key==='Escape'&&snapshot&&!modal.open&&$('#say').hidden&&$('#slotMenu').hidden&&!e.defaultPrevented){
    e.preventDefault();$('#quit').click()
  }
});
installGame(send,say,names);
// Ask for the outfit before the stadium starts drawing, but never hold the
// lobby back for long.
soon(asked,platform?250:0).then(connect);
