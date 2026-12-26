import * as T from 'three'

// Gentle broadcast grade in linear light: cool shadows, warm mids and a touch
// of saturation. The runner's window wears it as well.
export const grade=`
  vec3 broadcastGrade(vec3 rgb){
    float luma=dot(rgb,vec3(.2126,.7152,.0722));
    rgb=mix(vec3(luma),rgb,1.06);
    return rgb*mix(vec3(.94,.98,1.05),vec3(1.02,1.,.975),smoothstep(.02,.4,luma));
  }`

// One linear-light pass ending in the renderer's tone curve. Keep the ball
// lane, mound and batter in focus and soften the distant terraces, including
// the high frequency crowd sprites. In-focus pixels get a clamped sharpen.
export function createBroadcast(renderer) {
  const post=new T.Scene()
  const screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const pixel=new T.Vector2()
  const size=new T.Vector2()
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const maxSamples=Math.min(4,renderer.capabilities.maxSamples)
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1),
    type:hdr?T.HalfFloatType:T.UnsignedByteType,
    samples:maxSamples,
  })
  const uniforms={
    colorFrame:{value:target.texture}, depthFrame:{value:target.depthTexture},
    pixel:{value:pixel}, nearFar:{value:new T.Vector2()},
    focusRange:{value:new T.Vector2()}, opticalScale:{value:1}, sharpen:{value:.5},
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
      uniform float opticalScale, sharpen;
      uniform sampler2D colorFrame, depthFrame;
      ${grade}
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
        }else{
          // Contrast-adaptive sharpen after the MSAA resolve, clamped so
          // chalk lines and jersey numbers never ring.
          vec3 n=texture2D(colorFrame,st+vec2(0.,pixel.y)).rgb;
          vec3 s=texture2D(colorFrame,st-vec2(0.,pixel.y)).rgb;
          vec3 e=texture2D(colorFrame,st+vec2(pixel.x,0.)).rgb;
          vec3 w=texture2D(colorFrame,st-vec2(pixel.x,0.)).rgb;
          vec3 lo=min(rgb,min(min(n,s),min(e,w))), hi=max(rgb,max(max(n,s),max(e,w)));
          float amp=sqrt(clamp(min(dot(lo,vec3(.33)),2.-dot(hi,vec3(.33)))/max(dot(hi,vec3(.33)),1e-3),0.,1.));
          vec3 detail=rgb-(n+s+e+w)*.25;
          // Ease the sharpening out where the depth of field starts.
          rgb+=clamp(detail*sharpen*amp*1.6,-.11*rgb,.16*rgb)*(1.-blur/.015);
          if(z<25.){
            // Short-range contact occlusion where the uniform meets pads,
            // the arms cross the body or a cleat touches the dirt. Opposite
            // samples cancel the slope of a surface and the threshold clears
            // the millimetre step of a ground decal, so open turf stays clean.
            vec2 r=pixel*opticalScale*clamp(27./z,2.,9.);
            float shade=0.;
            vec2 v=vec2(.9239,.3827);
            for(int i=0;i<4;i++){
              float d=z-.5*(depthAt(st+r*v)+depthAt(st-r*v));
              shade+=smoothstep(.016,.045,d)*(1.-smoothstep(.07,.2,d));
              v=mat2(.707,.707,-.707,.707)*v;
            }
            rgb*=1.-.11*shade*(1.-smoothstep(15.,25.,z));
          }
        }
        // The grade and a soft vignette. The tone curve follows.
        rgb=broadcastGrade(rgb);
        rgb*=1.-.15*smoothstep(.14,.52,dot(st-.5,st-.5));
        gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  post.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  return (scene,camera,mode,high)=>{
    if(!high){
      if(target.width>1)target.setSize(1,1)
      renderer.render(scene,camera)
      return
    }
    renderer.getDrawingBufferSize(size)
    // Supersampled Retina buffers need less MSAA for the same edge quality.
    const samples=renderer.getPixelRatio()>=1.5?Math.min(2,maxSamples):maxSamples
    if(target.samples!==samples){target.samples=samples;target.dispose()}
    target.setSize(size.x,size.y)
    pixel.set(1/size.x,1/size.y)
    uniforms.opticalScale.value=Math.max(.75,size.y/835)
    uniforms.sharpen.value=renderer.getPixelRatio()>=1.5?.32:.55
    uniforms.nearFar.value.set(camera.near,camera.far)
    if(mode==='mound')uniforms.focusRange.value.set(48,72)
    else if(mode==='plate')uniforms.focusRange.value.set(62,206)
    else if(mode==='strikeout'||mode==='delivery')uniforms.focusRange.value.set(6.4,19)
    else if(mode==='entrance')uniforms.focusRange.value.set(7.2,34)
    else if(mode==='homerTrot'||mode==='welcome')uniforms.focusRange.value.set(13,74)
    else if(mode==='lobby'||mode==='overview')uniforms.focusRange.value.set(2000,4000)
    else uniforms.focusRange.value.set(52,141)
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(post,screen)
  }
}
