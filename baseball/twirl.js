// What a hitter does with the bat on the last steps to the box and in front of
// it: two turns beside the hip, one wide circle of the whole arm, or a hand to
// the brim. A bat has some weight to it. It drops fast and climbs slowly, the
// hand gives way to the other side, and it comes to rest where it started, on
// the shoulder.
//
// Metres in the chest's frame, from the middle of the hips: x to the player's
// left, y up, z ahead. The bat is in the right hand; the rig mirrors a
// left-hander. Degrees: a turn of 0 is barrel up, 90 ahead, 180 down, 270
// behind. `out` leans the barrel away from the body.
import {spline} from './stride.js?v=sport45'

const {PI,sin,cos,min,max,exp,abs,atan2,asin,hypot}=Math,RAD=PI/180
const smooth=(v,a,b)=>{const t=max(0,min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
const mix=(a,b,t)=>a+(b-a)*t
const half=d=>((d+180)%360+360)%360-180

// The walk: the barrel over the shoulder, the hand in front of the chest.
export const REST={hand:[-.232,.398,.174],barrel:[-.16,.572,-.811]}
// Bought bats come thicker than that, up to lollipops and wands. A thick
// handle rides higher on the shoulder. With wings on the back there is no room
// behind it, so the barrel points up in front. `thick` is the radius where the
// bat lies on the shoulder, `girth` that of the thickest part, and `low` how
// much lower a smaller body has its shoulder.
export function restFor({thick=.02,girth=.034,winged=false,low=0}={}) {
  if(!winged)return {hand:[-.25,.5-low+1.05*max(0,thick-.02),.22],barrel:[-.2,.66,-.72]}
  const wide=smooth(girth,.045,.13)
  return {hand:[-.262-.05*wide,.262,.302],barrel:[-.05-.2*wide,.98,-.16+.1*wide]}
}
// A hanging hand is turned a little across the front, and so are the circles.
const ACROSS=.6,aheadX=sin(ACROSS),aheadZ=cos(ACROSS)
function point(turn,out,to) {
  const c=cos(out*RAD),a=c*sin(turn*RAD),n=sin(out*RAD)
  to[0]=aheadX*a-aheadZ*n;to[1]=c*cos(turn*RAD);to[2]=aheadZ*a+aheadX*n
  return to
}
// The same two angles for a barrel that lies somewhere already.
function lie([x,y,z]) {
  const l=hypot(x,y,z)
  return {turn:atan2((aheadX*x+aheadZ*z)/l,y/l)/RAD,out:asin((-aheadZ*x+aheadX*z)/l)/RAD}
}
const tracks=(at,values)=>{
  const curves=Object.entries(values).map(([name,list])=>[name,spline(at,list)])
  return (t,out)=>{for(const [name,curve] of curves)out[name]=curve(t);return out}
}

// Seconds from the moment the bat leaves the shoulder. from is that moment on
// the clock of the stop. The hand goes down over `down` and comes up over `up`.
const LOW=-53
const TWIRL={
  first:{from:-1.32,rounds:2,down:[.05,.44],up:[1.2,1.62],land:1.98,
    turn:spline([0,.09,.2,.34,.49,.62,.76,.9,1.03,1.14,1.27,1.41,1.56,1.67,1.8,1.91,1.98],
      [LOW,-51,-35,20,108,193,291,374,461,547,641,704,727,725,701,677,720+LOW])},
  again:{from:-.93,rounds:1,down:[.04,.38],up:[.62,1],land:1.32,
    turn:spline([0,.08,.18,.31,.44,.55,.67,.79,.92,1.01,1.13,1.24,1.32],
      [LOW,-50,-33,24,112,197,290,345,367,364,340,317,360+LOW])},
}
const HIP=[-.41,.085,.235]                  // where the hand turns the bat
// One wide circle: the hand and the barrel trailing behind it, until the bat
// stands at the end of a straight arm.
const CIRCLE=tracks([0,.14,.28,.4,.52,.64,.76,.88,1,1.13,1.3],{
  x:[-.232,-.3,-.36,-.42,-.5,-.6,-.56,-.46,-.42,-.42,-.42],
  y:[.398,.36,.12,-.06,.05,.42,.86,1.01,.82,.625,.585],
  z:[.174,.33,.42,.2,-.17,-.36,-.2,.16,.47,.565,.57],
  bx:[-.16,-.3,-.22,-.25,-.32,-.55,-.62,-.35,-.2,-.12,-.13],
  by:[.572,.93,.35,-.75,-.93,-.7,.05,.7,.97,.985,.99],
  bz:[-.811,.05,.9,.55,.05,-.45,-.78,-.62,-.1,.13,.03],
  yaw:[0,.03,.07,.02,-.12,-.25,-.24,-.06,.1,.13,.11],
  lean:[0,.01,.05,.06,.02,-.03,-.06,-.03,.02,.02,.01],
  roll:[0,.02,.05,.06,.03,-.02,-.08,-.08,-.03,0,0],
})
const HELD=1.3
const at={},turned=[0,0,0]

// cue: t and walk are seconds since the entrance began and when the walk ends,
// again a later and shorter trip, flair which of the three. Returns
//   hand, barrel  the grip and the way the bat points
//   thumb         the way the hand points along the handle: it can only follow
//                 so far, then the bat rolls through the fingers
//   free, reach   a place for the other hand, and how much it goes there
//   pinch, open   that hand turns its palm in and closes, or opens to wave
//   x, dip, lean, yaw, roll, list, look, nod  what the trunk and head add
export function strut({t,walk,again=false,flair=0},rest=REST,out={}) {
  const stop=t-walk,{hand=out.hand=[0,0,0],barrel=out.barrel=[0,0,0],thumb=out.thumb=[0,0,0],free=out.free=[0,0,0]}=out
  const home=lie(rest.barrel)
  let turn=home.turn,lean=home.out,fingers=turn,landed=0
  for(let i=0;i<3;i++){hand[i]=rest.hand[i];free[i]=0}
  Object.assign(out,{reach:0,pinch:0,open:false,x:0,dip:0,lean:0,yaw:0,roll:0,list:0,look:0,nod:0})
  let laid=true
  if(flair===1) {
    const show=TWIRL[again?'again':'first'],s=stop-show.from,whole=360*show.rounds
    landed=show.from+show.land
    if(s>0&&s<show.land) {
      const off=smooth(s,...show.down)*(1-smooth(s,...show.up)),w=degrees=>degrees*RAD
      turn=show.turn(s)
      // Whoever carries it elsewhere starts and ends there.
      turn+=(home.turn-LOW)*(1-smooth(s,.1,.34)+smooth(s,show.up[1]-.05,show.land))
      lean=mix(home.out,22+6*cos(w(turn)),smooth(s,.1,.4)*(1-smooth(s,show.up[0]+.12,show.land-.08)))
      // The wrist follows it over the top and down in front, lets it roll
      // through and is back in time to pick it up again.
      const easy=half(turn-60),loose=smooth(turn,62,125)*(1-smooth(turn,whole-95,whole-22))
      fingers=turn-half(easy-48*sin(w(easy)))*loose
      const back=turn+16
      for(let i=0;i<3;i++)hand[i]=mix(rest.hand[i],HIP[i],off)
      hand[0]-=.05*4*off*(1-off);hand[2]+=.05*4*off*(1-off)
      const give=.062*off
      hand[0]-=give*aheadX*sin(w(back));hand[1]-=give*cos(w(back));hand[2]-=give*aheadZ*sin(w(back))
      out.x=.014*off;out.dip=.006*off*(1-cos(w(turn)))
      out.yaw=off*(-.05+.035*sin(w(turn)));out.roll=off*(.05-.02*cos(w(turn)))
      // A look down at it, then up to where the ball will come from.
      const eyes=smooth(s,0,.24)*(1-smooth(s,show.up[0]-.25,show.up[1]-.1))
      out.look=-.36*eyes;out.nod=.14*eyes
    }
  }else if(flair===0) {
    const from=again?-.78:-.46,s=stop-from,leave=again?1.3:1.72,back=smooth(s,leave,leave+.42)
    landed=from+leave+.42
    if(s>0&&s<leave+.42) {
      // It takes a moment to get the bat moving.
      CIRCLE(min(s-.07*(1-exp(-s/.07)),HELD),at)
      // At arm's length it is never quite still.
      const sway=s>1?sin((s-1)*5.2)*exp(-(s-1)*1.7):0,open=1-back
      hand[0]=mix(at.x,rest.hand[0],back);hand[1]=mix(at.y+.012*sway,rest.hand[1],back);hand[2]=mix(at.z,rest.hand[2],back)
      turned[0]=at.bx-.05*sway;turned[1]=at.by;turned[2]=at.bz+.09*sway
      const lies=lie(turned)
      turn=mix(lies.turn,home.turn,back);lean=mix(lies.out,home.out,back)
      if(!back){laid=false;for(let i=0;i<3;i++)barrel[i]=turned[i]}
      if(s<.14)for(let i=0;i<3;i++){const on=smooth(s,0,.14);hand[i]=mix(rest.hand[i],hand[i],on);barrel[i]=mix(rest.barrel[i],barrel[i],on)}
      out.yaw=at.yaw*open;out.lean=at.lean*open;out.roll=at.roll*open
      out.x=.02*smooth(s,.2,.9)*open
      out.look=-.2*smooth(s,0,.3)*(1-smooth(s,.6,1));out.nod=-.05*smooth(s,.8,1.2)
      if(!again) {
        // The other hand hitches up the sleeve.
        const tug=.03*sin(PI*smooth(s,1.3,1.62))
        free[0]=-.222+.4*tug;free[1]=.54+.5*tug;free[2]=.245-tug
        out.reach=smooth(s,.94,1.28)*(1-smooth(s,1.62,2))
        out.pinch=smooth(out.reach,.4,.9)
      }
      fingers=turn
    }
  }else {
    // Two fingers to the brim, a nod, and a hand for the stands.
    const up=smooth(stop,-.08,.3),wave=again?0:smooth(stop,.62,.9)*(1-smooth(stop,1.14,1.3)),down=again?smooth(stop,.5,.95):smooth(stop,1.18,1.66)
    free[0]=mix(.125,.4,wave)+.03*sin(stop*9)*wave;free[1]=mix(.735,.9,wave);free[2]=mix(.225,.3,wave)
    out.reach=up*(1-down);out.open=wave>.05
    out.nod=.17*sin(PI*smooth(stop,.3,.62))-.07*smooth(stop,.6,.9);out.look=.1*wave
    out.lean=.05*sin(PI*smooth(stop,.3,.62));out.yaw=-.06*up*(1-down);out.roll=-.025*out.reach
    landed=.1
  }
  // It drops the last bit onto the shoulder and gives once. Later on it gets
  // a tap or two there while they wait.
  const since=stop-landed
  if(laid) {
    if(since>0)turn+=4.5*abs(sin(since*17))*exp(-since*9)
    if(!again)turn+=8*(sin(PI*smooth(since,.46,.72))+.7*sin(PI*smooth(since,.76,.98)))
    if(since>0)fingers=turn
    point(turn,lean,barrel)
  }
  if(laid)point(fingers,lean,thumb)
  else for(let i=0;i<3;i++)thumb[i]=barrel[i]
  // At ease: the weight goes onto one leg and the other hip drops.
  const easy=smooth(stop,.2,.95)
  out.x+=.024*easy;out.list+=.045*easy;out.roll-=.03*easy
  out.nod-=.05*smooth(since,-.2,.35)
  return out
}

// The way the left thumb points, in the chest's frame, for a forearm that
// points along `fore`. A free hand keeps its palm to the thigh, ahead and
// down. `pinch` turns the palm in to the player's own chest.
export function thumbOf([x,y,z],pinch,to=[0,0,0]) {
  const down=max(0,-y),up=max(0,y),ahead=max(0,z)
  const a=(down+.45*ahead+.25*up)*(1-pinch),b=.8*ahead*(1-up)*(1-pinch),c=mix(-1.2*up-.001,1,pinch)
  to[0]=y*c-z*b;to[1]=z*a-x*c;to[2]=x*b-y*a
  const l=hypot(...to)||1
  for(let i=0;i<3;i++)to[i]/=l
  return to
}
