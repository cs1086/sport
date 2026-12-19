import * as T from 'three'
import {config as c} from './config.js?v=5'
import {createAthletes} from './athletes.js?v=5'
import {buildVenue} from './venue.js?v=5'
import {FIELD} from './sim.js?v=5'

const football=c.id==='soccer'
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
const v=new T.Vector3()

function ring(scene,color,r,thickness,opacity=1){
  const marker=new T.Mesh(new T.RingGeometry(r-thickness,r,56),
    new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false}))
  marker.rotation.x=-Math.PI/2
  marker.position.y=.033
  scene.add(marker)
  return marker
}

export function createArena(){
  const scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const camera=new T.PerspectiveCamera(43,1,.1,140)
  const venue=buildVenue(scene,renderer)
  const athletes=createAthletes(scene,{sport:c.id,colors:c.colors,radius:FIELD.radius})
  const mobile=matchMedia('(pointer:coarse)').matches
  const canvas=renderer.domElement
  canvas.setAttribute('aria-label',c.court)
  const halo=ring(scene,'#ffdf24',.72,.108)
  const outline=ring(scene,'#262018',.765,.176,.8)
  outline.position.y=.02
  const drops=Array.from({length:football?8:6},()=>ring(scene,'#0d1222',.37,.37,.30))
  const shadow=ring(scene,'#0b1022',.19,.19,.65)
  const target=ring(scene,'white',.48,.046,.92)
  const assist=ring(scene,'#ffee33',.64,.08)
  const possession=ring(scene,'#faffff',.49,.054)
  const guide=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
    new T.LineDashedMaterial({color:0xffffff,transparent:true,opacity:.68,dashSize:.23,gapSize:.17}))
  guide.frustumCulled=false
  scene.add(guide)
  let w=0,h=0,x=0,z=0,span=0,first=true
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,mobile?1.45:1.8,Math.sqrt(3200000/(w*h))))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
  }
  function place(m,p){
    m.visible=!!p
    if(p){m.position.x=p.x;m.position.z=p.z}
  }
  function project(p,y){
    v.set(p.x,p.y+y,p.z).project(camera)
    return [(1+v.x)*.5*w,(1-v.y)*.5*h]
  }
  function draw(g,index,dt,t,receiver){
    if(w!==canvas.clientWidth||h!==canvas.clientHeight)resize()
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
    const size=football?(tall?Math.max(16,width+5.5):31):(tall?Math.max(16,width+5.4):25)
    // Expand quickly to catch a cross-court play and ease back after contact.
    span+=(size-span)*(!football&&tall&&size>span?1:focus)
    first=false
    const [cx,cy,cz]=football?[0,15.8,19.3]:[2,10.3,16.4]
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
    place(halo,player);place(outline,player)
    g.players.forEach((p,i)=>place(drops[i],p))
    place(shadow,ball)
    shadow.scale.setScalar(1+ball.y*.085)
    shadow.material.opacity=clamp(.78-ball.y*.08,.3,.78)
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
    athletes.update(g,t,dt,clamp(10*vsize/(h*2*FIELD.radius),1,1.55))
    venue?.update?.(t,g)
    renderer.render(scene,camera)
    const [px,py]=project(player,2.02)
    const [bx,by]=project(ball,0)
    return {px,py,coversBall:Math.abs(bx-px)<62 && by>py-41 && by<py+6}
  }
  return {canvas,draw,reset(){first=true;w=0}}
}
