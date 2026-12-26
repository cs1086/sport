import {config as c} from './config.js?v=12'
import {lineup,cleanName} from './roster.js?v=12'
import {pagesChannel} from './peer.js?v=12'
import {createGame} from './sim.js?v=12'
import {startMatch} from './match.js?v=12'
import {play,unlock,setSound,setMatchMusic} from './sound.js?v=12'
import {$,icon,escape,square,toast} from './ui.js?v=12'

const pages = document.documentElement.hasAttribute('data-pages')
const modal = $('dialog')
const nameField = $('#nickname')
const art = index => '../art/'+c.id+(index||'')+'.webp'
const store = (key,value) => { try {localStorage.setItem(key,value)} catch {} }
const read = key => { try {return localStorage.getItem(key)} catch {return null} }
const code = new URL(location.href).searchParams.get('room')?.toUpperCase()
// 賽後貓幣與角色小卡來自大廳共用的商城模組，載入失敗時比賽照常進行。
const closet = import('../closet/reward.js?v=9').catch(() => null)
const guest = 'guest' in document.documentElement.dataset
// 商城買的造型穿上場：3D 紙娃娃和開賽前的上場亮相，載入失敗就用原本的球員。
let wardrobe = null, openings = 0
const dressing = closet.then(m => m && Promise.all(['avatar','entrance','opening'].map(name => import('../closet/'+name+'.js?v=8')))).then(parts => { if (parts) wardrobe = Object.assign({}, ...parts) }).catch(() => {})
// 真人模組先在選單背景下載，按開始時就已經穿好。
const fitting = () => dressing.then(() => shop && wardrobe?.prepare?.(shop.look())).catch(() => {})
function entrance(){
  if ((wardrobe?.entranceMode?.() ?? 'off')==='off') return null
  return openings++ ? 'brief' : 'full'
}
const PERF = {goals:.3,assists:.2,shots:.04,tackles:.08,kills:.1,digs:.05,blocks:.15}
let matchKey = '', shop = null, chip = null
let sound = (read('sport.sound') ?? read('rr.sound')) !== 'off'
let role=0, room=null, starting=null, channel, online=false, busy=false, lan='', match, dialogType, retry
let keys=read('sport.keys')==='wasd'
const bindings=()=>keys ? ['WASD','L','K','J'] : ['方向鍵','A','S','D']
const profile=()=>({name:cleanName(nameField.value)||'小貓',character:role,...(shop?{look:shop.look()}:{}),...(guest?{guest}:{})})
nameField.value||=read('sport.nickname')||'小貓'
document.documentElement.style.setProperty('--left',c.colors[0])
document.documentElement.style.setProperty('--right',c.colors[1])
if(!sound)setSound(false)
document.addEventListener('pointerdown',unlock)
document.addEventListener('keydown',unlock)
function tools(){
  $('nav').innerHTML=square('help','操作說明')+square('sound',sound?'關閉音效':'開啟音效',sound?'sound':'mute')+
    (document.fullscreenEnabled?square('full',document.fullscreenElement?'離開全螢幕':'全螢幕',document.fullscreenElement?'small':'full'):'')
  if(chip)$('nav').prepend(chip)
}
tools()
// 角色小卡：頭像和貓幣，點了進商城。連線房間會互相看到造型和稱號。
closet.then(m=>{
  if(!m)return
  shop=m
  fitting();m.subscribe(fitting)
  chip=document.createElement('span')
  chip.className='me'
  m.mountChip(chip,{compact:true})
  tools()
  renderRoom()
})
document.addEventListener('fullscreenchange',tools)
$('#rules').textContent=c.rules
$('#venue').textContent=c.court+'   /   '+c.en
$('#art').innerHTML=c.roles.map((_,i)=>`<img src="${art(i)}" alt="">`).join('')
$('#roles').innerHTML=c.roles.map(([title,pos],i)=>
  `<button data-role="${i}"><img src="${art(i)}" alt=""><span>${title}<i>${pos}</i></span></button>`).join('')
function choose(index){
  role=index
  store(c.id+'.role',index)
  $('#roles').querySelectorAll('button').forEach((el,i)=>{
    el.setAttribute('aria-pressed',index===i)
    $('#art').children[i].classList.toggle('active',i===index)
  })
  const [,,style,hint]=c.roles[index]
  $('#ability').innerHTML=icon('bolt')+`<b>${style}</b>${hint}`
}
choose(Math.max(0,[0,1,2].indexOf(Number(read(c.id+'.role')))))
$('#create').insertAdjacentHTML('afterbegin',icon('plus'))
$('#join').insertAdjacentHTML('afterbegin',icon('join'))
$('#solo').innerHTML='快速開打'+icon('arrow')
for(const id of ['solo','create','join'])$('#'+id).disabled=false
nameField.onchange=()=>store('sport.nickname',profile().name)
const kickers={help:'HOW TO PLAY',join:'JOIN ROOM',invite:'INVITE',pending:'ROOM',pause:'TIME OUT'}
// Title and close share one header row; the English kicker matches the menu.
function show(type,title,body,kicker=kickers[type]){
  dialogType=type
  modal.dataset.type=type
  delete modal.dataset.outcome
  modal.innerHTML=`<div class="sheet-head"><div>${kicker?`<span class="kicker">${kicker}</span>`:''}<h2 id="title">${title}</h2></div>`+
    (type==='result'?'':square('close','關閉'))+'</div>'+body
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function close(){
  if(dialogType==='pending'||dialogType==='join'){
    if(busy) channel?.cancel?.()
    waiting(false)
  }
  if(dialogType==='pause'&&match) {
    match.setPaused(false)
    setMatchMusic(c.id,true)
  }
  dialogType=null
  modal.close()
}
function dismiss(){
  if(dialogType==='result')return
  if(dialogType==='help'&&match)pause()
  else close()
}
modal.oncancel=e=>{e.preventDefault();dismiss()}
function help(){
  show('help','操作說明',`
    <div class="pair"><button data-layout="arrows" aria-pressed="${!keys}">方向鍵 + ASD</button><button data-layout="wasd" aria-pressed="${keys}">WASD + LKJ</button></div>
    <div class="commands">${bindings().map((k,i)=>`<div><kbd>${k}</kbd>${i===0?'移動':c.keys[i-1]}</div>`).join('')}</div>
    ${c.help.map(line=>`<p>${line.replace(/\b[ASD]\b/g,k=>bindings()[' ASD'.indexOf(k)])}</p>`).join('')}
    <p>手機使用左側搖桿和右側動作鍵。橫向視野更廣。</p>`)
  wardrobe?.mountSetting(modal)
}
function waiting(value){
  busy=value
  $('#create').disabled=value
  if($('#joinForm'))$('#joinForm button').disabled=value
}
function feedback(message){
  if($('#notice'))$('#notice').textContent=message
  else toast(message)
}
function status(){
  $('#connection').textContent=pages?'支援好友連線':online?'伺服器已連線':'重新連線中'
  $('#connection').classList.toggle('online',online)
}
function send(type,data={}){
  if(channel?.readyState!==1){toast('尚未連上伺服器，請稍候');return false}
  channel.send(JSON.stringify({type,...data}))
  return true
}
function join(){
  show('join','加入房間',`<form id="joinForm">
    <label>球員名稱<input id="guest" maxlength="12" value="${escape(profile().name)}" required></label>
    <label>五碼房號<input id="code" placeholder="ABCDE" maxlength="5" autocomplete="off" value="${escape(code||'')}" required></label>
    <p id="notice" role="status"></p><button class="solid" type="submit">加入</button></form>`)
  $('#joinForm').onsubmit=e=>{
    e.preventDefault()
    const key=$('#code').value.normalize('NFKC').trim().toUpperCase()
    if(!/^[A-Z2-9]{5}$/.test(key))return feedback('請確認五碼房號')
    nameField.value=$('#guest').value
    store('sport.nickname',profile().name)
    if(!busy&&send('join',{...profile(),code:key})){
      waiting(true)
      feedback('正在加入房間…')
    }
  }
  if(!code)$('#code').focus()
}
function invitation(){
  const url=new URL('./',location.href)
  url.searchParams.set('room',room.code)
  if(pages)url.searchParams.set('openExternalBrowser','1')
  show('invite','邀請好友',`
    <div class="bigCode">${escape(room.code)}</div>
    ${lan?'<div class="pair"><button data-host="local" aria-pressed="true">這台電腦</button><button data-host="lan" aria-pressed="false">同一 Wi-Fi</button></div>':''}
    <p>分享連結，或請好友在貓哥${c.name}輸入房號。</p>
    <input aria-label="邀請連結" id="inviteURL" readonly value="${escape(url.href)}">
    <button class="solid" id="copy">${icon('copy')}複製連結</button>`)
  for(const el of modal.querySelectorAll('[data-host]'))el.onclick=()=>{
    url.hostname=el.dataset.host==='lan'?lan:location.hostname
    $('#inviteURL').value=url.href
    for(const btn of modal.querySelectorAll('[data-host]'))btn.setAttribute('aria-pressed',el===btn)
  }
  $('#copy').onclick=async()=>{
    const field=$('#inviteURL')
    field.select()
    try {await navigator.clipboard.writeText(field.value);toast('已複製邀請連結')}
    catch {toast('請長按或按 Ctrl / ⌘ + C 複製')}
  }
}
// 座位上的稱號：顏色跟著稱號等級。沒登入的人掛訪客標籤，不放頭像，大家都是同一個預設造型，位置留給名字。
function rank(slot){
  if(slot.guest)return '<em class="rank guest">訪客</em>'
  const r=slot.look&&shop?.rankOf(slot.look)
  return r?`<em class="rank" style="--mg-rank:${r.color}">${r.name}</em>`:''
}
function renderRoom(){
  $('#setup').hidden=!!room
  $('#room').hidden=!room
  if(!room)return
  const {slots,host,index,code}=room
  const team=t=>`<div class="team" style="--team:${c.colors[t]}">
    <h3>${c.teams[t]}</h3>${[t,t+2,t+4].map(i=>{
      const slot=slots[i]
      return `<button data-seat="${i}" class="${i===index?'self':''}" ${slot?'disabled':''}>
        ${slot?`<img src="${art(slot.character)}" alt=""><span>${escape(slot.name)}<small>${c.roles[slot.character][0]}${rank(slot)||(i===index?' · 你':'')}</small></span>${slot.look&&shop&&!slot.guest?shop.badge(slot.look,{label:slot.name}):''}${host===i?icon('crown'):''}` : icon('plus')+'空位'}
      </button>`
    }).join('')}</div>`
  $('#room').innerHTML=`<div class="eyebrow">3 VS 3</div>
    <h2>好友對戰 <small id="people">${slots.filter(Boolean).length} / 6</small></h2>
    <div class="roomcode">房號 <strong id="roomKey">${escape(code)}</strong><button id="invite">${icon('copy')}邀請好友</button></div>
    <div class="pair">${team(0)}${team(1)}</div>
    <p>點選空位換隊，開賽時由電腦補齊陣容。</p>
    <div class="pair"><button id="leave">離開房間</button><button class="solid" id="start" ${host!==index?'disabled':''}>${host===index?'開始比賽':'等待隊長'}</button></div>`
}
function pause(){
  if(!match)return
  setMatchMusic(c.id,false)
  match.setPaused(true)
  show('pause',room?'比賽選單':'比賽暫停',`
    <p>${room?'連線比賽仍在進行，離開將退出房間。':'回到球場後繼續比賽。'}</p>
    <button class="solid" data-action="close">繼續比賽</button>
    <div class="pair"><button data-action="help">${icon('help')}操作說明</button>
    <button id="audio">${icon(sound?'sound':'mute')}${sound?'關閉音效':'開啟音效'}</button></div>
    <button id="quit">${icon('back')}${room?'離開對戰':'返回大廳'}</button>`)
}
function finish(g,i){
  setMatchMusic(c.id,false)
  const win=g.winner===i%2
  const mine=g.stats?.[i]||g.players[i]
  play(win?'win':'lose')
  const club=t=>`<span class="club${t===i%2?' mine':''}" style="--team:${c.colors[t]}">${c.teams[t]}</span>`
  show('result',win?'比賽勝利':'比賽落敗',`
    <div class="result">${club(0)}<b>${g.score[0]} – ${g.score[1]}</b>${club(1)}</div>
    <div class="stats">${c.stats.map(([name,key])=>`<span><b>${mine[key]}</b>${name}</span>`).join('')}</div>
    <div class="mg-slot"></div>
    ${room?'<button id="backRoom" class="solid">返回房間</button>':'<button id="again" class="solid">再來一場</button>'}
    <button id="quit">${icon('back')}返回大廳</button>`,win?'VICTORY':'DEFEAT')
  modal.dataset.outcome=win?'win':'lose'
  const key=matchKey
  const margin=(g.score[i%2]-g.score[1-i%2])*.06
  const perf=c.stats.reduce((sum,[,stat])=>sum+(Number(mine[stat])||0)*(PERF[stat]||0),margin)
  closet.then(m=>m?.settle(modal.querySelector('.mg-slot'),{game:c.name,key,won:win,perf,mode:room?'online':'cpu'}))
}
function stop(){
  starting=null
  setMatchMusic(c.id,false)
  match?.dispose()
  match=null
  close()
  $('#match').hidden=true
  $('#menu').hidden=false
  renderRoom()
}
async function begin(g,team,index,network){
  if(match)stop()
  close()
  // 造型模組通常在選單就載好了；網路慢時最多等兩秒半。
  const ticket=starting={g}
  await Promise.race([dressing.then(()=>wardrobe?.prepareAll?.(team.filter(p=>p.look&&!p.bot).map(p=>p.look))),new Promise(done=>setTimeout(done,6000))])
  if(starting!==ticket)return
  g=ticket.g
  starting=null
  $('#menu').hidden=true
  $('#match').hidden=false
  matchKey=c.id+'-'+Date.now().toString(36)
  try {
    match=startMatch({g,team,index,network,send,bindings,pause,finish,wardrobe,opening:network?null:entrance()})
    setMatchMusic(c.id,true)
    play('start')
  }catch(error){
    console.error(error)
    if(room)send('leave')
    stop()
    toast('球場載入失敗，請使用支援 WebGL 2 的瀏覽器')
  }
}
function solo(){
  store('sport.nickname',profile().name)
  const team=lineup([profile(),null,null,null,null,null])
  const game=createGame({characters:team.map(p=>p.character),bots:team.map(p=>!!p.bot),seed:Math.floor(Math.random()*4294967296)})
  begin(game,team,0,false)
}
function receive({data}){
  const m=JSON.parse(data)
  switch(m.type){
    case 'hello': online=true;lan=m.lan||'';status();break
    case 'signal': online=m.online;status();break
    case 'connecting': feedback(m.message);break
    case 'error': waiting(false);feedback(m.message);play('error');break
    case 'room':
      if(!room){
        close()
        history.replaceState(null,'',location.pathname)
        play('confirm')
      }
      room=m
      waiting(false)
      renderRoom()
      break
    case 'start':begin(m.state,m.team,room.index,true);break
    case 'state':if(starting)starting.g=m.state;else match?.update(m.state);break
    case 'replacement':toast('離線球員已由電腦接手');break
    case 'left':room=null;stop();break
  }
}
function connect(){
  clearTimeout(retry)
  channel=pages ? pagesChannel('maoge-'+c.id+'-v1-') :
    new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/'+c.id+'/live')
  channel.onmessage=receive
  channel.onclose=()=>{
    online=false
    status()
    waiting(false)
    if(room){room=null;stop();toast('房間連線中斷')}
    retry=setTimeout(connect,1800)
  }
}
connect()
setInterval(()=>{if(room)send('ping',{at:Date.now()})},5000)
if(code)join()
function toggleSound(){
  sound=!sound
  setSound(sound)
  store('sport.sound',sound?'on':'off')
  if(sound)play('confirm')
  tools()
}
document.addEventListener('click',e=>{
  if(e.target===modal){dismiss();return}
  const button=e.target.closest('button')
  if(!button)return
  const {role:choice,action,layout,seat}=button.dataset
  if(choice!=null){choose(+choice);play('select');return}
  if(layout){keys=layout==='wasd';store('sport.keys',keys?'wasd':'arrows');help();return}
  if(seat!=null){send('move',{index:+seat});return}
  if(!button.hasAttribute('data-control'))play('tap')
  switch(action||button.id){
    case 'close':dismiss();break
    case 'sound':toggleSound();break
    case 'audio':toggleSound();pause();break
    case 'help':help();break
    case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('無法切換全螢幕'));break
    case 'solo':case 'again':solo();break
    case 'join':join();break
    case 'create':
      if(send('create',{...profile(),size:6})){
        show('pending','建立房間','<p id="notice" role="status">準備連線…</p>')
        waiting(true)
      }
      break
    case 'leave':send('leave');break
    case 'invite':invitation();break
    case 'start':send('start',{entrance:!!wardrobe&&wardrobe.entranceMode()!=='off'});break
    case 'quit':if(room)send('leave');else stop();break
    case 'backRoom':stop();break
  }
})
document.addEventListener('keydown',e=>{
  if(match||modal.open||room||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.target.matches('input'))return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    choose((role+(e.key==='ArrowLeft'?2:1))%3)
    play('select')
    if(e.target.matches('[data-role]'))$('#roles').children[role].focus()
  }else if(e.key==='Enter'&&!e.target.closest('button,a'))solo()
})
