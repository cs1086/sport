import { createGame, step, MAX_HP, MAX_METER } from './sim.js'
import { createArena } from './arena.js'
import { play, unlock, setSound } from './sound.js'

const names=['炎岱','霓羽','岳鋼','阿鏡']
const finishers=['焚天烈拳','霓光裂空','金剛震地','宇宙終結式']
const elements=['#ff7437','#46ffdc','#ffcf2d','#6df3ff']
const layouts=[
  {KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',KeyF:'punch',KeyG:'kick',KeyH:'special',KeyR:'super',ShiftLeft:'dash'},
  {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',KeyJ:'punch',KeyK:'kick',KeyL:'special',KeyI:'super',ShiftRight:'dash'}
]
const icon=(d)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`
const pauseIcon=icon('M8 5v14m8-14v14')
const cameraIcon=icon('M3 9V4h5M21 9V4h-5M3 15v5h5m13-5v5h-5M8 12h8')
function profile(id,i,tag){
  return `<div class="combatant side${i}" data-player="${i}">
    <div class="portrait" data-fighter="${id}"><img alt=""></div>
    <div class="details">
      <div class="nameplate"><b>${tag}</b><strong>${names[id]}</strong><span class="rounds"><i></i><i></i></span></div>
      <div class="health" role="meter" aria-label="${tag} 體力" aria-valuemin="0" aria-valuemax="${MAX_HP}"><i></i><b></b></div>
      <div class="readout"><span class="hp"></span><span class="spacer"></span></div>
    </div>
  </div>`
}
// Downsample the illustrated halftones before skewing the frame at HUD scale.
function paintPortrait(target,id){
  const image=new Image()
  image.onload=()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=192
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingQuality='high'
    if(id===3){ ctx.translate(192,0);ctx.scale(-1,1) }
    ctx.drawImage(image,0,0,192,192)
    target.src=canvas.toDataURL()
  }
  image.src='./'+id+'.webp'
}
function panel(i,tag){
  return `<div class="power-bar side${i}">
    <div><b>SUPER</b><span></span></div><div class="tank" aria-label="${tag} 超必殺能量" role="meter" aria-valuemin="0" aria-valuemax="${MAX_METER}"><i></i></div>
  </div>`
}
function controller(index) {
  return `<div class="fight-pad pad${index}" data-pad="${index}">
    <div class="pad-directions">${['up','left','down','right'].map((dir,i)=>
      `<button type="button" aria-label="${['跳躍','向左','蹲下','向右'][i]}" data-dir="${dir}">${icon('M5 15l7-7 7 7')}</button>`).join('')}</div>
    <div class="pad-strikes">${['punch','kick','special','super','dash'].map((type,i)=>
      `<button type="button" data-action="${type}">${['拳','踢','必殺','超必殺','衝刺'][i]}</button>`).join('')}</div>
    </div>`
}
function controls(index) {
  const keys=index?['← →','↑','↓','J','K','L','I','右 Shift']:['A D','W','S','F','G','H','R','左 Shift']
  return `<div class="command-row"><strong>P${index+1}</strong>${keys.map((key,i)=>
    `<span><kbd>${key}</kbd>${['移動','跳躍','蹲下','拳','踢','必殺','超必殺','衝刺'][i]}</span>`).join('')}</div>`
}
function layout(ids,versus) {
  const tags=['P1',versus?'P2':'CPU']
  return `<div class="stage">
    <div class="rooftop"></div>
    <canvas class="actors" aria-label="屋頂擂台"></canvas>
    <canvas class="effects" aria-hidden="true"></canvas>
    <div class="impact-text" aria-live="polite"><strong></strong><small></small></div>
    <div class="bell"><strong></strong><small></small></div>
    <div class="combo side0"></div><div class="combo side1"></div>
  </div>
  <div class="battle-hud">
    ${profile(ids[0],0,tags[0])}
    <div class="clock-face"><strong id="clock">99</strong><small></small></div>
    ${profile(ids[1],1,tags[1])}
  </div>
  <div class="power-strip">${panel(0,tags[0])}${panel(1,tags[1])}</div>
  <div class="fight-tools">
    <button id="cinema" title="隱藏介面（V）" aria-label="隱藏介面">${cameraIcon}</button>
    <button id="pause" aria-label="暫停" title="暫停（Esc）">${pauseIcon}</button>
  </div>
  <div class="fight-input">${controller(0)}${versus?controller(1):''}</div>
  <dialog class="hold" aria-labelledby="pause-title">
    <span>TIME OUT</span><h2 id="pause-title">暫停對戰</h2>
    <div class="command-list">${controls(0)}${versus?controls(1):''}</div>
    <p>後退防禦，蹲著後退可擋低踢。連按兩次方向鍵可衝刺。<br>命中後接招，依序按拳、踢、必殺、超必殺。</p>
    <button id="resume">繼續對戰</button>
    <div><button id="restart">重新開始</button><button id="quit">返回選角</button></div>
  </dialog>`
}

// All press edges survive at least one fixed step, including quick mobile taps.
function inputFor(root,versus,signal,togglePause,toggleHud) {
  const held=new Map()
  const taps=[new Set(),new Set()]
  const pads=[...root.querySelectorAll('.fight-pad')]
  function sync(){
    for(const [i,pad] of pads.entries()){
      for(const b of pad.querySelectorAll('button')) {
        const key=b.dataset.dir || b.dataset.action
        b.classList.toggle('pressed',[...held.values()].some(q=>q.i===i&&q.key===key))
      }
    }
  }
  function clear(){held.clear();for(const t of taps)t.clear();sync()}
  function set(source,i,key){
    if(held.get(source)?.key===key)return
    if(key){held.set(source,{i,key});taps[i].add(key)}
    else held.delete(source)
    sync()
  }
  const listens={signal}
  for(const [i,pad] of pads.entries()){
    pad.addEventListener('pointerdown',e=>{
      const button=e.target.closest('button')
      if(e.button!==0||!button)return
      e.preventDefault()
      pad.setPointerCapture(e.pointerId)
      set(e.pointerId,i,button.dataset.dir||button.dataset.action)
    },listens)
    pad.addEventListener('pointermove',e=>{
      if(!pad.hasPointerCapture(e.pointerId))return
      const button=document.elementFromPoint(e.clientX,e.clientY)?.closest('button')
      if(button&&pad.contains(button))set(e.pointerId,i,button.dataset.dir||button.dataset.action)
    },listens)
    pad.addEventListener('contextmenu',e=>e.preventDefault(),listens)
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture']) {
    window.addEventListener(name,e=>{if(held.has(e.pointerId))set(e.pointerId)},listens)
  }
  window.addEventListener('keydown',e=>{
    if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
    if(e.code==='Escape'){
      e.preventDefault()
      togglePause()
      return
    }
    if(root.querySelector('dialog[open]'))return
    if(e.code==='KeyV'){toggleHud();return}
    const second=layouts[1][e.code]
    const key=layouts[0][e.code]||((versus||e.code.startsWith('Arrow'))&&second)
    if(!key)return
    e.preventDefault()
    unlock()
    set(e.code,versus&&second?1:0,key)
  },listens)
  window.addEventListener('keyup',e=>{if(held.has(e.code))set(e.code)},listens)
  return {clear,sample(){
    return taps.map((batched,i)=>{
      const state={}
      for(const key of batched)state[key]=true
      batched.clear()
      for(const q of held.values())if(q.i===i)state[q.key]=true
      state.x=Number(!!state.right)-Number(!!state.left)
      return state
    })
  }}
}

function display(root,ids) {
  const $=s=>root.querySelector(s)
  const banner=$('.bell')
  const message=$('.impact-text')
  const clock=$('#clock')
  const hud=ids.map((id,i)=>{
    const side='.side'+i
    const life=$(side+' .health')
    const meter=$(side+' .tank')
    const pad=$('.pad'+i)
    return {
      life,damage:life.querySelector('i'),fill:life.querySelector('b'),
      hp:$(side+' .hp'),rounds:[...root.querySelectorAll(side+' .rounds i')],
      meter,gauge:meter.querySelector('i'),value:$('.power-bar'+side+' span'),
      combo:$('.combo'+side),pad,superKey:pad?.querySelector('[data-action="super"]'),
      dash:pad?.querySelector('[data-action="dash"]')
    }
  })
  let bullTime=0,bannerTime=0,lastRound=0
  function print(el,text,sub){
    el.querySelector('strong').textContent=text
    el.querySelector('small').textContent=sub
    el.classList.remove('show')
    void el.offsetWidth
    el.classList.add('show')
  }
  function bell(text,sub,time) {
    bannerTime=time
    print(banner,text,sub)
  }
  function move(text,sub,i,duration){
    bullTime=duration
    message.style.setProperty('--accent',elements[ids[i]])
    message.classList.toggle('legend',ids[i]===3)
    print(message,text,sub)
  }
  return function update(g,events,dt){
    root.dataset.phase=g.phase
    root.dataset.score=g.score.join('-')
    root.dataset.round=g.round
    root.dataset.hitstop=String(g.hitstop)
    clock.textContent=String(Math.ceil(g.time)).padStart(2,'0')
    clock.classList.toggle('danger',g.time<11)
    if(lastRound!==g.round || g.phase==='ready' && g.timer>1.99 && bannerTime<=0){
      lastRound=g.round
      $('.clock-face small').textContent='ROUND '+g.round
      bell('ROUND '+g.round,'先贏兩回合',1.55)
    }
    bullTime-=dt
    bannerTime-=dt
    for(const e of events){
      const id=ids[e.player]
      if(e.kind==='start')bell('FIGHT!','',.54)
      if(e.kind==='super')move(finishers[id],'SUPER',e.player,.56)
      if(e.kind==='hit'&&id===3){
        const line={punch:'天雷崩拳',kick:'星河碎踢',special:'極光滅世波',super:finishers[id]}
        move(line[e.move],e.move==='super'?'好像有點痛':'小小擦傷',e.player,.78)
      }
      if(e.kind==='ko'){
        bullTime=0
        bell(e.text,g.winner<0?'重新對戰':names[ids[g.winner]]+' 勝',1.55)
      }
    }
    if(bullTime<=0)message.classList.remove('show')
    if(bannerTime<=0)banner.classList.remove('show')
    for(let i=0;i<2;i++){
      const p=g.players[i],view=hud[i]
      const life=p.hp/MAX_HP
      const full=p.meter>=MAX_METER
      if(view.life.getAttribute('aria-valuenow')!==String(p.hp)){
        view.life.setAttribute('aria-valuenow',p.hp)
        view.hp.textContent=String(p.hp)
        view.life.classList.toggle('low',life<.25)
        view.damage.style.transform=view.fill.style.transform='scaleX('+life+')'
      }
      if(view.meter.getAttribute('aria-valuenow')!==String(p.meter)){
        view.meter.setAttribute('aria-valuenow',p.meter)
        view.meter.parentElement.classList.toggle('full',full)
        view.gauge.style.transform='scaleX('+p.meter/MAX_METER+')'
        view.value.textContent=full?'MAX':Math.floor(p.meter)+'%'
        if(view.superKey)view.superKey.disabled=!full
      }
      if(view.dash)view.dash.disabled=p.dashCD>0
      view.rounds.forEach((pip,j)=>pip.classList.toggle('won',g.score[i]>j))
      view.combo.hidden=p.combo<2||g.phase!=='play'
      const key=p.combo+'-'+p.chainDamage
      if(!view.combo.hidden&&view.combo.dataset.n!==key){
        view.combo.dataset.n=key
        view.combo.innerHTML='<b>'+p.combo+'</b> HITS<small>'+p.chainDamage+' 傷害</small>'
      }
      root.dataset['p'+(i+1)]=p.action
    }
  }
}

function soundEvent(e,ids){
  if(e.kind==='hit'){
    play(e.move==='punch'?'rebound':'block')
    if(ids[e.player]===3)play('miss')
    if(e.move==='super')play('score')
  }else {
    const sfx={swing:'shot',block:'steal',jump:'pass',launch:'shot',clash:'miss',dash:'pass',ko:'confirm',win:'win',start:'start',super:'score'}
    if(sfx[e.kind])play(sfx[e.kind])
  }
}

export function startFight(root,{p1,p2,mode,difficulty,onExit,onFinish}) {
  const ids=[p1,p2], versus=mode==='versus'
  const settings={characters:ids,bots:[false,!versus],difficulty}
  let g=createGame(settings)
  root.hidden=false
  root.dataset.mode=mode
  root.dataset.hud='on'
  root.innerHTML=layout(ids,versus)
  const $=s=>root.querySelector(s)
  ids.forEach((id,i)=>paintPortrait($('.side'+i+' .portrait img'),id))
  const controller=new AbortController()
  const signal=controller.signal
  const stage=$('.stage')
  const dialog=$('.hold')
  const arena=createArena(stage)
  let update=display(root,ids)
  let frame, stopped=false,paused=false,last=0,accum=0,serial=0
  const cinematic=()=>root.dataset.hud==='off'
  function toggleHud(){
    root.dataset.hud=cinematic()?'on':'off'
    input.clear()
  }
  function togglePause(){
    if(stopped)return
    paused=!paused
    input.clear()
    root.dataset.paused=String(paused)
    if(paused){
      root.dataset.hud='on'
      dialog.showModal()
      $('#resume').focus()
    }else{
      dialog.close()
      last=0
    }
    play('tap')
  }
  const input=inputFor(root,versus,signal,togglePause,toggleHud)
  const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal})
  listen($('#cinema'),'click',toggleHud)
  listen(stage,'pointerdown',()=>{ if(cinematic())toggleHud() })
  listen($('#pause'),'click',togglePause)
  listen($('#resume'),'click',togglePause)
  listen(dialog,'cancel',e=>{e.preventDefault();if(paused)togglePause()})
  listen($('#quit'),'click',()=>{dispose();onExit()})
  listen($('#restart'),'click',()=>{
    g=createGame(settings)
    accum=serial=0
    update=display(root,ids)
    togglePause()
  })
  listen(root,'pointerdown',unlock)
  listen(window,'blur',()=>{ if(!paused&&!stopped)togglePause() })
  listen(document,'visibilitychange',()=>{ if(document.hidden&&!paused&&!stopped)togglePause() })
  try{setSound((localStorage.getItem('sport.sound')??localStorage.getItem('rr.sound'))!=='off')}catch{}
  unlock()
  function dispose() {
    if(stopped)return
    stopped=true
    cancelAnimationFrame(frame)
    controller.abort()
    if(dialog.open)dialog.close()
    arena.dispose()
  }
  function animate(now) {
    if(stopped)return
    if(!paused){
      const dt=last?Math.min(.1,(now-last)/1000):0
      last=now
      accum+=dt
      while(accum>=1/60){
        step(g,input.sample())
        accum-=1/60
      }
      const events=g.events.filter(e=>e.id>serial)
      serial=g.serial
      for(const event of events)soundEvent(event,ids)
      update(g,events,dt)
      arena.update(g,dt,events,cinematic())
      if(g.phase==='over'){
        dispose()
        onFinish(g.winner,g)
        return
      }
    }
    frame=requestAnimationFrame(animate)
  }
  root.dataset.paused='false'
  animate(0)
  return {dispose}
}
