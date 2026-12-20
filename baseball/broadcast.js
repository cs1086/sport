import * as T from 'three'

// One linear-light pass. Keep the ball lane, mound and batter in focus and
// soften the distant terraces, including the high frequency crowd sprites.
export function createBroadcast(renderer) {
  const post=new T.Scene()
  const screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const pixel=new T.Vector2()
  const size=new T.Vector2()
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1),
    type:hdr?T.HalfFloatType:T.UnsignedByteType,
    samples:Math.min(4,renderer.capabilities.maxSamples),
  })
  const uniforms={
    colorFrame:{value:target.texture}, depthFrame:{value:target.depthTexture},
    pixel:{value:pixel}, nearFar:{value:new T.Vector2()},
    focusRange:{value:new T.Vector2()}, opticalScale:{value:1},
  }
  const material=new T.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader:`
      varying vec2 st;
      uniform vec2 nearFar, pixel, focusRange;
      uniform float opticalScale;
      uniform sampler2D colorFrame, depthFrame;
      float depthAt(vec2 uv){
        float z=texture2D(depthFrame,uv).r;
        return nearFar.x*nearFar.y/mix(nearFar.y,nearFar.x,z);
      }
      void main(){
        float z=depthAt(st);
        vec3 rgb=texture2D(colorFrame,st).rgb;
        float blur=smoothstep(focusRange.x,focusRange.y,z);
        if(blur>.015){
          // Filter only pixels behind the focus plane: no halos around bats.
          vec2 r=pixel*opticalScale*(.4+blur*2.45);
          vec3 sum=rgb;
          float count=1.;
          vec2 v=vec2(1.,0.);
          for(int i=0;i<12;i++){
            v=mat2(-.737,.676,-.676,-.737)*v;
            vec2 uv=st+r*v*sqrt((float(i)+.5)/12.);
            float w=smoothstep(focusRange.x*.82,focusRange.x,depthAt(uv));
            sum+=w*texture2D(colorFrame,uv).rgb;
            count+=w;
          }
          rgb=mix(rgb,sum/count,min(blur*2.,1.));
        }else if(z<25.){
          // Short-range contact occlusion where the uniform meets pads,
          // the arms cross the body or a cleat touches the dirt.
          vec2 r=pixel*opticalScale*clamp(27./z,2.,9.);
          float shade=0.;
          vec2 v=vec2(.9239,.3827);
          for(int i=0;i<8;i++){
            float d=z-depthAt(st+r*v);
            shade+=smoothstep(.005,.05,d)*(1.-smoothstep(.078,.28,d));
            v=mat2(.707,.707,-.707,.707)*v;
          }
          rgb*=1.-.054*shade;
        }
        float luma=dot(rgb,vec3(.2126,.7152,.0722));
        // A soft shoulder protects the white uniforms in full sun.
        rgb=mix(vec3(luma),rgb,1.075);
        rgb=max(vec3(0.),rgb*1.07-.009);
        rgb=rgb*mix(vec3(.88,.96,1.065),vec3(1.025,1.,.972),smoothstep(.05,.5,luma));
        rgb=rgb/(1.+.42*max(vec3(0.),rgb-.66));
        rgb*=1.-.16*smoothstep(.14,.5,dot(st-.5,st-.5));
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }
    `
  })
  post.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  return (scene,camera,mode,high)=>{
    if(!high||mode==='lobby'||mode==='overview'){
      if(target.width>1)target.setSize(1,1)
      renderer.render(scene,camera)
      return
    }
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x,size.y)
    pixel.set(1/size.x,1/size.y)
    uniforms.opticalScale.value=Math.max(.75,size.y/835)
    uniforms.nearFar.value.set(camera.near,camera.far)
    if(mode==='mound')uniforms.focusRange.value.set(48,72)
    else if(mode==='plate')uniforms.focusRange.value.set(62,206)
    else if(mode==='strikeout'||mode==='delivery')uniforms.focusRange.value.set(6.4,19)
    else uniforms.focusRange.value.set(52,141)
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(post,screen)
  }
}
