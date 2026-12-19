import {unlock,play,setSound} from './sound.js'
import {$,square,icon,toast} from './ui.js'

const roster=[
  ['炎岱','焚天烈拳','均衡型','近身連擊與遠距火拳兼備。','#ff5734'],
  ['霓羽','霓光裂空','速度型','快速切入，用連踢壓制對手。','#46ffdc'],
  ['岳鋼','金剛震地','重裝型','鐵拳威力強大，出招較慢。','#ffd236'],
  ['阿鏡','宇宙終結式','隱藏高手','氣勢滿分，傷害只有炎岱的 1/10。','#74dcff']
]
let mode='cpu',side=0,level=1,sound=true
const ids=[0,1]
const sheet=$('#sheet')
const boot=$('#boot')
// Keep the menu responsive while the browser downloads the WebGL engine.
const arenaModule=import('./play.js').catch(error=>({error}))
try{sound=(localStorage.getItem('sport.sound')??localStorage.getItem('rr.sound'))!=='off'}catch{}
if(!sound)setSound(false)
const tag=i=>i===0?'P1':mode==='cpu'?'CPU':'P2'
const names=()=>ids.map(id=>roster[id][0])
const fighters=[...document.querySelectorAll('[data-side]')]
$('#choices').innerHTML=roster.map(([name],i)=>`<button data-id="${i}" title="${name}" aria-label="${name}"><img alt="" src="./${i}.webp"><span></span></button>`).join('')
$('#battle').insertAdjacentHTML('beforeend',icon('arrow'))
function tools(){
  $('nav').innerHTML=square('help','操作說明')+square('sound',sound?'關閉音效':'開啟音效',sound?'sound':'mute')+
    (document.fullscreenEnabled?square('full',document.fullscreenElement?'離開全螢幕':'全螢幕',document.fullscreenElement?'small':'full'):'')
}
document.addEventListener('fullscreenchange',tools)
tools()
function render(){
  fighters.forEach((button,i)=>{
    const [name,skill,style,desc,color]=roster[ids[i]]
    button.dataset.flip=Boolean(i)!==(ids[i]===3)
    button.style.setProperty('--color',color)
    button.setAttribute('aria-label',`選擇 ${tag(i)} 角色，目前為${name}`)
    button.setAttribute('aria-pressed',i===side)
    button.innerHTML=`<img src="./${ids[i]}.webp" alt=""><span class="tag">${tag(i)} ${icon('edit')}</span>
      <span class="bio"><strong>${name}</strong>
      <span class="skill">${style}　/　${skill}</span>
      <span class="intro">${desc}</span></span>`
  })
  for(const button of document.querySelectorAll('[data-id]')){
    const id=Number(button.dataset.id)
    button.setAttribute('aria-pressed',ids[side]===id)
    button.querySelector('span').textContent=ids[0]===id?tag(0):ids[1]===id?tag(1):''
  }
  for(const b of document.querySelectorAll('#select [data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode)
  for(const b of document.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',Number(b.dataset.level)===level)
  $('#choosing').innerHTML=`<span>選擇 ${tag(side)} 角色</span><button id="switch">${icon('rotate')}切換至 ${tag(1-side)}</button>`
  $('#level').hidden=mode!=='cpu'
  $('#friends').hidden=mode==='cpu'
}
function choose(id){
  if(ids[1-side]===id)ids[1-side]=ids[side]
  ids[side]=id
  render()
  play('select')
}
function show(title,body){
  sheet.innerHTML=square('close','關閉')+`<h2 id="dialog-title">${title}</h2>${body}`
  sheet.showModal()
  sheet.scrollTop=0
}
function help(){
  show('操作說明',`
    <p>點左右大圖切換要選角的一方，再點下方角色。選到對方角色時，兩人交換。每回合 99 秒，先拿兩勝即可獲勝。</p>
    <table><thead><tr><th>操作</th><th>P1</th><th>P2</th></tr></thead><tbody>
    ${[['移動','A / D','← / →'],['跳躍 / 蹲下','W / S','↑ / ↓'],['衝刺','左 Shift','右 Shift'],['拳 / 踢','F / G','J / K'],['必殺技','H','L'],['超必殺','R','I']].map(([a,b,c])=>`<tr><th>${a}</th><td>${b}</td><td>${c}</td></tr>`).join('')}
    </tbody></table>
    <p>後退防禦，蹲著後退可擋低踢。方向鍵連按兩下可衝刺。命中後連按拳、踢、必殺，能量滿時可接超必殺。</p>
    <p>觸控裝置直接按畫面按鈕。鍵盤按 Esc 暫停，V 隱藏或顯示介面。</p>`)
}
function menu(){
  $('#fight').hidden=true
  $('#fight').replaceChildren()
  $('#select').hidden=false
  render()
}
async function battle(){
  if(!boot.hidden)return
  sheet.close()
  boot.querySelector('span').textContent='準備上場…'
  boot.hidden=false
  $('#select').hidden=true
  play('confirm')
  try{
    const {startFight,error}=await arenaModule
    if(error)throw error
    startFight($('#fight'),{p1:ids[0],p2:ids[1],mode,difficulty:level,onExit:menu,
      onFinish(winner,game){
        menu()
        show(`${tag(winner)}　${names()[winner]}勝出`,`
          <div class="result"><span>${names()[0]}</span><strong>${game.score.join(' – ')}</strong><span>${names()[1]}</span></div>
          <button class="again">再戰一場</button><button data-action="close">返回選角</button>`)
      }
    })
  }catch(error){
    console.error(error)
    menu()
    toast('擂台載入失敗，請確認連線與 WebGL 2 支援後重新整理')
  }finally{boot.hidden=true}
}
function settings(e){
  const b=e.target.closest('button')
  if(!b)return
  unlock()
  const {id,level:n,side:i,mode:type,action}=b.dataset
  if(id!=null)return choose(+id)
  if(b.id==='battle'||b.matches('.again'))return battle()
  play('tap')
  if(i!=null)side=+i
  if(b.id==='switch')side=1-side
  if(type)mode=type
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
  if($('#select').hidden||sheet.open||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
  if(e.key==='Enter'&&!e.target.closest('a,button'))battle()
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    choose((ids[side]+(e.key==='ArrowLeft'?3:1))%4)
  }
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();side=1-side;render()}
})
menu()
boot.hidden=true
