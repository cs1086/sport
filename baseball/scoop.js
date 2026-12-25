// Picking a ball up off the ground. The hips go down first, the glove is laid
// open on the dirt before the ball gets there and slides out to it, and it
// comes up with the hop: from the ground up, never down onto the ball. The
// other hand follows on top and both bring the ball in to the belt.
//
// Everything is in the frame of the player: x to the glove side, y up and z
// ahead of them, in metres. t is in seconds from the moment ball and leather
// meet, and negative before that.
const {sin,cos,min,max,abs,hypot,sqrt}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v)),mix=(a,b,t)=>a+(b-a)*t
const smooth=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

export const LOW=.72                 // a hop up to here is taken from the ground up
export const AWAY=.34                // until the ball is out of the dirt and at the belt
const SHOULDER=.186,NECK=.49         // from the hips, in the frame of the chest
const ARM=.6                         // shoulder to palm with the elbow still soft
const FLOOR=.125                     // the palm of a glove that lies on the ground

// How far down they are. At a sprint the legs keep going until the last moment.
export const getDown=speed=>mix(.52,.34,clamp((speed-3)/5))
export const lowered=(t,speed=0)=>smooth(t,-getDown(speed),-.07)

// Charging a ball nobody sits down to it: the trunk folds over the front leg
// and the arm hangs straight down next to the shoe.
const charging=speed=>smooth(speed,3.8,7.4)

// The body at its lowest: hips and chest arranged so that the glove shoulder
// is an arm's length from the ball.
function bend(x,y,z,haste,out) {
  const side=clamp(x,-.95,.95),hop=smooth(y,.1,LOW),arm=ARM+.03*haste
  // Across the body the glove shoulder has to come round in front.
  const yaw=side<0?max(-.82,1.15*side):min(.3,.45*side)
  const lean=mix(mix(1.22,1.33,haste),.66,hop),roll=clamp(-.07-.42*side,-.46,.24)
  const a=SHOULDER*cos(roll)-NECK*sin(roll),b=SHOULDER*sin(roll)+NECK*cos(roll)
  const sx=a*cos(yaw)+b*sin(lean)*sin(yaw),sy=b*cos(lean),sz=b*sin(lean)*cos(yaw)-a*sin(yaw)
  const palm=max(FLOOR,y)
  let hx=.42*side,hz=clamp(z-sz-mix(.2,.05,haste),-.2,.24),dx=x-hx-sx,dz=z-hz-sz
  // Out of reach: the whole body goes after it.
  const far=hypot(dx,dz),over=clamp(far-.4,0,.32)
  if(over){hx+=dx/far*over;hz+=dz/far*over;dx-=dx/far*over;dz-=dz/far*over}
  out.y=clamp(palm+sqrt(max(.06,arm*arm-dx*dx-dz*dz))-sy,.47,.84)
  out.x=hx;out.z=hz;out.yaw=yaw;out.lean=lean;out.roll=roll;out.side=side;out.hop=hop;out.palm=palm
  return out
}
const low={}
// On the way there: crouched, both hands out in front.
const WAIT={y:.80,lean:.44,z:-.04,l:[.19,.70,.45],r:[-.15,.73,.41]}
// Trunk, hands and the way the leather lies at one moment. `down` is how much
// of it counts against the run, `out` how far the glove is on its way.
export function scoopPose({x,y,z,t,speed=0},o={}) {
  const haste=charging(speed),{yaw,lean,roll,side,hop,palm}=bend(x,y,z,haste,low),lead=getDown(speed)
  const down=o.down=smooth(t,-lead,-.07),give=smooth(t,0,.12)
  o.y=mix(WAIT.y,low.y,down);o.x=low.x*down;o.z=mix(WAIT.z,low.z,down)
  o.lean=mix(WAIT.lean,lean,down);o.roll=roll*down;o.yaw=yaw*down;o.hipYaw=.6*yaw*down
  o.nod=.1+.5*down*(1-.45*hop)*(1-.5*haste)
  // Down before out, so that the leather runs along the ground to the ball and
  // then rises with it.
  const sink=smooth(t,-.92*lead,-.17),reach=smooth(t,-.74*lead,-.05),rise=smooth(t,-.13,0)
  const l=o.l??=[],r=o.r??=[]
  // A higher hop is met from below as well, but nobody bends for the dirt first.
  const under=max(FLOOR,palm-.2)
  l[0]=mix(WAIT.l[0],x,reach);l[1]=mix(mix(WAIT.l[1],under,sink),palm,rise);l[2]=mix(WAIT.l[2],z,reach)
  // It gives with the ball, back towards the feet and up.
  l[0]+=(.3*side+.02-l[0])*.35*give;l[1]+=.09*give;l[2]-=.14*give
  // The bare hand waits above the pocket, ready for a bad hop. With the glove
  // far out to one side it keeps the balance instead, until the ball is in.
  const over=smooth(t,-.04,.1),wide=smooth(abs(side),.34,.66)*(1-over)
  const hx=mix(l[0]-.10,l[0]-.055,over),hy=mix(l[1]+.19,l[1]+.085,over),hz=mix(l[2]-.05,l[2]-.015,over)
  const fx=low.x-.34,fy=o.y+.06,fz=low.z+(side<0?-.12:.12)
  const come=smooth(t,-.85*lead,-.1)
  r[0]=mix(WAIT.r[0],mix(hx,fx,wide),come);r[1]=mix(WAIT.r[1],mix(hy,fy,wide),come);r[2]=mix(WAIT.r[2],mix(hz,fz,wide),come)
  // Fingers to the ground and ahead, flatter for a ball that rolls. On the
  // backhand the thumb turns under, on the other side it turns out.
  const steep=mix(.72,1.16,hop),turn=side<0?min(1.15,-1.9*side):-.75*side
  const f=o.fingers??=[],n=o.pocket??=[]
  f[0]=-sin(steep)*sin(turn);f[1]=-sin(steep)*cos(turn);f[2]=cos(steep)
  // The pocket looks at the ball and a little up.
  const dot=.35*f[1]+.94*f[2]
  n[0]=-dot*f[0];n[1]=.35-dot*f[1];n[2]=.94-dot*f[2]
  const size=hypot(n[0],n[1],n[2]);n[0]/=size;n[1]/=size;n[2]/=size
  o.lay=smooth(t,-.86*lead,-.16)*(1-smooth(t,.05,.24))
  return o
}

// Where the shoes belong at the lowest point, from the hips: the glove-side
// one ahead and next to the ball, the other one back and out.
export function scoopStance(side,{x,y,z,speed=0},o={}) {
  bend(x,y,z,charging(speed),low)
  const a=side>0?.25:-.29,b=side>0?.22:-.19,turn=.6*low.yaw
  o.x=low.x+a*cos(turn)+b*sin(turn);o.z=.4*low.z+b*cos(turn)-a*sin(turn);o.yaw=turn+side*.34
  return o
}
// The last two steps. The back foot is down first, the front one lands next to
// the ball just before it arrives, and there they stay until it is in.
const LAST=[-.17,-.035]
const LEG=.86,QUICK=13                // metres of leg, and the fastest a shoe swings
export function scoopStep(side,at,path,feet,o={}) {
  const {t,speed=0}=at,i=side<0?0:1,foot=feet[i],other=feet[1-i],down=foot.mode==='down'
  Object.assign(o,{walk:false,left:null,pitch:0,lift:.07,heel:undefined,yaw:null})
  scoopStance(side,at,o)
  const coming=max(0,-t),vx=path.dx*path.speed,vz=path.dz*path.speed
  // The ground goes by underneath until the ball is there.
  const brake=clamp(1-1.6*coming,.6,1),dx=vx*coming*brake,dz=vz*coming*brake
  // A shoe may stay behind as far as the leg goes from hips this high.
  const sunk=lowered(t,speed),high=mix(WAIT.y,low.y,sunk)-.1,from=foot.at.x-low.x*sunk-side*.093,back=foot.at.z-low.z*sunk
  const room=sqrt(max(.04,LEG*LEG-high*high))-.017*path.speed
  const spent=from*path.dx+back*path.dz<0&&hypot(from,back)>room&&path.speed>1
  const soonest=hypot(o.x+dx-foot.at.x,o.z+dz-foot.at.z)/QUICK
  if(coming>.36||down&&(coming>.3||spent))return Object.assign(o,{walk:true})
  if(side<0) {
    const behind=foot.at.z-dz
    if(down&&(behind>-.78||coming<.14))return trail(o,foot,path,t>-.02?mix(.6,.16,charging(speed)):.8)
    if(coming<.05&&!down)return Object.assign(o,{left:.04,x:foot.at.x,z:foot.at.z,yaw:o.yaw})
    const land=max(.05,coming+LAST[0],soonest)
    return Object.assign(o,{left:land,x:o.x+vx*max(0,coming-land)*brake,z:o.z+vz*max(0,coming-land)*brake})
  }
  // The front foot waits for the other one to come down.
  if(down&&(t>LAST[1]||other.mode!=='down'))return trail(o,foot,path,.6)
  if(down&&hypot(o.x+dx-foot.at.x,o.z+dz-foot.at.z)<.16)return trail(o,foot,path,.6)
  const land=max(.045,coming+LAST[1],min(coming,soonest))
  return Object.assign(o,{left:land,x:o.x+vx*max(0,coming-land),z:o.z+vz*max(0,coming-land),lift:.09})
}
// Down: the shoe keeps its place and the heel comes up once the body is past.
// Whoever is still running takes it along before the knee gets to the ground.
function trail(o,{at},path,most) {
  const past=-(at.x*path.dx+at.z*path.dz)
  if(past>most&&path.speed>1)return Object.assign(o,{walk:true})
  return Object.assign(o,{left:null,yaw:null,pitch:clamp((past-.18)*1.9*min(1,path.speed),0,.95)})
}
