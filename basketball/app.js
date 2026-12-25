import { roster, cleanName } from './game/roster.js?v=sport11'
import { unlock, play, setSound, setMatchMusic } from './game/sound.js?v=sport11'
import { createGame } from './game/sim.js?v=sport11'
import { $, icon, title, square, escape, toast } from './ui.js?v=sport11'
import { staticSite, roomServer } from './pages.js?v=sport11'
import { pagesChannel } from './peer.js?v=sport11'

const main = $('main'), modal = $('dialog')
// 賽後貓幣與角色小卡來自大廳共用的商城模組，只有從貓哥體育開啟時才載入。
const closet = document.querySelector('link[href*=home-link]') ? import('../closet/reward.js?v=8').catch(() => null) : Promise.resolve(null)
let matchKey = '', matchOnline = false, shop = null, chip = null
const guest = 'guest' in document.documentElement.dataset
// 房間裡的其他玩家看得到的造型，沒登入的人多一個訪客標籤。
const wear = () => ({look:shop?.look(), ...(guest ? {guest} : {})})
// 商城買的造型穿上場：3D 紙娃娃和開賽前的上場亮相，載入失敗就用原本的球員。
let wardrobe = null, openings = 0
const dressing = closet.then(m => m && Promise.all(['avatar', 'entrance', 'opening'].map(name => import('../closet/' + name + '.js?v=7')))).then(parts => { if (parts) wardrobe = Object.assign({ face: shop?.face }, ...parts) }).catch(() => {})
// 真人模組先在選單背景下載，按開始時就已經穿好。
const fitting = () => dressing.then(() => shop && wardrobe?.prepare?.(shop.look())).catch(() => {})
const entrance = () => {
  if ((wardrobe?.entranceMode?.() ?? 'off') === 'off') return null
  return openings++ ? 'brief' : 'full'
}
const invite = new URL(location.href).searchParams.get('room')?.toUpperCase()
let profile = null, sound = true, layout = 0, sharedName = ''
try {
  profile = JSON.parse(localStorage.getItem('rr.profile'))
  if (!cleanName(profile?.name) || !roster[profile.character]) profile=null
  // 新球員預填其他球類用過的暱稱；在商城改名後，原本的球員才跟著換名字。
  sharedName = cleanName(localStorage.getItem('sport.nickname'))
  const renamed = cleanName(localStorage.getItem('sport.renamed.basketball'))
  if (renamed && profile) {
    profile.name = renamed
    localStorage.setItem('rr.profile', JSON.stringify(profile))
  }
  localStorage.removeItem('sport.renamed.basketball')
  sound = (localStorage.getItem('sport.sound') ?? localStorage.getItem('rr.sound'))!=='off'
  layout = Number(localStorage.getItem('rr.layout')==='1')
} catch {}
function store(key,value) {try {localStorage.setItem('rr.'+key,value)} catch {}}
let selected=profile?.character ?? 0, page, ws, lan, ping, online=false, room=null
let match, pending=false, dialogType, actionAfterSave, waiting, createSize=6, signal=true
const ready = () => online && ws.readyState===WebSocket.OPEN
const art = id => roster[id].id
const avatar = i => `<i aria-hidden="true" class="avatar ${art(i)}"></i>`
const updateTools = () => {
  $('#tools').innerHTML=`<button class="help" data-action="help">${icon('help')}<span>操作說明</span></button>`+
    square('sound',sound?'關閉音效':'開啟音效',sound?'sound':'mute')+
    (document.fullscreenEnabled ? square('full',document.fullscreenElement?'離開全螢幕':'全螢幕',document.fullscreenElement?'small':'full'):'')
  if (chip) $('#tools').prepend(chip)
}
if (!sound) setSound(false)
updateTools()
// 角色小卡：頭像和貓幣，點了進商城。連線房間會互相看到造型和稱號。
closet.then(m => {
  if (!m) return
  shop = m
  fitting(); m.subscribe(fitting)
  chip = document.createElement('span')
  chip.className = 'me'
  m.mountChip(chip, {compact: true})
  updateTools()
  if (page === 'room' && room) waitingRoom()
})
document.addEventListener('fullscreenchange',updateTools)
document.addEventListener('pointerdown',unlock)
function status() {
  $('#status').innerHTML = online ? `<i></i>伺服器已連線 ${ping==null?'':icon('signal')+ping+' ms'}` : '<i></i>連線中…'
  $('#status').classList.toggle('connected',online)
  if(staticSite){
    $('#status').classList.toggle('connected',!room || signal)
    $('#status').innerHTML='<i></i>'+(room?signal?'好友房間 · '+escape(room.code):'重新連線中，暫停接受邀請':'支援好友連線')
  }
}
function send(type,data={}) {
  if(!ready()) {toast('連線中，請稍後再試');return false}
  ws.send(JSON.stringify({type,...data}))
  return true
}
function connect() {
  ws = staticSite ? pagesChannel() : new WebSocket(roomServer || (location.protocol==='https:'?'wss://':'ws://')+location.host+'/live')
  ws.onclose=()=>{
    online=pending=false
    working(false)
    ping=null
    status()
    if (room) {
      stopMatch()
      room=null
      closeModal()
      lobby()
      toast('已中斷連線，正在重連')
    }
    setTimeout(connect,1800)
  }
  ws.onmessage=({data})=>{
    const m=JSON.parse(data)
    switch(m.type) {
      case 'hello':
        online=true
        lan=roomServer ? undefined : m.lan
        status()
        send('ping',{at:Date.now()})
        if (dialogType==='join') send('list')
        break
      case 'pong': ping=Math.max(0,Date.now()-m.at);status();break
      case 'connecting':if(pending)connectionNote(m.message);break
      case 'signal':signal=m.online;status();break
      case 'error':pending=false;working(false);if(!connectionNote(m.message,true))toast(m.message);play('error');break
      case 'list': if(dialogType==='join') showList(m.rooms);break
      case 'room':
        const entering=!room
        if(entering)signal=true
        room=m
        status()
        pending=false
        if (entering) {
          closeModal()
          play('confirm')
          if (invite) history.replaceState(null,'',location.pathname)
        }
        if(!match && !waiting && (entering || page==='room')) waitingRoom()
        break
      case 'left': pending=false;room=null;status();closeModal();stopMatch();lobby();break
      case 'start': begin(m.team,room.index,m.state,true);break
      case 'state':
        if (waiting) waiting.state=m.state
        else match?.update(m.state)
        break
      case 'replacement':match?.replace(m.index);break
    }
  }
}
setInterval(()=>{
  if(!ready())return
  send('ping',{at:Date.now()})
  if (dialogType==='join') send('list')
},4000)
connect()

function view(name,content) {
  page=name
  window.scrollTo(0,0)
  $('#menu').dataset.page=name
  main.innerHTML=content
  main.scrollTop=0
  choose(profile?.character??0)
}
function choose(i) {
  selected=i
  const p=roster[i]
  document.body.style.setProperty('--accent',p.color)
  document.querySelectorAll('#artwork img').forEach((el,j)=>el.classList.toggle('current',i===j))
  document.querySelectorAll('.role').forEach((el,j)=>el.setAttribute('aria-pressed',i===j))
  $('#signature').innerHTML=`<div class="autograph"><div><b>#${p.num}</b><strong>${p.id}</strong></div>
    <span><i>${p.en}</i>${p.style}</span></div>`
  $('#hints').innerHTML=page==='editor'
    ? '<span><kbd>←</kbd><kbd>→</kbd> 切換職業</span><span><kbd>Enter</kbd> 確認</span>'
    : page==='room' ? '<span><kbd> I </kbd> 邀請好友</span>' : '<span><kbd> E </kbd> 編輯球員</span><span><kbd> P </kbd> 單人練習</span>'
  if ($('#role-skill')) $('#role-skill').textContent=p.skill
}
function editor() {
  view('editor',`<form id="editor" class="pane enter">
    ${profile?'<button type="button" data-action="back" class="back">'+icon('back')+'返回</button>':''}
    ${title(profile?'EDIT PLAYER':'CREATE PLAYER',profile?'編輯球員':'建立球員')}
    <label for="nickname">球員暱稱</label>
    <div class="nickname">${icon('person')}<input id="nickname" placeholder="輸入你的暱稱" maxlength="12" value="${escape(profile?.name||sharedName)}" autocomplete="off" spellcheck="false" required>
    <button type="button" class="dice" data-action="random" title="隨機暱稱" aria-label="隨機暱稱">${icon('dice')}</button></div>
    <div class="field"><label>選擇職業</label><small id="role-skill" aria-live="polite"></small></div>
    <div id="roles">${roster.map((p,i)=>`<button type="button" data-role="${i}" class="role" aria-label="${p.role} ${p.pos}">
      ${avatar(i)}<span>${p.role}<b>${p.pos}</b></span><i class="tick">${icon('check')}</i></button>`).join('')}</div>
    <button class="cta" type="submit"><span>${profile?'儲存變更':invite?'前往房間':'進入大廳'}</span>${icon('arrow')}</button>
  </form>`)
  $('#editor').onsubmit=e=>{
    e.preventDefault()
    const name=cleanName($('#nickname').value)
    if(!name){$('#nickname').focus();toast('請先輸入暱稱');return}
    profile={name,character:selected}
    store('profile',JSON.stringify(profile))
    try { localStorage.setItem('sport.nickname',name) } catch {}
    play('confirm')
    if (room) {send('profile',{...profile,...wear()});waitingRoom()}
    else lobby()
    if(actionAfterSave){actionAfterSave();actionAfterSave=null}
  }
}
function profileBar() {
  const p=roster[profile.character]
  return `<button class="profile" data-action="edit">
    ${avatar(profile.character)}<div><strong>${escape(profile.name)}</strong><span>${p.pos}　${p.role}　/　${p.style}</span></div>${icon('edit')}</button>`
}
function lobby(){
  view('lobby',`<div class="pane enter">${title('GAME LOBBY','對戰大廳')}
    ${profileBar()}
    <button class="cta" data-action="create">${icon('plus')}建立房間${icon('arrow')}</button>
    <button class="cta dark" data-action="join">${icon('join')}加入房間${icon('arrow')}</button>
    <button class="practice" data-action="practice">${icon('cpu')}單人練習 <b>1 VS 1</b></button>
  </div>`)
  import('./match.js?v=sport11').catch(()=>{})
}
function waitingRoom() {
  const {slots,index,host,code}=room, captain=host===index
  const missingRival = slots.length===2 && slots.includes(null)
  function entry(p,i){
    if(!p) return `<button class="empty slot" data-slot="${i}">${icon('plus')}移到這裡</button>`
    const badge=shop?.badge(p.look,{label:p.name,visitor:p.guest})??(p.guest?'<small>訪客</small>':'')
    return `<div class="slot ${index===i?'me':''}">${avatar(p.character)}<strong>${escape(p.name)}</strong>
      ${i===index?'<small>我</small>':''}${host===i?icon('crown'):''}${badge}<b>${roster[p.character].role}</b></div>`
  }
  const side=n=>`<section class="team side${n}"><h3>${n?'藍隊':'金隊'} <b>TEAM ${n?'B':'A'}</b></h3>
    ${slots.map((p,i)=>i%2===n?entry(p,i):'').join('')}</section>`
  view('room',`<div id="waiting">
    <div class="room-title">${title(slots.length===2?'1 VS 1　/　DUEL':'3 VS 3　/　STREETBALL','對戰房間')}
    <button data-action="invite" class="roomCode"><span>房號 <b>${escape(code)}</b></span>${icon('copy')} 邀請好友</button></div>
    <div class="teams">${side(0)}<i>VS</i>${side(1)}</div>
    <div class="rules"><b>${slots.filter(Boolean).length} / ${slots.length} 位球員</b>　${missingRival?'等待好友加入，現在開始將與電腦單挑':'先得 11 分獲勝 · 14 秒進攻'+(slots.includes(null)?' · 電腦補空位':'')}</div>
    <div class="room-buttons"><button class="back" data-action="leave">${icon('back')}離開房間</button>
    <button class="back" data-action="edit">${icon('edit')}更換職業</button>
    ${captain?`<button class="cta" data-action="start">${missingRival?'與電腦單挑':'開始比賽'} ${icon('arrow')}</button>`:'<div class="standby">等待隊長開始…</div>'}</div>
  </div>`)
}
function openModal(type,label,html) {
  dialogType=type
  if(modal.contains($('#toast')))document.body.append($('#toast'))
  modal.dataset.type=type
  delete modal.dataset.result
  modal.innerHTML=`<div class="modalbody">${type==='end'?'':square('close','關閉')}<h2 id="modal-title">${label}</h2>${html}
    ${['join','create'].includes(type)?'<p id="connectNote" role="status" hidden></p>':''}</div>`
  if(!modal.open) modal.showModal()
}
function closeModal(){
  if(staticSite && pending && ['create','join'].includes(dialogType)){
    ws.cancel()
    pending=false
  }
  if (modal.contains($('#toast'))) {
    $('#toast').hidden=true
    document.body.append($('#toast'))
  }
  modal.close()
  dialogType=null
}
function connectionNote(message,error=false){
  const el=modal.querySelector('#connectNote')
  if(!modal.open || !el)return false
  el.hidden=false
  el.classList.toggle('failed',error)
  el.textContent=message
  return true
}
function working(on) {
  if(!staticSite)return
  const btn=modal.querySelector('[data-action="confirmCreate"],#enterCode button')
  if(!btn)return
  if($('#code'))$('#code').readOnly=on
  for(const option of modal.querySelectorAll('[data-size]'))option.disabled=on
  if(on)btn.dataset.original=btn.innerHTML
  btn.disabled=on
  btn.innerHTML=on?'連線中…':btn.dataset.original??btn.innerHTML
}
function create(){
  const option=n=>`<button data-size="${n}" aria-pressed="${createSize===n}"><b>${n/2} VS ${n/2}</b>${n===6?'團隊對戰':'單挑'}</button>`
  openModal('create','建立房間',`<div class="modes">${option(6)}${option(2)}</div>
    ${staticSite?'<p>隊長的瀏覽器將主持比賽。請保持分頁開啟，隊長離開時房間會關閉。</p>':'<label class="public"><input type="checkbox" id="public">公開房間，讓其他玩家自由加入</label>'}
    <p>分享房號或連結就能邀請好友。隊長可隨時開始，空位由電腦補上。</p>
    <button data-action="confirmCreate" class="cta">建立房間 ${icon('arrow')}</button>`)
}
function join(code=''){
  openModal('join','加入房間',`<form id="enterCode"><input id="code" aria-label="房號" placeholder="輸入 5 碼房號" maxlength="5" value="${escape(code)}" required autocomplete="off">
    <button type="submit" class="solid">加入</button></form>${staticSite?'<p>請向隊長索取房號或邀請連結。比賽開始後無法中途加入。</p>':`<div class="subhead">公開房間<button data-action="refresh" aria-label="重新整理">${icon('rotate')}</button></div><div id="list"></div>`}`)
  $('#enterCode').onsubmit=e=>{
    e.preventDefault()
    if(!pending){
      const code=$('#code').value.normalize('NFKC').trim().toUpperCase()
      if(!/^[A-Z2-9]{5}$/.test(code))return connectionNote('請確認 5 碼房號',true)
      $('#code').value=code
      pending=send('join',{...profile,code,...wear()})
      working(pending)
    }
  }
  if(ready())send('list')
  $('#code').focus()
}
function showList(rooms) {
  $('#list').innerHTML=rooms.length?rooms.map(r=>`<button data-code="${r.code}"><b>${r.total/2}v${r.total/2}</b> ${escape(r.name)} <small>${r.count} / ${r.total}</small>${icon('join')}</button>`).join(''):'<p>目前沒有開放中的房間</p>'
}
function invitation(){
  const url=new URL(location.pathname,location.origin)
  if(lan)url.hostname=lan
  url.searchParams.set('room',room.code)
  if(staticSite || roomServer)url.searchParams.set('openExternalBrowser','1')
  openModal('invite','邀請好友',`<div class="inviteCode">${room.code}</div>
    ${lan?'<div class="layouts invite-options"><button data-invite="lan" aria-pressed="true">同一 Wi-Fi</button><button data-invite="local" aria-pressed="false">這台電腦</button></div>':''}
    <p id="inviteHint">${lan?'請用同一個區域網路開啟連結，或在相同伺服器的大廳輸入房號。':'好友可以輸入房號或開啟下方連結加入。'}</p>
    <input class="url" aria-label="邀請連結" readonly value="${escape(url.href)}">
    <button class="cta" data-action="copy">${icon('copy')}複製邀請連結</button>`)
  for (const opt of modal.querySelectorAll('[data-invite]')) {
    opt.onclick=()=>{
      const local=opt.dataset.invite==='local'
      url.hostname=local?location.hostname:lan
      $('.url').value=url.href
      $('#inviteHint').textContent=local?'在這台電腦的另一個瀏覽器或無痕視窗開啟連結。':'請用同一個區域網路開啟連結，或在相同伺服器的大廳輸入房號。'
      modal.querySelectorAll('[data-invite]').forEach(btn=>btn.setAttribute('aria-pressed',btn===opt))
    }
  }
}
const keys=()=>layout?['WASD','L','K','J','I','F']:['方向鍵','A','S','D','W','F']
function controls() {
  const k=keys()
  return `<div class="layouts"><button aria-pressed="${!layout}" data-layout="0">方向鍵移動</button>
    <button aria-pressed="${!!layout}" data-layout="1">WASD 移動</button></div>
    <table><thead><tr><th>按鍵</th><th>進攻</th><th>防守</th></tr></thead><tbody>
    ${[['移動','移動'],['突破 / 衝刺','衝刺'],['傳球 / 要球','抄球'],['按住投籃 / 籃板','蓋火鍋 / 籃板'],['—','按住張手防守'],['近框灌籃','—']].map(([a,b],i)=>`<tr><td><kbd>${k[i]}</kbd></td><td>${a}</td><td>${b}</td></tr>`).join('')}
    </tbody></table><p>按住投籃鍵自動出手，起跳前放開會做假動作，可以接著突破、傳球或再投。命中率依職業和位置固定，後衛投三分每球都是 33%。靠近籃框可按 F 灌籃。</p>
    <p>按住張手防守鍵擋住突破路線，對方撞上會掉球。看準出手時機起跳封阻，也可貼身抄球。換手後先帶球或傳球到三分線外。</p>
    <p>3 對 3 時，搭配移動方向指定傳球對象。沒有持球時按傳球鍵，可向隊友要球。</p>
    <p class="touch-help">左手拖曳搖桿，右手按住投籃，輕點做假動作。防守時按住張手鍵。建議橫向遊玩。</p>
    <p>每次進攻限時 14 秒，先拿到 11 分獲勝。</p>`
}
function help(){
  openModal('help','操作說明',controls())
  wardrobe?.mountSetting(modal.querySelector('.modalbody'))
}
let pendingMatch
function stopMatch(){
  setMatchMusic('basketball',false)
  waiting=null
  pendingMatch=null
  match?.destroy()
  match=null
  $('#match').hidden=true
  $('#menu').hidden=false
  $('#match').innerHTML=''
}
async function begin(team,index,state,onlineGame) {
  closeModal()
  pending=false
  stopMatch()
  $('#menu').hidden=true
  $('#match').hidden=false
  $('#match').innerHTML='<div class="loading" role="status">準備上場…</div>'
  const ticket=pendingMatch=waiting={state}
  matchKey='basketball-'+Date.now().toString(36)
  matchOnline=!!onlineGame
  try {
    const [{playMatch}]=await Promise.all([import('./match.js?v=sport11'),Promise.race([dressing.then(()=>wardrobe?.prepareAll?.(team.filter(p=>p.look&&!p.bot).map(p=>p.look))),new Promise(done=>setTimeout(done,6000))])])
    if(pendingMatch!==ticket)return
    match=playMatch({team,index,state:ticket.state,network:onlineGame?input=>send('input',input):null,
      pause, end, keys, wardrobe, opening:onlineGame?null:entrance()})
    setMatchMusic('basketball',true)
    waiting=null
  } catch(e){
    console.error(e)
    stopMatch()
    if(room)send('leave')
    lobby()
    toast('載入球場失敗，請檢查瀏覽器的 WebGL 設定')
  }
}
function practice(){
  const other=(profile.character+1)%3
  begin([{...profile,...wear()},{name:art(other).toUpperCase(),character:other,bot:true}],0,createGame({characters:[profile.character,other],bot:true}),false)
}
function pause() {
  if(modal.open)return
  setMatchMusic('basketball',false)
  match?.setPaused(true)
  openModal('pause',room?'比賽選單':'暫停比賽',`${room?'<p>連線比賽會繼續進行。</p>':''}
    ${controls()}
    <div class="pausebuttons"><button class="solid" data-action="quit">離開比賽</button>
    <button class="solid yellow" data-action="close" autofocus>繼續比賽</button></div>`)
}
function end(won,scores,stats,team,index) {
  setMatchMusic('basketball',false)
  play(won?'win':'lose')
  const rows=team.map(({name},i)=>{
    const {points,assists,rebounds,steals,blocks}=stats[i]
    return `<tr class="${i%2?'blue':'gold'}${i===index?' me':''}"><td>${i===index?'★ ':''}${escape(name)}</td>
      <td>${+points}</td><td>${+assists}</td><td>${+rebounds}</td><td>${+steals}</td><td>${+blocks}</td></tr>`
  })
  const side=n=>rows.filter((_,i)=>i%2===n).join('')
  const score=n=>`<b${+scores[n]>+scores[1-n]?' class="lead"':''}>${+scores[n]}</b>`
  openModal('end',won?'贏得比賽！':'比賽結束',`<div class="finalscore"><span>金隊</span>${score(0)}<i>−</i>${score(1)}<span>藍隊</span></div>
    <table class="stats"><thead><tr><th>球員</th><th>得分</th><th>助攻</th><th>籃板</th><th>抄截</th><th>阻攻</th></tr></thead>
    <tbody>${side(0)}${side(1)}</tbody></table>
    <div class="mg-slot"></div>
    <div class="result-actions"><button class="cta" data-action="result">${room?'返回房間':'再玩一場'}${icon('arrow')}</button>
    <button class="practice" data-action="quit">返回大廳</button></div>`)
  modal.dataset.result=won?'win':'lose'
  const {points=0,assists=0,rebounds=0,steals=0,blocks=0}=stats[index]||{}
  const perf=points*.05+assists*.08+rebounds*.04+steals*.1+blocks*.1+(scores[index%2]-scores[1-index%2])*.03
  const key=matchKey
  closet.then(m=>m?.settle(modal.querySelector('.mg-slot'),{game:'籃球',key,won,perf,mode:matchOnline?'online':'cpu'}))
}
function dismiss(){
  if(dialogType==='end')return
  if(dialogType==='pause'&&match) {
    match.setPaused(false)
    setMatchMusic('basketball',true)
  }
  closeModal()
}
modal.oncancel=e=>{e.preventDefault();dismiss()}
document.addEventListener('keydown',e=>{
  if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||modal.open||$('#menu').hidden||e.target.tagName==='INPUT')return
  if(page==='editor'){
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault()
      choose((selected+(e.key==='ArrowRight'?1:-1)+roster.length)%roster.length)
      if(e.target.matches('.role'))document.querySelectorAll('.role')[selected].focus()
      play('select')
    }else if(e.key==='Enter'&&(!e.target.closest('button,a')||e.target.matches('.role'))){
      e.preventDefault()
      $('#editor').requestSubmit()
    }else if(e.key==='Escape'&&profile)$('[data-action=back]').click()
  }else if(!e.repeat){
    const action=(page==='lobby'?{KeyE:'edit',KeyP:'practice'}:{KeyI:'invite'})[e.code]
    if(action)main.querySelector('[data-action='+action+']')?.click()
  }
})
document.addEventListener('click',async e=>{
  if(e.target===modal) {dismiss();return}
  const el=e.target.closest('button')
  if(!el)return
  unlock()
  const {role,action,size,code,slot,layout:keySet}=el.dataset
  if(role!=null){choose(+role);play('select');return}
  play('tap')
  if(size){createSize=+size;document.querySelectorAll('[data-size]').forEach(b=>b.setAttribute('aria-pressed',b===el));return}
  if(slot!=null){send('move',{index:+slot});return}
  if(code){$('#code').value=code;$('#enterCode').requestSubmit();return}
  if(keySet!=null){
    layout=+keySet
    store('layout',layout)
    if(dialogType==='pause'){closeModal();pause()} else help()
    return
  }
  switch(action) {
    case 'random': {
      const names=['閃電','疾風','飛人','天際','街頭','無影','逆風','午夜']
      const tags=['控衛','貓','快手','刺客','射手','王牌','少年','獵人']
      $('#nickname').value=names[Math.random()*8|0]+tags[Math.random()*8|0]+(10+Math.random()*90|0)
      break
    }
    case 'sound':
      sound=!sound
      setSound(sound)
      try { localStorage.setItem('sport.sound',sound?'on':'off') } catch {}
      if(sound)play('confirm')
      updateTools()
      break
    case 'full': try {await (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())}catch{toast('無法切換全螢幕')} break
    case 'help':help();break
    case 'close':dismiss();break
    case 'edit':editor();break
    case 'back':room?waitingRoom():lobby();break
    case 'create':create();break
    case 'confirmCreate':
      if(!pending){pending=send('create',{...profile,...wear(),size:createSize,public:!!$('#public')?.checked});working(pending)}
      break
    case 'join':join();break
    case 'refresh':send('list');break
    case 'invite':invitation();break
    case 'copy':
      try {await navigator.clipboard.writeText($('.url').value);toast('邀請連結已複製')}
      catch { $('.url').select();toast(document.execCommand('copy')?'邀請連結已複製':'請複製已選取的連結') }
      break
    case 'leave':send('leave');break
    case 'practice':practice();break
    case 'start':if(!pending)pending=send('start',{entrance:!!wardrobe&&wardrobe.entranceMode()!=='off'});break
    case 'pause':pause();break
    case 'quit':closeModal();stopMatch();if(room)send('leave');else lobby();break
    case 'result':closeModal();stopMatch();room?waitingRoom():practice();break
  }
})
if(profile) {lobby();if(invite)join(invite)}
else {
  editor()
  if(invite)actionAfterSave=()=>join(invite)
}
