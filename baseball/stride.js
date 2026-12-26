// How a ballplayer covers ground. One table describes walking, jogging,
// running and sprinting, and the pose in between follows the speed. A shoe
// that is down stays exactly where it landed until it is lifted again.
//
// Lengths are metres in the skeleton's own frame: x to the player's left,
// y up and z ahead. A full cycle is two steps. The left shoe lands at phase 0
// and the right one half a cycle later.
const {PI,sin,cos,min,max,abs,hypot,atan2,exp,sqrt,floor}=Math
const TAU=2*PI,RAD=PI/180
const BONE=.438                      // thigh and shin
export const ANKLE=.083              // ankle over a flat shoe
const BALL=.127,HEEL=.055            // sole ahead of and behind the ankle
const REACH=.866                     // hip to ankle with the knee almost straight

const clamp=(v,a=0,b=1)=>max(a,min(b,v)), mix=(a,b,t)=>a+(b-a)*t
const smooth=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
const wrap=a=>atan2(sin(a),cos(a)), frac=v=>v-floor(v)

// A smooth curve through values at the given times.
export function spline(at,values) {
  const last=at.length-1
  const slope=values.map((v,i)=>{const a=max(0,i-1),b=min(last,i+1);return (values[b]-values[a])/(at[b]-at[a])})
  return u=>{
    let i=0
    while(i<last-1&&u>at[i+1])i++
    const h=at[i+1]-at[i],t=clamp((u-at[i])/h),t2=t*t,t3=t2*t
    return values[i]*(2*t3-3*t2+1)+slope[i]*h*(t3-2*t2+t)+values[i+1]*(3*t2-2*t3)+slope[i+1]*h*(t3-t2)
  }
}

// Joint angles in degrees through the swing, from toe-off to landing: the
// thigh ahead of vertical and the bend of the knee.
const AT=[0,.07,.2,.34,.48,.61,.74,.87,.94,1]
// push and land pitch the shoe at toe-off and at landing, roll is when the
// heel comes up. bounce lifts the hips over a walking leg and sinks them on a
// running one. arm and elbow are centre and swing, lead is the phase at which
// the left arm is furthest forward. toe is how far a shoe rises onto the tips
// of the toes before it goes.
const joints=g=>({toe:0,...g,thigh:spline(AT,g.thigh),knee:spline(AT,g.knee)})
const GAITS=[
  {speed:1.4,thigh:[-8,-4,5,14,21,25,27,27,25,23],knee:[40,49,61,60,48,31,15,5,3,6],
    push:60,land:-20,roll:.52,hip:.922,bounce:.018,lean:.045,twist:.1,wind:.1,list:.05,sway:.02,
    arm:-3,armSwing:21,elbow:24,elbowSwing:9,spread:.12,inward:.08,lead:.5,track:.082},
  {speed:2.8,thigh:[-13,-15,-10,3,17,28,34,34,30,25],knee:[20,29,50,72,82,76,54,28,18,17],
    push:55,land:-7,roll:.48,hip:.912,bounce:-.032,lean:.125,twist:.11,wind:.16,list:.06,sway:.012,
    arm:-15,armSwing:25,elbow:88,elbowSwing:7,spread:.2,inward:.24,lead:.34,track:.064},
  {speed:4.6,thigh:[-17,-19,-11,7,26,41,48,43,35,27],knee:[18,30,60,90,104,95,66,33,21,17],
    push:58,land:-3,roll:.44,hip:.908,bounce:-.029,lean:.19,twist:.14,wind:.21,list:.07,sway:.01,
    arm:-14,armSwing:37,elbow:93,elbowSwing:9,spread:.19,inward:.25,lead:.3,track:.054},
  {speed:8.4,thigh:[-26,-28,-20,0,30,55,67,58,43,30],knee:[16,31,80,124,136,112,72,36,26,26],
    push:62,land:5,roll:.36,hip:.893,bounce:-.016,lean:.255,twist:.19,wind:.3,list:.075,sway:.006,
    arm:-1,armSwing:58,elbow:90,elbowSwing:10,spread:.16,inward:.16,lead:.24,track:.045,toe:.025},
].map(joints), FLAT=GAITS.at(-1)
// The first strides of somebody going flat out. The body is thrown ahead of the
// feet: each shoe comes down under the hips, not in front of them, and leaves
// far behind. The knee drives forward with the heel kept low.
const DRIVE=joints({thigh:[-32,-32,-20,6,38,62,73,64,53,42],knee:[14,28,64,92,104,103,97,84,72,62],
  push:64,land:9,roll:.2,hip:.846,bounce:-.012,lean:.255,twist:.2,wind:.34,list:.06,sway:.004,
  arm:-2,armSwing:64,elbow:90,elbowSwing:27,spread:.2,inward:.1,lead:.24,track:.075,toe:.025})
const MIXED=['push','land','roll','hip','bounce','lean','twist','wind','list','sway','arm','armSwing','elbow','elbowSwing','spread','inward','lead','track','toe']
// How much of that is left after so many metres.
export const deepAt=ran=>exp(-max(0,ran)/6)

// Metres covered by two steps. Quicker walkers mostly lengthen the stride;
// past a run it is mostly the turnover that rises.
export function strideLength(speed) {
  const jog=min(speed,4.6),walk=1.183*sqrt(speed),run=-.032+.879*jog-.0426*jog*jog+.19*(speed-jog)
  return max(.3,mix(walk,run,smooth(speed,1.8,2.7)),speed/2.35)
}

// Sole geometry. With the heel up the shoe turns about the ball of the foot,
// with the toes up about the heel. `ahead` is ankle to ball along the ground.
const ahead=pitch=>pitch>=0?BALL*cos(pitch)-ANKLE*sin(pitch):BALL+HEEL-ANKLE*sin(pitch)-HEEL*cos(pitch)
const height=pitch=>pitch>=0?ANKLE*cos(pitch)+BALL*sin(pitch):ANKLE*cos(pitch)-HEEL*sin(pitch)

const joint={z:0,y:0,pitch:0}
function swingLeg(g,u) {
  let t=mix(g.a.thigh(u),g.b.thigh(u),g.f)*RAD,k=mix(g.a.knee(u),g.b.knee(u),g.f)*RAD
  for(const [row,part] of [[FLAT,g.dash],[DRIVE,g.deep]])if(part){t=mix(t,row.thigh(u)*RAD,part);k=mix(k,row.knee(u)*RAD,part)}
  joint.z=BONE*(sin(t)+sin(t-k));joint.y=-BONE*(cos(t)+cos(t-k));joint.pitch=k-t
  return joint
}

// Everything the pose needs at one speed. `straight` is 1 when the legs run
// the way the pelvis points and 0 when they shuffle sideways or backwards.
// dash is 1 for somebody who runs as fast as they can, whatever speed they have
// got up to, and deep how far down they still are out of the start. across is
// 1 for a shuffle straight to the side and 0 for steps backwards.
const JAB=.8                         // the same for a short one that only opens the hips
const FIRST=.61                      // how far into its cycle the leg is that takes the first step
const QUICK=4.3                      // steps a second, flat out
export function gaitAt(speed,straight=1,out={},dash=0,deep=0,across=1) {
  let k=0
  while(k<GAITS.length-2&&speed>GAITS[k+1].speed)k++
  const a=GAITS[k],b=GAITS[k+1],f=clamp((speed-a.speed)/(b.speed-a.speed))
  out.a=a;out.b=b;out.f=f;out.straight=straight;out.dash=dash;out.deep=deep*=dash
  for(const key of MIXED)out[key]=mix(mix(mix(a[key],b[key],f),FLAT[key],dash),DRIVE[key],deep)
  out.push*=RAD;out.land*=RAD
  // A slow walk is the same walk with shorter steps.
  const size=out.size=min(1,strideLength(speed)/strideLength(GAITS[0].speed))
  const start=swingLeg(out,0),lift=start.z*size,first=start.pitch
  const end=swingLeg(out,1),touch=end.z*size,last=end.pitch
  out.first=first;out.last=last
  // Facing the ball on the move: quick little steps in which one shoe closes up
  // to the other and never passes it. Whoever has to hurry sideways crosses over.
  const near=(1-straight)*(1-smooth(speed,2.4,3.6)),small=mix(max(.34+.42*speed,speed/2.2),max(.25+.16*speed,speed/3.2),across)
  const long=touch+ahead(out.land)-lift-ahead(out.push), side=mix(.42*size,.6*small,near)
  out.length=mix(max(mix(strideLength(speed)*mix(.56,1,straight),small,near),speed/mix(2.35,3.2,near)),max(2,2*speed/QUICK),dash)
  out.travel=min(mix(side,long,straight),.64*out.length)
  out.duty=out.travel/out.length
  out.touch=mix(side/2,touch,straight)
  out.lift=mix(-side/2,lift,straight)
  out.land*=straight;out.push=mix(mix(.42,.26,near),out.push,straight)
  out.track=mix(mix(.2,mix(.13,.07+.25*small,across),near),out.track,straight)
  out.near=near
  return out
}

const tiptoe=(g,s)=>g.toe*smooth(s,.6,1)
const stancePitch=(g,s)=>g.land*(1-smooth(s,0,.16))+g.push*max(0,(s-g.roll)/(1-g.roll))**1.7

// Where one ankle belongs in the cycle: along the direction of travel from
// the hip, up from the ground, and the pitch of its shoe.
const spot={along:0,up:0,pitch:0,down:false}
function ankleAt(g,phi,hip) {
  if(phi<g.duty) {
    const s=phi/g.duty,pitch=stancePitch(g,s)
    spot.pitch=pitch;spot.up=height(pitch)+tiptoe(g,s);spot.down=true
    // The ball of the foot travels back at exactly the speed of the body.
    spot.along=g.touch+(ahead(g.land)-ahead(pitch))*g.straight-s*g.travel
    return spot
  }
  const u=(phi-g.duty)/(1-g.duty)
  const {z,y,pitch}=swingLeg(g,u),early=1-smooth(u,0,.32),late=smooth(u,.72,1)
  const crossing=mix(g.lift,g.touch,smooth(u))
  // Tie both ends of the swing to the shoe on the ground.
  const from=g.touch+(ahead(g.land)-ahead(g.push))*g.straight-g.travel
  spot.along=mix(crossing+(from-g.lift)*early,z*g.size+(from-g.lift)*early,g.straight)
  const kick=hip+y,low=mix(height(g.push),height(g.land),smooth(u))+(.085+.05*g.size)*(1-.5*g.near)*sin(PI*u)
  const run=kick+(height(g.push)+g.toe-hip-swingLeg(g,0).y)*early+(height(g.land)-hip-swingLeg(g,1).y)*late
  spot.pitch=mix(mix(g.push,g.land,smooth(u,0,.7)),pitch+(g.push-g.first)*early+(g.land-g.last)*late,g.straight)
  spot.up=max(mix(low,run,g.straight),height(spot.pitch)+.02*sin(PI*u))
  spot.down=false
  return spot
}

// Hips, shoulders and arms at this moment of the cycle.
export function trunkAt(g,phase,out={}) {
  const over=cos(TAU*(phase-g.duty/2)),arm=cos(TAU*(phase-g.lead)),{straight}=g
  out.y=g.hip+g.bounce*cos(TAU*(2*phase-g.duty))*mix(.6,1,straight)-(1-straight)*.05-g.near*.045
  out.x=g.sway*over*straight
  out.list=g.list*over*straight*g.size
  out.hipYaw=g.twist*arm*straight*g.size
  out.yaw=-g.wind*arm*straight*g.size
  out.lean=mix(.24,g.lean,straight)
  out.arm=arm
  return out
}
// Unit directions of the upper arm and the forearm in the trunk's frame. The
// glove side carries more weight, so it swings less and stays more folded.
export function armAt(g,side,arm,gloved,lean,upper,fore) {
  const swing=side>0?arm:-arm,heavy=gloved?.78:1
  const a=(g.arm+(gloved?3:0)+g.armSwing*heavy*g.size*swing)*RAD+lean*.75
  const e=a+(g.elbow+(gloved?5:0)+g.elbowSwing*swing)*RAD,front=max(0,swing)
  upper.set(side*sin(g.spread),-cos(a)*cos(g.spread),sin(a)*cos(g.spread))
  fore.set(-side*g.inward*(.45+.75*front),-cos(e),sin(e)).normalize()
}

// How far the pelvis turns over a shoe that is down before that shoe has to
// come along on its toes, and how far ahead of the body one is put down in a turn.
const TWIST=.5,LEAD=.36

// One pair of shoes. `travel` follows the player across the field, `face`
// turns the frame with the body and `place` returns each ankle in it.
export function createStride() {
  const g=gaitAt(3),feet=[-1,1].map(side=>({side,mode:'down',
    x:0,z:0,yaw:0,                          // ball of the foot, on the field
    at:{x:0,y:ANKLE,z:0,yaw:0,pitch:0},     // ankle shown, in the skeleton's frame
    off:{x:0,y:0,z:0,yaw:0,pitch:0},from:0, // left over from where the shoe took off
    sx:0,sz:0,syaw:0,sy:ANKLE,sp:0,age:0,span:.2,rest:1,heel:0,spun:0,drift:0,early:false,hasty:false,
    wx:0,wz:0,wy:ANKLE,vx:0,vz:0,vy:0,ux:0,uz:0,uy:0,u:0,gx:0,gz:0}))        // how it travels over the field, for a step that takes over
  const m={speed:0,course:0,weight:0,phase:0,on:false,push:0,bank:0,turn:0,still:9,gait:g,straight:1,dt:0,landed:null,dash:0,deep:0,low:0,wheel:0,spin:0,chest:0,lead:0,ahead:0,roll:0,pace:0,cut:0,square:false,mirror:1,jab:false,shuffle:false}
  let fresh=true,x=0,z=0,vx=0,vz=0,ax=0,az=0,dist=0,c=1,n=0,facing=0,mirror=1,sudden=0
  // Where a braking body will come to rest from here, the shoe that catches
  // it, and how far out in front that one lands.
  let pusher=null
  // Doubling back: the shoe that stops them, on its way down or on the ground.
  let brake=null
  let halting=false,restX=0,restZ=0,catcher=null,brace=0

  const inX=(wx,wz)=>mirror*(c*(wx-x)-n*(wz-z)),inZ=(wx,wz)=>n*(wx-x)+c*(wz-z)
  const outX=(lx,lz)=>x+c*mirror*lx+n*lz,outZ=(lx,lz)=>z-n*mirror*lx+c*lz
  // Pin the shoe to the field where it is shown.
  function pin(foot,steady=false) {
    const {at}=foot,d=ahead(at.pitch)
    if(steady)at.yaw=m.turn+clamp(wrap(at.yaw-m.turn),-.58,.58)
    foot.x=outX(at.x+sin(at.yaw)*d,at.z+cos(at.yaw)*d)
    foot.z=outZ(at.x+sin(at.yaw)*d,at.z+cos(at.yaw)*d)
    foot.yaw=facing+mirror*at.yaw
    foot.mode='down';foot.early=false;foot.rest=foot.spun=0
  }
  // Bring the pinned shoe back into the frame, rolled to this pitch.
  function stand(foot,pitch,raised=0) {
    const {at}=foot,{dt}=m
    let yaw=mirror*wrap(foot.yaw-facing)
    const over=wrap(yaw-m.turn),end=mix(TWIST,.6,m.dash),most=clamp(over,-end,end)
    if(dt>0) {
      // Up on the toes shortly before the hip has turned as far as it goes.
      const up=!m.dash&&over*m.spin<0?.42*smooth(abs(over),.3,TWIST)*smooth(abs(m.spin),.4,2):0
      foot.heel+=(up-foot.heel)*(1-exp(-dt*(up>foot.heel?26:14)))
      if(over!==most){foot.spun+=abs(over-most);yaw=m.turn+most;foot.yaw=facing+mirror*yaw}
      if(foot.heel>.01)pitch=max(pitch,foot.heel)
    }
    const d=ahead(pitch)
    at.x=inX(foot.x,foot.z)-sin(yaw)*d;at.z=inZ(foot.x,foot.z)-cos(yaw)*d
    at.y=height(pitch)+raised;at.yaw=yaw;at.pitch=pitch
  }
  const ideal={x:0,y:0,z:0,yaw:0,pitch:0}
  function aim(foot,phi,hip) {
    const p=ankleAt(g,phi,hip),{side}=foot,w=side*g.track
    ideal.x=m.dx*p.along+w*cos(m.turn);ideal.z=m.dz*p.along-w*sin(m.turn)
    ideal.y=p.up;ideal.pitch=p.pitch;ideal.yaw=m.turn+m.lead+side*mix(.16,.07,g.straight)
    clear(foot,ideal)
    return p
  }
  // One leg does not pass through the other, nor cross in front of it except
  // on the run.
  function clear({side},at,gap=min(.11,1.3*g.track)*(1-smooth(m.speed,3.4,5))*(1-m.dash)) {
    if(!gap)return
    const other=feet[side<0?1:0].at
    let cx=cos(m.turn),cz=-sin(m.turn)
    // Off the bag that is along the base line, and they stay ready to push off
    // either leg.
    if(m.shuffle&&abs(m.dx)>.5){cx=abs(m.dx);cz=m.dz*Math.sign(m.dx);gap=.17}
    const short=gap-side*((at.x-other.x)*cx+(at.z-other.z)*cz)
    if(short>0){at.x+=side*short*cx;at.z+=side*short*cz}
  }
  m.dx=0;m.dz=1

  // toX and toZ lead to the resting place of a player who has been told to stop.
  function travel(dt,nx,nz,halt=false,toX=0,toZ=0) {
    m.dt=dt;m.landed=null
    halting=halt;restX=toX;restZ=toZ
    if(fresh){x=nx;z=nz;vx=vz=ax=az=dist=0;Object.assign(m,{speed:0,weight:0,on:false,push:0,bank:0,turn:0,still:9});return m}
    const mx=nx-x,mz=nz-z
    dist=hypot(mx,mz);x=nx;z=nz
    if(!(dt>0)){dist=0;return m}
    const k=1-exp(-dt*24),px=vx,pz=vz
    vx+=(mx/dt-vx)*k;vz+=(mz/dt-vz)*k
    ax=(vx-px)/dt;az=(vz-pz)/dt
    sudden=dist/dt
    m.speed=hypot(vx,vz)
    if(m.speed>.05)m.course=atan2(vx,vz)
    return m
  }

  // pelvis: a pose that turns the hips itself has the legs run after them.
  function face(yaw,flip=1,pelvis=null) {
    facing=yaw;mirror=flip;c=cos(yaw);n=sin(yaw)
    const {dt,speed}=m
    if(fresh||!(dt>0))return m
    if(speed>.05){m.dx=mirror*(c*vx-n*vz)/speed;m.dz=(n*vx+c*vz)/speed}
    // The trunk leans into a start, sits back to stop and banks into a turn.
    const felt=(now,a)=>{const to=clamp(a/42,-1,1);return now+(to-now)*(1-exp(-dt*(abs(to)>abs(now)?19:5.5)))}
    m.push=felt(m.push,n*ax+c*az);m.bank=felt(m.bank,mirror*(c*ax-n*az))
    const go=!halting&&speed>(m.on?.24:m.jab?.08:.45)
    // Turn the pelvis towards the run while the shoulders stay on the ball.
    const psi=atan2(m.dx,m.dz),far=abs(psi)
    const open=Math.sign(psi)*min(far,.95)*(1-smooth(far,2.2,2.9))
    if(pelvis===null)m.turn+=((go&&m.square?open*smooth(speed,1.3,3.4):0)-m.turn)*(1-exp(-dt*13))
    else m.turn=pelvis
    // At a walk it is one or the other: along the way they face, or a shuffle.
    const slow=m.square?0:1-smooth(m.pace,2.2,3.4)
    const along=m.shuffle&&!m.dash?0:mix(smooth(cos(psi-m.turn),mix(.15,.5,slow),mix(.9,.97,slow)),1,m.dash)
    // Nobody changes from one to the other in the middle of a step.
    m.straight=m.square||!m.on?along:m.straight+(along-m.straight)*(1-exp(-dt*(9+3*max(0,m.pace-1.5))))
    if(go)gaitAt(speed,m.straight,g,m.dash,m.deep,abs(sin(psi-m.turn)))
    m.lead+=((go&&!m.dash?clamp(m.wheel,-LEAD,LEAD):0)-m.lead)*(1-exp(-dt*16))
    if(go&&!m.on)start()
    else if(go)m.phase=frac(m.phase+dist/g.length)
    if(m.on&&!go) {
      const [a,b]=feet,flying=feet.filter(f=>f.mode!=='down')
      catcher=flying.length===1?flying[0]:a.at.x*m.dx+a.at.z*m.dz>b.at.x*m.dx+b.at.z*m.dz?a:b
      brace=.23*min(1,speed/5)
    }
    if(!go||m.square)brake=null
    m.cut+=((brake?1:0)-m.cut)*(1-exp(-dt*(brake?30:9)))
    m.still=go?0:m.still+dt
    m.on=go
    // Where they will face by the time a shoe that turns with them is down.
    m.ahead+=(clamp(m.wheel,-1.2,1.2)-m.ahead)*(1-exp(-dt*18))
    m.roll=dt*(m.dash?36:min(36,12+4*speed))
    m.weight+=((go?smooth(speed,.3,1.6):0)-m.weight)*(1-exp(-dt*(go?17:9)))
    if(!go&&m.weight<.004)m.weight=0
    return m
  }
  // Push off one shoe and swing the other. A burst crosses the trailing leg
  // over; a small adjustment steps with the near one.
  function start() {
    const along=foot=>foot.at.x*m.dx+foot.at.z*m.dz,[right,left]=feet
    const flying=feet.filter(f=>f.mode!=='down')
    const lead=flying.length===1?flying[0]:(along(left)>along(right)+1e-4)===(sudden>2)?right:left
    let phi=.5+min(.12,g.duty*.3)
    // Out of a wide stance along the way they go, the near shoe opens first and
    // is down again at once. The far leg drives and then crosses over.
    const near=along(left)>along(right)?left:right,drive=near===left?right:left
    if(m.jab&&m.dash>.5&&!flying.includes(drive)) {
      pusher=drive
      m.phase=frac(near.side>0?JAB:JAB+.5)
      for(const foot of feet)foot.early=false
      return
    }
    // Flat out from the first step: the other leg pushes until the body has
    // gone right past it, from wherever it stands.
    pusher=null
    if(m.dash>.5&&!flying.includes(lead===left?right:left)){pusher=lead===left?right:left;phi=FIRST}
    m.phase=frac(lead.side>0?phi:phi+.5)
    for(const foot of feet)foot.early=false
  }

  // Somebody running along dx, dz has to go back where they came from. The shoe
  // in front comes down across the way, half turned already, and drives them
  // off again while the other one swings into the new line. side is the way
  // they turn, spare how much further the body still gets.
  const front=()=>{const [right,left]=feet;return (left.at.x-right.at.x)*m.dx+(left.at.z-right.at.z)*m.dz>0?left:right}
  function double(side,spare) {
    const {dx,dz}=m,[right,left]=feet,foot=front(),{at}=foot,down=foot.mode==='down'&&at.x*dx+at.z*dz>.05
    const far=.9*spare+.18,wide=foot.side*.12
    brake={foot,down,age:0,side,span:.066,sx:outX(at.x,at.z),sz:outZ(at.x,at.z),sy:at.y,syaw:at.yaw+mirror*facing,sp:at.pitch,
      gx:outX(dx*far+wide*cos(m.turn),dz*far-wide*sin(m.turn)),gz:outZ(dx*far+wide*cos(m.turn),dz*far-wide*sin(m.turn))}
    // The other one gives up the stride it was in.
    const free=foot===left?right:left
    if(free.mode!=='down')free.mode='air'
    foot.early=free.early=false
    m.phase=frac(foot===left?FIRST+.5:FIRST)
    pusher=null
  }
  function dig(foot,hip,hipX,hipZ) {
    const {at}=foot,{dt}=m
    brake.age+=dt
    if(!brake.down) {
      const u=clamp(brake.age/brake.span),t=smooth(u),from=wrap(brake.syaw-mirror*facing)
      at.x=mix(inX(brake.sx,brake.sz),inX(brake.gx,brake.gz),t);at.z=mix(inZ(brake.sx,brake.sz),inZ(brake.gx,brake.gz),t)
      at.yaw=from+wrap(m.turn+brake.side*TWIST*.94-from)*t;at.pitch=brake.sp*(1-t)
      at.y=max(mix(brake.sy,ANKLE,t),height(at.pitch))
      if(u>=1){pin(foot);brake.down=true;m.landed=foot}
      else foot.mode='swing'
      return true
    }
    // It stays for as long as the leg can reach it.
    const gone=hypot(at.x-hipX-foot.side*.09-m.dx*dist,at.z-hipZ-m.dz*dist)
    const behind=dist-(at.x-hipX)*m.dx-(at.z-hipZ)*m.dz
    if(brake.age>.34||behind>.2&&gone>.68){brake=null;foot.early=true;return false}
    stand(foot,at.pitch+clamp(.75*smooth(behind,.1,.55)-at.pitch,-m.roll,m.roll))
    return true
  }
  function take(foot,phi,hip) {
    foot.hasty=aim(foot,phi,hip).down
    for(const key in foot.off)foot.off[key]=foot.at[key]-ideal[key]
    foot.off.yaw=wrap(foot.off.yaw)
    foot.from=max(0,(phi-g.duty)/(1-g.duty));foot.mode='swing';foot.age=0
  }
  function swing(foot,phi,hip) {
    aim(foot,phi,hip)
    const {at,off}=foot,u=max(0,(phi-g.duty)/(1-g.duty))
    foot.age+=m.dt
    // A shoe that left late still reaches its landing in time, and one that
    // left early falls in with the others at once.
    const left=foot.hasty?exp(-foot.age*16):1-smooth(u,foot.from,foot.from+(1-foot.from)*.8)
    const {x:wasX,z:wasZ}=at
    for(const key in off)at[key]=ideal[key]+off[key]*left
    clear(foot,at)
    at.y=max(at.y,height(at.pitch))
    // Turning on their heel, the free leg has further to go than one frame.
    const gone=hypot(at.x-wasX,at.z-wasZ),most=m.dt*(m.dash?9+1.6*m.speed:5+2.2*m.speed)
    if(gone>most){at.x=wasX+(at.x-wasX)*most/gone;at.z=wasZ+(at.z-wasZ)*most/gone}
  }
  function walk(foot,hip,hipX,hipZ) {
    const phi=frac(m.phase+(foot.side>0?0:.5))
    if(brake&&foot===brake.foot&&dig(foot,hip,hipX,hipZ))return
    if(foot===pusher) {
      const s=(g.touch+ahead(g.land)-(inX(foot.x,foot.z)-hipX)*m.dx-(inZ(foot.x,foot.z)-hipZ)*m.dz)/g.travel
      const far=s>.6&&hypot(foot.at.x-hipX-foot.side*.09-m.dx*dist,foot.at.z-hipZ-m.dz*dist)**2+(hip-.05-foot.at.y)**2>.77
      if(s<1&&!far&&foot.mode==='down'&&phi<.8)return stand(foot,foot.at.pitch+clamp(stancePitch(g,max(0,s))-foot.at.pitch,-m.roll,m.roll),tiptoe(g,s))
      pusher=null
      if(phi<g.duty)foot.early=true
    }
    if(phi>=g.duty)foot.early=false
    if(phi<g.duty&&!foot.early) {
      const {at}=foot
      if(foot.mode!=='down') {
        // Out of a jump or a throw the shoe is still in the air. Close to the
        // ground it comes down where it is.
        if(foot.mode==='swing'&&foot.age>.03&&at.y<ANKLE+.09||at.y<ANKLE+.02) {
          aim(foot,phi,hip)
          // The body has moved on since the last picture.
          if(hypot(ideal.x-at.x+m.dx*dist,ideal.z-at.z+m.dz*dist)<.08)Object.assign(at,ideal)
          else at.y=height(at.pitch)
          pin(foot,true)
          m.landed=foot
        }else {if(foot.mode!=='swing')take(foot,phi,hip);return swing(foot,phi,hip)}
      }
      stand(foot,at.pitch+clamp(stancePitch(g,phi/g.duty)-at.pitch,-m.roll,m.roll),tiptoe(g,phi/g.duty))
      const back=-((at.x-hipX)*m.dx+(at.z-hipZ)*m.dz)
      if(back<.24||hypot(at.x-hipX-foot.side*.09,at.z-hipZ)**2+(hip-.03-at.y)**2<REACH**2)return
      foot.early=true                       // trailing too far behind to stay down
    }
    if(foot.mode!=='swing') {
      // It leaves from where it stands on the field, somewhere between the last
      // picture and this one. A runner covers a good part of a step in that time.
      const over=foot.mode==='down'&&!foot.early?clamp((phi-g.duty)*g.length,0,dist):0
      if(foot.mode==='down')stand(foot,foot.early?foot.at.pitch:foot.at.pitch+clamp(g.push-foot.at.pitch,-m.roll,m.roll),g.toe)
      foot.at.x+=m.dx*over;foot.at.z+=m.dz*over
      take(foot,over&&over<dist?g.duty:phi,hip)
    }
    swing(foot,phi,hip)
  }
  // Standing: small sways never move a shoe. Once the stance has drifted too
  // far, or a run has just ended, one shoe at a time steps back under it. A
  // body that is still gliding to a stop gets its shoes set down where it ends.
  const goal={x:0,y:0,z:0,yaw:0,pitch:0}
  function settle(foot,wanted) {
    const {at}=foot,other=feet[foot.side<0?1:0],{dt}=m,want=Object.assign(goal,wanted)
    const out=foot===catcher?brace*(1-smooth(m.still,.2,.42)):0
    // In a turn on the spot the shoe is put down where the body will face by then.
    const wheeling=Math.sign(m.ahead)*min(abs(m.ahead),LEAD+abs(m.spin)*(foot.mode==='step'?max(0,foot.span-foot.age):.2))
    if(wheeling) {
      const {x,z}=want,k=cos(wheeling),q=sin(wheeling)
      want.x=x*k+z*q;want.z=z*k-x*q;want.yaw+=wheeling
    }
    want.x+=mirror*(c*restX-n*restZ)+m.dx*out;want.z+=n*restX+c*restZ+m.dz*out
    if(foot.mode==='down') {
      foot.rest+=dt
      // The heel comes up once the body has gone past.
      const past=-(at.x*m.dx+at.z*m.dz),lift=m.speed>.4?clamp((past-.14)*1.9,0,.95):0
      stand(foot,at.pitch+(lift-at.pitch)*(1-exp(-dt*18)))
      foot.drift=hypot(want.x-at.x,want.z-at.z)+.2*abs(wrap(want.yaw-at.yaw))
      if(foot.drift<(!halting&&m.speed>.03?.2:m.still<.8?.05:.1)||other.mode!=='down'||other.rest<.04)return
      // In a turn they take it in turns, and the shoe on that side opens the way.
      const turns=foot.rest-other.rest
      if(abs(m.wheel)>.35?abs(turns)>.05?turns<0:foot.side*m.wheel<0:foot.drift<other.drift*.95)return
    }
    if(foot.mode!=='step') {
      foot.sx=outX(at.x,at.z);foot.sz=outZ(at.x,at.z);foot.sy=at.y;foot.syaw=facing+mirror*at.yaw;foot.sp=at.pitch
      foot.span=(foot.mode==='down'?.17:.12)+.1*min(1,hypot(want.x-at.x,want.z-at.z))
      foot.mode='step';foot.age=0
    }
    foot.age+=dt
    const u=clamp(foot.age/foot.span),t=smooth(u),fx=inX(foot.sx,foot.sz),fz=inZ(foot.sx,foot.sz)
    at.x=mix(fx,want.x,t);at.z=mix(fz,want.z,t)
    at.y=mix(foot.sy,want.y,t)+min(.09,.035+.12*hypot(want.x-fx,want.z-fz))*sin(PI*u)
    const from=mirror*wrap(foot.syaw-facing)
    at.yaw=from+wrap(want.yaw-from)*t
    // Heel first into a braking step, toes last out of a small one.
    at.pitch=foot.sp*(1-t)+(out>.05?-.24:.3*(1-u))*sin(PI*u)
    at.y=max(at.y,height(at.pitch))
    if(other.mode==='down')clear(foot,at,.11)
    if(u>=1){Object.assign(at,want);clear(foot,at,.11);pin(foot,true);foot.drift=0}
  }
  // want is where the pose would stand. free means the pose owns its feet, as
  // in a throw or a dive; the shoes pick up from there afterwards. hip is how
  // high the hips ride, hipX and hipZ how far they are off the middle.
  function place(side,want,hip,free=false,hipX=0,hipZ=0) {
    const foot=feet[side<0?0:1],first=fresh
    if(free||fresh) {
      Object.assign(foot.at,want)
      pin(foot)
      if(want.y>height(want.pitch)+.04)foot.mode='air'
      foot.drift=0
    }else if(m.on)walk(foot,hip,hipX,hipZ)
    else settle(foot,want)
    if(side>0)fresh=false
    return follow(foot,first)
  }
  function follow(foot,first=false) {
    const {at}=foot,x=outX(at.x,at.z),z=outZ(at.x,at.z),k=m.dt>0&&!first?1/m.dt:0
    foot.vx=(x-foot.wx)*k;foot.vz=(z-foot.wz)*k;foot.vy=(at.y-foot.wy)*k
    foot.wx=x;foot.wz=z;foot.wy=at.y
    return at
  }
  // A step with an appointment: in the air now, down in `left` seconds at this
  // x, z and yaw of the frame, which may still be on the move. With left null
  // the shoe stays where it is and only rolls and turns about its ball.
  function tread(side,{x=0,z=0,yaw=null,pitch=0,lift=.1,heel=min(.5,4*lift),left=null}) {
    const foot=feet[side<0?0:1],{at}=foot,{dt}=m
    if(left===null) {
      if(foot.mode!=='down')return tread(side,{x:at.x,z:at.z,yaw:at.yaw,left:0,lift:0})
      foot.rest+=dt
      if(yaw!==null)foot.yaw+=clamp(wrap(facing+mirror*yaw-foot.yaw),-9*dt,9*dt)
      stand(foot,at.pitch+clamp(pitch-at.pitch,-15*dt,15*dt))
      return follow(foot)
    }
    yaw??=at.yaw
    // A new appointment, far from the old one, starts from where the shoe is.
    const gx=outX(x,z),gz=outZ(x,z),anew=foot.mode!=='tread'||hypot(gx-foot.gx,gz-foot.gz)>.25
    foot.gx=gx;foot.gz=gz
    if(anew) {
      Object.assign(foot,{mode:'tread',u:0,sx:foot.wx,sz:foot.wz,sy:at.y,syaw:facing+mirror*at.yaw,sp:at.pitch})
      // Taken over in mid-swing it does not stop dead in the air first.
      const span=max(.05,left+dt),fast=hypot(foot.vx,foot.vz),keep=span*min(1,8/max(8,fast))
      foot.ux=foot.vx*keep;foot.uz=foot.vz*keep;foot.uy=clamp(foot.vy,-2,2)*span
    }
    // Late for it: quickly, but not through the ground.
    if(left<=0&&foot.u<.8)left=.045
    foot.u+=(1-foot.u)*(left>0?dt/(left+dt):1)
    const {u}=foot,t=smooth(u),start=u*(1-u)**2,wx=foot.sx+foot.ux*start,wz=foot.sz+foot.uz*start,from=mirror*wrap(foot.syaw-facing)
    at.x=mix(inX(wx,wz),x,t);at.z=mix(inZ(wx,wz),z,t)
    at.yaw=from+wrap(yaw-from)*t
    // Heel first off the ground, and the toes come up again before it lands.
    at.pitch=mix(foot.sp,pitch,smooth(u,0,.85))+heel*sin(PI*u)*(1-u)
    at.y=max(mix(foot.sy+foot.uy*start,height(pitch),t)+lift*sin(PI*u),height(at.pitch))
    if(u>.98) {
      Object.assign(at,{x,z,yaw,pitch,y:height(pitch)})
      // The body has run away from it by now. It goes straight into the next step.
      if(m.speed>2&&x*m.dx+z*m.dz<-.7)foot.mode='air'
      else{pin(foot);foot.drift=0;m.landed=foot}
    }
    return follow(foot)
  }
  // How high the hips may ride before a planted leg would have to stretch.
  function ceiling(hipX,hipZ,yaw) {
    let top=9
    for(const {side,mode,at} of feet)if(mode==='down')top=min(top,roof(at,side,hipX,hipZ,yaw))
    return top
  }
  // The skeleton's frame moves, the shoes stay where they are on the field.
  function shift(nx,nz,yaw) {
    const held=feet.map(({at})=>[outX(at.x,at.z),outZ(at.x,at.z),facing+mirror*at.yaw])
    x=nx;z=nz;facing=yaw;c=cos(yaw);n=sin(yaw)
    feet.forEach(({at},i)=>{const [wx,wz,wyaw]=held[i];at.x=inX(wx,wz);at.z=inZ(wx,wz);at.yaw=mirror*wrap(wyaw-yaw)})
  }
  // The same for a body that goes on moving: what it feels turns as well.
  function revolve(yaw) {
    const by=yaw-facing,k=cos(by),q=mirror*sin(by)
    const turned=(o,a,b)=>{const x=o[a],z=o[b];o[a]=x*k-z*q;o[b]=x*q+z*k}
    turned(m,'dx','dz');turned(m,'bank','push')
    for(const foot of feet)turned(foot.off,'x','z')
    m.turn=wrap(m.turn-mirror*by)
    shift(x,z,yaw)
  }
  return {motion:m,feet,travel,face,place,tread,front,double,get braking(){return brake},ceiling,shift,revolve,get fresh(){return fresh},reset(){fresh=true}}
}

// How high a hip may ride over one shoe with that leg almost straight.
export const roof=(at,side,x,z,yaw)=>{
  const dx=x+side*.093*cos(yaw)-at.x,dz=z-side*.093*sin(yaw)-at.z
  return at.y+.004+sqrt(max(.09,REACH**2-dx*dx-dz*dz))
}

// Carries a body after the point the rules give it. That point moves in 30 Hz
// ticks and starts and stops dead, so a spring supplies the momentum. Small
// steps keep facing the ball; a real run turns the whole body into its path.
const TICK=1/30
export function createMover(root) {
  const steps=createStride(),{motion:m}=steps
  let vx=0,vz=0,tx=0,tz=0,ux=0,uz=0,rest=0,spin=0,running=false,halted=false,last=null,underway=9
  let walking=false,lane=0,strode=0,since=0,was=0,fall=0  // how far and how long they have been going this way
  // hold: the pose decides where to face. rate and cap limit the turn, per
  // second. tick is the time of the simulated frame and late how long ago that
  // was. stiff is how closely the body keeps up: a runner in a race lags less
  // than a fielder. top is the most the legs can do. goal is where somebody
  // who is slowing down will come to a stop: the last two steps go there.
  // pelvis is where a pose that turns the hips itself has them. dash says that
  // they run for all they are worth, and ran how many metres since the start.
  // square is for whoever is about to make a play: they keep their front to it.
  // jab opens a sprint with a short step of the near shoe, shuffle is all side
  // steps however far the chest is turned.
  function move(dt,x,z,yaw,{reset=false,hold=false,rate=20,cap=11,flip=1,tick=null,late=0,stiff=32,top=11.5,goal=null,pelvis=null,dash=0,ran=0,square=false,jab=false,shuffle=false}={}) {
    const {position:at,rotation}=root
    if(reset) {
      at.x=tx=x;at.z=tz=z;rotation.y=yaw
      vx=vz=ux=uz=rest=spin=strode=since=was=fall=0;running=walking=halted=false;last=tick;underway=9
      steps.reset()
    }else if(dt>0) {
      const same=x===tx&&z===tz,span=tick-last
      // The same place in two ticks running: the player has stopped. When no
      // tick comes at all, the line to the other side may only be slow.
      rest=same?rest+dt:0
      if(!same)halted=false
      else if(rest>(tick===null?.045:.12)||tick!==null&&tick!==last)halted=true
      if(tick!==last) {
        const known=tick!==null&&last!==null&&span>0&&span<.12
        ux=known?(x-tx)/span:0;uz=known?(z-tz)/span:0
      }
      tx=x;tz=z;last=tick;underway+=dt
      // Between two ticks the goal glides on, one tick behind the rules.
      const ahead=min(.067,late)-TICK,k=(halted?min(20,stiff):stiff)*mix(mix(.1,.16,dash),1,smooth(underway,0,2+dash)),fade=exp(-k*dt)
      let ex=at.x-x-ux*ahead,ez=at.z-z-uz*ahead
      const short=min(1,2*top/k/max(1e-6,hypot(ex,ez)))
      ex*=short;ez*=short
      const jx=(vx+k*ex)*dt,jz=(vz+k*ez)*dt
      vx=(vx-k*jx)*fade;vz=(vz-k*jz)*fade
      at.x+=(ex+jx)*fade-ex;at.z+=(ez+jz)*fade-ez
    }
    steps.travel(dt,at.x,at.z,halted||!!goal,(goal?.x??tx)-at.x,(goal?.z??tz)-at.z)
    square||=hold||dash>0
    m.mirror=flip
    m.square=square
    m.jab=jab;m.shuffle=shuffle
    if(!reset&&dt>0)turn(dt,yaw,square,hold,rate,cap,!!goal)
    else m.wheel=m.spin=m.chest=0
    m.dash=dash;m.deep=deepAt(ran)
    m.low=reset?0:m.low+(dash*m.deep-m.low)*(1-exp(-dt*14))
    steps.face(rotation.y,flip,pelvis)
    return m
  }
  // A step or two is taken facing the ball. Whoever goes further turns into it
  // and walks, a little later when they back away, with the chest half open.
  function turn(dt,watch,square,hold,rate,cap,slowing) {
    const {rotation}=root,{speed,course}=m,pace=m.pace=max(speed,halted?0:hypot(ux,uz)),left=yaw=>wrap(yaw-rotation.y)
    running=speed>(running?1.8:2.7)
    if(speed<.3){walking=false;strode=since=0}
    else {
      if(abs(wrap(course-lane))>.9){strode=since=0;lane=course}
      lane+=wrap(course-lane)*(1-exp(-dt*8));strode+=speed*dt;since+=dt
      const away=smooth(abs(wrap(course-watch)),1.9,2.5)
      walking||=running||since>.4&&strode>mix(.82,2,away)
    }
    // Slowing down to a stop they already come round for what is next.
    fall+=((speed-was)/dt-fall)*(1-exp(-dt*20));was=speed
    const stopping=(halted||slowing||fall<-3&&pace<speed+.5)&&!square&&speed<2.5
    if(stopping)walking=false
    // The rules say where next before the body gets there.
    const heading=pace>2.7&&hypot(ux,uz)>2.7?atan2(ux,uz):course
    const going=!stopping&&running&&!hold||walking&&!square,to=going?heading:watch
    let by=left(to)
    if(square) {
      // Half way round, keep turning the way the shoulders already go.
      if(abs(by)>2.4&&spin*by<0)by-=Math.sign(by)*TAU
      const step=clamp(by*(1-exp(-dt*rate)),-cap*dt,cap*dt)
      rotation.y+=step;spin=step/dt
    }else {
      // The short way round, or the one that keeps the ball in front of them.
      if(abs(by)>2.7&&(abs(spin)>1.2?spin*by<0:going&&left(watch)*by<0))by-=Math.sign(by)*TAU
      if(going&&speed>3&&m.on&&!steps.braking&&abs(wrap(heading-course))>1.8) {
        // They turn over the shoe that stops them, away from it.
        const side=-m.mirror*steps.front().side
        if(abs(by)>2.5&&by*side<0)by+=side*TAU
        steps.double(m.mirror*Math.sign(by),speed/42)
      }
      // No faster than the shoes can come along: with both of them on the ground
      // the hips only go so far, and wait for one to step round.
      const [a,b]=steps.feet,stuck=a.mode==='down'&&b.mode==='down'?smooth(min(a.spun,b.spun),.12,.5):0
      const most=(1-.85*stuck)*min(cap,pace<1.5?mix(5,3.4,smooth(speed,.2,1.2)):3.4+1.15*(pace-1.5))
      spin+=(clamp(by*(6+pace),-most,most)-spin)*(1-exp(-dt*(20+3*pace)))
      rotation.y+=spin*dt
    }
    const flip=m.mirror,open=square?0:clamp(left(watch),-.6,.6)*(1-smooth(speed,2.2,3.2))
    m.wheel=flip*by;m.spin=flip*spin
    m.chest+=(flip*open-m.chest)*(1-exp(-dt*9))
  }
  // A swing or a delivery has carried the body off its mark. It goes on from
  // where it got to. late: the rules are well ahead by then, and the first
  // strides have ground to make up.
  function seat(x,z,yaw,late=false) {
    root.position.x=x;root.position.z=z;root.rotation.y=yaw
    vx=vz=ux=uz=spin=strode=since=0;running=walking=halted=false;underway=late?0:9
    steps.shift(x,z,yaw)
  }
  // Look along another line from here on. Nothing about the player moves.
  function aim(yaw) {
    steps.revolve(yaw)
    root.rotation.y=yaw;spin=0
  }
  return {steps,move,seat,aim}
}

// The same cycle without a player: the ankle at a phase, on level ground.
export function sampleStride(g,phase,side,hip,out={}) {
  const p=ankleAt(g,frac(phase+(side>0?0:.5)),hip)
  out.x=side*g.track;out.y=p.up;out.z=p.along;out.yaw=side*.07;out.pitch=p.pitch;out.down=p.down
  return out
}
