// A runner off the bag while the pitcher has the ball: how low they are by now
// and which way everything points. One shoe on the bag at first, then side
// steps along the base line, lower with every one of them, and a wide low
// stance with the chest to the mound. They stay low into the first steps of a
// steal. The picture only follows: how far and when is up to the rules.
//
// Field metres: x to the right, y towards centre field.
const {min,max,exp,floor,atan2,hypot,sin,cos}=Math
const clamp=(v,a,b)=>max(a,min(b,v))
const smooth=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)}
const swing=(to,from)=>atan2(sin(to-from),cos(to-from))
const MOUND={x:0,y:18.44}
const FAR=1.5                       // metres: from further off they turn and run back

export const newLead=()=>({w:0,armed:0,still:0,lead:0,back:0,fresh:true,out:{}})
// r is the runner as the rules have them. cut: this picture does not follow
// from the last one. Returns what the pose needs, or null for anybody else.
export function takeLead(off,g,r,dt,bag,cut=false) {
  // Which bag they belong to, and that somebody who takes more than the usual
  // lead is about to go, is there for everybody to see.
  const start=floor(r.progress+1e-6),mine=g.runControl?.id===r.id&&g.runControl,set=mine?mine.armed:r.lead>3.35
  const waiting=(g.phase==='ready'||g.phase==='pitch')&&start>0&&start<4&&!r.stealing&&!r.diving
  if(cut&&waiting)Object.assign(off,{w:0,armed:0,still:0,lead:r.lead,back:0,fresh:true})
  if(!waiting||r.lead>off.lead+1e-4)off.back=0
  else if(r.lead<off.lead-1e-4&&!off.back)off.back=off.lead
  off.lead=r.lead
  const running=off.back>FAR,to=waiting&&!running?smooth(r.lead,.25,2.15):0,part=rate=>off.fresh?1:1-exp(-dt*rate)
  off.w+=(to-off.w)*part(r.stealing?2.1:running?11:9)
  off.armed+=((waiting&&set?1:0)-off.armed)*part(7)
  off.still+=((waiting&&!running?1:0)-off.still)*part(r.stealing?14:12)
  if(!waiting&&off.w<.01)off.w=0
  if(dt>0)off.fresh=false
  if(!waiting&&!off.w)return null
  const from=clamp(start,0,3),a=bag(from),b=bag(from+1),far=hypot(b.x-a.x,b.y-a.y),dx=(b.x-a.x)/far,dy=(b.y-a.y)/far
  // Square to the base line, and half way round to the pitcher from there.
  const line=atan2(-dy,-dx),mound=atan2(MOUND.x-r.x,r.y-MOUND.y),square=waiting&&!running
  return Object.assign(off.out,{w:off.w,armed:off.armed,still:off.still,square,dx,dz:-dy,
    mx:MOUND.x-r.x,mz:r.y-MOUND.y,yaw:line+.5*clamp(swing(mound,line),-1,1)})
}
