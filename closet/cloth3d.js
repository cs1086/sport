// 3D 紙娃娃的布料與造型工具。商城的 63 種主題在這裡變成會反光、會流動的材質，
// 印花直接沿用 2D 紙娃娃的圖樣，球場上和商城看到的是同一塊布。
// 'three' 由各遊戲頁面的 importmap 提供，模型和遊戲共用同一份函式庫。
import * as T from 'three'
import { PATTERNS } from './paint.js?v=8'

const { PI, sin, cos, sqrt, max, min, abs } = Math
export const TAU = PI * 2
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const lerp = (a, b, t) => a + (b - a) * t
export const clamp = (x, a = 0, b = 1) => max(a, min(b, x))
export const ease = (x, a = 0, b = 1) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const shade = (hex, k) => '#' + new T.Color(hex).multiplyScalar(k).getHexString()
export const blend = (a, b, k) => '#' + new T.Color(a).lerp(new T.Color(b), k).getHexString()

// 所有會動的布料共用一個時鐘；輪廓光由球場的燈光設定。
export const stage = {
  time: { value: 0 },
  rim: { value: new T.Color(0xffffff).multiplyScalar(.45) },
  // 布料皺褶的法線圖，載入前先用一張平的。
  folds: { value: null },
}
{ const flat = new T.DataTexture(new Uint8Array([128, 128, 242, 255]), 1, 1); flat.needsUpdate = true; stage.folds.value = flat }

// ---------- 印花 ----------

// 紙娃娃的 1 個單位在真人比例的衣服上約 0.8 公分。
const UNIT = .0082
const tiles = new Map(), loading = new Set()
// 印花都畫好了嗎？名片和選單的靜態畫面要等它。
export const printed = () => Promise.all(loading)
// 賽車線要落在衣服正中央，3D 版的圖樣以布料中心線為原點。
const CENTRED = { racing: c => ({ w: 62, h: 12, body: `<rect x="3" width="3.4" height="12" fill="${c[4]}"/><rect x="55.6" width="3.4" height="12" fill="${c[4]}"/>` }) }
// 織法類的圖樣在真人身上要縮到布紋的大小。
const FINE = { denim: .075 }
function patternTexture(theme) {
  const make = CENTRED[theme.pattern] ?? PATTERNS[theme.pattern]
  if (!make) return null
  const key = theme.pattern + theme.c.join()
  if (tiles.has(key)) return tiles.get(key)
  const { w, h, body, rotate = 0, opacity = 1 } = make(theme.c)
  const fine = FINE[theme.pattern] ?? 1, out = { map: null, size: new T.Vector2(w * UNIT * fine, h * UNIT * fine), turn: rotate * PI / 180 }
  tiles.set(key, out)
  if (typeof document === 'undefined') return out
  const px = w > 100 ? [512, 32] : [256, Math.round(256 * h / w)]
  const canvas = document.createElement('canvas')
  canvas.width = px[0]
  canvas.height = px[1]
  out.map = new T.CanvasTexture(canvas)
  out.map.colorSpace = T.SRGBColorSpace
  out.map.wrapS = out.map.wrapT = T.RepeatWrapping
  out.map.anisotropy = 8
  const image = new Image(), wait = new Promise(done => {
    image.onload = () => {
      canvas.getContext('2d').drawImage(image, 0, 0, px[0], px[1])
      out.map.needsUpdate = true
      done()
    }
    image.onerror = done
  })
  loading.add(wait)
  wait.then(() => loading.delete(wait))
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px[0]}" height="${px[1]}" viewBox="0 0 ${w} ${h}"><g opacity="${opacity}">${body}</g></svg>`)
  return out
}

// ---------- 材質 ----------

// 皺褶：法線往貼圖記錄的方向偏，凹處變暗。vFold 是 [圖上座標, 強度]。
const CREASE = `
  vec3 mgCrease(vec3 n,out float ao){
    // 取樣和微分要放在分支外面，不然強度剛好歸零的邊界會出現黑點。
    vec3 m=texture2D(folds,vFold.xy).xyz,q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 st0=dFdx(vFold.xy),st1=dFdy(vFold.xy);
    ao=1.;if(vFold.z<.01)return n;
    ao=mix(1.,m.z*1.052,min(1.,vFold.z));
    vec2 s=m.xy*2.-1.;s*=vFold.z*1.15/sqrt(max(.18,1.-dot(s,s)));
    vec3 q1p=cross(q1,n),q0p=cross(n,q0),t=q1p*st0.x+q0p*st1.x,b=q1p*st0.y+q0p*st1.y;
    float det=max(dot(t,t),dot(b,b)),k=det<1e-20?0.:inversesqrt(det);
    return normalize(n+t*(s.x*k)+b*(s.y*k));}`
const NOISE = `
  float mgH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float mgN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(mix(mgH(i),mgH(i+vec3(1,0,0)),f.x),mix(mgH(i+vec3(0,1,0)),mgH(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(mgH(i+vec3(0,0,1)),mgH(i+vec3(1,0,1)),f.x),mix(mgH(i+vec3(0,1,1)),mgH(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float mgF(vec3 p){return mgN(p)*.55+mgN(p*2.1+3.7)*.3+mgN(p*4.3+9.1)*.15;}
  vec3 mgRamp(vec3 a,vec3 b,vec3 c,vec3 d,float t,float s,float u){
    return t<s?mix(a,b,t/s):t<u?mix(b,c,(t-s)/(u-s)):mix(c,d,(t-u)/(1.-u));}
  vec3 mgRainbow(float h){vec3 k=abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.;return mix(vec3(1.),clamp(k,0.,1.),.74)*vec3(1.,.9,1.);}`

// 每種做工回傳布料底色 base 和自體發光 lit。ndv 是正對鏡頭的程度，
// q 是衣服展開前的身體座標，不會隨動作滑動；vh 由上往下 0 到 1。
const FINISH = {
  plain: 'base=c0;',
  soft: 'base=mgRamp(c2,c0,c0,c1,vh,.42,.5);',
  satin: 'base=mix(c1,c0,smoothstep(.08,.58,ndv));base=mix(base,c2,smoothstep(.7,.97,ndv)*.55);',
  metal: `float h=refl.y*.5+.5;base=mix(c1*.42,c0,smoothstep(.16,.47,h));
    base=mix(base,min(c2*1.22,vec3(1.15)),smoothstep(.5,.6,h)*(1.-smoothstep(.68,.88,h)));base=mix(base,c0*.86,smoothstep(.88,1.,h));
    base*=.93+.14*mgN(q*60.);lit=mix(c0,c2,.35)*(.1+.1*smoothstep(.4,.62,h));`,
  velvet: 'base=mix(c0*.82,c2,pow(1.-ndv,1.8)*.9);base=mix(base,c1,smoothstep(.72,1.,ndv)*.5);',
  pearl: `float b=.5+.5*cos(6.2831*(ndv*1.25+q.y*1.1));base=mix(c0,mix(c3,c4,b),.1*b+.34*pow(1.-ndv,1.2));
    base=mix(base,c2,smoothstep(.8,1.,ndv)*.4);`,
  crystal: `vec3 cell=floor(q*31.);float f=mgH(cell),g=mgH(cell+7.7);
    float flash=pow(.5+.5*sin(f*40.+refl.x*7.+refl.y*9.),6.);
    base=mix(c1,c0,.35+.65*f);base=mix(base,c3,.4*g*(1.-ndv));base+=vec3(.5)*flash;lit=c3*.1+vec3(.3)*flash*g;`,
  sunset: 'base=mgRamp(c2,c0,c1,c4,vh,.36,.74);',
  ocean: 'base=mgRamp(c2,c0,c0,c4,vh,.4,.48);base*=.94+.12*sin(q.y*40.+sin(q.x*18.+time)*2.);',
  phoenix: 'base=mgRamp(c2,c0,c0,c1,vh,.4,.5);lit=base*(.1+.08*sin(time*3.+q.y*12.));',
  galaxy: `float n=mgF(q*6.5+vec3(0.,time*.03,time*.02)),m=mgF(q*11.+4.);
    base=mix(c1,c0,smoothstep(.25,.62,n));base=mix(base,c2,smoothstep(.5,.82,m)*.75);base=mix(base,c4,smoothstep(.62,.9,n)*.5);
    lit=base*.22;
    for(int i=0;i<2;i++){vec3 p=q*(i==0?46.:27.)+float(i)*5.3;vec3 id=floor(p);float r=mgH(id);
      vec3 o=vec3(mgH(id+1.3),mgH(id+2.9),mgH(id+4.1))*.5-.25;
      float s=smoothstep(i==0?.2:.24,0.,length(fract(p)-.5-o))*step(.8,r)*(.45+.55*sin(time*(1.2+r*3.)+r*50.));
      base+=vec3(s);lit+=vec3(s)*.9;}`,
  chaos: `float n=mgF(q*8.+vec3(0.,-time*.22,time*.05));base=mix(c1,c0,smoothstep(.2,.75,n));
    float vein=smoothstep(.05,0.,abs(n-.5));base=mix(base,c3,vein*.8);lit=c3*vein*(.8+.5*sin(time*2.6+q.y*7.));`,
  aurora: `float w=q.y*5.+sin(q.x*9.+time*.7)*.9+q.z*3.+time*.5;
    base=mix(mix(c0,c4,.5+.5*sin(w)),mix(c1,c2,.5+.5*sin(w*1.7+2.)),.5+.5*sin(w*.6+1.));lit=base*.26;`,
  holo: 'base=mgRainbow(fract(ndv*.75+q.y*.95+q.x*.7+q.z*.4+time*.08));base=mix(base,vec3(1.),smoothstep(.86,1.,ndv)*.3);lit=base*.2;',
  genesis: `float w=q.y*4.+q.x*5.+time*.4;base=mix(c0,vec3(1.,.87,.52),.55*smoothstep(.35,1.,sin(w)*.5+.5));
    base=mix(base,c4,.3*smoothstep(.5,1.,sin(w*1.4+2.)*.5+.5));lit=base*.16;`,
}
const PHYSICAL = {
  plain: { roughness: .82, sheen: .22 }, soft: { roughness: .8, sheen: .35 }, satin: { roughness: .36, clearcoat: .35, clearcoatRoughness: .3 },
  metal: { roughness: .26, metalness: .35, clearcoat: .8, clearcoatRoughness: .14 }, velvet: { roughness: .9, sheen: .5 },
  pearl: { roughness: .3, clearcoat: .9, clearcoatRoughness: .18 }, crystal: { roughness: .1, clearcoat: 1, clearcoatRoughness: .05 },
  sunset: { roughness: .7, sheen: .3 }, ocean: { roughness: .5, clearcoat: .3 }, phoenix: { roughness: .55, clearcoat: .3 },
  galaxy: { roughness: .42, clearcoat: .6, clearcoatRoughness: .2 }, chaos: { roughness: .5, clearcoat: .5 },
  aurora: { roughness: .4, clearcoat: .6 }, holo: { roughness: .22, clearcoat: 1, clearcoatRoughness: .1 }, genesis: { roughness: .32, clearcoat: .8 },
}
const finishes = Object.keys(FINISH)

function fabricShader(material, key, { uniforms, before, body, glow = '', weave = '0.', inside = '' }) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { time: stage.time, mgRim: stage.rim, folds: stage.folds })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 rest,fold;varying vec3 vRest,vFold;varying vec2 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=rest;vCloth=uv;vFold=fold;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float time;uniform vec3 mgRim;uniform sampler2D folds;varying vec3 vRest,vFold;varying vec2 vCloth;${before}${CREASE}${NOISE}`)
      .replace('#include <color_fragment>', `
        vec3 mgView=normalize(vViewPosition),mgNormal=normalize(vNormal);
        if(dot(mgNormal,mgView)<0.)mgNormal=-mgNormal;
        // 手臂抬高時腋下的布被拉得很斜，跟著骨頭轉的法線和布面真正的朝向差太多，
        // 正對鏡頭的布會被當成輪廓而發白。差太多的地方改用布面自己的朝向。
        vec3 mgFace=cross(dFdx(vViewPosition),dFdy(vViewPosition));mgFace*=(dot(mgFace,mgView)<0.?-1.:1.)/max(length(mgFace),1e-12);
        float mgTrue=smoothstep(.15,.6,dot(mgNormal,mgFace));mgNormal=normalize(mix(mgFace,mgNormal,mgTrue));
        float mgAo;mgNormal=mgCrease(mgNormal,mgAo);
        float ndv=saturate(dot(mgNormal,mgView));
        vec3 refl=reflect(-mgView,mgNormal),q=vRest,base=vec3(1.),lit=vec3(0.);
        ${body}
        // 近看有織紋，拉遠就淡掉。
        vec2 mgWeave=vCloth*3600.;float mgNear=1.-smoothstep(.5,1.7,max(fwidth(mgWeave.x),fwidth(mgWeave.y)));
        diffuseColor.rgb*=base*vColor.rgb*mgAo*(1.+${weave}*mgNear*sin(mgWeave.x)*sin(mgWeave.y));${inside}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(vFold.z>.01||mgTrue<1.)normal=mgNormal;')
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normal;\n#endif')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lit*vColor.rgb;')
      .replace('#include <opaque_fragment>', `
        // 霧面布的輪廓光只給布面真的側對鏡頭的地方，皺褶推斜的法線、被拉歪的布不算。
        // 亮面布的邊緣反射偏黑，要靠輪廓光蓋過去，照舊。
        float mgEdge=smoothstep(.5,1.,1.-ndv)${material.clearcoat ? '' : '*smoothstep(.5,.2,abs(dot(mgFace,mgView)))*mgTrue'};
        float mgBack=saturate(dot(mgNormal,normalize(vec3(.34,.46,-1.)))*.75+.25);
        outgoingLight+=mgRim*mix(vec3(1.),diffuseColor.rgb,.5)*mgEdge*mgEdge*mgBack${inside ? '*(gl_FrontFacing?1.:.12)' : ''}; // 袖子裡面照不到背光
        ${glow}
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'mg-wear-' + key
  material.userData.ibl = 0 // 光澤自己算，不吃各球場的環境貼圖
  return material
}

const fabrics = new Map()
// range 是這件衣服在身體座標裡的上下範圍，漸層主題會從頭鋪到尾。
// 衣服裡面看得到的那一面比較暗；翅膀、披風、裙子這種薄片（thin）兩面一樣亮。
export function themed(theme, range = [1.56, .06], { scale = 1, thin = false } = {}) {
  const side = T.DoubleSide, key = (theme.id ?? theme.c.join()) + (theme.finish ?? '') + (theme.pattern ?? '') + range.join() + scale + thin
  if (fabrics.has(key)) return fabrics.get(key)
  const finish = finishes.includes(theme.finish) ? theme.finish : 'plain'
  const print = theme.pattern ? patternTexture(theme) : null
  const hot = theme.fx?.includes('ember') || theme.fx?.includes('lightning')
  const glowing = theme.fx?.includes('glow')
  const uniforms = Object.fromEntries(theme.c.map((c, i) => ['c' + i, { value: new T.Color(c) }]))
  uniforms.span = { value: new T.Vector2(range[0], 1 / (range[1] - range[0] || 1)) }
  uniforms.glowColor = { value: new T.Color(theme.glow ?? '#000') }
  let before = 'uniform vec3 c0,c1,c2,c3,c4,glowColor;uniform vec2 span;'
  let body = `float vh=saturate((q.y-span.x)*span.y);${FINISH[finish]}`
  // 丹寧布：大腿正面洗白、深淺不均。
  if (theme.pattern === 'denim') body += `float wash=exp(-pow((q.y-.71)/.17,2.))*smoothstep(.0,.066,q.z)*.42+exp(-pow((q.y-.47)/.05,2.))*smoothstep(.02,.068,q.z)*.16;base=mix(base,vec3(.47,.58,.74),wash);base*=.86+.28*mgN(q*vec3(46.,11.,46.));`
  if (print?.map) {
    uniforms.pat = { value: print.map }
    uniforms.patSize = { value: print.size.clone().multiplyScalar(scale) }
    uniforms.patTurn = { value: new T.Vector2(cos(print.turn), sin(print.turn)) }
    before += 'uniform sampler2D pat;uniform vec2 patSize,patTurn;'
    body += `vec2 pu=vec2(vCloth.x*patTurn.x-vCloth.y*patTurn.y,vCloth.x*patTurn.y+vCloth.y*patTurn.x)/patSize;
      vec4 ink=texture2D(pat,vec2(pu.x,-pu.y));${theme.pattern === 'denim' ? 'ink.a*=.32;' : ''}base=mix(base,ink.rgb/max(ink.a,.001),ink.a);
      ${hot ? 'lit+=ink.rgb*(.55+.35*sin(time*2.4+q.y*9.+q.x*5.));' : ''}`
  }
  const material = fabricShader(new T.MeshPhysicalMaterial({
    vertexColors: true, side, sheenRoughness: .7, sheenColor: new T.Color('#d3d8e2'), ...PHYSICAL[finish],
  }), [finish, print?.map ? theme.pattern : '', hot, glowing, thin].join(), {
    inside: thin ? '' : 'if(!gl_FrontFacing)diffuseColor.rgb*=.46;',
    uniforms, before, body,
    weave: ['plain', 'soft', 'sunset', 'velvet'].includes(finish) ? '.07' : '0.',
    glow: glowing ? 'outgoingLight+=glowColor*pow(1.-ndv,2.4)*(.62+.16*sin(time*2.1));' : '',
  })
  fabrics.set(key, material)
  return material
}

// 不隨主題變化的共用材質：顏色寫在頂點上，所有角色一起用。
const solid = (name, options, body = '', extra = {}) => fabricShader(
  new T.MeshPhysicalMaterial({ vertexColors: true, ...options }), 'solid-' + name, { uniforms: {}, before: '', body, ...extra })
// 電腦球員的整套制服只用一種材質：皺褶強度寫成負的就是皮帶、頭盔那種亮面。
let club
export function clubCloth() {
  if (club) return club
  club = fabricShader(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .82, sheen: .22, sheenColor: 0xd3d8e2, sheenRoughness: .7, side: T.DoubleSide }), 'club', { uniforms: {}, before: '', body: '', weave: '(vFold.z<-.5?0.:.07)', inside: 'if(!gl_FrontFacing)diffuseColor.rgb*=.46;' })
  const compile = club.onBeforeCompile
  club.onBeforeCompile = shader => { compile(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(vFold.z<-.5)roughnessFactor=.27;') }
  return club
}
let shared
export function basics() {
  if (shared) return shared
  shared = {
    cloth: solid('cloth', { roughness: .82, sheen: .22, sheenColor: 0xd3d8e2, sheenRoughness: .7, side: T.DoubleSide }, '', { weave: '.07' }),
    // 縫在衣服上的羅紋和滾邊，緊貼布面也不會閃爍。
    trim: solid('trim', { roughness: .86, sheen: .2, sheenColor: 0xd3d8e2, sheenRoughness: .7, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 }, '', { weave: '.1' }),
    gloss: solid('gloss', { roughness: .3, clearcoat: .8, clearcoatRoughness: .16, side: T.DoubleSide }),
    // 金屬小零件：用假反射，讓沒有環境貼圖的球場也有金屬光澤。
    metal: solid('metal', { roughness: .24, metalness: .3, clearcoat: .7, clearcoatRoughness: .12 },
      'float h=refl.y*.5+.5;base=vec3(mix(.4,1.,smoothstep(.16,.47,h)));base+=vec3(.42)*smoothstep(.5,.6,h)*(1.-smoothstep(.68,.88,h));'),
    // 草地和天空的反光偏冷，補一點血色。
    skin: solid('skin', { roughness: .58 }, 'lit=vec3(.1,.05,.034);', {
      glow: `#if NUM_DIR_LIGHTS > 0
          float sl=dot(mgNormal,directionalLights[0].direction);
          outgoingLight+=diffuseColor.rgb*vec3(.3,.11,.07)*exp(-sl*sl*4.8)*(.48+.52*smoothstep(-.48,.38,sl))*directionalLights[0].color*.28;
        #endif`,
    }),
    hair: solid('hair', { roughness: .5, side: T.DoubleSide },
      `base*=.84+.32*mgN(vec3(q.x*90.,q.y*7.,q.z*90.));base+=.2*pow(saturate(1.-abs(refl.y-.42)*3.2),3.);
      float ring=q.y-1.806-.05*q.z+.007*sin(atan(q.x,q.z)*23.)+.004*sin(atan(q.x,q.z)*51.);
      float shine=smoothstep(.017,.007,abs(ring))*smoothstep(.2,.85,ndv);base=mix(base,base*1.5+vec3(.09)/max(vColor.rgb,vec3(.12)),shine*.55);`),
    glow: new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
    lens: solid('lens', { roughness: .06, clearcoat: 1, clearcoatRoughness: .03, transparent: true, opacity: .8, side: T.DoubleSide },
      'base+=vec3(.55)*smoothstep(.55,.62,refl.y*.5+.5)*(1.-smoothstep(.62,.74,refl.y*.5+.5));'),
    // 仙女翅膀那種會透光、帶彩虹光的薄紗。
    gauze: solid('gauze', { roughness: .16, clearcoat: 1, clearcoatRoughness: .1, transparent: true, opacity: .62, side: T.DoubleSide, depthWrite: false },
      'base=mix(base,mgRainbow(fract(ndv*.7+q.y*1.3+q.x*.6+time*.05)),.42);lit=base*.3;'),
    veil: new T.MeshPhysicalMaterial({ vertexColors: true, transparent: true, opacity: .42, roughness: .5, side: T.DoubleSide, depthWrite: false }),
  }
  shared.veil.userData.ibl = 0
  return shared
}

// ---------- 造型 ----------

const color = new T.Color(), a3 = V(), b3 = V(), c3 = V(), mat = new T.Matrix4(), quat = new T.Quaternion(), euler = new T.Euler()

// 一個骨頭上的所有零件。相同材質的零件合併成一次繪製。
export class Shape {
  constructor(origin = [0, 0, 0]) {
    this.origin = origin
    this.buckets = new Map()
    this.pin = null
  }
  bucket(name) {
    let b = this.buckets.get(name)
    if (!b) this.buckets.set(name, b = { pos: [], uv: [], col: [], idx: [], seams: [], hard: [] })
    return b
  }
  // 之後加入的零件先套用這個位移和旋轉。
  at(x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
    this.pin = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(euler.set(rx, ry, rz, 'YXZ')), V(s, s, s))
    return this
  }
  free() { this.pin = null; return this }
  point(b, x, y, z, u, v, tint, ao = 1) {
    if (this.pin) { a3.set(x, y, z).applyMatrix4(this.pin); x = a3.x; y = a3.y; z = a3.z }
    b.pos.push(x, y, z)
    b.uv.push(u, v)
    color.set(tint)
    b.col.push(color.r * ao, color.g * ao, color.b * ao)
  }
  // 參數曲面：fn(u,v) 回傳 [x,y,z,明暗,顏色]。wrap 會把左右接縫的法線抹平。
  sheet(name, nu, nv, fn, { tint = '#fff', wrap = false, uv } = {}) {
    const b = this.bucket(name), first = b.pos.length / 3
    for (let j = 0; j <= nv; j++) {
      const row = first + j * (nu + 1)
      if (wrap) b.seams.push(row, row + nu)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv
        const [x, y, z, ao = 1, c = tint] = fn(u, v, i, j)
        const [tu, tv] = uv ? uv(u, v, x, y, z) : [x, y]
        this.point(b, x, y, z, tu, tv, c, ao)
        if (i && j) {
          const d = row + i, c1 = d - 1, b1 = d - nu - 1, a1 = b1 - 1
          b.idx.push(a1, c1, b1, b1, c1, d)
        }
      }
    }
    return this
  }
  // 橫切面由上到下疊起來。rows: [y, 半寬, 半深, 前後位移, 左右位移]。
  // 角度 0 在正前方；貼圖以公尺計算，圓周取整數次重複，背後不會有接縫。
  loft(name, rows, { n = 20, tint = '#fff', warp, from = -PI, to = PI, cap = 0 } = {}) {
    if (rows[0][0] < rows.at(-1)[0]) rows = [...rows].reverse()
    const span = to - from, wrap = abs(span - TAU) < 1e-6
    const mid = rows[rows.length >> 1], girth = max(.05, Math.round((mid[1] + (mid[2] ?? mid[1])) * PI / .09) * .09) * span / TAU
    const p = [0, 0, 0]
    return this.sheet(name, n, rows.length - 1, (u, v, i, j) => {
      const [y, rx, rz = rx, z = 0, x = 0, light = 1, c] = rows[j]
      const a = from + span * u
      p[0] = x + rx * sin(a); p[1] = y; p[2] = z + rz * cos(a)
      const ao = warp ? warp(p, a, v, j) ?? 1 : 1
      return [p[0], p[1], p[2], ao * light, c ?? tint]
    }, { tint, wrap, uv: (u, v, x, y) => [(u - .5) * girth, y] })
  }
  // 沿曲線的管子。r 可以是數字或每個點的半徑；flat 壓扁成帶子。
  tube(name, points, r, { n = 7, tint = '#fff', flat = 1, steps, up = [0, 0, 1], twist = 0, tip } = {}) {
    const curve = new T.CatmullRomCurve3(points.map(p => V(p[0], p[1], p[2])))
    const m = steps ?? max(2, (points.length - 1) * 4)
    const radius = t => typeof r === 'number' ? r : (() => { const f = t * (r.length - 1), k = min(r.length - 2, Math.floor(f)); return lerp(r[k], r[k + 1], f - k) })()
    const side = V(), nor = V(), ref = V(...up), at = V(), dir = V()
    const total = curve.getLength()
    const frames = []
    for (let j = 0; j <= m; j++) {
      const t = j / m
      curve.getPoint(t, at)
      curve.getTangent(t, dir).normalize()
      side.crossVectors(ref, dir)
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
      side.normalize()
      nor.crossVectors(dir, side).normalize()
      if (twist) { side.applyAxisAngle(dir, twist * t); nor.applyAxisAngle(dir, twist * t) }
      frames.push([at.clone(), side.clone(), nor.clone(), max(1e-4, radius(t))])
    }
    const tipColor = tip
    return this.sheet(name, n, m, (u, v, i, j) => {
      const [p, s, k, rr] = frames[j], a = -TAU * u
      const x = cos(a) * rr, y = sin(a) * rr * flat
      return [p.x + s.x * x + k.x * y, p.y + s.y * x + k.y * y, p.z + s.z * x + k.z * y, 1, tipColor ? blend(tint, tipColor, v) : tint]
    }, { tint, wrap: true, uv: (u, v) => [u * TAU * radius(.5), v * total] })
  }
  ball(name, [x, y, z], size, { tint = '#fff', n = 12, m = 8, rot, warp } = {}) {
    const [sx, sy, sz] = Array.isArray(size) ? size : [size, size, size]
    quat.setFromEuler(euler.set(...(rot ?? [0, 0, 0]), 'YXZ'))
    const q = quat.clone()
    return this.sheet(name, n, m, (u, v) => {
      const a = TAU * u - PI, b = PI * (v - .5), k = warp ? warp(a, b) : 1
      b3.set(sx * k * cos(b) * sin(a), -sy * k * sin(b), sz * k * cos(b) * cos(a)).applyQuaternion(q)
      return [x + b3.x, y + b3.y, z + b3.z]
    }, { tint, wrap: true, uv: (u, v) => [u * TAU * sx, v * PI * sy] })
  }
  // 平整的多邊形面板。直角多邊形保留銳利轉折；圓滑的輪廓（愛心、圓、鏡框）側面會收圓。
  prism(name, outline, depth, { tint = '#fff', edge, bevel = 0 } = {}) {
    const b = this.bucket(name), round = outline.length > 14
    const shape = outline.map(([x, y]) => new T.Vector2(x, y))
    if (T.ShapeUtils.area(shape) < 0) shape.reverse()
    const tris = T.ShapeUtils.triangulateShape(shape, []), count = shape.length
    const inward = shape.map((p, i) => {
      const prev = shape[(i + count - 1) % count], next = shape[(i + 1) % count]
      const d1 = new T.Vector2().subVectors(p, prev).normalize(), d2 = new T.Vector2().subVectors(next, p).normalize()
      const nx = -(d1.y + d2.y), ny = d1.x + d2.x, l = Math.hypot(nx, ny) || 1
      return [nx / l, ny / l]
    })
    const inset = k => shape.map((p, i) => new T.Vector2(p.x + inward[i][0] * k, p.y + inward[i][1] * k)), inner = bevel ? inset(bevel) : shape
    for (const s of [1, -1]) {
      const first = b.pos.length / 3
      for (const p of inner) this.point(b, p.x, p.y, s * depth / 2, p.x, p.y, tint)
      for (const [i, j, k] of tris) s > 0 ? b.idx.push(first + i, first + j, first + k) : b.idx.push(first + i, first + k, first + j)
    }
    const drop = min(bevel, depth * .45), rim = depth / 2 - (bevel ? drop : 0)
    if (round) {
      const rows = bevel ? [-1, 1].flatMap(s => [0, 1, 2, 3].map(q => { const t = (s < 0 ? 3 - q : q) / 3 * PI / 2; return [bevel * (1 - cos(t)), s * (rim + drop * sin(t))] })) : [[0, -depth / 2], [0, depth / 2]]
      const first = b.pos.length / 3
      rows.forEach(([k, z], j) => {
        const ring = k ? inset(k) : shape
        for (let i = 0; i <= count; i++) { const p = ring[i % count]; this.point(b, p.x, p.y, z, p.x, p.y + z, edge ?? tint) }
        b.seams.push(first + j * (count + 1), first + j * (count + 1) + count)
        if (j) for (let i = 1; i <= count; i++) { const d = first + j * (count + 1) + i; b.idx.push(d - count - 2, d - count - 1, d - 1, d - count - 1, d, d - 1) }
      })
      return this
    }
    const quad = (p, q, z0, r, t, z1) => {
      const first = b.pos.length / 3
      for (const [w, z] of [[p, z0], [q, z0], [r, z1], [t, z1]]) this.point(b, w.x, w.y, z, w.x, z, edge ?? tint)
      b.idx.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count
      quad(shape[i], shape[j], -rim, shape[j], shape[i], rim)
      if (bevel) { quad(shape[i], shape[j], rim, inner[j], inner[i], depth / 2); quad(shape[j], shape[i], -rim, inner[i], inner[j], -depth / 2) }
    }
    return this
  }
  box(name, [x, y, z], [w, h, d], { tint = '#fff', rot, bevel = min(w, h, d) * .18, edge } = {}) {
    const old = this.pin
    mat.compose(V(x, y, z), quat.setFromEuler(euler.set(...(rot ?? [0, 0, 0]), 'YXZ')), V(1, 1, 1))
    this.pin = old ? old.clone().multiply(mat) : mat.clone()
    this.prism(name, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, { tint, edge, bevel })
    this.pin = old
    return this
  }
  ring(name, [x, y, z], R, r, { tint = '#fff', rot, n = 28, m = 7, sy = 1, arc = TAU, start = 0, flat = 1 } = {}) {
    quat.setFromEuler(euler.set(...(rot ?? [0, 0, 0]), 'YXZ'))
    const q = quat.clone()
    return this.sheet(name, m, n, (u, v) => {
      const a = start + arc * v, b = TAU * u
      b3.set(sin(a) * (R + r * cos(b)), r * flat * sin(b), cos(a) * (R * sy + r * cos(b))).applyQuaternion(q)
      return [x + b3.x, y + b3.y, z + b3.z]
    }, { tint, wrap: true, uv: (u, v) => [v * arc * R, u * TAU * r] })
  }
  get empty() { return !this.buckets.size }
  build(name, materialFor, { shadow = true } = {}) {
    const group = new T.Group()
    group.name = name
    for (const [key, b] of this.buckets) {
      if (!b.idx.length) continue
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2))
      g.setAttribute('color', new T.Float32BufferAttribute(b.col, 3))
      const rest = new Float32Array(b.pos)
      for (let i = 0; i < rest.length; i += 3) for (let k = 0; k < 3; k++) rest[i + k] += this.origin[k]
      g.setAttribute('rest', new T.BufferAttribute(rest, 3))
      g.setIndex(b.idx)
      g.computeVertexNormals()
      const nor = g.attributes.normal
      for (let i = 0; i < b.seams.length; i += 2) {
        a3.fromBufferAttribute(nor, b.seams[i]).add(c3.fromBufferAttribute(nor, b.seams[i + 1])).normalize()
        nor.setXYZ(b.seams[i], a3.x, a3.y, a3.z)
        nor.setXYZ(b.seams[i + 1], a3.x, a3.y, a3.z)
      }
      const mesh = new T.Mesh(g, materialFor(key))
      mesh.name = name + ':' + key
      mesh.castShadow = shadow && !['glow', 'veil', 'lens', 'gauze'].includes(key)
      mesh.receiveShadow = key !== 'glow'
      group.add(mesh)
    }
    return group
  }
}

// ---------- 平面圖形 ----------

export const starPath = (r, inner = .45, n = 5, turn = 0) => Array.from({ length: n * 2 }, (_, i) => {
  const a = PI / 2 + turn + i * PI / n, k = i % 2 ? r * inner : r
  return [cos(a) * k, sin(a) * k]
})
export const heartPath = (s, n = 22) => Array.from({ length: n }, (_, i) => {
  const t = TAU * i / n
  return [s * sin(t) ** 3, s * (.8125 * cos(t) - .3125 * cos(2 * t) - .125 * cos(3 * t) - .0625 * cos(4 * t))]
})
export const circlePath = (r, n = 20, sy = 1) => Array.from({ length: n }, (_, i) => [cos(TAU * i / n) * r, sin(TAU * i / n) * r * sy])

// 把一張畫布貼在曲面上：球衣字樣、徽章、印章。surface(u,v) 回傳曲面座標。
// split 給背後的印花用：正中央那一直排放兩份，左右兩半的皺褶座標才接得起來。
export function decal(draw, surface, { w = 256, h = 256, nu = 10, nv = 8, origin = [0, 0, 0], split = false } = {}) {
  const g = new T.BufferGeometry(), pos = [], uv = [], idx = [], rest = []
  const cols = Array.from({ length: nu + 1 }, (_, i) => i / nu)
  if (split) cols.splice(nu / 2, 0, .5)
  const wide = cols.length
  for (let j = 0; j <= nv; j++) cols.forEach((u, i) => {
    const p = surface(u, j / nv)
    pos.push(...p)
    rest.push(p[0] + origin[0], p[1] + origin[1], p[2] + origin[2])
    uv.push(u, 1 - j / nv)
    if (i && j && cols[i - 1] !== u) { const d = j * wide + i; idx.push(d - wide - 1, d - 1, d - wide, d - wide, d - 1, d) }
  })
  g.userData.wide = wide
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('rest', new T.Float32BufferAttribute(rest, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const material = printCloth()
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    draw(canvas.getContext('2d'), w, h)
    material.map = new T.CanvasTexture(canvas)
    material.map.colorSpace = T.SRGBColorSpace
    material.map.anisotropy = 8
  }
  const mesh = new T.Mesh(g, material)
  mesh.receiveShadow = true
  mesh.userData.own = true
  return mesh
}

// 印在布上的字和圖案：跟著底下的布一起起皺。
export function printCloth(map) {
  return fabricShader(new T.MeshPhysicalMaterial({ ...map && { map }, vertexColors: true, transparent: true, roughness: .75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'print' + !!map, { uniforms: {}, before: '', body: '', weave: '.04' })
}

export { sqrt, sin, cos, abs, max, min, PI }
