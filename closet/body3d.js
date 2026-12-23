// 3D 紙娃娃的身體、臉和髮型。骨架以棒球員為準（公尺），其他球類裝上時再縮放。
import * as T from 'three'
import { SKINS, HAIR_COLORS, EYE_COLORS } from './wardrobe.js?v=3'
import { Shape, V, TAU, clamp, lerp, ease, shade, blend, basics, stage, PI, sin, cos, abs, max, min } from './cloth3d.js?v=3'

export const BONE = { upper: .326, fore: .326, thigh: .438, shin: .438, shoulder: { m: .204, f: .172 }, hip: .093, head: .749 }
// 站直時每個骨頭在身體座標裡的位置，讓印花和漸層跨過關節也接得上。
export const REST = {
  hips: [0, .94, 0], torso: [0, .94, 0], head: [0, 1.689, 0],
  upper: s => [s * .2, 1.43, 0], fore: s => [s * .2, 1.104, 0], hand: s => [s * .2, .778, 0],
  thigh: s => [s * .093, .936, 0], shin: s => [s * .093, .498, 0], foot: s => [s * .093, .083, 0],
}

function table(rows) {
  return y => {
    if (y >= rows[0][0]) return rows[0].slice(1)
    for (let i = 1; i < rows.length; i++) if (y >= rows[i][0]) {
      const a = rows[i - 1], b = rows[i], t = (y - a[0]) / (b[0] - a[0])
      return a.slice(1).map((v, k) => lerp(v, b[k + 1], t * t * (3 - 2 * t) * .5 + t * .5))
    }
    return rows.at(-1).slice(1)
  }
}
// 軀幹的橫切面：[高度, 半寬, 半深, 前後]。
const TORSO = {
  m: table([[.612, .056, .056, .004], [.592, .08, .067, -.003], [.573, .116, .079, -.007], [.552, .15, .09, -.008], [.522, .177, .104, -.007], [.48, .192, .118, -.004], [.43, .194, .128, .001], [.36, .185, .128, .004], [.28, .166, .118, .004],
    [.2, .149, .107, .002], [.13, .146, .105, 0], [.06, .152, .11, -.003], [0, .157, .115, -.006], [-.04, .15, .107, -.008], [-.075, .124, .09, -.009], [-.105, .08, .07, -.01]]),
  f: table([[.612, .046, .047, .002], [.592, .066, .056, -.003], [.572, .1, .066, -.007], [.55, .131, .075, -.009], [.52, .147, .085, -.008], [.48, .153, .094, -.004], [.43, .155, .104, .002], [.38, .152, .11, .006], [.32, .143, .105, .006],
    [.25, .124, .094, .004], [.18, .113, .087, .002], [.12, .12, .091, 0], [.06, .143, .106, -.005], [0, .159, .119, -.01], [-.04, .152, .112, -.012], [-.075, .124, .094, -.012], [-.105, .08, .072, -.012]]),
}
const ARM = { m: [[0, .054], [.3, .051], [.62, .046], [1, .039], [1.22, .042], [1.5, .037], [1.84, .028], [2, .027]], f: [[0, .043], [.3, .041], [.62, .037], [1, .031], [1.22, .033], [1.5, .029], [1.84, .022], [2, .021]] }
const LEG = { m: [[0, .09], [.2, .086], [.55, .073], [.88, .057], [1, .054], [1.12, .053], [1.32, .057], [1.6, .046], [1.88, .034], [2, .034]], f: [[0, .09], [.2, .085], [.55, .068], [.88, .051], [1, .047], [1.12, .046], [1.32, .05], [1.6, .04], [1.88, .029], [2, .029]] }
function along(rows, t) {
  for (let i = 1; i < rows.length; i++) if (t <= rows[i][0]) return lerp(rows[i - 1][1], rows[i][1], (t - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]))
  return rows.at(-1)[1]
}
export const torsoAt = (g, y) => TORSO[g](y)
export const armAt = (g, t) => along(ARM[g], clamp(t, 0, 2))
export const legAt = (g, t) => along(LEG[g], clamp(t, 0, 2))

// 女生的胸型和男生的胸肌，衣服跟著同一個弧度走。
export function chest(g, p, a, y, drape) {
  const front = max(0, cos(a)), x = abs(p[0])
  if (!front) return
  // 布料會撐開，不會陷進胸口中間。
  if (g === 'f') p[2] += .03 * front * (drape && x < .056 ? 1 - .3 * (1 - x / .056) ** 2 : Math.exp(-(((x - .056) / .05) ** 2))) * Math.exp(-(((y - .372) / .056) ** 2))
  else p[2] += .011 * front * Math.exp(-(((abs(p[0]) - .082) / .07) ** 2)) * Math.exp(-(((y - .425) / .055) ** 2))
}

// 只畫露出來的皮膚；衣服蓋住的地方省略，動作再大也不會穿出來。
export function skinTorso(S, g, skin, from, to) {
  const rows = []
  for (let i = 0; i <= 14; i++) { const y = lerp(from, to, i / 14), [rx, rz, z] = torsoAt(g, y); rows.push([y, rx, rz, z]) }
  S.loft('skin', rows, { n: 24, tint: skin, warp: (p, a, v, j) => { chest(g, p, a, rows[j][0]); return 1 } })
}
export function skinNeck(S, g, skin) {
  const k = g === 'f' ? .84 : 1
  S.loft('skin', [[.7, .054 * k, .054 * k, .004], [.66, .051 * k, .052 * k, .003], [.63, .053 * k, .053 * k, .002], [.605, .062 * k, .059 * k, .001], [.588, .086 * k, .066 * k, -.004], [.568, .124 * k, .073 * k, -.008], [.54, .15 * k, .086 * k, -.009]],
    { n: 18, tint: skin, warp: (p, a, v) => 1 - .3 * Math.exp(-(((v - .22) / .2) ** 2)) * (.6 + .4 * max(0, cos(a))) })
}
// 大腿比小腿扁一點，臀部往後突；衣褲的飾條、口袋都要跟著同一個弧度。
export const legDepth = (segment, t) => segment ? [1, -.012 * Math.exp(-(((t - .3) / .22) ** 2))] : [1.08 - .08 * clamp(t), -.013 * Math.exp(-(((t - .04) / .17) ** 2))]
const reach = { arm: [BONE.upper, BONE.fore], leg: [BONE.thigh, BONE.shin] }
// 四肢某一段的橫切面，t 從 0（肩、髖）到 2（腕、踝）。segment 是第幾節骨頭。
export function limbRows(kind, g, segment, from, to, extra = 0, steps = 7) {
  const at = kind === 'arm' ? armAt : legAt, L = reach[kind][segment], rows = []
  for (let i = 0; i <= steps; i++) {
    const t = lerp(from, to, i / steps), r = at(g, segment + t) + (typeof extra === 'function' ? extra(t) : extra)
    const [deep, z] = kind === 'leg' ? legDepth(segment, t) : [1, 0]
    rows.push([-t * L, r, r * deep, z])
  }
  return rows
}
export function skinLimb(S, kind, g, segment, from, to, skin) {
  if (to - from < .01) return
  const rows = limbRows(kind, g, segment, from, to)
  // 關節處收圓，手肘和膝蓋彎曲時不會露出開口。
  if (from <= 0) rows.unshift([kind === 'arm' ? .042 : .05, .006], [kind === 'arm' ? .03 : .036, rows[0][1] * .72, rows[0][2] * .72, rows[0][3]], [.014, rows[0][1] * .965, rows[0][2] * .965, rows[0][3]])
  if (to >= 1) { const r = rows.at(-1); rows.push([r[0] - .014, r[1] * .965], [r[0] - .03, r[1] * .72], [r[0] - .042, .006]) }
  S.loft('skin', rows, { n: kind === 'leg' ? 24 : 18, tint: skin })
}
export function skinHand(S, g, s, tint, bucket = 'skin') {
  const k = g === 'f' ? .86 : 1
  S.ball(bucket, [s * .004, 0, -.004], [.04 * k, .046 * k, .034 * k], { tint })
  for (let i = 0; i < 4; i++) {
    const y = (1.5 - i) * .02 * k
    S.ball(bucket, [-s * .012 * k, y, .017 * k], [.03 * k, .0105 * k, .017 * k], { tint, rot: [0, -s * .3, 0], n: 9, m: 6 })
    S.ball(bucket, [-s * .029 * k, y, .005 * k], [.012 * k, .0104 * k, .018 * k], { tint, rot: [0, s * .26, 0], n: 8, m: 5 })
  }
  S.ball(bucket, [s * .014 * k, .02 * k, .021 * k], [.0155 * k, .031 * k, .017 * k], { tint, rot: [0, s * .2, s * .68], n: 9, m: 6 })
}
export const toeSpring = (z, y, k) => .013 * ease(z, .1 * k, .18 * k) * ease(-y, 0, .045)
export function skinFoot(S, g, tint, bucket = 'skin') {
  const k = g === 'f' ? .88 : 1
  S.loft(bucket, [[.05, .032 * k, .034 * k, -.008], [.02, .034 * k, .046 * k, -.002], [-.01, .038 * k, .075 * k, .022], [-.035, .042 * k, .104 * k, .046], [-.055, .043 * k, .112 * k, .05], [-.07, .034 * k, .1 * k, .046], [-.074, .004, .02, .04]], { n: 16, tint, warp: p => { p[1] += toeSpring(p[2], p[1], k); return 1 } })
}

// ---------- 頭 ----------

const SKULL = table([[.186, .004, .004, .004], [.18, .038, .037, .038], [.165, .07, .067, .073], [.14, .095, .089, .1], [.105, .112, .104, .118], [.06, .1195, .11, .124], [.015, .12, .111, .121], [-.025, .1155, .11, .112],
  [-.058, .104, .1045, .097], [-.084, .084, .094, .077], [-.102, .058, .077, .052], [-.113, .032, .057, .03], [-.118, .004, .035, .004]])
const FACE = { w: .26, h: .32, x: -.13, y: -.125 }
const UNIT = .00275 // 商城紙娃娃的 1 個單位

// 頭髮和帽子共用的頭型：a 是左右角度（0 正面），p 是離頭頂的角度。
const soft = (a, b) => (a + b + Math.sqrt((a - b) ** 2 + 1e-5)) / 2
export function scalp(a, p, lift = 0) {
  const r = 1 + lift / .12, y = .05 + .1365 * r * cos(p)
  let x = .1195 * r * sin(p), f = .112 * r * sin(p), b = .124 * r * sin(p)
  // 耳朵以下頭型往下巴收，頭髮和帽緣要貼著真正的頭骨，不然會陷進後腦。
  if (p > .25) {
    const [w, zf, zb] = SKULL(clamp(y, -.1, .18)), k = ease(p, .25, .5)
    x = lerp(x, soft(x, w + lift * .9), k); f = lerp(f, soft(f, zf + lift * .9), k); b = lerp(b, soft(b, zb + lift * .9), k)
  }
  return [x * sin(a), y, (cos(a) > 0 ? f : b) * cos(a)]
}

function drawFace(c, look, mood) {
  const f = look.g === 'f', skin = SKINS[look.s] ?? SKINS[1], eye = (EYE_COLORS[look.e] ?? EYE_COLORS[0])[1], line = '#2b2430'
  const W = c.canvas.width, H = c.canvas.height, k = W / FACE.w * UNIT
  c.fillStyle = skin
  c.fillRect(0, 0, W, H)
  c.save()
  c.translate(W / 2, H * (1 - -FACE.y / FACE.h))
  c.scale(k, k)
  c.lineCap = c.lineJoin = 'round'
  const oval = (x, y, rx, ry, fill) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fillStyle = fill; c.fill() }
  const path = (d, color, width) => { c.strokeStyle = color; c.lineWidth = width; c.stroke(new Path2D(d)) }
  for (const s of [-1, 1]) {
    const blush = c.createRadialGradient(s * 25, 17, 0, s * 25, 17, 10)
    blush.addColorStop(0, '#ff6f82a8')
    blush.addColorStop(1, '#ff6f8200')
    oval(s * 25, 17, 10, 6, blush)
  }
  for (const s of [-1, 1]) {
    const x = s * 19, y = 0
    const shut = mood === 'blink' || mood === 'happy' || mood === 'wink' && s > 0
    if (shut) {
      const up = mood !== 'blink'
      path(up ? `M${x - 9.5} 4Q${x} -8 ${x + 9.5} 4` : `M${x - 9.5} 1Q${x} 7 ${x + 9.5} 1`, line, 3)
      if (f) path(`M${x + 9.4 * s} ${up ? 3 : 1}l${4 * s} ${up ? -2 : 1.4}`, line, 2)
    } else {
      const iris = c.createLinearGradient(0, y - 9, 0, y + 11)
      iris.addColorStop(0, shade(eye, .32)); iris.addColorStop(.55, eye); iris.addColorStop(1, blend(eye, '#ffffff', .42))
      c.save()
      c.beginPath(); c.ellipse(x, y, 9.8, 11.8, 0, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.clip()
      oval(x + s * .2, y + 1, 7.8, 10.2, iris)
      oval(x + s * .2, y + 1.6, 3.7, 5.2, shade(eye, .16))
      const lid = c.createLinearGradient(0, y - 12, 0, y - 3)
      lid.addColorStop(0, '#2b243066'); lid.addColorStop(1, '#2b243000')
      c.fillStyle = lid; c.fillRect(x - 12, y - 13, 24, 12)
      c.restore()
      oval(x - 2.7, y - 3.8, 3, 3.1, '#fff')
      oval(x + 3.2, y + 5, 1.5, 1.5, '#ffffffe6')
      path(`M${x - 10.6 * s} ${y - 1}Q${x - 2 * s} ${y - 15.4} ${x + 11 * s} ${y - 4}`, line, f ? 3.5 : 3.1)
      if (f) path(`M${x + 10.4 * s} ${y - 4.4}l${4 * s} -3.2M${x + 8.2 * s} ${y - 7.6}l${3 * s} -3.6`, line, 2)
      path(`M${x - 6 * s} ${y + 11.6}Q${x} ${y + 13.2} ${x + 6 * s} ${y + 11.2}`, shade(skin, .68), 1)
    }
    const raise = mood === 'happy' || mood === 'wink' ? -2 : 0
    path(`M${x - 7 * s} ${y - 19 + raise}Q${x} ${y - 23.4 + raise} ${x + 8 * s} ${y - (f ? 19.5 : 20) + raise}`, line, f ? 1.9 : 2.9)
  }
  path('M-2 17q2 2 4 0', shade(skin, .62), 1.5)
  if (mood === 'happy' || mood === 'wink') {
    c.fillStyle = '#8f2f3c'
    const mouth = new Path2D('M-8 24.5Q0 27 8 24.5Q6.5 34.5 0 34.5Q-6.5 34.5 -8 24.5Z')
    c.fill(mouth)
    c.fillStyle = '#ff8f9b'; c.beginPath(); c.ellipse(0, 33, 4.2, 2.6, 0, 0, TAU); c.save(); c.clip(mouth); c.fill(); c.restore()
    c.fillStyle = '#fff'; c.save(); c.clip(mouth); c.fillRect(-7, 23.4, 14, 3.2); c.restore()
    c.strokeStyle = line; c.lineWidth = 1.7; c.stroke(mouth)
  } else if (f) {
    const lips = new Path2D('M-7 25q7 6 14 0q-7 2.4 -14 0Z')
    c.fillStyle = '#d9536a'; c.fill(lips); c.strokeStyle = line; c.lineWidth = 1.3; c.stroke(lips)
  } else path('M-7 24.5q7 5 14 0', line, 1.9)
  c.restore()
}

const faces = new Map()
function faceMaps(look) {
  const key = [look.g, look.s, look.e].join()
  if (faces.has(key)) return faces.get(key)
  const moods = {}
  faces.set(key, moods)
  if (typeof document !== 'undefined') for (const mood of ['calm', 'blink', 'happy', 'wink']) {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 630
    drawFace(canvas.getContext('2d'), look, mood)
    const map = moods[mood] = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
  }
  return moods
}
// 每個角色有自己的表情，貼圖共用。
export function faceMaterial(look) {
  const moods = faceMaps(look), uniforms = { face: { value: moods.calm ?? null }, time: stage.time, mgRim: stage.rim }
  const material = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .56 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace=uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D face;uniform vec3 mgRim;varying vec2 vFace;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb*=texture2D(face,vFace).rgb*vColor.rgb;')
      .replace('#include <opaque_fragment>', `vec3 fv=normalize(vViewPosition);float fe=smoothstep(.5,1.,1.-saturate(dot(normal,fv)));
        outgoingLight+=mgRim*diffuseColor.rgb*fe*fe+diffuseColor.rgb*vec3(.1,.05,.034);
        #if NUM_DIR_LIGHTS > 0
          float sl=dot(normal,directionalLights[0].direction);
          outgoingLight+=diffuseColor.rgb*vec3(.3,.11,.07)*exp(-sl*sl*4.8)*(.48+.52*smoothstep(-.48,.38,sl))*directionalLights[0].color*.28;
        #endif
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'mg-wear-face'
  material.userData.ibl = 0
  return { material, set: mood => { if (moods[mood]) uniforms.face.value = moods[mood] } }
}

export function headShape(S, look) {
  const f = look.g === 'f', skin = SKINS[look.s] ?? SKINS[1], n = 40, rows = []
  for (let i = 0; i <= 34; i++) { const t = i / 34; rows.push(lerp(.186, -.118, t < .1 ? t * .5 : t < .85 ? .05 + (t - .1) * .98 : .785 + (t - .85) * 1.4334)) }
  S.sheet('face', n, rows.length - 1, (u, v, i, j) => {
    const y = rows[j], a = -PI + TAU * u, [w, zf, zb] = SKULL(y)
    const jaw = f ? 1 - .13 * ease(-y, .02, .1) : 1 - .02 * ease(-y, .03, .1)
    const front = cos(a) > 0
    let x = w * jaw * sin(a), z = front ? zf * cos(a) ** .82 : zb * cos(a)
    if (front) z += .011 * Math.exp(-((x / .0105) ** 2) - ((y + .046) / .012) ** 2) - .0035 * Math.exp(-(((abs(x) - .052) / .03) ** 2) - (y / .03) ** 2)
    return [x, y, z, 1 - .16 * ease(-y, .085, .118)]
  }, {
    wrap: true, tint: '#fff',
    uv: (u, v, x, y, z) => [clamp((x - FACE.x) / FACE.w * (z > -.02 ? 1 : 0), .004, .996), clamp((y - FACE.y) / FACE.h, .004, .996)],
  })
  for (const s of [-1, 1]) {
    S.ball('skin', [s * .1195, -.004, -.006], [.015, .028, .02], { tint: skin, rot: [0, s * .25, 0] })
    S.ball('skin', [s * .1275, -.005, -.001], [.006, .016, .011], { tint: shade(skin, .72), rot: [0, s * .25, 0], n: 8, m: 6 })
  }
}

// ---------- 髮型 ----------

const skullRadius = (a, y) => { const [w, zf, zb] = SKULL(clamp(y, -.1, .18)); return 1 / Math.sqrt((sin(a) / w) ** 2 + (cos(a) / (cos(a) > 0 ? zf : zb)) ** 2) }
// 戴帽子時把帽緣以上的頭髮收進帽子裡；髮帶和頭冠只壓扁那一圈。
export function pressHair(S, { line, bands = [] }) {
  const pos = S.buckets.get('hair')?.pos
  if (pos) for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2], a = Math.atan2(x, z), r = Math.hypot(x, z)
    let lift = .3
    if (line) { const edge = line(a); if (y > edge - .014) lift = lerp(.02, -.012, ease(y, edge - .014, edge - .002)) }
    for (const [from, to, flat] of bands) lift = min(lift, flat + .02 * (max(0, from - y, y - to) / .03) ** 2)
    const limit = max(.002, skullRadius(a, y) + lift)
    if (r > limit) { pos[i] = x * limit / r; pos[i + 2] = z * limit / r; if (line && y > .18) pos[i + 1] = .18 + (y - .18) * .12 }
  }
}

const path = (list, lifts) => list.map(([a, p], i) => scalp(a, p, lifts[min(i, lifts.length - 1)]))
// 貼著頭皮的一束髮：粗細從髮根到髮尾收尖。
function lock(S, tint, list, lifts, width, { tip = shade(tint, .74), flat = .42 } = {}) {
  const pts = path(list, lifts), mid = pts[pts.length >> 1]
  S.tube('hair', pts, [width * .7, width, width * .92, width * .6, .001], { n: 8, tint, tip, flat, up: [mid[0] || .001, .02, mid[2]] })
}
function strand(S, tint, points, radii, { flat = .6, tip = shade(tint, .72), up = [0, 0, 1], n = 9 } = {}) {
  S.tube('hair', points, radii, { n, tint, tip, flat, up })
}
const hairline = a => { const b = abs(a); return b < .8 ? lerp(1.2, 1.34, b / .8) : b < 1.5 ? lerp(1.34, 1.92, ease(b, .8, 1.5)) : lerp(1.92, 2.6, ease(b, 1.5, 2.5)) }
function crown(S, tint, lift, { line = hairline, n = 44, ridge = .0016 } = {}) {
  S.sheet('hair', n, 12, (u, v) => {
    const a = -PI + TAU * u, p = line(a) * v
    const [x, y, z] = scalp(a, p, max(.0045, lift * (1 - .75 * ease(v, .82, 1))) + ridge * sin(a * 19 + v * 3) * ease(v, .1, .4))
    return [x, y, z, .86 + .14 * sin(a * 19 + v * 3) - .3 * ease(v, .72, 1)]
  }, { tint, wrap: true })
}

// 回傳可以擺動的髮束群組（馬尾、雙馬尾）。hatted 時收起會頂到帽子的髮量。
export function hairShape(S, look, hatted, tails) {
  const f = look.g === 'f', style = look.h ?? 0, tint = (HAIR_COLORS[look.c] ?? HAIR_COLORS[0])[1]
  const lift = hatted ? .006 : .015
  const fringe = (list, width = .021, start = hatted ? 1.02 : .5) => {
    for (const [a0, a1, e, w = 1] of list) { const end = e + (hatted ? .16 : 0); lock(S, tint, [[a0, start], [lerp(a0, a1, .35), lerp(start, end, .4)], [lerp(a0, a1, .75), lerp(start, end, .76)], [a1, end]], [lift + .002, lift + .011, lift + .01, .007], width * w * (hatted ? 1.12 : 1)) }
  }
  const down = (a, from, y, w, out = .012) => { // 垂在臉側的長髮
    const [x, , z] = scalp(a, 1.6, .012), s = Math.sign(a) || 1
    strand(S, tint, [scalp(a * .86, from, lift + .004), [x, .02, z], [x + s * out, lerp(.02, y, .55), z], [x + s * out * .4, y, z * .92]], [w * .7, w, w * .95, .002], { flat: .5, up: [x, 0, z] })
  }
  if (!f) {
    if (style === 3) { crown(S, blend(tint, SKINS[look.s] ?? '#f8cfae', .16), .0062, { ridge: .0003 }); return }
    crown(S, tint, lift)
    for (const s of [-1, 1]) lock(S, tint, [[s * 1.36, 1.1], [s * 1.42, 1.5], [s * 1.42, 1.82], [s * 1.38, 2.02]], [lift, .01, .008, .004], .017)
    if (style === 0) fringe([[-1.02, -1.12, 1.62], [-.68, -.8, 1.52], [-.32, -.48, 1.46], [.02, -.14, 1.5], [.36, .2, 1.44], [.7, .56, 1.52], [1, .96, 1.62]])
    if (style === 1) {
      fringe([[-.95, -1.08, 1.5], [-.5, -.66, 1.56], [0, -.12, 1.62], [.45, .5, 1.52], [.95, 1.06, 1.5]], .023)
      if (!hatted) for (const [p, n, len, off, w] of [[.12, 1, .105, 0, .04], [.5, 6, .1, .2, .044], [.95, 9, .085, 0, .044], [1.42, 9, .06, .35, .042], [1.95, 8, .034, 0, .038]]) for (let i = 0; i < n; i++) {
        const a = off + TAU * i / n
        if (p > .9 && abs(Math.atan2(sin(a), cos(a))) < (p > 1.3 ? 1.36 : .62)) continue
        // 髮根埋進頭皮裡，每一撮都從頭上長出來。
        const b = scalp(a, p, -.034), m = scalp(a + .04, p - .06, .026), t = scalp(a + .12, max(.02, p - (p > 1.8 ? -.3 : .2)), len)
        strand(S, tint, [b, m, t], [w, w * .82, .001], { flat: .82, n: 9 })
      }
    }
    if (style === 2) for (const s of [-1, 1]) for (const [a0, a1, end, w] of [[.04, .52, 1.66, 1.25], [.16, .9, 1.78, 1.35], [.4, 1.26, 1.86, 1.3]])
      lock(S, tint, [[s * a0, hatted ? 1 : .34], [s * lerp(a0, a1, .5), lerp(.34, end, .42)], [s * lerp(a0, a1, .86), lerp(.34, end, .76)], [s * a1, end]], [lift, lift + .014, lift + .013, .01], .026 * w)
    if (style === 4) {
      fringe([[-.95, -1.1, 1.66], [-.55, -.74, 1.56], [-.15, -.34, 1.5], [.25, .08, 1.56], [.6, .5, 1.52], [.95, 1, 1.66]], .023)
      for (let i = -3; i <= 3; i++) { const x = i * .031; strand(S, tint, [scalp(PI + i * .3, 2, .01), [x * 1.1, -.09, -.108], [x * 1.25, -.16, -.115 + abs(i) * .004], [x * 1.45, -.215 + abs(i) * .012, -.135]], [.021, .026, .02, .001], { flat: .55 }) }
    }
    if (style === 5) {
      const golden = PI * (3 - Math.sqrt(5)), curl = (a, p) => .5 + .5 * sin(a * 9 + p * 5) * cos(p * 11 - a * 4)
      if (!hatted) S.sheet('hair', 60, 26, (u, v) => {
        const a = -PI + TAU * u, line = hairline(a) - .03, p = line * v, k = curl(a, p)
        return [...scalp(a, p, (.034 + .012 * k) * (1 - .6 * ease(v, .84, 1))), .78 + .3 * k]
      }, { tint, wrap: true })
      for (let i = 0; i < 120; i++) {
        const p = Math.acos(1 - 1.7 * (i + .5) / 120), a = Math.atan2(sin(i * golden), cos(i * golden))
        if (p > hairline(a) - .06 || hatted && p < 1.02) continue
        S.ball('hair', scalp(a, p, hatted ? .006 : .03), hatted ? .016 : .0285 + .004 * sin(i * 3.1), { tint: shade(tint, [.94, 1.04, 1.12][i % 3]), n: 8, m: 6 })
      }
    }
    return
  }
  crown(S, tint, lift)
  fringe([[-.98, -1.04, 1.66, .9], [-.64, -.74, 1.52], [-.3, -.4, 1.45], [.02, -.06, 1.5], [.34, .28, 1.44], [.66, .64, 1.52], [.98, 1.04, 1.66, .9]], .022)
  const tie = '#ff6f91'
  const swing = (x, y, z) => { const part = new Shape([x, REST.head[1] + y, z]); tails.push({ part, at: [x, y, z] }); return part }
  if (style === 0) {
    for (const s of [-1, 1]) down(s * 1.24, 1.1, -.105, .015)
    const t = hatted ? swing(0, .03, -.128) : swing(0, .112, -.128)
    t.ring('cloth', [0, .004, -.016], .02, .0125, { tint: tie, rot: [hatted ? 1.5 : 1.15, 0, 0], n: 18 })
    const up = hatted ? .004 : .034
    strand(t, tint, [[0, -.002, .014], [0, up * .7, -.03], [0, up * .7 - .02, -.074], [0, -.12, -.098], [0, -.23, -.084], [0, -.33, -.05]], [.013, .024, .042, .042, .028, .001], { flat: .8, n: 12, up: [1, 0, 0] })
    for (const s of [-1, 1]) {
      strand(t, shade(tint, .9), [[0, 0, 0], [s * .018, up * .7, -.034], [s * .036, -.05, -.082], [s * .037, -.16, -.094], [s * .03, -.28, -.062]], [.01, .02, .027, .022, .001], { flat: .8 })
      strand(t, shade(tint, 1.12), [[0, .004, 0], [s * .01, up, -.044], [s * .018, -.03, -.108], [s * .014, -.14, -.128], [s * .02, -.24, -.106]], [.01, .017, .021, .016, .001], { flat: .7 })
    }
  } else if (style === 1) for (const s of [-1, 1]) {
    down(s * 1.2, 1.1, -.075, .014)
    const t = swing(s * .118, hatted ? .01 : .06, -.052)
    t.ring('cloth', [s * .006, 0, 0], .019, .0105, { tint: '#ffcf3f', rot: [0, 0, s * 1.25], n: 16 })
    strand(t, tint, [[-s * .012, 0, 0], [s * .04, .014, 0], [s * .072, -.07, .002], [s * .076, -.2, .006], [s * .06, -.33, .012]], [.014, .031, .039, .031, .001], { flat: .88, n: 11 })
    for (const k of [-1, 1]) strand(t, shade(tint, k < 0 ? 1.12 : .9), [[0, 0, 0], [s * .046, .01, k * .012], [s * .09, -.08, k * .02], [s * .096, -.2, k * .024], [s * .07, -.29, k * .03]], [.01, .02, .024, .019, .001], { flat: .8 })
  } else if (style === 2) {
    // 上緣藏在頭頂的髮量下面，從頭頂自然垂到下巴。
    S.sheet('hair', 48, 16, (u, v) => {
      const from = 1 - .02 * v, a = lerp(from, TAU - from, u), w = Math.atan2(sin(a), cos(a)), front = ease(1.6 - abs(w), 0, .6), out = ease(v, 0, .34)
      const [x, y, z] = scalp(w, lerp(.8, 1.52, min(1, v * 2.4)), lift * .8 * (1 - out) + (.02 + .014 * sin(v * PI * .92)) * out + .002 * sin(a * 24) * out)
      const tuck = 1 - .14 * ease(v, .8, 1), drop = max(0, v - .4167) / .5833
      return [x * tuck, lerp(y, -.118 + .02 * front, drop), z * tuck, .92 + .1 * sin(a * 24) - .26 * ease(v, .84, 1)]
    }, { tint })
    for (const s of [-1, 1]) down(s * 1.02, .8, -.095, .019, -.004)
  } else if (style === 3 || style === 5) {
    const wavy = style === 5, len = wavy ? -.36 : -.44
    S.sheet('hair', 44, 24, (u, v) => {
      const a = lerp(1.25, TAU - 1.25, u), w = Math.atan2(sin(a), cos(a)), out = ease(v, 0, .24), d = max(0, v - .22) / .78, off = ease(d, .1, .5)
      const [x, y0, z] = scalp(w, lerp(.8, 1.55, min(1, v / .22)), lift * .8 * (1 - out) + .016 * out + .002 * sin(a * 26) * out)
      const wave = wavy ? .014 * sin(d * 15 + w * 2) * ease(d, .15, .5) : 0, y = lerp(y0, len + (wavy ? .018 * sin(u * 20) : .012 * sin(u * 31)), d)
      return [x * (1 + (wavy ? .28 : .05) * off * sin(d * PI)) + wave, y, lerp(z, min(z, -.03) - .06 * (1 - abs(sin(w)) * .5), off) + wave * .6, .9 + .12 * sin(a * 26) - .24 * ease(v, .88, 1)]
    }, { tint })
    for (const s of [-1, 1]) {
      down(s * 1.24, 1.05, wavy ? -.2 : -.19, wavy ? .024 : .019, wavy ? .02 : .008)
      if (wavy) for (const k of [0, 1]) strand(S, k ? shade(tint, 1.12) : tint, Array.from({ length: 7 }, (_, i) => [s * ((i ? .114 : .1) + .012 * k + .018 * sin(i * 1.5 + k) * min(1, i / 2)), .075 - i * .068, -.03 - k * .045 + .014 * cos(i * 1.5)]), [.002, .024, .031, .031, .028, .02, .001], { flat: .8 })
    }
  } else if (style === 4) {
    for (const s of [-1, 1]) down(s * 1.2, 1.1, -.065, .013)
    if (!hatted) {
      S.ball('hair', [0, .212, -.022], [.056, .05, .056], { tint, n: 18, m: 12, warp: (a, b) => 1 + .05 * sin(a * 5 + b * 6) })
      S.ring('cloth', [0, .176, -.02], .037, .011, { tint: tie, n: 22 })
    }
  }
}

export { T }
