import * as T from 'three'
import {grade} from './broadcast.js?v=sport51'

// A second lens on the same scene, drawn into a corner of the same canvas.
// It has a texture of its own, so that it can be drawn less often than the
// picture around it. Shadows and matrices are the ones of the main picture.
export function createInset(renderer) {
  const camera=new T.PerspectiveCamera(30,1,.12,900)
  const post=new T.Scene(),screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const hdr=renderer.extensions.has('EXT_color_buffer_float'),samples=Math.min(4,renderer.capabilities.maxSamples)
  const kept=[new T.Vector4(),new T.Vector4()]
  const shape={alpha:{value:1},size:{value:new T.Vector2()},radius:{value:0}}
  const make=high=>{
    // The materials are compiled for whatever the main picture is drawn to: a
    // linear buffer in high quality, the canvas with its tone curve in lite.
    // The same kind here costs no second set of shaders in the middle of a play.
    const target=new T.WebGLRenderTarget(1,1,{type:high&&hdr?T.HalfFloatType:T.UnsignedByteType,samples,
      colorSpace:high?T.NoColorSpace:T.SRGBColorSpace})
    // Named, or the smooth copy and the texture get formats that do not match
    // and the picture stays black.
    if(!high){target.isXRRenderTarget=true;target.texture.internalFormat='RGBA8'}
    const material=new T.ShaderMaterial({
      uniforms:{picture:{value:target.texture},...shape},depthWrite:false,depthTest:false,transparent:true,toneMapped:high,
      vertexShader:'varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader:`
        varying vec2 st;
        uniform sampler2D picture;
        uniform float alpha,radius;
        uniform vec2 size;
        ${grade}
        void main(){
          vec3 rgb=texture2D(picture,st).rgb;
          ${high?'rgb=broadcastGrade(rgb);':''}
          // Round at the bottom only. The name is on top.
          vec2 p=abs((st-.5)*size)-size*.5+radius;
          float out_=st.y<.5?length(max(p,0.))-radius:-1.;
          gl_FragColor=vec4(rgb,alpha*(1.-smoothstep(-.7,.7,out_)));
          ${high?'#include <tonemapping_fragment>\n#include <colorspace_fragment>':''}
        }`})
    return {target,mesh:new T.Mesh(new T.PlaneGeometry(2,2),material)}
  }
  const kinds={}
  return {
    camera,
    // rect in CSS pixels from the top left of a canvas `height` tall. paint:
    // draw the scene again, or show the last picture once more.
    draw(scene,rect,{height,alpha=1,radius=0,high,size=1,paint=true}) {
      const kind=kinds[high]??=make(high),{target,mesh}=kind,ratio=renderer.getPixelRatio()
      const before={target:renderer.getRenderTarget(),clear:renderer.autoClear,shadows:renderer.shadowMap.autoUpdate,
        matrices:scene.matrixWorldAutoUpdate,scissor:renderer.getScissorTest()}
      renderer.getViewport(kept[0]);renderer.getScissor(kept[1])
      try{
        if(paint||kind.fresh!==true) {
          target.setSize(Math.max(2,Math.round(rect.w*ratio*size)),Math.max(2,Math.round(rect.h*ratio*size)))
          renderer.shadowMap.autoUpdate=false
          scene.matrixWorldAutoUpdate=false
          renderer.autoClear=true
          renderer.setRenderTarget(target)
          renderer.render(scene,camera)
          kind.fresh=true
        }
        shape.alpha.value=alpha;shape.radius.value=radius;shape.size.value.set(rect.w,rect.h)
        renderer.setRenderTarget(null)
        renderer.autoClear=false
        const y=height-rect.y-rect.h
        renderer.setViewport(rect.x,y,rect.w,rect.h)
        renderer.setScissor(rect.x,y,rect.w,rect.h)
        renderer.setScissorTest(true)
        post.clear();post.add(mesh)
        renderer.render(post,screen)
      }finally{
        renderer.setRenderTarget(before.target)
        renderer.setViewport(kept[0]);renderer.setScissor(kept[1]);renderer.setScissorTest(before.scissor)
        renderer.autoClear=before.clear
        renderer.shadowMap.autoUpdate=before.shadows
        scene.matrixWorldAutoUpdate=before.matrices
      }
    },
  }
}
