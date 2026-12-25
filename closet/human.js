// 真人模組：身體、臉、眼睛、頭髮的模型與材質。素材由 scripts/human 離線烘焙。
import * as T from 'three'
import { HAIR_COLORS, EYE_COLORS } from './wardrobe.js?v=7'
import { unpack, sparse } from './unpack.js?v=7'

const at = name => new URL('./human/' + name, import.meta.url).href
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// ---------- 讀取 ----------

const files = new Map(), images = new Map()
export const file = name => json(name)
const json = name => { if (!files.has(name)) files.set(name, fetch(at(name)).then(r => { if (!r.ok) throw Error(name + ' ' + r.status); return r.json() }).catch(e => { files.delete(name); throw e })); return files.get(name) }
export function texture(name, { srgb = true } = {}) {
  if (images.has(name)) return images.get(name)
  const map = new T.Texture()
  map.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
  map.flipY = false
  map.anisotropy = 8
  map.ready = typeof Image === 'undefined' ? Promise.resolve() : new Promise((done, fail) => {
    const image = new Image()
    image.onload = () => { map.image = image; map.needsUpdate = true; done() }
    image.onerror = () => { images.delete(name); fail(Error(name)) }
    image.src = at(name)
  })
  images.set(name, map)
  return map
}

const bodies = new Map()
// 讀好的素體：頂點資料給皮膚和衣服共用。
export function loadBody(g) {
  if (!bodies.has(g)) bodies.set(g, json(g + '.json').then(raw => {
    const s = raw.skin, n = s.position.n / 3, position = unpack(s.position), normal = Float32Array.from(unpack(s.normal), v => v / 127)
    const body = {
      g, count: n, scale: raw.scale, eye: raw.eye, mouth: raw.mouth, bones: raw.bones, position, normal, uv: unpack(s.uv), color: Float32Array.from(unpack(s.color), v => v / 255 * 1.4),
      face: unpack(s.face), mask: Float32Array.from(unpack(s.mask), v => v / 127), joints: unpack(s.joints), weights: unpack(s.weights), index: unpack(s.index),
      morph: Object.fromEntries(Object.entries(s.morph).map(([k, v]) => [k, sparse(v, n)])), raw,
    }
    // 臉部圖集男女各裁成一張。
    for (let i = 0; i < n; i++) body.face[i * 2] = body.face[i * 2] * 2 - (g === 'f' ? 1 : 0)
    return body
  }).catch(e => { bodies.delete(g); throw e }))
  return bodies.get(g)
}

// ---------- 材質 ----------

export const light = { rim: { value: new T.Color(.3, .3, .32) } }
// 貼圖裡臉頰和身體的平均色（線性），換膚色時先除掉再乘上目標膚色。
// 商城色票是卡通色，這裡換成同深淺的真人膚色。
export const FLESH = ['#efd3c3', '#e3b99f', '#d2a081', '#b67e5d', '#8a583e', '#593a2b']
const MEAN = { m: [.57, .359, .293], f: [.621, .394, .316] }
export const BODY = [.64, .665, .665]
export const skinTone = look => new T.Color(FLESH[look.s] ?? FLESH[1])

// 把 three 的直接光照換成皮膚用的：紅光散得比較遠，明暗交界變柔；反光分成鈍、銳兩層。
// r183 和 r187 的這段寫法不同，所以只認每一行的開頭。
export function skinLights() {
  let code = T.ShaderChunk.lights_physical_pars_fragment, hits = 0
  code = code.replace(/reflectedLight\.directSpecular \+= irradiance \* ([^;]+);/, (_, lobe) => { hits++; return `
    PhysicalMaterial oily = material; oily.roughness = max( material.roughness * .66, .3 );
    reflectedLight.directSpecular += irradiance * skinGloss * ( .72 * ${lobe} + .26 * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, oily ) );` })
  code = code.replace(/reflectedLight\.directDiffuse \+= irradiance \* ([^;]+);/, (_, lobe) => { hits++; return `
    vec3 skinNL = vec3( dot( mix( geometryNormal, skinSoft, .85 ), directLight.direction ), dot( mix( geometryNormal, skinSoft, .5 ), directLight.direction ), dot( mix( geometryNormal, skinSoft, .3 ), directLight.direction ) );
    reflectedLight.directDiffuse += clamp( ( skinNL + skinWrap ) / ( 1. + skinWrap ), 0., 1. ) * directLight.color * ${lobe};` })
  if (hits !== 2) console.error('three.js 的光照寫法改了，皮膚材質要更新')
  return 'vec3 skinSoft,skinWrap;float skinGloss;\n' + code
}

// photo 給電腦球員用：臉上貼每個人自己的照片。照片上的眼睛、鼻子、嘴和下巴各在第幾個
// 像素，對到臉上同一個位置。
export function skinMaterial(look, photo) {
  const g = look.g === 'f' ? 'f' : 'm', tone = photo ? new T.Color(photo.tone) : skinTone(look), hair = new T.Color(photo ? photo.hair : (HAIR_COLORS[look.c] ?? HAIR_COLORS[0])[1])
  // 皮膚材質同膚色、同髮色的人共用。
  const uniforms = { face: { value: texture(`face-${g}.webp`) }, tone: { value: tone }, faceMean: { value: new T.Vector3(...MEAN[g]) }, bodyMean: { value: new T.Vector3(...BODY) }, hairTint: { value: hair }, bare: { value: hairName(look) === BUZZ ? .035 : .008 }, bright: { value: (tone.r * .3 + tone.g * .59 + tone.b * .11) / .318 }, mgRim: light.rim, dark: { value: 1 - clamp((tone.r + tone.g + tone.b) / 3 / .55) } }
  if (photo) {
    const { cx, eye, span, nose, mouth, chin, marks, at, sheet, map } = photo, k = span / at[0]
    Object.assign(uniforms, { face: { value: map }, faceMean: { value: new T.Vector3(tone.r, tone.g, tone.b) }, dark: { value: 0 }, bare: { value: .035 }, spot: { value: new T.Vector4(cx, eye, k, span * 2.12) }, drop: { value: new T.Vector3(nose - eye, mouth - eye, chin - eye) }, marks: { value: new T.Vector4(marks.nose, marks.mouth, marks.chin, at[1]) }, sheet: { value: new T.Vector2(...sheet) } })
  }
  const m = new T.MeshPhysicalMaterial({ map: texture('skin.webp'), normalMap: texture('skin-n.webp', { srgb: false }), ...photo ? { roughness: .52, clearcoat: .18, clearcoatRoughness: .42 } : { roughness: .54, ior: 1.42 } })
  m.normalScale.setScalar(.55)
  if (photo) m.defines.PHOTO = ''
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        #ifdef PHOTO
        uniform vec4 spot,marks;uniform vec3 drop;uniform vec2 sheet;
        vec2 photoUv(vec3 p){
          float y=p.y-marks.w,d=y>0.?-y*spot.z:y>marks.x?drop.x*y/marks.x:y>marks.y?mix(drop.x,drop.y,(y-marks.x)/(marks.y-marks.x)):mix(drop.y,drop.z,(y-marks.y)/(marks.z-marks.y));
          return vec2((spot.x+clamp(p.x*spot.z,-spot.w,spot.w))/sheet.x,1.-(spot.y+d)/sheet.y);}
        #endif`)
      .replace('#include <common>', '#include <common>\nattribute vec2 faceUv;attribute vec4 facial;attribute vec3 tint;attribute float tuck;varying vec2 vFace;varying vec4 vFacial;varying vec3 vTint;varying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed-=normal*tuck*.009;vFace=faceUv;vFacial=facial;vTint=tint;vRest=position;\n#ifdef PHOTO\nvFace=photoUv(position);\n#endif')
    if (!photo) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', skinLights())
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D face;uniform vec3 tone,faceMean,bodyMean,hairTint,mgRim;uniform float dark,bare,bright;varying vec2 vFace;varying vec4 vFacial;varying vec3 vTint;varying vec3 vRest;
        float hsH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float hsN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hsH(i),hsH(i+vec3(1,0,0)),f.x),mix(hsH(i+vec3(0,1,0)),hsH(i+vec3(1,1,0)),f.x),f.y),mix(mix(hsH(i+vec3(0,0,1)),hsH(i+vec3(1,0,1)),f.x),mix(hsH(i+vec3(0,1,1)),hsH(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <map_fragment>', `
        vec3 flesh=texture2D(map,vMapUv).rgb/bodyMean;flesh=mix(vec3(dot(flesh,vec3(.3333))),flesh,.55);
        vec3 paint=texture2D(face,vFace).rgb/faceMean;float faceMask=vFacial.x;
        // 深膚色時保留眉眼唇的對比，不會整張臉一起變黑。
        paint=mix(paint,pow(paint,vec3(.86)),dark);
        flesh*=mix(vec3(1.),vTint,.55);
        vec3 skinColor=tone*mix(flesh,paint,faceMask);
        float patchy=hsN(vRest*38.)*.6+hsN(vRest*11.)*.4;
        skinColor*=1.+(patchy-.5)*vec3(.05,.09,.08)*(1.-faceMask*.6);
        // 髮際線以上先鋪一層髮色，髮片之間不會透出光頭。
        float fuzz=hsN(vec3(vRest.x*900.,vRest.y*500.,vRest.z*900.));
        float scalpMask=smoothstep(.18,.62,vFacial.z+(fuzz-.5)*.34);
        skinColor=mix(skinColor,hairTint*(.2+.4*fuzz)+skinColor*bare,scalpMask*(.9+.09*fuzz));
        diffuseColor.rgb*=skinColor;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float lipShine=smoothstep(.12,.34,paint.r*faceMean.r-paint.g*faceMean.g)*faceMask;
        roughnessFactor=mix(roughnessFactor+.1*(patchy-.5),.36,lipShine*.7);roughnessFactor=mix(roughnessFactor,.96,scalpMask);
        #ifdef PHOTO
        roughnessFactor=mix(roughnessFactor,.16,vFacial.y); // 眼球是濕的
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifndef PHOTO
          // 深膚色的底色暗，同樣的反光會顯得像沾了粉，所以減弱；頭皮上的短髮不反光。
          skinSoft=normalize(vNormal);skinWrap=vec3(.4,.2,.14)*(1.-scalpMask);skinGloss=mix(.85,.35,scalpMask)*mix(.45,1.,smoothstep(.25,.8,bright))*mix(.7,1.,faceMask);
        #endif`)
      .replace('#include <opaque_fragment>', `
        vec3 sv=normalize(vViewPosition);float facing=saturate(dot(normal,sv)),edge=1.-facing;
        // 光線在皮膚底下散開：明暗交界帶偏紅，暗部不會死黑。
        #if NUM_DIR_LIGHTS > 0
          #ifdef PHOTO
            float sl=dot(normal,directionalLights[0].direction);
            vec3 bleed=vec3(.34,.105,.055)*exp(-sl*sl*5.2)*smoothstep(-.55,.3,sl)*.3;
          #else
            float sl=dot(skinSoft,directionalLights[0].direction);
            vec3 bleed=vec3(.3,.07,.03)*exp(-sl*sl*7.)*.16;
          #endif
          outgoingLight+=diffuseColor.rgb*bleed*directionalLights[0].color*(1.-scalpMask);
        #endif
        outgoingLight+=diffuseColor.rgb*vec3(.085,.05,.04)*(1.-scalpMask);
        #ifdef PHOTO
        outgoingLight+=mgRim*mix(vec3(.8,.7,.66),diffuseColor.rgb,.5)*edge*edge*edge*.7;
        #else
        outgoingLight+=mgRim*mix(vec3(.8,.7,.66),diffuseColor.rgb,.6)*edge*edge*edge*.3;
        #endif
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'human-skin' + (photo ? '-photo' : '')
  m.userData.ibl = 0
  return m
}

// 角膜的濕潤反光和上眼瞼的陰影都畫在眼球上，不必多疊一層透明殼。
export function eyeMaterial(look, body, iris) {
  const color = new T.Color((EYE_COLORS[look.e] ?? EYE_COLORS[0])[1]), [ex, ey] = body.eye
  const m = new T.MeshPhysicalMaterial({ map: texture('eye.webp'), vertexColors: true, roughness: iris ? .12 : .2, clearcoat: 1, clearcoatRoughness: .04 })
  m.color.copy(iris ? color.multiplyScalar(1.5) : new T.Color(.86, .82, .8))
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vEye;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvEye=(vec2(abs(position.x),position.y)-vec2(${ex.toFixed(5)},${ey.toFixed(5)}))*1000./${body.scale.toFixed(4)};`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEye;').replace('#include <opaque_fragment>', `
      float lid=vEye.y-.105*vEye.x+.024*vEye.x*vEye.x;
      float shadow=smoothstep(-1.9,5.1,lid),corner=smoothstep(6.2,15.,abs(vEye.x));
      vec3 v=normalize(vViewPosition),n=normalize(normal);
      float glint=pow(max(dot(n,normalize(v+vec3(-.38,.54,.8))),0.),60.),second=pow(max(dot(n,normalize(v+vec3(.61,.48,.63))),0.),130.);
      outgoingLight*=1.-shadow*.58-corner*.2;
      outgoingLight+=vec3(.95,.93,.9)*(glint*.16+second*.3)*(1.-shadow*.5);
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'human-eye' + iris + body.g
  m.userData.ibl = 0
  return m
}

// 帽簷底下的眼睛照不到整片天空，不然白天的黑眼珠會變藍。
export function dryEye(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.onBeforeCompile = shader => { before(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=.2;clearcoatSpecularIndirect*=.12;') }
  m.customProgramCacheKey = () => key + '-dry'
  return m
}

// 髮片：貼圖只有明暗，顏色由髮色決定；高光沿著髮流移動。
export function hairMaterial(look, map) {
  const tint = new T.Color((HAIR_COLORS[look.c] ?? HAIR_COLORS[0])[1])
  // 純黑在球場燈光下會糊成一片，留一點底色才看得到髮絲。
  tint.r = Math.max(tint.r, .021); tint.g = Math.max(tint.g, .017); tint.b = Math.max(tint.b, .016)
  const uniforms = { mgRim: light.rim, crown: { value: new T.Vector3(0, 1.86, -.02) }, sway: { value: new T.Vector2() } }
  const m = new T.MeshPhysicalMaterial({ map, color: tint, vertexColors: true, roughness: .7, side: T.DoubleSide, alphaToCoverage: true,
    // 髮絲邊緣的透明度只決定蓋住幾個取樣點，不寫進畫布，不然網頁底色會從縫裡透出來變成一條條淺線。
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor })
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 crown;uniform vec2 sway;varying vec3 vStrand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat loose=clamp((1.66-position.y)/.34,0.,1.);transformed.xz+=sway*loose*loose;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec3 flow=position-crown;flow=normalize(flow-objectNormal*dot(flow,objectNormal));`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      #ifdef USE_SKINNING
        flow=mat3(skinMatrix)*flow;
      #endif
      vStrand=normalMatrix*flow;`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 mgRim;varying vec3 vStrand;')
      .replace('#include <map_fragment>', `
        vec4 lock=texture2D(map,vMapUv);
        // 縮小時補回變薄的髮絲，邊緣交給多重取樣抹平。
        vec2 texel=vMapUv*vec2(textureSize(map,0));float mip=max(0.,.5*log2(max(dot(dFdx(texel),dFdx(texel)),dot(dFdy(texel),dFdy(texel)))));
        float cover=lock.a*(1.+mip*.25);diffuseColor.a=saturate((cover-.3)/max(fwidth(cover),.06)+.5);if(diffuseColor.a<.05)discard;
        float strandTone=min(lock.r,mix(.5,1.,smoothstep(.3,.95,lock.a)))*vColor.r*1.2;
        diffuseColor.rgb*=.3+1.5*strandTone*strandTone+.25*strandTone;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // 貼圖的明暗當成髮絲起伏，讓光線在每一束上斷開。
        float near=(1.-smoothstep(.2,2.2,mip))*smoothstep(.55,.95,lock.a);
        if(near>.01){
          vec2 px=1.5/vec2(textureSize(map,0));float hu=texture2D(map,vMapUv+vec2(px.x,0.)).r-texture2D(map,vMapUv-vec2(px.x,0.)).r,hw=texture2D(map,vMapUv+vec2(0.,px.y)).r-texture2D(map,vMapUv-vec2(0.,px.y)).r;
          vec3 q0=dFdx(vViewPosition),q1=dFdy(vViewPosition);vec2 s0=dFdx(vMapUv),s1=dFdy(vMapUv);
          vec3 q1p=cross(q1,normal),q0p=cross(normal,q0),ht=q1p*s0.x+q0p*s1.x,hb=q1p*s0.y+q0p*s1.y;
          float hs=inversesqrt(max(max(dot(ht,ht),dot(hb,hb)),1e-12));
          normal=normalize(normal+(ht*hu+hb*hw)*hs*1.1*near);
        }`)
      .replace('#include <opaque_fragment>', `
        vec3 hv=normalize(vViewPosition),st=normalize(vStrand+normal*(strandTone-.6)*.5);
        #if NUM_DIR_LIGHTS > 0
          vec3 hl=directionalLights[0].direction,hh=normalize(hl+hv);float th=dot(st,hh),lit=saturate(dot(normal,hl)*.65+.35);
          float s1=pow(sqrt(max(0.,1.-th*th)),70.),th2=dot(normalize(st+normal*.2),hh),s2=pow(sqrt(max(0.,1.-th2*th2)),22.);
          outgoingLight+=directionalLights[0].color*lit*strandTone*strandTone*(vec3(.026)*s1+(diffuseColor.rgb+vec3(.004))*.3*s2);
        #endif
        float hedge=1.-saturate(dot(normal,hv));
        outgoingLight+=mgRim*mix(vec3(.12),diffuseColor.rgb,.7)*hedge*hedge*.7;
        #include <opaque_fragment>`)
  }
  m.userData.sway = uniforms.sway
  m.customProgramCacheKey = () => 'human-hair'
  m.userData.ibl = 0
  return m
}

// ---------- 身體零件 ----------

// 男女各六款髮型，順序和商城的角色設定相同。男生的小平頭（3）沒有髮片，用短毛層。
export const hairName = look => (look.g === 'f' ? 'f' : 'm') + (look.h >= 0 && look.h < 6 ? look.h : 0)
export const BUZZ = 'm3'
const hairs = new Map([[BUZZ, []]])
export function loadHairFor(look) {
  const name = hairName(look)
  if (hairs.has(name)) return Promise.resolve()
  return json(`hair-${name}.json`).then(list => Promise.all(list.map(raw => { const map = texture(raw.map); return map.ready.then(() => { const tone = unpack(raw.tone), color = new Uint8Array(tone.length * 3); tone.forEach((v, i) => color.fill(v, i * 3, i * 3 + 3)); return { map, position: unpack(raw.position), normal: unpack(raw.normal), uv: unpack(raw.uv), index: unpack(raw.index), joints: unpack(raw.joints), weights: unpack(raw.weights), color } }) }))).then(list => hairs.set(name, list))
}
export const creases = stage => { const map = texture('folds.webp', { srgb: false }); return map.ready.then(() => { if (map.image) stage.folds.value = map }) }
export const hairReady = look => hairs.has(hairName(look))
export const textures = g => Promise.all(['skin.webp', 'eye.webp', 'teeth.webp', `face-${g}.webp`].map(n => texture(n).ready).concat(texture('skin-n.webp', { srgb: false }).ready))

const buffer = (list, size) => new T.BufferAttribute(list, size)
const shared = g => { g.userData.shared = true; return g }
export function bodyParts(body) {
  const { raw } = body, eye = part => { const p = raw[part], g = new T.BufferGeometry(); g.setAttribute('position', buffer(unpack(p.position), 3)); g.setAttribute('normal', buffer(Float32Array.from(unpack(p.normal), v => v / 127), 3)); g.setAttribute('uv', buffer(unpack(p.uv), 2)); g.setAttribute('color', buffer(Float32Array.from(unpack(p.color), v => v / 255 * 3), 3)); g.setIndex(buffer(unpack(p.index), 1)); return shared(g) }
  const liner = new T.BufferGeometry(), l = raw.liner, lp = unpack(l.position), close = sparse(l.blink, lp.length / 3)
  // 女生的眼線淡一點，眼尾不拉長。
  liner.setAttribute('position', buffer(lp, 3)); liner.setAttribute('color', buffer(Float32Array.from(unpack(l.color), (v, i) => v / 255 * (body.g === 'f' && i % 4 === 3 ? .95 * (1 - .55 * smooth(Math.abs(lp[(i - 3) / 4 * 3]) - body.eye[0], .0125, .019)) : 1)), 4)); liner.setIndex(buffer(unpack(l.index), 1))
  liner.morphTargetsRelative = true
  liner.morphAttributes.position = [1, -1].map(s => buffer(close.map((v, i) => Math.sign(lp[i - i % 3]) === s ? v : 0), 3))
  const t = raw.teeth, teeth = new T.BufferGeometry(), tp = unpack(t.position)
  teeth.setAttribute('position', buffer(tp, 3)); teeth.setAttribute('normal', buffer(Float32Array.from(unpack(t.normal), v => v / 127), 3)); teeth.setAttribute('uv', buffer(unpack(t.uv), 2)); teeth.setIndex(buffer(unpack(t.index), 1))
  teeth.morphTargetsRelative = true
  teeth.morphAttributes.position = [buffer(tp.map((v, i) => i % 3 === 1 && v < t.upper ? -.0048 : i % 3 === 2 && tp[i - 1] < t.upper ? -.0012 : 0), 3)]
  // 皮膚的頂點資料所有人共用，每個人只換要畫哪些面。
  const n = body.count, facial = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) { facial[i * 4] = body.mask[i * 2]; facial[i * 4 + 1] = body.mask[i * 2 + 1]; facial[i * 4 + 2] = scalpAt(body, i) }
  const skin = { position: buffer(body.position, 3), normal: buffer(body.normal, 3), uv: buffer(body.uv, 2), faceUv: buffer(body.face, 2), tint: buffer(body.color, 3), facial: buffer(facial, 4) }
  return { sclera: eye('sclera'), iris: gazing(eye('iris'), body.eye), liner: shared(liner), teeth: shared(teeth), skin }
}
// 離髮際線多遠（公尺，髮際線以內是正的），換成 0 到 1。
export function scalpAt(body, i) {
  const [, ey, ez] = body.eye, x = Math.abs(body.position[i * 3]), y = body.position[i * 3 + 1] - ey, z = body.position[i * 3 + 2]
  if (y < -.1) return 0
  // 額頭、鬢角、耳後、後頸。
  const a = Math.atan2(x, z - .055), line = a < .95 ? .066 - .01 * a : a < 1.45 ? .057 - .075 * smooth(a, .95, 1.4) : a < 1.9 ? -.018 + .045 * smooth(a, 1.45, 1.75) : .027 - .1 * smooth(a, 1.9, 2.5)
  return clamp(.5 + (y - line) / .02)
}
// 裙腰、皮帶、印花跟著骨盆和脊椎走，不受大腿牽動。src 是 [[頂點, 比例], …]。
export function trunkWeights(body, src) {
  const sum = new Map()
  for (const [v, k] of src) for (let c = 0; c < 4; c++) { const j = body.garment.joints[v * 4 + c], name = body.jointNames[j]; sum.set(j, (sum.get(j) ?? 0) + body.garment.weights[v * 4 + c] * k * (/thigh|calf/.test(name) ? .12 : /arm|hand/.test(name) ? .3 : 1)) }
  const top = [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4), total = top.reduce((t, q) => t + q[1], 0) || 1
  while (top.length < 4) top.push([0, 0])
  return [top.map(q => q[0]), top.map(q => q[1] / total * 255)]
}
// tuck 是每個頂點往身體裡收多少（0 到 1）：衣服蓋住的皮膚收進去，領口袖口邊才不會穿出來。
// 收的方向用綁定姿勢的法線；到了著色器這一步 objectNormal 已經跟著骨架轉過，轉身揮棒時反而會把皮膚往外推。
export function skinGeometry(body, index, tuck) {
  const g = new T.BufferGeometry(), { skin } = body.shared
  for (const [k, a] of Object.entries(skin)) g.setAttribute(k, a)
  g.setAttribute('tuck', new T.BufferAttribute(tuck ?? new Uint8Array(body.count), 1, true))
  g.morphTargetsRelative = true
  g.morphAttributes.position = body.shared.morph ??= ['blinkL', 'blinkR', 'jaw', 'smile', 'brow'].map(k => buffer(body.morph[k], 3))
  g.setIndex(index)
  return g
}
// 臉上某個左右、高低位置的皮膚有多前面，貼紙和面具照這個深度貼。
export function faceDepth(fit, x, y) {
  const { position: P, index } = fit.body
  const tris = fit.faceTris ??= (() => { const out = []; for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]]; if (t.every(v => P[v * 3 + 2] > .06 && P[v * 3 + 1] > fit.body.eye[1] - .13)) out.push(t) } return out })()
  let z = -9
  for (const [a, b, c] of tris) {
    const ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3] - ax, by = P[b * 3 + 1] - ay, cx = P[c * 3] - ax, cy = P[c * 3 + 1] - ay, d = bx * cy - by * cx
    if (Math.abs(d) < 1e-12) continue
    const u = ((x - ax) * cy - (y - ay) * cx) / d, v = (bx * (y - ay) - by * (x - ax)) / d
    if (u >= -.01 && v >= -.01 && u + v <= 1.01) z = Math.max(z, P[a * 3 + 2] + u * (P[b * 3 + 2] - P[a * 3 + 2]) + v * (P[c * 3 + 2] - P[a * 3 + 2]))
  }
  return z > -1 ? z : fit.head.z + .09
}
// laid 是已經壓在布面上的印花（tailor.js 的 pressOn），沒有就用離身體最近的頂點估計。
export function skinDecal(mesh, body, fit, pose, ok, laid) {
  const g = mesh.geometry, P = g.attributes.position, n = P.count, J = new Uint16Array(n * 4), W = new Float32Array(n * 4)
  if (!laid) for (let i = 0; i < n; i++) { const [j, w] = trunkWeights(body, fit.blend(P.getX(i), P.getY(i), P.getZ(i), ok)); J.set(j, i * 4); W.set(w.map(v => v / 255), i * 4) }
  g.setAttribute('skinIndex', new T.BufferAttribute(laid?.joints ?? J, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(laid?.weights ?? W, 4))
  if (laid) { g.setAttribute('position', new T.BufferAttribute(laid.position, 3)); g.setAttribute('normal', new T.BufferAttribute(laid.normal, 3)) }
  g.setAttribute('fold', new T.BufferAttribute(laid?.fold ?? new Float32Array(n * 3), 3))
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3))
  const m = new T.SkinnedMesh(g, mesh.material)
  m.bindMode = T.DetachedBindMode
  m.bind(pose.skeleton, new T.Matrix4())
  m.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.7)
  m.receiveShadow = true
  m.name = 'print'
  return m
}

// 眼睛、睫毛、牙齒固定在頭骨上；頭髮有自己的骨架權重，長髮會跟著背。
export function dressHead(look, { body, parts, hold, skinned, hatted, press }) {
  const head = hold('head'), add = (g, m, name) => { const mesh = new T.Mesh(g, m); mesh.name = name; mesh.frustumCulled = false; head.add(mesh); return mesh }
  const white = dryEye(eyeMaterial(look, body, false)), color = dryEye(eyeMaterial(look, body, true))
  white.color.multiplyScalar(1.6)
  add(parts.sclera, white, 'sclera').receiveShadow = true
  add(parts.iris, color, 'iris').receiveShadow = true
  const liner = add(parts.liner, linerMaterial(), 'liner')
  liner.renderOrder = 1
  const teeth = add(parts.teeth, teethMaterial(), 'teeth')
  teeth.visible = false
  for (const h of hairs.get(hairName(look)) ?? []) {
    const g = new T.BufferGeometry(), whole = (list, size) => new T.BufferAttribute(list, size, true)
    g.setAttribute('position', buffer(press ? pressed(h, body, press, hatted) : h.position, 3)); g.setAttribute('normal', whole(h.normal, 3)); g.setAttribute('uv', buffer(h.uv, 2)); g.setAttribute('color', whole(h.color, 3)); g.setAttribute('skinIndex', buffer(h.joints, 4)); g.setAttribute('skinWeight', whole(h.weights, 4)); g.setIndex(buffer(h.index, 1))
    const mesh = skinned(g, hairMaterial(look, h.map), 'hair')
    mesh.material.userData.own = true
  }
}
// 戴帽子時，帽緣以上的頭髮往頭皮收，不會從帽子裡穿出來。
function pressed(h, body, { line, deep = .002, bands = [] }, hatted) {
  const P = Float32Array.from(h.position), [, ey] = body.eye, cz = .055, sy = .66
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1] - ey, z = P[i + 2] - cz, a = Math.atan2(x, z), r = Math.hypot(x, z), old = y / sy
    let room = 1
    if (line && hatted) { const edge = line(a); room = 1 - smooth(old, edge - .02, edge + .004) }
    for (const [from, to] of bands) if (old > from - .01 && old < to + .01) room = Math.min(room, .35)
    if (room >= 1) continue
    // 頭骨在這個高度的半徑（橢圓）。
    const k = clamp(1 - ((y - .02) / .1) ** 2, 0, 1) ** .5, skull = Math.max(.004, 1 / Math.sqrt((Math.sin(a) / (.078 * k + 1e-4)) ** 2 + (Math.cos(a) / (.104 * k + 1e-4)) ** 2)), limit = skull + lerp(.002, deep, 1 - room)
    if (r > limit) { const f = (limit + (r - limit) * room * .4) / r; P[i] = x * f; P[i + 2] = cz + z * f }
    if (y > .112) P[i + 1] = ey + .112 + (y - .112) * room * .3
  }
  return P
}
let lashes, enamel
function linerMaterial() {
  return lashes ??= new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
}
function teethMaterial() { if (!enamel) { enamel = new T.MeshPhysicalMaterial({ map: texture('teeth.webp'), color: '#cfc8bf', roughness: .25, clearcoat: .6 }); enamel.userData.ibl = 0 } return enamel }

// ---------- 表情 ----------

// 眼球兩眼共用一個模型，轉動的角度很小，用左右、上下兩個位移代替旋轉。
export function gazing(g, center) {
  const P = g.attributes.position.array, turn = new Float32Array(P.length), lift = new Float32Array(P.length)
  for (let i = 0; i < P.length; i += 3) { const x = P[i] - Math.sign(P[i]) * center[0], y = P[i + 1] - center[1], z = P[i + 2] - center[2]; turn[i] = z; turn[i + 2] = -x; lift[i + 1] = z; lift[i + 2] = -y }
  g.morphTargetsRelative = true
  g.morphAttributes.position = [buffer(turn, 3), buffer(lift, 3)]
  return g
}
// 平常的神情：每 2 到 6 秒眨一次眼，偶爾連眨兩下；眼睛多半盯著前方，隔一陣子很快瞄一下旁邊。
// 換視線常常伴隨眨眼，嘴角和眉頭慢慢地變，站著才不像假人。
export function createMood(seed) {
  let state = seed * 9301 + 49297
  const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647 }, now = { lid: 0, x: 0, y: 0, smile: 0, frown: 0 }, goal = { x: 0, y: 0 }
  let blinkAt = -1, next = 0, twice = false, lookAt = 0
  random()
  return (t, dt) => {
    if (blinkAt < 0 || t < blinkAt - 8) { blinkAt = t + 1 + 2 * random(); lookAt = t + random() }
    if (t > lookAt) { const away = random() < .3; goal.x = (random() - .5) * (away ? .24 : .05); goal.y = (random() - .5) * (away ? .1 : .03); lookAt = t + (away ? .35 + .6 * random() : .8 + 2.2 * random()); if (away && random() < .35) blinkAt = Math.min(blinkAt, t) }
    const b = t - blinkAt
    // 閉得快、睜得慢。
    now.lid = b < 0 ? 0 : b < .07 ? b / .07 : b < .1 ? 1 : Math.max(0, 1 - (b - .1) / .16) ** 1.5
    if (b > .27) { twice = !twice && random() < .13; next = twice ? .08 : 2 + 4 * random(); blinkAt = t + next }
    const k = 1 - Math.exp(-dt * 45)
    now.x += (goal.x - now.x) * k; now.y += (goal.y - now.y) * k
    now.smile = .22 + .16 * Math.sin(t * .37 + seed) + .08 * Math.sin(t * .91); now.frown = .3 + .3 * Math.sin(t * .29 + 2 + seed)
    return now
  }
}

const MOODS = { calm: {}, still: {}, blink: { blinkL: 1, blinkR: 1 }, happy: { smile: 1, jaw: 0, brow: .25, blinkL: .16, blinkR: .16 }, wink: { smile: .85, jaw: 0, brow: .2, blinkL: 1, blinkR: .08 } }
const KEYS = ['blinkL', 'blinkR', 'jaw', 'smile', 'brow']
export function expression(skin, root, seed = 1) {
  const now = Object.fromEntries(KEYS.map(k => [k, 0])), find = name => { let m = null; root.traverse(o => { if (o.name === name) m = o }); return m }, liner = find('liner'), teeth = find('teeth'), iris = find('iris'), live = createMood(seed), sways = [], spring = { x: 0, z: 0, vx: 0, vz: 0 }
  root.traverse(o => { if (o.name === 'hair') sways.push(o.material.userData.sway) })
  skin.updateMorphTargets()
  return {
    update(mood, time, dt) {
      const goal = MOODS[mood] ?? MOODS.calm, k = dt > 0 ? 1 - Math.exp(-dt * 11) : 1
      const own = live(time, dt), alive = mood === 'still' ? 0 : 1, blink = own.lid * alive
      for (const key of KEYS) { now[key] += ((goal[key] ?? 0) - now[key]) * k }
      const L = Math.max(now.blinkL, blink), R = Math.max(now.blinkR, blink), w = skin.morphTargetInfluences
      w[0] = L; w[1] = R; w[2] = now.jaw; w[3] = Math.max(now.smile, own.smile * .5 * alive); w[4] = now.brow
      if (liner) { liner.morphTargetInfluences[0] = L; liner.morphTargetInfluences[1] = R }
      if (iris) { iris.morphTargetInfluences[0] = own.x * alive; iris.morphTargetInfluences[1] = own.y * alive }
      if (teeth) { teeth.visible = now.jaw > .06; teeth.morphTargetInfluences[0] = now.jaw }
    },
    // 髮尾像彈簧一樣慢半拍跟上來。
    hair(x, z, time, dt) {
      if (!sways.length) return
      const step = Math.min(dt, .04)
      spring.vx += ((z - spring.x) * 60 - spring.vx * 8) * step; spring.vz += ((-x - spring.z) * 60 - spring.vz * 8) * step
      spring.x += spring.vx * step; spring.z += spring.vz * step
      for (const sway of sways) sway.value.set(spring.x * .16 + .003 * Math.sin(time * 1.7), spring.z * .16)
    },
  }
}
export const skinWeights = body => ({ skinIndex: buffer(Uint16Array.from(body.skin.joints), 4), skinWeight: buffer(Float32Array.from(body.skin.weights, v => v / 255), 4) })
