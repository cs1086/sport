// Getting rid of the ball: what the feet have to do first, how long that
// takes, and how true the throw flies. The rules, the release bar and the
// picture all read the same plan. Seconds and metres throughout.
const {abs,cos,sin,exp,hypot,max,min,sqrt,PI}=Math
const clamp=(n,lo=0,hi=1)=>min(hi,max(lo,n))
const ease=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

export const OUTFIELD=new Set(['LF','CF','RF'])
export const WHIP=.13            // the arm, from cocked to the fingertips
export const STEPS=.36           // the back foot planted, the front foot out
export const PIVOT=.28           // only the front foot
export const TOSS=8.5            // from here a short toss will do
const BRAKE=15,COAST=5           // m/s² against the run, and along with it
export const CARRY=2.3           // m/s behind the ball once it is gone
export const GETAWAY=24           // m/s² to turn that into a run somewhere else

// One bar for pitches and for throws. The needle runs up and comes back again,
// `sweep` seconds for both ways. The first press takes the strength, the second
// one lets go of the ball: best at MARK of the sweep, on the way back.
export const PEAK=.5,MARK=.82
export function needle(u) {
  const t=clamp(u)
  return t<=PEAK?{pos:t/PEAK,dir:'up'}:{pos:(1-t)/(1-PEAK),dir:'back'}
}
export const MARK_AT=needle(MARK).pos
const BOUNCE=.07                 // s in which another press is the same one
const TOPPED=.72                 // still full enough to mean the strength
// What a press at `t` does to a bar: 'power', 'release', or null if it does not
// count. Whoever leaves the first press out gives it everything they have.
// `from` is the first moment the ball can leave the hand.
export function pressBar(bar,t,from=0) {
  if(bar.pressed!=null||t<(bar.tapped??0)+BOUNCE)return null
  const {pos,dir}=needle(t/bar.sweep)
  if(bar.power==null&&(dir==='up'||pos>TOPPED)) {
    bar.power=pos;bar.tapped=t
    return 'power'
  }
  if(dir==='up'||t<from)return null
  bar.power??=1;bar.pressed=min(t,bar.sweep)
  return 'release'
}
// The rules keep their own clock. A player in a room sends what their own bar
// showed, and gets it as long as the trip here explains the difference: this
// press may have been held up, or the one that started the bar.
const TRIP=.3
export const barTime=(at,shown)=>Number.isFinite(shown)&&Math.abs(shown-at)<TRIP?shown:at

// What is left of the run when the ball is in the glove. Speed along the line
// of the throw is worth keeping; the rest has to go before the arm comes over.
const slower=(v,by)=>v>0?max(0,v-by):min(0,v+by)
export function coast(p,{dx=0,dy=0}={},dt) {
  const a=p.vx*dx+p.vy*dy,b=p.vy*dx-p.vx*dy
  if(!dx&&!dy) {
    const v=hypot(p.vx,p.vy),k=v?slower(v,BRAKE*dt)/v:0,by=(1+k)/2*dt
    p.x+=p.vx*by;p.y+=p.vy*by;p.vx*=k;p.vy*=k
    return p
  }
  const a1=slower(a,(a>0?COAST:BRAKE)*dt),b1=slower(b,BRAKE*dt),along=(a+a1)/2*dt,across=(b+b1)/2*dt
  p.x+=dx*along-dy*across;p.y+=dy*along+dx*across
  p.vx=dx*a1-dy*b1;p.vy=dy*a1+dx*b1
  return p
}
const spent=(v,dec,t)=>{const s=min(max(0,t),abs(v)/dec);return v*s-Math.sign(v)*dec*s*s/2}
// The same for one direction at a time: `along` the throw, or across it.
export const glide=(v,t,along=true)=>spent(v,along&&v>0?COAST:BRAKE,t)
// How far that carries them along the line and across it in t seconds.
export const drift=(vx,vy,dx,dy,t)=>{
  const a=vx*dx+vy*dy
  return {along:spent(a,a>0?COAST:BRAKE,t),across:spent(vy*dx-vx*dy,BRAKE,t)}
}
// A crow hop gains ground between the catch and the stride: half a second for
// the whole of it, and less ground when there is less time.
export const HOP=1.15,HOPPING=.5
export function hopped({hop,set,recovery=0},t) {
  if(!hop)return 0
  const land=set-.12,from=max(recovery,land-HOPPING)
  return HOP*hop*clamp((land-from)/HOPPING)*ease(t,from,max(from+.05,land))
}

// The work before the arm can go. `brace` is how much of the run is the wrong
// way, `hop` how much of a crow hop the distance asks for, `turn` how far the
// shoulders have to come round. `set` is when the front foot lands and the arm
// is up, `windup` when the ball leaves the hand.
export function footwork({pos,range,dx=0,dy=1,vx=0,vy=0,held=0,transfer=0,plant=0,quick=false,pivot=false,air=0,facing=null,left=false}) {
  const plain={brace:0,hop:0,turn:0,setup:0,footwork:null}
  if(quick)return {...plain,style:'snap',set:0,arm:.11}
  // A catcher has to come out of the crouch and change hands on the way.
  if(transfer)return {...plain,style:'full',set:max(.3,transfer-held-WHIP),arm:WHIP}
  const speed=hypot(vx,vy),toward=speed>1e-4?(vx*dx+vy*dy)/speed:1
  let brace=clamp((speed-1.4)/6)*clamp((.45-toward)/1.45)
  if(air>.05)brace=max(brace,.45)
  if(brace<.12)brace=0
  const outfield=OUTFIELD.has(pos)
  let hop=outfield?clamp((range-16)/34,.35,1):clamp((range-28)/18)
  if(hop<.05)hop=0
  // The front shoulder points at the target. Whoever faces the other way has
  // to come round first.
  const turn=facing?abs(Math.atan2(facing.x*dx+facing.y*dy,(facing.x*dy-facing.y*dx)*(left?-1:1)))/PI:0
  const label=brace&&hop?'both':brace?'brace':hop?'hop':null
  // The catcher at the backstop bends down to the foot of the padding first.
  const dig=outfield?0:max(0,plant-held)
  if(!outfield&&range<TOSS)
    return {brace,hop:0,turn,setup:.2*brace+dig,footwork:brace?'brace':null,style:'toss',set:.12+.24*brace+dig,arm:.1}
  if(outfield) {
    const extra=max(plant,brace?.14+.32*brace:0)
    const set=max(STEPS,.72+extra-held-WHIP)
    return {brace,hop,turn,setup:max(0,set-STEPS),footwork:label,style:'full',set,arm:WHIP}
  }
  // Round the bag on a double play the back foot is down already.
  if(pivot)return {brace:0,hop:0,turn,setup:0,footwork:null,style:'full',set:PIVOT+.05*turn,arm:WHIP-.01}
  // Time spent holding the ball has already gone into getting set, and a
  // short throw can do with less.
  const far=clamp((range-10)/20)
  const setup=(.18+.18*far)*brace+.17*hop+.09*turn+.08*far+dig
  const set=STEPS+max(0,setup-(brace?0:min(.12,held*.6)))
  return {brace,hop,turn,setup:set-STEPS,footwork:label,style:'full',set,arm:WHIP}
}

// How soon the arm can be up at the earliest: both presses have to fit in
// before it. Out of the crouch and round the bag there is less time to lose.
export const QUICKEST=.52,TURNING=.44
// What the first press does to the speed of the ball.
export const forceOf=(power=1)=>.62+.38*clamp(power??1)
// How many seconds either side of the moment still make a good throw. Better
// hands leave more room; a hard throw, one off balance or from far away less.
export function aimZone({steady=1,strain=0,set=.5,power=1}={}) {
  const good=clamp((.06+.035*set)*steady*(1-.22*strain)*(1.3-.4*clamp(power??1)),.04,.2)
  return {good,perfect:.4*good}
}
export const strainOf=({brace=0},range)=>clamp(.7*brace+.3*clamp((range-30)/40))

// Let go before the arm is up it still has to come up on the way.
export const hurried=(press,set,arm=WHIP)=>arm+.35*max(0,set-press)

// Where a throw ends up that is `far` metres off its mark, as the thrower sees
// it. Let go too soon and it sails, up and to the side of the arm. Hang on and
// it dives, down and across. `roll` (0–1) tells one from the next.
export function stray(far,early,roll=.5) {
  const a=((early?42:222)+(roll-.5)*100)*PI/180
  return {side:far*cos(a),up:far*sin(a)}
}
// The second press against the moment asked for. Outside the zone it goes by
// how far off the mark that is on the bar, as everybody can see.
export function judge({offset,good,perfect,range,sweep=.75,steady=1,roll=.5}) {
  const off=abs(offset)
  if(off<=perfect)return {verdict:'perfect',side:0,up:0,boost:.05}
  if(off<=good)return {verdict:'good',...stray(.24*(off-perfect)/(good-perfect),offset<0,roll),boost:0}
  const over=(off-good)/(sweep*(1-PEAK))
  return {verdict:offset<0?'early':'late',...stray((.01+.22*over/sqrt(steady))*range,offset<0,roll),boost:0}
}
// Nobody is perfect. The computer's fielders, and throws the player leaves to
// the game, go astray now and then: past everybody, or off the bag.
export function luckOf({steady=1,strain=0,luck=.5}) {
  const wild=(.008+.022*strain)/steady,pulled=(.045+.09*strain)/steady
  if(luck<wild) {
    const u=luck/wild
    return {verdict:'wild',...stray(2.3+1.1*u,u*7%1<.5,u*13%1),boost:0}
  }
  if(luck<wild+pulled) {
    const u=(luck-wild)/pulled
    return {verdict:'off',...stray(.55+.8*u,u*7%1<.5,u*13%1),boost:0}
  }
  return {verdict:'true',side:0,up:0,boost:0}
}

export const CHEST=1.15
// Turn a miss into a point on the field, a height for the glove and, for a
// throw that comes up short, the moment it skips off the dirt.
export function landing(end,{side,up},dx,dy,range,flight) {
  const to={x:end.x+dy*side,y:end.y-dx*side}
  let height=CHEST+up,skip=0
  if(height<.3) {
    const slope=max(.05,9.81*flight*flight/(2*range))
    skip=clamp(1-(.3-height)/slope/range,.72,.95)
    height=.3+.22*clamp((.3-height)/1.2)
  }
  return {to,height,skip}
}
// Can somebody waiting on the bag still get a glove on it? A ball in the dirt
// can be dug out, unless it comes up too far in front of them.
export const catchable=({side,up},flight,reach=3.5)=>
  abs(side)<=1.7+(reach-3.5)*.5+1.1*max(0,flight-.8)&&up<=1.6&&up>=-1.75
