import { roster, isFighter } from './roster.js?v=12'
import { createGame, step, MAX_HP, MAX_METER } from './sim.js?v=12'
import { createArena } from './arena.js?v=12'
import { play, unlock, setSound, setMatchMusic } from './sound.js?v=12'

const names=roster.map(f=>f.name)
const finishers=roster.map(f=>f.skill)
const elements=roster.map(f=>f.palette[1])
const layouts=[
  {
    ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',KeyA:'dash',
    KeyQ:'punch',KeyW:'kick',KeyE:'special',KeyR:'super',
    Digit1:'punch',Digit2:'kick',Digit3:'special',Digit4:'super'
  },
  {
    KeyJ:'left',KeyL:'right',KeyI:'up',KeyK:'down',KeyU:'dash',
    Digit7:'punch',Digit8:'kick',Digit9:'special',Digit0:'super'
  }
]
const icon=(d)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`
const pauseIcon=icon('M8 5v14m8-14v14')
const menuIcon=icon('M4 6h16M4 12h16M4 18h16')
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
const commands=[
  ['left right','← →','J L','移動'],['up','↑','I','跳'],['down','↓','K','蹲'],
  ['dash','A','U','衝刺'],['punch','Q','7','拳'],['kick','W','8','踢'],
  ['special','E','9','必殺'],['super','R','0','超必殺']
]
function controls(index,tag='P'+(index+1),player=null) {
  const live=player!==null
  return `<div class="command-row side${player??index}" ${live?'data-guide="'+player+'"':''}>
    <strong>${tag}</strong>${commands.map(([key,left,right,name])=>
      `<span data-bind="${key}"><kbd>${index?right:left}</kbd>${name}</span>`).join('')}
    ${live?'<span class="guard"><kbd></kbd>防禦</span>':''}</div>`
}
function legend(versus,local) {
  return `<div class="command-guide" aria-label="對戰按鍵">
    ${versus?controls(0,'P1',0)+controls(1,'P2',1):controls(0,local===null?'P1':'YOU',local??0)}
  </div>`
}

function layout(ids,versus,local) {
  const remote=local!==null
  const tags=['P1',versus||remote?'P2':'CPU']
  if(remote)tags[local]='YOU'
  const menu=remote?'對戰選單':'暫停'
  return `<div class="stage">
    <div class="rooftop"></div>
    <canvas class="actors" aria-label="屋頂擂台"></canvas>
    <canvas class="effects" aria-hidden="true"></canvas>
    <div class="impact-text" aria-live="polite"><strong></strong><small></small></div>
    <div class="bell"><strong></strong><small></small></div>
    ${[0,1].map(i=>`<div class="combo side${i}" hidden><b></b> HITS<small></small></div>`).join('')}
  </div>
  <div class="battle-hud">
    ${profile(ids[0],0,tags[0])}
    <div class="clock-face"><strong id="clock">99</strong><small></small></div>
    ${profile(ids[1],1,tags[1])}
  </div>
  <div class="power-strip">${panel(0,tags[0])}${panel(1,tags[1])}</div>
  <div class="fight-tools">
    <button id="cinema" title="隱藏介面（V）" aria-label="隱藏介面">${cameraIcon}</button>
    <button id="pause" aria-label="${menu}" title="${menu}（Esc）">${remote?menuIcon:pauseIcon}</button>
  </div>
  ${legend(versus,local)}
  <div class="fight-input">${controller(local??0)}${versus?controller(1):''}</div>
  <dialog class="hold" aria-labelledby="pause-title">
    <span>${remote?'ONLINE · P'+(local+1):'TIME OUT'}</span><h2 id="pause-title">${remote?'連線對戰進行中':'暫停對戰'}</h2>
    ${remote?'<p class="live-notice">開啟選單時對戰仍會繼續。</p>':''}
    <div class="command-list">${controls(0,remote?'YOU':'P1')+(versus?controls(1):'')}</div>
    <p>按住後退可防禦，蹲著後退可擋低踢。連按兩次左或右可衝刺。<br>命中後依序接拳、踢、必殺、超必殺。<br>${versus?'P1 ':''}也可用 1、2、3、4 代替 Q、W、E、R。</p>
    <button id="resume">繼續對戰</button>
    <div>${remote?'':'<button id="restart">重新開始</button>'}<button id="quit">${remote?'離開房間':'返回選角'}</button></div>
  </dialog>`
}

// All press edges survive at least one fixed step, including quick mobile taps.
function inputFor(root,versus,signal,togglePause,toggleHud,local,onChange) {
  const held=new Map()
  const taps=[new Set(),new Set()]
  const pads=[...root.querySelectorAll('.fight-pad')]
  const guides=[...root.querySelectorAll('[data-guide]')]
  function sync(){
    for(const pad of pads){
      const i=Number(pad.dataset.pad)
      for(const b of pad.querySelectorAll('button')) {
        const key=b.dataset.dir || b.dataset.action
        b.classList.toggle('pressed',[...held.values()].some(q=>q.i===i&&q.key===key))
      }
    }
    for(const guide of guides){
      for(const b of guide.querySelectorAll('[data-bind]')){
        b.classList.toggle('pressed',[...held.values()].some(q=>q.i===+guide.dataset.guide&&b.dataset.bind.split(' ').includes(q.key)))
      }
    }
    if(local!==null)onChange(read(local))
  }
  function clear(){held.clear();for(const t of taps)t.clear();sync()}
  function set(source,i,key){
    if(held.get(source)?.key===key)return
    if(key){held.set(source,{i,key});taps[i].add(key)}
    else held.delete(source)
    sync()
  }
  const listens={signal}
  for(const pad of pads){
    const i=Number(pad.dataset.pad)
    pad.addEventListener('pointerdown',e=>{
      const button=e.target.closest('button')
      if(e.button!==0||!button)return
      e.preventDefault()
      pad.setPointerCapture(e.pointerId)
      set(e.pointerId,i,button.dataset.dir||button.dataset.action)
    },listens)
    pad.addEventListener('pointermove',e=>{
      if(!held.has(e.pointerId)||!pad.hasPointerCapture(e.pointerId))return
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
    // Both online clients use the primary layout, even when seated on the right.
    const keyboard=versus&&layouts[1][e.code]?1:0
    const key=layouts[keyboard][e.code]
    if(!key)return
    e.preventDefault()
    unlock()
    set(e.code,local??keyboard,key)
  },listens)
  window.addEventListener('keyup',e=>{if(held.has(e.code))set(e.code)},listens)
  function read(i){
    const state={}
    for(const key of taps[i])state[key]=true
    taps[i].clear()
    for(const q of held.values())if(q.i===i)state[q.key]=true
    state.x=Number(!!state.right)-Number(!!state.left)
    return state
  }
  return {clear,sample:()=>[read(0),read(1)]}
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
    const guide=$('[data-guide="'+i+'"]')
    return {
      guide,guard:guide?.querySelector('.guard kbd'),
      guideSuper:guide?.querySelector('[data-bind=super]'),guideDash:guide?.querySelector('[data-bind=dash]'),
      backward:pad?.querySelector('[data-dir=left]'),forward:pad?.querySelector('[data-dir=right]'),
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
        view.guideSuper?.classList.toggle('charged',full)
        view.guideSuper?.classList.toggle('locked',!full)
      }
      if(view.dash){
        view.dash.disabled=p.dashCD>0
        view.guideDash.classList.toggle('locked',p.dashCD>0)
        // Guard reverses when the players cross. Mark the same input on
        // the virtual pad and on whichever keyboard the local player uses.
        const left=p.facing>0
        const second=root.dataset.mode==='versus'&&i===1
        const guardKey=second?(left?'J':'L'):(left?'←':'→')
        if(view.guard.textContent!==guardKey)view.guard.textContent=guardKey
        view.backward.classList.toggle('guard-key',left)
        view.forward.classList.toggle('guard-key',!left)
        const next=p.connected&&g.phase==='play'?
          (p.action==='punch'?'kick':p.action==='kick'?'special':p.action==='special'&&full?'super':''):''
        if(view.next!==next){
          view.next=next
          view.guide.querySelector('.follow')?.classList.remove('follow')
          view.pad.querySelector('.follow')?.classList.remove('follow')
          if(next){
            view.guide.querySelector('[data-bind="'+next+'"]').classList.add('follow')
            view.pad.querySelector('[data-action="'+next+'"]').classList.add('follow')
          }
        }
      }
      view.rounds.forEach((pip,j)=>pip.classList.toggle('won',g.score[i]>j))
      view.combo.hidden=p.combo<2||g.phase!=='play'
      const key=p.combo+'-'+p.chainDamage
      if(!view.combo.hidden&&view.combo.dataset.n!==key){
        view.combo.dataset.n=key
        view.combo.querySelector('b').textContent=p.combo
        view.combo.querySelector('small').textContent=p.chainDamage+' 傷害'
      }
      root.dataset['p'+(i+1)]=p.action
    }
  }
}

const cues=new Set(['swing','block','jump','launch','clash','dash','ko','win','start','super'])
function soundEvent(e,ids){
  if(e.kind==='hit'){
    if(['punch','kick','special','super'].includes(e.move))play(e.move==='super'?'superHit':e.move)
    if(ids[e.player]===3)play('hope')
  }else if(cues.has(e.kind))play(e.kind)
}

// Only numeric roster indices can enter the portrait URLs and HUD template.
// Text from a peer (e.g. the KO announcement) goes through textContent.
function validSnapshot(g){
  const pair=a=>Array.isArray(a)&&a.length===2
  const position=p=>Number.isFinite(p?.x)&&Number.isFinite(p.y)
  return ['ready','play','point','over'].includes(g?.phase)&&
    Number.isInteger(g.frame)&&Number.isInteger(g.serial)&&Number.isInteger(g.round)&&
    Number.isFinite(g.time)&&Number.isFinite(g.hitstop)&&
    (g.phase==='over'?[0,1]:[-1,0,1]).includes(g.winner)&&
    pair(g.score)&&g.score.every(n=>Number.isInteger(n)&&n>=0&&n<=2)&&
    pair(g.players)&&g.players.every(p=>position(p)&&isFighter(p.id)&&
      typeof p.action==='string'&&Number.isFinite(p.anim)&&Number.isFinite(p.hp)&&Number.isFinite(p.meter))&&
    Array.isArray(g.projectiles)&&g.projectiles.length<=32&&g.projectiles.every(b=>position(b)&&[0,1].includes(b.owner))&&
    Array.isArray(g.events)&&g.events.length<=12&&g.events.every(e=>Number.isInteger(e?.id)&&
      typeof e.kind==='string'&&(e.player===0||e.player===1||e.player===-1&&['ko','start'].includes(e.kind)))
}

// Smooth just the displayed poses between authoritative frames. Actions,
// gauges, impact freezes and the round clock always come from the host.
function between(previous,next,fraction){
  if(!previous||fraction>=1)return next
  const t=Math.max(0,fraction)
  const mix=(a,b)=>a+(b-a)*t
  function position(a,b){
    return {...b,x:mix(a.x,b.x),y:mix(a.y,b.y)}
  }
  const players=next.players.map((p,i)=>{
    const before=previous.players[i],view=position(before,p)
    if(before.action===p.action&&before.anim<=p.anim)view.anim=mix(before.anim,p.anim)
    return view
  })
  const projectiles=next.projectiles.map(b=>{
    const before=previous.projectiles.find(a=>a.id===b.id)
    return before?position(before,b):b
  })
  return {...next,players,projectiles}
}

export function startFight(root,{p1,p2,mode,difficulty,online,onExit,onFinish}) {
  const versus=mode==='versus',remote=mode==='online'
  const local=remote?online.index:null
  const settings={characters:[p1,p2],bots:[false,!versus&&!remote],difficulty}
  let g=remote?online.state:createGame(settings)
  if(remote&&(![0,1].includes(local)||!validSnapshot(g)))throw new Error('連線對戰資料有誤')
  const ids=g.players.map(p=>p.id)
  root.hidden=false
  root.dataset.mode=mode
  root.dataset.hud='on'
  root.innerHTML=layout(ids,versus,local)
  const $=s=>root.querySelector(s)
  ids.forEach((id,i)=>paintPortrait($('.side'+i+' .portrait img'),id))
  const controller=new AbortController()
  const signal=controller.signal
  const stage=$('.stage')
  const dialog=$('.hold')
  const arena=createArena(stage)
  let update=display(root,ids)
  let frame, stopped=false,paused=false,hold=false,last=0,accum=0,serial=0
  let previous,receivedAt=0,blendMs=0,lastInput,sentAt=0
  // Send edges immediately, including taps between display frames.
  function sendInput(state){
    const command={x:state.x,up:!!state.up,down:!!state.down,dash:!!state.dash,
      punch:!!state.punch,kick:!!state.kick,special:!!state.special,super:!!state.super}
    if(lastInput&&Object.keys(command).every(k=>lastInput[k]===command[k]))return
    lastInput=command
    sentAt=performance.now()
    online.send(command)
  }
  const cinematic=()=>root.dataset.hud==='off'
  function toggleHud(){
    root.dataset.hud=cinematic()?'on':'off'
    input.clear()
  }
  function togglePause(){
    if(stopped)return
    const opening=!dialog.open
    paused=opening&&!remote
    if(!remote)setMatchMusic('fight',!paused)
    input.clear()
    root.dataset.paused=String(paused)
    if(opening){
      root.dataset.hud='on'
      dialog.showModal()
      $('#resume').focus()
    }else{
      dialog.close()
      last=0
    }
    play('tap')
  }
  const input=inputFor(root,versus,signal,togglePause,toggleHud,local,sendInput)
  const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal})
  listen($('#cinema'),'click',toggleHud)
  listen(stage,'pointerdown',()=>{ if(cinematic())toggleHud() })
  listen($('#pause'),'click',togglePause)
  listen($('#resume'),'click',togglePause)
  listen(dialog,'cancel',e=>{e.preventDefault();if(dialog.open)togglePause()})
  listen($('#quit'),'click',()=>{dispose();onExit()})
  if(!remote)listen($('#restart'),'click',()=>{
    g=createGame(settings)
    accum=serial=0
    update=display(root,ids)
    togglePause()
  })
  listen(root,'pointerdown',unlock)
  function blur(){
    if(remote)input.clear()
    else if(!paused&&!stopped)togglePause()
  }
  listen(window,'blur',blur)
  listen(document,'visibilitychange',()=>{if(document.hidden)blur()})
  try{setSound((localStorage.getItem('sport.sound')??localStorage.getItem('rr.sound'))!=='off')}catch{}
  unlock()
  setMatchMusic('fight',true)
  function dispose() {
    if(stopped)return
    stopped=true
    setMatchMusic('fight',false)
    cancelAnimationFrame(frame)
    controller.abort()
    if(dialog.open)dialog.close()
    arena.dispose()
  }
  function present(now){
    return between(previous,g,blendMs?(now-receivedAt)/blendMs:1)
  }
  function receive(state){
    if(stopped||!remote||!validSnapshot(state)||state.frame<g.frame||
      state.players.some((p,i)=>p.id!==ids[i]))return
    const now=performance.now()
    const frames=state.frame-g.frame
    previous=frames>0&&frames<=5&&state.phase===g.phase&&state.round===g.round&&!state.hitstop?present(now):null
    receivedAt=now
    blendMs=Math.min(50,frames*1000/60)
    g=state
    if(g.phase==='over'){
      for(const e of g.events)if(e.id>serial)soundEvent(e,ids)
      dispose()
      onFinish(g.winner,g)
    }
  }
  function animate(now) {
    if(stopped)return
    if(!paused&&!hold){
      const dt=last?Math.min(.1,(now-last)/1000):0
      last=now
      if(remote){
        if(lastInput&&now-sentAt>=180&&Object.values(lastInput).some(Boolean)){
          sentAt=now
          online.send(lastInput)
        }
      }else{
        accum+=dt
        while(accum>=1/60){
          step(g,input.sample())
          accum-=1/60
        }
      }
      const events=g.events.filter(e=>e.id>serial)
      serial=g.serial
      for(const event of events)soundEvent(event,ids)
      update(g,events,dt)
      arena.update(remote?present(now):g,dt,events,cinematic())
      if(g.phase==='over'){
        dispose()
        onFinish(g.winner,g)
        return
      }
    }
    frame=requestAnimationFrame(animate)
  }
  root.dataset.paused='false'
  if(new URLSearchParams(location.search).get('qa')==='1'&&!remote)inspect()
  animate(0)
  return {dispose,receive}
  // Dev-only screenshot harness: hold the loop, script inputs or poses and
  // frame fixed cameras. Normal play never installs it.
  function inspect(){
    const draw=(events,dt)=>{
      update(g,events,dt)
      arena.update(g,dt,events,cinematic())
    }
    window.__FIGHT_QA__={
      get state(){return g},
      hold(on=true){hold=on;last=0},
      hud(on=true){root.dataset.hud=on?'on':'off'},
      reset(p1,p2,gap=1.7){
        g=createGame({characters:[p1,p2],bots:[false,false],seed:7})
        while(g.phase!=='play')step(g,[{},{}])
        g.players[0].x=-gap/2
        g.players[1].x=gap/2
        serial=g.serial
        accum=0
      },
      run(n=1,inputs=[{},{}],dt=1/60){
        for(let f=0;f<n;f++){
          step(g,inputs)
          const events=g.events.filter(e=>e.id>serial)
          serial=g.serial
          draw(events,dt)
        }
      },
      pose(i,patch){Object.assign(g.players[i],patch)},
      render(n=1,dt=1/60){for(let f=0;f<n;f++)draw([],dt)},
      view:preset=>arena.view(preset),
      time:t=>arena.time(t),
      info:()=>arena.info(),
      bench(n=90){
        const start=performance.now()
        for(let f=0;f<n;f++){arena.update(g,1/60,[],cinematic());arena.sync()}
        return (performance.now()-start)/n
      },
    }
  }
}
