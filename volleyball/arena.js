import * as T from 'three'
import {config as c} from './config.js?v=11'
import {createAthletes,createCrowd} from './athletes.js?v=11'
import {buildVenue} from './venue.js?v=11'
import {FIELD} from './sim.js?v=11'

const football=c.id==='soccer'
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
const v=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),m=new T.Matrix4()
const flat=new T.Euler(-Math.PI/2,0,0)

// A soft radial falloff shared by contact shadows and marker glows.
function falloff(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d')
  const g=ctx.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'#fff')
  g.addColorStop(.38,'#ffffffa8')
  g.addColorStop(.72,'#ffffff30')
  g.addColorStop(1,'#fff0')
  ctx.fillStyle=g
  ctx.fillRect(0,0,128,128)
  return new T.CanvasTexture(canvas)
}
// HUD markers keep their exact interface colours under filmic tone mapping.
function decal(color,opacity=1,extra={}){
  return new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,toneMapped:false,...extra})
}
function ring(scene,color,r,thickness,opacity=1){
  const marker=new T.Mesh(new T.RingGeometry(r-thickness,r,64),decal(color,opacity))
  marker.rotation.x=-Math.PI/2
  marker.position.y=.034
  marker.renderOrder=2
  scene.add(marker)
  return marker
}

export function createArena(){
  const scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.shadowMap.enabled=true
  // three r187 folded PCFSoftShadowMap into PCFShadowMap: a rotated Vogel
  // disk whose softness follows each light's shadow.radius.
  renderer.shadowMap.type=T.PCFShadowMap
  const camera=new T.PerspectiveCamera(43,1,.1,150)
  const mobile=matchMedia('(pointer:coarse)').matches
  const venue=buildVenue(scene,renderer,{crowd:createCrowd,mobile})
  renderer.toneMappingExposure=venue.exposure??1
  const athletes=createAthletes(scene,{sport:c.id,colors:c.colors,radius:FIELD.radius,rim:venue.rim})
  const canvas=renderer.domElement
  canvas.setAttribute('aria-label',c.court)
  const glow=falloff()
  const count=football?8:6
  // Contact shadows and team rings for every athlete are two instanced draws.
  const contact=new T.InstancedMesh(new T.PlaneGeometry(1,1),
    decal(venue.shade??'#070b16',venue.contact??.5,{map:glow}),count+1)
  const rings=new T.InstancedMesh(new T.RingGeometry(.47,.53,48),decal('#fff',.62),count)
  contact.renderOrder=1
  rings.renderOrder=2
  contact.frustumCulled=rings.frustumCulled=false
  const team=c.colors.map(color=>new T.Color(color))
  for(let i=0;i<count;i++)rings.setColorAt(i,team[i%2])
  scene.add(contact,rings)
  const outline=ring(scene,'#191307',.785,.2,.62)
  outline.position.y=.031
  const halo=ring(scene,'#ffd43a',.74,.1)
  const pointer=new T.Mesh(new T.ShapeGeometry(new T.Shape([new T.Vector2(-.15,.86),new T.Vector2(.15,.86),new T.Vector2(0,1.08)])),
    decal('#ffd43a',1,{side:T.DoubleSide}))
  pointer.renderOrder=2
  scene.add(pointer)
  const target=ring(scene,'white',.48,.05,.95)
  const assist=ring(scene,'#ffe43a',.64,.085)
  const possession=ring(scene,'#faffff',.5,.055)
  const guide=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
    new T.LineDashedMaterial({color:0xffffff,transparent:true,opacity:.72,dashSize:.23,gapSize:.17,toneMapped:false}))
  guide.frustumCulled=false
  scene.add(guide)
  let w=0,h=0,x=0,z=0,span=0,first=true,view=null,quality=1,slow=1/60,strain=0
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight
    // Retina-sharp within a pixel budget; phones get a lower cap.
    const ratio=Math.min(window.devicePixelRatio,mobile?1.85:2,Math.sqrt((mobile?2.2e6:5.8e6)/(w*h)))
    renderer.setPixelRatio(ratio*quality)
    renderer.setSize(w,h,false)
    scene.userData.pixels=canvas.height
    camera.aspect=w/h
  }
  // Step resolution down if a device cannot hold ~50 FPS for two seconds.
  function govern(dt){
    if(!(dt>0))return
    slow+=(dt-slow)*.05
    strain=slow>1/50?strain+dt:0
    if(strain>2&&quality>.6){quality*=.85;strain=0;slow=1/60;resize()}
  }
  function place(m,p){
    m.visible=!!p
    if(p){m.position.x=p.x;m.position.z=p.z}
  }
  function stamp(mesh,i,x,y,z,size){
    v.set(x,y,z)
    s.set(size,size,size)
    q.setFromEuler(flat)
    mesh.setMatrixAt(i,m.compose(v,q,s))
  }
  function project(p,y){
    v.set(p.x,p.y+y,p.z).project(camera)
    return [(1+v.x)*.5*w,(1-v.y)*.5*h]
  }
  // Camera offsets; a steeper portrait rig spends the tall frame on the pitch.
  const PITCH=[0,15.8,19.3],TALL=[0,19,14.5],COURT=[2,10.3,16.4]
  function draw(g,index,dt,t,receiver){
    if(w!==canvas.clientWidth||h!==canvas.clientHeight)resize()
    govern(dt)
    const player=g.players[index],ball=g.ball
    const tall=w/h<1.1
    const focus=first?1:1-Math.exp(-dt*5)
    let mx=ball.x*(tall?.44:.78)+player.x*(tall?.56:.22)
    let width=Math.abs(player.x-ball.x)
    if(!football && tall){
      const left=Math.min(player.x,ball.x,g.target?.x??ball.x)
      const right=Math.max(player.x,ball.x,g.target?.x??ball.x)
      mx=(left+right)/2
      width=right-left
    }
    const offset=football?(tall?11:6.8):(tall?4.5:1.3)
    x+=(clamp(mx*(tall?1:.62),-offset,offset)-x)*focus
    z+=((ball.z*.7+player.z*.3)*(football?.47:.23)-z)*focus
    // Portrait screens trade a little width for larger players.
    const size=football?(tall?Math.max(13.5,width+5):31):(tall?Math.max(14.5,width+5):25)
    // Expand quickly to catch a cross-court play and ease back after contact.
    span+=(size-span)*(!football&&tall&&size>span?1:focus)
    first=false
    const [cx,cy,cz]=football?(tall?TALL:PITCH):COURT
    const lookY=football?.6:1.05
    camera.position.set(x+cx,cy,cz+z)
    camera.lookAt(x,lookY,z)
    const distance=Math.hypot(cx,cy-lookY,cz)
    const vsize=Math.max(span/camera.aspect,football?18.2:14.5)
    camera.fov=2*Math.atan(vsize/(2*distance))*180/Math.PI
    if(!football&&tall){
      // Bound lateral pan even in the first frames of an unexpected return.
      const pad=6.5+Math.max(0,span-16)*.46
      const a=Math.min(player.x,ball.x,g.target?.x??ball.x)
      const b=Math.max(player.x,ball.x,g.target?.x??ball.x)
      x=clamp(x,b-pad,a+pad)
      camera.position.x=x+cx
    }
    camera.updateProjectionMatrix()
    if(view){
      // Dev-only ?qa=1 framing: offsets follow a player or their head, or
      // use fixed points.
      const p=view.at?v.set(0,0,0):view.head?athletes.anchor(view.player??index,v):
        v.set(g.players[view.player??index].x,0,g.players[view.player??index].z)
      const [ox,oy,oz]=view.at??view.offset,[lx,ly,lz]=view.look
      const {x:px,y:py,z:pz}=p
      camera.position.set(px+ox,py+oy,pz+oz)
      camera.lookAt(px+lx,py+ly,pz+lz)
      camera.fov=view.fov
      camera.updateProjectionMatrix()
    }
    place(halo,player);place(outline,player);place(pointer,player)
    // The chevron lies flat and points along the player's heading.
    pointer.rotation.set(Math.PI/2,player.angle,0,'YXZ')
    pointer.position.y=.036
    // Contact shadows tighten and darken as feet meet the floor.
    for(let i=0;i<count;i++){
      const p=g.players[i]
      if(!p){stamp(contact,i,0,-9,0,0);stamp(rings,i,0,-9,0,0);continue}
      stamp(contact,i,p.x,.022,p.z,1.12+.5*clamp(p.y,0,1))
      stamp(rings,i,p.x,.026,p.z,i===index?0:1)
    }
    stamp(contact,count,ball.x,.024,ball.z,.62+ball.y*.12)
    contact.instanceMatrix.needsUpdate=rings.instanceMatrix.needsUpdate=true
    place(target,g.target)
    place(assist,g.receiver===index&&g.flight?.spot)
    if(assist.visible)assist.scale.setScalar(.98+.12*Math.sin(t*11))
    place(possession,ball.owner>=0&&ball.owner!==index?g.players[ball.owner]:null)
    guide.visible=!!receiver
    if(receiver){
      const points=guide.geometry.attributes.position
      points.setXYZ(0,ball.x,.04,ball.z)
      points.setXYZ(1,receiver.x,.04,receiver.z)
      points.needsUpdate=true
      guide.computeLineDistances()
    }
    athletes.update(g,t,dt,view?1:clamp(10*vsize/(h*2*FIELD.radius),1,1.55))
    venue?.update?.(t,g,dt)
    renderer.render(scene,camera)
    const [px,py]=project(player,2.02)
    const [bx,by]=project(ball,0)
    return {px,py,coversBall:Math.abs(bx-px)<62 && by>py-41 && by<py+6}
  }
  // Dress the players at the controls in what they bought. Teammates run by
  // the computer keep the stock kit.
  let avatars=[],opening=null,lineup=[]
  function dress(players,index,wardrobe){
    opening?.dispose();opening=null
    lineup=players
    let late=false
    const [white,ink]=['#f7f8f4','#15181f']
    avatars=players.map((p,i)=>{
      if(!wardrobe||p.bot||!p.look)return null
      // Until the model has downloaded the stock athlete plays on.
      if(!wardrobe.isReady(p.look)){late=true;return null}
      const side=i%2,main=c.colors[side],bright=!football&&side===1
      const number=[7,23,34][p.character]??7
      return wardrobe.createAvatar(p.look,{uniform:wardrobe.sportKit(c.id,{main,trim:bright?ink:white,dark:ink,
        shorts:football?(side?ink:white):ink,number,name:p.name}),print:{name:p.name,number},glow:.26,without:['bat','gloves']})
    })
    canvas.dataset.wearing=avatars[index]?avatars[index].items.map(i=>i.id).join(' ')||'uniform':''
    wardrobe?.stage.rim.value.set(venue.rim??'#ffd9a8').multiplyScalar(football?.5:.6)
    athletes.dress(avatars)
    if(late)wardrobe.prepareAll(players.filter(p=>p.look&&!p.bot).map(p=>p.look)).then(done=>{if(lineup===players&&!opening&&done.every(r=>r.status==='fulfilled'))dress(players,index,wardrobe)})
  }
  // Each side's players at the controls walk on before the first whistle.
  function introduce(wardrobe,options){
    const acts=[0,1].map(side=>({side,members:lineup.flatMap((p,i)=>i%2===side&&avatars[i]?[{index:i,avatar:avatars[i],name:p.name,look:p.look,flair:wardrobe.flairFor(p.look,i+p.name.length)}]:[])})).filter(a=>a.members.length)
    if(!acts.length)return null
    opening=wardrobe.createOpening({scene,acts,place:({side})=>football?{x:0,z:3}:{x:side?4.4:-4.4,z:2.6},...options})
    return opening
  }
  const extras=[contact,rings,outline,halo,pointer,target,assist,possession,guide]
  function stage(t,g,dt){
    if(w!==canvas.clientWidth||h!==canvas.clientHeight)resize()
    const act=opening?.frame(t,dt,camera,{time:t,aspect:w/h,height:canvas.height})
    if(!act){
      opening?.dispose();opening=null
      athletes.show(true);athletes.remount()
      for(const item of extras)item.visible=true
      first=true
      return null
    }
    athletes.show(false)
    for(const item of extras)item.visible=false
    venue?.update?.(t,g,dt)
    renderer.render(scene,camera)
    return act
  }
  return {canvas,draw,dress,introduce,stage,reset(){first=true;w=0},
    view(next){view=next},
    info(){
      const {calls,triangles}=renderer.info.render,{geometries,textures}=renderer.info.memory
      return {calls,triangles,geometries,textures,programs:renderer.info.programs.length,pixelRatio:renderer.getPixelRatio()}
    }}
}
