// How a runner takes the bases. The rules send everyone down the straight line
// between two bags, round the corner on the spot, and stop them dead. Nobody
// runs like that. The picture swings out ahead of a bag and past it, lets a
// batter run through first and a scorer through home, and brakes in time for
// second and third. It never decides anything: the rules' runner is never
// more than a few steps away.
//
// Field metres: x to the right, y towards centre field.
const {min,max,abs,hypot,sqrt,floor,ceil,sign}=Math
const clamp=(v,a,b)=>max(a,min(b,v))
const smooth=(v,a,b)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)}
const TICK=1/30
const SWING=11        // where the path leaves the line before a bag, and is back on it
const PUSH=10         // metres per second squared off a bag
const HALT=9          // pulling up at second or third
const LANE=.32        // a batter runs just outside the line
const GRIP=30         // the bag stopping a slide: the shoe is on it, the knee gives
const BOX=9           // metres it takes a batter to be on the line
const DIG=5           // metres per second out of the box
const EASE=.28        // seconds to fall in with a change of plan
// Behind the plate nobody ends up in the arms of whoever scored before them:
// how hard each one pulls up, and how far to the side.
const PULL=[5.6,6.6,5,6],ASIDE=[0,1,1.7,2.6]
// Seconds on the ground at the bag, feet or hands first, and to get up again.
const REST={slide:.5,dive:.5},RISE={slide:.5,dive:.56}
// A slide: seconds from the first dip of the hips to the last push, and in the
// air. Then what it takes to be stretched out on the dirt. Nobody leaves their
// feet further out than this, however early the slide was called.
export const DIP=.13,AIR=.14
const SETTLE=.16,REACH=4.5,BELLY=4.7
// Straight up off the bag on what is left of the pace. Half way they can run.
export const POP=.8
const GO=.56

// The bulge on one side of a bag: x is 1 where it starts and 0 on the bag,
// where the path runs in at the slope w. Equal steps of the rules cover equal
// lengths of the curve, so nobody speeds up through the corner.
const STEPS=24
function bend(w) {
  const length=[0]
  for(let i=1;i<=STEPS;i++) {
    const x=(i-.5)/STEPS
    length.push(length[i-1]+hypot(1,w*(1-x)*(1-3*x))/STEPS)
  }
  return u=>{
    const far=clamp(u,0,1)*length[STEPS]
    let i=1
    while(i<STEPS&&length[i]<far)i++
    const x=(i-1+(far-length[i-1])/(length[i]-length[i-1]))/STEPS
    return {along:x,out:w*x*(1-x)**2}
  }
}

export function createLane(bag) {
  const legs=[0,1,2,3].map(i=>{
    const {x,y}=bag(i),b=bag(i+1),length=hypot(b.x-x,b.y-y),ux=(b.x-x)/length,uy=(b.y-y)/length
    // The outside of the diamond is on the runner's right.
    return {x,y,ux,uy,nx:uy,ny:-ux}
  })
  const LEG=hypot(bag(1).x-bag(0).x,bag(1).y-bag(0).y)
  const out={x:0,y:0,yaw:null,down:null,up:0,fell:false,home:false,dash:0,ran:0,duck:0,slide:null}
  // The slide of this moment. s counts it off: 1 is the push, 2 the landing and 3
  // full length on the dirt. pop is how far they are up again without lying there.
  const slip={s:0,pop:0,n:0}
  // q and v are metres along the bases and per second, as shown. last and
  // pace are the same for the rules' runner. fall is their trip to the ground.
  // go is their speed over the field. off is how far they still are from the
  // way they ought to be on, and turn how fast that changes.
  // began is where this run started from.
  let q,v,last,tick,pace,turns,batter,box,spent,offX,offY,turnX,turnY,goX,goY,fall,fell,still,began
  function reset() {
    q=null;v=0;last=tick=null;pace=0;turns=[];batter=false;spent=null
    offX=offY=turnX=turnY=0;goX=goY=null;fall=fell=null;still=0;box=null
  }
  reset()

  // Where a distance along the bases lies on the field. `on` carries on down
  // that same leg past its end.
  function place(far,on=null) {
    const i=on??clamp(floor(far/LEG+1e-9),0,3),leg=legs[i],before=on==null&&turns[i+1],past=turns[i]
    let d=far-i*LEG,side=0
    if(past&&d<past.far) {
      const p=past.leave(d/past.far)
      d=p.along*past.far;side=p.out*past.far
    }else if(before&&LEG-d<before.near) {
      const p=before.enter((LEG-d)/before.near)
      d=LEG-p.along*before.near;side=p.out*before.near
    }else if(i===0&&batter&&!before)side=LANE*smooth(d,LEG*.45,LEG*.8)
    // Out of the box they run straight at first, not over to the line.
    if(i===0&&box) {
      side+=box.side*(1-smooth(d,0,BOX));d+=box.up*(1-smooth(d,0,BOX+3))
    }
    out.x=leg.x+leg.ux*d+leg.nx*side+offX
    out.y=leg.y+leg.uy*d+leg.ny*side+offY
    return out
  }
  // Change the way ahead without moving them, or turning them on the spot. The
  // difference is made up over the next few strides.
  function redirect(change) {
    const {x,y}=out
    change()
    offX=offY=turnX=turnY=0
    place(q+v*TICK,spent?.on)
    const nextX=out.x,nextY=out.y
    place(q,spent?.on)
    if(goX!=null) {
      turnX=goX-(nextX-out.x)/TICK
      turnY=goY-(nextY-out.y)/TICK
    }
    offX=x-out.x;offY=y-out.y
    out.x=x;out.y=y
  }
  function settle(dt) {
    const far=hypot(offX,offY)
    if(!far&&!turnX&&!turnY)return
    const rate=2/EASE,x=rate*dt,keep=1/(1+x+.48*x*x+.235*x*x*x)
    const part=min(1,(.4+.75*abs(v))*EASE/max(far,1e-9)),nearX=offX*part,nearY=offY*part
    const byX=(turnX+rate*nearX)*dt,byY=(turnY+rate*nearY)*dt
    turnX=(turnX-rate*byX)*keep;offX+=(nearX+byX)*keep-nearX
    turnY=(turnY-rate*byY)*keep;offY+=(nearY+byY)*keep-nearY
    if(hypot(offX,offY)<.002&&hypot(turnX,turnY)<.02)offX=offY=turnX=turnY=0
  }
  // Swing out for a bag they will not stop at. Somebody who makes up their
  // mind late has less room for it, and comes out of the corner wider.
  function round(n) {
    const near=min(SWING,n*LEG-q)
    if(turns[n]||near<1)return
    const w=clamp(near/9,.5,1)
    redirect(()=>{turns[n]={near,far:SWING+2*(1-w),enter:bend(w),leave:bend(1/w)}})
  }

  // Out of the rules' hands: the momentum still has to go somewhere.
  function coast(dt) {
    const {n,on,lost,brake,slot,entry}=spent,ahead=n*LEG-q
    spent.age+=dt
    if(spent.back!=null) {
      // Back to the bag at a walk.
      const b=bag(n),tx=b.x+legs[n-1].nx*LANE-out.x,ty=b.y+legs[n-1].ny*LANE-out.y,far=hypot(tx,ty)
      spent.back=min(2.1,spent.back+3*dt,sqrt(4.8*far)+.25)
      const part=far>1e-6?min(1,spent.back*dt/far):0
      out.x+=tx*part;out.y+=ty*part
      out.yaw=far>.5?Math.atan2(tx,-ty):null
      if(part===1)spent.back=0
      return out
    }
    // They run through the bag, unless the call came well short of it. Once
    // out they walk on.
    if(ahead<=0||lost&&ahead>(n===1?11:4.5))v=max(lost?1.35:0,v-brake*dt)
    q+=v*dt
    place(q,on)
    if(lost&&(n>1||on===n)) {
      // Peel away from the bag and the throw going past.
      const leg=legs[on],wide=1.9*smooth(q-spent.from,0,clamp(.9*entry,5,8))
      out.x+=leg.nx*wide;out.y+=leg.ny*wide
    }else if(n===4) {
      const leg=legs[3],wide=ASIDE[slot]*smooth(spent.age,0,max(.1,entry/brake))
      out.x-=leg.nx*wide;out.y-=leg.ny*wide
      out.home=!v
    }
    if(!v&&n===1&&(spent.wait+=dt)>.35)spent.back=0
    return out
  }

  // from is where a batter ran from.
  // r is the runner as the rules have them, time that frame's clock and late
  // how long ago it was. deep: the ball is through to the outfield.
  // contested(n): a throw or a tag is waiting at that bag. settled(n): the glove
  // has been there and gone again. gone: the rules
  // have taken the runner off the bases, and called says why. scored: how many
  // are standing behind the plate already. fresh: they have just hit the ball.
  function step(dt,r,facts) {
    const {x,y}=out,first=q==null
    move(dt,r,facts)
    if(dt>0&&!first){goX=(out.x-x)/dt;goY=(out.y-y)/dt}
    effort(r,first,facts)
    return out
  }
  // How hard they run, and how far they have run by now. Everybody goes flat
  // out to the bag and only eases up where there is room to slow down.
  function effort(r,first,{since=9}) {
    if(first)began=batter?0:since<.4?q:floor(q/LEG+1e-6)*LEG
    else if(abs(v)<.3)began=q
    out.ran=abs(q-began)
    const left=abs(r.target*LEG-q),through=r.target===1&&batter||r.target===4
    out.dash=spent?1-smooth(spent.age,0,.55):fall?.up||!pace&&abs(v)<2?0:through||fall?1:smooth(left,1.2,4.2)
  }
  function move(dt,r,{time,late=0,deep=false,contested=()=>false,settled=()=>false,gone=false,called=null,scored=0,fresh=r.progress<.6,from=null}={}) {
    const s=r.progress*LEG
    if(q==null) {
      batter=fresh
      // A left-hander is a good step up the line already. Both of them set off
      // after a mark that is just as far ahead.
      if(batter&&from){const {ux,uy,nx,ny}=legs[0];box={side:from.x*nx+from.y*ny,up:.75*max(0,.74+from.x*ux+from.y*uy)}}
      q=last=s;tick=time;v=batter?from?DIG:7.4:0
      out.yaw=out.down=out.slide=null;out.up=0;out.home=false
      return r.sliding||r.diving?hit(r,s,0):place(q)
    }
    if(!(dt>0))return out
    if(time!==tick) {
      // A dead ball can move everybody up at once. They still run there.
      const span=time-tick,moved=(s-last)/span
      pace=span>0&&span<.12&&abs(moved)<14?moved:0
      last=s;tick=time
    }
    out.yaw=out.down=out.slide=null;out.up=out.duck=0;out.home=false
    settle(dt)
    // The rules' runner, gliding from one tick to the next.
    const at=s-pace*(TICK-min(.067,late))
    // Whoever is going down goes to one bag. What the rules have in mind for
    // them after that has to wait until they are up.
    if(fall&&fall.n!==r.target&&!r.sliding&&(fall.s<1||fall.how==='dive'&&!r.diving))fall=null
    const n=fall?.n??r.target,mark=n*LEG,there=r.progress===n||!!fall&&fall.ahead*(r.progress-n)>0
    const onward=!!fall&&r.target!==n&&!r.sliding&&!r.diving
    if(spent) {
      if(gone||there&&n===spent.n)return coast(dt)
      // On to the next base after all, from wherever they had got to.
      redirect(()=>{spent=null;q=clamp(at,0,4*LEG);v=min(abs(v),abs(pace))})
    }
    const lost=gone&&called?.kind==='out'
    const heading=sign(mark-q)||1,left=abs(mark-q)
    // Feet first into a bag where the ball is on its way. The last step before
    // it already goes low.
    const flat=heading>0&&n>1&&!fall&&left<3.2+1.1*DIP*v&&left>.4&&v>5.2&&(r.stealing||lost||contested(n))
    if(flat)down(n,'slide',1,left)
    if(fall) {
      if(gone&&!lost)fall.home=true
      if(lost)fall.lost=true
      // Safe, with nobody about to put a glove on them: up on the pace they
      // still have. Otherwise they stay where they are until it is over.
      else if(fall.how==='slide'&&!fall.up&&fall.s>2&&fall.rest<.3&&left<.12&&(onward||r.progress===n&&(settled(n)||!contested(n))))fall.quick=true
      if(onward)fall.onward=true
    }
    // Sliding, diving and stealing are timed to the tag. Stay with the rules.
    if(r.sliding||r.diving)return hit(r,at,dt)
    if(r.stealing&&!onward) {
      follow(at,dt,mark)
      return finish(dt,n)
    }
    const next=floor(q/LEG+1e-6)+1,room=next*LEG-q
    if(pace>0&&next<4&&room<SWING&&(n>next||next===1&&batter&&deep))round(next)
    // A batter runs through first, and everyone through home.
    const through=heading>0&&(n===1&&batter||n===4),inbound=there||pace*heading>0
    // Out by a step or two they still go in feet first.
    const close=lost&&n>1&&heading>0&&left<5.5&&v>5.2
    if(lost&&!fall&&v>3.4&&!close||through&&!lost&&!fall&&(there||gone)&&left<abs(v)*dt+.02) {
      const end=lost?min(4,next):n,corner=end===1&&!lost&&turns[1],slot=min(scored,3)
      redirect(()=>{spent={n:end,on:corner?null:end-1,lost,brake:lost?5.4:corner?6.6:n===4?PULL[slot]:5.2,slot,from:q,entry:abs(v),age:0,wait:0,back:null}})
      return coast(dt)
    }
    const cruise=abs(pace),gap=at-q-pace*dt
    let want
    if(fall)want=fall.up&&!fall.quick||fall.lost&&left>1.6?0:min(max(abs(v),3),sqrt(16+13*left),grip(left))*heading
    else if(lost)want=close?v:0
    else {
      // Held up between two bags they need not stand on the very spot.
      if(!pace&&!there)want=abs(gap)<1.2?0:clamp(gap*4,-2.5,2.5)
      else want=pace+clamp(gap*4,-.2*cruise-.4,.2*cruise+.4)
      if(inbound) {
        const speed=pace?abs(want):max(abs(v),through?4:left>5?5.5:left>2.5?3.6:.8)
        want=heading*(through?speed:min(max(speed,.8),sqrt(2*HALT*left+.6)))
      }
    }
    // The swing left them well behind the rules: they never let up at first.
    if(box&&n===1&&!lost&&!there&&q<4)want=max(want,DIG)
    // From a bag it takes a few strides to get going. Between two bags a
    // runner is on the balls of their feet and turns at once.
    const faster=want*v>=0&&abs(want)>abs(v),near=abs(q-LEG*Math.round(q/LEG))<5
    const most=(fall&&!want?11:faster?near?PUSH:26:45)*dt,was=q
    v+=clamp(want-v,-most,most)
    q+=v*dt
    if((there||gone)&&(!through||fall)&&(mark-was)*(mark-q)<=0) {q=mark;v=0}
    else if(through)q=min(q,mark-.001)
    return finish(dt,n)
  }
  const grip=left=>sqrt(2*GRIP*left+.04)
  // Seconds until they come to rest against the bag from here.
  const until=left=>{
    const pace=max(3,abs(v)),stop=pace*pace/(2*GRIP)
    return left>stop?(left-stop)/pace+pace/GRIP:2*left/sqrt(2*GRIP*left+.04)
  }
  // On the way to the ground. Late calls first cost them the slide along the
  // dirt and then the leap itself: they are down in time.
  function down(n,how,ahead,left) {
    fall={n,how,ahead,rest:0,up:0,age:0,s:how==='slide'?0:3,dirt:min(.2,.4*until(left))}
  }
  function fly(dt,left) {
    while(dt>1e-9&&fall.s<3) {
      const part=fall.s<1?DIP:fall.s<2?AIR:SETTLE,to=floor(fall.s)+1
      const due=(fall.s<1?(1-fall.s)*DIP+AIR:(2-fall.s)*AIR),rate=fall.s<2?part*clamp((until(left)-fall.dirt)/due,.3,1):part
      const step=min(dt,(to-fall.s)*rate)
      fall.s=step<dt?to:min(to,fall.s+step/rate);dt-=step
    }
  }
  // Stay with the rules' runner, who hits the bag at full speed and stops dead.
  // A step ahead or behind is made up on the way, never jumped.
  function follow(at,dt,mark) {
    const next=clamp(at,0,4*LEG),left=mark-q,cruise=abs(pace)
    if(!(dt>0)){q=next;v=pace;return}
    const heading=sign(pace)||sign(next-q)||1
    let speed=clamp((next-q)*heading/dt,.5*cruise,max(1.35*cruise+2,abs(v)))
    if(fall&&left*heading>0)speed=min(speed,grip(abs(left)))
    v=speed*heading
    q+=v*dt
  }
  // The rules have them on the ground themselves. That ends at the first bag on
  // their way, also when the rules of whoever runs the match think further.
  function hit(r,at,dt) {
    const {progress:p,target}=r,forward=target>p||target===p&&(fall?.ahead??1)>0
    const n=p===target?target:forward?min(target,floor(p)+1):max(target,ceil(p)-1),ahead=forward?1:-1,how=r.sliding?'slide':'dive'
    const left=abs(n*LEG-(q??at))
    if(fall?.how!==how||fall.n!==n) {
      // Called from far out they keep running for now.
      if(left>(how==='slide'?REACH+abs(v)*DIP:BELLY)) {
        fall=null
        follow(at,dt,n*LEG)
        out.duck=0
        return place(q)
      }
      down(n,how,ahead,left)
      // Somebody who is first seen like this has been down for a while.
      if(!(dt>0))fall.s=3
    }
    follow(at,dt,n*LEG)
    return finish(dt,n)
  }
  function finish(dt,n) {
    const mark=n*LEG,left=abs(mark-q),on=left<.03
    if(fall) {
      // Up again once they have lain there for a moment, or at once when there
      // is another base to run to. Somebody who is out is in no hurry.
      const {quick,onward,lost,home,how}=fall
      fell=n
      fall.age+=dt
      if(fall.s<3)fly(dt,left)
      if((on||!v)&&fall.s>=2)fall.rest+=dt
      if(quick)fall.up=min(1,fall.up+dt/POP)
      else if(fall.rest>REST[how]||onward&&fall.rest)fall.up=min(1,fall.up+dt/RISE[how]/(lost?1.5:onward?.8:1))
      if(fall.up===1||quick&&onward&&fall.up>GO) {
        // Dust off and away.
        if(lost||home)spent={n,on:fall.ahead<0?n:n-1,lost:true,brake:5,slot:0,from:q,entry:0,age:fall.age,wait:0,back:null}
        fall=null
      }
    }
    // A corner is forgotten once they stand on the bag.
    still=v?0:still+dt
    if(still>.3&&turns[n]&&on)turns[n]=null
    q=clamp(q,0,4*LEG)
    place(q,fall?.ahead<0?n:null)
    if(fall) {
      const {ahead,how,s,quick,up}=fall,leg=legs[ahead<0?n:n-1]
      if(s>=1||how==='dive'){out.down=how;out.up=up}
      else out.duck=s
      if(how==='slide'){slip.s=s;slip.pop=quick?up:0;slip.n=n;out.slide=slip}
      out.yaw=Math.atan2(ahead*leg.ux,-ahead*leg.uy)
    }
    out.fell=fell===n
    return out
  }
  return {step,reset,LEG,
    // Where they are once the rules have let go of them.
    get spent(){
      const left=spent||(fall?.lost||fall?.n===4)&&fall
      return left?{x:out.x,y:out.y,progress:q/LEG,target:left.n,age:left.age}:null
    },
    // Metres to a bag whose corner they take or to the plate they cross, less
    // than zero once past it.
    passing(n){return q!=null&&(turns[n]||n===4&&q>3*LEG)?n*LEG-q:null},
    get speed(){return v},get far(){return q}}
}
