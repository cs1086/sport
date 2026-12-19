// Metres and seconds. All random decisions live in the serialized match state.
export const FIELD = { width: 18, depth: 9, radius: .14 }
const NET = 2.43, DT = 1 / 60, G = 9.81
const forward = team => team ? -1 : 1
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const side = x => Number(x > 0)
const rand = g => (g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0) / 4294967296
const mates = team => [team,team+2,team+4]
const contacts = {
  pass: [.62,.98], set: [.31,2.08], spike: [.38,3.12],
  block: [.31,2.90], dive: [.83,.58], serve: [.34,2.35]
}
function announce(g,kind,text,player) {
  g.event={ id:g.event.id+1, kind, text, player }
}
function animate(p, action, anim=0) {
  p.action=action
  p.anim=anim
}
function ready(g) {
  g.attackTeam = 1 - g.server%2
  g.touches=0
  g.rally=0
  g.target=null
  g.receiver=-1
  g.blocker=-1
  g.front=g.blockPreview=-1
  g.toss=0
  g.flight=null
  for(const [i,p] of g.players.entries()){
    const pos = (Math.floor(i/2) + 3 - g.rotation[p.team]) % 3
    const serving = g.server%2===p.team
    const [depth,z] = (serving ? [[9.3,0],[1.38,-1.62],[3.85,2.1]] : [[5.45,-2.15],[1.58,.25],[5.45,2.15]])[pos]
    Object.assign(p,{x:-forward(p.team)*depth,z,vx:0,vz:0,y:0,angle:forward(p.team)*Math.PI/2,
      anim:0, action:'idle', charge:0, cooldown:0, jump:0, inputTime:0, attackTime:0, aimX:0, aimZ:0, held:false})
  }
  const p=g.players[g.server]
  g.ball={x:p.x+forward(p.team)*.5,y:1.18,z:p.z,vx:0,vy:0,vz:0,owner:g.server}
  g.phase='ready'
  g.timer=g.time ? .75 : 1.3
}

export function createGame({characters=[],bots=[],seed=Math.floor(Math.random()*4294967296)}={}){
  const players=Array.from({length:6},(_,i)=>({
    team:i%2, character:characters[i]??(i>>1)
  }))
  const stats=players.map(()=>({kills:0,digs:0,blocks:0}))
  const g={players,stats,bots:players.map((_,i)=>bots[i]??i!==0),score:[0,0],server:0,rotation:[0,0],nextFront:[0,1],seed,time:0,
    event:{id:0,kind:'ready',text:'',player:-1},winner:-1}
  ready(g)
  return g
}
function point(g,team,reason){
  g.score[team]++
  if (g.server%2!==team) g.rotation[team]=(g.rotation[team]+1)%3
  g.server=team+g.rotation[team]*2
  if (g.last%2===team) {
    if(g.hit==='spike')g.stats[g.last].kills++
    if(g.hit==='block')g.stats[g.last].blocks++
  }
  g.phase=g.score[team]===7?'over':'point'
  if(g.phase==='over')g.winner=team
  g.timer=1.65
  announce(g,'point',reason,g.last%2===team?g.last:g.server)
  g.target=null
  g.receiver=g.blocker=g.front=g.blockPreview=-1
  g.flight=null
  g.ball.owner=-1
  g.ball.vy=1.9
  g.ball.vx*=.12
  g.ball.vz*=.12
  for(const p of g.players) p.vx=p.vz=0
}

// Each trajectory is ballistic. Solve for the descending contact, so teammates
// run to the hand position ahead of the landing spot instead of chasing shadows.
function landing(b,height) {
  return (b.vy+Math.sqrt(Math.max(0,b.vy*b.vy+2*G*(b.y-height))))/G
}
function flight(g,i,kind,x,z,duration,next=-1) {
  const p=g.players[i], b=g.ball
  const [reach,height]=contacts[kind]
  if (kind==='serve') {
    b.x=p.x+forward(p.team)*reach
    b.z=p.z
    b.y=height
  }
  animate(p,kind,.45)
  p.inputTime=p.attackTime=p.aimX=p.aimZ=0
  b.owner=-1
  b.vx=(x-b.x)/duration
  b.vz=(z-b.z)/duration
  b.vy=(FIELD.radius-b.y)/duration+G*duration/2
  g.target={x,z}
  g.last=i
  g.hit=kind
  g.rally++
  g.attackTeam=side(x)
  g.touches=g.attackTeam===p.team?g.touches+1:0
  g.blocker=-1
  // Rotate net duty on each new opponent possession. Commit on the first
  // pass, leaving an entire set for the player to see and answer the cue.
  if(g.touches===1){
    const other=1-p.team
    g.front=g.nextFront[other]
    g.nextFront[other]=(g.front+2)%6
  }
  g.blockPreview=g.touches===2?g.front:-1
  const dir=forward(g.attackTeam)
  const action=['pass','set','spike'][g.touches]
  const [arm,h]=contacts[action], at=landing(b,h)
  const spot={x:b.x+b.vx*at-arm*dir,z:b.z+b.vz*at}
  const candidates=mates(g.attackTeam)
  if(next<0) {
    const cost = j => dist(g.players[j],spot) - (g.bots[j]?0:.75)
    next=candidates.sort((a,b)=>cost(a)-cost(b))[0]
  }
  g.receiver=next
  const netTime=-b.x/b.vx
  if (kind==='spike' && netTime>0 && netTime<duration) {
    const nearZ=b.z+b.vz*netTime
    const inReach=j=>j!==next && Math.abs(g.players[j].x)<1.55 && Math.abs(g.players[j].z-nearZ)<1.07
    g.blocker=inReach(g.front)?g.front:candidates.find(inReach)??-1
  }
  if(g.touches===0)g.front=-1
  // Long rallies reward actively moving to the ball. Only hard returns
  // reduce the auto-assist bonus. Serves, passes and sets are unaffected.
  const pressure=kind==='spike'||kind==='block'?clamp((g.rally-4)/8,0,1):0
  g.flight={duration,elapsed:0,at,spot,pressure,netTime:Number.isFinite(netTime)?netTime:0}
  const words={pass:'接球',set:'舉球',spike:'扣球',block:'攔網',serve:'發球',dive:'撲救'}
  announce(g,kind,words[kind],i)
}

function attack(g,i,kind,input){
  const p=g.players[i], dir=forward(p.team)
  const serve=kind==='serve', block=kind==='block'
  const aim=Math.hypot(input.x||0,input.z||0)>.16?input:{x:p.aimX,z:p.aimZ}
  const manual=!g.bots[i] && Math.abs(aim.z)>.15
  const depth=block ? 2.4+rand(g)*1.5 : clamp((serve?6:5.7)+(rand(g)-.5)*3.8+(aim.x||0)*dir,3,8.55)
  const z=manual?clamp(aim.z*3.88,-4,4):(rand(g)-.5)*7.82
  const x=dir*depth
  const length=Math.hypot(x-g.ball.x,z-g.ball.z)
  const speed=p.character===0?12.5:11.7
  const t=serve?1.52+length*.014:block?.8:clamp(length/(speed*(g.bots[i]?.91:1)),.55,1.13)
  flight(g,i,kind,x,z,t)
}

// Prefer the setter on contact two, then involve a human attacker when possible.
// A player cannot be the target of their own pass.
function pass(g,i,dive) {
  const p=g.players[i], team=p.team
  const set=g.touches===1
  const [a,b]=mates(team).filter(j=>j!==i)
  const weight = j => {
    const q=g.players[j]
    return (q.character===(set?0:1)?2:0) + (!g.bots[j]?(set?4:-1):0) - Math.abs(q.x)*.05
  }
  const next=weight(a)>=weight(b)?a:b
  const q=g.players[next], dir=forward(team)
  const x=-dir*(set?.79:1.25)
  const z=set?clamp(q.z*.68+(q.z>=0?1.2:-1.2),-3.4,3.4):clamp(-g.ball.z*.38,-2,2)
  if(!set)g.stats[i].digs++
  flight(g,i,dive?'dive':set?'set':'pass',x,z,(set?1.77:1.91)+(p.character===1?.065:0),next)
}

function move(p,x,z,speed) {
  const norm=Math.max(1,Math.hypot(x,z))
  p.vx+=(speed*x/norm-p.vx)*.29
  p.vz+=(speed*z/norm-p.vz)*.29
  const dir=forward(p.team)
  p.x=-dir*clamp(-dir*(p.x+p.vx*DT),.4,9.42)
  p.z=clamp(p.z+p.vz*DT,-5.05,5.05)
}
function updatePose(p){
  if(p.action!=='idle'){
    p.anim+=DT/(p.action==='dive'?.81:.64)
    if(p.anim>=1)animate(p,'idle')
  }
  p.inputTime=Math.max(0,p.inputTime-DT)
  p.attackTime=Math.max(0,p.attackTime-DT)
  p.cooldown=Math.max(0,p.cooldown-DT/1.75)
  p.jump=Math.max(0,p.jump-DT)
  p.y=p.jump>0 ? .86*(1-((p.jump-.32)/.32)**2):0
}
function jump(p,kind) {
  p.jump=.64
  animate(p,kind)
}
function track(g,i,incoming){
  const p=g.players[i],bot=g.bots[i],f=g.flight,dir=forward(p.team)
  const {x=0,z=0,shoot,pass:dig,dash}=incoming
  const receive=g.receiver===i
  const defend=g.attackTeam!==p.team
  const remaining=f.at-f.elapsed
  const blocking=i===g.blockPreview||i===g.blocker
  // Buffer taps only for the current assignment, including short mobile
  // presses released well before contact. A spike and a dig use different keys.
  if(shoot && !dig && (blocking || (receive&&g.touches===2))){
    p.attackTime=Math.max(p.attackTime,(i===g.blocker?0:remaining)+.22)
    if(!blocking && Math.hypot(x,z)>.16){p.aimX=x;p.aimZ=z}
  }
  if(dig && !shoot && receive)p.inputTime=Math.max(p.inputTime,remaining+(g.touches===2?.45:.16))
  const dive=dash&&!p.held&&p.cooldown===0&&p.y===0
  p.held=!!dash
  if(dive){
    p.cooldown=1
    animate(p,'dive')
    p.inputTime=.56
  }
  const slot=Math.floor(i/2)
  let tx=-dir*(slot===1?1.18:5.56), tz=slot===1?0:(slot===0?-2.25:2.25)
  if(receive) {
    tx=f.spot.x
    tz=f.spot.z
    if(g.touches===2 && remaining<.31 && remaining>.06 && (bot||p.attackTime>0) && !p.jump)jump(p,'spike')
  }else if(defend && g.touches>=1) {
    // Shadow the opposing hitter at the tape. The back row splits the court.
    const front=g.front
    if(i===front){
      tx=-dir*.67
      tz=f.spot.z
      if(g.touches===2 && remaining<.18 && remaining>0 && !p.jump && (bot||p.attackTime>0))jump(p,'block')
    } else {
      const first=mates(p.team).find(j=>j!==front)
      tx=-dir*5.15
      tz=i===first?-2.12:2.12
    }
  }else if(g.touches===1 && !defend && i!==g.last){
    tx=-dir*2.95
    tz=p.z>0?2.28:-2.28
  }
  if(i===g.blocker){
    tx=-dir*.48
    tz=g.ball.z
    if(!p.jump && (bot||p.attackTime>0))jump(p,'block')
  }
  // After calling for a spike, the stick aims instead of steering away.
  const aiming=receive&&g.touches===2&&p.attackTime>0
  const manual=!bot && !aiming && !p.jump && Math.hypot(x,z)>.16
  const speed=p.action==='dive'&&p.anim<.45?9.5:p.character===2?6.7:6.05
  const reaction=(g.hit==='spike'?.42:g.hit==='block'?.52:.135)*(bot?1:f.pressure)
  if(blocking&&p.jump)move(p,0,0,0)
  else if(manual)move(p,x,z,speed)
  else if(receive && p.action!=='dive' && f.elapsed<reaction)move(p,0,0,0)
  else move(p,(tx-p.x)*2.9,(tz-p.z)*2.9,speed*(bot?.91:1.04))
  const angle=Math.atan2(g.ball.x-p.x,g.ball.z-p.z)
  const facing=receive&&remaining<.3?dir*Math.PI/2:angle
  p.angle+=Math.atan2(Math.sin(facing-p.angle),Math.cos(facing-p.angle))*.25
}
function service(g,inputs) {
  const i=g.server,p=g.players[i],a=inputs[i]??{}
  const b=g.ball
  g.timer=Math.max(0,g.timer-DT)
  if(!g.toss && (g.timer<=0 || (!g.bots[i]&&((a.shoot&&!a.pass)||p.attackTime>0)))){
    g.toss=.01
    if(Math.hypot(a.x||0,a.z||0)>.16){p.aimX=a.x||0;p.aimZ=a.z||0}
    animate(p,'serve')
    b.owner=-1
  }
  if(g.toss) {
    g.toss+=DT
    b.y=1.18+g.toss*(5.3-4.9*g.toss)
    b.x=p.x+forward(p.team)*.38
    if(g.toss>=.30){
      g.phase='play'
      g.timer=0
      attack(g,i,'serve',a)
    }
  }else if(!g.bots[i]){
    p.z=clamp(p.z+(a.z||0)*DT*4,-4.35,4.35)
    b.z=p.z
  }
}
function rally(g,inputs){
  const b=g.ball,f=g.flight
  f.elapsed+=DT
  for(let i=0;i<6;i++)track(g,i,g.bots[i]?{}:inputs[i]??{})
  const lastX=b.x
  b.x+=b.vx*DT
  b.z+=b.vz*DT
  b.y+=b.vy*DT-.5*G*DT*DT
  b.vy-=G*DT
  if(lastX*b.x<=0 && (b.y<NET+FIELD.radius || Math.abs(b.z)>4.5)){
    return point(g,1-g.last%2,Math.abs(b.z)>4.5?'出界':'觸網')
  }

  if(g.blocker>=0 && f.elapsed>f.netTime && f.elapsed<f.netTime+.12) {
    const i=g.blocker,p=g.players[i]
    // A cross-court spike can clear the outside hand. Commit to the jump
    // position instead of following an already fast-moving ball in midair.
    const span=g.bots[i]?.41:.50
    if(p.y>.45 && Math.abs(p.z-b.z)<span && Math.abs(p.x-b.x)<.93 && b.y<3.36 && b.y>2.3)return attack(g,i,'block',{})
  }
  if(f.elapsed>=f.netTime+.12)g.blocker=-1
  // A teammate can still dive to save a missed reception. Do not give the
  // previous hitter an illegal consecutive touch or steal a well-timed dig.
  if(g.touches===0 && f.elapsed>=f.at && side(b.x)===g.attackTeam && b.y>.29){
    const backup=mates(g.attackTeam).find(j=>{
      const q=g.players[j]
      return j!==g.receiver && !g.bots[j] && q.action==='dive' && q.anim<.78 && dist(b,q)<2.2
    })
    if(backup!==undefined && dist(g.players[g.receiver],b)>1.55)return pass(g,backup,true)
  }
  const i=g.receiver,p=g.players[i],bot=g.bots[i]
  const a=bot?{}:inputs[i]??{}
  const armed=p.inputTime>0
  const diving=p.action==='dive'&&p.anim<.78
  const pressure=bot?1:diving||Math.hypot(a.x||0,a.z||0)>.16?0:f.pressure
  const reach=diving?2.2:1.56-.41*pressure+(p.character===2?.16:0)
  if(f.elapsed>=f.at && side(b.x)===p.team && dist(b,p)<=reach){
    if(g.touches===2) {
      // Tapping on a high set starts the jump. A low third contact becomes
      // a slower, high free ball rather than an impossible standing spike.
      if(p.y>.51 && b.y>=2.45 && (bot||p.attackTime>0))return attack(g,i,'spike',a)
      if(b.y<=1.5 && (bot||armed))return flight(g,i,'pass',forward(p.team)*5.5,(rand(g)-.5)*6,1.94)
    }else if((bot||armed)&&b.y>.42+.4*pressure){
      return pass(g,i,diving)
    }
  }
  if(b.y<=FIELD.radius){
    b.y=FIELD.radius
    const out=Math.abs(b.z)>4.5||Math.abs(b.x)>9
    const winner=out?1-g.last%2:1-side(b.x)
    point(g,winner,out?'出界':g.hit==='serve'?'發球得分':g.hit==='block'?'攔網得分':g.hit==='spike'?'扣球得分':'落地得分')
  }
}

export function step(g,inputs=[]){
  if(g.phase==='over')return
  g.time+=DT
  for(const p of g.players)updatePose(p)
  if(g.phase==='ready'){
    g.timer-=DT
    // Accept a tap just before the countdown ends on slower touch screens.
    const a=inputs[g.server]
    if(g.timer<.3 && !g.bots[g.server] && a?.shoot && !a.pass){
      Object.assign(g.players[g.server],{attackTime:.35,aimX:a.x||0,aimZ:a.z||0})
    }
    if(g.timer<=0) {
      g.phase='serve'
      g.timer=g.bots[g.server]?1:5
    }
  }else if(g.phase==='serve')service(g,inputs)
  else if(g.phase==='play')rally(g,inputs)
  else if(g.phase==='point'){
    g.timer-=DT
    const b=g.ball
    b.x+=b.vx*DT
    b.z+=b.vz*DT
    b.y+=b.vy*DT
    b.vy-=G*DT
    if(b.y<FIELD.radius){ b.y=FIELD.radius;b.vy*=-.44;b.vx*=.45;b.vz*=.45 }
    if(g.timer<=0)ready(g)
  }
}
