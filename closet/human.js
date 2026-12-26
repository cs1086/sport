// 真人模組：身體、臉、眼睛、頭髮的模型與材質。素材由 scripts/human 離線烘焙。
import * as T from 'three'
import { HAIR_COLORS, EYE_COLORS } from './wardrobe.js?v=8'
import { unpack, sparse } from './unpack.js?v=8'

// Keep cached meshes and textures in sync with this version of the avatar.
const at = name => new URL('./human/' + name + '?v=8', import.meta.url).href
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
      g, count: n, scale: raw.scale * (raw.zoom ?? 1), eye: raw.eye, mouth: raw.mouth, bones: raw.bones, position, normal, uv: unpack(s.uv), color: Float32Array.from(unpack(s.color), v => v / 255 * 1.4),
      face: unpack(s.face), mask: Float32Array.from(unpack(s.mask), v => v / 127), joints: unpack(s.joints), weights: unpack(s.weights), index: unpack(s.index),
      morph: Object.fromEntries(Object.entries(s.morph).map(([k, v]) => [k, sparse(v, n)])), ao: s.ao ? unpack(s.ao) : null, ear: s.ear ? unpack(s.ear) : null, raw,
    }
    // 女生的臉部圖集裁過一半。男生這兩個數字是取色時要扣回來的位移（公尺）。
    if (g === 'f') for (let i = 0; i < n; i++) body.face[i * 2] = body.face[i * 2] * 2 - 1
    return body
  }).catch(e => { bodies.delete(g); throw e }))
  return bodies.get(g)
}

// ---------- 材質 ----------

export const light = { rim: { value: new T.Color(.3, .3, .32) } }
// 貼圖裡臉頰和身體的平均色（線性），換膚色時先除掉再乘上目標膚色。
// 商城色票是卡通色，這裡換成同深淺的真人膚色。
export const FLESH = ['#efd3c3', '#e3b99f', '#d2a081', '#b67e5d', '#8a583e', '#593a2b']
const MEAN = { m: [0.567, 0.339, 0.235], f: [.621, .394, .316] }
export const BODY = [.64, .665, .665]
const HERO = [.5288, .317, .2022] // 主角臉部照片的平均膚色，scripts/human/face/bake.py 算的
// 頭部貼圖的後腦左右相接。
const HEAD = [['face/hero-m.webp', true], ['face/hero-m-fine.webp', false], ['face/pores.webp', false]], photoOf = (name, srgb = true) => { const map = texture(name, { srgb }); map.wrapS = T.RepeatWrapping; if (name.includes('pores')) map.wrapT = T.RepeatWrapping; return map }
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

// 瀏海落在額頭上的影子：散開成好幾次取樣再平均，邊緣才柔，也淡一點。
// 臉頰側面剛好在主燈和側燈的交界，會變成一塊棕色的斑：光多繞過去一點，顴骨投在自己臉上的影子也只留一點。其他地方不變。
function softFringe() {
  let hits = 0
  const code = T.ShaderChunk.lights_fragment_begin.replace(/getShadow\( (directionalShadowMap\[ i \]), (.+?), directionalLightShadow\.shadowRadius, (vDirectionalShadowCoord\[ i \]) \)/, (whole, map, rest, at) => { hits++; const tap = (x, y) => `getShadow( ${map}, ${rest}, directionalLightShadow.shadowRadius * 2., ${at} + vec4( vec2( ${x}, ${y} ) * directionalLightShadow.shadowRadius * 2.4 / directionalLightShadow.shadowMapSize, 0., 0. ) )`; return `( brow > .01 ? mix( ${whole}, .28 + .72 * .2 * ( ${[[0, 0], ['1.', '.4'], ['-.4', '1.'], ['-1.', '-.4'], ['.4', '-1.']].map(([x, y]) => tap(x || '0.', y || '0.')).join(' + ')} ), brow ) : cheek > .01 ? mix( ${whole}, 1., .8 * cheek ) : ${whole} )` })
  if (hits !== 1) console.error('three.js 的影子寫法改了，臉上的柔影要更新')
  return 'float brow=smoothstep(.014,.032,vRest.y-1.689)*smoothstep(.045,.07,vRest.z),cheek=(1.-smoothstep(-.03,-.008,vRest.y-1.689))*smoothstep(-.118,-.09,vRest.y-1.689)*smoothstep(.02,.034,abs(vRest.x))*smoothstep(.015,.045,vRest.z);skinWrap+=vec3(.5,.52,.54)*cheek;\n' + code
}

// 男生玩家的髮際線：離線多遠（公尺，頭髮裡面是正的）。逐像素算，邊緣才不會跟著三角面變鋸齒，耳朵也不會沾到髮色。
// scripts/human/strands.mjs 的 manLine 是同一條線，改的時候兩邊要一起改。buzz 只有小平頭是 1：沒有髮片蓋著，髮際線低一點、漸層寬一點。level 只有中分和狼尾是 1：額角比較平。
const MAN_LINE = `
  uniform float buzz,level;
  float manLine(vec3 p){
    float x=abs(p.x),y=p.y-1.689,z=p.z;
    float slope=375.*x*x,arc=(y-.0655+.004*buzz-.0035*exp(-pow((x-.016)/.01,2.))+125.*x*x*x)/sqrt(1.+slope*slope);
    float brow=mix(arc,y-.0655-.004*smoothstep(.016,.044,x)+.0015*exp(-pow(x/.016,2.)),level),r=mix(.02,.05,level);
    float side=mix(.0705,.079,smoothstep(-.03,.02,y))+level*.012*smoothstep(.03,.062,y)-z,k=saturate(.5+.5*(brow-side)/r),d=mix(side,brow,k)+r*k*(1.-k);
    d=min(d,(length(vec2((y+.0115)/.036,(z-.0235+.22*(y+.0115))/.0215))-1.)*.026);
    d=min(d,max((y+.04+(z-.067)*.25)*.36-.05*(1.-smoothstep(.03,.044,z)),mix(-.012,.012,smoothstep(-.075,-.005,y))+.2*smoothstep(-.005,.03,y)-z));
    return min(d,y+.076-.01*smoothstep(.0,.045,x));}`

// 主角的頭：和 scripts/human/face/bake.py 的 head_uv 相同，以頭的中心量方位角和仰角，正面的像素比較多。後腦左右相接，斜率要扣掉那一跳。
const HEAD_UV = `
  uniform sampler2D fine,pores;uniform vec3 rootTint;
  vec2 headUv(vec3 p){vec3 q=vec3(p.x,p.y-1.639,p.z-.045);return vec2(.5+.5*atan(.9*atan(q.x,q.z))/atan(.9*PI),.5-atan(q.y,length(q.xz))/2.7);}`

// 金髮的暗部往琥珀色走，不會被藍色天光染成綠的；其他髮色不受影響。
const lumen = c => c.r * .3 + c.g * .59 + c.b * .11
const amber = c => { const k = clamp((c.g - c.b) * 2.6) * smooth(lumen(c), .12, .4); return new T.Vector3(1 + .06 * k, 1 - .2 * k, 1 - .34 * k) }

// photo 給電腦球員用：臉上貼每個人自己的照片。照片上的眼睛、鼻子、嘴和下巴各在第幾個
// 像素，對到臉上同一個位置。
export function skinMaterial(look, photo) {
  const g = look.g === 'f' ? 'f' : 'm', tone = photo ? new T.Color(photo.tone) : skinTone(look), hair = new T.Color(photo ? photo.hair : (HAIR_COLORS[look.c] ?? HAIR_COLORS[0])[1])
  // 短毛和髮片用同一個底色。
  if (!photo && g === 'm') { if (lumen(hair) < .03) hair.setRGB(.0125, .0112, .0112); else { hair.r = Math.max(hair.r, .026); hair.g = Math.max(hair.g, .0218); hair.b = Math.max(hair.b, .0225) } }
  if (!photo) { const k = amber(hair); if (g === 'm') k.lerp(new T.Vector3(1, 1, 1), .55); hair.r *= k.x; hair.g *= k.y; hair.b *= k.z }
  // 皮膚材質同膚色、同髮色的人共用。
  const man = !photo && g === 'm', uniforms = { level: { value: +LEVEL.includes(hairName(look)) }, buzz: { value: +(hairName(look) === BUZZ) }, face: { value: man ? photoOf('face/hero-m.webp') : texture(`face-${g}.webp`) }, tone: { value: tone }, faceMean: { value: new T.Vector3(...MEAN[g]) }, bodyMean: { value: new T.Vector3(...BODY) }, hairTint: { value: hair }, bare: { value: man ? .003 : hairName(look) === BUZZ ? .035 : .008 }, under: { value: man && hairName(look) !== BUZZ ? lerp(.6, 1.08, smooth(lumen(hair), .04, .3)) : 1 }, bright: { value: (tone.r * .3 + tone.g * .59 + tone.b * .11) / .318 }, mgRim: light.rim, dark: { value: 1 - clamp((tone.r + tone.g + tone.b) / 3 / .55) } }
  if (photo) {
    const { cx, eye, span, nose, mouth, chin, marks, at, sheet, map } = photo, k = span / at[0]
    Object.assign(uniforms, { face: { value: map }, faceMean: { value: new T.Vector3(tone.r, tone.g, tone.b) }, dark: { value: 0 }, bare: { value: .035 }, spot: { value: new T.Vector4(cx, eye, k, span * 2.12) }, drop: { value: new T.Vector3(nose - eye, mouth - eye, chin - eye) }, marks: { value: new T.Vector4(marks.nose, marks.mouth, marks.chin, at[1]) }, sheet: { value: new T.Vector2(...sheet) } })
  }
  const m = new T.MeshPhysicalMaterial({ map: texture('skin.webp'), normalMap: texture('skin-n.webp', { srgb: false }), ...photo ? { roughness: .52, clearcoat: .18, clearcoatRoughness: .42 } : { roughness: .54, ior: 1.42 } })
  m.normalScale.setScalar(.55)
  if (photo) m.defines.PHOTO = ''
  // 頭皮上短毛的顏色：髮片反光時帶一點白，頭皮不會，淺髮色的底層就偏飽和、偏暗，金髮還會發綠。補上那一點白再提亮，和上層才同調。眉毛仍用 hairTint。
  const k = smooth(lumen(hair), .03, .16), root = hair.clone().lerp(new T.Color().setScalar((hair.r + hair.g + hair.b) / 3), .12 * k)
  const warm = amber(hair).lerp(new T.Vector3(1, 1, 1), .5); root.r *= warm.x; root.g *= warm.y; root.b *= warm.z
  if (man) { m.defines.MAN = ''; Object.assign(uniforms, { rootTint: { value: root }, fine: { value: photoOf('face/hero-m-fine.webp', false) }, pores: { value: photoOf('face/pores.webp', false) } }); uniforms.faceMean.value.set(...HERO) }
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
      .replace('#include <common>', '#include <common>\nattribute vec2 faceUv;attribute vec4 facial;attribute vec3 tint;attribute float tuck;varying vec2 vFace;varying vec4 vFacial;varying vec3 vTint;varying vec3 vRest;\n#ifdef MAN\nvarying float vShut;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed-=normal*tuck*.009;vFace=faceUv;vFacial=facial;vTint=tint;vRest=position;\n#ifdef PHOTO\nvFace=photoUv(position);\n#endif\n#ifdef MAN\nvShut=0.;\n#ifdef USE_MORPHTARGETS\nvShut=smoothstep(.15,.7,morphTargetInfluences[position.x>0.?0:1]);\n#endif\n#endif')
    if (!photo) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', skinLights())
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D face;uniform vec3 tone,faceMean,bodyMean,hairTint,mgRim;uniform float dark,bare,bright,under;varying vec2 vFace;varying vec4 vFacial;varying vec3 vTint;varying vec3 vRest;${man ? 'varying float vShut;' : ''}
        float hsH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float hsN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hsH(i),hsH(i+vec3(1,0,0)),f.x),mix(hsH(i+vec3(0,1,0)),hsH(i+vec3(1,1,0)),f.x),f.y),mix(mix(hsH(i+vec3(0,0,1)),hsH(i+vec3(1,0,1)),f.x),mix(hsH(i+vec3(0,1,1)),hsH(i+vec3(1,1,1)),f.x),f.y),f.z);}${man ? MAN_LINE + HEAD_UV : ''}`)
      .replace('#include <map_fragment>', `
        vec3 flesh=texture2D(map,vMapUv).rgb/bodyMean;flesh=mix(vec3(dot(flesh,vec3(.3333))),flesh,.55);
        #ifdef MAN
          vec2 hu=headUv(vRest+vec3(vFace,0.)),hx=dFdx(hu),hy=dFdy(hu);hx.x-=floor(hx.x+.5);hy.x-=floor(hy.x+.5);
          vec3 paint=textureGrad(face,hu,hx,hy).rgb/faceMean;float hollow=vFacial.w,curve=vFacial.y;
          // 閉眼時眼皮攤平：照片上的摺線和睜眼時的陰影淡掉，不然會跟著眼皮彎成一個小圈。
          vec2 lid=vec2(abs(vRest.x)-.034,vRest.y-1.692);float flat_=vShut*(1.-smoothstep(.55,1.,length(lid/vec2(.027,.0145))))*step(.1,vRest.z);
          paint=mix(paint,textureLod(face,hu,5.).rgb/faceMean*1.02,flat_*.85);hollow=mix(hollow,1.,flat_*.8);
        #else
          vec3 paint=texture2D(face,vFace).rgb/faceMean;
        #endif
        float faceMask=vFacial.x;
        // 深膚色時保留眉眼唇的對比，不會整張臉一起變黑。
        paint=mix(paint,pow(paint,vec3(.86)),dark);
        flesh*=mix(vec3(1.),vTint,.55);
        vec3 skinColor=tone*mix(flesh,paint,faceMask);
        #ifdef MAN
          skinColor*=vec3(.975,1.005,.97); // 商城的側燈偏粉，膚色往黃一點才是照片的小麥色
          float ink=dot(paint,vec3(.3,.59,.11)),browHair=(1.-smoothstep(.3,.75,ink))*faceMask*smoothstep(.008,.013,vRest.y-1.689)*smoothstep(.05,.07,vRest.z); // 眉毛不吃皮膚的反光，不然黑眉會泛白
          float fair=smoothstep(.02,.2,dot(hairTint,vec3(.3,.59,.11)));vec3 fur=hairTint*mix(.55,.3,fair);fur*=min(1.,.3*dot(tone,vec3(.3,.59,.11))/max(dot(fur,vec3(.3,.59,.11)),.001));skinColor=mix(skinColor,fur+skinColor*.35,browHair*.85*smoothstep(.0,.25,fair)); // 染淺髮色時眉毛跟著淺，但比頭髮和膚色都深
          // 嘴唇濕潤：比周圍紅，但藍色沒有少太多。
          float lips=(1.-smoothstep(.8,.92,paint.g/max(paint.r,.001)))*smoothstep(.6,.85,paint.b/max(paint.g,.001))*step(.15,paint.r)*faceMask*step(vRest.y,1.66);
        #endif
        float patchy=hsN(vRest*38.)*.6+hsN(vRest*11.)*.4;
        skinColor*=1.+(patchy-.5)*vec3(.05,.09,.08)*(1.-faceMask*.6);
        // 髮際線以上先鋪一層髮色，髮片之間不會透出光頭。
        float fuzz=hsN(vec3(vRest.x*900.,vRest.y*500.,vRest.z*900.));
        #ifdef MAN
          // 推剪的漸層：由疏到密的半透明髮色，再疊上順著毛流的細紋。細紋小於一個像素就收掉，遠看是柔和的陰影，近看是細短毛。
          float line=manLine(vRest)+(hsN(vRest*140.)-.5)*.004+(hsN(vRest*55.+3.)-.5)*.0035,up=vRest.y-1.689,px=length(fwidth(vRest))*1000.;
          float lean=mix(.35,-.7,smoothstep(.055,.09,vRest.z)),flow=up+lean*vRest.z,over=vRest.z-lean*up;
          float grain=.5+(hsN(vec3(vRest.x*2300.,flow*300.,over*2300.))-.5)*.95*(1.-smoothstep(.25,.75,px))+(hsN(vec3(vRest.x*950.,flow*130.,over*950.)+7.)-.5)*.75*(1.-smoothstep(.8,2.,px));
          float fade=mix(mix(.015,.0095,smoothstep(-.055,-.02,up)),mix(.0095,.0115+.0015*buzz,smoothstep(.02,.05,up)),smoothstep(.02,.07,vRest.z));
          float dense=clamp((line+.002)/fade+(grain-.5)*.3,0.,1.);dense=dense*dense*(3.-2.*dense);
          // 靠近看時每根短毛自己決定長不長：越靠近髮際線留下來的越少，邊緣就疏密不一。
          float stub=clamp(.5+(hsN(vec3(vRest.x*3100.,flow*330.,over*3100.)+7.)-.5)*1.1*(1.-smoothstep(.3,.7,px))+(hsN(vec3(vRest.x*1500.,flow*190.,over*1500.)+3.)-.5)*mix(.7,1.5,smoothstep(.3,.7,px)),.0,1.);
          float soft=clamp(dense+(grain-.5)*3.2*dense*(1.-dense),0.,1.),each=smoothstep(-.22,.22,dense*1.38-stub-.1)*smoothstep(.02,.2,dense);
          float scalpMask=mix(soft,mix(soft,each,.72),1.-smoothstep(.5,1.2,px))*mix(.96,1.,smoothstep(.002,.012,line))*(1.-smoothstep(.3,.7,vFacial.z));
          fuzz=grain;
          // 推短的地方看得到一根根短毛：毛尖亮一點，毛和毛之間透出一點頭皮，越往頭頂越密。
          float blade=smoothstep(.45,.95,stub)*(1.-smoothstep(.8,2.,px))*(1.-(1.-buzz)*smoothstep(.025,.045,line)),short_=mix(1.,.15,smoothstep(.03,.07,line));
        #else
          float scalpMask=smoothstep(.18,.62,vFacial.z+(fuzz-.5)*.34);
        #endif
        #ifdef MAN
          float covered=1.-.5*fair*(1.-buzz)*smoothstep(.07,.1,up); // 頭頂被厚髮蓋住，縫裡看到的底層和髮根一樣暗，淺髮色才不會透出亮格子
          skinColor=mix(skinColor,rootTint*under*covered*(.6+.5*(fuzz-.5)+.3*(hsN(vRest*vec3(620.,380.,620.))-.5)+mix(1.1,.25,fair)*blade)+vec3(.034,.032,.032)*buzz*fuzz*fuzz*(1.-fair)+skinColor*bare+mix(skinColor,vec3(dot(skinColor,vec3(.3333))),.6)*.05*blade*short_,mix(scalpMask*.98,1.,smoothstep(.006,.026,line)*(1.-smoothstep(.3,.7,vFacial.z))));
        #else
          skinColor=mix(skinColor,hairTint*under*(.2+.4*fuzz)+skinColor*bare,scalpMask*(.9+.09*fuzz));
        #endif
        diffuseColor.rgb*=skinColor;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifndef MAN
        float lipShine=smoothstep(.12,.34,paint.r*faceMean.r-paint.g*faceMean.g)*faceMask;
        roughnessFactor=mix(roughnessFactor+.1*(patchy-.5),.36,lipShine*.7);roughnessFactor=mix(roughnessFactor,.96,scalpMask);
        #endif
        #ifdef MAN
          // 額頭和鼻子比較油，臉頰和脖子比較乾；深膚色的底色暗，同樣的反光會顯得像沾了粉，所以減弱。
          float deep=mix(.45,1.,smoothstep(.25,.8,bright)),bald=1.-scalpMask,oil=faceMask*(1.-smoothstep(.012,.034,abs(vRest.x)))*smoothstep(1.62,1.65,vRest.y),dry=1.-smoothstep(1.53,1.58,vRest.y);
          // 最深的膚色靠反光看出五官的起伏：反光集中一點、亮一點，底色不變。
          float sheen=1.-smoothstep(.3,.68,bright);roughnessFactor+=.06*(patchy-.5)-.05*oil*deep+.1*dry-.03*sheen*(1.-dry);roughnessFactor=mix(roughnessFactor,.4,lips*.7);roughnessFactor=mix(roughnessFactor,.96,scalpMask);
        #endif
        #ifdef PHOTO
        roughnessFactor=mix(roughnessFactor,.16,vFacial.y); // 眼球是濕的
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifndef PHOTO
          // 深膚色的底色暗，同樣的反光會顯得像沾了粉，所以減弱；頭皮上的短髮不反光。
          skinSoft=normalize(vNormal);skinWrap=vec3(.4,.2,.14)*(1.-scalpMask);skinGloss=mix(.85,.35,scalpMask)*mix(.45,1.,smoothstep(.25,.8,bright))*mix(.7,${man ? '.72' : '1.'},faceMask);
          #ifdef MAN
            vec3 dent=texture2D(pores,vMapUv*44.).rgb;normal=normalize(normal+tbn*vec3((dent.xy*2.-1.)*.28*bald*(1.-lips)*faceMask,0.));
            // 照片裡細微的紋理當成高低，眼袋、唇紋和毛孔會跟著遊戲的燈光。
            vec3 mark=textureGrad(fine,hu,hx,hy).rgb;vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition),q1p=cross(q1,normal),q0p=cross(normal,q0),ht=q1p*hx.x+q0p*hy.x,hb=q1p*hx.y+q0p*hy.y;
            float hs=inversesqrt(max(max(dot(ht,ht),dot(hb,hb)),1e-14));normal=normalize(normal+(ht*(mark.x*2.-1.)+hb*(mark.y*2.-1.))*hs*.34*bald*deep*faceMask);float cavity=mix(1.,.72+.56*mark.z,bald*faceMask);
            skinWrap=vec3(.32,.23,.18)*(.5+.9*curve)*bald;skinGloss=mix(.75+.35*dent.z,.35,scalpMask)*deep*(1.-.45*dry)*min(cavity,1.1)*smoothstep(.1,.75,hollow)*(1.-.85*browHair)*(1.-.7*vFacial.z)*(1.+.95*sheen);
          #endif
        #endif`)
      .replace('#include <aomap_fragment>', man ? `
        // 凹處的光在皮膚之間多彈幾次，變暗時偏紅。
        vec3 shut=mix(vec3(1.),pow(vec3(max(hollow,.02)),vec3(.72,.82,.86)),bald);
        reflectedLight.indirectDiffuse*=shut*cavity;reflectedLight.indirectSpecular*=smoothstep(.15,.9,hollow)*skinGloss;reflectedLight.directDiffuse*=mix(vec3(1.),shut,.45)*mix(1.,cavity,.5);` : '#include <aomap_fragment>')
      .replace('#include <opaque_fragment>', `
        vec3 sv=normalize(vViewPosition);float facing=saturate(dot(normal,sv)),edge=1.-facing;
        // 光線在皮膚底下散開：明暗交界帶偏紅，暗部不會死黑。
        #if NUM_DIR_LIGHTS > 0
          #ifdef PHOTO
            float sl=dot(normal,directionalLights[0].direction);
            vec3 bleed=vec3(.34,.105,.055)*exp(-sl*sl*5.2)*smoothstep(-.55,.3,sl)*.3;
          #else
            float sl=dot(skinSoft,directionalLights[0].direction);
            vec3 bleed=vec3(.3,.07,.03)*exp(-sl*sl*7.)*${man ? '(.05+.2*curve)*shut' : '.16'};
          #endif
          outgoingLight+=diffuseColor.rgb*bleed*directionalLights[0].color*(1.-scalpMask);
        #endif
        outgoingLight+=diffuseColor.rgb*${man ? 'vec3(.085,.068,.06)*shut' : 'vec3(.085,.05,.04)'}*(1.-scalpMask);
        #ifdef PHOTO
        outgoingLight+=mgRim*mix(vec3(.8,.7,.66),diffuseColor.rgb,.5)*edge*edge*edge*.7;
        #else
        outgoingLight+=mgRim*mix(vec3(.8,.7,.66),diffuseColor.rgb,.6)*edge*edge*edge*${man ? '.24*hollow*(1.+sheen)' : '.3'};
        #endif
        #include <opaque_fragment>`)
    // 瀏海底下只照得到環境光，天光會讓額頭邊緣發灰發紫：透過頭髮的光偏暖，反光也少。
    if (man) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', softFringe()).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat veil=smoothstep(-.034,-.002,line)*smoothstep(.01,.035,vRest.y-1.689)*smoothstep(.03,.06,vRest.z)*(1.-scalpMask);reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(1.05,.98,.92),veil);reflectedLight.indirectSpecular*=1.-max(scalpMask*.85,veil*.6);reflectedLight.directSpecular*=1.-scalpMask*.5;reflectedLight.directSpecular=mix(reflectedLight.directSpecular,dot(reflectedLight.directSpecular,vec3(.3333))*vec3(1.12,1.,.86),.75*sheen);reflectedLight.indirectSpecular*=1.-.8*browHair;reflectedLight.indirectDiffuse*=1.-.35*browHair;vec3 beam=reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.004));reflectedLight.directDiffuse=mix(beam,vec3(dot(beam,vec3(.3333))),.85)*diffuseColor.rgb;')
  }
  m.customProgramCacheKey = () => 'human-skin' + (photo ? '-photo' : man ? '-man' : '')
  m.userData.ibl = 0
  return m
}

// 角膜的濕潤反光和上眼瞼的陰影都畫在眼球上，不必多疊一層透明殼。
export function eyeMaterial(look, body, iris) {
  const color = new T.Color((EYE_COLORS[look.e] ?? EYE_COLORS[0])[1]), [ex, ey] = body.eye
  // 商城的瞳孔色票很鮮豔，直接用會像發光的隱形眼鏡：降飽和度，亮色壓到接近真人虹膜的深淺。
  // 最深的膚色旁邊再暗一點、淡一點，瞳孔才不會搶眼。
  const grey = lumen(color), deep = 1 - smooth(lumen(skinTone(look)), .05, .1)
  color.lerp(new T.Color(grey, grey, grey), lerp(.24, .34, deep)).multiplyScalar(Math.min(1.9, lerp(.17, .147, deep) / grey) * (body.g === 'm' ? .9 : 1))
  const man = body.g === 'm'
  if (man && !look.e) color.multiplyScalar(.42) // 預設的咖啡色是東方人常見的深棕，其他眼色照色票
  const m = new T.MeshPhysicalMaterial({ map: texture('eye.webp'), vertexColors: true, roughness: iris ? .3 : .24, clearcoat: iris ? .35 : .8, clearcoatRoughness: .08 })
  m.color.copy(iris ? color : new T.Color(.88, .85, .83))
  m.onBeforeCompile = shader => {
    // vEye 是離瞳孔中心多遠（左右眼鏡射），vGaze 不鏡射，兩眼的眼神光才會在同一側。
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vEye,vGaze;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvEye=(vec2(abs(position.x),position.y)-vec2(${ex.toFixed(5)},${ey.toFixed(5)}))*1000./${body.scale.toFixed(4)};vGaze=vec2(vEye.x*sign(position.x),vEye.y);`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEye,vGaze;uniform mat3 normalMatrix;')
      // 虹膜的頂點色最亮到兩倍多，收斂一點才有深度。
      .replace('#include <color_fragment>', 'diffuseColor.rgb*=min(vColor.rgb,vec3(1.35));')
      .replace('#include <opaque_fragment>', `
      float lid=vEye.y-.105*vEye.x+.024*vEye.x*vEye.x,far=length(vEye);${man ? 'float small=smoothstep(.35,1.7,length(fwidth(vEye)));' : ''} // 畫面很小時（名片、手機）眼神光放大、陰影放淡，眼睛才有神
      float shadow=smoothstep(-1.2,5.4,lid),corner=smoothstep(7.,15.,abs(vEye.x));
      outgoingLight*=1.-shadow*${man ? iris ? 'mix(.5,.36,small)' : 'mix(.45,.3,small)' : iris ? '.6' : '.42'}-corner*${man ? '.16' : '.18'};
      // 虹膜外環往外變深，下半部透光比較亮。
      outgoingLight*=${iris ? 'mix(1.,.3,smoothstep(5.,7.2,far))*(1.+.5*smoothstep(1.5,-4.5,vEye.y)*smoothstep(2.2,3.6,far))' : 'mix(.25,1.,smoothstep(6.9,8.3,far))'};
      // 眼神光：角膜當成一顆小球，映出左上方的一盞燈，右下方再補一點柔光。
      vec3 cornea=normalize(normalMatrix*vec3(vGaze,sqrt(max(1.,90.-far*far)))),v=normalize(vViewPosition);
      float glint=smoothstep(${man ? 'mix(.9935,.978,small),mix(.9975,.992,small)' : '.9865,.994'},dot(cornea,normalize(v+vec3(-.41,.36,.84)))),fill=smoothstep(.95,1.,dot(cornea,normalize(v+vec3(.5,-.42,.76))));
      outgoingLight+=vec3(1.,.98,.95)*(glint*${man ? 'mix(.6,.8,small)' : '.85'}+fill*.07)*step(far,8.6);
      #include <opaque_fragment>`)
  }
  // 彩色的側燈打在角膜上會變成紫色光斑，收成中性。
  if (man) { const before = m.onBeforeCompile; m.onBeforeCompile = shader => { before(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nclearcoatSpecularDirect=vec3(dot(clearcoatSpecularDirect,vec3(.03)));reflectedLight.directSpecular=vec3(dot(reflectedLight.directSpecular,vec3(.04)));') } }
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
  const man = look.g !== 'f'
  // 純黑在球場燈光下會糊成一片，留一點底色才看得到髮絲。男生的黑髮壓得更深、更中性，亮的地方交給髮流的光帶，才不會像棕灰色。
  if (man && lumen(tint) < .03) tint.setRGB(.0125, .0112, .0112)
  else { tint.r = Math.max(tint.r, .026); tint.g = Math.max(tint.g, .0218); tint.b = Math.max(tint.b, .0225) }
  // 深髮色的光澤帶亮一點，才看得出髮流。中分和狼尾的分線正對主燈，髮根會亮成一塊灰白的斑，光帶減弱。
  const uniforms = { gloss: { value: man ? lerp(.13, .04, smooth(lumen(tint), .02, .25)) * ({ m2: .5, m4: .35 }[hairName(look)] ?? 1) : lerp(.1, .03, smooth(lumen(tint), .02, .25)) }, deep: { value: amber(tint) }, mgRim: light.rim, crown: { value: new T.Vector3(0, 1.86, -.02) }, sway: { value: new T.Vector2() } }
  const m = new T.MeshPhysicalMaterial({ map, color: tint, vertexColors: true, roughness: .7, side: T.DoubleSide, alphaToCoverage: true,
    // 髮絲邊緣的透明度只決定蓋住幾個取樣點，不寫進畫布，不然網頁底色會從縫裡透出來變成一條條淺線。
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor })
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 crown;uniform vec2 sway;varying vec3 vStrand;${man ? 'attribute vec4 strand;varying vec3 vRound,vHair;varying float vCalm;' : ''}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat loose=clamp((1.66-position.y)/.34,0.,1.);transformed.xz+=sway*loose*loose;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec3 flow=position-crown;flow=normalize(flow-objectNormal*dot(flow,objectNormal));${man ? `
      // 男生的髮束方向各不相同，光帶照每一束真正的走向算；整頂頭髮另外有一條圓順的法線，光才會連成一片，不會一片一片的。
      flow=strand.xyz;vCalm=strand.w;vHair=position;vec3 round=normalize(position-vec3(0.,1.66,.03));` : ''}`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      #ifdef USE_SKINNING
        flow=mat3(skinMatrix)*flow;${man ? 'round=mat3(skinMatrix)*round;' : ''}
      #endif
      vStrand=normalMatrix*flow;${man ? 'vRound=normalMatrix*round;' : ''}`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 mgRim,deep;uniform float gloss;varying vec3 vStrand;${man ? 'varying vec3 vRound,vHair;varying float vCalm;' : ''}`)
      .replace('#include <map_fragment>', `
        vec4 lock=texture2D(map,vMapUv);
        // 縮小時補回變薄的髮絲，邊緣交給多重取樣抹平。
        vec2 texel=vMapUv*vec2(textureSize(map,0));float mip=max(0.,.5*log2(max(dot(dFdx(texel),dFdx(texel)),dot(dFdy(texel),dFdy(texel)))));
        float cover=lock.a*(1.+mip*${man ? '.5' : '.25'});diffuseColor.a=saturate((cover-${man ? 'mix(.28,.38,smoothstep(.45,1.,vMapUv.y))' : '.3'})/max(fwidth(cover),.06)+.5);if(diffuseColor.a<.05)discard;
        float strandTone=min(lock.r,mix(.5,1.,smoothstep(.3,.95,lock.a)))*vColor.r*1.2;${man ? 'float cut=step(.5,vMapUv.x)*(1.-smoothstep(.045,.06,vHair.y-1.689));strandTone=min(strandTone,mix(1.,.4,cut));' : ''} // 貼圖右半、位置又低的是推短的細毛，底下的頭皮不發亮，它也不能比頭皮亮
        diffuseColor.rgb*=(.3+1.5*strandTone*strandTone+.25*strandTone)*mix(deep,vec3(1.),smoothstep(.55,1.05,strandTone));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // 貼圖的明暗當成髮絲起伏，讓光線在每一束上斷開。
        float near=(1.-smoothstep(.2,2.2,mip))*smoothstep(.55,.95,lock.a);
        if(near>.01){
          vec2 px=1.5/vec2(textureSize(map,0));float hu=texture2D(map,vMapUv+vec2(px.x,0.)).r-texture2D(map,vMapUv-vec2(px.x,0.)).r,hw=texture2D(map,vMapUv+vec2(0.,px.y)).r-texture2D(map,vMapUv-vec2(0.,px.y)).r;
          vec3 q0=dFdx(vViewPosition),q1=dFdy(vViewPosition);vec2 s0=dFdx(vMapUv),s1=dFdy(vMapUv);
          vec3 q1p=cross(q1,normal),q0p=cross(normal,q0),ht=q1p*s0.x+q0p*s1.x,hb=q1p*s0.y+q0p*s1.y;
          float hs=inversesqrt(max(max(dot(ht,ht),dot(hb,hb)),1e-12));
          normal=normalize(normal+(ht*hu+hb*hw)*hs*1.1*near);
        }${man ? 'normal=normalize(mix(normal,normalize(vRound),.8));' : ''}`)
      // 男生的短髮髮束短、縫多，藍紫色的環境光照在暗處會變成一塊塊斑，所以反光染成髮色、縫裡減弱。
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${man ? `
        vec3 dye=mix(vec3(1.),diffuseColor.rgb/max(max(diffuseColor.r,diffuseColor.g),max(diffuseColor.b,.001)),.6);
        reflectedLight.indirectSpecular*=dye*smoothstep(.1,.8,vColor.r);reflectedLight.directSpecular=dot(reflectedLight.directSpecular,vec3(.3333))*dye*.4;
        // 冷色的背光照在黑髮上會變成一塊藍，收回中性。
        float body=dot(diffuseColor.rgb,vec3(.3333));vec3 hue=mix(dye,diffuseColor.rgb/max(body,.001),smoothstep(.05,.2,body)*.65);float plain=dot(reflectedLight.directDiffuse,vec3(.3333));reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,plain*hue,.9);plain=dot(reflectedLight.indirectDiffuse,vec3(.3333));reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,plain*hue,.8);` : ''}`)
      .replace('#include <opaque_fragment>', man ? `
        // 兩道順著髮流的光：靠髮根一側是窄的白光，靠髮尾一側是寬的、帶髮色的光。方向和明暗都用附近髮束的平均，光帶跨過髮束連成一道弧，髮絲的深淺只讓它微微錯開。
        // 髮流亂的地方（髮旋）、後腦和兩側推短的地方不發亮。只有正對反光角度的那一面亮，背向主燈的半邊才不會整片發灰。
        vec3 hv=normalize(vViewPosition),hn=normalize(vRound),st=normalize(vStrand);st=normalize(st-hn*dot(st,hn)*.85);
        float slip=(lock.r-.55)*.42,band=smoothstep(.4,.8,length(vStrand))*mix(.15,1.,smoothstep(-.06,.03,vHair.z))*smoothstep(.02,.07,vHair.y-1.689)*(1.-cut),shine=gloss*band;
        vec3 st1=normalize(st+hn*(slip+.08)),st2=normalize(st+hn*(slip-.16));
        #if NUM_DIR_LIGHTS > 0
          vec3 hl,hh,glow;float t1,t2,lit;
          #pragma unroll_loop_start
          for(int i=0;i<NUM_DIR_LIGHTS;i++){
            hl=directionalLights[i].direction;hh=normalize(hl+hv);glow=mix(directionalLights[i].color,vec3(dot(directionalLights[i].color,vec3(.3333))),.85);t1=dot(st1,hh);t2=dot(st2,hh);lit=smoothstep(.62,1.,dot(hn,hh))*smoothstep(.12,.6,vCalm)*mix(.05,1.,smoothstep(-.45,.45,dot(hl,hv)));
            outgoingLight+=glow*lit*(vec3(1.,.98,.96)*shine*pow(max(0.,1.-t1*t1),90.)*(.15+2.*lock.r*lock.r)+(diffuseColor.rgb+vec3(.004))*.6*band*pow(max(0.,1.-t2*t2),14.));
          }
          #pragma unroll_loop_end
        #endif
        // 天光落在髮絲上的細亮，光帶以外的地方才不會糊成一塊黑。
        outgoingLight+=(diffuseColor.rgb*.2+vec3(.0065)*(1.-smoothstep(.02,.2,dot(diffuseColor.rgb,vec3(.3333)))))*band*lock.r*lock.r*smoothstep(-.3,.8,hn.y+.35*hn.z)*vCalm;
        // 後腦照不到主燈，只靠天光：每一絲留一點亮，黑髮才看得出層次。
        float sky=min(1.,dot(reflectedLight.indirectDiffuse,vec3(.3333))/max(dot(diffuseColor.rgb,vec3(.3333)),.001));
        outgoingLight+=(diffuseColor.rgb*.8+vec3(.2,.194,.196)*(1.-smoothstep(.02,.2,dot(diffuseColor.rgb,vec3(.3333)))))*sky*(1.-smoothstep(-.05,.04,vHair.z))*lock.r*lock.r*(.25+.75*saturate(dot(hn,hv)))*smoothstep(.02,.45,vColor.r);
        float hedge=1.-saturate(dot(normal,hv));
        outgoingLight+=mgRim*mix(vec3(.06)*dye,diffuseColor.rgb,.7)*hedge*hedge*.5*(1.-.7*cut);
        #include <opaque_fragment>` : `
        vec3 hv=normalize(vViewPosition),st=normalize(vStrand+normal*(strandTone-.6)*.5);
        #if NUM_DIR_LIGHTS > 0
          vec3 hl=directionalLights[0].direction,hh=normalize(hl+hv);float th=dot(st,hh),lit=saturate(dot(normal,hl)*.65+.35);
          float s1=pow(sqrt(max(0.,1.-th*th)),46.),th2=dot(normalize(st+normal*.2),hh),s2=pow(sqrt(max(0.,1.-th2*th2)),22.);
          outgoingLight+=directionalLights[0].color*lit*strandTone*strandTone*(vec3(1.,.96,.93)*gloss*s1+(diffuseColor.rgb+vec3(.004))*.3*s2);
        #endif
        float hedge=1.-saturate(dot(normal,hv));
        outgoingLight+=mgRim*mix(vec3(.12),diffuseColor.rgb,.7)*hedge*hedge*.7;
        #include <opaque_fragment>`)
  }
  m.userData.sway = uniforms.sway
  m.customProgramCacheKey = () => 'human-hair' + (man ? '-man' : '')
  m.userData.ibl = 0
  return m
}

// ---------- 身體零件 ----------

// 男女各六款髮型，順序和商城的角色設定相同。男生的小平頭（3）沒有髮片，用短毛層。
export const hairName = look => (look.g === 'f' ? 'f' : 'm') + (look.h >= 0 && look.h < 6 ? look.h : 0)
export const BUZZ = 'm3'
const LEVEL = ['m2', 'm4']
const hairs = new Map([[BUZZ, []]])
export function loadHairFor(look) {
  const name = hairName(look)
  if (hairs.has(name)) return Promise.resolve()
  return json(`hair-${name}.json`).then(list => Promise.all(list.map(raw => { const map = texture(raw.map); return map.ready.then(() => { const tone = unpack(raw.tone), color = new Uint8Array(tone.length * 3); tone.forEach((v, i) => color.fill(v, i * 3, i * 3 + 3)); const position = unpack(raw.position), uv = unpack(raw.uv), index = unpack(raw.index); return { map, position, uv, index, tone, strand: look.g === 'f' ? null : strands(position, uv, index, tone), normal: unpack(raw.normal), joints: unpack(raw.joints), weights: unpack(raw.weights), color } }) }))).then(list => hairs.set(name, list))
}
// 算光用的髮流：每個頂點附近兩公分的髮束平均往哪裡長（xyz）、平均多亮（w）。髮片各自的方向和深淺會把光帶切成一格一格，平均過才會連成一道弧。往左和往右的分開平均，分線兩邊才不會互相抵消。
function strands(P, uv, index, tone, size = .02) {
  const n = P.length / 3, own = new Float32Array(P.length), out = new Float32Array(n * 4), cells = new Map(), key = (x, y, z, s) => ((x + 64) * 65536 + (y + 64) * 256 + z + 64) * 2 + s
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]], u1 = uv[b * 2] - uv[a * 2], v1 = uv[b * 2 + 1] - uv[a * 2 + 1], u2 = uv[c * 2] - uv[a * 2], v2 = uv[c * 2 + 1] - uv[a * 2 + 1], s = Math.sign(u1 * v2 - u2 * v1) // 貼圖的直向就是髮絲的走向
    const d = [0, 1, 2].map(k => ((P[c * 3 + k] - P[a * 3 + k]) * u1 - (P[b * 3 + k] - P[a * 3 + k]) * u2) * s), l = Math.hypot(...d) || 1
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) own[v * 3 + k] += d[k] / l
  }
  const at = i => [P[i * 3] / size, (P[i * 3 + 1] - 1.7) / size, P[i * 3 + 2] / size]
  for (let i = 0; i < n; i++) {
    const p = at(i), k = key(...p.map(Math.round), +(own[i * 3] > 0)), l = Math.hypot(own[i * 3], own[i * 3 + 1], own[i * 3 + 2]) || 1
    for (let j = 0; j < 3; j++) own[i * 3 + j] /= l
    if (!cells.has(k)) cells.set(k, [0, 0, 0, 0, 0, 0, 0, 0])
    const c = cells.get(k); for (let j = 0; j < 3; j++) { c[j] += own[i * 3 + j]; c[j + 4] += p[j] } c[3] += tone[i] / 255; c[7]++
  }
  for (let i = 0; i < n; i++) {
    const p = at(i), [x, y, z] = p.map(Math.round); let all = 0
    for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) for (let c = -2; c < 3; c++) for (const s of [0, 1]) { const q = cells.get(key(x + a, y + b, z + c, s)); if (!q) continue; const same = (own[i * 3] * q[0] + own[i * 3 + 1] * q[1] + own[i * 3 + 2] * q[2]) / q[7], w = (.12 + Math.max(0, same)) * Math.exp(-((p[0] - q[4] / q[7]) ** 2 + (p[1] - q[5] / q[7]) ** 2 + (p[2] - q[6] / q[7]) ** 2) / 1.6) * q[7]; all += w; for (let k = 0; k < 4; k++) out[i * 4 + k] += q[k] / q[7] * w }
    for (let k = 0; k < 4; k++) out[i * 4 + k] /= all
    // 附近的髮束各走各的（刺蝟頭、捲毛）就照自己的方向，一撮一撮才分得開。
    const free = .95 * (1 - Math.min(1, 1.15 * Math.hypot(out[i * 4], out[i * 4 + 1], out[i * 4 + 2]))); for (let k = 0; k < 3; k++) out[i * 4 + k] += own[i * 3 + k] * free
  }
  return out
}
export const creases = stage => { const map = texture('folds.webp', { srgb: false }); return map.ready.then(() => { if (map.image) stage.folds.value = map }) }
export const hairReady = look => hairs.has(hairName(look))
export const textures = g => Promise.all(['skin.webp', 'eye.webp', 'teeth.webp', ...g === 'm' ? [] : ['face-f.webp']].map(n => texture(n).ready).concat(texture('skin-n.webp', { srgb: false }).ready, ...g === 'm' ? HEAD.map(([n, srgb]) => photoOf(n, srgb).ready) : []))

const buffer = (list, size) => new T.BufferAttribute(list, size)
const shared = g => { g.userData.shared = true; return g }
export function bodyParts(body) {
  const { raw } = body, eye = part => { const p = raw[part], g = new T.BufferGeometry(); g.setAttribute('position', buffer(unpack(p.position), 3)); g.setAttribute('normal', buffer(Float32Array.from(unpack(p.normal), v => v / 127), 3)); g.setAttribute('uv', buffer(unpack(p.uv), 2)); g.setAttribute('color', buffer(Float32Array.from(unpack(p.color), v => v / 255 * 3), 3)); g.setIndex(buffer(unpack(p.index), 1)); return shared(g) }
  const liner = new T.BufferGeometry(), l = raw.liner, lp = unpack(l.position), close = sparse(l.blink, lp.length / 3)
  // 眼線淡一點，眼尾不拉長。男生只留睫毛的陰影，不像化了妝。
  liner.setAttribute('position', buffer(lp, 3)); liner.setAttribute('color', buffer(Float32Array.from(unpack(l.color), (v, i) => v / 255 * (i % 4 === 3 ? (body.g === 'f' ? .95 : .92) * (1 - (body.g === 'f' ? .55 : .25) * smooth(Math.abs(lp[(i - 3) / 4 * 3]) - body.eye[0], .0125, .019)) : 1)), 4)); liner.setIndex(buffer(unpack(l.index), 1))
  liner.morphTargetsRelative = true
  liner.morphAttributes.position = [1, -1].map(s => buffer(close.map((v, i) => Math.sign(lp[i - i % 3]) === s ? v : 0), 3))
  // 笑的時候下眼瞼往上推，下緣的線要跟著同一塊皮膚走。
  const lift = new Float32Array(lp.length), near = [], { position: P } = body, lids = []
  for (let v = 0; v < body.count; v++) if (Math.hypot(Math.abs(P[v * 3]) - body.eye[0], P[v * 3 + 1] - body.eye[1]) < .024 && P[v * 3 + 2] > body.eye[2] - .03) lids.push(v)
  for (let i = 0; i < lp.length; i += 3) { let best = 9, at = 0; for (const v of lids) { const d = Math.hypot(P[v * 3] - lp[i], P[v * 3 + 1] - lp[i + 1], P[v * 3 + 2] - lp[i + 2]); if (d < best) { best = d; at = v } } near.push(at); for (let c = 0; c < 3; c++) lift[i + c] = body.morph.smile[at * 3 + c] }
  liner.morphAttributes.position.push(buffer(lift, 3))
  // 男生的眼皮沿著眼球的弧度往下走，摺痕閉眼時攤平。
  if (l.arc) {
    const arc = sparse(l.arc, lp.length / 3), wink = new Float32Array(lp.length)
    for (let i = 0; i < lp.length; i += 3) for (let c = 0; c < 3; c++) wink[i + c] = body.morph.wink[near[i / 3] * 3 + c]
    liner.morphAttributes.position.push(...[1, -1].map(s => buffer(arc.map((v, i) => Math.sign(lp[i - i % 3]) === s ? v : 0), 3)), buffer(wink, 3))
    liner.setAttribute('fold', buffer(Float32Array.from(unpack(l.fold)), 1))
  }
  const t = raw.teeth, teeth = new T.BufferGeometry(), tp = unpack(t.position)
  teeth.setAttribute('position', buffer(tp, 3)); teeth.setAttribute('normal', buffer(Float32Array.from(unpack(t.normal), v => v / 127), 3)); teeth.setAttribute('uv', buffer(unpack(t.uv), 2)); teeth.setIndex(buffer(unpack(t.index), 1))
  teeth.morphTargetsRelative = true
  teeth.morphAttributes.position = [buffer(tp.map((v, i) => i % 3 === 1 && v < t.upper ? -.0048 : i % 3 === 2 && tp[i - 1] < t.upper ? -.0012 : 0), 3)]
  // 皮膚的頂點資料所有人共用，每個人只換要畫哪些面。
  const n = body.count, facial = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) { facial[i * 4] = body.mask[i * 2]; facial[i * 4 + 1] = body.mask[i * 2 + 1]; facial[i * 4 + 2] = body.ear ? body.ear[i] / 255 : scalpAt(body, i); if (body.ao) facial[i * 4 + 3] = body.ao[i] / 255 }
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
// 做出這個表情時法線差多少。只重算有動到的三角形，貼圖接縫兩側共用同一條。
function bent({ position: P, index }, move) {
  const n = P.length / 3, moved = new Uint8Array(n), first = new Map(), weld = new Uint32Array(n), out = new Float32Array(P.length)
  for (let i = 0; i < n; i++) if (P[i * 3 + 1] > 1.5) { const key = [0, 1, 2].map(c => Math.round(P[i * 3 + c] * 2e4)).join(); if (!first.has(key)) first.set(key, i); weld[i] = first.get(key); if (move[i * 3] || move[i * 3 + 1] || move[i * 3 + 2]) moved[weld[i]] = 1 }
  const a = new Float64Array(P.length), b = new Float64Array(P.length), touched = new Uint8Array(n)
  const add = (sum, t, at) => {
    const [A, B, C] = t.map(at), u = B.map((v, c) => v - A[c]), w = C.map((v, c) => v - A[c]), x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    for (const v of t) for (let c = 0; c < 3; c++) sum[weld[v] * 3 + c] += x[c]
  }
  const rest = v => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], posed = v => [0, 1, 2].map(c => P[v * 3 + c] + move[v * 3 + c])
  for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]]; if (t.some(v => moved[weld[v]])) for (const v of t) touched[weld[v]] = 1 }
  for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]]; if (t.some(v => touched[weld[v]])) { add(a, t, rest); add(b, t, posed) } }
  const unit = (sum, w) => { const l = Math.hypot(sum[w], sum[w + 1], sum[w + 2]) || 1; return [sum[w] / l, sum[w + 1] / l, sum[w + 2] / l] }
  for (let i = 0; i < n; i++) if (touched[weld[i]]) { const w = weld[i] * 3, p = unit(a, w), q = unit(b, w); for (let c = 0; c < 3; c++) out[i * 3 + c] = q[c] - p[c] }
  return out
}
// tuck 是每個頂點往身體裡收多少（0 到 1）：衣服蓋住的皮膚收進去，領口袖口邊才不會穿出來。
// 收的方向用綁定姿勢的法線；到了著色器這一步 objectNormal 已經跟著骨架轉過，轉身揮棒時反而會把皮膚往外推。
export function skinGeometry(body, index, tuck) {
  const g = new T.BufferGeometry(), { skin } = body.shared
  for (const [k, a] of Object.entries(skin)) g.setAttribute(k, a)
  g.setAttribute('tuck', new T.BufferAttribute(tuck ?? new Uint8Array(body.count), 1, true))
  g.morphTargetsRelative = true
  const keys = KEYS.filter(k => body.morph[k])
  g.morphAttributes.position = body.shared.morph ??= keys.map(k => buffer(body.morph[k], 3))
  // 男生的表情幅度大，明暗要跟著臉的形狀變，不然臉頰推上去也看不出來。
  if (body.morph.wink) g.morphAttributes.normal = body.shared.bend ??= keys.map(k => buffer(bent(body, body.morph[k]), 3))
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
  white.color.multiplyScalar(body.g === 'm' ? lerp(1.5, 2.4, smooth(lumen(skinTone(look)), .05, .3)) : 1.8)
  add(parts.sclera, white, 'sclera').receiveShadow = true
  add(parts.iris, color, 'iris').receiveShadow = true
  const liner = add(parts.liner, linerMaterial(!!parts.liner.attributes.fold), 'liner')
  liner.renderOrder = 1
  const teeth = add(parts.teeth, teethMaterial(), 'teeth')
  teeth.visible = false
  for (const h of hairs.get(hairName(look)) ?? []) {
    const g = new T.BufferGeometry(), whole = (list, size) => new T.BufferAttribute(list, size, true)
    g.setAttribute('position', buffer(press ? pressed(h, body, press, hatted) : h.position, 3)); g.setAttribute('normal', whole(h.normal, 3)); g.setAttribute('uv', buffer(h.uv, 2)); g.setAttribute('color', whole(h.color, 3)); g.setAttribute('skinIndex', buffer(h.joints, 4)); g.setAttribute('skinWeight', whole(h.weights, 4)); g.setIndex(buffer(h.index, 1))
    if (h.strand) g.setAttribute('strand', buffer(h.strand, 4))
    const mesh = skinned(g, hairMaterial(look, h.map), 'hair')
    mesh.material.userData.own = true
  }
}
// 戴帽子時，帽緣以上的頭髮往頭皮收，不會從帽子裡穿出來。
function pressed(h, body, { line, deep = .002, bands = [] }, hatted) {
  const P = Float32Array.from(h.position), [, ey] = body.eye, cz = .055, sy = .66
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1] - ey, z = P[i + 2] - cz, a = Math.atan2(x, z), r = Math.hypot(x, z)
    let old = y / sy, room = 1
    // 瀏海只從帽緣露出一點點髮尾，會像貼在額頭上的碎屑：短的收進帽子裡，長的照樣垂下來。
    if (line && hatted && body.g === 'm' && Math.abs(a) < 1.2) { const drop = line(a) - old; if (drop > 0 && drop < .045) { const up = drop * (1 - smooth(drop, .012, .045)); old += up; P[i + 1] += up * sy } }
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
const lashes = []
let enamel
function linerMaterial(folds) {
  if (lashes[+folds]) return lashes[+folds]
  const m = lashes[+folds] = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
  // 眼皮摺閉眼時攤平變淡，和同一側的眨眼一起走。
  if (folds) m.onBeforeCompile = shader => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float fold;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.a*=1.-.9*fold*smoothstep(.1,.85,morphTargetInfluences[position.x>0.?0:1]);') }
  return m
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

const MOODS = { calm: {}, still: {}, blink: { blinkL: 1, blinkR: 1 }, happy: { smile: .85, jaw: 0, brow: .3 }, wink: { smile: .8, jaw: 0, brow: .2, blinkL: 1, blinkR: .03, wink: 1 } }
const KEYS = ['blinkL', 'blinkR', 'jaw', 'smile', 'brow', 'wink', 'arcL', 'arcR'] // 後三個只有男生有
// 男生：平常眼皮微微蓋住虹膜上緣、眉頭放鬆、嘴角若有似無，專注感靠上眼皮的陰影，不靠瞇眼；笑起來放得更開，對比才明顯。
const COOL = { smile: .04, brow: .06, blinkL: .012, blinkR: .012 }
const HIS = { calm: COOL, still: COOL, happy: { smile: 1, brow: .35 }, wink: { smile: .72, brow: .1, blinkL: 1, blinkR: .03, wink: 1 } }
export function expression(skin, root, seed = 1) {
  const now = Object.fromEntries(KEYS.map(k => [k, 0])), find = name => { let m = null; root.traverse(o => { if (o.name === name) m = o }); return m }, liner = find('liner'), teeth = find('teeth'), iris = find('iris'), live = createMood(seed), sways = [], spring = { x: 0, z: 0, vx: 0, vz: 0 }
  root.traverse(o => { if (o.name === 'hair') sways.push(o.material.userData.sway) })
  skin.updateMorphTargets()
  return {
    update(mood, time, dt) {
      const moods = skin.morphTargetInfluences.length > 5 ? { ...MOODS, ...HIS } : MOODS, goal = moods[mood] ?? moods.calm, k = dt > 0 ? 1 - Math.exp(-dt * 11) : 1
      const own = live(time, dt), alive = mood === 'still' ? 0 : 1, blink = own.lid * alive
      for (const key of KEYS) { now[key] += ((goal[key] ?? 0) - now[key]) * k }
      const L = Math.max(now.blinkL, blink), w = skin.morphTargetInfluences, R = Math.max(w.length > 5 ? now.blinkR * (1 - now.wink) : now.blinkR, blink)
      w[0] = L; w[1] = R; w[2] = now.jaw; w[3] = Math.max(now.smile, own.smile * (w.length > 5 ? .15 : .5) * alive); w[4] = now.brow
      const man = w.length > 5, mid = v => 6.75 * v * v * (1 - v)
      if (man) { w[5] = now.wink; w[6] = mid(L); w[7] = mid(R) }
      if (liner) { liner.morphTargetInfluences[0] = L; liner.morphTargetInfluences[1] = R; liner.morphTargetInfluences[2] = w[3]; if (man) { liner.morphTargetInfluences[3] = w[6]; liner.morphTargetInfluences[4] = w[7]; liner.morphTargetInfluences[5] = w[5] } }
      if (iris) { iris.morphTargetInfluences[0] = own.x * alive; iris.morphTargetInfluences[1] = own.y * alive - (man ? .13 * Math.min(L, R) : 0) } // 眨眼時眼珠略往下轉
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
