import * as T from 'three'

// A single light-space pass follows the midpoint of both fighters. Render
// their actual posed geometry, excluding outlines, reflections and the floor.
export function studioLight(low) {
  const size=low?1024:2048
  const target=new T.WebGLRenderTarget(size,size,{
    depthTexture:new T.DepthTexture(size,size),
  })
  const camera=new T.OrthographicCamera(-3,3,2,-2,.5,18)
  const direction=new T.Vector3(-.46,.86,.68).normalize()
  const matrix=new T.Matrix4()
  const depth=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false})
  return {
    uniforms:{
      lightMapDepth:{value:target.depthTexture},
      lightMatrix:{value:matrix},
      keyDirection:{value:direction},
      shadowUnit:{value:1/size},
    },
    render(renderer,scene,root,x,gap,lift){
      const half=Math.max(1.82,gap*.5+1.5)
      camera.left=-half
      camera.right=half
      camera.top=Math.max(1.85,half*.65)
      camera.bottom=-camera.top
      camera.position.set(x,1.18+lift,0).addScaledVector(direction,9)
      camera.lookAt(x,1.18+lift,0)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      for(const mesh of root.children)mesh.getObjectByName('Ink contour').visible=false
      scene.overrideMaterial=depth
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      scene.overrideMaterial=null
      renderer.setRenderTarget(null)
      for(const mesh of root.children)mesh.getObjectByName('Ink contour').visible=true
    },
    dispose(){target.dispose();depth.dispose()}
  }
}

export const finishTypes={flat:0,skin:1,hair:2,cloth:3,leather:4,metal:5}

// The coordinates for the weave and hair are attached to the undeformed
// surface. They move with the skeleton during kicks, hit-stop and knockdown.
export function fighterSurface(lighting) {
  return new T.ShaderMaterial({
    vertexColors:true,
    uniforms:{
      ...lighting,flash:{value:0},spark:{value:new T.Color()},
      source:{value:new T.Vector3()},burst:{value:new T.Color(0)},
    },
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec2 surface;
      attribute float finishType;
      uniform mat4 lightMatrix;
      uniform vec3 source;
      varying vec3 tint,normalV,toLight,eye,local;
      varying vec3 shadowPoint;
      varying vec2 param;
      varying float kind,gloss;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 world=modelMatrix*vec4(transformed,1.);
        vec4 pos=viewMatrix*world;
        vec3 n=normalize(mat3(modelMatrix)*objectNormal);
        shadowPoint=(lightMatrix*vec4(world.xyz+n*.003,1.)).xyz*.5+.5;
        normalV=n;
        tint=color;
        eye=cameraPosition-world.xyz;
        toLight=source-world.xyz;
        local=position;
        param=uv;
        kind=finishType;
        gloss=surface.y;
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:`
      varying vec3 tint,normalV,toLight,eye,local;
      varying vec3 shadowPoint;
      varying vec2 param;
      varying float kind,gloss;
      uniform sampler2D lightMapDepth;
      uniform vec3 keyDirection,burst,spark;
      uniform float flash,shadowUnit;
      float visibility(float nl) {
        if(any(greaterThan(abs(shadowPoint.xy-.5),vec2(.497))))return 1.;
        float bias=.00023+.00028*(1.-max(nl,0.));
        float amount=0.;
        vec2 tap=vec2(.9,.43);
        for(int i=0;i<12;i++){
          float radius=sqrt((float(i)+.4)/12.);
          float depth=texture2D(lightMapDepth,shadowPoint.xy+tap*(3.25*shadowUnit*radius)).r;
          amount+=smoothstep(-.00014,.00008,depth-shadowPoint.z+bias);
          tap=mat2(-.737,.676,-.676,-.737)*tap;
        }
        return amount/12.;
      }
      float stripe(float at){
        float cover=fwidth(at);
        return cos(at)*(1.-smoothstep(1.25,3.8,cover));
      }
      void main(){
        vec3 n=normalize(normalV);
        vec3 v=normalize(eye);
        vec3 key=keyDirection;
        float nl=dot(n,key);
        float vis=visibility(nl);
        if(kind<1.5)vis=mix(.44,1.,vis);
        float nv=max(dot(n,v),0.);
        float nh=max(dot(n,normalize(v+key)),0.);
        float fresnel=pow(1.-min(nv,1.),3.);
        float soft=smoothstep(-.52,1.,nl);
        float accent=smoothstep(-.16,.16,nl);
        float lambert=(.53*soft+.21*accent+.26*max(nl,0.))*vis;
        vec3 warm=vec3(1.07,.962,.886);
        vec3 cool=vec3(.29,.68,1.);
        vec3 rose=vec3(1.,.364,.216);
        vec3 sky=mix(vec3(.106,.074,.157),vec3(.34,.377,.56),clamp(.55+.47*n.y,0.,1.));
        float left=dot(n,normalize(vec3(-.95,.46,-.47)));
        float right=dot(n,normalize(vec3(.89,.59,-.29)));
        vec3 back=cool*pow(max(left,0.),3.)+rose*pow(max(right,0.),3.);
        vec3 albedo=tint;
        vec3 reflected=mix(vec3(.72,.61,.82),warm,vis);
        float sheen=.025;
        float spec=0.;
        float fiber=stripe(local.y*846.+sin(local.x*186.)*1.65)
          *stripe((local.x+local.z)*765.+local.y*208.);
        float strands=stripe(param.x*113.+param.y*2.4)+.7*stripe(param.x*232.+param.y*5.);
        if(kind<.5){
          sky+=vec3(.19);
          spec=gloss*pow(nh,41.);
        }else if(kind<1.5){
          // Red light scatters further under the skin than blue.
          float edge=1.-abs(2.*lambert-1.);
          sky*=vec3(1.,.86,.81);
          sky+=vec3(.106,.029,.013)*(edge+.52*(1.-vis));
          spec=.086*pow(nh,18.)+.104*pow(nh,66.);
          sheen=.047;
        }else if(kind<2.5){
          albedo*=1.+strands*.072;
          float streak=pow(max(0.,1.-abs(n.y-.53)),9.)*(.74+.24*strands);
          spec=(.19*pow(nh,14.)+.38*streak)*(.5+gloss*4.);
          reflected=mix(cool,normalize(albedo+vec3(.025)),.52);
          sheen=.13;
        }else if(kind<3.5){
          albedo*=.96+fiber*.097;
          spec=gloss*(.6*pow(nh,9.)+.42*pow(nh,21.));
          sheen=.046;
        }else if(kind<4.5){
          spec=gloss*(.96*pow(nh,12.)+2.18*pow(nh,64.));
          sheen=.123;
        }else{
          vec3 r=reflect(-v,n);
          vec3 env=mix(vec3(.18,.17,.27),vec3(.84,.94,1.23),smoothstep(-.05,.09,r.y));
          albedo*=env*.85+vec3(.34);
          reflected=mix(warm,albedo,.49);
          spec=gloss*(.9*pow(nh,12.)+4.8*pow(nh,89.)+1.45*smoothstep(.88,.96,cos(r.y*11.)));
          sheen=.32;
        }
        vec3 rgb=albedo*(sky*(.71+.29*vis)+warm*(1.12*lambert)+back*.73);
        rgb+=spec*reflected*(.14+.86*vis);
        rgb+=back*(sheen*1.22+.6*fresnel)+cool*sheen*.18*fresnel;
        // Narrow reflected strip from the stadium lamps silhouettes dark
        // hair, jacket folds and the planes of the face.
        float fringe=1.-smoothstep(.0,.36,nv);
        rgb+=fringe*(cool*max(left,0.)+rose*max(right,0.))*.39;
        rgb+=burst*max(0.,dot(normalize(toLight),n))*(.07+.33*tint)/(.55+dot(toLight,toLight));
        // Soft roll-off keeps seams visible on white shirts and bright metal.
        rgb=rgb/(1.+.71*max(vec3(0.),rgb-.71));
        rgb=mix(rgb,spark,flash);
        gl_FragColor=vec4(rgb,1.);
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
