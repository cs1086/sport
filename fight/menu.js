import { roster } from './roster.js?v=12'
import {unlock,play,setSound} from './sound.js?v=12'
import {$,square,icon,toast} from './ui.js?v=12'
import {connectRoom,roomCode} from './online.js?v=12'

let mode='cpu',side=0,level=1,sound=true
let connection,room,session
const ids=[0,1]
const sheet=$('#sheet')
const boot=$('#boot')
const joinCode=$('#joinCode')
const invited=new URL(location.href).searchParams.get('room')?.trim().toUpperCase()
if(invited && roomCode.test(invited)){
  mode='online'
  joinCode.value=invited
}
// Keep the menu responsive while the browser downloads the WebGL engine.
const arenaModule=import('./play.js?v=12').catch(error=>({error}))
// 賽後貓幣與角色小卡來自大廳共用的商城模組，載入失敗時照常對戰。
const closet=import('../closet/reward.js?v=9').catch(()=>null)
let matchKey='',shop=null,chip=null
const guest='guest' in document.documentElement.dataset
// 房間裡的對手看得到的造型，沒登入的人多一個訪客標籤。
const wear=()=>({look:shop?.look(),...(guest?{guest}:{})})
try{sound=(localStorage.getItem('sport.sound')??localStorage.getItem('rr.sound'))!=='off'}catch{}
if(!sound)setSound(false)
const tag=i=>i===0?'P1':mode==='cpu'?'CPU':'P2'
// Quick-read meters from the roster numbers, one to five pips each.
const meter=(v,lo,hi)=>Math.max(1,Math.min(5,Math.round(1+4*(v-lo)/(hi-lo))))
const stats=({damage:d,walk,jump,shot})=>[['力量',meter((d.punch+d.kick+d.special)/3,650,1000)],
  ['速度',meter(walk,2.3,3.8)],['跳躍',meter(jump,7.85,9.6)],['遠攻',meter(shot,6.9,10.5)]]
  .map(([name,v])=>`<i style="--v:${v}">${name}</i>`).join('')
const names=()=>ids.map(id=>roster[id].name)
const fighters=[...document.querySelectorAll('[data-side]')]
$('#choosing span').dataset.count=roster.length
$('#choices').setAttribute('aria-label',`角色選單，共 ${roster.length} 人`)
$('#choices').innerHTML=roster.map(({name},i)=>`<button data-id="${i}" title="${name}" aria-label="${name}"><img alt="" src="./${i}.webp"><span></span></button>`).join('')
$('#battle').insertAdjacentHTML('beforeend',icon('arrow'))
$('#createRoom').insertAdjacentHTML('afterbegin',icon('plus'))
$('#copyInvite').insertAdjacentHTML('afterbegin',icon('copy'))
function tools(){
  $('nav').innerHTML=square('help','操作說明')+square('sound',sound?'關閉音效':'開啟音效',sound?'sound':'mute')+
    (document.fullscreenEnabled?square('full',document.fullscreenElement?'離開全螢幕':'全螢幕',document.fullscreenElement?'small':'full'):'')
  if(chip)$('nav').prepend(chip)
}
document.addEventListener('fullscreenchange',tools)
tools()
// 角色小卡：頭像和貓幣，點了進商城。連線房間會互相看到造型和稱號。
closet.then(m=>{
  if(!m)return
  shop=m
  chip=document.createElement('span')
  chip.className='me'
  m.mountChip(chip,{compact:true})
  tools()
  render()
})
function render(){
  const online=mode==='online',pending=connection&&!room
  const ready=!!room?.slots[side].ready
  fighters.forEach((button,i)=>{
    const slot=room?.slots[i]
    const empty=online && i===1 && !slot
    button.disabled=online
    button.classList.toggle('vacant',empty)
    button.setAttribute('aria-pressed',i===side)
    if(empty){
      button.setAttribute('aria-label','等待對手加入')
      button.innerHTML=`<span class="tag">P2</span><span class="vacancy">?</span>
        <span class="bio"><b>等待對手</b><span class="skill">${room?'分享房號或邀請連結':'建立房間或輸入房號'}</span></span>`
      return
    }
    const {name,skill,style,description,palette}=roster[ids[i]]
    const badge=online&&slot?shop?.badge(slot.look,{visitor:slot.guest})??(slot.guest?'<i>訪客</i>':''):''
    button.dataset.flip=Boolean(i)!==(ids[i]===3)
    button.style.setProperty('--color',palette[1])
    const state=slot?.ready?'已準備':'選角中'
    const identity=online?`<small>${i===side?'你':'對手'} · ${state}</small>`:icon('edit')
    button.setAttribute('aria-label',online?`${tag(i)} ${i===side?'你':'對手'}${slot?.guest?' 訪客':''} ${name} ${state}`:`選擇 ${tag(i)} 角色，目前為${name}`)
    button.innerHTML=`<img src="./${ids[i]}.webp" alt=""><span class="tag${slot?.ready?' locked':''}">${tag(i)} ${identity}</span>${badge&&`<span class="look">${badge}</span>`}
      <span class="bio"><strong>${name}</strong>
      <span class="skill">${style}　/　${skill}</span>
      <span class="intro">${description}</span>
      <span class="stats" aria-hidden="true">${stats(roster[ids[i]])}</span></span>`
  })
  for(const button of document.querySelectorAll('[data-id]')){
    const id=Number(button.dataset.id)
    const owner=online ? (room ? room.slots.findIndex(p=>p?.character===id) : ids[side]===id?side:-1) : ids.indexOf(id)
    button.disabled=!!pending || ready || owner!==-1 && owner!==side && online
    button.setAttribute('aria-pressed',ids[side]===id)
    button.querySelector('span').textContent=owner<0?'':tag(owner)
  }
  for(const b of document.querySelectorAll('#select [data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode)
  for(const b of document.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',Number(b.dataset.level)===level)
  $('#choosing span').textContent=online ? (ready?'角色已鎖定':'選擇你的角色') : `選擇 ${tag(side)} 角色`
  $('#directions').hidden=online
  $('#switch').hidden=online
  $('#switch').innerHTML=`${icon('rotate')}切換至 ${tag(1-side)}`
  $('#level').hidden=mode!=='cpu'
  $('#friends').hidden=mode!=='versus'
  $('#battle').hidden=online
  $('#online').hidden=$('#roomStatus').hidden=!online
  $('#createRoom').hidden=!online||!!connection
  $('#ready').hidden=!room
  $('#cancelRoom').hidden=$('#connecting').hidden=!pending
  $('#joinForm').hidden=!!connection
  $('#room').hidden=!room
  $('#roomCode').textContent=room?.code??''
  $('#ready').setAttribute('aria-pressed',ready)
  $('#ready').innerHTML=ready?'取消準備':`準備對戰 ${icon('check')}`
  $('#roomStatus').textContent=room ? (!room.slots[1]?'等待對手加入':ready?'等待對手準備':room.slots[1-side].ready?'對手已準備':'雙方準備後開打') :
    pending?'正在連線…':joinCode.value?'確認房號後加入':'好友連線 1 對 1'
}
function choose(id){
  if(connection){
    if(!room || room.slots[side].ready || room.slots[1-side]?.character===id)return
    connection.send({type:'profile',character:id,ready:false,...wear()})
  }else{
    if(ids[1-side]===id)ids[1-side]=ids[side]
    ids[side]=id
    render()
  }
  play('select')
}
function show(title,body){
  if(sheet.contains($('#toast')))document.body.append($('#toast'))
  sheet.innerHTML=square('close','關閉')+`<h2 id="dialog-title">${title}</h2>${body}`
  sheet.showModal()
  sheet.scrollTop=0
}
function help(){
  const online=mode==='online'
  const versus=mode==='versus'
  show('操作說明',`
    <p>${online?'建立房間後把房號或邀請連結分享給好友。各自選擇不同角色，雙方按下準備就會開打。房主離開時房間會關閉。':'點左右大圖切換要選角的一方，再點下方角色。鍵盤可按左右鍵選角、上下鍵換邊。選到對方角色時，兩人交換。'}每回合 99 秒，先拿兩勝即可獲勝。</p>
    <table><thead><tr><th>操作</th><th>${versus?'P1':'按鍵'}</th>${versus?'<th>P2</th>':''}</tr></thead><tbody>
    ${[['移動','← / →','J / L'],['跳躍 / 蹲下','↑ / ↓','I / K'],['衝刺','A','U'],['拳 / 踢','Q / W','7 / 8'],['必殺技','E','9'],['超必殺','R','0']].map(([a,b,c])=>`<tr><th>${a}</th><td>${b}</td>${versus?`<td>${c}</td>`:''}</tr>`).join('')}
    </tbody></table>
    <p>${versus?'P1 ':''}也可用 1、2、3、4 代替 Q、W、E、R。按住後退可防禦，蹲著後退可擋低踢。連按兩次左或右可衝刺。命中後依序接拳、踢、必殺，能量滿時可接超必殺。</p>
    <p>觸控裝置直接按畫面按鈕。${online?'雙方使用相同鍵位。按 Esc 開啟選單時對戰仍會繼續。':'按 Esc 暫停。'}按 V 隱藏或顯示介面。</p>`)
}
function menu(){
  session?.match?.dispose()
  session=null
  boot.hidden=true
  $('#fight').hidden=true
  delete $('#fight').dataset.mode
  $('#fight').replaceChildren()
  $('#select').hidden=false
  render()
}

function leaveRoom(message){
  connection?.close()
  room=connection=null
  if(side===1)ids.reverse()
  side=0
  sheet.close()
  menu()
  if(message)toast(message)
}
function receive(packet){
  switch(packet.type){
    case 'connecting':$('#connecting').textContent=packet.message;break
    case 'signal':toast(packet.online?'已恢復連線':'正在重新連線…');break
    case 'error':toast(packet.message);break
    case 'room':{
      const left=room?.slots[1] && !packet.slots[1]
      room=packet
      side=room.index
      room.slots.forEach((p,i)=>{if(p)ids[i]=p.character})
      if(ids[0]===ids[1])ids[1]=(ids[0]+1)%roster.length
      if(left){
        sheet.close()
        toast('對手已離開，可以再邀請好友')
      }
      menu()
      break
    }
    case 'start':
      battle(packet.state)
      break
    case 'state':
      if(session?.match)session.match.receive(packet.state)
      else if(session){
        session.state=packet.state
        if(packet.state.phase==='over')finish(packet.state.winner,packet.state)
      }
      break
  }
}
function connect(code){
  if(connection)return
  const character=ids[side]
  $('#connecting').textContent=code?'正在尋找房間…':'正在建立房間…'
  connection=connectRoom({...(code?{type:'join',code}:{type:'create'}),character,...wear()},receive,leaveRoom)
  render()
}
function toggleReady(){
  if(!room || session)return
  sheet.close()
  const {character,ready}=room.slots[side]
  connection.send({type:'profile',character,ready:!ready,...wear()})
}
async function copyInvite(){
  const code=room.code
  const link=new URL(location.pathname,location.origin)
  link.searchParams.set('room',code)
  try{
    await navigator.clipboard.writeText(link.href)
    toast('已複製邀請連結')
  }catch{
    if(room?.code!==code||session)return
    show('分享邀請連結','<p>複製下方連結傳給好友，或告訴對方房號。</p><input id="inviteLink" aria-label="邀請連結" readonly>')
    $('#inviteLink').value=link.href
    $('#inviteLink').select()
  }
}
$('#joinForm').onsubmit=e=>{
  e.preventDefault()
  unlock()
  const code=joinCode.value.normalize('NFKC').trim().toUpperCase()
  if(!roomCode.test(code)){
    toast('請確認 5 碼房號')
    joinCode.focus()
    return
  }
  joinCode.value=code
  joinCode.blur()
  connect(code)
}
window.addEventListener('pagehide',()=>{if(connection)leaveRoom()})
$('#cancelStart').onclick=()=>leaveRoom()

function finish(winner,game){
  const me=mode==='online'?side:0
  const won=winner===me
  const key=matchKey
  menu()
  const {skill,palette}=roster[ids[winner]]
  const entry=i=>`<span${i===winner?' class="won"':''}><small>${tag(i)}</small>${names()[i]}</span>`
  show(`${tag(winner)}　${names()[winner]}勝出`,`
    <div class="result" style="--color:${palette[1]}">
      <figure class="victor"><img src="./${ids[winner]}.webp" alt=""><figcaption><b>WINNER</b>${skill}</figcaption></figure>
      <div class="tally">${entry(0)}<strong>${game.score.join(' – ')}</strong>${entry(1)}</div>
      <div class="mg-slot"></div>
    </div>
    <button class="again">再戰一場</button><button data-action="close">${room?'返回房間':'返回選角'}</button>`)
  const perf=won?(game.score[1-me]?.65:1):(game.score[me]?.35:.1)
  closet.then(m=>m?.settle(sheet.querySelector('.mg-slot'),{game:'格鬥',key,won,perf,mode:mode==='versus'?'local':mode,level}))
}
async function battle(state){
  if(session || !boot.hidden || mode==='online'&&!state)return
  const ticket=session={state}
  matchKey='fight-'+Date.now().toString(36)
  sheet.close()
  boot.querySelector('span').textContent='準備上場…'
  $('#cancelStart').hidden=!room
  boot.hidden=false
  $('#select').hidden=true
  play('confirm')
  try{
    const {startFight,error}=await arenaModule
    if(ticket!==session)return
    if(error)throw error
    const online=room ? {index:side,state:ticket.state,send:input=>connection?.send({type:'input',...input})} : null
    ticket.match=startFight($('#fight'),{p1:ids[0],p2:ids[1],mode,difficulty:level,online,
      onExit:()=>room?leaveRoom():menu(),onFinish:finish})
  }catch(error){
    console.error(error)
    if(room)leaveRoom()
    else menu()
    toast('擂台載入失敗，請確認連線與 WebGL 2 支援後重新整理')
  }finally{if(ticket===session)boot.hidden=true}
}
function settings(e){
  const b=e.target.closest('button')
  if(!b || b.disabled)return
  unlock()
  const {id,level:n,side:i,mode:type,action}=b.dataset
  if(id!=null)return choose(+id)
  if(b.id==='battle'||b.matches('.again'))return room?toggleReady():battle()
  play('tap')
  if(b.id==='joinRoom')return
  if(b.id==='createRoom')return connect()
  if(b.id==='cancelRoom'||b.id==='leaveRoom')return leaveRoom()
  if(b.id==='copyInvite')return copyInvite()
  if(b.id==='ready')return toggleReady()
  if(i!=null)side=+i
  if(b.id==='switch')side=1-side
  if(type && mode!==type){
    if(connection)leaveRoom()
    mode=type
    if(mode==='online')side=0
  }
  if(n!=null)level=+n
  if(action==='help')return help()
  if(action==='close')return sheet.close()
  if(action==='full')return (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('無法切換全螢幕'))
  if(action==='sound'){
    sound=!sound
    setSound(sound)
    try{localStorage.setItem('sport.sound',sound?'on':'off')}catch{}
    tools()
    if(sound)play('confirm')
  }
  render()
}
$('#select').addEventListener('click',settings)
sheet.addEventListener('click',settings)
window.addEventListener('keydown',e=>{
  if($('#select').hidden||sheet.open||e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.isComposing||e.target===joinCode)return
  if(e.key==='Enter'&&(!e.target.closest('a,button')||e.target.closest('#choices'))){
    e.preventDefault()
    if(room)toggleReady()
    else if(mode==='online')joinCode.value?$('#joinForm').requestSubmit():connect()
    else battle()
  }
  if(e.key==='Escape'&&connection&&!room)leaveRoom()
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    const step=e.key==='ArrowLeft'?roster.length-1:1
    let id=(ids[side]+step)%roster.length
    if(room?.slots[1-side]?.character===id)id=(id+step)%roster.length
    choose(id)
    if(e.target.closest('#choices'))$('#choices [data-id="'+id+'"]').focus()
  }
  if(mode!=='online'&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();side=1-side;render()}
})
menu()
