// The little picture of a runner while the main one follows the ball: when it
// is up, whom it shows, where its lens stands and what it may cost. Nothing in
// here draws, and nothing in here is sent to anybody.
//
// Field metres: x to the right, y towards centre field. Seconds throughout.
import {stayInside} from './physics.mjs?v=sport52'

const {min,max,abs,hypot,exp,floor,ceil,cos,sin,atan,atan2}=Math
const clamp=(v,a,b)=>max(a,min(b,v))

export const VIEW_KEY='baseball.runnerView'
const LIVE=new Set(['play','held','throw'])
// The lenses that are after the ball or a fielder. All others are close-ups.
const WIDE=new Set(['field','running','follow','overview'])
const WAIT=.12        // out of the main picture for this long before it opens
const RETURN=.5       // and back in it for this long before it closes
const LEAST=.8        // the same runner stays at least this long
const LINGER=.6       // at the bag, or after the out
const STAND=.4        // without a step for this long is waiting
const CLEAR=.5        // after something passed behind it
const FADE=.14

const BASE=['本壘','一壘','二壘','三壘','本壘']
const running=r=>r.target!==r.progress
// The bag a runner gets to next, whichever way they run.
const next=r=>r.target>r.progress?floor(r.progress)+1:ceil(r.progress)-1
// A slide ends at the next bag, also when the rules of whoever runs the match
// have the runner on the way further round.
const aim=r=>({target:(r.sliding||r.diving)&&running(r)?next(r):r.target,progress:r.progress})

// Who matters. `held` is on screen already, and stays there while they run.
// A `sure` one may take their place. waits(r): they stand between two bags to
// see whether a fly ball is caught, which is only of interest when nobody runs.
export function pick(g,me,held=null,waits=()=>false) {
  let moving=g.runners.filter(running)
  const of=r=>r&&{id:r.id,sure:false}
  if(me.team===g.batting) {
    const own=moving.find(r=>r.id===me.id)
    if(own)return {id:own.id,sure:true}
  }else{
    const base=g.throwBase??g.carryBase
    const [prey]=base?moving.filter(r=>next(r)===base).sort((a,b)=>abs(base-a.progress)-abs(base-b.progress)):[]
    if(prey)return {id:prey.id,sure:true}
  }
  if(!moving.every(waits))moving=moving.filter(r=>!waits(r))
  const same=moving.find(r=>r.id===held),batter=moving.find(r=>r.id===g.batter)
  const lead=moving.reduce((a,r)=>!a||r.progress>a.progress?r:a,null)
  return of(same??(me.team===g.batting?batter??lead:lead))??null
}

// Can they be made out in the main picture? `at` is the middle of the body in
// pixels and how tall it is there. It takes more to be good again than to
// stay good.
export function inSight(at,{width,height},good) {
  if(!at||at.behind)return false
  // The lowest part of the screen belongs to the buttons.
  const least=clamp(height*.062,26,60)*(good?1:1.3),edge=good?0:.06
  return at.tall>=least&&at.x>=width*edge&&at.x<=width*(1-edge)&&at.y>=height*edge&&at.y<=height*(.87-edge)
}

// Does anything with a size of its own touch the window?
export const touches=(rect,things,pad=0)=>things.some(t=>t&&t.x+(t.r??0)>rect.x-pad&&t.x-(t.r??0)<rect.x+rect.w+pad&&
  t.y+(t.r??0)>rect.y-pad&&t.y-(t.r??0)<rect.y+rect.h+pad)

export function createRunnerView() {
  let id,since,over,open,opened,poor,good,seen,held,alpha,last,then,steps
  function reset() {
    id=over=poor=good=last=null;open=seen=false;since=opened=held=-9;alpha=0;then=null;steps=new Map()
  }
  reset()
  function label(g) {
    const p=g.players.find(p=>p.id===id),r=g.runners.find(r=>r.id===id),call=g.umpireCalls?.findLast(c=>c.runner===id)
    let to
    if(over==null&&last)to=(last.target<last.progress?'↩ ':'→ ')+BASE[last.target]
    else if(!r&&call?.kind==='out')to='出局'
    else if(last?.target===4)to='得分'
    else to='站上'+BASE[last?.target??0]
    return {name:p?.name??'',to,team:p?.team}
  }
  // now: a clock that runs with the pictures. lens: what the main picture is
  // doing, or null for a film. sight(id): where a runner is in it, null when
  // they are not on the field. busy: the window would cover something.
  function step(now,{g,me,on=true,lens,sight,busy=false,screen,reduced=false}) {
    const dt=then==null?0:max(0,now-then)
    then=now
    const wide=on&&g&&me&&!g.practice&&!g.homerTrot&&WIDE.has(lens)
    // A close-up takes the whole screen on the spot.
    if(!wide||!LIVE.has(g.phase)&&!open){reset();then=now;return {id:null,alpha:0,cut:false,open:false}}
    const live=LIVE.has(g.phase),before=id
    if(busy)held=now
    // Whom to show.
    const mine=g.runners.find(r=>r.id===id)
    if(id!=null) {
      if(live&&mine&&running(mine)){over=null;last=aim(mine)}
      else over??=now
    }
    for(const {id,progress} of g.runners)if(steps.get(id)?.progress!==progress)steps.set(id,{progress,at:now})
    const waits=r=>now-steps.get(r.id).at>STAND
    const choice=live?pick(g,me,id,waits):null
    if(choice&&choice.id!==id&&(id==null||!open||(choice.sure||over==null&&mine&&waits(mine)?over!=null||now-since>=LEAST:over!=null&&now-over>=LINGER))) {
      id=choice.id;since=now;over=null;poor=good=null;seen=false
      const r=g.runners.find(r=>r.id===id);last=aim(r)
    }
    if(id==null)return {id:null,alpha:0,cut:false,open:false}
    const at=sight(id)
    if(!at){reset();then=now;return {id:null,alpha:0,cut:false,open:false}}
    // Whether to show them.
    seen=inSight(at,screen,seen)
    if(seen){poor=null;good??=now}else{good=null;poor??=now}
    const free=now-held>=CLEAR||held<0
    if(open) {
      const done=over!=null&&now-over>=LINGER
      if(!free||done||seen&&now-good>=RETURN&&now-opened>=LEAST)open=false
    }else if(free&&over==null&&!seen&&now-poor>=WAIT){open=true;opened=now}
    const from=alpha
    alpha=reduced?+open:clamp(alpha+(open?dt:-dt)/FADE,0,1)
    if(open&&!alpha)alpha=min(1,.016/FADE)
    return {id,alpha,open,cut:alpha>0&&(!from||before!==id),...label(g)}
  }
  return {step,reset}
}

// The lens runs along ahead of them and to one side, at the height of the
// chest. From inside the diamond it hardly has to move round at a bag.
const FAR=4.3,NEARER=.62,OVER=3.1
// Side of the runner, how far, and the angle from where they are going. Below
// zero it swings across in front of them, which gets it past whoever covers
// first. The other side turns left into right on the screen, so it comes last.
const same=[[1,.86],[1,1.35],[NEARER,1.05],[1,-.45],[1,1.95],[NEARER,1.7]]
const WAYS=[...same.map(w=>[1,...w]),...same.map(w=>[-1,...w])]
const AHEAD=1.32,SPRING=6.5,WHIRL=2.9
const spot={x:0,y:0}
export function createChase() {
  // round is the angle the lens stands at from them, a where it looks from them.
  const a={x:0,y:0},out={eye:{x:0,y:0,z:0},at:{x:0,y:0,z:0},fov:30}
  let hx,hy,round,spin,way,near,up,rise,low,stuck,cutAt,moved,clock
  function wanted([s,,angle]) {
    // The inside of the diamond, seen from here.
    let nx=-hy,ny=hx
    if(-nx*spot.x+ny*(19.4-spot.y)<0){nx=-nx;ny=-ny}
    return [hx*cos(angle)+s*nx*sin(angle),hy*cos(angle)+s*ny*sin(angle)]
  }
  // For how long nobody gets between the lens and them, and no wall.
  function clear(x,y,vx,vy,way,others) {
    for(let later=0;later<=AHEAD;later+=.12) {
      const px=spot.x=x+vx*later,py=spot.y=y+vy*later,[wx,wy]=wanted(way),far=FAR*way[1]
      const ex=spot.x=px+wx*far,ey=spot.y=py+wy*far
      stayInside(spot,.9)
      if(hypot(spot.x-ex,spot.y-ey)>.05)return later
      for(const b of others) {
        const along=(b.x-px)*wx+(b.y-py)*wy,off=abs((b.x-px)*wy-(b.y-py)*wx)
        if(along>.75&&along<far+.6&&off<.62)return later
      }
    }
    return AHEAD
  }
  // body: x, y, course as a unit vector dx, dy, speed, and low from 0 to 1.
  function step(dt,body,others,cut=false) {
    const {x,y,speed}=body
    if(cut||hx==null){cut=true;hx=body.dx;hy=body.dy;clock=0;cutAt=moved=-9;stuck=up=0}
    clock+=dt
    if(speed>1.2){hx=body.dx;hy=body.dy}
    const vx=speed*body.dx,vy=speed*body.dy,open=w=>clear(x,y,vx,vy,w,others)
    const best=ways=>ways.map(w=>[w,open(w)]).reduce((a,b)=>b[1]>a[1]+.1?b:a)
    if(cut){
      const [w,free]=best(WAYS)
      way=w;up=free?0:1
    }else{
      const free=open(way),here=WAYS.filter(w=>w[0]===way[0])
      stuck=free?0:stuck+dt
      // Round them, closer or higher up on this side, before it is too late.
      // Across to the other one is a cut, and only when they stay hidden.
      if(free<1||clock-moved>.7&&(up||way!==here[0])) {
        const [w,time]=best(stuck>.6&&clock-cutAt>1.2?WAYS:here)
        if(time>free+.2||time===AHEAD&&w!==way) {
          if(w[0]!==way[0]){cut=true;cutAt=clock}
          way=w;moved=clock;up=stuck=0
        }else if(free)up=0
        else if(stuck>.2)up=1
      }
    }
    spot.x=x;spot.y=y
    const [wx,wy]=wanted(way),ease=t=>cut?1:1-exp(-dt/t)
    near=cut?way[1]:near+(way[1]-near)*ease(.22);rise=cut?up:rise+(up-rise)*ease(.25)
    low=cut?body.low:low+(body.low-low)*ease(.12)
    // Round them on a spring, and never in a whirl.
    if(cut){round=atan2(wy,wx);spin=0}
    else{
      const off=atan2(wy*cos(round)-wx*sin(round),wx*cos(round)+wy*sin(round))
      spin=clamp(spin+(off*SPRING-2*spin)*min(.5,SPRING*dt),-WHIRL,WHIRL);round+=spin*dt
    }
    // Room ahead of them, none once they have stopped. In a slide the rest of
    // them is behind the feet.
    const ahead=.5*clamp(speed/5,0,1)*(1-low)-.6*low
    a.x=cut?hx*ahead:a.x+(hx*ahead-a.x)*ease(.3);a.y=cut?hy*ahead:a.y+(hy*ahead-a.y)*ease(.3)
    out.eye.x=x+cos(round)*FAR*near;out.eye.y=y+sin(round)*FAR*near;stayInside(out.eye,.6)
    out.eye.z=1.42-.25*low+(OVER-1.42)*rise
    out.at.x=x+a.x;out.at.y=y+a.y;out.at.z=.97-.42*low
    const gap=hypot(out.eye.x-out.at.x,out.eye.y-out.at.y,out.eye.z-out.at.z)
    out.fov=2*atan((2.3-.15*low)/2/gap)*180/Math.PI
    out.side=way[0];out.cut=cut
    return out
  }
  return {step}
}

// It goes before the main picture has to give anything up: fewer pictures,
// then smaller ones, then none until the next pitch. `usual` is how long a
// frame takes without it, so a screen that only runs at 30 is not blamed on it.
export const LEVELS=[{rate:60,size:1},{rate:30,size:1},{rate:30,size:.7},{rate:0,size:0}]
export function createBudget() {
  let level=0,usual=16.7,count=0,late=0,fine=0
  return {
    get level(){return level},
    get rate(){return LEVELS[level].rate},
    get size(){return LEVELS[level].size},
    fresh(){if(level===LEVELS.length-1)level--;count=late=0},
    frame(ms,shown) {
      if(ms>250)return
      if(!shown){usual+=(clamp(ms,7,40)-usual)*.05;count=late=0;return}
      count++
      if(ms>max(20,usual*1.35))late++
      if(count<45)return
      if(late>8){level=min(level+1,LEVELS.length-1);fine=0}
      else if(late<2&&++fine>20&&level){level--;fine=0}
      count=late=0
    },
  }
}
