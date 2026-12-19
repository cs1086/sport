import * as T from 'three'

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
    sparks.visible=time>0&&time<1.85
    if(!sparks.visible)return
    sparks.material.opacity=Math.min(1,(1.85-time)*2)
    for(let i=0;i<count;i++){
      const side=i%2?1:-1,delay=i%4<2?0:.35
      const t=Math.max(0,time-delay-(i%11)*.021)
      const speed=35+((i*37)%18)
      const dir=side*(i%4<2?1:-1)
      pos.setXYZ(i,side*(i%4<2?35:22)+t*dir*(12+Math.sin(i*2.4)*4),
        t>0?6+t*speed-22*t*t:-8,-100+t*6*Math.cos(i*.23))
    }
    pos.needsUpdate=true
  }
}
