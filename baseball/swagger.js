// A home run is gone the moment it leaves the bat: no glove reaches over the
// fence. Whoever hit it knows. They stand and watch it, stroll off towards
// first with the bat in one hand, get rid of it their own way and only then
// fall into a trot. Everything follows from the seconds since contact, so a
// paused frame, a replay and the other side of an online room show the same.
import {spline} from './stride.js?v=sport50'
import {trajectory} from './physics.mjs?v=sport50'

const {PI,sin,cos,min,max,abs,hypot,sqrt,acos,floor}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v)),mix=(a,b,t)=>a+(b-a)*t
const smooth=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

// ---- when ------------------------------------------------------------------
// The picture stays with the hitter until `cut` and catches up with the ball
// for the last second and a half before the wall. The bat leaves the hand at
// `flip`, the first step at `hold`. All in seconds from contact.
export function walkOff(g) {
  const path=g.ballPath
  if(!path?.launch||path.kind==='foul'||g.bunted)return null
  const arc=trajectory(path.from,path.launch)
  if(!arc.homer)return null
  const cut=clamp(arc.wall.t-1.45,2.05,2.95),flip=cut-.6
  const kind=(g.turn+[...String(g.batter)].reduce((n,c)=>n+c.charCodeAt(0),0))%3
  return {arc,cut,flip,hold:clamp(flip-1.06,.5,.98),kind,side:g.batHand==='L'?1:-1}
}

// ---- where -----------------------------------------------------------------
// From where the swing has left the hips, in front of the plate and up the
// line. Field metres; yaw as on the rigs.
const BOX={x:.935,y:-.014},FIRST=[19.4,19.4],STROLL=1.22,TROT=3.3,START=.42,PICKUP=1.3
export function strollAt({hold,flip,side},s,out={}) {
  const x0=BOX.x*side,y0=BOX.y,far=hypot(FIRST[0]-x0,FIRST[1]-y0),dx=(FIRST[0]-x0)/far,dy=(FIRST[1]-y0)/far
  const u=max(0,s-hold),w=max(0,s-flip-.22),k=min(w,PICKUP)
  const d=(u<START?STROLL*u*u/(2*START):STROLL*(u-START/2))+(TROT-STROLL)*(k*k/(2*PICKUP)+w-k)
  out.x=x0+dx*d;out.y=y0+dy*d;out.dx=dx;out.dy=dy;out.yaw=Math.atan2(dx,-dy);out.far=d
  return out
}

// ---- the bat ---------------------------------------------------------------
// The chest's frame, from the middle of the hips: x to the player's left, y up
// and z ahead. The bat is in the right hand; the rig mirrors a left-hander.
// First it comes round from the front shoulder and stands in front of them.
export const CARRY={hand:[-.225,.262,.335],barrel:[-.13,.985,.115]}
// Then they get rid of it. Seconds from the moment it leaves the hand.
const tracks=(at,values)=>{
  const curves=Object.entries(values).map(([name,list])=>[name,spline(at,list)])
  return (t,out)=>{for(const [name,curve] of curves)out[name]=curve(t);return out}
}
const [HX,HY,HZ]=CARRY.hand,[BX,BY,BZ]=CARRY.barrel
const LEAVE=[
  // Down beside the leg and a flick upwards. It goes end over end.
  {from:-.66,open:.3,at:tracks([-.66,-.5,-.34,-.21,-.1,0,.12,.3],{
    x:[HX,-.285,-.345,-.38,-.42,-.46,-.5,-.5],y:[HY,.13,-.02,-.075,.02,.26,.47,.42],z:[HZ,.32,.225,.17,.3,.43,.4,.33],
    bx:[BX,-.17,-.22,-.24,-.22,-.18,-.16,-.16],by:[BY,.93,.42,-.12,.22,.86,.99,.99],bz:[BZ,.34,.87,.965,.95,.49,-.05,-.1],
    yaw:[0,-.02,-.07,-.1,-.05,.04,.08,.03],roll:[0,-.01,-.045,-.06,-.03,.02,.03,0],lean:[0,.01,.035,.04,.01,-.03,-.05,-.02]})},
  // An arm straight out to the side, and let go.
  {from:-.72,open:.42,at:tracks([-.72,-.56,-.4,-.27,-.15,0,.2,.42],{
    x:[HX,-.33,-.5,-.64,-.7,-.71,-.7,-.62],y:[HY,.27,.36,.43,.46,.465,.45,.33],z:[HZ,.36,.31,.22,.155,.14,.14,.17],
    bx:[BX,-.24,-.36,-.3,-.12,-.03,-.03,-.03],by:[BY,.84,.12,-.76,-.985,-1,-1,-1],bz:[BZ,.49,.925,.575,.12,.02,.02,.02],
    yaw:[0,-.02,-.06,-.09,-.1,-.1,-.08,-.03],roll:[0,-.01,-.02,-.035,-.045,-.045,-.03,0],lean:[0,0,-.01,-.02,-.03,-.03,-.02,0]})},
  // Across the belt, and slung away flat to the side.
  {from:-.68,open:.3,at:tracks([-.68,-.5,-.35,-.22,-.11,0,.12,.3],{
    x:[HX,-.13,.0,-.02,-.24,-.54,-.66,-.6],y:[HY,.2,.155,.16,.2,.26,.33,.3],z:[HZ,.395,.4,.43,.5,.38,.17,.18],
    bx:[BX,.16,.52,.66,.36,-.36,-.86,-.9],by:[BY,.93,.7,.44,.28,.26,.26,.26],bz:[BZ,.33,.49,.61,.89,.895,.44,.35],
    yaw:[0,.07,.2,.23,.08,-.16,-.24,-.1],roll:[0,.01,.02,.02,0,-.03,-.03,0],lean:[0,.01,.02,.025,.02,0,-.02,-.01]})},
]
const now={x:0,y:0,z:0,bx:0,by:1,bz:0,yaw:0,roll:0,lean:0},unit=v=>{const l=hypot(...v)||1;v[0]/=l;v[1]/=l;v[2]/=l;return v}
function scripted(kind,v,hand,barrel) {
  const {from,at}=LEAVE[kind]
  at(clamp(v,from,.42),now)
  hand[0]=now.x;hand[1]=now.y;hand[2]=now.z
  barrel[0]=now.bx;barrel[1]=now.by;barrel[2]=now.bz
  unit(barrel)
  return now
}
// Two directions, and the way from one to the other over the ball of the arm.
function swingTo(a,b,t,to) {
  const dot=clamp(a[0]*b[0]+a[1]*b[1]+a[2]*b[2],-1,1),far=acos(dot),n=sin(far)
  const p=n<1e-4?1-t:sin((1-t)*far)/n,q=n<1e-4?t:sin(t*far)/n
  for(let i=0;i<3;i++)to[i]=a[i]*p+b[i]*q
  return unit(to)
}

// Where the finish of a swing leaves the bat, for somebody who is only seen
// from later on.
export const FINISH={hand:[.305,.6,.33],barrel:[.62,.53,-.58]}
const ARRIVE=.56
// Fields as `strut` in twirl.js has them. grip is where the swing left it.
export function swagger({s,hold,flip,kind},grip=FINISH,out={}) {
  const {hand=out.hand=[0,0,0],barrel=out.barrel=[0,0,0],thumb=out.thumb=[0,0,0],free=out.free=[0,0,0]}=out
  const u=s-hold,v=s-flip,{yaw,roll,lean}=scripted(kind,v,hand,barrel)
  Object.assign(out,{reach:0,pinch:0,open:false,x:0,dip:0,lean,yaw,roll,list:0,look:0,nod:0,gone:v>=0,loose:0,off:1})
  for(let i=0;i<3;i++)free[i]=0
  if(u<ARRIVE) {
    // Off the shoulder it swings up and over, out in front of the face.
    const k=smooth(u,.02,ARRIVE),round=4*k*(1-k)
    for(let i=0;i<3;i++)hand[i]=mix(grip.hand[i],hand[i],k)
    hand[2]+=.07*round;hand[1]-=.02*round
    swingTo(grip.barrel,[...barrel],smooth(u,0,ARRIVE-.04),barrel)
    out.off=smooth(u,0,.24)
  }
  // The arm falls back into the walk.
  if(v>0){out.open=v<LEAVE[kind].open+.06;out.loose=smooth(v,LEAVE[kind].open-.1,LEAVE[kind].open+.34)}
  // They carry their shoulders through it.
  const easy=smooth(u,.1,.6)*(1-smooth(v,.2,.9))
  out.lean-=.055*easy;out.dip-=.008*easy
  for(let i=0;i<3;i++)thumb[i]=barrel[i]
  return out
}
// The grip and the barrel a moment before the bat leaves the hand, and then.
const BEFORE=1/60
export function lastTouch(kind) {
  const a={hand:[0,0,0],barrel:[0,0,0]},b={hand:[0,0,0],barrel:[0,0,0]}
  scripted(kind,-BEFORE,a.hand,a.barrel);scripted(kind,0,b.hand,b.barrel)
  return {span:BEFORE,from:a,to:b}
}

// ---- and where it goes --------------------------------------------------------
// A stiff rod of a bat's weight. It tumbles about its balance point, comes down
// on one end, claps down on the other and slides to rest. Metres from the grip
// to both ends and to the balance point, world axes with y up.
const KNOB=-.1,TIP=.765,BALANCE=.34,SPREAD=.058,THICK=[.022,.036]
const STEP=1/600,KEEP=5,LONGEST=2.6
export function tumble({at,q,v,w,ground=0}) {
  // y of the bat's own frame, turned by q.
  const lie=([x,y,z,k])=>[2*(x*y-z*k),1-2*(x*x+z*z),2*(y*z+x*k)]
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  const spin=[...w]
  let turn=[...q],a=lie(turn)
  const c=[0,1,2].map(i=>at[i]+BALANCE*a[i]),lever=cross(spin,a),go=[0,1,2].map(i=>v[i]+BALANCE*lever[i])
  const frames=[]
  let calm=0
  const save=()=>frames.push([c[0]-BALANCE*a[0],c[1]-BALANCE*a[1],c[2]-BALANCE*a[2],...turn])
  save()
  for(let n=1;n<=LONGEST/STEP;n++) {
    go[1]-=9.81*STEP
    for(let i=0;i<3;i++)c[i]+=go[i]*STEP
    const [wx,wy,wz]=spin,[x,y,z,k]=turn,h=STEP/2
    turn=[x+h*(wx*k+wy*z-wz*y),y+h*(wy*k+wz*x-wx*z),z+h*(wz*k+wx*y-wy*x),k-h*(wx*x+wy*y+wz*z)]
    const l=hypot(...turn);turn=turn.map(e=>e/l);a=lie(turn)
    let down=0
    for(const [end,thick] of [[TIP-BALANCE,THICK[1]],[KNOB-BALANCE,THICK[0]]]) {
      const r=a.map(e=>e*end),deep=ground+thick-(c[1]+r[1])
      if(deep<0)continue
      down++
      const t=cross(spin,r),speed=[0,1,2].map(i=>go[i]+t[i]),into=-speed[1]
      if(into>0) {
        // Dirt gives a dull bounce, and holds on to whatever slides over it.
        const lift=into*(into>.7?1.24:1)/(1+(r[0]*r[0]+r[2]*r[2])/SPREAD)
        const push=[0,lift,0],slide=hypot(speed[0],speed[2])
        if(slide>1e-4) {
          const rub=min(slide/(1+r[1]*r[1]/SPREAD+.5),.52*lift+.004)/slide
          push[0]-=speed[0]*rub;push[2]-=speed[2]*rub
        }
        const twist=cross(r,push)
        for(let i=0;i<3;i++){go[i]+=push[i];spin[i]+=twist[i]/SPREAD}
      }
      c[1]+=deep*.6
    }
    // With both ends down it stops within a hand's breadth.
    if(down===2) {
      const drag=1-9*STEP
      go[0]*=drag;go[2]*=drag;for(let i=0;i<3;i++)spin[i]*=drag
    }
    calm=down===2&&hypot(...go)<.05&&hypot(...spin)<.12?calm+1:0
    if(n%KEEP===0)save()
    if(calm>40)break
  }
  const rate=1/(STEP*KEEP),last=frames.length-1
  // Position of the grip and the turn of the bat, t seconds later.
  return (t,out={at:[0,0,0],q:[0,0,0,1]})=>{
    const f=clamp(t*rate,0,last),i=min(last-1,floor(f)),k=f-i,p=frames[max(0,i)],n=frames[min(last,i+1)]
    for(let j=0;j<3;j++)out.at[j]=mix(p[j],n[j],k)
    const same=p[3]*n[3]+p[4]*n[4]+p[5]*n[5]+p[6]*n[6]<0?-1:1
    let l=0
    for(let j=0;j<4;j++){const e=mix(p[3+j],same*n[3+j],k);out.q[j]=e;l+=e*e}
    l=sqrt(l);for(let j=0;j<4;j++)out.q[j]/=l
    return out
  }
}
