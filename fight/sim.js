import { roster, isFighter } from './roster.js?v=11'

// Deterministic 60 Hz combat. Positions are metres, velocities metres/second.
// Attacks, stun and input buffering use frames. HUD clocks use seconds.
export const MAX_HP = 10000
export const MAX_METER = 100
export const LIMIT = 4.45
const HZ = 60, GRAVITY = 20.8
const clamp = (n, lo, hi) => Math.max(lo,Math.min(hi,n))
const keys = ['super','special','kick','punch','dash','up']
// Base contact location follows the striking limb in fighters.js. Each
// animation stretches around the same active pose for the different builds.
const moves = {
  punch:   {reach:.98, y:1.28, active:3, stun:18, stop:5, push:1.65, gain:13, rank:1},
  kick:    {reach:1.3, y:1.10, active:4, stun:24, stop:7, push:2.65, gain:18, rank:2},
  special: {reach:.88, y:1.05, active:1, stun:32, stop:8, push:3.65, gain:12, rank:3},
  super:   {reach:.94, y:1.08, active:1, stun:40, stop:13,push:6.3,  gain:0,  rank:4}
}
// [startup, total, forward travel]. The gauntlet fighter commits earlier
// and recovers later. The short fighter steps in to compensate for reach.
const tempos = {
  striker:{punch:[5,20,.17], kick:[10,29,.22],special:[14,42,0],super:[24,58,.16]},
  dancer: {punch:[5,19,.19], kick:[7,21,.32], special:[13,39,0],super:[21,51,.18]},
  titan:  {punch:[8,30,.23], kick:[12,35,.15],special:[17,51,0],super:[26,63,.13]},
  student:{punch:[5,20,.34], kick:[10,29,.44],special:[14,42,0],super:[24,58,.30]},
  runner: {punch:[5,19,.22], kick:[8,25,.34], special:[14,41,0],super:[22,55,.22]},
}
const timing = roster.map(({type,focus})=>{
  const base=tempos[type]
  if (!Object.hasOwn(base,focus)) return base
  const [startup,total,travel]=base[focus]
  return {...base,[focus]:[startup-1,total-2,travel]}
})
function kickChance({type, focus}) {
  if (focus==='kick') return .8
  if (focus==='punch') return .24
  return {striker:.38, dancer:.75, titan:.26, student:.46, runner:.55}[type]
}
function damageFor(id,move,combo,blocked) {
  // Quantize the standard hit BEFORE applying 最後希望's handicap. In particular
  // rounding chip and later hits independently would break the 10:1 ratio.
  const base = roster[id===3 ? 0 : id].damage[move]
  const percent = blocked ? 10 : Math.max(60,100-10*(combo-1))
  const standard = Math.round(base*percent/1000)*10
  return id===3 ? standard/10 : standard
}

function random(g) {
  g.seed = (Math.imul(g.seed,1664525)+1013904223)>>>0
  return g.seed/4294967296
}
function event(g,kind,player,move='',x=0,y=0,damage=0,text='') {
  const id = ++g.serial
  g.events.push({id,kind,player,target:player<0 ? -1 : 1-player,move,x,y,damage,text})
  if (g.events.length>12) g.events.shift()
  return id
}
function action(p,name,duration=0) {
  p.action = name
  p.duration = duration
  p.frame = p.startup = p.anim = 0
  p.connected = p.armored = false
}
function player(id,index) {
  return {
    id, x:index ? 1.82 : -1.82, y:0, vx:0, vy:0, facing:index ? -1 : 1,
    hp:MAX_HP, meter:35, combo:0, comboTimer:0, chainDamage:0,
    action:'idle',duration:0,frame:0,anim:0,startup:0,connected:false,
    crouch:false,blocked:false,stun:0,airUsed:false,armored:false,
    keys:0,xInput:0,down:false,queue:null,dashCD:0,tapDir:0,tapTime:0,
    ai:{wait:0,x:0,down:false,lastCombo:0}
  }
}
function round(g) {
  g.phase='ready'
  g.winner=-1
  g.timer=2
  g.time=99
  g.reason=''
  g.hitstop=0
  g.projectiles=[]
  g.round++
  g.players=g.characters.map(player)
}
export function createGame({characters=[0,1],bots=[false,true],difficulty=1,seed}={}) {
  const g = {
    characters:[0,1].map(i=>isFighter(characters[i]) ? characters[i] : i),
    bots:[!!bots[0],!!bots[1]],difficulty:[0,1,2].includes(difficulty) ? difficulty : 1,
    seed:(seed ?? Math.random()*4294967296)>>>0,serial:0,events:[],round:0,
    score:[0,0],frame:0
  }
  round(g)
  return g
}

const isAttacking = p=>!!moves[p.action]
const mobile = p=>!p.stun && !isAttacking(p) && p.action!=='dash'
function threat(g,i,range) {
  const p=g.players[i], q=g.players[1-i]
  if (g.projectiles.some(b=>b.owner!==i && Math.abs(b.x-p.x)<range && (b.x-p.x)*b.vx<=0)) return 'mid'
  if (q.connected || !isAttacking(q) || q.frame>=q.startup+moves[q.action].active) return ''
  if (Math.abs(q.x-p.x)>range) return ''
  return level(q)
}
function level(p) {
  if (p.y>0) return 'overhead'
  if (p.crouch) return p.action==='kick' ? 'low' : 'mid'
  return p.action==='punch' ? 'high' : 'mid'
}

// The CPU samples a visible state at intervals. It can miss a guard, whiff
// a move or commit to an approach without reading either player's next input.
function cpu(g,i) {
  const p=g.players[i], q=g.players[1-i], d=g.difficulty, ai=p.ai
  const gap=Math.abs(p.x-q.x), f=p.facing
  if (p.connected && ai.lastCombo!==p.combo && p.combo) {
    ai.lastCombo=p.combo
    if (random(g)<[.1,.64,.86][d]) {
      if (p.action==='punch') return {kick:true}
      if (p.action==='kick') return {special:true}
      if (p.action==='special' && p.meter===MAX_METER) return {super:true}
    }
  }
  if (!p.combo) ai.lastCombo=0
  if (--ai.wait>0) return {x:ai.x, down:ai.down}
  ai.wait=[17,7,5][d]+Math.floor(random(g)*[15,7,6][d])
  ai.down=false
  const incoming=threat(g,i,3.25)
  if (incoming && random(g)<[.2,.62,.8][d]) {
    if (gap>2.15 && p.y===0 && random(g)<.4) return {x:ai.x=f,up:true}
    ai.down=incoming==='low' || incoming==='high' && random(g)<.35
    return {x:ai.x=-f, down:ai.down}
  }
  if (p.stun || !mobile(p)) return {x:ai.x=0}
  const r=random(g)
  if (r<[.27,.13,.045][d]) return {x:ai.x=0}
  if (p.y>0) return {x:ai.x=f, kick:gap<1.7 && p.vy<1.2}
  if (p.meter===MAX_METER && gap<3.6 && r>.67) return {x:ai.x=0,super:true}
  if (gap>1.43) {
    if (gap>2.25 && r>.78) return {x:ai.x=0,special:true}
    if (gap>2.6 && r<.38) return {x:ai.x=f,up:true}
    return {x:ai.x=f,dash:gap>2.15 && r>.5}
  }
  // Two visible high jabs in a row can be answered by a low sweep.
  if (d>0 && !q.crouch && r<.77) {
    const history=g.events.filter(e=>e.player!==i && (e.kind==='swing'||e.kind==='launch'))
    if (history.at(-1)?.move==='punch' && history.at(-2)?.move==='punch') {
      ai.down=true
      return {x:ai.x=0,down:true,kick:true}
    }
  }
  if (r>.9) return {x:ai.x=-f}
  const kick=gap>1.18 || random(g)<kickChance(roster[p.id])
  ai.down=kick && random(g)<.25
  return {x:ai.x=0,down:ai.down,kick,punch:!kick}
}

function sample(p,input) {
  const x=Number.isFinite(input.x) && Math.abs(input.x)>.22 ? Math.sign(input.x) : 0
  const buttons=keys.reduce((mask,key,i)=>input[key] ? mask | (1<<i) : mask,0)
  const pressed=buttons & ~p.keys
  const key=keys.find((_,i)=>pressed & (1<<i))
  if (key) p.queue={key,left:10,x,down:!!input.down}
  if (x && x!==p.xInput) {
    if (!key && x===p.tapDir && p.tapTime>0) {
      p.queue={key:'dash',left:7,x}
      p.tapTime=0
    } else {
      p.tapDir=x
      p.tapTime=12
    }
  }
  p.xInput=x
  p.keys=buttons
  p.down=!!input.down
}
function attack(g,i,key,down) {
  const p=g.players[i]
  const [startup,total]=timing[p.id][key]
  action(p,key,total)
  p.startup=startup
  p.crouch=!p.y && !!down && moves[key].rank<=2
  if (p.y) p.airUsed=true
  if (key==='super') {
    p.meter=0
    event(g,'super',i,key,p.x,p.y+1)
  }
}
function command(g,i) {
  const p=g.players[i], request=p.queue
  if (!request) return
  const {key,x,down}=request
  if (--request.left===0) p.queue=null
  if (p.stun) return
  const cancel = isAttacking(p) && p.connected && moves[key]?.rank>moves[p.action].rank
  const dashCancel = p.action==='dash' && p.frame>=5 && Object.hasOwn(moves,key)
  if (!mobile(p) && !cancel && !dashCancel) return
  if (p.y>0 && (p.airUsed || !['kick','punch'].includes(key))) return
  if (key==='super' && p.meter<MAX_METER) return
  if (key==='special' && g.projectiles.some(b=>b.owner===i && b.kind==='special')) return
  if (key==='dash' && p.dashCD>0) return
  p.queue=null
  if (key==='up') {
    action(p,'jump')
    p.crouch=false
    p.vy=roster[p.id].jump
    p.vx=x*roster[p.id].walk*1.25
    event(g,'jump',i,'',p.x,0)
  } else if (key==='dash') {
    action(p,'dash',14)
    p.crouch=false
    p.vx=(x||p.facing)*roster[p.id].walk*2.45
    p.dashCD=roster[p.id].focus==='dash'?18:25
    event(g,'dash',i,'',p.x,0)
  } else attack(g,i,key,down)
}

function physics(p) {
  p.x=clamp(p.x+p.vx/HZ,-LIMIT,LIMIT)
  if (p.vy || p.y) {
    p.vy-=GRAVITY/HZ
    p.y=Math.max(0,p.y+p.vy/HZ)
    if (!p.y) {
      p.vy=0
      if (p.airUsed && isAttacking(p)) action(p,'idle')
      p.airUsed=false
    }
  }
}
function prepare(g,i) {
  const p=g.players[i], q=g.players[1-i]
  p.frame++
  if (p.tapTime>0) p.tapTime--
  if (p.dashCD>0) p.dashCD--
  if (p.comboTimer>0 && --p.comboTimer===0) p.combo=p.chainDamage=0
  if (p.stun>0) p.stun--
  if (p.duration && p.frame>=p.duration) action(p,p.y ? 'jump':'idle')
  if (mobile(p) && Math.abs(q.x-p.x)>.05) p.facing=Math.sign(q.x-p.x)
  if (!p.stun) p.blocked=false
  command(g,i)
}
function advance(p,incoming) {
  if (p.stun) {
    p.vx*=p.y ? .965 : .89
  } else if (isAttacking(p)) {
    if (!p.y) {
      const travel=timing[p.id][p.action][2]
      p.vx=p.frame<p.startup ? p.facing*travel*HZ/p.startup : 0
    }
  } else if (p.action==='dash') {
    if (p.frame>8) p.vx*=.7
  } else if (p.y || p.vy>0) {
    p.crouch=false
    p.action='jump'
    p.vx+=.055*(p.xInput*roster[p.id].walk*1.13-p.vx)
  } else {
    p.crouch=p.down
    const back=p.xInput===-p.facing
    const guard=back && incoming
    p.vx=guard || p.down ? 0 : p.xInput*roster[p.id].walk*(back?.72:1)
    const name=guard ? 'block' : p.down ? 'crouch' : p.vx ? 'walk' : 'idle'
    if (p.action!==name) action(p,name)
  }
  physics(p)
  if (p.duration>0) p.anim=p.frame/p.duration
  else if (p.action==='jump') p.anim=clamp(.5-.5*p.vy/roster[p.id].jump,0,1)
  else p.anim=(p.frame%60)/60
}
function separate([a,b]) {
  if (Math.abs(a.y-b.y)>1.03) return
  const [left,right]=a.x<=b.x ? [a,b] : [b,a]
  const width=.72+(roster[a.id].height+roster[b.id].height-3.84)*.13
  const overlap=width-(right.x-left.x)
  if (overlap<=0) return
  left.x=clamp(left.x-overlap/2,-LIMIT,LIMIT-width)
  right.x=left.x+width
}

function projectile(g,i) {
  const p=g.players[i], kind=p.action, m=moves[kind], power=kind==='super'
  const scale=roster[p.id].height/1.92
  const x=p.x+p.facing*m.reach*scale, y=p.y+m.y*scale
  const id=event(g,'launch',i,kind,x,y)
  const speed=power ? 12.5 : roster[p.id].shot
  g.projectiles.push({id,owner:i,x,y,vx:p.facing*speed,kind,radius:power ? .40 : .23, age:0})
}
function impactHeight(p) {
  const m=moves[p.action]
  const pose=p.y ? (p.action==='kick' ? .63 : .7) : p.crouch ? .5 : 1
  return p.y+m.y*pose*roster[p.id].height/1.92
}
function bodyOverlap(p,y,radius) {
  return y+radius>=p.y+.07 && y-radius<=p.y+roster[p.id].height*(p.crouch?.56:1)
}
function melee(g,i,hits) {
  const p=g.players[i], q=g.players[1-i], key=p.action, m=moves[key]
  if (!m || p.frame<p.startup || p.frame>=p.startup+m.active || p.connected) return
  if (m.rank>2) return projectile(g,i)
  const x=p.x+p.facing*m.reach*roster[p.id].height/1.92
  const y=impactHeight(p)
  if (p.frame===p.startup) event(g,'swing',i,key,x,y)
  if ((q.x-p.x)*p.facing<0 || (q.x-x)*p.facing>.30 || !bodyOverlap(q,y,.12)) return
  if (q.crouch && level(p)==='high') return
  hits.push({i,key,x:q.x-p.facing*.21,y,level:level(p),facing:p.facing})
}
function projectiles(g,hits) {
  for (const b of g.projectiles) {
    if (b.age++>0) b.x+=b.vx/HZ
  }
  for (let i=0;i<g.projectiles.length;i++) {
    const a=g.projectiles[i]
    for (const b of g.projectiles.slice(i+1)) {
      if (a.done || b.done || a.owner===b.owner) continue
      if (Math.hypot(a.x-b.x,a.y-b.y)>a.radius+b.radius) continue
      a.done=a.radius<=b.radius
      b.done=b.radius<=a.radius
      event(g,'clash',a.owner,a.kind,(a.x+b.x)/2,(a.y+b.y)/2,0,'對消')
      g.hitstop=Math.max(g.hitstop,3)
    }
  }
  g.projectiles=g.projectiles.filter(b=>{
    if (b.done || Math.abs(b.x)>LIMIT+1.05) return false
    const q=g.players[1-b.owner]
    if (Math.abs(b.x-q.x)>.27+b.radius || !bodyOverlap(q,b.y,b.radius)) return true
    hits.push({i:b.owner,key:b.kind,x:b.x,y:b.y,level:'mid',facing:Math.sign(b.vx)})
    return false
  })
}

// Resolve contacts from both sides before applying either result. Simultaneous
// strikes can trade, including a double knockout, regardless of player order.
function judge(g,hit) {
  const q=g.players[1-hit.i]
  // Retreat in the direction the incoming strike is travelling.
  const blocking=q.y===0 && q.xInput===hit.facing && (mobile(q)||q.blocked)
  const guarded=blocking && (hit.level==='mid' || (hit.level==='low' ? q.down : !q.down))
  const counter=isAttacking(q) && q.frame<q.startup
  const armor=counter && roster[q.id].focus==='armor' && q.action==='punch' && q.frame>=1 && !q.armored && hit.key!=='super'
  return {...hit,blocking,guarded,counter,armor}
}
function applyHit(g,hit) {
  const {i,key,x,y,facing,guarded,blocking,counter,armor}=hit
  const p=g.players[i],q=g.players[1-i],m=moves[key]
  const chained=q.stun>0 && !q.blocked
  const count=chained ? p.combo+1 : 1
  const amount=damageFor(p.id,key,count,guarded)
  const applied=Math.min(q.hp,amount)
  q.hp-=applied
  if (p.action===key) p.connected=true
  const gain=m.gain && roster[p.id].focus==='meter' ? m.gain+4 : m.gain
  p.meter=Math.min(MAX_METER,p.meter+(guarded ? Math.floor(gain/2) : gain))
  q.meter=Math.min(MAX_METER,q.meter+(guarded ? 4 : 8))
  let text=''
  if (armor) {
    q.armored=true
    text='霸體'
  } else {
    const duration=guarded ? (key==='super' ? 19 : 10) : m.stun+(counter ? 5 : 0)
    action(q,guarded ? 'block' : 'hit',duration)
    q.stun=duration
    q.blocked=guarded
    q.crouch=guarded ? q.down : hit.level==='low'
    q.queue=null
    q.vx=facing*m.push*(guarded ? .7 : 1)
    if (!guarded && (key==='super' || q.y>0)) q.vy=key==='super' ? 4.7 : 2.85
    if (!guarded) {
      p.combo=count
      p.comboTimer=duration+16
      p.chainDamage=(chained ? p.chainDamage : 0)+applied
      text=!q.hp ? '終結' : blocking ? '破防' : counter ? '反擊' : chained && count>=3 ? '追擊' : ''
    }
  }
  g.hitstop=Math.max(g.hitstop,guarded ? 3 : m.stop)
  event(g,guarded ? 'block':'hit',i,key,x,y,applied,text)
}

function endRound(g) {
  const [a,b]=g.players
  g.winner=a.hp===b.hp ? -1 : a.hp>b.hp ? 0 : 1
  g.reason=g.winner<0 ? 'draw' : !a.hp || !b.hp ? 'ko' : 'time'
  if (g.winner>=0) g.score[g.winner]++
  g.phase='point'
  g.timer=2.1
  g.projectiles=[]
  g.players.forEach((p,i)=>{
    p.crouch=p.blocked=false
    p.stun=0
    if (i===g.winner) p.vx=0
    action(p,i===g.winner ? 'win' : 'ko',52)
  })
  event(g,'ko',g.winner,'',0,1,0,{draw:'平手',time:'時間到',ko:'K.O.'}[g.reason])
}
export function step(g,inputs=[]) {
  if (g.phase==='over') return
  if (g.hitstop>0) {
    // Keep accepting button edges during impact freeze; no lost cancels.
    if (g.phase==='play') for (let i=0;i<2;i++) if (!g.bots[i]) sample(g.players[i],inputs[i]||{})
    g.hitstop--
    return
  }
  g.frame++
  if (g.phase!=='play') {
    g.timer=Math.max(0,g.timer-1/HZ)
    if (g.phase==='ready') {
      if (g.timer<1e-8) {
        g.phase='play'
        g.timer=0
        event(g,'start',-1)
      }
    } else {
      for (const p of g.players) {
        p.anim=Math.min(1,++p.frame/p.duration)
        p.vx*=.91
        physics(p)
      }
      if (g.timer<1e-8) {
        if (g.score.includes(2)) {
          g.phase='over'
          g.timer=0
          event(g,'win',g.winner)
        } else round(g)
      }
    }
    return
  }
  g.time=Math.max(0,(Math.round(g.time*HZ)-1)/HZ)
  const choices=g.players.map((_,i)=>g.bots[i] ? cpu(g,i) : inputs[i]||{})
  for (let i=0;i<2;i++) sample(g.players[i],choices[i])
  // Both fighters commit to their inputs at the same instant. Reading guard
  // after one player has already moved would favor one side at maximum reach.
  for (let i=0;i<2;i++) prepare(g,i)
  const threats=[threat(g,0,2.15),threat(g,1,2.15)]
  for (let i=0;i<2;i++) advance(g.players[i],threats[i])
  separate(g.players)
  const hits=[]
  for (let i=0;i<2;i++) melee(g,i,hits)
  projectiles(g,hits)
  for (const hit of hits.map(h=>judge(g,h))) applyHit(g,hit)
  if (!g.time || g.players.some(p=>!p.hp)) endRound(g)
}
