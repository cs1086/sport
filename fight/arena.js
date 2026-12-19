import * as T from 'three'
import { createFighters } from './fighters.js?v=5'
import { createEffects } from './fx.js?v=5'

const clamp = (n,min,max) => Math.max(min,Math.min(max,n))
const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches

// Only the skinned fighters enter the reflection. Project onto the same plane
// used for the sole contacts, then break up the reflection with wet tile ripples.
function makeFloor(scene) {
  const target = new T.WebGLRenderTarget(512,288)
  const matrix = new T.Matrix4()
  const eye = new T.PerspectiveCamera()
  const floor = new T.Group()
  scene.add(floor)
  const shader = new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{ reflection:{value:target.texture}, mirror:{value:matrix} },
    vertexShader:`
      varying vec3 point;
      void main() {
        vec4 world = modelMatrix * vec4(position,1.);
        point = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader:`
      varying vec3 point;
      uniform sampler2D reflection;
      uniform mat4 mirror;
      void main() {
        vec4 v = mirror * vec4(point,1.);
        vec2 uv = v.xy / v.w * .5 + .5;
        if (uv.x<.01 || uv.x>.99 || uv.y<.01 || uv.y>.99) discard;
        float rough = sin(point.z*360.+sin(point.x*16.))*.5 + .5;
        uv.x += .006*(rough-.5) + .002*sin(point.z*108.);
        vec4 wet = texture2D(reflection,uv)*.44;
        wet += .28*texture2D(reflection,uv+vec2(.003, .0009));
        wet += .28*texture2D(reflection,uv-vec2(.003, .0009));
        vec3 tint = vec3(.49,.57,1.1);
        float fade = 1.-smoothstep(.1,3.7,point.z);
        gl_FragColor = vec4(wet.rgb*tint, wet.a*fade*(.25+.14*rough));
        #include <colorspace_fragment>
      }`
  })
  const surface = new T.Mesh(new T.PlaneGeometry(34,16),shader)
  surface.rotation.x=-Math.PI/2
  surface.renderOrder=-10
  floor.add(surface)
  const size=96
  const bytes=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const d=Math.hypot(x/size-.5,y/size-.5)*2
    const offset=(y*size+x)*4
    bytes[offset]=bytes[offset+1]=bytes[offset+2]=255
    bytes[offset+3]=255*Math.max(0,1-d*d)**3
  }
  const map = new T.DataTexture(bytes,size,size)
  map.needsUpdate=true
  const geo=new T.PlaneGeometry(1,1)
  const contacts=Array.from({length:2},()=>[0,1].map(n=>{
    const shape = new T.Mesh(geo,new T.MeshBasicMaterial({
      map, color:0x050418, transparent:true, depthWrite:false
    }))
    shape.rotation.x = -Math.PI/2
    shape.renderOrder = -8+n
    floor.add(shape)
    return shape
  }))
  return {
    resize(w,h,low) {
      const scale=Math.min(.6,(low?408:696)/Math.max(w,h))
      target.setSize(Math.round(w*scale)||1,Math.round(h*scale)||1)
    },
    render(g,camera,aim,renderer) {
      for(let i=0;i<2;i++){
        const p=g.players[i]
        const [body,sole]=contacts[i]
        body.position.set(p.x,.006,0)
        body.scale.set(2.3+p.y*.28,1.96,1)
        body.material.opacity=.8/(1+p.y*1.2)
        sole.position.set(p.x,.009,.09)
        sole.scale.set(1.48,.63,1)
        sole.material.opacity=.98/(1+p.y*4)
      }
      eye.projectionMatrix.copy(camera.projectionMatrix)
      eye.position.copy(camera.position)
      eye.position.y*=-1
      eye.lookAt(aim.x,-aim.y,aim.z)
      eye.updateMatrixWorld()
      matrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
      floor.visible=false
      renderer.setRenderTarget(target)
      renderer.render(scene,eye)
      renderer.setRenderTarget(null)
      floor.visible=true
    },
    dispose(){
      geo.dispose()
      map.dispose()
      surface.geometry.dispose()
      shader.dispose()
      for(const m of contacts.flat())m.material.dispose()
      target.dispose()
    }
  }
}

export function createArena(stage) {
  const renderer=new T.WebGLRenderer({
    canvas:stage.querySelector('.actors'),antialias:true,alpha:true,powerPreference:'high-performance'
  })
  renderer.setClearColor(0,0)
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(24,1,.1,100)
  const aim=new T.Vector3()
  const fighters=createFighters(scene)
  const floor=makeFloor(scene)
  const roof=stage.querySelector('.rooftop')
  const flash=new T.PointLight(0xffffff,0,4.3)
  const effects=createEffects(stage.querySelector('.effects'))
  const sun=(color,power,x,y,z)=>{
    const key=new T.DirectionalLight(color,power)
    key.position.set(x,y,z)
    scene.add(key)
  }
  sun(0xffebe0,2.18,-3,6,5)
  sun(0x68caff,3.1,-4,4,-4)
  sun(0xff606f,2.75,5,2,-5)
  scene.add(flash,new T.HemisphereLight(0xd8eaff,0x766885,1.25))
  let w=0,h=0,pan=0,zoom=4.1,clock=0,shake=0,focus=0,lift=0,first=true
  const low=matchMedia('(pointer:coarse)').matches
  const calm=reduced()
  function resize(){
    w=stage.clientWidth||1
    h=stage.clientHeight||1
    const scale=Math.min(devicePixelRatio||1,2,Math.sqrt((low?1450000:2621440)/(w*h)))
    renderer.setPixelRatio(scale)
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    floor.resize(w*scale,h*scale,low)
    effects.resize(w,h,Math.min(scale,1.5))
    first=true
  }
  resize()
  const observer=new ResizeObserver(resize)
  observer.observe(stage)
  const projected=new T.Vector3()
  function project(x,y,z=0) {
    projected.set(x,y,z).project(camera)
    return {x:(.5+.5*projected.x)*w,y:(.5-.5*projected.y)*h}
  }
  function update(g,dt,events,cinematic) {
    clock+=dt
    const [a,b]=g.players
    const midpoint=(a.x+b.x)/2
    const gap=Math.abs(a.x-b.x)
    const rising=Math.max(a.y,b.y)
    for(const e of events){
      if(['hit','block','super','clash','ko'].includes(e.kind)){
        const megahit=g.players[e.player]?.id===3 || e.move==='super'
        const guard=e.kind==='block'
        shake=Math.max(shake,guard?.016:megahit?.054:.033)
        focus=Math.max(focus,guard?.03:megahit?.34:.14)
        flash.position.set(e.x||0,e.y||1,.96)
        flash.intensity=guard?2:megahit?9:5
        flash.color.set(guard?0x6cdffe:megahit?0x2deeff:0xffac57)
      }
    }
    const mix=first?1:1-Math.exp(-dt*9)
    const minHeight=(gap+2.14)/camera.aspect
    const height=Math.max(3.97+(rising*.39)-(calm?0:focus),minHeight)
    zoom+=(height-zoom)*mix
    zoom=Math.max(zoom,minHeight-.15)
    const margin=Math.max(0,(zoom*camera.aspect-gap)/2-1.03)
    pan=clamp(pan+(midpoint-pan)*mix,midpoint-margin,midpoint+margin)
    lift+=(Math.max(0,rising-.38)*.42-lift)*mix
    const dx=calm?0:Math.sin(clock*161)*shake
    const dy=calm?0:Math.sin(clock*229)*shake*.66
    aim.set(pan+dx,zoom*.313+lift+dy,0)
    camera.position.set(aim.x,aim.y+1.02,zoom/(2*Math.tan(Math.PI/15)))
    camera.lookAt(aim)
    camera.updateMatrixWorld()
    const offset=calm?0:-pan*.009
    roof.style.transform='translate3d('+(offset*100-dx*1.6)+'%,'+((dy+lift)*6)+'%,0) scale(1.085)'
    fighters.update(g,clock,g.hitstop?0:dt)
    floor.render(g,camera,aim,renderer)
    renderer.render(scene,camera)
    effects.draw(g,events,dt,clock,fighters,project,h/zoom,cinematic,calm)
    shake*=Math.exp(-dt*13)
    focus*=Math.exp(-dt*6)
    flash.intensity*=Math.exp(-dt*12)
    first=false
  }
  return {update,dispose(){
    observer.disconnect()
    floor.dispose()
    fighters.dispose()
    renderer.dispose()
  }}
}
