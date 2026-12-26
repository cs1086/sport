import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {playerLook} from './players.js?v=sport51'

// All hues are specified in display sRGB. Shader math and light mixing stay
// linear and the renderer applies one tone curve. Warm key against a cool fill at
// roughly 3:1, with a camera-relative rim on the players only.
const times={
  day:{
    key:[0xffe6c2,3.45,-61,62,23],hemi:[0xaecdff,0x8a7650,.6],fill:[0x9fc4ff,.4,52,30,-40],
    fog:[0xb3cbe3,80,400],air:0x9fc1e8,env:.6,exposure:1.06,sky:.95,
    rim:[0xfff3e0,.55],zenith:[.28,.5,1.15],horizon:[.92,1.02,1.18],ground:[.13,.2,.07],
    sun:[60,52,40],stands:[.11,.13,.16]
  },
  sunset:{
    key:[0xffbe82,3.35,-51,26,-47],hemi:[0xeadfe2,0x96785e,.95],fill:[0xa9bbff,.3,48,24,40],
    fog:[0xe0a386,90,345],air:0xf0a678,env:.45,exposure:1,sky:.98,
    rim:[0xffcb96,.8],zenith:[.22,.26,.62],horizon:[1.35,.66,.36],ground:[.12,.1,.06],
    sun:[70,32,12],stands:[.12,.09,.09]
  },
  night:{
    key:[0xe6efff,2.6,38,66,36],hemi:[0x9bb6ee,0x6d6f7a,.78],fill:[0xaecdff,.55,-44,40,-30],
    fog:[0x16213a,80,290],air:0x0e1730,env:.42,exposure:1.04,sky:1,
    rim:[0xd4e6ff,.7],zenith:[.008,.014,.04],horizon:[.05,.06,.11],ground:[.05,.07,.04],
    sun:[0,0,0],stands:[.04,.045,.07]
  },
  // A ring of floodlights under a closed roof: neutral, high and even, with a
  // green bounce off the turf. There is no sky to load.
  dome:{
    key:[0xfffaf0,2.75,-24,74,34],hemi:[0xe6ecf4,0x7f8a52,.92],fill:[0xe8f0ff,.8,46,44,-36],
    fog:[0x23262a,150,620],air:0x08090b,env:.55,exposure:1.04,sky:0,indoors:true,
    rim:[0xffffff,.6],zenith:[.014,.015,.018],horizon:[.15,.145,.13],ground:[.13,.17,.06],
    sun:[0,0,0],stands:[.1,.1,.1]
  }
}
const order=['day','sunset','night','dome']

// The sky dome and the reflection probe share one tint so helmets, bats and
// the fog line read as the same afternoon.
const tintSky=`
  vec3 skyTint(vec3 v,vec3 c,int period){
    if(period==0){
      c*=vec3(.6,.86,1.24);
      c=mix(c,vec3(.46,.66,.95),.22*(1.-smoothstep(.0,.25,v.y)));
      c=mix(c,c*vec3(.72,.86,1.12),smoothstep(.12,.7,v.y));
      c+=vec3(.0,.04,.14)*smoothstep(.02,.3,v.y);
    } else if(period==1){
      float halo=pow(max(0.,dot(normalize(vec3(-.73,.32,-.66)),v)),15.);
      c*=mix(vec3(1.42,.7,.5),vec3(.6,.52,.8),smoothstep(.15,.46,v.y));
      c+=halo*vec3(.75,.24,.04);
    } else {
      c*=vec3(.07,.12,.3);
      c+=vec3(.004,.01,.03);
    }
    return c;
  }
  vec3 skyAt(sampler2D world,vec3 v,int period){
    float a=atan(v.x,-v.z)*0.15915494;
    float h=asin(clamp(v.y,-1.,1.))*0.31830989;
    float u=a+(period==0?.775:.73);
    float t=h-(period==1?.057:.0);
    return skyTint(v,texture2D(world,vec2(fract(u),clamp(.5+t,.002,.998))).rgb,period);
  }`

export function createLights(scene,portrait,renderer,park,cardRenderer){
  const hemi=new T.HemisphereLight(),key=new T.DirectionalLight(),fill=new T.DirectionalLight()
  const sky=new T.Mesh(new T.SphereGeometry(650,48,24),new T.ShaderMaterial({
    uniforms:{world:{value:null},period:{value:0},gain:{value:1}},
    side:T.BackSide,depthTest:true,depthWrite:false,fog:false,
    vertexShader:`varying vec3 dir;
      void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
    uniform sampler2D world;
    uniform int period;
    uniform float gain;
    ${tintSky}
    void main(){
      vec3 v=normalize(dir);
      gl_FragColor=vec4(skyAt(world,v,period)*gain,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }))
  sky.renderOrder=10
  sky.visible=false
  scene.add(hemi,key,fill,key.target,fill.target,sky)
  const camera=key.shadow.camera
  key.shadow.mapSize.set(2048,2048)
  key.shadow.radius=2.4
  key.shadow.normalBias=.016
  key.shadow.bias=-.00018
  key.shadow.intensity=.94
  const origin=new T.Vector3()

  // Reflection probe: the visible panorama above, a dark ring of stands at
  // the horizon and the infield below. An analytic sun gives glossy helmets
  // a real highlight. Rebuilt only when the time of day changes.
  const probe=new T.Scene()
  const probeUniforms={world:{value:null},period:{value:0},zenith:{value:new T.Vector3()},horizon:{value:new T.Vector3()},
    ground:{value:new T.Vector3()},stands:{value:new T.Vector3()},sunDir:{value:new T.Vector3()},sun:{value:new T.Vector3()},hasSky:{value:0}}
  probe.add(new T.Mesh(new T.SphereGeometry(10,64,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:probeUniforms,
    vertexShader:`varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
      uniform sampler2D world; uniform int period; uniform float hasSky;
      uniform vec3 zenith,horizon,ground,stands,sunDir,sun;
      ${tintSky}
      void main(){
        vec3 v=normalize(dir);
        vec3 grad=mix(horizon,zenith,smoothstep(.0,.65,v.y));
        vec3 c=hasSky>.5?mix(grad,skyAt(world,v,period)*1.15,.72):grad;
        c=mix(c,stands,smoothstep(.2,.0,v.y)*(1.-smoothstep(-.02,-.09,v.y)));
        c=mix(c,ground,smoothstep(-.02,-.12,v.y));
        c+=sun*pow(max(dot(v,sunDir),0.),900.)+sun*.012*pow(max(dot(v,sunDir),0.),24.);
        // Banks of floodlights ring the bowl at night.
        if(period==2){
          float bank=smoothstep(.985,.998,cos(6.*atan(v.x,-v.z)))*smoothstep(.18,.26,v.y)*(1.-smoothstep(.34,.42,v.y));
          c+=vec3(9.,9.6,10.5)*bank;
        }
        if(period==3){
          float a=atan(v.x,-v.z);
          c+=vec3(8.6,8.8,9.)*smoothstep(.2,.9,cos(18.*a))*smoothstep(.27,.31,v.y)*(1.-smoothstep(.35,.39,v.y));
          // Pale shell under the lamps and the lattice above them.
          c=mix(c,vec3(.2,.19,.17),smoothstep(.02,.1,v.y)*(1.-smoothstep(.24,.28,v.y))*.8);
        }
        gl_FragColor=vec4(c,1.);
      }`
  })))
  const pmrem=new T.PMREMGenerator(renderer)
  let probeTarget=null
  function bakeProbe(){
    const next=pmrem.fromScene(probe,.012,.1,40)
    probeTarget?.dispose()
    probeTarget=next
    scene.environment=next.texture
  }

  // Portrait studio for the lineup card: warm key well to one side, cool sky
  // fill and a golden rim from behind. The room probe stays low, because it
  // lights every side of the face alike and washes the features out.
  const studioKey=new T.DirectionalLight(0xffe1be,1.8)
  studioKey.position.set(-1.9,1.2,1)
  const studioFill=new T.HemisphereLight(0x9cc0ee,0x6d5a52,.75)
  const studioRim=new T.DirectionalLight(0xffcc82,3.4)
  studioRim.position.set(1.3,.9,-1.2)
  const studioKick=new T.DirectionalLight(0xb8d7ff,1.6)
  studioKick.position.set(-1.4,.4,-1)
  portrait.add(studioKey,studioFill,studioRim,studioKick)
  if(cardRenderer){
    const cardProbe=new T.PMREMGenerator(cardRenderer)
    const room=new RoomEnvironment()
    portrait.environment=cardProbe.fromScene(room,.04).texture
    portrait.environmentIntensity=.25
    room.dispose?.()
    cardProbe.dispose()
  }

  let previous,request=0,cachedTime,onStage=false
  const loader=new T.TextureLoader()
  function setTime(time){
    if(time===cachedTime)return
    cachedTime=time
    const cfg=times[time]||times.day
    const {air,fog,env}=cfg
    const period=Math.max(0,order.indexOf(time))
    scene.background=new T.Color(air)
    scene.fog=new T.Fog(...fog)
    hemi.color.set(cfg.hemi[0]);hemi.groundColor.set(cfg.hemi[1]);hemi.intensity=cfg.hemi[2]
    key.color.set(cfg.key[0]);key.intensity=cfg.key[1];origin.fromArray(cfg.key,2)
    fill.color.set(cfg.fill[0]);fill.intensity=cfg.fill[1];fill.position.fromArray(cfg.fill,2)
    onStage=false
    renderer.toneMappingExposure=cfg.exposure
    playerLook.rimColor.value.set(cfg.rim[0]).multiplyScalar(cfg.rim[1])
    park.userData.setTime?.(time)
    scene.environmentIntensity=env
    sky.material.uniforms.gain.value=cfg.sky
    probeUniforms.period.value=period
    probeUniforms.zenith.value.fromArray(cfg.zenith)
    probeUniforms.horizon.value.fromArray(cfg.horizon)
    probeUniforms.ground.value.fromArray(cfg.ground)
    probeUniforms.stands.value.fromArray(cfg.stands)
    probeUniforms.sun.value.fromArray(cfg.sun)
    probeUniforms.sunDir.value.fromArray(cfg.key,2).normalize()
    probeUniforms.hasSky.value=0
    bakeProbe()
    const ticket=++request
    if(cfg.indoors){sky.visible=false;return}
    const url=new URL('./venue/'+time+'.webp',import.meta.url).href
    loader.load(url,tex=>{
      if(request!==ticket){tex.dispose();return}
      tex.colorSpace=T.SRGBColorSpace
      tex.wrapS=T.RepeatWrapping
      tex.minFilter=T.LinearFilter
      tex.generateMipmaps=false
      tex.anisotropy=renderer.capabilities.getMaxAnisotropy()
      sky.material.uniforms.world.value=tex
      sky.material.uniforms.period.value=period
      sky.visible=true
      probeUniforms.world.value=tex
      probeUniforms.hasSky.value=1
      bakeProbe()
      previous?.dispose()
      previous=tex
    },undefined,()=>{if(request===ticket)sky.visible=false})
  }
  function setQuality(high){
    renderer.shadowMap.enabled=high
    key.castShadow=high
    key.shadow.needsUpdate=true
  }
  function follow(cam,mode,target){
    sky.position.copy(cam.position)

    // Anchor shadows to a texel and avoid moving the whole stadium's projection every frame.
    const plate=mode==='plate'||mode==='mound'
    const wide=mode==='lobby'||mode==='overview'
    const close=mode==='strikeout'||mode==='delivery'||mode==='entrance'
    // Teammates at the plate, and the winners in line.
    const team=mode==='homerTrot'||mode==='welcome'
    const extent=close?6:team?11:plate?13:wide?86:35
    const x=wide||plate?0:Math.round(target.x/2)*2
    const z=wide?-37:plate?-9:Math.round(target.z/2)*2
    key.target.position.set(x,0,z)
    key.position.copy(origin).add(key.target.position)
    fill.target.position.copy(key.target.position)
    // A soft key travels with the lens during a walk-up, so the outfit reads
    // even when the sun is behind the player. Same lamp, no shader rebuild.
    if(close||team){
      onStage=true
      fill.color.set(0xfff1de);fill.intensity=team?.95:mode==='entrance'?1.75:.85
      fill.target.position.copy(target)
      fill.position.set(cam.position.x+.4*(cam.position.z-target.z),cam.position.y+2.1,cam.position.z-.4*(cam.position.x-target.x))
    }else if(onStage){
      const {fill:[color,power,...at]}=times[cachedTime]||times.day
      onStage=false
      fill.color.set(color);fill.intensity=power;fill.position.fromArray(at)
    }
    if(camera.right!==extent){
      Object.assign(camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.1,far:205})
      camera.updateProjectionMatrix()
      key.shadow.normalBias=wide?.05:close?.006:plate||team?.015:.024
      key.shadow.radius=wide?1.4:1.2
    }
  }
  return {setTime,setQuality,follow}
}
