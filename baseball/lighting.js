import * as T from 'three';

// All hues are specified in display sRGB. Shader math and light mixing stay linear.
const times={
  day:{
    key:[0xffebca,3.6, -61,62,23],hemi:[0xe3efff,0x998675,.93],edge:[0xd3edff,1.14,1,.64,-1.25],
    fog:[0xc1d4df,65,357],air:0xb9d9ec,env:.58
  },
  sunset:{
    key:[0xffb365,3.45,-51,26,-47],hemi:[0xffe7dc,0x997874,1.07],edge:[0xa7c3ff,.85,1,1,1],
    fog:[0xeba88c,85,333],air:0xf8ac76,env:.40
  },
  night:{
    key:[0xd3e6ff,2.46,38,66,36],hemi:[0x93b5f6,0x797a8b,.69],edge:[0xe5f4ff,1.52,-1,1,-1],
    fog:[0x18243f,70,277],air:0x101935,env:.26
  }
}
export function createLights(scene,portrait,renderer,park){
  const hemi=new T.HemisphereLight(),key=new T.DirectionalLight(),edge=new T.DirectionalLight()
  const sky=new T.Mesh(new T.SphereGeometry(650,40,20),new T.ShaderMaterial({
    uniforms:{world:{value:null},period:{value:0}},
    side:T.BackSide,depthTest:true,depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
    uniform sampler2D world;
    uniform int period;
    void main(){
      vec3 v=normalize(dir);
      float a=atan(v.x,-v.z)*0.15915494;
      float h=asin(v.y)*0.31830989;
      float u=a+(period==0?.775:.73);
      float t=h-(period==1?.057:.0);
      vec3 c=texture2D(world,vec2(fract(u),clamp(.5+t,.002,.998))).rgb;
      if(period==0){
        c*=vec3(.73,.94,1.16);
        c=mix(c,vec3(.48,.67,.93),.15*(1.-smoothstep(.0,.22,v.y)));
        c+=vec3(.00,.061,.14)*smoothstep(.02,.27,v.y);
      } else if(period==1){
        float halo=pow(max(0.,dot(normalize(vec3(-.73,.32,-.66)),v)),15.);
        c*=mix(vec3(1.44,.68,.46),vec3(.58,.51,.76),smoothstep(.15,.46,v.y));
        c+=halo*vec3(.68,.19,.025);
      } else {
        c*=vec3(.065,.112,.29);
        c+=vec3(.003,.009,.028);
      }
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }))
  sky.renderOrder=10
  sky.visible=false
  scene.add(hemi,key,edge,key.target,sky)
  const camera=key.shadow.camera
  key.shadow.mapSize.set(2048,2048)
  key.shadow.radius=1.2
  key.shadow.normalBias=.014
  key.shadow.bias=-.0001
  key.shadow.intensity=.87
  const origin=new T.Vector3()
  const fill=new T.HemisphereLight(0xfff8ef,0x9e8390,1.34)
  const studio=new T.DirectionalLight(0xffeddb,2.8)
  studio.position.set(-1,1,1.3)
  const kicker=new T.DirectionalLight(0xb8d7ff,3.4)
  kicker.position.set(1,1,-1)
  portrait.add(fill,studio,kicker)
  let environment,previous,request=0,cachedTime
  const loader=new T.TextureLoader()
  function setTime(time){
    if(time===cachedTime)return
    cachedTime=time
    const cfg=times[time]||times.day
    const {air,fog,env}=cfg
    scene.background=new T.Color(air)
    scene.fog=new T.Fog(...fog)
    hemi.color.set(cfg.hemi[0]);hemi.groundColor.set(cfg.hemi[1]);hemi.intensity=cfg.hemi[2]
    key.color.set(cfg.key[0]);key.intensity=cfg.key[1];origin.fromArray(cfg.key,2)
    edge.color.set(cfg.edge[0]);edge.intensity=cfg.edge[1];edge.position.fromArray(cfg.edge,2)
    park.userData.setTime?.(time)
    scene.environmentIntensity=env
    portrait.environmentIntensity=.72
    const ticket=++request
    const url=new URL('./venue/'+time+'.webp',import.meta.url).href
    loader.load(url,tex=>{
      if(request!==ticket){tex.dispose();return}
      tex.colorSpace=T.SRGBColorSpace
      tex.wrapS=T.RepeatWrapping
      tex.minFilter=T.LinearFilter
      tex.generateMipmaps=false
      sky.material.uniforms.world.value=tex
      sky.material.uniforms.period.value=['day','sunset','night'].indexOf(time)
      sky.visible=true
      previous?.dispose()
      previous=tex
      // Only prefilter a 512px version for the leather, helmet and chrome.
      const sample=document.createElement('canvas')
      sample.width=512;sample.height=256
      sample.getContext('2d').drawImage(tex.image,0,0,512,256)
      const map=new T.CanvasTexture(sample)
      map.mapping=T.EquirectangularReflectionMapping
      map.colorSpace=T.SRGBColorSpace
      environment?.dispose()
      scene.environment=portrait.environment=environment=map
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
    const close=mode==='strikeout'||mode==='delivery'
    const extent=close?6:plate?13:wide?86:35
    const x=wide||plate?0:Math.round(target.x/2)*2
    const z=wide?-37:plate?-9:Math.round(target.z/2)*2
    key.target.position.set(x,0,z)
    key.position.copy(origin).add(key.target.position)
    if(camera.right!==extent){
      Object.assign(camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.1,far:205})
      camera.updateProjectionMatrix()
      key.shadow.normalBias=wide?.052:close?.003:plate?.006:.022
    }
  }
  return {setTime,setQuality,follow}
}
