import * as T from 'three'

// Use an elevated view from behind home. Leave the chalk on the infield
// side of the shot, but allow less side-to-side drift near a phone's HUD.
// Keep some height above a very high fly so the ball never exits the top.
export function frameFoul(camera, look, g, width, height){
  const b=g.ball
  const side=Math.sign(g.ballPath.to.x), across=Math.abs(b.x)
  const narrow=Math.max(.43,Math.min(1,camera.aspect/.98))
  const tight=g.bunted?.68:1
  const compact=Math.max(0,Math.min(1,(width-490)/330))
  const space=narrow*(.55+.45*compact)
  const outside=Math.max(0,Math.min(2.1,(across-b.y)*.16))
  const lag=Math.min(across*.36,3.65*tight)*space
  const lift=Math.max(0,b.z-1.05)
  const drop=Math.min(lift*.3,2.2)*space*(height<730&&width<500?.48:1)
  const depth=b.y+outside*space
  const back=depth-10.4*tight
  const follow=Math.max(0,(across-9*tight)*.78)
  const rise=7.25*tight+Math.min(5.5,across*.23)+lift*.42
  look.set(b.x-side*lag,.95+lift-drop,-depth)
  camera.position.set(side*Math.min(follow,back+11),Math.max(b.z+5*tight,rise),-back)
  camera.fov=44+(1-narrow)*36
  camera.lookAt(look)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

// Compose every physical step once, even if a slow frame skips a bounce.
// Interpolate the angle within the step so fast spin cannot take the
// shorter, backwards path of quaternion interpolation.
export function seamMotion(rotation){
  const axis=new T.Vector3()
  let current, samples
  function rotate(out, i, weight){
    axis.set(current[i*3],current[i*3+1],current[i*3+2])
    const angle=axis.length()
    if(angle<1e-10)return out.copy(samples[i])
    return out.setFromAxisAngle(axis.multiplyScalar(1/angle),angle*weight).multiply(samples[i])
  }
  return (turns,index,fraction)=>{
    if(current!==turns){
      current=turns
      samples=[new T.Quaternion()]
    }
    while(samples.length<=index)samples.push(rotate(new T.Quaternion(),samples.length-1,1))
    rotate(rotation,index,fraction)
  }
}

export function matchBall(){
  // Follow the leather's figure-eight seam in spherical UV space.
  const map=document.createElement('canvas')
  map.width=512;map.height=256
  const ctx=map.getContext('2d')
  ctx.fillStyle='#fffdf1';ctx.fillRect(0,0,512,256)
  for(let n=0;n<3200;n++){
    ctx.fillStyle='rgba(95,75,60,.09)'
    ctx.fillRect((n*103.17)%512,(n*15.37)%256,1.2,1.35)
  }
  ctx.lineCap='round'
  for(const s of [-1,1]){
    const y=x=>128+s*(60+31*Math.sin(x*Math.PI/128))
    ctx.beginPath()
    for(let x=0;x<=512;x++)ctx.lineTo(x,y(x))
    ctx.strokeStyle='#b28f77';ctx.lineWidth=2;ctx.stroke()
    ctx.strokeStyle='#bd2922';ctx.lineWidth=2.6
    for(let x=0;x<512;x+=9){
      ctx.beginPath();ctx.moveTo(x-3,y(x)-5);ctx.lineTo(x+3,y(x));ctx.lineTo(x-3,y(x)+5);ctx.stroke()
    }
  }
  const albedo=new T.CanvasTexture(map)
  albedo.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.SphereGeometry(.055,32,20),
    new T.MeshStandardMaterial({map:albedo,roughness:.73,bumpMap:albedo,bumpScale:.00046,emissive:0x69635a}))
  mesh.castShadow=true
  return mesh
}

// Throw a pair of warm comet fans up behind the outfield wall. The simulation's
// scored home run is the sole trigger, including walk-offs and grand slams.
export function celebration(scene){
  const count=212, positions=new Float32Array(count*3),colors=new Float32Array(count*3)
  const geometry=new T.BufferGeometry()
  const pos=new T.BufferAttribute(positions,3)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  for(let i=0;i<count;i++)new T.Color(i%4===0?0xff6946:i%3===0?0xffcb62:0xfff6de).toArray(colors,i*3)
  const glow=document.createElement('canvas')
  glow.width=glow.height=64
  const c=glow.getContext('2d'),gradient=c.createRadialGradient(32,32,0,32,32,31)
  for(const [at,alpha] of [[0,1],[.2,.85],[.43,.28],[1,0]])gradient.addColorStop(at,'rgba(255,255,255,'+alpha+')')
  c.fillStyle=gradient;c.fillRect(0,0,64,64)
  const sparks=new T.Points(geometry,new T.PointsMaterial({size:2.1,map:new T.CanvasTexture(glow),transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,vertexColors:true,fog:false}))
  sparks.frustumCulled=false;sparks.visible=false;scene.add(sparks)
  return time=>{
    sparks.visible=time>0&&time<5.6
    if(!sparks.visible)return
    const wave=time%1.9
    sparks.material.opacity=Math.min(1,(5.6-time)*1.4,Math.min(1,(1.9-wave)*1.9))
    for(let i=0;i<count;i++){
      const side=i%2?1:-1,delay=i%4<2?0:.35
      const t=Math.max(0,wave-delay-(i%11)*.021)
      const speed=35+((i*37)%18)
      const dir=side*(i%4<2?1:-1)
      pos.setXYZ(i,side*(i%4<2?35:22)+t*dir*(12+Math.sin(i*2.4)*4),
        t>0?6+t*speed-22*t*t:-8,-100+t*6*Math.cos(i*.23))
    }
    pos.needsUpdate=true
  }
}

// One reusable draw call for loose infield dirt, cut grass and a sliding
// cleat. Neither frame rate nor visual quality feeds back into the game.
export function fieldParticles(scene){
  const count=96, grains=[]
  const geometry=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(count*3),3)
  const color=new T.BufferAttribute(new Float32Array(count*3),3)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',color)
  const sprite=document.createElement('canvas')
  sprite.width=sprite.height=32
  const ctx=sprite.getContext('2d'),gradient=ctx.createRadialGradient(16,16,0,16,16,16)
  gradient.addColorStop(0,'#ffffffe0')
  gradient.addColorStop(.36,'#ffffff78')
  gradient.addColorStop(1,'#fff0')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,32,32)
  const points=new T.Points(geometry,new T.PointsMaterial({
    map:new T.CanvasTexture(sprite),size:.17,opacity:.76,transparent:true,depthWrite:false,vertexColors:true,
  }))
  points.visible=points.frustumCulled=false
  scene.add(points)
  const dirt=new T.Color(0xefaa69),grass=new T.Color(0x9ab551)
  let seed=1,lastImpact
  const random=()=>((seed=seed*16807%2147483647)-1)/2147483646
  function emit(x,y,z,amount,clay,force){
    for(let i=0;i<amount&&grains.length<count;i++){
      const a=random()*Math.PI*2,v=(.6+random()*1.84)*force
      grains.push({x:x+random()*.13-.065,y:y+random()*.13-.065,z,
        vx:v*Math.cos(a),vy:v*Math.sin(a),vz:(.65+random()*2.5)*force,
        color:clay?dirt:grass,shade:.62+random()*.66})
    }
  }
  function draw(g,dt){
    points.visible=false
    if(!g||g.phase==='ready'||g.phase==='over'){
      grains.length=0;lastImpact=undefined
      return
    }
    const impact=g.impact
    if(impact && impact.at!==lastImpact && impact.surface!=='wall'){
      emit(impact.x,impact.y,impact.z,9,impact.surface==='clay',.47+impact.strength*.47)
      lastImpact=impact.at
    }
    for(let i=grains.length-1;i>=0;i--){
      const p=grains[i]
      p.z+=p.vz*dt-4.905*dt*dt;p.vz-=9.81*dt
      p.x+=p.vx*dt;p.y+=p.vy*dt
      if(p.z<0){grains[i]=grains.at(-1);grains.pop()}
    }
    if(!grains.length)return
    for(let i=0;i<grains.length;i++){
      const p=grains[i],s=p.shade
      position.setXYZ(i,p.x,p.z,-p.y)
      color.setXYZ(i,s*p.color.r,s*p.color.g,s*p.color.b)
    }
    geometry.setDrawRange(0,grains.length)
    position.needsUpdate=color.needsUpdate=true
    points.visible=true
  }
  return {emit,draw}
}
