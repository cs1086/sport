import * as T from 'three'

// A single light-space pass follows the midpoint of both fighters. Render
// their actual posed geometry, excluding outlines, reflections and the floor.
// The frustum hugs both bodies and snaps to whole texels so soft shadow
// edges stay still while the camera tracks the fight.
export function studioLight(low) {
  const size=low?1024:2048
  const target=new T.WebGLRenderTarget(size,size,{
    depthTexture:new T.DepthTexture(size,size),
  })
  const camera=new T.OrthographicCamera(-3,3,2,-2,.5,18)
  const direction=new T.Vector3(-.46,.86,.68).normalize()
  const right=new T.Vector3().crossVectors(T.Object3D.DEFAULT_UP,direction).normalize()
  const up=new T.Vector3().crossVectors(direction,right)
  const center=new T.Vector3()
  const matrix=new T.Matrix4()
  const depth=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false})
  const outlines=[]
  return {
    uniforms:{
      lightMapDepth:{value:target.depthTexture},
      lightMatrix:{value:matrix},
      keyDirection:{value:direction},
      shadowUnit:{value:1/size},
    },
    render(renderer,scene,root,x,gap,lift){
      const half=Math.max(1.62,gap*.5+1.28)
      camera.left=-half
      camera.right=half
      camera.top=Math.max(1.72,half*.62)
      camera.bottom=-camera.top
      // Quantise the centre along both light-space axes.
      const texel=2*half/size
      center.set(x,1.16+lift,0)
      const u=Math.round(center.dot(right)/texel)*texel-center.dot(right)
      const v=Math.round(center.dot(up)/texel)*texel-center.dot(up)
      center.addScaledVector(right,u).addScaledVector(up,v)
      camera.position.copy(center).addScaledVector(direction,9)
      camera.lookAt(center)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      outlines.length=0
      for(const mesh of root.children)if(mesh.userData.outline)outlines.push(mesh.userData.outline)
      for(const line of outlines)line.visible=false
      scene.overrideMaterial=depth
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      scene.overrideMaterial=null
      renderer.setRenderTarget(null)
      for(const line of outlines)line.visible=true
    },
    dispose(){target.dispose();depth.dispose()}
  }
}

export const finishTypes={flat:0,skin:1,hair:2,cloth:3,leather:4,metal:5,eye:6,lip:7}

// Shared filmic curve: the fitted ACES RRT/ODT used by three.js, applied in
// the fighters' own shaders so the screen, reflection and contact passes all
// receive identical display values.
export const filmic=`
  vec3 filmicCurve(vec3 color,float exposure){
    const mat3 inputMat=mat3(vec3(.59719,.076,.0284),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));
    const mat3 outputMat=mat3(vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));
    color=inputMat*(color*exposure/.6);
    vec3 a=color*(color+.0245786)-.000090537;
    vec3 b=color*(.983729*color+.432951)+.238081;
    return clamp(outputMat*(a/b),0.,1.);
  }`

// The coordinates for the weave and hair are attached to the undeformed
// surface. They move with the skeleton during kicks, hit-stop and knockdown.
// Lighting matches the rooftop plate: a warm three-quarter key, a cool sky
// and wet-floor fill about a third as bright, a peach moon rim from behind
// the fighters, cyan city neon on the right and the red lantern on the left.
export function fighterSurface(lighting) {
  return new T.ShaderMaterial({
    vertexColors:true,
    uniforms:{
      ...lighting,flash:{value:0},spark:{value:new T.Color()},
      source:{value:new T.Vector3()},burst:{value:new T.Color(0)},
      glowSource:{value:new T.Vector3()},glow:{value:new T.Color(0)},
    },
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec2 surface;
      attribute float finishType;
      attribute vec3 strand;
      uniform mat4 lightMatrix;
      uniform vec3 source,glowSource;
      varying vec3 tint,normalV,toLight,toGlow,eye,local,strandV;
      varying vec3 shadowPoint;
      varying vec2 param;
      varying float kind,gloss;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec3 fibre=strand;
        #ifdef USE_SKINNING
          fibre=(skinMatrix*vec4(strand,0.)).xyz;
        #endif
        vec4 world=modelMatrix*vec4(transformed,1.);
        vec4 pos=viewMatrix*world;
        vec3 n=normalize(mat3(modelMatrix)*objectNormal);
        shadowPoint=(lightMatrix*vec4(world.xyz+n*.003,1.)).xyz*.5+.5;
        normalV=n;
        strandV=mat3(modelMatrix)*fibre;
        tint=color;
        eye=cameraPosition-world.xyz;
        toLight=source-world.xyz;
        toGlow=glowSource-world.xyz;
        local=position;
        param=uv;
        kind=finishType;
        gloss=surface.y;
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:`
      varying vec3 tint,normalV,toLight,toGlow,eye,local,strandV;
      varying vec3 shadowPoint;
      varying vec2 param;
      varying float kind,gloss;
      uniform sampler2D lightMapDepth;
      uniform vec3 keyDirection,burst,spark,glow;
      uniform float flash,shadowUnit;
      ${filmic}
      // Rotate the Vogel disc per pixel; supersampling resolves the noise
      // into a smooth penumbra instead of twelve stepped copies.
      float visibility(float nl) {
        if(any(greaterThan(abs(shadowPoint.xy-.5),vec2(.497))))return 1.;
        float bias=.00021+.00034*(1.-max(nl,0.));
        float amount=0.;
        float spin=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        vec2 tap=vec2(cos(spin),sin(spin));
        for(int i=0;i<12;i++){
          float radius=sqrt((float(i)+.5)/12.);
          float depth=texture2D(lightMapDepth,shadowPoint.xy+tap*(3.4*shadowUnit*radius)).r;
          amount+=smoothstep(-.00014,.00008,depth-shadowPoint.z+bias);
          tap=mat2(-.737,.676,-.676,-.737)*tap;
        }
        return amount/12.;
      }
      float stripe(float at){
        float cover=fwidth(at);
        return cos(at)*(1.-smoothstep(1.25,3.8,cover));
      }
      float hash(vec3 p){
        return fract(sin(dot(floor(p),vec3(12.9898,78.233,37.719)))*43758.5453);
      }
      // Stylised night sky for chrome and buckles: violet zenith, warm
      // city band at the horizon, the moon behind and a dark wet floor.
      vec3 skyline(vec3 r){
        vec3 c=mix(vec3(.11,.1,.2),vec3(.36,.3,.6),smoothstep(-.05,.7,r.y));
        c+=vec3(1.,.55,.32)*.85*exp(-pow((r.y-.05)*7.,2.));
        c+=vec3(1.,.78,.6)*2.6*pow(max(dot(r,normalize(vec3(-.38,.5,-.78))),0.),60.);
        c+=vec3(.2,.85,1.)*.7*pow(max(dot(r,normalize(vec3(.86,.18,-.46))),0.),8.);
        return mix(vec3(.05,.05,.1)+vec3(.18,.12,.22)*exp(-pow((r.y+.08)*6.,2.)),c,smoothstep(-.12,.02,r.y));
      }
      void main(){
        vec3 n=normalize(normalV);
        vec3 v=normalize(eye);
        vec3 key=keyDirection;
        float nl=dot(n,key);
        float vis=visibility(nl);
        bool skin=kind>.5&&kind<1.5;
        bool lip=kind>6.5;
        bool eyeball=kind>5.5&&kind<6.5;
        if(kind<1.5||lip||eyeball)vis=mix(.46,1.,vis);
        float nv=max(dot(n,v),0.);
        vec3 h=normalize(v+key);
        float nh=max(dot(n,h),0.);
        float edge=1.-nv;
        float fresnel=edge*edge*edge;
        float soft=smoothstep(-.52,1.,nl);
        float accent=smoothstep(-.16,.16,nl);
        float lambert=(.53*soft+.21*accent+.26*max(nl,0.))*vis;
        vec3 warm=vec3(1.1,.95,.8);
        vec3 moon=vec3(1.,.69,.52);
        vec3 city=vec3(.27,.78,1.);
        vec3 lantern=vec3(1.,.27,.15);
        vec3 moonDir=normalize(vec3(-.38,.55,-.74));
        vec3 cityDir=normalize(vec3(.86,.22,-.46));
        vec3 lanternDir=normalize(vec3(-.95,.18,.24));
        // Cool sky from above, violet bounce from the wet tiles below.
        vec3 sky=mix(vec3(.105,.082,.175),vec3(.31,.34,.53),clamp(.55+.47*n.y,0.,1.));
        float m=max(dot(n,moonDir),0.),c=max(dot(n,cityDir),0.),l=max(dot(n,lanternDir),0.);
        vec3 back=moon*m*m*.9+city*c*c*.75+lantern*l*l*l*.4;
        vec3 albedo=tint;
        vec3 reflected=mix(vec3(.7,.6,.84),warm,vis);
        float sheen=.025;
        float rimGain=1.;
        vec3 spec=vec3(0.);
        vec3 extra=vec3(0.);
        float fiber=stripe(local.y*846.+sin(local.x*186.)*1.65)
          *stripe((local.x+local.z)*765.+local.y*208.);
        float strands=stripe(param.x*113.+param.y*2.4)+.7*stripe(param.x*232.+param.y*5.);
        if(kind<.5){
          sky+=vec3(.19);
          spec=vec3(gloss*pow(nh,41.));
        }else if(skin||lip){
          // Pre-integrated scattering: a rose-peach band at the terminator
          // and in the cast shadow edge, never a grey-blue pallor.
          float pore=hash(local*1100.);
          float band=exp(-nl*nl*4.6)*(.5+.5*smoothstep(-.5,.4,nl));
          extra+=albedo*vec3(.25,.075,.04)*(band+.4*(1.-vis)*smoothstep(-.2,.5,nl));
          // Wrap the sky fill so cheek planes facing down do not band.
          sky=mix(sky,vec3(.25,.25,.39),.38)*vec3(1.,.87,.82);
          float rough=.5+(pore-.5)*.18;
          spec=vec3(.05*pow(nh,14.+20.*(1.-rough))+.085*pow(nh,62.)*(.7+.6*pore));
          if(lip)spec+=vec3(.34*pow(nh,46.)+.12*pow(nh,12.));
          sheen=.04;
          rimGain=.8;
        }else if(eyeball){
          sky+=vec3(.25);
          lambert=mix(.62,1.,lambert);
          spec=vec3(.45*pow(nh,90.));
          rimGain=.15;
        }else if(kind<2.5){
          // Dual-lobe Kajiya-Kay along the actual strand direction: a crisp
          // white ring and a broader tinted lobe shifted towards the root.
          albedo*=1.+strands*.05;
          vec3 t=normalize(strandV+n*1e-4);
          vec3 t1=normalize(t+n*.08),t2=normalize(t-n*.16);
          float th1=dot(t1,h),th2=dot(t2,h);
          float s1=sqrt(max(0.,1.-th1*th1)),s2=sqrt(max(0.,1.-th2*th2));
          float shimmer=.86+.14*strands;
          spec=(mix(vec3(1.),albedo*2.+.08,.3)*(.2*pow(s1,140.)+.05*pow(s1,26.))
            +(albedo*1.6+.03)*.16*pow(s2,34.))*shimmer*smoothstep(-.3,.4,nl)*(.6+gloss*6.);
          reflected=vec3(1.);
          sheen=.1;
          rimGain=1.35;
        }else if(kind<3.5){
          albedo*=.96+fiber*.097;
          spec=vec3(gloss*(.5*pow(nh,9.)+.36*pow(nh,21.)));
          // Woven cloth scatters light back along grazing angles.
          extra+=albedo*(.1+.9*lambert)*.22*edge*edge;
          sheen=.05;
          rimGain=.95;
        }else if(kind<4.5){
          float grain=hash(local*700.);
          spec=vec3(gloss*(.9*pow(nh,12.)+2.3*pow(nh,70.)*(.75+.5*grain)));
          sheen=.12;
          rimGain=1.1;
        }else{
          vec3 r=reflect(-v,n);
          vec3 env=skyline(r);
          albedo=albedo*(env*.95+vec3(.28));
          reflected=mix(warm,tint,.45);
          spec=vec3(gloss*(.9*pow(nh,12.)+4.8*pow(nh,89.)))+tint*env*.45*(.3+.7*fresnel);
          sheen=.3;
          rimGain=1.3;
        }
        vec3 rgb=albedo*(sky*(.71+.29*vis)+warm*(1.14*lambert)+back*.55)+extra;
        rgb+=spec*reflected*(.14+.86*vis);
        rgb+=back*(sheen*1.22+.55*fresnel);
        // Crisp rim band at the silhouette: warm moon on the left edges,
        // cyan neon on the right, so dark costumes read against the city.
        float band=smoothstep(.42,.94,edge);
        vec3 rims=moon*pow(m,1.4)+city*pow(c,1.4)*.85+lantern*pow(l,2.)*.35;
        rgb+=rims*band*rimGain*(.42+.35*max(albedo.r,max(albedo.g,albedo.b)));
        rgb+=burst*max(0.,dot(normalize(toLight),n))*(.07+.33*tint)/(.55+dot(toLight,toLight));
        rgb+=glow*(.2+.8*max(0.,dot(normalize(toGlow),n)))*(.05+.35*tint)/(.35+dot(toGlow,toGlow));
        // Impact flash: an additive rim-weighted bloom keeps the struck
        // fighter readable instead of bleaching the whole body.
        rgb+=spark*flash*(.08+1.3*fresnel+.7*band);
        rgb=mix(rgb,spark*.85,flash*.05);
        gl_FragColor=vec4(filmicCurve(rgb,1.16),1.);
        #include <colorspace_fragment>
      }`,
  })
}

// Short-range contact shading at knuckles, cuffs and overlapping clothing.
// Process only opaque fighter pixels, leaving the city and the floor clear.
export function contactPass(renderer,low){
  if(low||!renderer.extensions.has('EXT_color_buffer_float')){
    return {draw:(scene,camera)=>renderer.render(scene,camera),dispose(){}}
  }
  const size=new T.Vector2()
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1),type:T.HalfFloatType,
    samples:Math.min(renderer.capabilities.maxSamples,4)
  })
  const pass=new T.Scene()
  const lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const clip=new T.Vector2()
  const pixels=new T.Vector2()
  const material=new T.ShaderMaterial({
    uniforms:{image:{value:target.texture},depth:{value:target.depthTexture},
      clip:{value:clip},pixels:{value:pixels}},
    depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D image,depth;
      uniform vec2 clip,pixels;
      float linearDepth(vec2 p){
        return clip.x*clip.y/mix(clip.y,clip.x,texture2D(depth,p).r);
      }
      void main(){
        vec4 color=texture2D(image,st);
        if(color.a<.001)discard;
        color.rgb/=color.a;
        if(color.a>.97){
          float z=linearDepth(st);
          float blocked=0.;
          vec2 v=vec2(.864,.504);
          for(int i=0;i<16;i++){
            float span=.008+.048*(float(i)/15.);
            vec2 r=pixels*v*span;
            float a=z-linearDepth(st+r);
            float b=z-linearDepth(st-r);
            float weight=smoothstep(.1,1.3,(a+b)/span);
            blocked+=weight*(1.-smoothstep(.052,.22,max(abs(a),abs(b))));
            v=mat2(-.737,.676,-.676,-.737)*v;
          }
          color.rgb*=exp(-blocked*vec3(.071,.076,.058));
        }
        gl_FragColor=color;
        #include <colorspace_fragment>
        gl_FragColor.rgb*=color.a;
      }`
  })
  const screen=new T.PlaneGeometry(2,2)
  pass.add(new T.Mesh(screen,material))
  return {
    draw(scene,camera){
      renderer.getDrawingBufferSize(size)
      target.setSize(size.x,size.y)
      clip.set(camera.near,camera.far)
      const units=camera.projectionMatrix.elements[5]*.5/camera.position.z
      pixels.set(units/camera.aspect,units)
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      renderer.render(pass,lens)
    },
    dispose(){material.dispose();screen.dispose();target.dispose()}
  }
}
