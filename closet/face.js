// 電腦球員自己的臉：真的眼窩和眼球、睫毛、會眨眼和看人的神情，加上皮膚材質。
// 共用一顆頭（human/face/head.json），每個人只存臉型的差異和兩張貼圖，由 scripts/human/face 製作。
import * as T from 'three'
import { unpack, sparse } from './unpack.js?v=8'
import { BODY, createMood, dryEye, file, gazing, light, skinLights, texture } from './human.js?v=8'

const buffer = (list, size, normalized = false) => new T.BufferAttribute(list, size, normalized)
const IDENTITY = new T.Matrix4()
// 手機螢幕上的臉比較小，貼圖縮一半，省四分之三的顯示記憶體。
const small = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
async function photo(name, srgb) {
  const map = texture(name, { srgb })
  await map.ready
  if (small && map.image && !map.userData.small) {
    const { width, height } = map.image, canvas = document.createElement('canvas')
    canvas.width = width / 2; canvas.height = height / 2
    const c = canvas.getContext('2d')
    c.imageSmoothingQuality = 'high'
    c.drawImage(map.image, 0, 0, canvas.width, canvas.height)
    map.image = canvas; map.userData.small = true; map.needsUpdate = true
  }
  // 頭部貼圖的後腦左右相接。
  map.wrapS = T.RepeatWrapping
  return map
}

// ---------- 皮膚 ----------

const VERTEX = `
attribute vec4 facial;attribute vec3 tint;attribute float tuck;attribute vec2 shade;
varying vec4 vFacial;varying vec3 vTint;varying vec3 vRest;varying vec2 vShade;`

const FRAGMENT = `
uniform sampler2D pores;uniform vec3 tone,bodyMean,hairTint,mgRim;uniform float bright;
varying vec4 vFacial;varying vec3 vTint;varying vec3 vRest;varying vec2 vShade;
float hsH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float hsN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hsH(i),hsH(i+vec3(1,0,0)),f.x),mix(hsH(i+vec3(0,1,0)),hsH(i+vec3(1,1,0)),f.x),f.y),mix(mix(hsH(i+vec3(0,0,1)),hsH(i+vec3(1,0,1)),f.x),mix(hsH(i+vec3(0,1,1)),hsH(i+vec3(1,1,1)),f.x),f.y),f.z);}
#ifdef HEAD
uniform sampler2D face,fine;uniform float eyeLine;
// 和 bake.py 的 head_uv 相同：以頭的中心量方位角和仰角，正面的像素比較多。
vec2 headUv(vec3 p){vec3 q=vec3(p.x,p.y-eyeLine+.05,p.z-.045);return vec2(.5+.5*atan(.9*atan(q.x,q.z))/atan(.9*PI),.5-atan(q.y,length(q.xz))/2.7);}
#endif`

// own 是 { map, fine, eye }，給頭用；沒有就是手臂、脖子以下的皮膚，只用平均膚色。
function fleshMaterial({ pores, tone, hair, own }) {
  const uniforms = { bodyMean: { value: new T.Vector3(...BODY) }, hairTint: { value: hair }, mgRim: light.rim, pores: { value: pores }, tone: { value: tone }, bright: { value: (tone.r * .3 + tone.g * .59 + tone.b * .11) / .318 } }
  if (own) Object.assign(uniforms, { face: { value: own.map }, fine: { value: own.fine }, eyeLine: { value: own.eye } })
  // 皮膚的折射率約 1.4，比預設的 1.5 少一點反光。
  const m = new T.MeshPhysicalMaterial({ map: texture('skin.webp'), normalMap: texture('skin-n.webp', { srgb: false }), roughness: .54, ior: 1.42 })
  m.normalScale.setScalar(.45)
  if (own) m.defines.HEAD = ''
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>' + VERTEX)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed-=normal*tuck*.009;vFacial=facial;vTint=tint;vRest=position;vShade=shade;`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>' + FRAGMENT)
      .replace('#include <lights_physical_pars_fragment>', skinLights())
      .replace('#include <map_fragment>', `
        float hollow=vShade.x,curve=vShade.y,fuzz=hsN(vec3(vRest.x*900.,vRest.y*500.,vRest.z*900.)),patchy=hsN(vRest*38.)*.6+hsN(vRest*11.)*.4;
        float scalpMask=smoothstep(.18,.62,vFacial.z+(fuzz-.5)*.34);
        #ifdef HEAD
          // 後腦的貼圖左右相接，座標會從 1 跳回 0，斜率要扣掉這一跳。
          vec2 hu=headUv(vRest),hx=dFdx(hu),hy=dFdy(hu);hx.x-=floor(hx.x+.5);hy.x-=floor(hy.x+.5);
          vec3 skinColor=textureGrad(face,hu,hx,hy).rgb;
          float turnBack=abs(atan(vRest.x,vRest.z-.045)),light=dot(skinColor,vec3(.3,.59,.11)),behind=smoothstep(1.62,1.8,turnBack)*(1.-smoothstep(2.05,2.4,turnBack))*smoothstep(-.06,-.02,vRest.y-eyeLine);
          // 耳朵和它後面的頭皮共用同一塊貼圖，頭皮那一側補回短髮。
          float crop=scalpMask*behind*smoothstep(.07,.16,light/bright);skinColor=mix(skinColor,hairTint*(.5+1.1*fuzz)+.006,crop);
          scalpMask*=1.-smoothstep(.05,.16,dot(skinColor,vec3(.3,.59,.11))/bright);
          float faceMask=1.;
        #else
          vec3 flesh=texture2D(map,vMapUv).rgb/bodyMean;flesh=mix(vec3(dot(flesh,vec3(.3333))),flesh,.55)*mix(vec3(1.),vTint,.55);
          float faceMask=0.;vec3 skinColor=tone*flesh;scalpMask=0.;
        #endif
        skinColor*=1.+(patchy-.5)*vec3(.04,.07,.06)*(1.-faceMask*.6);
        diffuseColor.rgb*=skinColor;`)
      .replace('#include <roughnessmap_fragment>', `
        // 額頭和鼻子比較油，臉頰和脖子比較乾；嘴唇濕潤，頭髮不反光；紅鬍子也偏紅，但藍色比嘴唇少得多。
        float ratio=skinColor.g/max(skinColor.r,.001),lips=(1.-smoothstep(.8,.92,ratio*tone.r/tone.g))*faceMask*(1.-scalpMask)*step(.05*bright,skinColor.r)*smoothstep(.6,.85,skinColor.b*tone.g/max(skinColor.g*tone.b,.001));
        float oil=faceMask*(1.-smoothstep(.012,.034,abs(vRest.x)))*smoothstep(1.62,1.65,vRest.y);
        // 深膚色的底色暗，同樣的反光會顯得像沾了粉，所以減弱。
        float deep=mix(.45,1.,smoothstep(.25,.8,bright)),bald=1.-scalpMask,dry=1.-smoothstep(1.53,1.58,vRest.y),roughnessFactor=roughness+.06*(patchy-.5)-.05*oil*deep+.16*dry;
        roughnessFactor=mix(roughnessFactor,.4,lips*.7);roughnessFactor=mix(roughnessFactor,.92,scalpMask);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 dent=texture2D(pores,vMapUv*44.).rgb;normal=normalize(normal+tbn*vec3((dent.xy*2.-1.)*.28*bald*(1.-lips),0.));
        float cavity=1.;
        #ifdef HEAD
          vec3 mark=textureGrad(fine,hu,hx,hy).rgb;vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition),q1p=cross(q1,normal),q0p=cross(normal,q0),ht=q1p*hx.x+q0p*hy.x,hb=q1p*hx.y+q0p*hy.y;
          float hs=inversesqrt(max(max(dot(ht,ht),dot(hb,hb)),1e-14));normal=normalize(normal+(ht*(mark.x*2.-1.)+hb*(mark.y*2.-1.))*hs*.34*bald*deep);cavity=mix(1.,.72+.56*mark.z,bald);
        #endif
        skinSoft=normalize(vNormal);skinWrap=vec3(.34,.13,.07)*(.45+.9*curve)*bald;skinGloss=mix(.75+.35*dent.z,.35,scalpMask)*deep*(1.-.45*dry)*min(cavity,1.1)*smoothstep(.1,.75,hollow);`)
      .replace('#include <aomap_fragment>', `
        // 凹處的光在皮膚之間多彈幾次，變暗時偏紅。
        vec3 shut=pow(vec3(max(hollow,.02)),vec3(.66,.84,.9));
        reflectedLight.indirectDiffuse*=shut*cavity;reflectedLight.indirectSpecular*=smoothstep(.15,.9,hollow)*skinGloss;reflectedLight.directDiffuse*=mix(vec3(1.),shut,.45)*mix(1.,cavity,.5);`)
      .replace('#include <opaque_fragment>', `
        vec3 sv=normalize(vViewPosition);float edge=1.-saturate(dot(normal,sv));
        #if NUM_DIR_LIGHTS > 0
          // 照不到光的那一側，交界處仍透出一點紅。
          float sl=dot(skinSoft,directionalLights[0].direction);
          outgoingLight+=diffuseColor.rgb*vec3(.3,.07,.03)*exp(-sl*sl*7.)*directionalLights[0].color*(.08+.22*curve)*bald*shut;
        #endif
        outgoingLight+=diffuseColor.rgb*vec3(.1,.062,.056)*bald*shut;
        outgoingLight+=mgRim*mix(vec3(.8,.7,.66),diffuseColor.rgb,.6)*edge*edge*edge*.24*hollow;
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'athlete-skin' + (own ? '-head' : '')
  m.userData.ibl = 0
  return m
}

// ---------- 睫毛 ----------

const LASH = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
// KIM 的睫毛由上眼皮的曲線長出來：open 是張眼、shut 是閉眼，各 25 點，從內眼角到外眼角。
function lashes(open, shut, ball) {
  const P = [], C = [], M = [], I = [], at = (list, t) => { const k = Math.min(23.999, Math.max(0, t * 24)), i = Math.floor(k), f = k - i; return [0, 1, 2].map(c => list[i * 3 + c] * (1 - f) + list[i * 3 + 3 + c] * f) }
  const away = p => { const d = p.map((v, c) => v - ball[c]), l = Math.hypot(...d); return d.map(v => v / l) }, move = (p, d, k) => p.map((v, c) => v + d[c] * k)
  const put = (a, b, alpha, ink = [.012, .009, .008]) => { P.push(...a); M.push(...b.map((v, c) => v - a[c])); C.push(...ink, alpha); return P.length / 3 - 1 }
  // 眼皮邊緣的深色線，往上淡掉。
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, a = at(open, t), b = at(shut, t), k = Math.sin(Math.PI * Math.min(1, t * 1.15 + .02)) ** .5, rise = [[-.0003, .75], [.0003, .7], [.0011, 0]]
    for (const [up, alpha] of rise) { const p = move(a, away(a), .00025), q = move(b, away(b), .00025); p[1] += up; q[1] += up; put(p, q, alpha * (k || 0)) }
    if (i) for (let r = 0; r < 2; r++) { const n = i * 3 + r, o = n - 3; I.push(o, n, o + 1, n, n + 1, o + 1) }
  }
  // 直而短，先往前往下，末端微翹；外側長一點。
  const noise = i => { const v = Math.sin(i * 127.1) * 43758.5; return v - Math.floor(v) }
  const hair = (t, size, width, alpha, lower, i) => {
    const point = (list, closed) => {
      const root = at(list, t), d = away(root), side = (t - .42) * .75 + (noise(i) - .5) * .3, drop = lower ? -.75 : closed ? -.5 : -.12, bend = lower ? -.2 : closed ? .3 : .5
      if (lower) root[1] -= .0003
      const lean = [d[0] * .4 + side, drop + (noise(i + 9) - .5) * .16, 1], l = Math.hypot(...lean), dir = lean.map(v => v / l), base = move(root, d, .0002)
      return [[base, 0], [move(base, dir, size * .55), .7], [move(base, dir.map((v, c) => c === 1 ? v + bend * .55 : v), size), 0]]
    }
    const a = point(lower ? shut : open, false), b = point(shut, !lower), n = P.length / 3
    a.forEach(([p], k) => { const w = width * [.5, .38, .08][k]; for (const s of [-1, 1]) { const pa = [...p], pb = [...b[k][0]]; pa[0] += s * w; pb[0] += s * w; put(pa, pb, alpha * [1, .9, .25][k]) } })
    for (const k of [0, 2]) I.push(n + k, n + k + 1, n + k + 2, n + k + 1, n + k + 3, n + k + 2)
  }
  for (let i = 0; i < 52; i++) { const t = .06 + .92 * (i + noise(i) * .6) / 52; hair(t, (.0036 + .0026 * Math.min(1, t * 1.5)) * (.8 + .35 * noise(i + 3)), .00024, .85, false, i) }
  for (let i = 0; i < 26; i++) { const t = .22 + .74 * (i + noise(i + 5) * .6) / 26; hair(t, .0017 + .0009 * noise(i + 7), .00015, .4, true, i + 60) }
  // 另一隻眼睛左右相反。
  const n = P.length / 3, both = list => Float32Array.from([...list, ...list.map((v, i) => i % 3 ? v : -v)]), g = new T.BufferGeometry(), only = s => { const d = both(M); for (let i = 0; i < n * 2; i++) if ((i < n ? 1 : -1) !== s) d.fill(0, i * 3, i * 3 + 3); return buffer(d, 3) }
  g.setAttribute('position', buffer(both(P), 3)); g.setAttribute('color', buffer(Float32Array.from([...C, ...C]), 4)); g.setIndex([...I, ...I.map(v => v + n)])
  g.morphTargetsRelative = true
  g.morphAttributes.position = [only(1), only(-1)]
  return g
}


// ---------- 頭 ----------

// 微笑和皺眉只動嘴角、臉頰和眉毛附近，用平滑的範圍推移，不必另外存資料。
function moods(P, eye) {
  const smile = new Float32Array(P.length), frown = new Float32Array(P.length), near = (x, y, r) => Math.exp(-(x * x + y * y) / (2 * r * r))
  for (let i = 0; i < P.length; i += 3) {
    const side = Math.sign(P[i]), x = Math.abs(P[i]), y = P[i + 1] - eye, front = Math.min(1, Math.max(0, (P[i + 2] - .05) / .03))
    if (!front) continue
    const corner = near(x - .027, y + .073, .0095) * front, cheek = near(x - .037, y + .042, .013) * front, brow = near(x - .016, y - .021, .011) * front
    smile[i] = side * (.0042 * corner + .001 * cheek); smile[i + 1] = .0048 * corner + .0026 * cheek; smile[i + 2] = -.0022 * corner + .0014 * cheek
    frown[i] = -side * .0016 * brow * Math.min(1, x / .008); frown[i + 1] = -.0026 * brow
  }
  return [buffer(smile, 3), buffer(frown, 3)]
}
function readHead(raw) {
  const n = raw.count, mask = unpack(raw.facial), facial = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) { facial[i * 4] = mask[i * 2] / 255; facial[i * 4 + 2] = mask[i * 2 + 1] / 255 }
  return {
    raw, place: unpack(raw.position), swell: unpack(raw.bulk), body: shading(raw.squad),
    shared: { uv: buffer(unpack(raw.uv), 2), tint: buffer(Float32Array.from(unpack(raw.tint), v => v / 255 * 1.4), 3), facial: buffer(facial, 4), tuck: buffer(unpack(raw.tuck), 1, true), skinIndex: buffer(unpack(raw.joints), 4), skinWeight: buffer(unpack(raw.weights), 4, true) },
    levels: raw.levels.map(l => buffer(unpack(l), 1)),
  }
}
// 凹處的明暗和曲率。
function shading({ ao, bend }) { const a = unpack(ao), b = unpack(bend), s = new Uint8Array(a.length * 2); a.forEach((v, i) => { s[i * 2] = v; s[i * 2 + 1] = b[i] }); return buffer(s, 2, true) }

// 電腦球員的眼球：球員照片和眼睛是一起調好的，不跟著玩家角色的 eyeMaterial 變。
function eyeMaterial(body, iris) {
  const [ex, ey] = body.eye
  const m = new T.MeshPhysicalMaterial({ map: texture('eye.webp'), vertexColors: true, roughness: iris ? .12 : .2, clearcoat: 1, clearcoatRoughness: .04 })
  if (!iris) m.color.setRGB(.86, .82, .8) // 虹膜的顏色由每位球員自己的資料決定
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

let head = null
const people = new Map()
const loadHead = () => head ??= Promise.all([file('face/head.json'), photo('face/pores.webp', false), texture('eye.webp').ready]).then(([raw, pores]) => { pores.wrapT = T.RepeatWrapping; return { ...readHead(raw), pores } }).catch(error => { head = null; throw error })
// 一次只載一位，不和球場、語音搶頻寬。
let line = Promise.resolve()
export function loadFace(name) {
  if (!people.has(name)) {
    const task = line.then(async () => {
      const shared = await loadHead(), [own, map, fine] = await Promise.all([file(`face/${name}.json`), photo(`face/${name}.webp`, true), photo(`face/${name}-fine.webp`, false)])
      return readFace(shared, own, map, fine, name)
    })
    line = task.catch(() => {})
    people.set(name, task.catch(error => { people.delete(name); throw error }))
  }
  return people.get(name)
}
function readFace(shared, own, map, fine, name) {
  const { raw } = shared, { from, to, size } = own.ball, move = unpack(own.move), P = shared.place.map((v, i) => v + move[i]), blink = sparse(own.blink, raw.count), side = s => buffer(blink.map((v, i) => Math.sign(P[i - i % 3]) === s ? v : 0), 3)
  const morph = [side(1), side(-1), ...moods(P, raw.eye[1])], normal = buffer(unpack(own.normal), 3, true), shade = shading(own), built = new Map()
  const ball = part => {
    const p = raw[part], P = unpack(p.position), g = new T.BufferGeometry()
    for (let i = 0; i < P.length; i += 3) { const s = P[i] > 0 ? 1 : -1; for (let c = 0; c < 3; c++) { const k = c ? 1 : s; P[i + c] = ((P[i + c] * k - from[c]) * size + to[c]) * k } }
    for (const [k, a] of Object.entries({ position: buffer(P, 3), normal: buffer(unpack(p.normal), 3, true), uv: buffer(unpack(p.uv), 2), color: buffer(Float32Array.from(unpack(p.color), v => v / 255 * 3), 3) })) g.setAttribute(k, a)
    g.setIndex(buffer(unpack(p.index), 1))
    return g
  }
  const center = raw.eye.map((v, c) => (v - from[c]) * size + to[c])
  // 眼球上的眼皮陰影跟著帽簷往下移一點。
  const body = { eye: [center[0], center[1] - .0024], scale: raw.scale * size, g: name }, white = dryEye(eyeMaterial(body, false)), color = dryEye(eyeMaterial(body, true))
  white.color.multiplyScalar(1.75); color.color.set(own.iris).multiplyScalar(1.5)
  return {
    own, map, fine, shared, tone: new T.Color(...own.mean), white, color, sclera: ball('sclera'), iris: gazing(ball('iris'), center), lash: lashes(own.lash, own.shut, to),
    geometry(build, level) {
      if (!built.has(build)) { const k = build * raw.swell / 127, position = build ? buffer(P.map((v, i) => v + shared.swell[i] * k), 3) : buffer(P, 3); built.set(build, shared.levels.map(index => { const g = new T.BufferGeometry(); for (const [key, a] of Object.entries({ position, normal, shade, ...shared.shared })) g.setAttribute(key, a); g.setIndex(index); g.morphTargetsRelative = true; g.morphAttributes.position = morph; g.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.7); g.userData.shared = true; return g })) }
      return built.get(build)[level]
    },
  }
}

// 電腦球員模型的頭和其他皮膚沒有相連，照三角面的連接關係找出頭，戴上新臉以後不畫它。
let crown = null
const headless = new WeakMap()
function findHead(source, eye) {
  const P = source.attributes.position, I = source.index.array, near = Int32Array.from({ length: P.count }, (_, i) => i), find = i => { while (near[i] !== i) i = near[i] = near[near[i]]; return i }, first = new Map()
  for (let i = 0; i < P.count; i++) { const key = [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 4e3)).join(); if (first.has(key)) near[find(i)] = find(first.get(key)); else first.set(key, i) }
  for (let i = 0; i < I.length; i += 3) { near[find(I[i + 1])] = find(I[i]); near[find(I[i + 2])] = find(I[i]) }
  let tip = I[0]
  for (const v of I) if (P.getY(v) < eye && P.getY(v) > eye - .08 && Math.abs(P.getX(v)) < .03 && P.getZ(v) > P.getZ(tip)) tip = v
  const top = find(tip)
  return Uint8Array.from({ length: P.count }, (_, i) => find(i) === top ? 1 : 0)
}
function withoutHead(source, shared) {
  if (!headless.has(source)) {
    const I = source.index.array, rest = [], g = new T.BufferGeometry()
    for (let i = 0; i < I.length; i += 3) if (!crown[I[i]]) rest.push(I[i], I[i + 1], I[i + 2])
    for (const [k, a] of Object.entries(source.attributes)) g.setAttribute(k, a)
    g.setAttribute('shade', shared.body); g.setIndex(rest); g.boundingSphere = source.boundingSphere; g.userData.shared = true
    headless.set(source, g)
  }
  return headless.get(source)
}

// 換上新臉。skin 是原本的皮膚網格，full 是它最細的模型，body 是體型，hair 是髮色。
export function wearFace(face, { root, pose, skin, full, body, hair, seed }) {
  const { shared, tone } = face, tint = new T.Color(hair), old = skin.material
  crown ??= findHead(full, shared.raw.eye[1])
  const flesh = fleshMaterial({ pores: shared.pores, tone, hair: tint }), mine = fleshMaterial({ pores: shared.pores, tone, hair: tint, own: { map: face.map, fine: face.fine, eye: shared.raw.eye[1] } })
  const mesh = new T.SkinnedMesh(face.geometry(body, 0), mine), eyes = new T.Group(), mood = createMood(seed)
  mesh.name = 'head'; mesh.bindMode = T.DetachedBindMode; mesh.bind(pose.skeleton, IDENTITY); mesh.castShadow = mesh.receiveShadow = true
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.7)
  const add = (g, m, name) => { const o = new T.Mesh(g, m); o.name = name; o.frustumCulled = false; eyes.add(o); return o }
  eyes.name = 'eyes'; eyes.matrixAutoUpdate = false
  add(face.sclera, face.white, 'sclera').receiveShadow = true
  const iris = add(face.iris, face.color, 'iris'), lash = add(face.lash, LASH, 'lash')
  iris.receiveShadow = true; lash.renderOrder = 1
  skin.material = flesh
  root.add(mesh, eyes)
  old.dispose()
  const open = face.own.open
  return {
    // 給對照頁和檢查用：固定眨眼的程度，null 就照平常的神情。
    blink: null,
    update(time, dt, level, posed = false) {
      skin.geometry = withoutHead(skin.geometry, shared)
      mesh.geometry = face.geometry(body, level)
      eyes.visible = level < 2; lash.visible = level < 1
      eyes.matrix.copy(pose.at('head'))
      const still = posed || this.blink !== null, { lid, x, y, smile, frown } = mood(time, dt), shut = open + (still ? this.blink ?? 0 : lid) * (1 - open), w = mesh.morphTargetInfluences
      w[0] = w[1] = shut; w[2] = still ? .25 : smile; w[3] = still ? 0 : frown
      lash.morphTargetInfluences.fill(shut)
      iris.morphTargetInfluences[0] = still ? 0 : x; iris.morphTargetInfluences[1] = still ? 0 : y
    },
    dispose() { flesh.dispose(); mine.dispose() },
  }
}
