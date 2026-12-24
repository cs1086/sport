import * as T from 'three'
import { studioLight,contactPass } from './lighting.js?v=10'
import { createFighters } from './fighters.js?v=10'
import { createEffects } from './fx.js?v=10'
import { roster } from './roster.js?v=10'

const clamp = (n,min,max) => Math.max(min,Math.min(max,n))
const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches

// Only the skinned fighters enter the reflection. Project onto the same plane
// used for the sole contacts, then break up the reflection with wet tile ripples.
function makeFloor(scene,fighters) {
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
  const scratch = new T.Vector3()
  const map = new T.DataTexture(bytes,size,size)
  map.needsUpdate=true
  const geo=new T.PlaneGeometry(1,1)
  const contacts=Array.from({length:2},()=>[0,1,2,3].map(n=>{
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
    render(g,camera,aim,renderer,light,actors) {
      for(let i=0;i<2;i++){
        const p=g.players[i]
        const [body,sole]=contacts[i]
        body.position.set(p.x,.006,0)
        body.scale.set(2.3+p.y*.28,1.96,1)
        body.material.opacity=.64/(1+p.y*1.2)
        sole.position.set(p.x,.009,.09)
        sole.scale.set(1.48,.63,1)
        sole.material.opacity=.71/(1+p.y*4)
        for(let j=0;j<2;j++){
          const foot=fighters.getTarget(i,j?'front':'back',scratch)
          const shadow=contacts[i][j+2]
          const height=Math.max(0,foot.y-.023)
          shadow.position.set(foot.x,.012,foot.z)
          shadow.scale.set(j?.84:.62,j?.51:.87,1)
          shadow.material.opacity=.98/(1+height*17)
        }
      }
      eye.projectionMatrix.copy(camera.projectionMatrix)
      eye.position.copy(camera.position)
      eye.position.y*=-1
      eye.lookAt(aim.x,-aim.y,aim.z)
      eye.updateMatrixWorld()
      matrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
      floor.visible=false
      light.render(renderer,scene,actors,aim.x,Math.abs(g.players[1].x-g.players[0].x),Math.max(g.players[0].y,g.players[1].y)*.5)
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
  const low=matchMedia('(pointer:coarse)').matches
  const light=studioLight(low)
  const contacts=contactPass(renderer,low)
  const fighters=createFighters(scene,light.uniforms)
  const floor=makeFloor(scene,fighters)
  const roof=stage.querySelector('.rooftop')
  const flash=new T.PointLight(0xffffff,0,4.3)
  const effects=createEffects(stage.querySelector('.effects'))
  let w=0,h=0,pan=0,zoom=4.1,clock=0,shake=0,focus=0,lift=0,first=true,view=null
  renderer.info.autoReset=false
  scene.add(flash)
  const calm=reduced()
  function resize(){
    w=stage.clientWidth||1
    h=stage.clientHeight||1
    // Supersample standard displays; cap Retina at 2x desktop / 1.85x touch
    // within a 5.8M / 2.2M pixel budget.
    const scale=Math.min(Math.max(devicePixelRatio||1,low?1:1.45),low?1.85:2,Math.sqrt((low?2200000:5800000)/(w*h)))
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
  // One shared screen point: callers copy the result before projecting again.
  const projected=new T.Vector3(),screen={x:0,y:0}
  function project(x,y,z=0) {
    projected.set(x,y,z).project(camera)
    screen.x=(.5+.5*projected.x)*w
    screen.y=(.5-.5*projected.y)*h
    return screen
  }
  // Fixed inspection cameras for the ?qa=1 screenshot harness only.
  function frameView(g){
    if(view.position){
      camera.position.fromArray(view.position)
      aim.fromArray(view.target)
      return
    }
    const p=g.players[view.fighter],dir=p.facing
    const size=roster[p.id].height/1.92
    if(view.shot==='face'){
      fighters.getTarget(view.fighter,'face',aim).addScaledVector(T.Object3D.DEFAULT_UP,-.03*size)
      aim.z-=.06*size
      camera.position.set(aim.x+dir*.48*size,aim.y+.035,aim.z+1.02*size)
    }else{
      aim.set(p.x+dir*.05,(.93+.5*p.y)*size,0)
      camera.position.set(aim.x+dir*1.55,aim.y+.16,4.3*size+.5)
    }
  }
  function update(g,dt,events,cinematic) {
    renderer.info.reset()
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
    // Move in just enough for facial expressions at close range. Keep
    // space above the tallest hair and for jump arcs under the HUD.
    const guardHeight=Math.max(...g.players.map(p=>p.y+(p.crouch?1.72:2.06)))
    const close=clamp((3.6-gap)/2.4,0,1)
    const height=Math.max(3.55-.39*close+rising*.59-(calm?0:focus*.6),
      guardHeight*1.46,minHeight)
    zoom+=(height-zoom)*mix
    zoom=Math.max(zoom,minHeight-.15)
    const margin=Math.max(0,(zoom*camera.aspect-gap)/2-1.03)
    pan=clamp(pan+(midpoint-pan)*mix,midpoint-margin,midpoint+margin)
    lift+=(Math.max(0,rising-.38)*.42-lift)*mix
    const dx=calm?0:Math.sin(clock*161)*shake
    const dy=calm?0:Math.sin(clock*229)*shake*.66
    aim.set(pan+dx,zoom*.324+lift+dy,0)
    camera.position.set(aim.x,aim.y+1.02,zoom/(2*Math.tan(Math.PI/15)))
    if(view)frameView(g)
    camera.lookAt(aim)
    camera.updateMatrixWorld()
    const offset=calm?0:-pan*.009
    roof.style.transform='translate3d('+(offset*100-dx*1.6)+'%,'+((dy+lift)*6)+'%,0) scale(1.085)'
    fighters.update(g,clock,g.hitstop?0:dt)
    floor.render(g,camera,aim,renderer,light,fighters.root)
    contacts.draw(scene,camera)
    effects.draw(g,events,dt,clock,fighters,project,h/zoom,cinematic,calm)
    shake*=Math.exp(-dt*13)
    focus*=Math.exp(-dt*6)
    flash.intensity*=Math.exp(-dt*12)
    first=false
  }
  return {update,
    view(preset=null){
      view=preset
      camera.fov=view?view.fov??27:24
      camera.updateProjectionMatrix()
    },
    time(t){clock=t},
    info(){
      const {render,memory,programs}=renderer.info
      return {...render,...memory,programs:programs?.length??0,pixelRatio:renderer.getPixelRatio(),
        width:renderer.domElement.width,height:renderer.domElement.height}
    },
    sync(){
      const gl=renderer.getContext()
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
    },
    dispose(){
    observer.disconnect()
    contacts.dispose()
    light.dispose()
    floor.dispose()
    fighters.dispose()
    renderer.dispose()
  }}
}
