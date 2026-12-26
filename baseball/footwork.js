// How a fielder gets rid of the ball. The rules say when the front foot has to
// be down, when the arm goes and which way. This turns those moments into a
// body: stop, come round side-on over the back foot, stride, hips ahead of the
// shoulders, arm last, and the back leg walking out of it.
//
// Everything is seen along the line of the throw: z towards the target and x to
// the thrower's left. Turns are radians from facing the target and negative
// when closed, with the glove shoulder in front. It describes a right-hander;
// the skeleton mirrors the others.
import {spline} from './stride.js?v=sport51'
import {CARRY,WHIP,glide,hopped} from './throwing.mjs?v=sport51'
const {PI,sin,cos,max,min,abs,hypot,atan2}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v)),mix=(a,b,t)=>a+(b-a)*t
const smooth=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
const bump=u=>sin(PI*clamp(u)),wrap=a=>atan2(sin(a),cos(a))

export const GATHER=.24              // from the back foot down to the front foot down
export const OUT=.7                  // from the release until they stand there again
const RELEASE=.55                    // the progress of a throw that lets go of the ball
// Seconds after the release: the arm is across, the trunk is over the front
// leg, the back foot is down, upright again. A short toss is over sooner.
const AFTER=[0,.08,.2,.42,OUT],SHORT=[0,.06,.14,.28,.46]

// The stages of a throw, as one number: 0 both hands at the chest, 1 the weight
// over the back foot, 2 the front foot down with the arm up, 3 the hand
// laid back, 4 the release, then the four times above.
const STAGE=[0,1,1.5,2,3,4,5,6,7,8]
const READY=[-.38,-.92,.03,.40,.14,.90],EASY=[.36,-.92,.03,-.40,.13,.91]
const HANDS=[-.30,-.90,.30,.75,.35,.56],MITT=[.30,-.90,.30,-.72,.33,.61]
// Arms are unit vectors in the frame of the chest: upper arm, then forearm.
const SHAPES={
  full:{
    chest:[-.95,-1.25,-1.34,-1.24,-.36,.36,.66,.98,.46,0],
    hips:[-.85,-1.22,-1.1,-.72,-.04,.27,.42,.56,.26,0],
    lean:[.36,.22,.14,.1,.2,.42,.6,.7,.42,.3],
    roll:[0,.08,.13,.13,-.02,-.14,-.02,.2,.1,0],
    x:[0,0,0,0,0,.02,.04,.05,.03,0],
    y:[.80,.765,.77,.785,.805,.84,.84,.80,.83,.856],
    z:[0,-.2,-.1,.05,.18,.3,.35,.33,.24,.12],
    nod:[.2,.04,0,0,.03,.07,.12,.1,0,-.03],
    right:[HANDS,[-.66,-.74,-.12,.35,.61,.71],[-.84,-.12,-.53,-.06,.70,-.71],[-.91,.08,-.40,-.10,.95,-.30],[-.93,.12,.15,-.22,.15,-.96],
      [-.62,.48,.62,-.05,.86,.50],[-.45,0,.89,.15,-.45,.88],[.10,-.55,.83,.55,-.72,.42],[-.25,-.90,.35,.30,-.10,.95],READY],
    left:[MITT,[.30,-.55,.78,-.80,.48,.36],[.75,-.15,.65,.10,.25,.96],[.93,-.05,.36,.45,-.05,.89],[.80,-.35,.48,-.10,0,.99],
      [.55,-.82,-.15,-.30,.35,.89],[.52,-.80,-.30,-.20,.20,.96],[.60,-.55,-.58,.10,-.35,.93],[.45,-.85,.25,-.25,-.05,.97],EASY],
  },
  // A dart from the ear, for a teammate a few steps away.
  toss:{
    chest:[-.3,-.5,-.6,-.6,-.25,.15,.25,.3,.15,0],
    hips:[-.2,-.35,-.4,-.38,-.12,.08,.12,.14,.08,0],
    lean:[.28,.26,.25,.25,.3,.38,.42,.42,.36,.3],
    roll:[0,.04,.05,.05,0,-.05,-.03,.04,.02,0],
    x:[0,0,0,0,0,0,0,0,0,0],
    y:[.84,.82,.81,.81,.815,.82,.82,.82,.84,.856],
    z:[0,-.04,-.05,-.04,.03,.1,.12,.12,.08,.02],
    nod:[.1,0,0,0,.02,.04,.04,.02,0,-.03],
    right:[HANDS,[-.62,-.76,-.15,.15,.62,.77],[-.74,-.60,-.30,.02,.86,.51],[-.78,-.50,-.36,0,.97,.25],[-.74,-.25,.30,-.02,.96,-.05],
      [-.46,-.02,.88,.04,.42,.90],[-.38,-.22,.90,.10,-.12,.99],[-.35,-.50,.79,.16,-.25,.95],[-.37,-.80,.45,.30,-.02,.95],READY],
    left:[MITT,[.38,-.82,.42,-.62,.30,.72],[.42,-.76,.48,-.52,.25,.82],[.45,-.72,.52,-.45,.22,.86],[.46,-.80,.35,-.42,.25,.87],
      [.46,-.86,.15,-.42,.22,.88],[.45,-.87,.12,-.42,.2,.88],[.43,-.88,.1,-.42,.18,.89],[.4,-.9,.06,-.41,.15,.9],EASY],
  },
  // Close enough to hand it over: underneath, off a low stance.
  flip:{
    chest:[-.2,-.35,-.4,-.4,-.15,.1,.15,.12,.05,0],
    hips:[-.15,-.25,-.28,-.26,-.08,.05,.08,.06,.03,0],
    lean:[.34,.36,.38,.38,.36,.34,.32,.3,.3,.3],
    roll:[0,.05,.07,.07,.04,0,-.02,0,0,0],
    x:[0,0,0,0,0,0,0,0,0,0],
    y:[.82,.78,.765,.76,.77,.79,.80,.82,.84,.856],
    z:[0,-.03,-.04,-.03,.04,.1,.12,.1,.05,.02],
    nod:[.1,.04,.02,.02,.02,0,0,0,0,-.03],
    right:[HANDS,[-.40,-.91,-.05,.25,-.25,.93],[-.36,-.92,-.18,.1,-.65,.75],[-.34,-.90,-.28,.02,-.80,.60],[-.28,-.94,.2,.04,-.45,.89],
      [-.22,-.72,.66,.06,.12,.99],[-.20,-.55,.81,.08,.35,.93],[-.22,-.62,.75,.1,.3,.95],[-.32,-.85,.42,.28,.1,.95],READY],
    left:[MITT,[.38,-.82,.42,-.62,.30,.72],[.42,-.78,.46,-.52,.22,.82],[.45,-.76,.46,-.45,.18,.87],[.45,-.82,.3,-.42,.2,.88],
      [.44,-.87,.15,-.42,.18,.89],[.43,-.88,.12,-.42,.17,.89],[.42,-.89,.1,-.42,.16,.89],[.39,-.91,.06,-.41,.14,.9],EASY],
  },
}
// From the mound to a bag: the same throw off a jump turn, going nowhere.
SHAPES.pick={...SHAPES.full,lean:[.36,.22,.14,.1,.2,.4,.52,.54,.38,.3],z:[0,-.1,-.05,.03,.12,.2,.23,.22,.18,.15]}
// From the outfield the hand drops out of the glove and swings right round.
const LONG={1:[-.42,-.90,-.10,-.05,-.80,.60],2:[-.66,-.55,-.51,-.38,-.55,-.74]}
const TRUNK=['chest','hips','lean','roll','x','y','z','nod']
const bones=rows=>rows[0].map((_,i)=>spline(STAGE,rows.map(row=>row[i])))
for(const shape of Object.values(SHAPES)) {
  shape.wide=bones(shape.right.map((row,i)=>LONG[i]??row))
  for(const key of TRUNK)shape[key]=spline(STAGE,shape[key])
  shape.right=bones(shape.right);shape.left=bones(shape.left)
}

export const progressAt=stage=>stage<4?RELEASE*stage/4:RELEASE+(1-RELEASE)*(stage-4)/4
export const stageAt=progress=>progress<RELEASE?4*progress/RELEASE:4+4*(progress-RELEASE)/(1-RELEASE)

// The moments of one throw, in seconds from its start. With a release bar
// nobody knows when the arm goes until the second press; `go` is then the last
// moment it can. Films made before the rules planned the feet have less in them.
export function throwClock(path,pickoff=false,out={}) {
  const {recovery=0,windup=0,hop=0,brace=0,range:far=20}=path,arm=min(path.arm??WHIP,windup),go=windup-arm
  const set=max(recovery,min(path.set??go,path.sweep??9)),quick=windup<.2
  const kind=pickoff?'pick':(path.style??(quick?'snap':'full'))==='full'?'full':far<4.5&&path.style==='toss'?'flip':'toss'
  // Let go too early and the rest of the footwork has to hurry along.
  const front=min(set,go+.5*arm),back=min(set-GATHER,front-.1),waiting=!!path.meter&&path.pressed==null
  // The second press comes as a surprise. The arm goes from wherever it is.
  if(out.waiting&&!waiting)out.from={at:out.at??go,stage:out.stage??2}
  Object.assign(out,{pickoff,recovery,release:windup,hop,brace,arm,go,set,kind,far,full:kind==='full'||pickoff,waiting,
    long:kind==='full'?clamp((far-34)/26):0,lands:[back,front],leaves:[max(recovery,set-GATHER-.2-.12*hop),max(recovery,set-GATHER-.02-.08*hop)]})
  if(pickoff)Object.assign(out,{lands:[.08,.15],leaves:[0,0]})
  else {
    // Against the run the back foot goes down at once and stops the body. That
    // is the one they throw from. Whoever stands well keeps it where it is, and
    // somebody turning two has it on the ground already.
    if(out.brake) {
      out.leaves[0]=recovery;out.lands[0]=min(back,recovery+out.brake.land)
      out.closer=min(out.lands[0]+.1,out.leaves[1]-.04)
      if(out.closer<recovery+.12)out.closer=0
    }
    out.stays=out.kept||out.lands[0]-out.leaves[0]<.1
    if(out.stays)out.leaves[0]=out.lands[0]=recovery
  }
  out.follows=out.waiting?Infinity:go+.06
  out.stands=windup+.3
  return out
}
// What somebody brings along into a throw: the run they still have in the frame
// of the line, how far the chest is from facing the target, and where the back
// foot stands from the hips.
export function enterThrow(clock,{x,z},chest,foot) {
  const speed=hypot(x,z),{set,recovery,full,far}=clock
  Object.assign(clock,{brake:null,kept:false,open:0,loose:false,flown:false,caught:false,next:undefined})
  // With no time to move that foot, the body goes over it instead.
  clock.over=foot&&speed<1.6?{x:clamp(.8*(foot.x+.1),-.22,.1),z:clamp(.8*(foot.z+.33),-.1,.28)}:null
  if(!full||clock.pickoff)return
  // With the target behind the throwing shoulder nobody turns all the way round.
  const turn=wrap(chest+1.3)
  if(turn>0)clock.open=clamp((turn-1.6)*.5,0,.7)
  if(speed>1.6&&z<.6*speed&&set-recovery>GATHER+.1) {
    const reach=.1+.035*speed
    clock.brake={land:clamp(.1+.022*speed,.13,.22),x:x/speed*reach,z:z/speed*reach}
  }else if(speed<.9&&foot&&far<34&&hypot(foot.x+.06,foot.z+.3)<.16)clock.kept=true
}
// Which stage it has reached after t seconds.
export function throwStage(clock,t) {
  const {recovery,set,go,release,full,from}=clock
  if(from&&t<release)return mix(from.stage,4,clamp((t-from.at)/max(.02,release-from.at)))
  if(t>=release) {
    const times=full?AFTER:SHORT,late=t-release
    let i=0
    while(i<times.length-2&&late>times[i+1])i++
    return 4+i+clamp((late-times[i])/(times[i+1]-times[i]))
  }
  const before=t=>{
    if(!full)return set-recovery<.03?1.2:2*smooth(t,recovery-.02,set+.02)
    if(set-recovery<.03)return 1.1
    // With time to spare they turn first and draw the arm back later.
    const turn=set-GATHER
    if(t<turn)return clamp(1-(turn-t)/clamp(turn-recovery,.1,.45))
    // Coming to rest over the front foot, unless the arm goes at once.
    const u=clamp((t-turn)/GATHER)
    return 1+.5*u+.5*(1.5*u-.5*u**3)
  }
  return t<=go?before(t):mix(before(go),4,(t-go)/max(.001,release-go))
}

// Trunk and arms at one stage. arms: right upper, right fore, left upper, left
// fore, as [x,y,z] that still have to be brought to length one.
export function throwPose(kind,stage,{long=0,open=0,stays=false,over=null}={},out={}) {
  if(!stays)over=null
  const shape=SHAPES[kind]
  for(const key of TRUNK)out[key]=shape[key](stage)
  const left=1-smooth(stage,1.6,3.6)
  if(open){out.chest+=open*left;out.hips+=open*left}
  if(over){out.x+=over.x*left;out.z+=over.z*left}
  const arms=out.arms??=[[],[],[],[]]
  for(let i=0;i<6;i++) {
    arms[i<3?0:1][i%3]=long?mix(shape.right[i](stage),shape.wide[i](stage),long):shape.right[i](stage)
    arms[i<3?2:3][i%3]=shape.left[i](stage)
  }
  return out
}
// What the legs add to that: up in the hop, down against the run.
export function throwLift(clock,t) {
  const {hop,brace,set,recovery}=clock
  return .11*hop*bump((t-set+.47)/.25)-.08*brace*bump((t-recovery+.05)/max(.2,set-.18-recovery))
}

// Shoes without a field under them, for a still: the stage alone says where.
const still={
  back:{x:spline(STAGE,[-.17,-.06,-.06,-.06,-.07,-.09,-.12,-.2,-.25,-.25]),z:spline(STAGE,[-.14,-.36,-.36,-.36,-.35,-.28,-.33,-.2,.04,0]),
    yaw:spline(STAGE,[-.9,-1.35,-1.35,-1.35,-1,-.5,-.4,-.25,-.15,-.18]),pitch:spline(STAGE,[0,0,0,.05,.4,.75,.9,.5,0,0])},
  front:{x:spline(STAGE,[.18,.12,.08,.04,.04,.04,.04,.04,.1,.25]),z:spline(STAGE,[.1,.06,.3,.55,.55,.55,.38,.19,.06,0]),
    yaw:spline(STAGE,[-.2,-.5,-.4,-.2,-.2,-.2,-.1,-.05,.05,.18]),pitch:spline(STAGE,[0,.15,.1,0,0,0,0,0,0,0])},
}
export function stillStep(side,stage,out) {
  const foot=side<0?still.back:still.front
  for(const key of ['x','z','yaw','pitch'])out[key]=foot[key](stage)
  const up=side<0?.05*bump(stage)+.13*bump((stage-4.6)/2.2):.1*bump((stage-1)/1)
  out.y=.083*cos(out.pitch)+.127*sin(max(0,out.pitch))+up
  return out
}

// How much further the body will have come at `at`, from what it does now.
// What the hop and the push behind the ball add is known beforehand.
const LAG=.055,due={x:0,z:0,vx:0,vz:0}
function ahead(clock,t,at,path) {
  const {release,full,pickoff}=clock,before=min(at,release)
  const hop=hopped(clock,t-LAG),surge=(hop-hopped(clock,t-LAG-.02))/.02
  let run=path.dz*path.speed-surge
  const side=path.dx*path.speed
  due.x=glide(side,at-t,false);due.vx=side-Math.sign(side)*min(abs(side),15*max(0,at-t))
  if(t<release) {
    due.z=glide(run,before-t)+hopped(clock,before)-hop
    run=run>0?max(0,run-5*(before-t)):0
    clock.through=pickoff?0:full?max(CARRY,run):run
  }else due.z=0
  due.vz=run
  if(at>release) {
    const v=clock.through??CARRY,gone=s=>glide(v,max(0,s))
    due.z+=gone(at-release)-gone(t-release-LAG)
    due.vz=max(0,v-5*(at-release))
  }
  return due
}
// What one shoe has to do now. `walk` leaves it to the ordinary stride, `stay`
// keeps it where it is; otherwise it is in the air and lands in `left` seconds,
// or as soon as it can when that is over. clock.hips is how far ahead of the
// frame the hips are at this moment.
export function throwStep(clock,side,t,path,feet,out) {
  const {lands,leaves,follows,stands,release,long,far,hop,pickoff,hips=0}=clock,i=side<0?0:1
  const {mode,at}=feet[i],down=mode==='down'
  Object.assign(out,{walk:false,stay:false,left:null,pitch:0,lift:.1,heel:undefined})
  if(side>0&&clock.brake&&t<clock.closer&&(!down||t>clock.closer-.2)) {
    // After the shoe that stops them the other one closes up, not all the way.
    const {x,z}=ahead(clock,t,clock.set-GATHER,path)
    return Object.assign(out,{left:clock.closer-t,x:.1+x,z:.16+z,yaw:-.75,lift:.06})
  }
  if(t<leaves[i]&&t<lands[i]) {
    // Still pulling up. A shoe that is on the ground has no reason to shuffle,
    // unless there is a lot of time.
    out.walk=path.on||!down||leaves[i]-t>.22
    out.stay=!out.walk
    return Object.assign(out,out.walk?{x:side*.2,z:side*.16,yaw:side*.18}:{yaw:null})
  }
  const ends=pickoff?.12:.38                // how far out in front the back foot ends up
  if(side<0&&t>=lands[0]) {
    // On the run that leg is stretched long before the arm is through. It
    // pushes off then, and trails behind.
    if(t>=follows||down&&t>lands[0]+.05&&at.z<hips-.54)clock.loose=true
    if(clock.loose&&!down)clock.flown=true
    if(clock.flown&&down)clock.caught=true
    if(clock.loose&&!clock.caught&&t<stands+.15) {
      // It comes through and catches the body, which is well out over the
      // front foot by then and still moving.
      const {x,z,vz}=ahead(clock,t,stands,path)
      return Object.assign(out,{left:stands-t,x:-.24+x,z:ends+.04+z+.06*vz,yaw:-.15,lift:.12,heel:.95})
    }
  }
  if(side>0&&!pickoff&&t>release+.08) {
    // When the body runs on past the front foot that one takes a step as well.
    const rest=glide(path.dz*path.speed,1),soon=t<stands+.03
    if(clock.next===undefined&&down&&(soon?hips-at.z>.52:rest-at.z>.3))clock.next=t+.3
    if(clock.next!==undefined&&(!down||t<clock.next-.2)&&(soon||path.speed<2.6))
      return Object.assign(out,{left:clock.next-t,x:.2,z:rest+.12,yaw:.1,lift:.07})
  }
  if(t<lands[i]||!down&&t<(side<0?follows:stands)) {
    const {brake,open=0}=clock
    let {x,z,vx,vz}=ahead(clock,t,max(t,lands[i]),path)
    out.left=lands[i]-t
    if(side<0) {
      // Under the hips, and further out in front the faster they are moving.
      out.yaw=-1.35+open;out.lift=.055+.17*hop
      if(brake) {
        // Past the point where they will come to rest, but not out of reach.
        const rest=ahead(clock,t,max(t,clock.set-GATHER),path)
        let dx=-.05+brake.x+rest.x-x,dz=-.2+brake.z+rest.z-z
        const k=min(1,.46/hypot(dx,dz+.1))
        out.x=x+dx*k;out.z=z+dz*k;out.lift=.07
      }else{out.x=-.06+x+.06*vx;out.z=-.36+z+clamp(.09*vz,-.1,.34)}
    }else {
      out.x=.04+x;out.z=(pickoff?.38:mix(.47,.62,clamp((far-12)/30)))+z+clamp(.02*vz,0,.1);out.yaw=-.2;out.lift=.1+.05*long;out.pitch=-.1
    }
    return out
  }
  // The heel comes up once the body has gone past.
  const rolled=clamp((hips-at.z-.2)*1.8,0,.95)
  if(t>=stands+(side<0?0:.03)) {
    // The body comes to rest over the two of them, unless it runs off.
    if(down&&t<stands+.5&&path.speed<1.7)return Object.assign(out,{stay:true,yaw:null,pitch:rolled})
    return Object.assign(out,{walk:true,x:side*.24,z:side<0?ends:pickoff?.34:clock.next?.12:-.02,yaw:side*.18})
  }
  // Planted. The heel of the back foot comes up and round as the hips open.
  const open=side<0?smooth(t,clock.go-.05,clock.go+.13):0
  out.stay=true
  out.yaw=side<0?mix(-1.35+(clock.open??0),-.45,open):null
  out.pitch=side<0?.85*open:rolled
  return out
}
