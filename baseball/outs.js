// What a body does in the second around an out: a ball taken out of the air, a
// glove put on a runner, and the runner who feels it. A catch gives with the
// ball and brings it in to the chest. A tag reaches for the runner, goes along
// with them for a moment and comes away. Then the ball is shown, and everybody
// lets go.
//
// Seconds count from the moment the ball or the runner meets the glove. Hands
// are metres in the chest's frame, from the middle of the hips: x to the
// glove side, y up, z ahead; the glove is on the left and the rig mirrors a
// left-hander. Hips and shoes are in the skeleton's frame.
import {spline} from './stride.js?v=sport52'

const {PI,sin,min,max,abs}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v)),mix=(a,b,t)=>a+(b-a)*t
export const smooth=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

// One table per channel: hips y, trunk, where the head looks (nod is down),
// the shoes, both hands.
const table=(at,values)=>{
  const curves=Object.entries(values).map(([name,list])=>[name,spline(at,list)])
  return (t,out)=>{for(const [name,curve] of curves)out[name]=curve(t);return out}
}
const blend=(a,b,t,out)=>{for(const name in a)out[name]=mix(a[name],b[name],t);return out}

// The same half second at three heights: over the forehead, in front of the
// chest, and at the knees. All three end with the ball at the chest.
const CATCH=[-.5,-.3,-.12,0,.09,.2,.34,.52]
const catches=[
  [.5,table(CATCH,{
    y:[.8,.7,.6,.575,.58,.68,.81,.885],lean:[.42,.62,.86,.92,.88,.6,.28,.09],yaw:[0,-.05,-.12,-.14,-.12,-.14,-.16,-.1],
    nod:[.2,.34,.46,.5,.52,.44,.2,.02],stance:[.24,.25,.26,.26,.26,.24,.22,.2],ahead:[.06,.16,.26,.28,.28,.22,.14,.08],
    lx:[.16,.12,.08,.07,.06,.04,.03,.04],ly:[.14,.24,.4,.44,.38,.3,.32,.34],lz:[.42,.5,.58,.6,.46,.33,.27,.26],
    rx:[-.18,-.12,-.08,-.07,-.065,-.07,-.075,-.07],ry:[.12,.18,.32,.37,.35,.3,.33,.36],rz:[.38,.44,.5,.53,.43,.31,.26,.25]})],
  [1.25,table(CATCH,{
    y:[.85,.835,.825,.825,.81,.82,.855,.895],lean:[.22,.24,.21,.18,.14,.11,.1,.07],yaw:[0,-.04,-.1,-.12,-.12,-.16,-.18,-.1],
    nod:[-.05,0,.04,.08,.18,.26,.14,0],stance:[.22,.225,.23,.23,.23,.225,.21,.2],ahead:[.06,.1,.15,.16,.16,.14,.1,.08],
    lx:[.16,.12,.075,.055,.045,.03,.025,.04],ly:[.18,.28,.38,.4,.36,.34,.35,.34],lz:[.4,.46,.5,.49,.34,.27,.255,.26],
    rx:[-.17,-.11,-.065,-.055,-.06,-.07,-.075,-.07],ry:[.18,.26,.33,.35,.34,.34,.36,.36],rz:[.36,.42,.45,.44,.33,.26,.25,.25]})],
  [1.9,table(CATCH,{
    y:[.9,.89,.88,.88,.855,.835,.86,.9],lean:[.08,.02,-.04,-.06,.0,.09,.1,.06],yaw:[0,-.03,-.06,-.07,-.09,-.15,-.18,-.1],
    nod:[-.28,-.34,-.4,-.4,-.24,.14,.14,0],stance:[.19,.2,.205,.205,.21,.21,.2,.19],ahead:[.05,.08,.12,.12,.12,.12,.1,.08],
    lx:[.16,.12,.07,.055,.045,.03,.022,.04],ly:[.3,.7,.92,.95,.8,.55,.4,.34],lz:[.36,.38,.35,.33,.31,.28,.255,.26],
    rx:[-.2,-.12,-.065,-.055,-.058,-.068,-.078,-.07],ry:[.22,.6,.84,.87,.76,.55,.41,.36],rz:[.33,.35,.33,.31,.31,.28,.25,.25]})],
]
const lower={},upper={}
function catchPose(t,height,out) {
  const [low,chest,high]=catches,[a,b]=height<chest[0]?[low,chest]:[chest,high]
  const u=clamp((height-a[0])/(b[0]-a[0]))
  if(!(u>0))return a[1](t,out)
  if(!(u<1))return b[1](t,out)
  return blend(a[1](t,lower),b[1](t,upper),u,out)
}

// A tag on somebody who is running past, and one on somebody on the ground.
const TAG=[-.45,-.25,-.1,0,.1,.22,.38,.6]
const STANDING=table(TAG,{
  y:[.85,.825,.815,.82,.825,.835,.86,.895],lean:[.32,.36,.38,.36,.3,.22,.13,.07],yaw:[-.06,-.14,-.32,-.42,-.3,-.16,-.12,-.08],
  nod:[.02,.04,.06,.08,.08,.06,.1,.02],stance:[.23,.24,.25,.25,.25,.24,.22,.2],ahead:[.08,.16,.24,.25,.24,.2,.13,.08],
  lx:[.07,.08,.1,.1,.12,.13,.08,.05],ly:[.14,.2,.34,.4,.4,.36,.34,.35],lz:[.33,.36,.52,.6,.58,.46,.32,.27],
  rx:[-.05,-.04,-.01,.01,-.06,-.11,-.08,-.07],ry:[.15,.18,.3,.33,.26,.24,.33,.37],rz:[.32,.34,.46,.49,.38,.32,.28,.25]})
const DOWN=table(TAG,{
  y:[.73,.67,.57,.53,.515,.55,.68,.83],lean:[.48,.6,.86,.96,.98,.86,.48,.18],yaw:[-.05,-.1,-.24,-.32,-.32,-.24,-.08,.02],
  nod:[.2,.3,.44,.52,.54,.46,.2,0],stance:[.29,.3,.31,.31,.31,.3,.27,.23],ahead:[.1,.16,.24,.26,.26,.24,.18,.1],
  lx:[.08,.07,.06,.05,.05,.08,.17,.2],ly:[.26,.32,.4,.44,.44,.46,.64,.76],lz:[.4,.46,.56,.6,.59,.52,.4,.31],
  rx:[-.09,-.1,-.15,-.2,-.21,-.21,-.2,-.19],ry:[.22,.24,.26,.24,.23,.22,.2,.21],rz:[.37,.38,.36,.31,.3,.3,.29,.26]})

// From here on it is over. Everybody has their own way of showing it. Each
// starts with both hands around the ball at the chest, or the glove in the air.
const END=[.52,.7,.9,1.2,1.5,1.85]
const ENDS={
  // The ball comes out of the glove and goes up for the umpire.
  ball:table(END,{
    y:[.9,.905,.915,.92,.922,.922],lean:[.06,.04,.0,-.01,.02,.03],yaw:[-.08,-.02,.1,.12,.04,0],nod:[.02,-.02,-.08,-.06,0,.02],
    stance:[.2,.19,.185,.185,.18,.18],ahead:[.08,.07,.06,.05,.04,.03],
    lx:[.045,.18,.29,.31,.31,.31],ly:[.35,.2,.03,-.02,-.05,-.06],lz:[.265,.25,.14,.1,.08,.07],
    rx:[-.07,-.22,-.3,-.31,-.31,-.3],ry:[.365,.52,.86,.9,.36,-.03],rz:[.25,.3,.19,.17,.22,.08]}),
  // A knock or two into the pocket.
  knock:table(END,{
    y:[.9,.905,.912,.92,.922,.922],lean:[.06,.06,.06,.04,.03,.03],yaw:[-.08,-.05,-.03,0,0,0],nod:[.06,.12,.08,-.02,0,.02],
    stance:[.2,.19,.185,.18,.18,.18],ahead:[.08,.07,.06,.05,.04,.03],
    lx:[.045,.06,.07,.09,.26,.3],ly:[.35,.33,.32,.28,.06,-.04],lz:[.265,.3,.31,.3,.17,.08],
    rx:[-.07,-.09,-.09,-.12,-.27,-.3],ry:[.365,.36,.35,.27,.02,-.04],rz:[.25,.3,.31,.27,.13,.08]}),
  // Two down: the fingers say so, all around the infield.
  count:table(END,{
    y:[.9,.905,.915,.92,.922,.922],lean:[.06,.04,.01,0,.02,.03],yaw:[-.08,-.02,.08,.02,-.02,0],nod:[.02,-.02,-.06,-.05,0,.02],
    stance:[.2,.19,.185,.185,.18,.18],ahead:[.08,.07,.06,.05,.04,.03],
    lx:[.045,.14,.24,.27,.3,.31],ly:[.35,.24,.1,.07,-.02,-.05],lz:[.265,.27,.2,.18,.1,.07],
    rx:[-.07,-.17,-.27,-.29,-.3,-.3],ry:[.365,.5,.8,.86,.3,-.03],rz:[.25,.3,.24,.22,.2,.08]}),
  // Three: a fist, and off the field.
  fist:table(END,{
    y:[.9,.885,.9,.92,.922,.922],lean:[.06,.12,.1,.05,.04,.03],yaw:[-.08,-.12,-.02,.04,0,0],nod:[.02,.06,.04,-.02,0,.02],
    stance:[.2,.21,.2,.18,.18,.18],ahead:[.08,.1,.08,.05,.04,.03],
    lx:[.045,.1,.18,.26,.3,.31],ly:[.35,.3,.18,.06,-.02,-.05],lz:[.265,.29,.27,.17,.1,.07],
    rx:[-.07,-.16,-.2,-.24,-.29,-.3],ry:[.365,.2,.42,.3,.02,-.03],rz:[.25,.3,.36,.28,.13,.08]}),
}
// After a tag on the ground the glove goes up as it is, with the ball in it.
const RAISED=table([.6,.8,1.05,1.3,1.6,1.9],{
  y:[.83,.885,.905,.915,.92,.922],lean:[.18,.08,.03,.02,.03,.03],yaw:[.02,.06,.05,0,0,0],nod:[0,-.06,-.06,.06,.02,.02],
  stance:[.23,.2,.19,.185,.18,.18],ahead:[.1,.08,.07,.05,.04,.03],
  lx:[.2,.2,.21,.12,.26,.31],ly:[.76,.84,.8,.36,.05,-.05],lz:[.31,.27,.27,.28,.15,.07],
  rx:[-.19,-.24,-.27,-.1,-.26,-.3],ry:[.21,.06,-.01,.3,.02,-.03],rz:[.26,.14,.1,.27,.12,.08]})
const WAYS=['ball','knock']
// How somebody finishes: by the number of outs, and by who they are.
export const wayOf=(outs,seed)=>outs===3?'fist':outs===2&&seed%3!==1?'count':WAYS[seed%2]

const later={},still={}
function finish(t,way,out) {
  const from=.44,to=.6
  if(t<=from)return
  ENDS[way](t,later)
  const u=smooth(t,from,to)
  for(const name in later)out[name]=mix(out[name],later[name],u)
}
function dress(t,way,out,raised=false) {
  // The ball leaves the glove for the bare hand as that one closes on it.
  const taken=raised?1.32:.6
  out.inHand=way==='ball'||raised?smooth(t,taken,taken+.07):0
  out.right=way==='count'&&t>.66&&t<1.42?'victory':way==='fist'&&t>.56&&t<1.25?'fist':abs(t)<.5&&!raised?'open':'relaxed'
  if(way==='count') {
    // It turns so that the outfield can see it as well.
    const about=smooth(t,.85,1)*(1-smooth(t,1.3,1.45))
    out.look+=.35*sin((t-.85)*4.4)*about
  }
  if(way==='knock') {
    // The bare hand comes away and lands in the pocket again.
    const beat=(a,b)=>t>a&&t<b?sin(PI*(t-a)/(b-a)):0,off=beat(.6,.84)+.8*beat(.88,1.1)
    out.r[0]-=.11*off;out.r[1]+=.05*off;out.r[2]+=.04*off
    out.l[2]-=.012*off
  }
  return out
}
function hands(out) {
  const l=out.l??=[0,0,0],r=out.r??=[0,0,0]
  l[0]=out.lx;l[1]=out.ly;l[2]=out.lz;r[0]=out.rx;r[1]=out.ry;r[2]=out.rz
  return out
}
const pocket=(out,x,y,z)=>{const p=out.pocket??=[0,0,0];p[0]=x;p[1]=y;p[2]=z}

// height is where the glove meets the ball, over the player's own ground.
// reach is how much of the way to the ball itself the glove goes, on top of
// the pose. near and both say how far the glove and the bare hand have left
// the swing of a running stride.
// landed: seconds since they came down from a leap. The knees take it.
// side: 1 for a ball that comes from behind and is taken beside the hip.
export function catchAt(t,{height=1.6,way='ball',speed=0,landed=null,side=0}={},out={}) {
  catchPose(t,height,out)
  const open=side*smooth(t,-.34,-.08)*(1-smooth(t,.08,.4))
  if(open) {
    // The chest opens to the glove so that they can see it come.
    out.yaw+=.5*open;out.nod*=1-open
    out.lx=mix(out.lx,.46,open);out.lz=mix(out.lz,.02,open);out.ly=mix(out.ly,.28,open)
  }
  if(landed!=null) {
    const sink=landed<.09?smooth(landed,0,.09):1-smooth(landed,.09,.42)
    out.y-=.17*sink;out.lean+=.26*sink;out.stance+=.05*sink
  }
  finish(t,way,out)
  hands(out)
  Object.assign(out,{x:0,z:0,roll:0,look:0,hip:.4*out.yaw,eyes:1-smooth(t,.42,.6)})
  const up=smooth(t,-.42,-.1)
  out.reach=smooth(t,-.32,-.05)*(1-smooth(t,.015,.17))
  // At a sprint only the glove goes up, and late. The other arm keeps pumping.
  const fast=smooth(speed,3,6.5),off=smooth(t,.5,.9)
  out.near=mix(up,smooth(t,-.26,-.04),fast)*(1-off*fast*.4)
  out.both=mix(smooth(t,-.4,-.12),.85*smooth(t,.04,.24),fast)
  out.pair=mix(smooth(t,-.3,-.06),0,fast)*(1-smooth(t,.05,.2))
  // Up to the sky, out to the ball, or scooping, and shut against the chest.
  const high=smooth(height,.75,1.5),shut=smooth(t,.12,.3)
  pocket(out,mix(-.15,-.85,shut),mix(mix(1.1,.35,high),.1,shut),mix(mix(.6,.9,high),-.25,shut))
  if(open)pocket(out,mix(out.pocket[0],.25,open),mix(out.pocket[1],.35,open),mix(out.pocket[2],-.9,open))
  dress(t,way,out)
  return out
}

// Up for a ball over their head, off the right shoe and stretched out behind
// the glove. u is how far through the air they are, below 0 the last step and
// above 1 on the ground again, and height how far off the ground. The shoes
// hang from the hips: the left one drives up and comes down first.
export const AIR=.72,FULL=.85
export const airborne=(u,height=FULL)=>u>0&&u<1?height*4*u*(1-u):0
const LEAP=[-.18,0,.2,.45,.7,.9,1]
const flying=table(LEAP,{
  y:[.83,.93,.965,.965,.95,.925,.9],lean:[.3,.13,.02,-.05,.02,.16,.24],yaw:[-.05,-.2,-.34,-.36,-.26,-.16,-.12],
  roll:[0,.06,.17,.2,.13,.05,0],nod:[-.3,-.42,-.42,-.36,-.08,.1,.16],
  rx:[-.26,-.36,-.54,-.6,-.54,-.42,-.3],ry:[.08,.42,.42,.2,.18,.2,.22],rz:[.06,.42,.26,-.02,.08,.2,.27],
  // left shoe, then the one that pushes off, from the hips
  fx:[.13,.12,.11,.12,.12,.12,.12],fy:[-.72,-.55,-.52,-.6,-.76,-.81,-.8],fz:[.1,.24,.24,.12,.1,.2,.24],fp:[.2,.35,.45,.55,.3,-.08,-.12],
  bx:[-.12,-.11,-.12,-.13,-.12,-.12,-.12],by:[-.72,-.76,-.79,-.74,-.72,-.78,-.76],bz:[-.12,-.24,-.32,-.36,-.26,-.12,-.12],bp:[.3,.95,1.15,1.05,.7,.35,.3],
})
export function leapAt(t,u,out={},height=FULL) {
  flying(clamp(u,-.18,1),out)
  out.y+=airborne(u,height)
  out.fy+=out.y;out.by+=out.y
  // The glove is up in time, and brings the ball in on the way down.
  const up=smooth(u,-.12,.24),back=smooth(t,.05,.3)
  out.lx=mix(mix(.14,.16,up),.06,back);out.ly=mix(mix(.3,1.06,up),.42,back);out.lz=mix(mix(.4,.2,up),.33,back)
  const join=smooth(t,.12,.34)
  out.rx=mix(out.rx,-.07,join);out.ry=mix(out.ry,.42,join);out.rz=mix(out.rz,.31,join)
  hands(out)
  Object.assign(out,{x:0,z:0,look:0,hip:.4*out.yaw,stance:.2,ahead:.1,eyes:1-smooth(t,.42,.6),near:1,both:1,pair:0,inHand:0,right:'open'})
  out.reach=smooth(t,-.22,-.03)*(1-smooth(t,.02,.16))
  pocket(out,mix(-.15,-.85,back),mix(.3,.1,back),mix(.95,-.25,back))
  return out
}

// low: the runner is on the ground.
export function tagAt(t,{low=false,way='ball',speed=0}={},out={}) {
  ;(low?DOWN:STANDING)(t,out)
  if(low&&t>.5) {
    RAISED(t,still)
    const u=smooth(t,.5,.66)
    for(const name in still)out[name]=mix(out[name],still[name],u)
  }else if(!low)finish(t,way,out)
  hands(out)
  Object.assign(out,{x:0,z:0,roll:0,look:0,hip:.45*out.yaw,eyes:1-smooth(t,.4,.62)})
  out.reach=low?smooth(t,-.24,-.03)*(1-smooth(t,.15,.33)):smooth(t,-.2,-.02)*(1-smooth(t,.06,.24))
  const fast=smooth(speed,2.5,6)
  out.near=mix(smooth(t,-.6,-.35),smooth(t,-.4,-.15),fast)
  out.both=out.near
  // Both hands on the ball until the last stretch, then the glove goes alone.
  out.pair=low?0:.5*(1-smooth(t,.02,.14))
  // The ball stays covered: the back of the leather is what touches.
  const shut=smooth(t,.2,.42)
  if(low)pocket(out,mix(-.35,-.1,shut),mix(.55,.1,shut),mix(-.75,1,shut))
  else pocket(out,mix(-.9,-.85,shut),mix(.2,.1,shut),mix(-.3,-.25,shut))
  dress(t,low?'raised':way,out,low)
  return out
}

// The runner arches away from a glove at their side and loses their stride. t
// counts from the touch, side is +1 for a glove on the runner's left.
export function dodgeAt(t,side,out={}) {
  const sway=smooth(t,-.24,-.02)*(1-smooth(t,.1,.5)),arms=smooth(t,-.2,.02)*(1-smooth(t,.2,.62))
  const down=smooth(t,.35,.95)
  out.sway=sway;out.arms=arms;out.down=down
  out.x=-.075*side*sway;out.roll=.26*side*sway;out.yaw=.36*side*sway;out.lean=-.1*sway+.05*down
  out.nod=.34*down
  const l=out.l??=[0,0,0],r=out.r??=[0,0,0]
  l[0]=side>0?.4:.46;l[1]=side>0?.74:.46;l[2]=side>0?.02:.16
  r[0]=side>0?-.46:-.4;r[1]=side>0?.46:.74;r[2]=side>0?.16:.02
  return out
}

// Up from a slide when nobody is in a hurry any more: sit up, a hand and a
// knee on the ground, and stand over the bag. 0 is the slide, 1 on their feet.
// For somebody who led with the left leg, like slide.js.
const RISE=[0,.18,.36,.52,.68,.84,1]
const rising=table(RISE,{
  y:[.092,.115,.17,.33,.53,.76,.9],z:[-1.02,-.98,-.84,-.6,-.38,-.2,-.12],lean:[-.53,-.35,-.02,.5,.78,.5,.16],
  yaw:[-.2,-.22,-.28,-.3,-.16,-.05,0],roll:[.16,.12,-.04,-.12,-.06,0,0],nod:[.13,.16,.26,.4,.5,.3,.12],
  lx:[.58,.5,.3,.25,.24,.27,.29],ly:[.522,.52,.5,.52,.56,.66,.81],lz:[-1.05,-.86,-.46,-.14,-.02,.02,-.02],
  rx:[-.47,-.45,-.43,-.37,-.27,-.26,-.29],ry:[.075,.08,.085,.09,.3,.62,.83],rz:[-1.86,-1.58,-1.16,-.72,-.16,.02,-.02],
  // the shoe against the bag, then the one that was folded under
  fx:[.14,.15,.16,.17,.18,.185,.19],fy:[.122,.12,.11,.09,.083,.083,.083],fz:[-.353,-.35,-.32,-.25,-.19,-.16,-.14],fp:[-1.2,-.7,-.2,0,0,0,0],
  bx:[.05,0,-.1,-.16,-.18,-.185,-.19],by:[.123,.14,.15,.165,.15,.12,.083],bz:[-.7,-.74,-.82,-.8,-.74,-.48,-.16],bp:[.25,.5,.75,.85,.75,.35,0],
  by_:[1.45,1.1,.5,.1,-.05,-.1,-.12],br:[1.2,.8,.2,0,0,0,0],
})
export const riseAt=(u,out={})=>rising(clamp(u),out)
