// World-space motion trails, ink slashes and luminous accents are projected by
// the same camera as the skinned meshes. No canned animation runs on missed hits.
const {sin,cos,PI,abs,min,max,pow,random}=Math
const tau=2*PI
const palette=[
  ['#ff391a','#ff9a14','#ffefb3'],
  ['#0072ff','#11f7ed','#c8ffff'],
  ['#ff6400','#ffc320','#ffffc7'],
  ['#812dff','#0de5ff','#ffe24a']
]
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
  const particles=[], strikes=[], words=[], trails=[[],[]]
  const motes=Array.from({length:68},()=>[random(),random(),rand(.18,1.21),random()])
  let w,h,dpr,scale,t,project
  function resize(width,height,ratio) {
    w=width
    h=height
    dpr=ratio
    canvas.width=Math.round(width*ratio)
    canvas.height=Math.round(height*ratio)
    c.setTransform(ratio,0,0,ratio,0,0)
  }
  function glow(x,y,rx,ry,color,alpha=1) {
    if(rx<1||ry<1)return
    c.save()
    c.translate(x,y)
    c.scale(rx,ry)
    c.globalAlpha*=saturate(alpha)
    const gradient=c.createRadialGradient(0,0,0,0,0,1)
    gradient.addColorStop(0,color)
    gradient.addColorStop(.23,color+'ad')
    gradient.addColorStop(.58,color+'37')
    gradient.addColorStop(1,color+'00')
    c.fillStyle=gradient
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
  function orbit(r,angle,col,thickness){
    c.save()
    c.rotate(angle)
    c.beginPath()
    c.arc(0,0,r,0,4.95)
    c.arc(0,0,max(0,r-thickness),4.82,.12,true)
    c.fillStyle=col
    c.fill()
    c.restore()
  }
  function blast(x,y,r,dir,id,superMove,travel){
    const [base,main,light]=palette[id]
    const cosmic=id===3
    c.save()
    c.translate(x,y)
    c.scale(dir,1)
    glow(-r*.4,0,3.1*r,2.28*r,base,.94)
    glow(0,r*.05,r*2.45,r*1.72,main,.8)
    // Keep the streamers behind the core but clear of the casting pose.
    const tail=max(.7*r,travel-.68*scale)
    const colors=[base,main,light].map(color=>{
      const paint=c.createLinearGradient(0,0,-tail,0)
      paint.addColorStop(0,color)
      paint.addColorStop(.55,color+'ca')
      paint.addColorStop(1,color+'00')
      return paint
    })
    for(let j=0;j<17;j++) {
      const phase=sin(t*31+j*11)
      const v=j/8-1
      const p=v*r
      const len=min(tail,r*(2.5+1.32*phase)*(superMove?1.5:1))
      c.beginPath()
      c.moveTo(r*.38,p*.85)
      c.quadraticCurveTo(-r*1.59,p*(1+.47*phase),-len,p*.91+r*phase*.18)
      c.lineTo(-.75*r,p*.56)
      c.lineTo(r*.44,p*.7)
      c.fillStyle=colors[j%3]
      c.fill()
    }
    if (cosmic||superMove){
      for(let j=0;j<5;j++){
        const phase=j*2.21+t*7
        bolt(.2*r*cos(phase),.4*r*sin(phase),-min(tail,r*(2.6+cos(j))),r*1.9*sin(phase),j%2?main:light,r*.09,j)
      }
    }
    c.fillStyle='#f9ffff'
    c.beginPath()
    c.ellipse(0,0,r*.89,r*.7,0,0,tau)
    c.fill()
    orbit(r,t*18,main,r*.2)
    orbit(r*1.17,-t*14,light,r*.06)
    orbit(r*1.33,t*11,base,r*.034)
    if(id===2){
      c.rotate(t*6)
      c.strokeStyle=light
      c.lineWidth=r*.083
      c.strokeRect(-r,-r,2*r,2*r)
    }
    if(cosmic){
      c.save()
      c.rotate(-.49)
      c.scale(1,.31)
      orbit(1.9*r,-t*6,light,.14*r)
      c.restore()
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
    c.globalAlpha=fade(f,1.15)
    glow(0,0,r*1.32,r*1.22,base,.76)
    glow(0,0,r*1.9,r*.127,main,.78)
    if(guard){
      c.scale(.33,1)
      for(let i=0;i<3;i++)orbit(r*(.7+.13*i),i*2.5+t*6,i%2?main:light,.07*r)
    }else{
      for(let j=0;j<22;j++) {
        c.rotate(2.4)
        const a=.34+.72*abs(sin(j*421))
        const q=r*(j%2?.46:1)*a
        const s=.075*r*fade(f)
        c.fillStyle=[main,light,base][j%3]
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
    glow(0,0,.53*r,.43*r,'#fffbd9')
    c.fillStyle='#ffffff'
    sparkle(0,0,r*.55,c)
    c.restore()
  }
  function trail(i,p,fighters){
    const colors=palette[p.id],cosmic=p.id===3
    const melee=p.action==='punch'||p.action==='kick'
    const cast=p.action==='special'||p.action==='super'
    const history=trails[i]
    const pos=fighters.getTarget(i,p.action==='kick'?'foot':'fist')
    if(!pos)return
    const pt=project(pos.x,pos.y,pos.z)
    if((melee||cast) && p.frame < p.startup+(cosmic?12:8)){
      history.push({x:pos.x,y:pos.y,z:pos.z,time:t})
      const r=scale*(cosmic?.36:.19)*(cast?1.4:1)
      const powering=saturate(p.frame/max(1,p.startup))
      glow(pt.x,pt.y,r,r,colors[0],.68)
      glow(pt.x,pt.y,r*.7,r*.7,colors[1],.44)
      if(cosmic || p.action==='super'){
        c.save()
        c.translate(pt.x,pt.y)
        const ring=r*(.25+.55*powering)
        orbit(ring,t*13,colors[1],.053*r)
        orbit(ring*.83,1.5-t*18,colors[2],.032*r)
        for(let n=0;n<5;n++){
          const angle=n*tau/5+3*t
          bolt(0,0,r*1.4*cos(angle),r*1.35*sin(angle),n%2?colors[1]:colors[2],r*.055,n)
        }
        c.restore()
      }
    }
    while(history.length&&t-history[0].time>(cosmic?.21:.135))history.shift()
    if(history.length<2)return
    for(let layer=0;layer<3;layer++){
      c.strokeStyle=colors[layer]
      c.lineCap='round'
      let previous
      for(let k=0;k<history.length;k++){
        const a=history[k], q=project(a.x,a.y,a.z)
        if(previous){
          c.globalAlpha=fade((t-a.time)/(cosmic?.21:.135))*(layer?.84:.58)
          c.lineWidth=max(1,scale*(cosmic?.31:.16)*[1,.42,.122][layer]*k/history.length)
          c.beginPath()
          c.moveTo(previous.x,previous.y)
          c.lineTo(q.x,q.y)
          c.stroke()
        }
        previous=q
      }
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
    c.font='italic 900 '+size+'px Barlow, Impact, sans-serif'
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
    for(const e of events)emit(g,e)
    for(let i=0;i<2;i++)trail(i,g.players[i],fighters)
    for(const shot of g.projectiles){
      const pos=project(shot.x,shot.y)
      const p=g.players[shot.owner], cosmic=p.id===3
      const r=scale*shot.radius*(cosmic?1.35:1.1)
      blast(pos.x,pos.y,r,shot.vx>0?1:-1,p.id,shot.kind==='super',abs(shot.x-p.x)*scale)
      const ground=project(shot.x,.02)
      glow(ground.x,ground.y,r*3,r*.32,palette[p.id][1],.27)
    }
    for(let i=strikes.length-1;i>=0;i--){
      const item=strikes[i]
      if(item.age>=item.life)strikes.splice(i,1)
      else { impact(item);item.age+=dt }
    }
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
        c.lineTo(-.037*scale*Math.hypot(s.vx,s.vy),0)
        c.lineTo(0,-width*.62)
        c.fill()
        c.restore()
      }
    }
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
