import { roster } from './roster.js?v=12'

// World-space motion trails, ink slashes and luminous accents are projected by
// the same camera as the skinned meshes. No canned animation runs on missed hits.
// Light-emitting layers add up ('lighter') so energy reads as bloom over the
// night plate; damage numbers and dust stay in normal blending.
const {sin,cos,PI,abs,min,max,pow,random,hypot}=Math
const tau=2*PI
const palette=roster.map(f=>f.palette)
const rand=(a,b)=>a+random()*(b-a)
const saturate=x=>min(1,max(0,x))
const fade=(t,n=1)=>pow(max(0,1-t),n)
const sparkle=(x,y,r,c)=>{
  c.beginPath()
  c.moveTo(x-r,y)
  c.lineTo(x-.16*r,y-.14*r)
  c.lineTo(x,y-r*1.25)
  c.lineTo(x+.16*r,y-.14*r)
  c.lineTo(x+r,y)
  c.lineTo(x+.16*r,y+.14*r)
  c.lineTo(x,y+r*1.25)
  c.lineTo(x-.16*r,y+.14*r)
  c.fill()
}
export function createEffects(canvas) {
  const c=canvas.getContext('2d')
  const particles=[], strikes=[], words=[]
  // Fixed rings of trail samples: the hot path reuses them every frame.
  const trails=[0,1].map(()=>({start:0,count:0,lastX:null,
    points:Array.from({length:40},()=>({x:0,y:0,z:0,sx:0,sy:0,time:0}))}))
  const motes=Array.from({length:68},()=>[random(),random(),rand(.18,1.21),random()])
  // Unit-space gradients are built once per colour and reused.
  const halos=new Map(),cores=new Map(),streams=new Map()
  const reach={x:0,y:0,z:0}
  let w,h,dpr,scale,t,project,clock=0
  function resize(width,height,ratio) {
    w=width
    h=height
    dpr=ratio
    canvas.width=Math.round(width*ratio)
    canvas.height=Math.round(height*ratio)
    c.setTransform(ratio,0,0,ratio,0,0)
  }
  function halo(color){
    let paint=halos.get(color)
    if(!paint){
      paint=c.createRadialGradient(0,0,0,0,0,1)
      paint.addColorStop(0,color)
      paint.addColorStop(.23,color+'ad')
      paint.addColorStop(.58,color+'37')
      paint.addColorStop(1,color+'00')
      halos.set(color,paint)
    }
    return paint
  }
  function hot(color){
    let paint=cores.get(color)
    if(!paint){
      paint=c.createRadialGradient(0,0,0,0,0,1)
      paint.addColorStop(0,'#ffffff')
      paint.addColorStop(.26,'#ffffff')
      paint.addColorStop(.46,color+'f0')
      paint.addColorStop(.74,color+'52')
      paint.addColorStop(1,color+'00')
      cores.set(color,paint)
    }
    return paint
  }
  function stream(color){
    let paint=streams.get(color)
    if(!paint){
      paint=c.createLinearGradient(0,0,-1,0)
      paint.addColorStop(0,color)
      paint.addColorStop(.5,color+'b0')
      paint.addColorStop(1,color+'00')
      streams.set(color,paint)
    }
    return paint
  }
  function glow(x,y,rx,ry,color,alpha=1,paint=halo(color)) {
    if(rx<1||ry<1)return
    c.save()
    c.translate(x,y)
    c.scale(rx,ry)
    c.globalAlpha*=saturate(alpha)
    c.fillStyle=paint
    c.fillRect(-1,-1,2,2)
    c.restore()
  }
  function burst(x,y,n,power,colors,direction=0,stars=false){
    for(let j=0;j<n;j++){
      const angle=random()*tau, speed=rand(.48,1.2)*power
      const vx=(cos(angle)+direction*.45)*speed
      const vy=sin(angle)*speed*.79
      particles.push({
        x,y,vx,vy,life:rand(.14,.51),age:0,
        color:colors[j%3],star:stars&&j%4===0,
        thickness:rand(.005,.026)
      })
    }
    if(particles.length>360)particles.splice(0,particles.length-360)
  }
  function bolt(x,y,toX,toY,color,width,offset) {
    const dx=toX-x,dy=toY-y
    c.beginPath()
    c.moveTo(x,y)
    for(let j=1;j<14;j++){
      const s=j/14
      const r=.066*sin(j*9.31+offset)*sin(j*3.72+Math.floor(t*23))
      c.lineTo(x+s*dx+r*dy,y+s*dy-r*dx)
      if(j%5===1)c.lineTo(x+(s-.053)*dx+.02*dy,y+(s-.053)*dy-.02*dx)
    }
    c.lineTo(toX,toY)
    c.lineJoin='bevel'
    c.strokeStyle=color
    c.lineWidth=width
    c.stroke()
    c.strokeStyle='#ffffff'
    c.lineWidth=max(.7,width*.3)
    c.stroke()
  }
  function orbit(r,angle,col,thickness,span=4.95){
    c.save()
    c.rotate(angle)
    c.beginPath()
    c.arc(0,0,r,0,span)
    c.arc(0,0,max(0,r-thickness),span-.13,.12,true)
    c.fillStyle=col
    c.fill()
    c.restore()
  }
  // Signature accents per fighting style, drawn around the plasma core.
  function accent(type,r,light,main){
    if(type==='titan'){
      c.save()
      c.rotate(t*5)
      c.strokeStyle=light
      c.lineWidth=r*.07
      c.beginPath()
      for(let j=0;j<=6;j++){
        const a=j*tau/6
        c.lineTo(1.12*r*cos(a),1.12*r*sin(a))
      }
      c.stroke()
      c.restore()
    }else if(type==='dancer'){
      for(let j=0;j<5;j++){
        const a=t*7+j*tau/5
        c.save()
        c.rotate(a)
        c.translate(r*1.08,0)
        c.rotate(.9)
        c.fillStyle=j%2?light:main
        c.beginPath()
        c.ellipse(0,0,r*.3,r*.1,0,0,tau)
        c.fill()
        c.restore()
      }
    }else if(type==='runner'){
      for(let j=0;j<3;j++){
        c.save()
        c.rotate(-t*15+j*tau/3)
        c.fillStyle=light
        c.beginPath()
        c.moveTo(r*.55,0)
        c.lineTo(r*1.42,-r*.1)
        c.lineTo(r*1.2,r*.07)
        c.fill()
        c.restore()
      }
    }
  }
  function blast(x,y,r,dir,id,superMove,travel){
    const [base,main,light]=palette[id]
    const cosmic=id===3,type=roster[id].type
    const pulse=1+.06*sin(t*47+id)+.035*sin(t*73)
    c.save()
    c.translate(x,y)
    c.scale(dir,1)
    c.globalCompositeOperation='lighter'
    glow(-r*.7,0,3.5*r,2.05*r,base,.5)
    glow(0,0,r*2.25,r*1.75,main,.5)
    // Tapered comet streamers trail the core and stop short of the caster.
    const tail=max(.8*r,min(travel-.55*scale,r*(superMove?6.2:4.6)))
    c.save()
    c.scale(tail,1)
    const k=1/tail
    for(let j=0;j<15;j++) {
      const phase=sin(t*31+j*11)
      const v=j/7-1
      const p=v*r*(.9+.1*phase)
      const len=min(1,r*k*(2.6+1.3*phase)*(superMove?1.45:1))
      c.globalAlpha=.42+.3*(1-abs(v))
      c.beginPath()
      c.moveTo(r*.3*k,p*.78)
      c.quadraticCurveTo(-r*1.5*k,p*(1+.42*phase),-len,p*.9+r*phase*.16)
      c.lineTo(-.7*r*k,p*.5)
      c.lineTo(r*.36*k,p*.62)
      c.fillStyle=stream(j%3===0?base:j%3===1?main:light)
      c.fill()
    }
    c.restore()
    c.globalAlpha=1
    if (cosmic||superMove){
      for(let j=0;j<5;j++){
        const phase=j*2.21+t*7
        bolt(.2*r*cos(phase),.4*r*sin(phase),-min(tail,r*(2.6+cos(j))),r*1.9*sin(phase),j%2?main:light,r*.075,j)
      }
    }
    // Thin swirling crescents instead of solid painted rings.
    c.globalAlpha=.85
    orbit(r*1.08,t*18,main,r*.11,3.6)
    orbit(r*1.24,-t*14,light,r*.045,2.8)
    if(superMove)orbit(r*1.42,t*9,base,r*.035,4.4)
    c.globalAlpha=1
    accent(type,r,light,main)
    if(cosmic){
      c.save()
      c.rotate(-.49)
      c.scale(1,.31)
      orbit(1.9*r,-t*6,light,.12*r)
      c.restore()
    }
    // White-hot centre fading through the signature colours.
    glow(0,0,r*1.45*pulse,r*1.25*pulse,main,.7)
    glow(0,0,r*.92*pulse,r*.8*pulse,light,1,hot(light))
    if(cosmic){
      c.fillStyle='#ffffff'
      sparkle(r*.63,-r*.45,r*.78,c)
    }
    c.restore()
  }
  function impact(item){
    const {x,y,power,colors,guard,cosmic,life,age}=item
    const f=age/life
    const r=scale*power*(.46+.57*(1-fade(f,4)))
    const point=project(x,y)
    const [base,main,light]=colors
    c.save()
    c.translate(point.x,point.y)
    c.globalCompositeOperation='lighter'
    c.globalAlpha=fade(f,1.15)
    glow(0,0,r*1.32,r*1.22,base,.7)
    glow(0,0,r*1.9,r*.127,main,.78)
    // An expanding shock ring sells the contact frame.
    c.strokeStyle=light
    c.lineWidth=max(1,r*.06*fade(f))
    c.beginPath()
    c.ellipse(0,0,r*(.35+1.05*f),r*(.35+1.05*f)*.74,0,0,tau)
    c.stroke()
    if(guard){
      c.scale(.33,1)
      for(let i=0;i<3;i++)orbit(r*(.7+.13*i),i*2.5+t*6,i%2?main:light,.07*r)
    }else{
      for(let j=0;j<22;j++) {
        c.rotate(2.4)
        const a=.34+.72*abs(sin(j*421))
        const q=r*(j%2?.46:1)*a
        const s=.075*r*fade(f)
        c.fillStyle=j%3===0?main:j%3===1?light:base
        c.beginPath()
        c.moveTo(-r*.03,0)
        c.lineTo(q*.33,-s)
        c.lineTo(q,0)
        c.lineTo(q*.16,s*.51)
        c.fill()
      }
      orbit(r*1.01,t*9,main,r*.013)
      orbit(r*.81,-t*13,light,r*.032)
      if(cosmic){
        for(let j=0;j<7;j++){
          const a=t*3+j*tau/7
          bolt(0,0,r*cos(a),r*sin(a),j%2?main:light,r*.026,j)
        }
      }
    }
    glow(0,0,.62*r,.5*r,light,1,hot(light))
    c.fillStyle='#ffffff'
    sparkle(0,0,r*.5,c)
    c.restore()
  }
  // Energy gathers into the fist before a special or super is released.
  function gather(x,y,r,colors,powering){
    c.lineCap='round'
    for(let j=0;j<12;j++){
      const a=j*2.39996+t*1.7
      const phase=(t*1.6+j*.083)%1
      const d=r*(2.7-2.3*phase)
      const px=x+cos(a)*d,py=y+sin(a)*d*.82
      const len=r*.42*(1-phase)
      c.globalAlpha=powering*sin(PI*phase)
      c.strokeStyle=colors[j%3]
      c.lineWidth=max(1,r*.06)
      c.beginPath()
      c.moveTo(px,py)
      c.lineTo(px+cos(a)*len,py+sin(a)*len*.82)
      c.stroke()
    }
    c.globalAlpha=1
  }
  // A tapered ribbon through the projected samples, newest end widest.
  function ribbon(trail,width,color,alpha){
    const {points,start,count}=trail
    const n=count,size=points.length
    c.globalAlpha=alpha
    c.fillStyle=color
    c.beginPath()
    for(let pass=0;pass<2;pass++){
      for(let m=0;m<n;m++){
        const i=pass?n-1-m:m
        const a=points[(start+max(0,i-1))%size],b=points[(start+min(n-1,i+1))%size]
        const p=points[(start+i)%size]
        let nx=a.sy-b.sy,ny=b.sx-a.sx
        const length=hypot(nx,ny)||1
        const half=width*pow((i+1)/n,1.35)*(pass?-1:1)/length
        nx*=half
        ny*=half
        if(m===0&&pass===0)c.moveTo(p.sx+nx,p.sy+ny)
        else c.lineTo(p.sx+nx,p.sy+ny)
      }
    }
    c.closePath()
    c.fill()
  }
  function trail(i,p,fighters){
    const colors=palette[p.id],cosmic=p.id===3
    const melee=p.action==='punch'||p.action==='kick'
    const cast=p.action==='special'||p.action==='super'
    const history=trails[i]
    const life=cosmic?.21:.15
    // Forget the old ribbon after a teleport, reset or rewind.
    if(history.lastX!==null&&abs(p.x-history.lastX)>.9)history.count=0
    history.lastX=p.x
    const pos=fighters.getTarget(i,p.action==='kick'?'foot':'fist',reach)
    const pt=project(pos.x,pos.y,pos.z)
    const px=pt.x,py=pt.y
    if((melee||cast) && p.frame < p.startup+(cosmic?12:8)){
      const size=history.points.length
      // A frame that does not advance time (dt=0) refreshes the newest
      // sample instead of stacking duplicates, so paused redraws match.
      const fresh=!history.count||history.points[(history.start+history.count-1)%size].time<t
      if(fresh&&history.count===size){history.start=(history.start+1)%size;history.count--}
      const slot=history.points[(history.start+history.count-(fresh?0:1))%size]
      slot.x=pos.x;slot.y=pos.y;slot.z=pos.z;slot.time=t
      if(fresh)history.count++
      const r=scale*(cosmic?.36:.19)*(cast?1.4:1)
      const powering=saturate(p.frame/max(1,p.startup))
      c.globalCompositeOperation='lighter'
      glow(px,py,r*(.8+.5*powering),r*(.8+.5*powering),colors[0],.6)
      glow(px,py,r*.55,r*.55,colors[2],.5+.4*powering,hot(colors[2]))
      if(cast&&p.frame<p.startup)gather(px,py,r*1.25,colors,powering)
      if(cosmic || p.action==='super'){
        c.save()
        c.translate(px,py)
        const ring=r*(.25+.55*powering)
        orbit(ring,t*13,colors[1],.053*r)
        orbit(ring*.83,1.5-t*18,colors[2],.032*r)
        for(let n=0;n<5;n++){
          const angle=n*tau/5+3*t
          bolt(0,0,r*1.4*cos(angle),r*1.35*sin(angle),n%2?colors[1]:colors[2],r*.055,n)
        }
        c.restore()
      }
      c.globalCompositeOperation='source-over'
    }
    const size=history.points.length
    while(history.count&&(t-history.points[history.start].time>life||history.points[history.start].time>t)){
      history.start=(history.start+1)%size
      history.count--
    }
    if(history.count<2)return
    for(let m=0;m<history.count;m++){
      const s=history.points[(history.start+m)%size]
      const q=project(s.x,s.y,s.z)
      s.sx=q.x
      s.sy=q.y
    }
    const newest=history.points[(history.start+history.count-1)%size]
    const strength=fade((t-newest.time)/life)
    const width=scale*(cosmic?.15:.085)
    c.globalCompositeOperation='lighter'
    ribbon(history,width,colors[0],.55*strength)
    ribbon(history,width*.55,colors[1],.75*strength)
    ribbon(history,width*.2,'#ffffff',.85*strength)
    c.globalCompositeOperation='source-over'
    c.globalAlpha=1
  }
  // The arena dims around a super's caster during its startup.
  function spotlight(g){
    for(const p of g.players){
      if(p.action!=='super'||p.frame>=p.startup+4)continue
      const at=project(p.x,1.1*roster[p.id].height/1.92+p.y)
      const strength=.56*saturate(p.frame/4)*(1-saturate((p.frame-p.startup)/4))
      const paint=c.createRadialGradient(at.x,at.y,scale*.5,at.x,at.y,scale*1.9)
      paint.addColorStop(0,'rgba(5,3,22,0)')
      paint.addColorStop(1,'rgba(5,3,22,1)')
      c.globalAlpha=strength
      c.fillStyle=paint
      c.fillRect(0,0,w,h)
      c.globalAlpha=1
    }
  }
  function floatNumber(item) {
    const {age,x,y,damage,text,cosmic,dir}=item
    const start=cosmic?.11:0
    if(age<start)return
    const f=(age-start)/.79
    const pos=project(x+dir*(.18+.35*f),y+.38+.72*(1-fade(f,3)))
    const size=clampFont((cosmic?.096:.179)*scale,cosmic?14:21,cosmic?24:50)
    c.save()
    c.globalAlpha=saturate((1-f)*3.4)
    c.translate(max(44,min(w-44,pos.x)),max(h*.195,min(h*.74,pos.y)))
    c.rotate(-.094)
    const pop=1+.37*fade(f*4)
    c.scale(pop,pop)
    c.textAlign='center'
    c.textBaseline='middle'
    c.lineJoin='round'
    c.strokeStyle='#0a0c20'
    c.lineWidth=size*.23
    c.font='italic 900 '+size+'px "Barlow Condensed", Barlow, Impact, sans-serif'
    c.fillStyle=cosmic?'#f8ffff':'#ffdf55'
    const value='−'+damage
    c.strokeText(value,0,0)
    c.fillText(value,0,0)
    if(text){
      c.font='900 '+max(12,.5*size)+'px "Noto Sans TC", sans-serif'
      c.lineWidth=size*.15
      c.strokeText(text,0,-size*.84)
      c.fillStyle='#ffffff'
      c.fillText(text,0,-size*.84)
    }
    c.restore()
  }
  function clampFont(value,lo,hi){ return min(hi,max(lo,value)) }
  function emit(g,e){
    const id=g.players[e.player]?.id??0
    const colors=palette[id],cosmic=id===3
    const dir=g.players[e.player]?.facing??1
    const heavy=e.move==='super'
    const guard=e.kind==='block'
    if(guard||e.kind==='hit'||e.kind==='clash'){
      const power=guard?.52:cosmic?(heavy?1.75:1.04):heavy?1.27:.58
      const tones=guard?['#1268ff','#36eaff','#fffaff']:colors
      burst(e.x,e.y,cosmic?52:20,power*4.9,tones,dir,cosmic)
      strikes.push({...e,colors:tones,power,guard,cosmic,life:cosmic?.43:.31,age:0})
      if(e.damage>0)words.push({...e,age:0,cosmic,dir})
    }
    if(e.kind==='jump'||e.kind==='dash')burst(e.x,.05,11,1.69,colors,-dir)
    if(e.kind==='launch'||e.kind==='swing'){
      const p=g.players[e.player]
      if(e.kind==='launch'||cosmic){
        const x=e.x??p.x,y=e.y??p.y+1
        burst(x,y,cosmic?26:11,2.8,colors,dir,cosmic)
      }
    }
  }
  function draw(g,events,dt,time,fighters,projection,pixels,cinematic,calm){
    // A rewound clock (new round or inspection) drops every stale trail.
    if(time<clock)for(const trail of trails)trail.count=0
    clock=time
    t=time
    scale=pixels
    project=projection
    c.clearRect(0,0,w,h)
    if(!calm)for(const [a,b,s,phase] of motes){
      const x=((a+t*(.009+.007*s))%1)*w
      const y=(1-(b+t*.033*s)%1)*h
      c.fillStyle=phase>.51?'#ffbb68':'#83eaff'
      c.globalAlpha=.25+.35*(.5+.5*sin(t*3+phase*37))
      c.fillRect(x,y,.8+s*2,.8+s)
    }
    c.globalAlpha=1
    if(!calm)spotlight(g)
    for(const e of events)emit(g,e)
    for(let i=0;i<2;i++)trail(i,g.players[i],fighters)
    for(const shot of g.projectiles){
      const pos=project(shot.x,shot.y)
      const x=pos.x,y=pos.y
      const p=g.players[shot.owner], cosmic=p.id===3
      const r=scale*shot.radius*(cosmic?1.35:1.1)
      const ground=project(shot.x,.02)
      c.globalCompositeOperation='lighter'
      glow(ground.x,ground.y,r*3,r*.32,palette[p.id][1],.3)
      c.globalCompositeOperation='source-over'
      blast(x,y,r,shot.vx>0?1:-1,p.id,shot.kind==='super',abs(shot.x-p.x)*scale)
    }
    for(let i=strikes.length-1;i>=0;i--){
      const item=strikes[i]
      if(item.age>=item.life)strikes.splice(i,1)
      else { impact(item);item.age+=dt }
    }
    c.globalCompositeOperation='lighter'
    for(let i=particles.length-1;i>=0;i--){
      const s=particles[i]
      s.age+=dt
      if (s.age>=s.life || s.y<0){ particles.splice(i,1);continue }
      s.x+=s.vx*dt
      s.y+=s.vy*dt
      s.vy-=7.6*dt
      const f=s.age/s.life
      const pos=project(s.x,s.y)
      c.globalAlpha=fade(f,.68)
      c.fillStyle=s.color
      const width=scale*s.thickness
      if (s.star)sparkle(pos.x,pos.y,width*2.36,c)
      else {
        c.save()
        c.translate(pos.x,pos.y)
        c.rotate(Math.atan2(-s.vy,s.vx))
        c.beginPath()
        c.moveTo(width*1.6,0)
        c.lineTo(0,width*.62)
        c.lineTo(-.037*scale*hypot(s.vx,s.vy),0)
        c.lineTo(0,-width*.62)
        c.fill()
        c.restore()
      }
    }
    c.globalCompositeOperation='source-over'
    c.globalAlpha=1
    for(let i=words.length-1;i>=0;i--){
      const word=words[i]
      word.age+=dt
      if(word.age>.92)words.splice(i,1)
      else if(!cinematic)floatNumber(word)
    }
  }
  return {resize,draw}
}
