// What a team does when something goes right: a few of them come out, stand in
// line and slap hands with whoever scored. Nobody dances. Every position
// follows from the clock alone, so a paused frame, a replay and the other side
// of an online room all show the same hands meeting.
//
// Field metres: x to the right, y towards centre field. yaw as on the rigs: 0
// looks at the plate from the mound.
const {min,max,abs,hypot,atan2,sin,cos,floor,PI}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v)),mix=(a,b,t)=>a+(b-a)*t
const ease=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
const toward=(dx,dy)=>atan2(dx,-dy)

// ---- the way round the bases --------------------------------------------
// They round the bags in a wide, easy arc: the line between two of them bulges
// outwards and touches the next one on the turn. Measured in metres walked, so
// that nobody speeds up between two bags.
const BAGS=[[0,0],[19.4,19.4],[0,38.8],[-19.4,19.4],[0,0]]
const TURN=[[.7071,.7071],[0,1],[-1,0],[0,-1],[.7071,-.7071]]
const LEG=hypot(19.4,19.4),FINE=160
const route=[[0,0,0]]
export const MARKS=[0]                       // metres to each bag
for(let i=0;i<4;i++) {
  const [ax,ay]=BAGS[i],[bx,by]=BAGS[i+1],[px,py]=TURN[i],[qx,qy]=TURN[i+1]
  for(let k=1;k<=FINE;k++) {
    const f=k/FINE,h=f*f*(3-2*f),out=.55*LEG*f*(1-f)**2,into=-.55*LEG*f*f*(1-f)
    const x=ax+(bx-ax)*h+px*out+qx*into,y=ay+(by-ay)*h+py*out+qy*into,last=route.at(-1)
    route.push([last[0]+hypot(x-last[1],y-last[2]),x,y])
  }
  MARKS.push(route.at(-1)[0])
}
export const ROUND=MARKS[4]

// ---- behind the plate ----------------------------------------------------
// Straight on over the plate, then a slow bend towards the dugout.
const PACES=.05,behind=[[0,0,0]]
for(let k=1;k<=200;k++) {
  const a=-PI/4+.33*ease((k-.5)*PACES,.2,4),[,x,y]=behind.at(-1)
  behind.push([a,x+cos(a)*PACES,y+sin(a)*PACES])
}
behind[0][0]=-PI/4
// A point on the way, in metres past the plate. Negative is still to come.
export function pathAt(d) {
  if(d<0) {
    const s=max(0,ROUND+d)
    let a=0,b=route.length-1
    while(b-a>1){const m=(a+b)>>1;if(route[m][0]>s)b=m;else a=m}
    const [s0,x0,y0]=route[a],[s1,x1,y1]=route[b],f=(s-s0)/(s1-s0),far=hypot(x1-x0,y1-y0)
    return {x:mix(x0,x1,f),y:mix(y0,y1,f),dx:(x1-x0)/far,dy:(y1-y0)/far}
  }
  const k=min(behind.length-2,floor(d/PACES)),f=d/PACES-k,[a0,x0,y0]=behind[k],[a1,x1,y1]=behind[k+1],a=mix(a0,a1,min(1,f))
  return {x:mix(x0,x1,f),y:mix(y0,y1,f),dx:cos(a),dy:sin(a)}
}

// A trot round the bases, two easy strides over the plate, then a walk down
// the line of teammates.
export const TROT=4.7
const WALK=1.8,SLOW=.34,STROLL=1.25
export const FIRST=.72,EACH=.56              // seconds from the plate to the first hand, and to the next
const last=n=>FIRST+(n-1)*EACH
// How long the scene goes on after the plate for this many teammates.
export const lineTime=n=>last(n)+.6
function covered(t,n) {
  const a=(TROT-WALK)/(2*SLOW),over=u=>(TROT-a*SLOW)*u-a*u*u/2
  if(t<=-SLOW)return over(-SLOW)+TROT*(t+SLOW)
  if(t<=SLOW)return over(t)
  // Past the last hand they fall into a stroll.
  const end=last(n)+.1,u=min(t,end),far=over(SLOW)+WALK*(u-SLOW)
  if(t<=end)return far
  const soft=min(t-end,.6)
  return far+WALK*soft-(WALK-STROLL)*soft*soft/1.2+STROLL*max(0,t-end-.6)
}

// Where the two right hands meet, seen from the one who walks past.
const FRONT=.24,WIDE=.44,ASIDE=.86,HANDS=[1.66,1.7,1.63,1.68]
const right=({dx,dy})=>({x:dy,y:-dx})
const GAP=.02                                // half the thickness of the two palms
const spots=[]
function spotOf(i) {
  return spots[i]??=(()=>{
    const p=pathAt(covered(FIRST+i*EACH,9)),r=right(p),high=HANDS[i%4]
    const at=(ahead,side)=>({x:p.x+p.dx*ahead+r.x*side,y:p.y+p.dy*ahead+r.y*side})
    return {p,r,high,hand:at(FRONT,WIDE),mark:at(.12,ASIDE)}
  })()
}
// Forward, to the side and up, from one hand to the next: cocked, through the
// slap, and down a little before it comes up again.
function slap(after,high) {
  if(after<0) {
    const u=ease(-after,0,.24)
    return [FRONT-.27*u,WIDE-.08*u,high-.05*u]
  }
  const u=ease(after,0,.22)
  return [FRONT-.09*u,WIDE-.1*u,high-.24*u]
}

// The one who scored, t seconds after touching the plate, with n teammates
// waiting. `five` is where the right hand goes, on the field and above it.
export function scorerAt(t,n) {
  const d=covered(t,n),p=pathAt(d),r=right(p),yaw=toward(p.dx,p.dy)
  const at={x:p.x,y:p.y,dx:p.dx,dy:p.dy,yaw,five:null}
  if(!n||t<FIRST-.5)return at
  const i=clamp(floor((t-FIRST)/EACH),0,n-1),since=t-FIRST-i*EACH
  let [ahead,side,high]=slap(since,HANDS[i%4])
  if(i<n-1&&since>0) {
    const next=slap(since-EACH,HANDS[(i+1)%4]),f=ease(since,.15,.42)
    ahead=mix(ahead,next[0],f);side=mix(side,next[1],f);high=mix(high,next[2],f)
  }
  const raise=ease(t,FIRST-.46,FIRST-.16)*(1-ease(t,last(n)+.12,last(n)+.55))
  if(!raise)return at
  // Turn the chest to them, most of all as the palms touch.
  let near=0
  for(let k=0;k<n;k++)near=max(near,1-ease(abs(t-FIRST-k*EACH),.04,.3))
  const k=GAP*Math.SQRT1_2
  at.five={x:p.x+p.dx*(ahead-k)+r.x*(side-k),y:p.y+p.dy*(ahead-k)+r.y*(side-k),z:high,raise,twist:-(.22+.3*near)}
  const next=spotOf(clamp(floor((t-FIRST)/EACH+.72),0,n-1)).mark
  at.eyes={x:next.x,y:next.y,z:1.62}
  return at
}
// The teammate in place i of n. They clap them home, put a hand up, and walk
// back behind them.
export function mateAt(i,t,n) {
  const {p,r,high,hand,mark}=spotOf(i),since=t-FIRST-i*EACH,k=GAP*Math.SQRT1_2
  // Half turned to whoever comes, and round after them once they have passed.
  const turn=mix(-.62,.72,ease(since,.12,.9)),fx=-r.x*cos(turn)+p.dx*sin(turn),fy=-r.y*cos(turn)+p.dy*sin(turn)
  const u=max(0,since-.5-.4*(n-1-i)),gone=u<.5?1.3*u*u:1.3*(u-.25),out=.6*ease(gone,0,.95)
  const at={x:mark.x+p.dx*gone-r.x*out,y:mark.y+p.dy*gone-r.y*out,yaw:gone>.02?toward(p.dx,p.dy):toward(fx,fy)}
  const raise=ease(since,-.52,-.2)*(1-ease(since,.14,.55))
  if(raise) {
    // The other hand pushes this one back a little.
    const ready=ease(-since,0,.3),push=since>0?ease(since,0,.1)*(1-ease(since,.1,.3)):0
    at.five={x:hand.x+p.dx*(k+.06*push)+r.x*(k+.07*ready),y:hand.y+p.dy*(k+.06*push)+r.y*(k+.07*ready),
      z:high-.04*ready-.1*ease(since,.1,.3),raise,twist:-.1*(1-ready)}
  }
  // They clap again until the line has moved up, and all go in together.
  const still=i<n-1?ease(since,.55,.85)*(1-ease(gone,.05,.4)):0
  at.clap=(.85-.25*(i%2))*max(1-ease(since,-.72,-.42),.8*still)
  at.beat=i*.37
  const s=scorerAt(t,n)
  at.eyes={x:s.x,y:s.y,z:1.6}
  return at
}

// ---- who comes out -------------------------------------------------------
// Whoever crossed the plate before them, then the others at the controls, then
// whoever bats next. Nobody who is still out on the bases.
export function company(g,scorer,crossed,n) {
  const star=g.players.find(p=>p.id===scorer)
  if(!star)return []
  const busy=new Set([scorer,g.batter,...g.runners.map(r=>r.id)]),line=[]
  const add=id=>{if(id&&line.length<n&&!line.includes(id)&&!busy.has(id))line.push(id)}
  for(const id of crossed)if(id!==scorer&&line.length<n&&!line.includes(id))line.push(id)
  const mates=g.players.filter(p=>p.team===star.team)
  for(const p of mates)if(!p.bot)add(p.id)
  const order=g.order?.[star.team]??mates.map(p=>p.id),from=max(0,order.indexOf(g.batter))
  for(let k=1;k<=order.length;k++)add(order[(from+k)%order.length])
  return line
}

// ---- a home run ----------------------------------------------------------
// A trot takes half a minute. Show two pieces of it at the pace it is run:
// round first, then the last steps from third and the welcome at the plate.
// Whoever has not seen the hitter watch it go gets that instead of the first:
// `stroll` as walkOff in swagger.js has it.
export function homerScene(g,stroll=null) {
  const list=g.homerTrot
  if(!list||g.phase!=='result')return null
  const hitter=(list.find(r=>r.id===g.batter)??list.at(-1)).id
  const crossed=list.filter(r=>r.id!==hitter).sort((a,b)=>b.from-a.from).map(r=>r.id)
  const line=company(g,hitter,crossed,max(3,min(4,crossed.length+1)))
  const hr=g.ballPath?.homeRun,from=hr?min(1.05,max(.76,hr.seats-hr.wall+.22)):.42,home=g.duration-lineTime(line.length)
  return {kind:'homer',scorer:hitter,line,from,home,cut:from+(home-from)*(stroll?.56:.47),list,stroll,since:stroll?stroll.flip-1.2:0}
}
const BEFORE=.16*LEG                         // where the first piece begins, short of first base
const reached=v=>{const k=floor(clamp(v,1,3.99));return mix(MARKS[k],MARKS[k+1],clamp(v,1,3.99)-k)}
// Everybody in it at a given moment, or null for somebody who is not. `now`
// says which of the two pieces is on, for a look at the moments before it.
export function inHomer(scene,id,elapsed,now=elapsed) {
  const {scorer,line,from,home,cut,list}=scene,t=elapsed-home,second=now>=cut
  const entry=list.find(r=>r.id===id),place=line.indexOf(id)
  if(!entry)return place<0||!second?null:{...mateAt(place,t,line.length),shot:2,part:'mate'}
  const batter=id===scorer
  if(!second&&batter&&scene.stroll)return {x:0,y:0,since:scene.since+elapsed-from,shot:1,part:'stroll'}
  if(second)return batter?{...scorerAt(t,line.length),shot:2,part:'scorer'}:place<0?null:{...mateAt(place,t,line.length),shot:2,part:'mate'}
  const s=MARKS[1]-BEFORE+TROT*(elapsed-from)+(batter?0:reached(entry.from))
  if(s>=ROUND)return null
  const {x,y,dx,dy}=pathAt(s-ROUND)
  // One short pump of the fist as they see it go.
  const fist=batter?ease(elapsed,from+.25,from+.5)*(1-ease(elapsed,from+.85,from+1.25)):0
  return {x,y,dx,dy,yaw:toward(dx,dy),shot:1,part:batter?'scorer':'runner',fist}
}

// ---- any other run -------------------------------------------------------
// The picture was on the ball while they scored. Once the play is over it
// shows them come home. A close call is settled first: by then they are
// already past the plate.
export const HOME_AT=.75
export function runScene(g,ruling) {
  if(!g.scorers?.length||g.phase!=='result'||g.homerTrot||g.walkFrom)return null
  const scorer=g.scorers.at(-1),cut=ruling?1.1:.25
  if(g.elapsed<cut)return null
  const line=company(g,scorer,g.scorers.slice(0,-1).reverse(),2)
  return line.length?{kind:'run',scorer,line,home:HOME_AT,cut}:null
}
export function inRun(scene,id,elapsed) {
  const {scorer,line,home}=scene,t=elapsed-home,place=line.indexOf(id)
  if(id===scorer)return {...scorerAt(t,line.length),shot:3,part:'scorer'}
  return place<0?null:{...mateAt(place,t,line.length),shot:3,part:'mate'}
}

// ---- the final out -------------------------------------------------------
// The winners walk past one another in two files in front of the mound.
// Everyone in one file meets everyone in the other.
export const FINALE=3.4
const MARCH=1.12,APART=1.32,MIDDLE=10.4,OPEN=.62
export function finale(g,star) {
  if(g.phase!=='over'||g.practice||g.score[0]===g.score[1])return null
  const team=g.score[1]>g.score[0]?1:0,ids=g.players.filter(p=>p.team===team).map(p=>p.id)
  if(ids.includes(star)){ids.splice(ids.indexOf(star),1);ids.unshift(star)}
  // The first file walks towards the camera with the star at its head.
  return {kind:'finale',team,files:[ids.filter((_,i)=>i%2===0),ids.filter((_,i)=>i%2)]}
}
export function inFinale(scene,id,t) {
  const file=scene.files[0].includes(id)?0:1,i=scene.files[file].indexOf(id)
  if(i<0)return null
  const way=file?1:-1,others=scene.files[1-file].length,step=APART/(2*MARCH)
  // Hands meet a little before the two are level.
  const along=way*(MARCH*(t-OPEN)-APART*i-FRONT),x=along,y=MIDDLE+way*WIDE
  const at={x,y,yaw:toward(way,0),five:null,shot:4,part:'winner'},first=OPEN+i*step,k=clamp(floor((t-first)/step+.5),0,others-1),since=t-first-k*step
  const raise=ease(t,first-.45,first-.15)*(1-ease(t,first+(others-1)*step+.12,first+(others-1)*step+.5))
  at.eyes={x:x+way*(1.1-MARCH*2*clamp(since,-.2,.2)),y:MIDDLE-way*WIDE,z:1.6}
  if(!raise)return at
  const high=HANDS[(file?k+i:i+k)%4],u=ease(abs(since),0,.24),near=1-ease(abs(since),.04,.26)
  at.five={x:x+way*(FRONT-(since<0?.24:.1)*u-GAP*Math.SQRT1_2),y:MIDDLE+way*(GAP*Math.SQRT1_2+.07*u),z:high-(since<0?.05:.2)*u,raise,twist:-(.22+.3*near)}
  return at
}

// ---- on their own ---------------------------------------------------------
// Quiet things a ballplayer does while people are looking. `kind` picks one:
// the fist into the glove, two fingers to the cap, or a hand up to the stands.
export function gesture(kind,t,length) {
  const show=ease(t,0,.32)*(1-ease(t,length-.42,length-.06))
  if(kind===0)return {pound:show,punch:.5-.5*cos(2*PI*min(2,max(0,(t-.22)/.46)))}
  if(kind===1)return {tip:ease(t,.04,.44)*(1-ease(t,length*.72,length*.72+.42))}
  return {greet:show,sway:sin(5.2*t)}
}
// In the lobby the chosen player waits for the game, and now and then thumps
// the glove.
export function waiting(t) {
  const every=5.2,u=((t%every)+every)%every
  return u<1.7?gesture(0,u,1.7):{}
}
