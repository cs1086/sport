// The out, seen from near. The rules end a play on the very tick the ball is
// within reach of a glove or the glove within reach of the runner, so a
// picture that cuts to the close-up then has always missed it. It goes back a
// moment instead: the last strides, the out itself, and what comes after.
// Until the next pitch the picture runs that much behind the match, and the
// sound and the scoreboard wait for it.
//
// The rules also have fielders waiting where the ball would land, runners who
// run straight into the glove at full speed, and everybody stopping dead. A
// close-up shows all of that. So the two people in it get marks of their own:
// under the ball where it can be taken, beside the runner's way instead of in
// it, slowing down before and pulling up after.
//
// Field metres: x to the right, y towards centre field.
import {bag,fieldRuling,FIELD_SPEED,liveBallAt} from './game.mjs?v=sport48'
import {stayInside} from './physics.mjs?v=sport48'
import {moment} from './replay.js?v=sport48'
import {AIR,FULL,airborne,catchAt,smooth,wayOf} from './outs.js?v=sport48'
import {diveAt,diveLead,travelled,UPRIGHT} from './dive.js?v=sport48'

const {min,max,abs,hypot,floor,sin,cos,atan2,sqrt,sign,exp}=Math
// Seconds shown ahead of the out, and how old a call may be to go back for it.
export const LEAD=.42,LEAP=.62,FRESH=.5
const KEPT=1.7
const LIVE=new Set(['play','throw','held','pickoff'])
const sq=v=>v*v,mix=(a,b,t)=>a+(b-a)*t

// A tag is put on within reach of the runner, away from any force.
export const tagged=call=>call?.kind==='out'&&!!call.runner&&call.progress%1!==0&&hypot(call.rx-call.x,call.ry-call.y)<=.86
// The two outs that are over in the blink of an eye.
export const closePlay=call=>!!call&&(call.kind==='catch'||tagged(call))

// How far a body gets that has been slowing down for a while, and the same
// backwards: from `fast` to `slow` over the last `span` seconds before t = 0,
// then on, braking, until it only walks at `walk`.
export function pull(t,{fast,slow,span,brake=8.4,walk=0}) {
  if(t<0) {
    const a=(fast-slow)/span
    return t>-span?slow*t-.5*a*t*t:-(fast+slow)/2*span+fast*(t+span)
  }
  const stop=max(0,(slow-walk)/brake),u=min(t,stop)
  return slow*u-.5*brake*u*u+min(slow,walk)*(t-u)
}

const at=(frames,time)=>{let i=frames.length-1;while(i>0&&frames[i].time>time+1e-6)i--;return i}
// How fast somebody is going at the time of a call, from the frames around it.
function speedAt(frames,list,id,time) {
  const i=at(frames,time),b=frames[i],q=b[list].find(p=>p.id===id)??frames[max(0,i-1)][list].find(p=>p.id===id)
  const j=max(0,(b[list].some(p=>p.id===id)?i:i-1)-2),a=frames[j],p=a[list].find(p=>p.id===id)
  const span=(b[list].some(p=>p.id===id)?b:frames[max(0,i-1)]).time-a.time
  if(!p||!q||!(span>0))return {x:0,y:0}
  const x=(q.x-p.x)/span,y=(q.y-p.y)/span
  return hypot(x,y)<1.4*FIELD_SPEED?{x,y}:{x:0,y:0}
}

// The way somebody really came, from the frames, up to a call. Whoever is out
// with it is off the list of runners by then: end is where that was.
function trackOf(frames,list,id,until,end=null) {
  const way=[]
  for(const f of frames) {
    if(f.time>until+1e-6)break
    const p=f[list].find(p=>p.id===id)
    if(p&&f.time>(way.at(-1)?.t??-1e9))way.push({t:f.time,x:p.x,y:p.y})
  }
  if(end&&!(way.at(-1)?.t>until-1e-3))way.push({t:until,x:end.x,y:end.y})
  return time=>{
    let i=way.length-2
    if(i<0)return way[0]??{x:0,y:0}
    while(i>0&&way[i].t>time)i--
    const a=way[i],b=way[i+1],u=min(1,(time-a.t)/(b.t-a.t))
    return {x:mix(a.x,b.x,u),y:mix(a.y,b.y,u)}
  }
}
// Out of a run: pull up, bend round towards `to` as sharply as a body can at
// that speed, and go on at a walk or a jog, or stand. Seconds from the catch.
const STEP=1/30,LONG=2.8
function pullUp(x,y,run,{to,pace=0,since=0,free=.1}) {
  let speed=hypot(run.x,run.y),turn=atan2(run.y,run.x)
  const way=[{x,y}]
  for(let t=0;t<LONG;t+=STEP) {
    const home=atan2(to.y-y,to.x-x),off=atan2(sin(home-turn),cos(home-turn)),want=t<free?speed:t<since?0:pace*max(.15,1-abs(off)/1.5)
    speed+=max(-6.6*STEP,min(3.2*STEP,want-speed))
    // Whoever stands sets off straight for it.
    if(speed<.2)turn=home
    else if(t>free)turn+=max(-1,min(1,off/.5))*min(4.4,5.5/speed)*STEP
    if(hypot(to.x-x,to.y-y)<1)speed=max(0,speed-9*STEP)
    const spot={x:x+cos(turn)*speed*STEP,y:y+sin(turn)*speed*STEP}
    stayInside(spot,.95)
    way.push(spot);({x,y}=spot)
  }
  return t=>{
    const at=max(0,min(way.length-1.001,t/STEP)),i=floor(at),a=way[i],b=way[i+1]
    return {x:mix(a.x,b.x,at-i),y:mix(a.y,b.y,at-i)}
  }
}

function planCatch(frames,call) {
  let k=frames.length-1
  while(k>=0&&!(frames[k].phase==='play'&&frames[k].ballPath))k--
  if(k<0)return null
  const {ballPath:path,time,elapsed}=frames[k],start=time-elapsed
  const ball=t=>liveBallAt(path,max(0,t-start))
  const i=at(frames,call.at),f=frames[i].players.find(p=>p.id===call.fielder)
  let run=speedAt(frames,'players',call.fielder,call.at)
  if(!f)return null
  if(f.lunge)return planDive(frames,call,f.lunge,ball,{path,start,ball,run})
  let leap=null
  const rise=f.leap??FULL
  if(f.jump>.01) {
    const was=frames[max(0,i-1)].players.find(p=>p.id===call.fielder)?.jump??0,half=sqrt(max(0,1-f.jump/rise))/2
    leap=call.at-AIR*(f.jump>=was?.5-half:.5+half)
  }
  // Nobody turns round for a ball that is there in the blink of an eye. They
  // face it and take a step.
  let speed=hypot(run.x,run.y)
  if(call.at-start<.85&&speed>2) {
    run={x:run.x*2/speed,y:run.y*2/speed}
    speed=2
  }
  const fast=speed>3.6
  // Now a ball that is taken over the forehead when it drops, in front of the
  // chest when it comes in flat, and never from the ground they would have
  // to run back to. up: at full stretch, off the ground.
  function meet(up) {
    let best=null
    for(let n=-14;n<=(leap==null?16:22);n++) {
      const t=call.at+n*.01,b=ball(t),c=ball(t+.01),vx=(c.x-b.x)/.01,vy=(c.y-b.y)/.01,flat=max(1e-6,hypot(vx,vy)),fall=max(0,(b.z-c.z)/.01)/flat
      if(t<start+.12)continue
      const fx=fast?run.x/speed:-vx/flat,fy=fast?run.y/speed:-vy/flat          // the way they face
      let gx,gz,cost
      if(up) {
        // Stretched out, the glove is about two metres over the shoes.
        const u=(t-leap)/AIR,miss=b.z-2.02-airborne(u,rise)
        if(u<.15||u>.85||b.z<2.1||abs(miss)>.3)continue
        gx=.1;gz=.24;cost=8*sq(miss)
      }else {
        const pose=catchAt(0,{height:b.z},glove),c=cos(pose.lean),n=sin(pose.lean)
        gx=pose.l[0];gz=pose.z+pose.l[1]*n+pose.l[2]*c
        cost=sq((b.z-mix(1.15,1.86,smooth(fall,.15,.8)))/.45)+(b.z>2.05?60*sq(b.z-2.05):0)+(b.z<.3?30*sq(.3-b.z):0)
      }
      // On the run it is in front of them, or beside them if it would have to
      // go through their back to get there.
      const ahead=vx*fx+vy*fy-speed,across=vy*fx-vx*fy
      for(const side of fast&&!up?[0,.5,1]:[0]) {
        if(fast&&!up){gx=.12+.36*side;gz=.42-.3*side}
        const since=max(0,(gx*across+gz*ahead)/max(1,sq(ahead)+sq(across))),near=hypot(gx-across*since,gz-ahead*since),height=b.z+fall*flat*since
        const through=fast&&!up&&since>0&&height>.1&&height<1.85?max(0,.3-near)/.3:0
        // Left of somebody who faces (fx,fy) is (-fy,fx).
        const x=b.x-fx*gz+fy*gx,y=b.y-fy*gz-fx*gx
        const far=hypot(x-call.x-run.x*(t-call.at),y-call.y-run.y*(t-call.at))
        const all=cost+sq(far/2.4)+sq((t-call.at)/.2)+.2*side+5*through
        if(!best||all<best.cost)best={cost:all,hit:t,x,y,face:{x:fx,y:fy},meet:{x:b.x,y:b.y,z:b.z},far,side}
      }
    }
    return best
  }
  // Some leap for a ball that would have come down to them a step further on.
  const high=leap==null?null:meet(true),low=meet(false),best=high&&!(high.cost>low?.cost+1.5)?high:low
  if(!best)return null
  if(best!==high)leap=null
  return {...best,path,start,ball,run,leap,rise,fast,speed}
}
const glove={}
const RUNUP=.7
// A dive has its own way of getting there. All it takes is to leave the ground
// a step aside from where the rules had them, so that the ball finds the mitt.
function planDive(frames,call,{dx,dy,age=.27},ball,plan) {
  const from=travelled(age)-diveLead(age),came=trackOf(frames,'players',call.fielder,call.at)
  let best={hit:call.at,x:0,y:0,meet:{...ball(call.at)},far:0}
  for(let n=-20;n<=20;n++) {
    const t=call.at+n*.01,then=age+n*.01
    if(then<.13||then>.5)continue
    const b=ball(t),body=diveAt(then,glove),far=travelled(then)-from+body.gloveZ
    const x=b.x-call.x-dx*far+dy*body.gloveX,y=b.y-call.y-dy*far-dx*body.gloveX,off=hypot(x,y)
    const cost=sq(off/1.5)+sq((max(.13,b.z)-body.gloveY)/.3)+sq((t-call.at)/.2)
    if(!(cost>=best.cost))best={cost,hit:t,x,y,meet:{x:b.x,y:b.y,z:max(.13,b.z)},far:off}
  }
  const {hit,meet,far}=best,off=call.at-age,up={x:call.x+best.x-dx*from,y:call.y+best.y-dy*from}
  // The last strides bend from where they really were into the line of it.
  const a=came(off-RUNUP),b=came(off-RUNUP+.07),va={x:(b.x-a.x)/.07,y:(b.y-a.y)/.07}
  const quick=max(2.4,min(FIELD_SPEED,1.7*hypot(up.x-a.x,up.y-a.y)/RUNUP))
  const bend=(u,p,v,q,w)=>p+u*(RUNUP*v+u*(3*(q-p)-RUNUP*(2*v+w)+u*(2*(p-q)+RUNUP*(v+w))))
  return {...plan,hit,meet,far,dive:{age:hit-off,dx,dy},
    fielder:t=>{
      const then=hit+t-off,u=1+then/RUNUP
      if(u<0)return came(hit+t)
      const spot=u<1?{x:bend(u,a.x,va.x,up.x,quick*dx),y:bend(u,a.y,va.y,up.y,quick*dy)}
        :{x:up.x+dx*travelled(then),y:up.y+dy*travelled(then)}
      stayInside(spot,.95)
      return spot
    }}
}

// The runner's way, and the side of it the fielder tags from.
function planTag(frames,call) {
  const i=min(3,floor(call.progress)),a=bag(i),b=bag(i+1),length=hypot(b.x-a.x,b.y-a.y)
  const ux=(b.x-a.x)/length,uy=(b.y-a.y)/length
  const vr=speedAt(frames,'runners',call.runner,call.at),vf=speedAt(frames,'players',call.fielder,call.at)
  const way=vr.x*ux+vr.y*uy,ahead=(abs(way)>.5?way:call.approach||1)<0?-1:1
  const dx=ahead*ux,dy=ahead*uy,pace=hypot(vr.x,vr.y)
  // Inside the diamond.
  const nx=-uy,ny=ux
  // Since when they have had the ball.
  let got=null
  for(let k=at(frames,call.at);k>=0&&frames[k].holder===call.fielder;k--)got=frames[k].time
  if(got===frames[0].time)got=null
  const fresh=got!=null&&call.at-got<.13
  const near=[1,2,3,4].find(n=>hypot(call.x-bag(n).x,call.y-bag(n).y)<.45)
  // On the bag they wait beside it, and the glove comes down on a runner who
  // comes in on the ground.
  if(near&&(call.sliding||call.diving||ahead>0&&near>1&&near===i+1&&pace>5.2))
    return {hit:max(call.at+.11,(got??0)+.17),got,low:true,base:near,dx,dy,nx,ny,speed:0}
  const along=vf.x*dx+vf.y*dy,hit=call.at+(fresh?.13:.04)
  const chase=along>3
  // Where the two are at the touch, what is left of their pace by then, and
  // how it goes on. Until then they are on the way they really came, with the
  // last strides shortened.
  let rx,ry,x,y,slow=min(pace,5.2),own={fast:0,slow:0,span:.3},step={x:0,y:0}
  if(chase) {
    // From behind: at the back.
    rx=call.rx+.2*dx;ry=call.ry+.2*dy;x=rx-.4*dx+.44*nx;y=ry-.4*dy+.44*ny
    slow=min(pace,6.8)
    own={fast:along,slow:min(along,slow+.2),span:.3,brake:7}
  }else if(along<-3) {
    // Coming at each other. The fielder gathers themselves for it.
    rx=call.rx+.22*dx;ry=call.ry+.22*dy;x=rx+.3*dx+.6*nx;y=ry+.3*dy+.6*ny
    own={fast:-along,slow:min(-along,2.3),span:.56,brake:6.5}
  }else {
    x=call.x+.6*nx;y=call.y+.6*ny;rx=call.x-.26*dx;ry=call.y-.26*dy
    // Whoever was still on the move steps out of it.
    const v=hypot(vf.x,vf.y),some=v?min(1,3/v):0
    step={x:some*vf.x,y:some*vf.y}
  }
  const low=call.sliding||call.diving,facing=along<-3?-1:1
  const gone={fast:pace,slow,span:.32,brake:8.6,walk:1.25}
  const cameF=trackOf(frames,'players',call.fielder,call.at),cameR=trackOf(frames,'runners',call.runner,call.at,{x:call.rx,y:call.ry})
  return {hit,got,low,chase,dx,dy,nx,ny,x,y,rx,ry,speed:abs(along),
    fielder:t=>{
      if(t<0) {
        const p=cameF(call.at+(own.fast?pull(t,own)/own.fast:t)),w=smooth(t,-.75,-.04)
        return {x:p.x+(x-call.x)*w,y:p.y+(y-call.y)*w}
      }
      const s=own.fast?facing*pull(t,own):0,more=(1-exp(-9*t))/9
      return {x:x+dx*s+step.x*more,y:y+dy*s+step.y*more}
    },
    runner:low?null:t=>{
      const out=.12*smooth(t,-.26,0)+.7*smooth(t,.1,1.5)
      if(t<0) {
        const p=cameR(call.at+(pace>.5?pull(t,gone)/pace:t)),w=smooth(t,-.7,0)
        return {x:p.x+(rx-call.rx)*w-nx*out,y:p.y+(ry-call.ry)*w-ny*out}
      }
      const s=pull(t,gone)
      return {x:rx+dx*s-nx*out,y:ry+dy*s-ny*out}
    }}
}

// Which way to face for a runner who goes by at full speed, in radians from the
// plate side. The body turns with them: it sets off early and takes its time,
// and the arm does the rest.
export function turnWith(shot,t) {
  let first=null,sum=0
  for(let n=-2;n<=2;n++) {
    const a=shot.fielder(t+.11*n),b=shot.runner(t+.11*n),way=atan2(b.x-a.x,a.y-b.y)
    first??=way
    sum+=atan2(sin(way-first),cos(way-first))
  }
  return first+sum/5
}

const inPark=(x,y)=>{const at={x,y};stayInside(at,.5);return at.x===x&&at.y===y}
const seedOf=(g,id)=>g.turn*7+[...String(id)].reduce((n,c)=>n+c.charCodeAt(0),0)
// Out of the way of the play and with both faces in the picture, in metres.
function lensFor(shot,g) {
  const {call,kind}=shot
  if(kind==='tag'&&!shot.base) {
    // Down the runner's way from the front, on the fielder's side: the glove
    // is between the two, and the runner leaves past the lens.
    const {dx,dy,nx,ny,x,y,chase}=shot,side=chase?.3:.19,ahead=sqrt(1-side*side)
    return {x,y,ax:ahead*dx+side*nx,ay:ahead*dy+side*ny,span:7.2,height:2.15,aim:1.12}
  }
  if(kind==='tag')return {x:call.x,y:call.y,side:shot.base===3?-1:1,bearing:[0,-.27,-.12,.27,Math.PI+.16][shot.base],span:7.7,height:3,aim:1.18}
  // From the infield, across the way they run.
  const x=shot.stop.x,y=shot.stop.y,home=atan2(-x,max(y,2))+.26,{dive}=shot,run=dive?{x:dive.dx,y:dive.dy}:shot.run,speed=hypot(run.x,run.y)
  let turn=home
  if(dive||speed>2.5) {
    // Rather on the side of the mitt, and never from behind a fence.
    const mitt=dive?.08:.45*(shot.side||0),wide=!!mitt
    const along=a=>abs(sin(a)*run.x-cos(a)*run.y)/speed+(sin(a)*run.y+cos(a)*run.x>0?mitt:0)+(inPark(x+6*sin(a),y-6*cos(a))?0:1)
    for(const by of [.3,-.3,.6,-.6,.9,-.9,1.2,-1.2])if(along(home+by)<along(turn)-.02&&along(turn)>(dive?.4:.5)&&(wide||abs(by)<1))turn=home+by
  }
  return {x,y,ax:sin(turn),ay:-cos(turn),span:6.2,height:shot.meet?.z<.9?1.95:2.25,aim:1.32}
}

// Whoever walks between the lens and the play. All are spots on the ground,
// and wide is the tangent of half the angle of the picture.
export function inTheWay(eye,play,wide,who) {
  const far=hypot(play.x-eye.x,play.y-eye.y)||1,ux=(play.x-eye.x)/far,uy=(play.y-eye.y)/far
  const dx=who.x-eye.x,dy=who.y-eye.y,ahead=dx*ux+dy*uy
  return ahead>-1&&ahead<far-1.1&&abs(dx*uy-dy*ux)<1+ahead*wide
}

// The close-up of the last of these frames: the call, when to cut to it, when
// ball, glove and runner meet, and where the two in it are at any time. Null
// when there is nothing to go back for.
export function closeUp(frames) {
  const g=frames.at(-1)
  if(!g||g.practice||g.homerTrot)return null
  const call=g.phase==='result'?fieldRuling(g):settled(frames)
  if(!closePlay(call)||g.time-call.at>FRESH||call.kind==='out'&&(g.fieldOut??g.message)==='封殺出局')return null
  const kind=call.kind==='catch'?'catch':'tag',plan=kind==='catch'?planCatch(frames,call):planTag(frames,call)
  if(!plan)return null
  // Never back past the contact or the start of the throw.
  let i=frames.length-1
  while(i>0&&LIVE.has(frames[i-1].phase))i--
  const start=max(frames[0].time,LIVE.has(frames[i].phase)?frames[i].time-frames[i].elapsed:call.at)
  const from=max(call.at-(plan.leap!=null?LEAP:LEAD),start)
  if(!(call.at-from>.12))return null
  const shot={call,kind,from,way:wayOf(g.outs,seedOf(g,call.fielder)),...plan}
  if(kind==='catch') {
    const {run,x=call.x,y=call.y}=plan
    // On at the same pace at first. The next strides, in no hurry, lead back
    // in: to the middle, or with three out to the dugout.
    const over=g.outs===3,after=pullUp(x,y,run,{to:over?{x:15*(sign(x)||1),y:-7}:{x:0,y:16},
      pace:shot.way==='ball'||shot.way==='count'?0:over?2.4:1.25,since:over?.62:.8,
      free:plan.leap!=null?max(.1,plan.leap+AIR+.06-plan.hit):.1})
    shot.fielder??=t=>t<0?{x:x+run.x*t,y:y+run.y*t}:after(t)
    shot.stop=shot.fielder(plan.dive?UPRIGHT:.7)
  }
  // The rules freeze everybody with the call. The others pull up as well.
  shot.others=new Map()
  for(const p of g.players) {
    if(p.id===call.fielder||p.team===g.batting||p.lunge)continue
    const run=speedAt(frames,'players',p.id,call.at),speed=hypot(run.x,run.y)
    if(speed>1)shot.others.set(p.id,{x:run.x/speed,y:run.y/speed,speed})
  }
  shot.lens=lensFor(shot,g)
  return shot
}
// How much further somebody who only ran along has got since the call.
export function runOut(shot,id,time) {
  const run=time>shot.call.at&&shot.others.get(id)
  if(!run)return null
  const far=pull(time-shot.call.at,{fast:run.speed,slow:run.speed,span:1,brake:5.2})
  return {x:run.x*far,y:run.y*far}
}
// The same for a recorded play.
const known=new WeakMap()
export function shotOf(frames) {
  if(!frames)return null
  if(!known.has(frames)) {
    const end=frames.findIndex(g=>g.phase==='result')
    if(end<0)return null
    known.set(frames,closeUp(frames.slice(0,end+1)))
  }
  return known.get(frames)
}
// Where one of the two is at a time of the match, and how much of the way from
// where the rules have them they have come by then.
export function markOf(who,shot,time) {
  if(!who)return null
  const t=time-shot.hit,w=shot.dive?smooth(t+shot.dive.age,-RUNUP-.1,-RUNUP+.1):smooth(t,-1,shot.kind==='tag'?-.7:-.3)
  return w?{...who(t),w}:null
}

// A steal or a pickoff is decided with the tag, though the rules wait a few
// ticks for somebody to run on. So is a play without a runner at the controls.
function settled(frames) {
  const g=frames.at(-1)
  if(g.phase!=='held'||g.elapsed>=.32||g.tagUp)return null
  const call=g.umpireCalls?.at(-1)
  if(!tagged(call)||g.time-call.at>.07||g.runners.some(r=>r.progress!==r.target))return null
  const quiet=g.stealPlay||frames.some(s=>s.phase==='pickoff')||g.runners.every(r=>g.players.find(p=>p.id===r.id)?.bot)
  return quiet?call:null
}

export function createCutin() {
  let past=[],shot=null
  function reset(){past=[];shot=null}
  // The newest state of the match. Returns how many seconds the scoreboard
  // and the sound are behind it from now on.
  function take(g) {
    const last=past.at(-1)
    if(last&&(g.matchId!==last.matchId||g.time<last.time-1e-6||g.time>last.time+1))reset()
    if(past.length&&g.time<=past.at(-1).time+1e-6)past.pop()
    past.push(g)
    while(past.length>2&&past[1].time<g.time-KEPT)past.shift()
    if(shot) {
      const still=g.phase==='result'||g.phase==='over'||g.phase==='held'&&g.runners.every(r=>r.progress===r.target)
      if(!still)shot=null
    }else if(last&&(g.phase==='held'||g.phase==='result'&&last.phase!=='result')) {
      const next=closeUp(past)
      if(next)shot={...next,behind:g.time-next.from}
    }
    // With the last out the book is closed, and no other state will come.
    return shot&&g.phase!=='over'?max(0,shot.behind+shot.hit-shot.call.at):0
  }
  // What the picture shows while the match itself is at this time.
  function view(time) {
    const at=time-(shot?.behind??0),last=past.at(-1)
    if(!last||at<past[0].time-1e-6)return null
    return last.phase==='over'&&at>last.time?{...last,time:at,elapsed:last.elapsed+at-last.time}:moment(past,at)
  }
  return {take,view,reset,get shot(){return shot}}
}
