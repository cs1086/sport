import * as T from 'three'
import {createCourt} from './game/court.js?v=sport11'
import {createPlayers} from './game/players.js?v=sport11'
import {roster} from './game/roster.js?v=sport11'

const clamp = (n,lo,hi)=>Math.min(hi,Math.max(lo,n))
const floorLayer = 1
// Development only: ?qa=1 exposes the renderer and accepts fixed camera
// presets for visual review. Normal play never reads this object.
const qa = /[?&]qa=1(?:&|$)/.test(globalThis.location?.search ?? '') ? (globalThis.__bbqa ??= {}) : null

// A tiny procedural arena for image-based light: rows of roof luminaires,
// LED ribbons, dark tiers and a warm maple bounce. Only PBR athletes, the
// ball and metal trim sample it, as a soft fill under the direct lights.
function environment(renderer) {
  const room = new T.Scene()
  const box = new T.BoxGeometry(1,1,1)
  const add = (color,strength,x,y,z,w,h,d) => {
    const mesh = new T.Mesh(box,new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(strength),side:T.DoubleSide}))
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    room.add(mesh)
  }
  const shell = new T.Mesh(box,new T.MeshBasicMaterial({color:0x0a1020,side:T.BackSide}))
  shell.scale.set(70,30,70)
  shell.position.y = 13
  room.add(shell)
  add(0x9a6a3c,.55,0,-.05,4,30,.1,34)
  for (const [x,z,yaw] of [[0,-14,0],[-16,4,1],[16,4,1]]) {
    add(0x1d2840,.9,x,5,z,yaw?1:40,9,yaw?40:1)
    add(0x3d7dff,3.2,x,6.6,z+(yaw?0:.6),yaw?1.1:40,.35,yaw?40:1.1)
    add(0xffc45a,2.2,x,6.1,z+(yaw?0:.6),yaw?1.1:40,.12,yaw?40:1.1)
  }
  for (const x of [-12,-4,4,12]) for (const z of [-6,4,14]) add(0xfff1dc,16,x,15.5,z,3.4,.2,1.4)
  add(0xffffff,3.5,0,11,9,4.5,2.4,4.5)
  const pmrem = new T.PMREMGenerator(renderer)
  const target = pmrem.fromScene(room,.03,.1,120)
  pmrem.dispose()
  box.dispose()
  room.traverse(node => node.material?.dispose())
  return target
}

// Only athletes, the ball, and the arena lights are visible to this camera.
// Clip-space projection on the floor keeps a shoe and its reflection joined.
function reflectionPass(scene, renderer, players) {
  const eye = new T.PerspectiveCamera()
  const target = new T.WebGLRenderTarget(1,1)
  const matrix = new T.Matrix4()
  eye.layers.set(floorLayer)
  const include = node=>node.layers.enable(floorLayer)
  for(const root of [...players.roots,players.ball])root.traverse(include)
  function draw(camera,aim){
    eye.projectionMatrix.copy(camera.projectionMatrix)
    eye.position.copy(camera.position)
    eye.position.y*=-1
    eye.lookAt(aim.x,-aim.y,aim.z)
    eye.updateMatrixWorld()
    matrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    const background=scene.background
    scene.background=null
    renderer.shadowMap.autoUpdate=false
    renderer.setRenderTarget(target)
    renderer.setClearColor(0,0)
    renderer.render(scene,eye)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate=true
    scene.background=background
  }
  function resize(width,height,low){
    const scale=Math.min(.5,490/Math.max(width,height))
    target.setSize(low?1:Math.round(width*scale),low?1:Math.round(height*scale))
    if(low){
      renderer.setRenderTarget(target)
      renderer.setClearColor(0,0)
      renderer.clear()
      renderer.setRenderTarget(null)
    }
  }
  return {draw,resize,matrix,map:target.texture,dispose:()=>target.dispose()}
}

function indicators(scene,team,index) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d')
  const fade=ctx.createRadialGradient(48,48,0,48,48,48)
  fade.addColorStop(0,'#070a12e0')
  fade.addColorStop(.44,'#070a1270')
  fade.addColorStop(1,'#070a1200')
  ctx.fillStyle=fade
  ctx.fillRect(0,0,96,96)
  const shadow=new T.CanvasTexture(canvas)
  const path=new T.Group()
  scene.add(path)
  function flat(parent,geometry,color,y,opacity=1,map=null) {
    const obj=new T.Mesh(geometry,new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,map}))
    obj.rotation.x=-Math.PI/2
    obj.position.y=y
    parent.add(obj)
    return obj
  }
  // A dotted line follows the receiver selected by the simulation.
  const line=flat(path,new T.PlaneGeometry(1,.047),0xffffff,.022,.76)
  const dash=new T.CanvasTexture(document.createElement('canvas'))
  dash.image.width=32
  dash.image.height=4
  const brush=dash.image.getContext('2d')
  brush.fillStyle='white'
  brush.fillRect(0,0,19,4)
  dash.wrapS=T.RepeatWrapping
  line.material.map=dash
  const marks=team.map((_,i)=>{
    const group=new T.Group()
    const local=i===index
    const r=local?.58:.43
    const color=i%2?0x438fff:0xffbf24
    const contact=flat(scene,new T.PlaneGeometry(1.94,1.55),0xffffff,.009,.48,shadow)
    const ring=(a,b,c,opacity)=>flat(group,new T.RingGeometry(a,b,64),c,.014,opacity)
    ring(r-(local?.1:.054),r+.014,0x101620,.73)
    ring(r-(local?.077:.041),r,color,.95)
    const owner=ring(r+.026,r+.055,0xffffff,.93)
    const receiver=ring(r+.048,r+.079,0xffffff,.95)
    scene.add(group)
    return {group,contact,owner,receiver}
  })
  return (s,labels,replay,clear)=>{
    path.visible=false
    for(const {contact} of marks)contact.visible=!clear
    for(let i=0;i<marks.length;i++){
      const p=s.players[i]
      const {group,owner,receiver,contact}=marks[i]
      group.visible=!replay
      group.position.set(p.x,0,p.z)
      contact.position.set(p.x,.009,p.z)
      contact.material.opacity=.52/(1+p.y*1.5)
      owner.visible=s.ball.owner===i
      receiver.visible=!replay && labels[i]?.classList.contains('target')
      if(receiver.visible && s.ball.owner===index && index!==i){
        const me=s.players[index]
        const dx=p.x-me.x,dz=p.z-me.z,len=Math.hypot(dx,dz)-1.55
        if(len<.45)continue
        path.visible=true
        path.position.set((p.x+me.x)*.5,0,(p.z+me.z)*.5)
        path.rotation.y=-Math.atan2(dz,dx)
        line.scale.x=len
        dash.repeat.x=Math.max(1,Math.round(len*2.4))
        dash.offset.x=-s.t*1.1
      }
    }
  }
}

function broadcast(camera, index) {
  const aim=new T.Vector3()
  let zoom=0,pan=0,track=0,extra=0,cut=true
  return (s,dt,w,h,replay)=>{
    const ratio=w/h,portrait=ratio<1
    const b=s.ball
    if(replay){
      cut=true
      // Courtside for a finish, moving three-quarter view for a jumper.
      const shooter=s.players[b.shooter]??s.players[s.event?.player]??s.players[index]
      const t=replay.progress
      const dx=shooter.x,dz=shooter.z-1.575
      const near=b.dunk || Math.hypot(dx,dz)<3.25
      const side=dx>0?-1:1
      if(near){
        const range=portrait?1.35:1
        camera.position.set(side*(3.5-.9*t)*range,1.68+t*.55,1.58+(3.15+t*.58)*range)
        aim.set(dx*.46,2.08+.55*t,1.575+dz*.39)
      }else{
        const follow=clamp(.94-t*1.04,.03,.9)
        const distance=(portrait?10.2:6.95)-1.65*t
        const orbit=Math.atan2(dx,dz)+side*((portrait?.47:.87)-.19*t)
        const height=clamp(b.y-(portrait?1.04:.74),1.86,4.05)
        aim.set(dx*follow,height,1.575+dz*follow)
        camera.position.set(aim.x+Math.sin(orbit)*distance,1.48+2.02*t,aim.z+Math.cos(orbit)*distance)
      }
      camera.fov=near?38:41
      camera.setViewOffset(w,h,0,-h*.035,w,h)
    }else{
      const back=Math.max(...s.players.map(p=>p.z))
      const damping=cut?1:1-Math.exp(-dt*5.4)
      zoom+=(Math.max(0,back-9.24)-zoom)*damping
      track+=(clamp((b.z-6)*.2,-1,1)-track)*damping
      pan+=((s.players[index].x*.19+b.x*.12)*Math.min(1,ratio*.68)-pan)*damping
      // Pull back early enough to keep the widest passing lane inside frame.
      const setback=portrait ? Math.max(3,6.45/ratio-3) : Math.max(0,1.51-ratio)*5
      let needed=0
      for(const p of s.players){
        const extent=Math.abs(p.x-pan*.66)+.83
        const depth=.87*(19.1+zoom-p.z)+.45*(6.4+zoom*.24)
        needed=Math.max(needed,(extent/(ratio*.377)-depth)/1.07-setback)
      }
      extra+=(needed-extra)*(cut?1:1-Math.exp(-dt*(needed>extra?12:2.6)))
      const offset=setback+extra
      const shift=portrait?-.054:h<=500?.059:.037
      camera.position.set(pan+(portrait?0:1.05),8.37+zoom*.23+offset*.48,19.1+zoom+offset)
      aim.set(pan*.45,1.08+track*.12,5.68+track*.46+zoom*.39)
      camera.fov=42
      camera.setViewOffset(w,h,0,-h*shift,w,h)
      cut=false
    }
    camera.lookAt(aim)
    camera.updateMatrixWorld()
    return aim
  }
}

function placeLabels(s,camera,labels,w,h) {
  const point=new T.Vector3()
  function project(x,y,z) {
    point.set(x,y,z).project(camera)
    return {x:(1+point.x)*w/2,y:(1-point.y)*h/2}
  }
  const rim=project(0,3.05,1.575)
  const heads=s.players.map(p=>{
    const top=project(p.x,p.y+[2.01,2.06,2.27][p.character],p.z)
    top.feet=project(p.x,p.y,p.z).y
    return top
  })
  const used=[]
  const dims=Array.from(labels,el=>[el.offsetWidth/2,el.offsetHeight])
  labels.forEach((el,i)=>{
    const p=s.players[i],head=heads[i]
    const [half,height]=dims[i]
    const y=Math.max(height+4,head.y)
    const margin=clamp((head.feet-head.y)*.23,11,42)
    const dir=head.x<rim.x?-1:1
    let x=head.x,best=Infinity
    for(const side of [0,dir,-dir,dir*1.85,-dir*1.85]){
      const test=clamp(head.x+side*(margin+half),half+3,w-half-3)
      let cost=Math.abs(test-head.x)*.005
      if(Math.abs(test-rim.x)<half+margin && Math.abs(y-rim.y)<height+margin)cost+=6
      for(const q of used)if(Math.abs(q.x-test)<q.half+half+3&&Math.abs(q.y-y)<height+7)cost+=5
      for(const q of heads)if(q!==head && Math.abs(q.x-test)<half+margin && y>q.y-4 && y<q.feet+height)cost+=3
      if(cost<best){x=test;best=cost}
      if(!cost)break
    }
    used.push({x,y,half})
    el.classList.toggle('offset',Math.abs(x-head.x)>4)
    el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-100%)'
    el.classList.toggle('calling',p.callTime>0)
    el.classList.toggle('possession',s.ball.owner===i)
  })
}

// wardrobe brings the 3D paper dolls from the shop, when the page has them.
export function arena(container,team,index,wardrobe) {
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(42,1,.1,120)
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  // Filmic broadcast grade. r187's PCF filter is the soft rotated Vogel disk
  // (PCFSoftShadowMap was folded into it), so the radius sets the penumbra.
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=.8
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  container.prepend(renderer.domElement)
  if(qa)Object.assign(qa,{renderer,scene,camera})
  let gone=false
  const suit=i=>{
    const p=team[i],kit=i%2?{main:'#194fd1',trim:'#f7f8f4',dark:'#071c53'}:{main:'#ffbb0e',trim:'#15181f',dark:'#15181f'}
    const number=Number(roster[p.character].num)
    return wardrobe.createAvatar(p.look,{uniform:wardrobe.sportKit('basketball',{...kit,number,name:p.name,team:'TAIPEI'}),
      print:{name:p.name,number},glow:.26,without:['bat','gloves']})
  }
  const wearing=()=>{renderer.domElement.dataset.wearing=avatars[index]?avatars[index].items.map(i=>i.id).join(' ')||'uniform':''}
  const avatars=team.map((p,i)=>{
    if(!wardrobe||p.bot||!p.look)return null
    if(wardrobe.isReady(p.look))return suit(i)
    // The model is still downloading. The stock athlete starts, and the
    // avatar steps in when it arrives.
    wardrobe.prepare(p.look).then(()=>{
      if(gone||avatars[i])return
      const avatar=avatars[i]=suit(i)
      players.wear(i,avatar)
      avatar.each(node=>node.layers.enable(floorLayer))
      wearing()
    }).catch(()=>{})
    return null
  })
  wearing()
  wardrobe?.stage.rim.value.set(0xfff0d8).multiplyScalar(.5)
  const players=createPlayers(scene,team.map(p=>p.character),avatars)
  players.dress()
  for(const avatar of avatars)avatar?.each(node=>node.layers.enable(floorLayer))
  const reflection=reflectionPass(scene,renderer,players)
  const court=createCourt(scene,reflection)
  scene.traverse(node=>{if(node.isLight)node.layers.enable(floorLayer)})
  const ibl=environment(renderer)
  const sharp=Math.min(16,renderer.capabilities.getMaxAnisotropy())
  scene.traverse(node=>{
    for(const material of [].concat(node.material??[])){
      if(material.isMeshStandardMaterial && !material.envMap && material.userData.ibl!==0){
        material.envMap=ibl.texture
        material.envMapIntensity=material.userData.ibl??.55
      }
      for(const map of [material.map,material.bumpMap,material.roughnessMap])if(map)map.anisotropy=Math.max(map.anisotropy,map.userData?.sharp?sharp:Math.min(8,sharp))
    }
  })
  const marks=indicators(scene,team,index)
  const labels=container.querySelectorAll('.tag')
  const arrange=broadcast(camera,index)
  const mobile=matchMedia('(pointer: coarse)').matches
  let w=0,h=0,low=false,frames=0,slow=0
  function resize(){
    w=Math.max(1,container.clientWidth)
    h=Math.max(1,container.clientHeight)
    // Retina-crisp up to a pixel budget: 2x desktop (5.8 MP), 1.85x touch
    // (2.2 MP). The slow-device fallback keeps its reduced 1x budget.
    const budget=(mobile?2200000:5800000)*(low?.42:1)
    renderer.setPixelRatio(Math.min(devicePixelRatio,low?1:mobile?1.85:2,Math.sqrt(budget/(w*h))))
    renderer.setSize(w,h,false)
    scene.userData.pixels=renderer.domElement.height
    reflection.resize(w,h,low)
    renderer.domElement.dataset.quality=low?'performance':'full'
  }
  function draw(s,dt,options) {
    const replay=options?.replay?options:null
    // Skip shader warm-up and isolated hitches. Keep the contact shadows,
    // passing guides, physical clock and shot feedback on slower devices.
    if(!low && ++frames>32 && !document.hidden){
      slow=Math.max(0,slow+(dt>.037?1:-2))
      if(slow>24){
        low=true
        renderer.shadowMap.enabled=false
        resize()
      }
    }
    if(container.clientWidth!==w || container.clientHeight!==h)resize()
    let aim=arrange(s,dt,w,h,replay)
    const preset=qa?.preset?.(camera,s,w,h)
    if(preset)aim=preset
    court(s.t,s.ball,s.clock)
    players(s,dt)
    marks(s,labels,replay)
    if(!low)reflection.draw(camera,aim)
    renderer.render(scene,camera)
    if(!replay)placeLabels(s,camera,labels,w,h)
  }
  // Each side's players at the controls walk in under the basket, showing
  // what they bought. Every client builds the same running order.
  let opening=null
  function introduce(options){
    const acts=[0,1].map(side=>({side,members:team.flatMap((p,i)=>i%2===side&&avatars[i]?[{index:i,avatar:avatars[i],name:p.name,look:p.look,flair:wardrobe.flairFor(p.look,i+p.name.length)}]:[])})).filter(a=>a.members.length)
    if(!acts.length)return null
    players.show(false)
    opening=wardrobe.createOpening({scene,acts,place:()=>({x:0,z:8.6}),...options})
    return opening
  }
  function stage(t,s,dt){
    if(container.clientWidth!==w || container.clientHeight!==h)resize()
    camera.aspect=w/h
    camera.clearViewOffset()
    const act=opening?.frame(t,dt,camera,{time:t,aspect:w/h,height:scene.userData.pixels})
    if(!act){
      opening?.dispose()
      opening=null
      players.dress()
      players.show(true)
      return null
    }
    court(s.t,s.ball,s.clock)
    marks(s,labels,true,true)
    camera.getWorldDirection(gaze).multiplyScalar(3).add(camera.position)
    if(!low)reflection.draw(camera,gaze)
    renderer.render(scene,camera)
    return act
  }
  const gaze=new T.Vector3()
  function dispose() {
    gone=true
    opening?.dispose()
    for(const avatar of avatars)avatar?.dispose()
    const resources=new Set()
    scene.traverse(node=>{
      if(node.geometry)resources.add(node.geometry)
      if(node.material) {
        for(const material of [].concat(node.material)){
          resources.add(material)
          for(const prop of Object.values(material))if(prop?.isTexture)resources.add(prop)
        }
      }
      if(node.shadow)resources.add(node.shadow)
      if(node.isInstancedMesh)resources.add(node)
    })
    for(const item of resources)item.dispose()
    ibl.dispose()
    reflection.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.remove()
  }
  return {draw,dispose,introduce,stage}
}
