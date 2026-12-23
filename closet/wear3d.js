// 3D 衣服：上衣、下衣、襪子、鞋子和套裝。版型對照商城的 2D 紙娃娃。
// 每件衣服把零件加到對應的骨頭上，裙子和披風另外描述成會飄動的布片。
import { Shape, TAU, clamp, lerp, ease, shade, starPath, heartPath, circlePath, PI, sin, cos, abs, max, min } from './cloth3d.js?v=3'
import { REST, BONE, torsoAt, chest, limbRows, armAt, legAt, legDepth, toeSpring } from './body3d.js?v=3'

const W = '#fbfaf6', INK = '#2b2430', GOLD = '#f2c14a'

// 一件衣服在各骨頭上的零件，加上要遮住的皮膚範圍。
export class Piece {
  constructor(item, theme, look) {
    this.item = item
    this.t = theme
    this.c = theme.c
    this.g = look.g === 'f' ? 'f' : 'm'
    this.look = look
    this.parts = new Map()
    this.skirts = []
    this.capes = []
    this.decals = []
    this.spin = []
    this.flames = []
    this.bulk = 0
    this.drapes = []
    this.range = [1.56, .06]
  }
  on(bone, s) {
    const key = s === undefined ? bone : bone + (s < 0 ? 'R' : 'L')
    if (!this.parts.has(key)) {
      const at = REST[bone]
      this.parts.set(key, new Shape(typeof at === 'function' ? at(s) : at ?? [0, 0, 0]))
    }
    return this.parts.get(key)
  }
}
const both = fn => { fn(-1); fn(1) }

// ---------- 軀幹 ----------

// 衣服表面上的一點：a 是左右角度，y 是高度。
export function surface(g, a, y, lift = 0) {
  const [rx, rz, z] = torsoAt(g, y), p = [(rx + lift) * sin(a), y, z + (rz + lift) * cos(a)]
  chest(g, p, a, y, true)
  return p
}
const val = (f, v) => typeof f === 'function' ? f(v) : f
// 貼在身上的布片：左右邊界可以隨高度改變，用來做門襟、口袋、翻領、飾帶。
export function panel(S, bucket, g, { a = [-.2, .2], y = [.4, .2], lift = .02, tint = '#fff', nu = 6, nv = 8, thick = 0, dark = 0 }) {
  S.sheet(bucket, nu, nv, (u, v) => {
    const yy = lerp(val(y[0], u), val(y[1], u), v), p = surface(g, lerp(val(a[0], v), val(a[1], v), u), yy, val(lift, v) + thick * sin(PI * clamp(u, .02, .98)))
    return [...p, 1 - dark * v]
  }, { tint, uv: (u, v, x, y1) => [x, y1] })
}
const NECK = {
  crew: a => .597 - .02 * max(0, cos(a)), high: () => .604,
  scoop: a => .596 - .064 * ease(cos(a), .35, .95), v: a => .597 - .092 * max(0, 1 - abs(a) / .62), deep: a => .597 - .208 * max(0, 1 - abs(a) / .5),
  square: a => .596 - .082 * ease(cos(a), .72, .84), off: a => .468 - .012 * cos(a), strap: a => .468 - .03 * max(0, cos(a)) + .028 * max(0, -cos(a)) - .02 * abs(sin(a)) ** 3,
}
// 衣身。fold 是皺褶強度，waist 收腰，flare 讓下襬外擴。
// 沒給 hem 就是紮進褲頭；負的 hem 放在外面，下襬會跟著腿擺動。
export function bodice(P, { neck = 'crew', hem: at, loose = .015, fold = 1, flare = 0, bucket = 'main', tint = '#fff', rib, collar, waist = 0, extra, warp, top, line: seam } = {}) {
  const { g } = P, S = P.on('torso'), line = top ?? NECK[neck], rows = 26, n = 40, tuck = at === undefined, free = at < 0, hem = tuck ? .05 : free ? .072 : at
  const lift = y => (loose + (extra?.(y) ?? 0) - waist * Math.exp(-(((y - .17) / .08) ** 2)) + .004 * ease(y, .5, .56)) * (tuck ? 1 - .82 * ease(.115 - y, 0, .04) : 1)
  S.sheet(bucket, n, rows, (u, v) => {
    const a = -PI + TAU * u, y = lerp(line(a), hem, v), p = surface(g, a, y, lift(y))
    const edges = .3 + .7 * sin(a) ** 2
    const w = fold * (sin(11 * a + 7 * y) + .6 * cos(19 * a - 18 * y) + .7 * sin(61 * y + 5 * a)), k = .0016 * w * edges
    p[0] += k * sin(a); p[2] += k * cos(a)
    warp?.(p, a, y)
    return [...p, .98 + .045 * w * edges * fold - (free ? 0 : .2 * Math.exp(-(((y - hem) / .014) ** 2))) - .07 * Math.exp(-(((y - .15) / .05) ** 2))]
  }, { tint, wrap: true, uv: (u, v, x, y) => [(u - .5) * 1.08, y] })
  if (free) P.skirts.push({ hem: true, top: hem + .001, len: hem - at, r: .034 + flare, flush: lift(hem), depth: .0026 * fold, wave: 7, open: 0, tint, bucket, bands: rib ? [[1 - .046 / (hem - at), 1, rib, true]] : [], line: seam })
  if (tuck || free) { if (collar) neckband(P, neck, collar, lift(.58), line); return lift }
  // 下襬往內折一圈，從下面看不會是薄片。
  S.loft('cloth', [[hem + .001, ...grow(g, hem, lift(hem) + .001)], [hem - .004, ...grow(g, hem, lift(hem) - .004)], [hem + .012, ...grow(g, hem + .012, lift(hem) - .012)]], { n: 32, tint: shade(P.c[0], .62) })
  if (collar) neckband(P, neck, collar, lift(.58), line)
  return lift
}
function grow(g, y, k) { const [rx, rz, z] = torsoAt(g, y); return [rx + k, rz + k, z] }
function neckband(P, neck, tint, lift, line, r = .0062) {
  const pts = []
  for (let i = 0; i <= 32; i++) { const a = -PI + TAU * i / 32; pts.push(surface(P.g, a, line(a), lift + .001)) }
  P.on('torso').tube('cloth', pts, r, { n: 6, tint, steps: 64, up: [0, 1, 0] })
}
function buttons(P, a, ys, lift, tint = W, r = .0075, bucket = 'gloss') {
  for (const y of ys) { const p = surface(P.g, a, y, lift); P.on('torso').ball(bucket, p, [r, r, r * .42], { tint, rot: [0, a, 0], n: 9, m: 6 }) }
}
const steps = (from, to, n) => Array.from({ length: n }, (_, i) => lerp(from, to, n > 1 ? i / (n - 1) : 0))
function placket(P, lift, { from = .56, to = .088, w = .055, tint, n = 5, btn = W, a = 0 } = {}) {
  panel(P.on('torso'), 'cloth', P.g, { a: [a - w, a + w], y: [from, to], lift: lift + .003, tint: tint ?? shade(P.c[0], .9), nu: 3, nv: 14 })
  if (n) buttons(P, a, steps(from - .03, to + .04, n), lift + .008, btn)
}
// 衣領：從脖子往外翻，前面兩個尖角，後面接在一起。
function flaps(P, { tint, lift = .02, drop = .07, spread = .42, bucket = 'cloth', stand = 0, gap = .07 } = {}) {
  const S = P.on('torso'), k = P.g === 'f' ? .86 : 1, y0 = .624 + stand
  both(s => S.sheet(bucket, 18, 6, (u, v) => {
    const a = s * (gap + (spread - gap) * v * (1 - u) ** 3 + (PI - gap) * u), end = y0 - lerp(drop + .012, .033, ease(u, 0, .34))
    const N = [.0625 * k * sin(a), y0 - .012 * max(0, cos(a)), .004 + .062 * k * cos(a)], Q = surface(P.g, a, min(.594, end), lift + .006), t = v ** .8
    return [lerp(N[0], Q[0], t), lerp(N[1], end, v) + .012 * sin(PI * v), lerp(N[2], Q[2], t), 1 - .2 * (1 - v) ** 3]
  }, { tint }))
  S.loft(bucket, [[y0 + .001, .0625 * k, .062 * k, .004], [.585, .074 * k, .068 * k, -.001]], { n: 26, tint: shade(tint, .84), from: gap, to: TAU - gap })
}
export function lapels(P, { tint, lift = .02, to = .2, open = .02, width = .5, bucket = 'cloth' } = {}) {
  both(s => panel(P.on('torso'), bucket, P.g, {
    a: [v => s * lerp(.34, open, v ** .8), v => s * (lerp(.34, open, v ** .8) + width * (v < .34 ? .5 + v * 1.3 : .94 * (1 - (v - .34) / .66) ** .8 + .02))], y: [.578, to], lift: lift + .007, tint, nu: 5, nv: 16, thick: .003,
  }))
}
// 開襟外套裡面的襯衫，只露出胸前的 V 字。
function inner(P, tint, { to = .2, w = .4, lift = .008, tie, knot } = {}) {
  const S = P.on('torso')
  panel(S, 'cloth', P.g, { a: [v => -w * (1 - v * .86), v => w * (1 - v * .86)], y: [.584, to], lift, tint, nu: 10, nv: 12 })
  if (tie) {
    panel(S, 'cloth', P.g, { a: [v => -.05 - .07 * v, v => .05 + .07 * v], y: [.545, to + .012], lift: lift + .008, tint: tie, nu: 4, nv: 10, thick: .004 })
    const k = surface(P.g, 0, .555, lift + .012)
    S.ball('cloth', k, [.017, .015, .012], { tint: knot ?? shade(tie, .85) })
  }
}
// 布料字樣：球衣、校隊外套。
export function print(P, draw, { a = [-.8, .8], y = [.47, .32], lift = .022, w = 512, h = 256, back = false } = {}) {
  P.decals.push({ bone: 'torso', draw, w, h, surface: (u, v) => { const p = surface(P.g, (back ? PI : 0) + lerp(a[0], a[1], u), lerp(y[0], y[1], v), lift); return p } })
}
export const lettering = (text, { fill = W, line = INK, italic = true, size = .7, swash } = {}) => (c, w, h) => {
  c.font = `${italic ? 'italic ' : ''}1000 ${h * size}px "Arial Black",Arial,"Noto Sans TC","PingFang TC",sans-serif`
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
  c.lineWidth = h * .09; c.strokeStyle = line
  c.strokeText(text, w / 2, h * .46, w * .92)
  c.fillStyle = fill
  c.fillText(text, w / 2, h * .46, w * .92)
  if (swash) { c.beginPath(); c.moveTo(w * .16, h * .86); c.quadraticCurveTo(w * .5, h * .72, w * .88, h * .8); c.quadraticCurveTo(w * .5, h * .84, w * .16, h * .86); c.fill() }
}
const paw = (color = W) => (c, w, h) => {
  c.fillStyle = color
  for (const [x, y, rx, ry] of [[.5, .64, .24, .2], [.22, .4, .09, .12], [.4, .24, .09, .13], [.6, .24, .09, .13], [.78, .4, .09, .12]]) { c.beginPath(); c.ellipse(x * w, y * h, rx * w, ry * h, 0, 0, TAU); c.fill() }
}

// ---------- 袖子 ----------

// len 以手臂計算：1 到手肘、2 到手腕。from 大於 0 時從上臂中段開始（露肩）。
export function sleeves(P, len, { loose = .013, bucket = 'main', tint = '#fff', puff = 0, bell = 0, cuff, cuffLen = .1, trim, fold = 1, from = 0, side, stripes, gather } = {}) {
  const { g } = P, wide = t => loose + puff * sin(PI * clamp((t - from) / (len - from))) ** .8 + bell * max(0, (t - .7) / max(.3, len - .7)) ** 1.5 + (gather && t > len - .12 ? -loose * .4 : 0)
  const crease = lower => (p, a, v) => { const k = fold * (len > 1 ? ease(abs(p[1] + (lower ? 0 : BONE.upper)), .012, .06) : 1), w = sin(7 * a + p[1] * 23) + .4 * cos(13 * a - p[1] * 47); p[0] += .0019 * k * w * sin(a); p[2] += .0019 * k * w * cos(a); return .965 + .05 * w * k - (len > 1 && !lower ? 0 : .13 * ease(v, .9, 1)) }
  both(s => {
    if (side && s !== side) return
    const up = P.on('upper', s), end = min(1, len)
    const rows = limbRows('arm', g, 0, from, end, t => wide(t), 9)
    if (from <= 0) { const r = armAt(g, 0) + wide(0); rows.unshift([r * .7, .004], [r * .665, r * .36], [r * .55, r * .67], [r * .32, r * .92]) }
    if (len <= 1) { const r = rows.at(-1); rows.push([r[0] - .002, r[1] - .004, r[2] - .004], [r[0] + .02, r[1] - .013, r[2] - .013]) }
    else { const r = rows.at(-1); rows.push([r[0] - .014, r[1] * .965, r[2] * .965], [r[0] - .032, r[1] * .74, r[2] * .74], [r[0] - .045, .006]) }
    up.loft(bucket, rows, { n: 20, tint, warp: crease(false) })
    if (len > 1) {
      const fr = P.on('fore', s), low = limbRows('arm', g, 1, 0, len - 1, t => wide(1 + t), 10)
      low.unshift([.045, .006], [.032, low[0][1] * .74, low[0][2] * .74], [.014, low[0][1] * .965, low[0][2] * .965])
      const r = low.at(-1)
      low.push([r[0] - .002, r[1] - .003, r[2] - .003], [r[0] + .02, max(.012, r[1] - .012), max(.012, r[2] - .012)])
      fr.loft(bucket, low, { n: 20, tint, warp: crease(true) })
    }
    const bone = len > 1 ? 1 : 0, S = P.on(bone ? 'fore' : 'upper', s), L = bone ? BONE.fore : BONE.upper, last = len - bone
    const band = (t0, t1, k, color, name = 'cloth', ribbed) => S.loft(name, [[-t0 * L, armAt(g, bone + t0) + wide(bone + t0) + k * .6], [-t0 * L - .003, armAt(g, bone + t0) + wide(bone + t0) + k], [-t1 * L + .003, armAt(g, bone + t1) + wide(bone + t1) + k], [-t1 * L, armAt(g, bone + t1) + wide(bone + t1) + k * .5]], { n: ribbed ? 30 : 18, tint: color, warp: ribbed ? (p, a) => .9 + .1 * sin(a * 30) : undefined })
    if (cuff) band(last - cuffLen, last + .008, .0035, cuff, 'cloth', gather)
    if (trim) for (const [at, h, color] of trim) band(last - at, last - at + h, .003, color)
    if (stripes) for (const [k, color] of stripes) for (const b of len > 1 ? [0, 1] : [0]) {
      const T1 = P.on(b ? 'fore' : 'upper', s), l = b ? BONE.fore : BONE.upper
      T1.sheet('cloth', 2, 12, (u, v) => { const t = lerp(b ? 0 : .02, b ? len - 1.02 : 1, v), a = s * (PI / 2 + k + (u - .5) * .2), r = armAt(g, b + t) + wide(b + t) + .004; return [r * sin(a), -t * l, r * cos(a)] }, { tint: color })
    }
  })
}

// ---------- 褲子與裙子 ----------

export function trousers(P, len, { loose = .014, taper = 0, flare = 0, bucket = 'main', tint = '#fff', belt, buckle = GOLD, cuff, waist = .085, fold = 1, stripe, crease = 0, seat = 0, gather } = {}) {
  // 穿靴子時褲管塞進靴筒。
  if (P.boots && len > P.boots) { len = P.boots + .04; cuff = undefined; flare = 0; taper = max(taper, .008) }
  const { g } = P, hips = P.on('hips')
  const wide = t => loose + seat * max(0, 1 - t * 2.5) + flare * max(0, (t - .3) / max(.2, len - .3)) ** 1.4 - taper * clamp((t - .6) / 1.2) + (gather && t > len - .1 ? .006 : 0)
  const rows = steps(waist, -.1, 9).map(y => { const [rx, rz, z] = torsoAt(g, y); return [y, rx + loose * .7 + .002, rz + loose * .7 + .002, z] })
  rows.push([-.118, rows.at(-1)[1] * .5, rows.at(-1)[2] * .7, -.012], [-.124, .006, .006, -.012])
  hips.loft(bucket, rows, { n: 28, tint, warp: (p, a, v) => 1 - .1 * ease(v, .8, 1) - .1 * max(0, 1 - v * 9) })
  hips.loft('cloth', [[waist + .001, ...grow(g, waist, loose * .7 + .003)], [waist - .008, ...grow(g, waist, loose * .7 - .006)], [waist - .03, ...grow(g, waist, -.004)]], { n: 28, tint: shade(P.c[0], .6) })
  P.bulk = max(P.bulk, loose + seat + flare * .3)
  const pleats = lower => (p, a, v) => {
    const k = fold * (len > 1 ? ease(abs(p[1] + (lower ? 0 : BONE.thigh)), .014, .07) : 1), w = sin(6 * a + p[1] * 26) + .5 * cos(11 * a - p[1] * 41)
    p[0] += .0021 * k * w * sin(a); p[2] += .0021 * k * w * cos(a)
    return .96 + .05 * w * k - (len > 1 && !lower ? 0 : .12 * ease(v, .93, 1)) - (crease ? .16 * Math.exp(-((a / .1) ** 2)) * -crease : 0)
  }
  both(s => {
    const th = P.on('thigh', s), end = min(1, len)
    const up = limbRows('leg', g, 0, 0, end, wide, 11)
    up.unshift([.062, .02, .03, up[0][3]], [.05, up[0][1] * .7, up[0][2] * .75, up[0][3]], [.026, up[0][1] * .95, up[0][2] * .97, up[0][3]])
    if (len <= 1) { const r = up.at(-1); up.push([r[0] - .002, r[1] - .004, r[2] - .004], [r[0] + .03, r[1] - .014, r[2] - .014]) }
    else { const r = up.at(-1); up.push([r[0] - .018, r[1] * .965, r[2] * .965], [r[0] - .04, r[1] * .76, r[2] * .76], [r[0] - .056, .008]) }
    th.loft(bucket, up, { n: 22, tint, warp: pleats(false) })
    if (len > 1) {
      const sh = P.on('shin', s), low = limbRows('leg', g, 1, 0, len - 1, t => wide(1 + t), 12)
      low.unshift([.056, .008], [.04, low[0][1] * .76, low[0][2] * .76], [.018, low[0][1] * .965, low[0][2] * .965])
      const r = low.at(-1)
      low.push([r[0] - .002, r[1] - .003, r[2] - .003, r[3]], [r[0] + .02, max(.02, r[1] - .013), max(.02, r[2] - .013), r[3]])
      sh.loft(bucket, low, { n: 22, tint, warp: pleats(true) })
    }
    const bone = len > 1 ? 1 : 0, S = P.on(bone ? 'shin' : 'thigh', s), L = bone ? BONE.shin : BONE.thigh, last = len - bone
    if (cuff) {
      const h = cuff.h ?? .07, ring = (t, y, k) => { const r = legAt(g, bone + t) + wide(bone + t), [deep, z] = legDepth(bone, t); return [y, r + k, r * deep + k, z] }
      S.loft('cloth', [ring(last - h, -(last - h) * L, .003), ring(last - h, -(last - h) * L - .003, .0075), ring(last, -last * L, .0075), ring(last, -last * L - .006, -.002)], { n: gather ? 32 : 20, tint: cuff.tint, warp: gather ? (p, a) => .9 + .1 * sin(a * 32) : undefined })
    }
    if (stripe) for (const b of len > 1 ? [0, 1] : [0]) {
      const T1 = P.on(b ? 'shin' : 'thigh', s), l = b ? BONE.shin : BONE.thigh
      T1.sheet('cloth', 2, 12, (u, v) => { const t = lerp(0, b ? len - 1 : min(1, len), v), a = s * (PI / 2 + (u - .5) * (stripe.w ?? .24)), r = legAt(g, b + t) + wide(b + t) + .0035, [deep, z] = legDepth(b, t); return [r * sin(a), -t * l, r * deep * cos(a) + z] }, { tint: stripe.tint })
    }
  })
  if (belt && !P.covered) beltAt(P, waist - .018, loose * .7 + .006, belt, buckle)
}
export function beltAt(P, y, k, tint, buckle = GOLD, h = .034, bone = 'hips', bucket = 'gloss') {
  const S = P.on(bone), rows = [[y + h / 2, ...grow(P.g, y + h / 2, k - .002)], [y + h / 2 - .003, ...grow(P.g, y + h / 2, k + .003)], [y - h / 2 + .003, ...grow(P.g, y - h / 2, k + .003)], [y - h / 2, ...grow(P.g, y - h / 2, k - .002)]]
  S.loft(bucket, rows, { n: 30, tint })
  if (buckle) { const [, rz, z] = torsoAt(P.g, y); S.box('metal', [0, y, z + rz + k + .007], [.052, h * 1.15, .009], { tint: buckle }); S.box('gloss', [0, y, z + rz + k + .012], [.03, h * .62, .004], { tint }) }
}
function pocketsOn(P, t, tint, k) {
  both(s => {
    const S = P.on('thigh', s), r = legAt(P.g, t) + k
    S.box('main', [s * r * .92, -t * BONE.thigh, 0], [.02, .1, .1], { bevel: .006 })
    S.box('cloth', [s * (r * .92 + .006), -t * BONE.thigh + .042, 0], [.018, .026, .106], { tint, bevel: .005 })
  })
}
// 會隨腿擺動的裙子。len 是從腰到下襬的長度。
export const skirt = (P, spec) => P.skirts.push({ top: .075, len: .26, r: .05, pleats: 0, depth: 0, wave: 0, open: 0, tint: '#fff', bucket: 'main', ...spec })

// ---------- 上衣 ----------

// 緞帶蝴蝶結：左右各一圈中空的緞帶，中間打結，尾巴剪成斜角。
export function ribbonBow(S, size, tint, { tails = true, bucket = 'cloth', knot = bucket } = {}) {
  both(s => {
    S.sheet(bucket, 5, 20, (u, v) => {
      const t = TAU * v, k = (1 - cos(t)) / 2, w = size * (.24 + .56 * k ** .8), y = (.5 - u) * w
      return [s * size * (.04 + 1.12 * k ** .8), y + size * (.1 * k + .05 * sin(u * PI) * k), size * (.2 * sin(t) * (.35 + .65 * k)) * (1 - .24 * abs(1 - 2 * u)), .82 + .2 * k - .1 * abs(sin(u * PI * 3)) * (1 - k)]
    }, { tint })
    if (tails) S.sheet(bucket, 4, 8, (u, v) => { const w = size * (.16 + .24 * v), x = size * (.05 + .5 * v) + (u - .5) * w; return [s * x, -size * (.06 + 1.12 * v + .16 * v ** 6 * (abs(u - .5) * 2 - 1)), size * .05 * sin(v * 6), .92 - .1 * abs(u - .5) + .05 * v] }, { tint: shade(tint, .94) })
  })
  S.ball(knot, [0, 0, size * .03], [size * .17, size * .19, size * .19], { tint: shade(tint, .88), n: 12, m: 8 })
}
const bow = (S, at, size, tint, { rot = [0, 0, 0], ...o } = {}) => { S.at(at[0], at[1], at[2], ...rot); ribbonBow(S, size, tint, o); S.free() }
export { bow }
function hood(P, tint, ears) {
  const S = P.on('torso')
  S.sheet('main', 44, 12, (u, v) => {
    const a = lerp(.3, TAU - .3, u), back = ease(-cos(a), -.75, .9), b = TAU * v, r = lerp(.01, .036, back) * sin(PI * clamp(u, .02, .98)) ** .35
    const [x, , z] = surface(P.g, a, .578, .004 + .014 * back), y = .572 + .02 * back
    return [x + r * cos(b) * sin(a), y + r * 1.15 * sin(b) + .004 * sin(a * 9) * back, z + r * cos(b) * cos(a), .9 + .12 * sin(b)]
  }, { wrap: false, uv: (u, v) => [u * .5, v * .2] })
  S.ball('main', [0, .505, -.128], [.1, .088, .05], { n: 22, m: 14, warp: (a, b) => 1 + .025 * sin(a * 6 + b * 4) - .12 * max(0, sin(b)) })
  S.ball('cloth', [0, .588, -.1], [.062, .016, .03], { tint: shade(P.c[0], .45), n: 16, m: 8 })
  if (ears) both(s => { S.at(s * .058, .585, -.148, -.55, 0, s * -.32); S.prism('main', [[-.034, -.012], [.034, -.012], [0, .06]], .016, { bevel: .004 }); S.at(s * .058, .588, -.139, -.55, 0, s * -.32); S.prism('cloth', [[-.019, 0], [.019, 0], [0, .036]], .008, { tint: '#ff9fbc' }); S.free() })
  both(s => { const pts = [surface(P.g, s * .3, .545, .032), surface(P.g, s * .27, .48, .036), surface(P.g, s * .25, .41, .034)]; S.tube('cloth', pts, .0042, { tint, n: 6 }); S.ball('cloth', pts[2], [.006, .011, .006], { tint, n: 8, m: 6 }) })
}
const TOPS = {
  tee: P => { const { c } = P, f = P.g === 'f'; bodice(P, { neck: f ? 'scoop' : 'crew', loose: f ? .009 : .014, waist: f ? .003 : 0, collar: shade(c[0], .86) }); sleeves(P, f ? .46 : .62, { loose: f ? .01 : .015, cuff: shade(c[0], .92), cuffLen: .05 }) },
  jersey(P) {
    const { c, g } = P, f = g === 'f', u = P.item?.print
    const lift = bodice(P, { neck: 'v', loose: f ? .012 : .018, waist: f ? .004 : 0, collar: c[3] })
    panel(P.on('torso'), 'cloth', g, { a: [-.012, .012], y: [.5, .09], lift: lift(.3) + .003, tint: shade(c[1], .9), nu: 2, nv: 12 })
    both(s => panel(P.on('torso'), 'cloth', g, { a: [s * .07, s * .1], y: [.505, .09], lift: lift(.3) + .003, tint: c[3], nu: 2, nv: 14 }))
    buttons(P, 0, steps(.46, .13, 5), lift(.3) + .005, W)
    sleeves(P, f ? .56 : .74, { loose: f ? .014 : .022, trim: [[.1, .045, c[3]], [.05, .02, c[1]]] })
    print(P, lettering(u?.team ?? 'MAOGE', { fill: u?.fill ?? c[3], line: u?.line ?? c[1], swash: true, size: .5 }), { lift: lift(.4) + .006, a: [-.86, .86], y: [.47, .3] })
    if (u?.name) print(P, lettering(u.name, { fill: u.fill ?? c[3], line: u.line ?? c[1], italic: false, size: .62 }), { lift: lift(.4) + .006, a: [-.72, .72], y: [.51, .44], back: true, h: 128 })
    print(P, lettering(String(u?.number ?? 7), { fill: u?.fill ?? c[3], line: u?.line ?? c[1], italic: false, size: .86 }), { lift: lift(.3) + .006, a: [-.62, .62], y: [.44, .16], back: true, w: 384, h: 384 })
  },
  hoodie(P) {
    const { c, g } = P, lift = bodice(P, { loose: .026, fold: 1.4, rib: shade(c[0], .82), hem: -.075 })
    sleeves(P, 2, { loose: .023, cuff: shade(c[0], .82), gather: true, fold: 1.5 })
    hood(P, c[3], g === 'f')
    panel(P.on('torso'), 'main', g, { a: [v => -.62 - .3 * v, v => .62 + .3 * v], y: [.2, .076], lift: lift(.1) + .006, nu: 14, nv: 6, thick: .007 })
  },
  varsity(P) {
    const { c, g } = P, lift = bodice(P, { loose: .024, neck: 'crew', rib: c[1], hem: -.065 })
    sleeves(P, 2, { loose: .024, bucket: 'cloth', tint: c[4] === c[0] ? W : c[4], cuff: c[1], gather: true, trim: [[.085, .02, c[3]], [.045, .02, c[3]]] })
    placket(P, lift(.3), { w: .03, tint: shade(c[0], .84), btn: c[3], n: 6 })
    P.on('torso').loft('cloth', [[.618, .076, .074, .002], [.6, .086, .08, -.002], [.578, .118, .09, -.006]], { n: 40, tint: c[1], warp: (p, a) => .88 + .12 * sin(a * 40) })
    print(P, lettering('M', { fill: c[3], line: c[1], italic: false, size: .84 }), { a: [.22, .72], y: [.46, .34], lift: lift(.4) + .006, w: 256 })
  },
  polo(P) { const { c } = P, lift = bodice(P, { neck: 'v', loose: .015 }); sleeves(P, .6, { loose: .016, cuff: c[3], cuffLen: .05 }); flaps(P, { tint: c[3], lift: lift(.55) }); placket(P, lift(.4), { from: .53, to: .36, w: .035, n: 2 }); print(P, paw(c[3]), { a: [.34, .56], y: [.44, .39], lift: lift(.4) + .005, w: 128, h: 128 }) },
  tank(P) { const lift = vest(P, P.c[3], .013); print(P, paw(P.c[3]), { a: [-.2, .2], y: [.4, .28], lift: lift(.35) + .005, w: 160, h: 160 }) },
  // 籃球背心和足排球的短袖隊服：沒買上衣的人穿這兩件，印上自己的名字和號碼。
  hoops(P) {
    const { c, g } = P, lift = vest(P, c[3], g === 'f' ? .013 : .018)
    both(s => panel(P.on('torso'), 'cloth', g, { a: [s * 1.36, s * 1.78], y: [.43, .07], lift: lift(.3) + .002, tint: c[3], nu: 4, nv: 12 }))
    teamPrint(P, lift)
  },
  teamshirt(P) {
    const { c, g } = P, f = g === 'f', lift = bodice(P, { neck: 'crew', loose: f ? .012 : .018, waist: f ? .004 : 0, collar: c[3] })
    sleeves(P, f ? .5 : .66, { loose: f ? .014 : .021, cuff: c[3], cuffLen: .06 })
    both(s => { panel(P.on('torso'), 'cloth', g, { a: [s * 1.42, s * 1.72], y: [.42, .07], lift: lift(.3) + .002, tint: c[3], nu: 3, nv: 12 }); P.on('upper', s).sheet('cloth', 2, 10, (u, v) => { const t = lerp(.04, f ? .42 : .57, v), a = s * (PI / 2 + (u - .5) * .34), r = armAt(g, t) + (f ? .018 : .0255); return [r * sin(a), -t * BONE.upper, r * cos(a)] }, { tint: c[3] }) })
    teamPrint(P, lift)
  },
  aloha(P) { const { c } = P, lift = bodice(P, { neck: 'v', loose: .028, fold: 1.5, hem: -.085, flare: .014 }); sleeves(P, .74, { loose: .034 }); lapels(P, { tint: c[2], lift: lift(.5), to: .42, width: .42 }); placket(P, lift(.2), { from: .42, w: .03, n: 4, btn: c[3] }) },
  shirt(P) { const { c, g } = P, lift = bodice(P, { loose: .015 }); sleeves(P, 2, { loose: .014, cuff: c[2], cuffLen: .13 }); flaps(P, { tint: c[2], lift: lift(.55) }); placket(P, lift(.3), { n: 6 }); panel(P.on('torso'), 'main', g, { a: [.28, .62], y: [.45, .37], lift: lift(.4) + .005, nu: 6, nv: 4 }) },
  suit(P) {
    const { c } = P, lift = bodice(P, { neck: 'deep', loose: .02, hem: -.11, flare: .014, waist: .004, fold: .5 })
    sleeves(P, 1.96, { loose: .017, fold: .6, trim: [[-.02, .05, W]] })
    inner(P, W, { to: .3, w: .46, tie: c[4] === c[0] ? '#b32b3a' : c[4] })
    lapels(P, { tint: P.t.tier > 2 ? c[1] : shade(c[0], .8), lift: lift(.4), to: .24, open: .015, width: .46 })
    buttons(P, .07, [.2, .1], lift(.2) + .006, c[3], .009)
    panel(P.on('torso'), 'cloth', P.g, { a: [.42, .62], y: [.435, .415], lift: lift(.4) + .008, tint: c[3], nu: 3, nv: 2, thick: .004 })
    both(s => panel(P.on('torso'), 'cloth', P.g, { a: [s * .55, s * 1], y: [.13, .105], lift: lift(.1) + .006, tint: shade(c[0], .78), nu: 5, nv: 2 }))
  },
  leather(P) { biker(P); sleeves(P, 2, { loose: .019, cuff: shade(P.c[0], .7), cuffLen: .06 }) },
  track(P) {
    const { c, g } = P, lift = bodice(P, { neck: 'high', loose: .02, rib: c[1], hem: -.06, line: '#cfd4dc' })
    sleeves(P, 2, { loose: .019, cuff: c[1], gather: true, stripes: [[-.16, c[3]], [.16, c[3]]] })
    P.on('torso').loft('main', [[.642, .072, .07, .004], [.612, .08, .076, .002], [.582, .112, .088, -.005]], { n: 26 })
    panel(P.on('torso'), 'metal', g, { a: [-.018, .018], y: [.6, .072], lift: lift(.3) + .005, tint: '#cfd4dc', nu: 2, nv: 20 })
    P.on('torso').box('metal', surface(g, 0, .5, lift(.5) + .012), [.008, .026, .005], { tint: '#e8ecf2' })
  },
  sweater(P) { const { c } = P; bodice(P, { loose: .024, fold: .5, hem: -.06, rib: shade(c[0], .84), warp: (p, a, y) => { const k = .003 * abs(sin(a * 11)) + .0014 * sin(y * 210); p[0] += k * sin(a); p[2] += k * cos(a) } }); sleeves(P, 2, { loose: .024, cuff: shade(c[0], .84), gather: true, fold: .7 }); neckband(P, 'crew', shade(c[0], .86), .026, NECK.crew, .013) },
  armor(P) { sleeves(P, 1.9, { loose: .008, bucket: 'cloth', tint: '#33313c', fold: .4 }); breastplate(P); pauldrons(P) },
  crop(P) { const { c } = P; bodice(P, { neck: 'scoop', loose: .011, hem: .235, collar: shade(c[0], .84) }); sleeves(P, .42, { loose: .012, cuff: shade(c[0], .9), cuffLen: .05 }) },
  blouse(P) { const { c } = P, lift = bodice(P, { loose: .016, waist: .005 }); sleeves(P, 1.94, { loose: .016, puff: .024, cuff: c[2], cuffLen: .1 }); flaps(P, { tint: c[2], lift: lift(.55), drop: .055 }); placket(P, lift(.3), { n: 5, btn: c[3] === '#ffffff' ? c[4] : c[3] }); bow(P.on('torso'), surface('f', 0, .54, .042), .05, c[4] === '#ffffff' ? '#d9536a' : c[4]) },
  sailor(P) { const { c } = P; bodice(P, { neck: 'v', loose: .013, waist: .004 }); sleeves(P, .6, { loose: .017, cuff: c[4], cuffLen: .1, trim: [[.075, .014, W]] }); sailorCollar(P, c[4] === c[0] ? '#2b4a8b' : c[4], c[3] === INK ? W : W) },
  cardigan(P) { const { c, g } = P; inner(P, W, { to: .2, w: .5, lift: .008 }); const lift = bodice(P, { neck: 'deep', loose: .02, fold: .8, hem: -.075, rib: shade(c[0], .86), top: a => .597 - .27 * max(0, 1 - abs(a) / .5) }); sleeves(P, 2, { loose: .02, cuff: shade(c[0], .86), gather: true }); panel(P.on('torso'), 'cloth', g, { a: [-.05, .05], y: [.33, .073], lift: lift(.2) + .004, tint: shade(c[0], .9), nu: 3, nv: 10 }); buttons(P, 0, steps(.29, .1, 4), lift(.2) + .008, c[3] === '#ffffff' ? c[4] : c[3], .009) },
  offshoulder(P) { const { c } = P; bodice(P, { neck: 'off', loose: .012, waist: .004 }); sleeves(P, .86, { from: .16, loose: .014, puff: .016, cuff: c[2], cuffLen: .05 }); frill(P, .462, c[2]) },
  cami(P) { sleeveless(P, { trim: P.c[2], thin: true, loose: .008 }) },
  puff(P) { const { c } = P; bodice(P, { neck: 'square', loose: .012, waist: .006, collar: c[2] }); sleeves(P, .56, { loose: .012, puff: .042, cuff: c[2], cuffLen: .08, fold: 1.8 }); panel(P.on('torso'), 'cloth', 'f', { a: [-PI, PI], y: [.2, .165], lift: .014, tint: c[3] === '#ffffff' ? c[4] : c[3], nu: 34, nv: 2 }); bow(P.on('torso'), surface('f', 0, .18, .028), .036, c[3] === '#ffffff' ? c[4] : c[3]) },
  qipao(P) { qipaoTop(P) },
  bolero(P) { const { c } = P; bodice(P, { bucket: 'cloth', tint: W, neck: 'scoop', loose: .008 }); const lift = bodice(P, { top: a => .588 - .36 * max(0, 1 - abs(a) / .62), loose: .02, hem: .2 }); sleeves(P, 2, { loose: .018, cuff: c[1], cuffLen: .07 }); lapels(P, { tint: c[1], lift: lift(.4), to: .28, open: .42, width: .3 }); buttons(P, .62, [.29, .24], lift(.3) + .005, c[3], .009, 'metal') },
  idol(P) { idolTop(P); sleeves(P, 1.94, { loose: .018, cuff: W, cuffLen: .08 }) },
}

function teamPrint(P, lift) {
  const u = P.item?.print ?? {}, style = { fill: u.fill ?? P.c[3], line: u.line ?? P.c[1], italic: false }
  if (u.team) print(P, lettering(u.team, { ...style, size: .62 }), { lift: lift(.42) + .006, a: [-.62, .62], y: [.475, .4], h: 128 })
  print(P, lettering(String(u.number ?? 7), { ...style, size: .86 }), { lift: lift(.3) + .006, a: [-.46, .46], y: [.39, .19], w: 320, h: 320 })
  if (u.name) print(P, lettering(u.name, { ...style, size: .62 }), { lift: lift(.4) + .006, a: [-.72, .72], y: [.53, .46], back: true, h: 128 })
  print(P, lettering(String(u.number ?? 7), { ...style, size: .86 }), { lift: lift(.3) + .006, a: [-.62, .62], y: [.45, .17], back: true, w: 384, h: 384 })
}
// 寬肩帶的背心，肩線和袖口都有滾邊。
function vest(P, trim, loose, low = .5) {
  const scoop = w => w < 1.45 ? lerp(low, .594, ease(w, .1, .56)) - .15 * ease(w, .84, 1.4) : w < 1.75 ? .444 : lerp(.444, .594, ease(w, 1.76, 2.3)) - .05 * ease(w, 2.45, 3)
  const lift = bodice(P, { loose, top: a => scoop(abs(a)), waist: P.g === 'f' ? .004 : 0 }), edge = (from, to, s, n = 16) => P.on('torso').tube('cloth', steps(from, to, n).map(w => surface(P.g, s * w, scoop(abs(w)), lift(.5) + .001)), .0055, { tint: trim, n: 6, steps: 36, up: [0, 1, 0] })
  edge(-.62, .62, 1, 20)
  both(s => { edge(.72, 2.36, s, 26); edge(2.4, PI, s) })
  return lift
}
function sleeveless(P, { trim, thin, loose = .012 }) {
  const { g } = P, lift = bodice(P, { neck: 'strap', loose, waist: g === 'f' ? .002 : 0 })
  const S = P.on('torso'), w = thin ? .011 : .034, a = thin ? .62 : .56
  both(s => {
    const f = surface(g, s * a, .452, lift(.45)), b = surface(g, s * (PI - a * .92), .47, lift(.47)), x = s * (g === 'f' ? .088 : .108)
    S.tube(thin ? 'cloth' : 'main', [f, [x, .53, .062], [x * .98, .567, .008], [x, .54, -.066], b], w, { tint: thin ? trim : '#fff', flat: .16, n: 10, steps: 20, up: [1, 0, 0] })
  })
  const pts = []
  for (let i = 0; i <= 30; i++) { const k = -PI + TAU * i / 30; pts.push(surface(g, k, NECK.strap(k), lift(.46) + .001)) }
  S.tube('cloth', pts, .0045, { tint: trim, n: 6, steps: 60, up: [0, 1, 0] })
  return lift
}
function frill(P, y, tint, k = .02) {
  P.on('torso').sheet('cloth', 72, 3, (u, v) => { const a = -PI + TAU * u, p = surface(P.g, a, y - v * .055, .016 + k * v + .01 * v * sin(a * 18)); return [...p, 1 - .22 * abs(sin(a * 9)) * v] }, { tint, wrap: true })
}
function biker(P, o = {}) {
  const { c, g } = P, lift = bodice(P, { neck: 'deep', loose: .02, hem: -.05, fold: .7, ...o })
  inner(P, o.shirt ?? W, { to: .3, w: .44 })
  lapels(P, { tint: shade(c[0], .72), lift: lift(.4), to: .26, open: .04, width: .52, bucket: 'gloss' })
  const zip = Array.from({ length: 9 }, (_, i) => surface(g, lerp(.1, .03, i / 8), lerp(.3, .075, i / 8), lift(.1) + .005))
  P.on('torso').tube('metal', zip, .004, { tint: '#d9dde4', n: 6 })
  both(s => { panel(P.on('torso'), 'metal', g, { a: [s * .5, s * .86], y: [v => .15, v => .138], lift: lift(.1) + .006, tint: '#cfd3da', nu: 5, nv: 1 }); panel(P.on('torso'), 'gloss', g, { a: [s * .9, s * 1.9], y: [.565, .54], lift: lift(.54) + .005, tint: shade(c[0], .72), nu: 6, nv: 2 }) })
  beltAt(P, .086, lift(.09) + .002, shade(c[0], .62), '#d9dde4', .03, 'torso')
  return lift
}
function breastplate(P) {
  const { c, g } = P
  bodice(P, { bucket: 'cloth', tint: '#33313c', loose: .012, fold: .3 })
  const S = P.on('torso')
  bodice(P, { loose: .032, fold: 0, hem: .19, top: a => .575 - .05 * max(0, cos(a)) - .05 * sin(a) ** 4, warp: (p, a) => { p[2] += .016 * max(0, cos(a)) ** 8 } })
  for (const y of [.2, .142]) S.loft('main', [[y + .012, ...grow(g, y, .03)], [y - .02, ...grow(g, y - .03, .036)], [y - .05, ...grow(g, y - .05, .036)], [y - .054, ...grow(g, y - .05, .026)]], { n: 34 })
  S.loft('metal', [[.622, .072, .07, .004], [.605, .09, .084, .002], [.572, .13, .1, -.004], [.566, .128, .096, -.004]], { n: 28, tint: c[3] })
  both(s => { for (const [a, y] of [[.34, .5], [.6, .33], [1.15, .24]]) S.ball('metal', surface(g, s * a, y, .036), .0085, { tint: c[3], n: 8, m: 6 }) })
  const gem = surface(g, 0, .44, .05)
  S.at(...gem); S.prism('metal', circlePath(.03, 18), .012, { tint: c[3], bevel: .004 }); S.ball('gloss', [0, 0, .008], [.017, .017, .01], { tint: c[4] === c[3] ? '#4dc3ff' : c[4] }); S.free()
}
function pauldrons(P, { spikes, big = 1 } = {}) {
  const { c } = P
  both(s => {
    const S = P.on('upper', s)
    for (const [y, r, k] of [[.02, .096, 1], [-.055, .088, .74], [-.115, .078, .62]]) S.sheet('main', 22, 8, (u, v) => { const a = -PI + TAU * u, b = PI * .5 * v; return [s * .012 + r * big * 1.02 * sin(b) * sin(a), y * big + .062 * k * cos(b) * big + .01 * abs(sin(a)) - .006, r * big * sin(b) * cos(a)] }, { wrap: true })
    for (const y of [.02, -.055, -.115]) S.ring('metal', [s * .012, y * big - .004, 0], (y > 0 ? .098 : y > -.1 ? .089 : .079) * big, .0045, { tint: c[3], n: 26, m: 6 })
    if (spikes) for (const a of [0, 1.1, -1.1]) S.tube('metal', [[s * (.07), .05, .04 * a], [s * .12, .1, .055 * a]], [.014, .001], { tint: c[3], n: 7 })
  })
}
function sailorCollar(P, tint, line) {
  const S = P.on('torso')
  S.sheet('cloth', 14, 8, (u, v) => { const x = lerp(-1, 1, u), y = .578 - .15 * v, a = PI - x * lerp(1.15, .92, v), p = surface('f', a, min(y, .56), .019 + .004 * v); p[1] = y; return p }, { tint })
  both(s => {
    panel(S, 'cloth', 'f', { a: [v => s * lerp(.55, .04, v), v => s * lerp(2.1, .16, v ** .7)], y: [.578, .4], lift: .02, tint, nu: 8, nv: 12 })
    S.tube('cloth', steps(0, 1, 9).map(v => surface('f', s * lerp(1.7, .13, v ** .75), lerp(.565, .415, v), .025)), .0026, { tint: line, n: 5 })
  })
  for (const k of [.13, .115]) S.tube('cloth', steps(-1, 1, 11).map(x => { const p = surface('f', PI - x * .86, .578 - k, .026); p[1] = .578 - k; return p }), .0024, { tint: line, n: 5 })
  bow(S, surface('f', 0, .395, .032), .055, '#d63c3a')
}
function qipaoTop(P, o = {}) {
  const { c } = P, lift = bodice(P, { neck: 'high', loose: .01, waist: .005, fold: .4, ...o })
  sleeves(P, .34, { loose: .013, fold: .4, cuff: c[3], cuffLen: .05 })
  const S = P.on('torso')
  S.loft('main', [[.645, .056, .057, .004], [.62, .058, .059, .002], [.6, .068, .064, -.001], [.582, .1, .074, -.006]], { n: 26 })
  S.ring('cloth', [0, .645, .004], .057, .0042, { tint: c[3], n: 30, m: 6 })
  const line = steps(0, 1, 12).map(v => surface('f', v < .3 ? lerp(0, .3, v / .3) : lerp(.3, 1.45, (v - .3) / .7), lerp(.585, .37, v ** 1.2), lift(.5) + .004))
  S.tube('cloth', line, .0042, { tint: c[3], n: 6, steps: 30 })
  for (const i of [1, 5, 9]) { const p = line[i]; S.ball('metal', p, .0085, { tint: c[3], n: 8, m: 6 }); both(s => S.ring('cloth', [p[0] + s * .017, p[1], p[2] + .001], .0085, .0026, { tint: c[3], rot: [PI / 2, 0, 0], n: 12, m: 5 })) }
}
function idolTop(P) {
  const { c, g } = P, S = P.on('torso'), lift = bodice(P, { neck: 'v', loose: .014, waist: .005, hem: .06 })
  lapels(P, { tint: W, lift: lift(.4), to: .3, open: .05, width: .5 })
  for (let i = 0; i < 46; i++) { const a = (i * 2.399) % TAU - PI, y = .1 + ((i * .618) % 1) * .4; S.ball('metal', surface(g, a, y, lift(y) + .002), .0055, { tint: i % 3 ? W : c[3], n: 6, m: 4 }) }
  both(s => { const U = P.on('upper', s); U.ball('metal', [s * .02, .062, 0], [.075, .018, .062], { tint: GOLD, rot: [0, 0, -s * .22] }); for (let i = -3; i <= 3; i++) U.tube('metal', [[s * (.08 - abs(i) * .006), .05, i * .016], [s * (.094 - abs(i) * .006), .012, i * .018]], .0045, { tint: GOLD, n: 5 }) })
  buttons(P, .14, steps(.26, .1, 3), lift(.2) + .006, GOLD, .01, 'metal'); buttons(P, -.14, steps(.26, .1, 3), lift(.2) + .006, GOLD, .01, 'metal')
  bow(S, surface(g, 0, .5, .036), .05, c[4])
}

// ---------- 下衣 ----------

const BOTTOMS = {
  shorts: P => trousers(P, P.g === 'f' ? .34 : .52, { loose: P.g === 'f' ? .012 : .024, flare: .014, cuff: { tint: P.c[3], h: .05 }, stripe: { tint: P.c[3], w: .16 } }),
  cargo: P => { trousers(P, .78, { loose: .03, flare: .008, belt: P.c[3], buckle: null }); pocketsOn(P, .5, P.c[1], .034) },
  jeans: P => denim(P, 1.92),
  ripped(P) { denim(P, 1.9); both(s => { for (const [bone, t, w] of [['thigh', .56, .05], ['shin', .06, .056], ['thigh', .74, .034]]) { if (bone === 'thigh' && t > .7 && s > 0) continue; const S = P.on(bone, s), L = BONE[bone], b = bone === 'shin' ? 1 : 0, r = legAt('m', b + t) + .0165, [deep, z] = legDepth(b, t), at = (a, y) => [r * sin(a), y, r * deep * cos(a) + z]; S.sheet('skin', 5, 3, (u, v) => [...at((u - .5) * w * 14, -t * L + (.5 - v) * .034 * (1 - (2 * u - 1) ** 2 * .6)), .92], { tint: P.skin }); for (const k of [-1, 0, 1]) S.tube('cloth', [at(-w * 6, -t * L + k * .009), at(0, -t * L + k * .01).map((q, i) => i === 2 ? q + .002 : q), at(w * 6, -t * L + k * .009)], .0014, { tint: W, n: 4 }) } }) },
  joggers: P => trousers(P, 1.9, { loose: .024, taper: .01, cuff: { tint: shade(P.c[0], .82), h: .09 }, gather: true, stripe: { tint: P.c[3], w: .14 } }),
  baseball: P => trousers(P, 1.32, { loose: .02, taper: .006, belt: INK, stripe: { tint: P.c[4] === P.c[0] || P.c[4] === '#ffffff' ? P.c[3] : P.c[4], w: .12 }, gather: true, cuff: { tint: shade(P.c[0], .86), h: .06 } }),
  slacks: P => trousers(P, 1.95, { loose: .016, crease: 1, belt: INK, fold: .5 }),
  hakama(P) { trousers(P, .4, { loose: .02 }); skirt(P, { len: .8, r: .13, pleats: 14, depth: .018, split: true }); beltAt(P, .075, .022, P.c[1], null, .05); bow(P.on('hips'), [0, .07, .168], .036, P.c[1]) },
  board: P => trousers(P, .86, { loose: .034, flare: .02, cuff: { tint: P.c[3], h: .04 } }),
  armorlegs(P) { trousers(P, 1.9, { bucket: 'cloth', tint: '#33313c', loose: .008, fold: .4 }); greaves(P); tassets(P) },
  pleated: P => { safety(P); skirt(P, { len: .27, r: .085, pleats: 22, depth: .02 }); beltAt(P, .07, .012, shade(P.c[0], .8), null, .03) },
  aline: P => { safety(P); skirt(P, { len: .29, r: .06 }); beltAt(P, .07, .012, shade(P.c[0], .8), P.c[3], .03) },
  tutu(P) { const { c } = P; safety(P); for (const [len, r, tint] of [[.16, .21, c[2]], [.2, .18, '#fff'], [.24, .14, c[0]]]) skirt(P, { len, r, wave: 22, depth: .026, tint, bucket: 'veil', stiff: 1 }); skirt(P, { len: .19, r: .16, wave: 18, depth: .02 }); beltAt(P, .072, .012, c[3] === '#ffffff' ? c[4] : c[3], null, .034, 'hips', 'cloth'); bow(P.on('hips'), [0, .07, -.15], .05, c[4], { rot: [0, PI, 0] }) },
  long: P => { safety(P); skirt(P, { len: .8, r: .12, wave: 9, depth: .02 }); beltAt(P, .07, .012, shade(P.c[0], .8), null, .03) },
  denimshorts(P) { denim(P, .34); both(s => P.on('thigh', s).loft('cloth', [[-.34 * BONE.thigh + .014, legAt('f', .3) + .022], [-.34 * BONE.thigh - .006, legAt('f', .34) + .024], [-.34 * BONE.thigh - .008, legAt('f', .34) + .012]], { n: 22, tint: P.c[4] })) },
  leggings: P => trousers(P, 1.94, { loose: .004, fold: .2 }),
  culottes: P => trousers(P, 1.46, { loose: .03, flare: .06, fold: 1.3, belt: P.c[1], buckle: null }),
  tiered(P) { const { c } = P; safety(P); skirt(P, { len: .14, r: .06, wave: 16, depth: .012 }); skirt(P, { len: .22, r: .1, wave: 18, depth: .015, tint: '#eee' }); skirt(P, { len: .3, r: .135, wave: 20, depth: .018, tint: '#ddd' }); beltAt(P, .072, .012, c[3] === '#ffffff' ? c[4] : c[3], null, .03, 'hips', 'cloth') },
}
const safety = P => trousers(P, .24, { bucket: 'cloth', tint: '#33303b', loose: .003, fold: 0, waist: .055 })
function denim(P, len) {
  const { c } = P
  trousers(P, len, { loose: P.g === 'f' ? .009 : .014, taper: P.g === 'f' ? 0 : .002, belt: '#6b3f24', buckle: '#d9c08a' })
  const stitch = c[3]
  both(s => {
    P.on('thigh', s).tube('cloth', steps(0, min(1, len), 8).map(t => { const r = legAt(P.g, t) + .0165; return [s * r, -t * BONE.thigh, 0] }), .0016, { tint: stitch, n: 4 })
    P.on('hips').tube('cloth', steps(0, 1, 5).map(v => surface(P.g, s * lerp(.5, 1.2, v), lerp(.05, .005, v ** .6), .015)), .0018, { tint: stitch, n: 4 })
    panel(P.on('hips'), 'main', P.g, { a: [s * 2.35, s * 2.95], y: [.02, -.06], lift: .014, nu: 5, nv: 4 })
  })
}
function greaves(P) {
  const { c, g } = P
  both(s => {
    const S = P.on('shin', s), T1 = P.on('thigh', s)
    S.loft('main', [[-.03, .066, .066, .004], [-.07, .069, .073, .004], [-.2, .066, .072, 0], [-.34, .052, .06, .004], [-.385, .056, .066, .008], [-.39, .046, .054, .006]], { n: 22, warp: (p, a) => { p[2] += .009 * max(0, cos(a)) ** 6; return 1 } })
    for (const y of [-.07, -.34]) S.ring('metal', [0, y, .004], y < -.2 ? .056 : .072, .0045, { tint: c[3], n: 26, m: 6, sy: 1.08 })
    S.ball('main', [0, .008, .03], [.06, .056, .05], { n: 16, m: 10 }); S.ball('metal', [0, .008, .078], [.016, .016, .01], { tint: c[3] })
    T1.sheet('main', 14, 8, (u, v) => { const a = lerp(-1.5, 1.5, u), t = lerp(.12, .72, v), r = legAt(g, t) + .022 + .004 * cos(a * 2), [deep, z] = legDepth(0, t); return [r * sin(a), -t * BONE.thigh, r * (deep + .03) * cos(a) + z * .5] })
  })
}
function tassets(P) {
  const { c, g } = P, S = P.on('hips')
  beltAt(P, .068, .03, c[1], c[3], .044, 'hips', 'metal')
  for (const a of [-1.05, -.36, .36, 1.05, 2.1, -2.1, PI]) S.sheet('main', 5, 5, (u, v) => { const k = a + (u - .5) * .6 * (1 - .2 * v), p = surface(g, k, max(-.09, .05 - .14 * v), .026 + .03 * v); p[1] = .05 - .15 * v * (1 - .25 * (2 * u - 1) ** 2); return p })
}

// ---------- 襪子 ----------

function sock(P, top, { loose = .005, bucket = 'main', tint = '#fff', cuff, rings = [], foot = true, bulk } = {}) {
  // 褲管蓋住的部分不畫，厚襪口才不會從褲子外面穿出來；穿靴子時只畫到靴筒。
  const { g } = P, under = (P.under ?? 0) - .08, end = P.boots ? min(1, P.boots - .96) : 1
  if (under > top) { top = min(1.9, under); cuff = undefined; bulk = undefined; rings = rings.filter(([t]) => t > under + .08) }
  both(s => {
    if (top < 1) {
      const T1 = P.on('thigh', s), up = limbRows('leg', g, 0, top, 1, loose, 6), r = up.at(-1), rim = up[0]
      up.push([r[0] - .018, r[1] * .965, r[2] * .965, r[3]], [r[0] - .04, r[1] * .76, r[2] * .76], [r[0] - .056, .008])
      T1.loft(bucket, up, { n: 22, tint })
      T1.loft('cloth', [[rim[0] + .003, rim[1] - .004, rim[2] - .004, rim[3]], [rim[0] - .002, rim[1] + .004, rim[2] + .004, rim[3]], [rim[0] - .03, rim[1] + .003, rim[2] + .003, rim[3]]], { n: 22, tint: cuff ?? shade(P.c[0], .9) })
    }
    const S = P.on('shin', s), from = max(0, top - 1)
    if (from < end - .02) {
      const rows = limbRows('leg', g, 1, from, end, bulk ? t => loose + bulk(1 + t) : loose, bulk ? 22 : 12), first = rows[0]
      if (from <= 0) rows.unshift([.056, .008], [.04, first[1] * .76, first[2] * .76, first[3]], [.018, first[1] * .965, first[2] * .965, first[3]])
      else rows.unshift([first[0] - .012, first[1] - .007, first[2] - .007, first[3]], [first[0] + .001, first[1] - .002, first[2] - .002, first[3]])
      if (end === 1) rows.push([-BONE.shin - .03, .034])
      S.loft(bucket, rows, { n: 20, tint })
      if (cuff && top >= 1) {
        const y = -from * BONE.shin, r = legAt(g, top) + loose, z = legDepth(1, from)[1]
        S.loft('cloth', [[y + .003, r - .003, r - .003, z], [y, r + .004, r + .004, z], [y - .03, r + .004, r + .004, z], [y - .033, r, r, z]], { n: 30, tint: cuff, warp: (p, a) => .9 + .1 * sin(a * 30) })
      }
      for (const [t, h, color] of rings) if (t + h < 1 + end) S.loft('cloth', [t, t + h].map(k => [-(k - 1) * BONE.shin, legAt(g, k) + loose + .0014, legAt(g, k) + loose + .0014, legDepth(1, k - 1)[1]]), { n: 20, tint: color })
    }
    if (foot && !P.boots) footSock(P.on('foot', s), g, bucket, tint)
  })
}
function footSock(S, g, bucket, tint) {
  const k = g === 'f' ? .9 : 1.02
  S.loft(bucket, [[.05, .035 * k, .037 * k, -.008], [.02, .037 * k, .048 * k, -.002], [-.01, .04 * k, .077 * k, .022], [-.035, .043 * k, .104 * k, .046], [-.055, .044 * k, .112 * k, .05], [-.07, .034 * k, .1 * k, .046], [-.074, .004, .02, .04]], { n: 18, tint, warp: p => { p[1] += toeSpring(p[2], p[1], k); return 1 } })
}
const SOCKS = {
  ankle: P => sock(P, 1.86, { cuff: shade(P.c[0], .9) }),
  crew: P => sock(P, 1.58, { cuff: shade(P.c[0], .92), rings: [[1.68, .035, P.c[3]], [1.74, .035, P.c[3]]] }),
  team: P => sock(P, 1.14, { rings: [[1.36, .035, P.c[3]], [1.42, .02, P.c[4]], [1.47, .035, P.c[3]]] }), // 球隊制服
  knee: P => sock(P, 1.14, { cuff: P.c[3], rings: P.g === 'f' ? [[1.24, .03, P.c[3]]] : [] }),
  stirrup(P) { sock(P, 1.14, { bucket: 'cloth', tint: W, loose: .004 }); both(s => { const S = P.on('shin', s); S.sheet('main', 22, 12, (u, v) => { const a = -PI + TAU * u, side = abs(sin(a)), end = lerp(1.9, 1.56, side ** 3), t = lerp(1.14, end, v), r = legAt(P.g, t) + .009; return [r * sin(a), -(t - 1) * BONE.shin, r * cos(a) + legDepth(1, t - 1)[1]] }, { wrap: true }); S.loft('cloth', [[-.2 * BONE.shin, legAt(P.g, 1.2) + .0105, legAt(P.g, 1.2) + .0105, -.01], [-.25 * BONE.shin, legAt(P.g, 1.25) + .0105, legAt(P.g, 1.25) + .0105, -.012]], { n: 18, tint: P.c[3] }) }) },
  striped: P => sock(P, 1.14, { rings: [[1.2, .05, P.c[3]], [1.29, .05, P.c[4]], [1.38, .05, P.c[3]]], cuff: P.c[3] }),
  compression(P) { sock(P, 1.1, { loose: .003 }); both(s => { for (const t of [1.3, 1.42, 1.54]) P.on('shin', s).sheet('cloth', 12, 1, (u, v) => { const a = lerp(-1.5, 1.5, u), r = legAt(P.g, t) + .0045; return [r * sin(a), -(t - 1) * BONE.shin - .03 * (1 - abs(a) / 1.5) - v * .012, r * cos(a) - .008] }, { tint: P.c[3] }) }) },
  thigh: P => sock(P, .66, { cuff: P.c[3] === '#ffffff' ? shade(P.c[0], .9) : P.c[3] }),
  lace(P) { sock(P, 1.84, {}); both(s => P.on('shin', s).sheet('cloth', 48, 2, (u, v) => { const a = TAU * u, r = legAt('f', 1.84) + .007 + v * (.016 + .006 * sin(a * 12)); return [r * sin(a), -.84 * BONE.shin + .006 - v * .024, r * cos(a)] }, { tint: P.c[2], wrap: true })) },
  warmers: P => sock(P, 1.34, { bulk: t => .012 + .009 * abs(sin(t * 21)) + .018 * ease(t, 1.4, 1.95), foot: false }),
}

// ---------- 鞋子 ----------

// 鞋楦：[高度, 半寬, 半長, 前後]。包住整隻腳還留一點鞋面厚度。
const LAST = [[.036, .0435, .049, -.003], [.014, .0455, .064, .004], [-.008, .0485, .0885, .024], [-.03, .052, .111, .0445], [-.047, .0545, .1195, .0505], [-.062, .055, .121, .0515]]
function lastAt(k, a, y, lift = 0) { // 鞋面上的一點：a 是左右角度，0 是鞋尖
  let i = 1
  while (i < LAST.length - 1 && y < LAST[i][0]) i++
  const p = LAST[i - 1], q = LAST[i], t = clamp((y - p[0]) / (q[0] - p[0])), rx = lerp(p[1], q[1], t) * k + lift, rz = lerp(p[2], q[2], t) * k + lift, z = lerp(p[3], q[3], t) * k + rz * cos(a)
  return [rx * sin(a), y + toeSpring(z, y, k), z]
}
function upper(S, k, { bucket = 'main', tint = '#fff', from = 0, wide = 0 } = {}) {
  const rows = LAST.slice(from).map(([y, rx, rz, z]) => [y, rx * k + wide, rz * k + wide, z * k]), [y, rx, rz, z] = rows[0]
  rows.unshift([y - .012, rx - .009, rz - .009, z], [y + .001, rx - .003, rz - .003, z])
  S.loft(bucket, rows, { n: 28, tint, warp: (p, a) => { p[1] += toeSpring(p[2], p[1], k); return .95 + .05 * cos(a * 2) } })
}
function sole(S, k, tint, { h = .022, bucket = 'gloss', wide = .003, y = -.061 } = {}) {
  const row = (yy, rx, rz) => [yy, rx * k + wide, rz * k + wide, .0515 * k]
  S.loft(bucket, [row(y, .0555, .122), row(y - h * .4, .057, .1245), row(y - h, .0555, .1225), [y - h - .0005, .003, .02, .05 * k]], { n: 28, tint, warp: p => { p[1] += toeSpring(p[2], -1, k); return 1 } })
}
// 橫過腳背的帶子，貼著鞋面走。
const strap = (S, k, bucket, tint, y, w, { reach = 1.5, sag = .03, lift = .0035 } = {}) => S.sheet(bucket, 26, 4, (u, v) => { const a = lerp(-reach, reach, u); return lastAt(k, a, y - sag * (a / reach) ** 2 + (.5 - v) * w, lift + .0025 * sin(PI * v)) }, { tint })
// 鞋帶沿著腳背交錯，高筒鞋會接著繫到小腿前面。
function laces(S, k, tint, n = 4, y0 = .024) {
  for (let i = 0; i < n; i++) {
    const y = y0 - .0125 * i, w = .62 - i * .06, side = s => lastAt(k, s * w, y - .004 + (i % 2 ? s * .003 : -s * .003), .0015)
    S.tube('cloth', [side(-1), lastAt(k, 0, y + .003, .004), side(1)], .0033, { tint, n: 5 })
  }
}
const toe = (S, k, tint) => S.sheet('gloss', 18, 5, (u, v) => { const a = lerp(-1.02, 1.02, u); return lastAt(k, a, lerp(-.024 - .02 * (a / 1.02) ** 2, -.0615, v), .0035) }, { tint })
const flank = (S, k, tint) => both(j => S.tube('cloth', [[2.35, .012], [1.75, -.02], [1.2, -.036], [.72, -.036]].map(([a, y]) => lastAt(k, j * a, y, .001)), [.004, .0095, .008, .002], { tint, flat: .45, n: 7, steps: 16, up: [0, 1, 0] }))
const SHIN = -BONE.shin
// 靴筒掛在小腿上，跑步時才會跟著腳踝彎。
// 小腿穿了護甲時，靴筒收在護甲裡，不另外畫。
function shaft(P, s, rows, { bucket = 'main', tint = '#fff', n = 24 } = {}) { const S = P.armored ? new Shape() : P.on('shin', s); S.loft(bucket, rows.map(([y, r, rz = r + .002]) => [SHIN + y, r, rz, -.002]), { n, tint }); return S }
const shinLaces = (S, r, tint, n, y0) => { for (let i = 0; i < n; i++) { const y = SHIN + y0 - i * .0165, d = i % 2 ? .003 : -.003; S.tube('cloth', [[-.03, y - .003 + d, r * .82], [0, y + .003, r + .004], [.03, y - .003 - d, r * .82]], .0033, { tint, n: 5 }) } }
const shoe = fn => P => both(s => fn(P.on('foot', s), P.g === 'f' ? .92 : 1.04, P.c, P, s))
const wing = (S, at, s, size, tint, bucket = 'cloth') => {
  S.at(at[0], at[1], at[2], 0, s * -.35, 0)
  for (let i = 0; i < 4; i++) { const l = size * (1 - i * .17); S.tube(bucket, [[-s * .008, -i * size * .1, .006], [s * l * .3, l * .26 - i * size * .13, -l * .4], [s * l * .42, l * .5 - i * size * .2, -l * .95]], [size * .12, size * .15, .001], { tint: i ? shade(tint, 1 - i * .05) : tint, flat: .3, n: 7, up: [1, 0, 0] }) }
  S.free()
}
const lace = c => c[3] === INK ? W : c[3]
// 鞋底加厚的款式會把腳墊高。
export const RAISE = { platform: .022, geta: .032, sandal: .012, rollers: .03, boots: .004, rocket: .006 }
// 靴筒從腿的哪裡開始，褲管會塞進去。
export const SHAFT = { boots: 1.72, rocket: 1.71, longboots: 1.12 }
const SHOES = {
  sneaker: shoe((S, k, c) => { upper(S, k); toe(S, k, W); sole(S, k, W); laces(S, k, lace(c)); flank(S, k, c[4]) }),
  hightop: shoe((S, k, c, P, s) => { upper(S, k); toe(S, k, W); sole(S, k, W, { h: .024 }); laces(S, k, lace(c), 4); const r = .046 * k, L = shaft(P, s, [[.098, r - .004], [.11, r + .0015], [.07, r], [.03, r + .001], [-.004, r]]); shinLaces(L, r, lace(c), 4, .094); both(j => { L.at(j * (r + .0015), SHIN + .064, -.004, 0, j * PI / 2, 0); L.prism('cloth', circlePath(.0175, 18), .004, { tint: W }); L.prism('cloth', starPath(.0125), .008, { tint: c[4] === W ? '#d63c3a' : c[4] }); L.free() }) }),
  cleats: shoe((S, k, c) => { upper(S, k); sole(S, k, shade(c[1], .7), { h: .01, y: -.06 }); laces(S, k, c[3]); flank(S, k, c[3]); for (const [x, z] of [[-.033, -.035], [.033, -.035], [-.04, .05], [.04, .05], [-.034, .115], [.034, .115], [0, .145]]) S.tube('metal', [[x * k, -.068, z * k], [x * k, -.083, z * k]], [.0085, .003], { tint: '#cfd4dc', n: 6 }) }),
  slipon: shoe((S, k, c) => { upper(S, k, { from: 1 }); sole(S, k, W, { h: .022 }); both(j => { const p = lastAt(k, j * 1.15, .0, .001); S.box('cloth', p, [.007, .026, .03], { tint: c[1], rot: [0, j * .42, 0] }) }) }),
  boots: shoe((S, k, c, P, s) => { upper(S, k, { wide: .003 }); sole(S, k, shade(c[1], .55), { h: .027, wide: .005 }); laces(S, k, c[3], 3); const r = .053 * k, L = shaft(P, s, [[.13, r], [.08, r - .002], [.03, r], [-.006, r - .002]]); shinLaces(L, r, c[3], 5, .104); shaft(P, s, [[.142, r - .002], [.138, r + .0065], [.118, r + .0065], [.114, r + .001]], { bucket: 'cloth', tint: shade(c[0], .72) }) }),
  loafer: shoe((S, k, c) => { upper(S, k, { from: 1 }); sole(S, k, shade(c[1], .5), { h: .018, y: -.063 }); strap(S, k, 'gloss', shade(c[0], .7), -.014, .02, { reach: 1.05, sag: .012 }); S.box('metal', lastAt(k, 0, -.012, .007), [.03, .012, .006], { tint: GOLD, rot: [-.7, 0, 0] }) }),
  sandal: shoe((S, k, c) => { S.loft('gloss', [[-.066, .055 * k, .122 * k, .0515 * k], [-.094, .057 * k, .125 * k, .0515 * k], [-.095, .003, .02, .05]], { n: 26, tint: c[4] === c[0] ? '#33303b' : c[4] }); strap(S, k, 'main2', '#fff', -.028, .03, { sag: .02 }); strap(S, k, 'main2', '#fff', .008, .024, { sag: .05 }); S.sheet('main2', 24, 3, (u, v) => lastAt(k, lerp(1.35, TAU - 1.35, u), .024 - v * .018, .0045)) }),
  geta: shoe((S, k, c) => { S.box('main', [0, -.084, .0515 * k], [.108 * k, .017, .262 * k], { bevel: .004 }); for (const z of [0, .098]) S.box('main', [0, -.104, z * k], [.1 * k, .026, .026], { bevel: .003 }); both(j => S.tube('cloth', [lastAt(k, j * .06, -.045, .004), lastAt(k, j * .5, -.02, .004), lastAt(k, j * 1.35, -.045, .004)], .007, { tint: '#d63c3a', n: 7, steps: 12 })) }),
  rocket: shoe((S, k, c, P, s) => { upper(S, k, { wide: .005 }); sole(S, k, '#50525e', { h: .028, wide: .007, bucket: 'metal' }); const r = .055 * k; shaft(P, s, [[.132, r - .004], [.146, r + .003], [.08, r], [.03, r + .002], [-.006, r]]); for (const y of [.112, .058]) shaft(P, s, [[y + .012, r + .001], [y + .008, r + .008], [y - .008, r + .008], [y - .012, r + .001]], { bucket: 'metal', tint: c[3] }); both(j => { S.tube('metal', [[j * .062 * k, .05, -.03], [j * .068 * k, -.02, -.034], [j * .068 * k, -.05, -.036]], [.014, .02, .024], { tint: '#8b909c', n: 10 }); P.flames.push([s, [j * .068 * k, -.055, -.036], .02]) }); P.flames.push([s, [0, -.085, .02], .026]) }),
  winged: shoe((S, k, c, P, s) => { upper(S, k); toe(S, k, c[2]); sole(S, k, W); laces(S, k, c[3], 4); const r = .0455 * k; shaft(P, s, [[.07, r - .004], [.08, r + .001], [.03, r + .001], [-.004, r]]); both(j => wing(S, lastAt(k, j * 2.05, .006), j, .13, W)) }),
  maryjane: shoe((S, k, c) => { upper(S, k, { from: 2 }); sole(S, k, shade(c[1], .6), { h: .02, y: -.062 }); strap(S, k, 'main2', '#fff', .012, .017, { sag: .022, lift: .004 }); S.ball('metal', lastAt(k, 1, .004, .008), .0085, { tint: GOLD, n: 8, m: 6 }) }),
  flats: shoe((S, k, c) => { upper(S, k, { from: 3 }); sole(S, k, shade(c[1], .85), { h: .016, y: -.062 }); bow(S, lastAt(k, 0, -.03, .006), .02, c[3] === '#ffffff' ? c[4] : c[3], { rot: [-.6, 0, 0], tails: false }) }),
  platform: shoe((S, k, c) => { upper(S, k); toe(S, k, W); sole(S, k, c[3] === INK ? W : c[3], { h: .044, wide: .004, y: -.06 }); laces(S, k, W) }),
  longboots: shoe((S, k, c, P, s) => { upper(S, k); sole(S, k, shade(c[1], .5), { h: .02, y: -.062 }); const L = P.on('shin', s); L.loft('main', [...limbRows('leg', P.g, 1, .1, 1, t => .012 + .006 * ease(t, .7, 1), 12), [SHIN - .02, .043]], { n: 22 }); const z = legDepth(1, .12)[1], r = legAt(P.g, 1.12); L.loft('cloth', [[-.1 * BONE.shin + .004, r + .008, r + .008, z], [-.1 * BONE.shin, r + .017, r + .017, z], [-.1 * BONE.shin - .03, r + .017, r + .017, z], [-.1 * BONE.shin - .034, r + .012, r + .012, z]], { n: 22, tint: c[3] }) }),
  rollers: shoe((S, k, c, P, s) => { upper(S, k); sole(S, k, W, { h: .012 }); S.box('metal', [0, -.08, .0515 * k], [.066, .012, .2 * k], { tint: '#cfd4dc' }); const t = c[3] === '#ffffff' ? c[4] : c[3], r = .046 * k; laces(S, k, t, 4); shinLaces(shaft(P, s, [[.098, r - .004], [.11, r + .0015], [.03, r + .001], [-.004, r]]), r, t, 4, .094); for (const z of [-.028, .115]) both(j => S.ring('gloss', [j * .031, -.093, z * k], .013, .0095, { tint: c[4] === '#ffffff' ? '#ff5f9e' : c[4], rot: [0, 0, PI / 2], n: 18, m: 8 })) }),
  glass: shoe((S, k, c) => { upper(S, k, { from: 2 }); sole(S, k, c[2], { h: .01, y: -.062, bucket: 'gloss' }); S.tube('main', [[0, -.045, -.05 * k], [0, -.083, -.06 * k]], [.017, .008], { n: 8 }); S.at(...lastAt(k, 0, -.028, .006), -.6); S.prism('metal', starPath(.019), .01, { tint: c[3], bevel: .003 }); S.free() }),
}

// ---------- 套裝 ----------

const boxy = (P, at, size, tint, bone = 'torso', bucket = 'gloss') => P.on(bone).box(bucket, at, size, { tint })
const epaulettes = (P, tint) => both(s => { const U = P.on('upper', s); U.ball('metal', [s * .018, .066, 0], [.074, .018, .064], { tint, rot: [0, 0, -s * .2] }); for (let i = -4; i <= 4; i++) U.tube('metal', [[s * (.082 - abs(i) * .005), .054, i * .0145], [s * (.095 - abs(i) * .005), .012, i * .016]], .0044, { tint, n: 5 }) })
const furry = (P, body, limb) => {
  const fuzz = (p, a, y) => { const k = .0045 * sin(a * 31 + y * 90) * sin(a * 17 - y * 140); p[0] += k * sin(a); p[2] += k * cos(a) }
  bodice(P, { ...body, loose: .034, hem: -.06, fold: .4, collar: shade(P.c[0], .92), warp: (p, a, y) => y < .55 && fuzz(p, a, y), extra: y => .02 * Math.exp(-(((y - .13) / .12) ** 2)) })
  sleeves(P, 1.96, { ...limb, loose: .024, fold: .8 })
  trousers(P, 1.92, { ...limb, loose: .024, fold: .8 })
}
const ears = (P, tint, inner, round) => { P.hood = true; both(s => { const H = P.on('head'); if (round) { H.ball('cloth', [s * .098, .186, -.008], [.046, .046, .028], { tint, rot: [0, 0, -s * .4] }); H.ball('cloth', [s * .098, .186, .01], [.027, .027, .016], { tint: inner, rot: [0, 0, -s * .4] }) } else { H.at(s * .076, .168, -.004, 0, 0, -s * .3); H.prism('main', [[-.042, -.01], [.042, -.01], [0, .078]], .024, { bevel: .006 }); H.at(s * .076, .17, .012, 0, 0, -s * .3); H.prism('cloth', [[-.024, 0], [.024, 0], [0, .05]], .008, { tint: inner }); H.free() } }) }
const crossed = (P, tint, lift, line = W) => { // 和服式交領
  for (const [s, k] of [[1, 0], [-1, .004]]) {
    panel(P.on('torso'), 'cloth', P.g, { a: [v => s * lerp(.5, -.42, v), v => s * lerp(.86, -.2, v)], y: [.585, .2], lift: lift + .004 + k, tint, nu: 4, nv: 14, thick: .003 })
    panel(P.on('torso'), 'cloth', P.g, { a: [v => s * lerp(.4, -.52, v), v => s * lerp(.5, -.42, v)], y: [.585, .2], lift: lift + .002 + k, tint: line, nu: 2, nv: 14 })
  }
}
const SETS = {
  pro(P) { const { c } = P; TOPS.jersey(P); trousers(P, 1.34, { loose: .02, taper: .006, belt: INK, gather: true, stripe: { tint: c[3], w: .12 }, cuff: { tint: shade(c[0], .86), h: .06 } }) },
  ninja(P) {
    const { c } = P, lift = bodice(P, { neck: 'v', loose: .02, hem: -.09, flare: .012 })
    crossed(P, shade(c[0], .72), lift(.4), c[4] === c[0] ? '#8d93a3' : c[4]); sleeves(P, 1.5, { loose: .026 })
    both(s => { const F = P.on('fore', s), H = P.on('shin', s); for (let i = 0; i < 6; i++) { F.ring('cloth', [0, -.17 - i * .025, 0], armAt('m', 1.52 + i * .075) + .005, .0066, { tint: i % 2 ? '#c9ccd6' : '#e2e4ea', rot: [.16 * (i % 2 ? 1 : -1), 0, 0], n: 16, m: 6 }); H.ring('cloth', [0, -.15 - i * .046, -.006], legAt('m', 1.34 + i * .105) + .01, .0098, { tint: i % 2 ? '#c9ccd6' : '#e2e4ea', rot: [.14 * (i % 2 ? 1 : -1), 0, 0], n: 18, m: 6 }) } })
    trousers(P, 1.5, { loose: .03, taper: .014 }); beltAt(P, .07, lift(.07) + .004, c[4] === c[0] ? '#c0392b' : c[4], null, .05, 'torso', 'cloth')
    const K = P.on('torso'); for (const k of [0, 1]) K.tube('cloth', [[-.06, .07, .142], [-.09 - k * .02, -.02, .15], [-.1 - k * .03, -.12, .14]], [.014, .02, .022], { tint: c[4] === c[0] ? '#c0392b' : c[4], flat: .25, n: 7 })
    P.mask = 'ninja'
  },
  pirate(P) {
    const { c } = P; bodice(P, { bucket: 'cloth', tint: '#f7f0df', neck: 'v', loose: .012 })
    const lift = bodice(P, { loose: .026, hem: .06, top: a => .588 - .5 * max(0, 1 - abs(a) / .62) }); lapels(P, { tint: c[3], lift: lift(.4), to: .12, open: .4, width: .26 })
    skirt(P, { top: .1, len: .56, r: .1, open: .62, wave: 6, depth: .012 }); sleeves(P, 1.86, { loose: .024, bell: .02, cuff: c[3], cuffLen: .2 })
    const S = P.on('torso'); for (let i = 0; i < 4; i++) S.ball('cloth', surface('m', 0, .53 - i * .042, .022), [.036 - i * .005, .02, .016], { tint: W, warp: a => 1 + .12 * sin(a * 9) })
    both(s => buttons(P, s * .74, steps(.4, .12, 4), lift(.3) + .006, c[3], .011, 'metal')); trousers(P, 1.7, { bucket: 'cloth', tint: '#ece1c6', loose: .02 }); beltAt(P, .075, .031, '#3a2418', c[3], .052, 'torso')
    S.ball('gloss', [0, .077, .176], [.017, .018, .008], { tint: W }); both(s => S.ball('gloss', [s * .006, .079, .183], [.004, .005, .003], { tint: INK }))
  },
  detective(P) {
    const { c } = P, lift = bodice(P, { neck: 'deep', loose: .028, hem: .04, fold: .8 }); inner(P, W, { to: .34, w: .44, tie: '#6b2f3a' }); lapels(P, { tint: shade(c[0], .86), lift: lift(.4), to: .26, open: .02, width: .62 })
    skirt(P, { top: .08, len: .5, r: .1, wave: 5, depth: .008 }); sleeves(P, 1.96, { loose: .026, trim: [[.16, .05, shade(c[0], .74)]] }); beltAt(P, .1, lift(.1) + .006, shade(c[0], .7), GOLD, .042, 'torso', 'cloth')
    both(s => { buttons(P, s * .3, [.22, .16], lift(.2) + .007, c[3] === W ? INK : c[3], .012); const U = P.on('upper', s); U.tube('cloth', [[-s * .05, .066, 0], [s * .01, .07, 0], [s * .062, .045, 0], [s * .084, .002, 0]], .021, { tint: shade(c[0], .74), flat: .24, n: 8, steps: 12, up: [0, 0, 1] }) }); trousers(P, 1.94, { bucket: 'cloth', tint: '#3b3a45', loose: .015, crease: 1 })
  },
  astro(P) {
    const { c } = P, puffy = { loose: .036, fold: 1.6 }; bodice(P, { ...puffy, neck: 'high' }); sleeves(P, 1.94, { loose: .032, fold: 1.8, trim: [[.1, .06, '#4d9bff']] }); trousers(P, 1.9, { loose: .034, fold: 1.8, belt: '#4d5464', buckle: '#cfd4dc', cuff: { tint: '#4d9bff', h: .06 } })
    const S = P.on('torso'); S.ring('metal', [0, .605, 0], .098, .017, { tint: '#c9ced8', n: 34, m: 9 }); boxy(P, surface('m', 0, .36, .05), [.13, .085, .022], '#e7eaf0'); for (const [x, y, t] of [[-.04, .378, '#ff5a5a'], [-.012, .378, '#ffd23f'], [.016, .378, '#4dd98a']]) S.ball('glow', [x, y, .2], .0075, { tint: t, n: 8, m: 6 }); S.box('glow', [.035, .345, .197], [.04, .02, .004], { tint: '#7fd8ff' })
    both(s => { P.on('fore', s).ring('metal', [0, -.012, 0], .078, .009, { tint: '#aeb5c2', n: 22 }); P.on('upper', s).ring('metal', [0, -.02, 0], .092, .009, { tint: '#aeb5c2', n: 22 }); P.on('shin', s).ring('metal', [0, -.012, 0], .092, .01, { tint: '#aeb5c2', n: 22 }) }); S.box('gloss', [0, .33, -.2], [.26, .32, .1], { tint: '#e2e6ee', bevel: .025 }); print(P, lettering('MAO', { fill: '#2b4a8b', line: W, size: .6 }), { a: [.42, .9], y: [.48, .44], lift: .05, h: 128 })
  },
  rocker(P) {
    const { c } = P; biker(P, { shirt: '#26242d' }); sleeves(P, 2, { loose: .018, cuff: shade(c[0], .7) }); trousers(P, 1.95, { bucket: 'gloss', tint: '#24232b', loose: .007, fold: .7, belt: '#1a1920', buckle: '#d9dde4' })
    both(s => { const U = P.on('upper', s); for (const a of [-.9, -.3, .3, .9]) for (const r of [.055, .035]) U.tube('metal', [[s * (.06 - abs(a) * .012), .055 - (r < .05 ? .03 : 0) + .01, a * .05], [s * (.088 - abs(a) * .012), .078 - (r < .05 ? .035 : 0), a * .062]], [.0075, .001], { tint: '#dfe3ea', n: 6 }); P.on('hips').tube('metal', [surface('m', s * .4, .05, .02), [s * .15, -.05, .13], surface('m', s * 1.4, .03, .02)], .0045, { tint: '#d9dde4', n: 6 }) })
  },
  panda(P) { furry(P, { bucket: 'main' }, { bucket: 'cloth', tint: '#2c2a33' }); panel(P.on('torso'), 'cloth', 'm', { a: [v => -.95 * sin(PI * clamp(v, .06, .94)) ** .6, v => .95 * sin(PI * clamp(v, .06, .94)) ** .6], y: [.42, .09], lift: v => .064 - .026 * v ** 6, tint: W, nu: 14, nv: 14 }); ears(P, '#2c2a33', '#4a4654', true); P.on('hips').ball('cloth', [0, -.03, -.17], .04, { tint: '#2c2a33' }) },
  prince(P) {
    const { c } = P, gold = GOLD, lift = bodice(P, { neck: 'high', loose: .018, fold: .5, hem: -.06, waist: .003 }); sleeves(P, 1.95, { loose: .015, fold: .6, cuff: c[4] === c[0] ? c[1] : c[4], cuffLen: .14, trim: [[.15, .018, gold]] }); trousers(P, 1.94, { bucket: 'cloth', tint: c[0] === W || c[0] === '#f6f5f1' ? '#e9e6dc' : W, loose: .009, stripe: { tint: gold, w: .16 } })
    P.on('torso').loft('main', [[.64, .066, .066, .004], [.612, .072, .07, .002], [.58, .09, .08, -.004]], { n: 26 }); P.on('torso').ring('metal', [0, .64, .004], .067, .0046, { tint: gold, n: 30 }); epaulettes(P, gold)
    both(s => { buttons(P, s * .24, steps(.47, .04, 5), lift(.3) + .005, gold, .0105, 'metal'); P.on('torso').tube('metal', steps(0, 1, 6).map(v => surface('m', s * lerp(.24, .28, v), lerp(.49, .02, v), lift(.3) + .003)), .0028, { tint: gold, n: 5 }) }); for (const y of steps(.47, .04, 5)) P.on('torso').tube('metal', steps(-.22, .22, 6).map(a => surface('m', a, y - .008 * cos(a * 6), lift(y) + .003)), .003, { tint: gold, n: 5 })
    panel(P.on('torso'), 'cloth', 'm', { a: [v => lerp(1.25, -1.35, v), v => lerp(1.72, -.98, v)], y: [.5, .04], lift: lift(.3) + .012, tint: '#c0392b', nu: 5, nv: 16 }); beltAt(P, .05, lift(.05) + .004, '#c0392b', gold, .036, 'torso', 'cloth'); P.capes.push({ tint: c[1], len: .86, wide: .5, bucket: 'main2' })
  },
  samurai(P) {
    const { c } = P; bodice(P, { bucket: 'cloth', tint: '#2a2730', loose: .014, neck: 'v' }); sleeves(P, 1.9, { bucket: 'cloth', tint: '#2a2730', loose: .02 }); const S = P.on('torso')
    for (let i = 0; i < 6; i++) { const y = .47 - i * .066; S.loft('main', [[y + .008, ...grow('m', y, .022)], [y - .004, ...grow('m', y, .036)], [y - .052, ...grow('m', y - .05, .037)], [y - .058, ...grow('m', y - .05, .026)]], { n: 36, warp: (p, a) => .9 + .12 * abs(sin(a * 18)) }); S.ring('cloth', [0, y - .03, 0], torsoAt('m', y - .03)[0] + .039, .0032, { tint: c[3], n: 44, m: 5, sy: (torsoAt('m', y - .03)[1] + .039) / (torsoAt('m', y - .03)[0] + .039) }) }
    both(s => { panel(S, 'cloth', 'm', { a: [s * .62, s * .9], y: [.57, .46], lift: .04, tint: c[3], nu: 3, nv: 6 }); const U = P.on('upper', s); for (let i = 0; i < 5; i++) U.sheet('main', 8, 2, (u, v) => { const a = s * PI / 2 + (u - .5) * 2.5, r = .08 + i * .003 + v * .006; return [r * sin(a), .055 - i * .044 - v * .049, r * 1.1 * cos(a), .92 + .1 * abs(sin(u * 14))] }); U.sheet('main', 10, 5, (u, v) => { const a = s * PI / 2 + (u - .5) * 2.5, b = PI / 2 * v; return [.081 * sin(b) * sin(a), .055 + .022 * cos(b), .089 * sin(b) * cos(a)] }); for (const k of [-1, 1]) U.tube('cloth', [[s * .034, .056, k * .086], [s * .038, -.05, k * .092], [s * .042, -.158, k * .098]], .0045, { tint: c[3], n: 5 }) })
    for (const a of [-1.2, -.4, .4, 1.2, 2.2, -2.2, PI]) for (let i = 0; i < 4; i++) P.on('hips').sheet('main', 5, 2, (u, v) => { const p = surface('m', a + (u - .5) * .68, max(-.02, .07 - i * .04), .034 + i * .023 + v * .02); p[1] = .07 - i * .052 - v * .056; return [...p, .9 + .12 * abs(sin(u * 11))] }); trousers(P, 1.2, { bucket: 'cloth', tint: '#3a3642', loose: .04, taper: .02 }); greaves(P); beltAt(P, .085, .036, c[3], null, .04, 'torso', 'cloth')
  },
  knight(P) {
    const { c } = P; sleeves(P, 1.9, { bucket: 'metal', tint: '#7f8694', loose: .008, fold: .3 }); breastplate(P); pauldrons(P, { big: 1.08 }); trousers(P, 1.9, { bucket: 'metal', tint: '#7f8694', loose: .008, fold: .3 }); tassets(P); greaves(P)
    both(s => { const F = P.on('fore', s); F.loft('main', [[-.02, .062], [-.05, .064], [-.24, .048], [-.27, .056], [-.275, .046]], { n: 20 }); F.ring('metal', [0, -.05, 0], .066, .0045, { tint: c[3], n: 22 }) }); const S = P.on('torso'); S.at(...surface('m', 0, .32, .05)); S.box('metal', [0, 0, 0], [.026, .13, .01], { tint: c[3] }); S.box('metal', [0, .024, 0], [.084, .026, .01], { tint: c[3] }); S.free(); P.capes.push({ tint: '#b3202e', len: .92, wide: .52, bucket: 'cloth' })
  },
  emperor(P) {
    const { c } = P, gold = c[3], lift = bodice(P, { neck: 'v', loose: .026, hem: .05, fold: .7 }); crossed(P, gold, lift(.4), c[1]); skirt(P, { top: .09, len: .84, r: .17, wave: 7, depth: .016 }); skirt(P, { top: .09, len: .8, r: .19, wave: 7, depth: .014, open: 2.7, tint: '#ddd' }); trousers(P, 1.9, { bucket: 'cloth', tint: '#3a2a2a', loose: .012 })
    sleeves(P, 1.84, { loose: .028, bell: .09, cuff: gold, cuffLen: .07 }); beltAt(P, .085, lift(.08) + .008, shade(c[1], .8), gold, .062, 'torso'); const S = P.on('torso'); S.ball('gloss', [0, .085, .185], [.022, .026, .01], { tint: '#3fc995' })
    P.on('torso').loft('metal', [[.63, .09, .085, 0], [.6, .115, .1, -.004], [.555, .2, .13, -.01], [.53, .245, .14, -.012], [.524, .24, .132, -.012]], { n: 40, tint: gold, warp: (p, a) => .86 + .16 * abs(sin(a * 13)) }); pauldrons(P, { spikes: true, big: 1.02 })
    const coil = steps(0, 1, 26).map(v => surface('m', 1.15 * sin(v * 7.4), lerp(.5, .13, v), lift(.3) + .012)); S.tube('metal', coil, steps(0, 1, 26).map(v => .0135 * (1 - .75 * v)), { tint: gold, n: 8, steps: 90 }); S.ball('metal', coil[0], [.026, .02, .02], { tint: gold }); both(s => S.tube('metal', [coil[0], [coil[0][0] + s * .018, coil[0][1] + .024, coil[0][2] + .004], [coil[0][0] + s * .03, coil[0][1] + .05, coil[0][2]]], [.006, .001], { tint: gold, n: 6 })); P.capes.push({ tint: c[1], len: .95, wide: .56, bucket: 'main2' })
  },
  cheer(P) { const { c } = P, lift = sleeveless(P, { trim: c[3], loose: .01 }); for (const [y, t] of [[.33, c[3]], [.3, c[4]]]) P.on('torso').sheet('cloth', 34, 1, (u, v) => { const a = lerp(-1.6, 1.6, u); return surface('f', a, y - .1 * (1 - abs(a) / 1.6) - v * .017, lift(.3) + .004) }, { tint: t }); print(P, lettering('GO!', { fill: c[3], line: c[1], size: .6 }), { a: [-.5, .5], y: [.44, .36], lift: lift(.4) + .005 }); safety(P); skirt(P, { len: .24, r: .1, pleats: 18, depth: .022, stripe: c[3] }); both(s => { const F = P.on('fore', s); F.ring('cloth', [0, -.255, 0], .032, .008, { tint: c[3], n: 16 }) }) },
  tennis(P) { const { c } = P, lift = vest(P, c[3] === '#ffffff' ? c[4] : c[3], .009, .54); flaps(P, { tint: W, lift: lift(.5), drop: .045 }); safety(P); skirt(P, { len: .25, r: .095, pleats: 20, depth: .018 }); beltAt(P, .078, .013, c[4], null, .022, 'torso', 'cloth') },
  sailor(P) { TOPS.sailor(P); safety(P); const t = P.c[4] === P.c[0] ? '#2b4a8b' : P.c[4]; skirt(P, { len: .29, r: .085, pleats: 20, depth: .02, bucket: 'cloth', tint: t }) },
  maid(P) {
    const { c } = P, lift = bodice(P, { loose: .011, waist: .006, collar: W }); sleeves(P, .5, { loose: .012, puff: .04, cuff: W, cuffLen: .09 }); flaps(P, { tint: W, lift: lift(.55), drop: .05 }); bow(P.on('torso'), surface('f', 0, .535, .034), .036, c[4] === '#ffffff' ? '#d9536a' : c[4]); safety(P); skirt(P, { len: .33, r: .13, wave: 14, depth: .014 }); skirt(P, { top: -.235, len: .04, r: .02, base: .128, wave: 26, depth: .01, tint: W, bucket: 'cloth' })
    panel(P.on('torso'), 'cloth', 'f', { a: [-.62, .62], y: [.4, .1], lift: lift(.3) + .006, tint: W, nu: 10, nv: 10 }); skirt(P, { len: .27, r: .134, lift: .008, close: .86, tint: W, bucket: 'cloth' }); beltAt(P, .088, .02, W, null, .034, 'torso', 'cloth'); bow(P.on('torso'), [0, .1, -.13], .085, W, { rot: [0, PI, 0] }); both(s => P.on('torso').tube('cloth', [surface('f', s * .5, .4, .022), [s * .095, .53, .05], [s * .09, .56, 0], [s * .08, .5, -.09]], .014, { tint: W, flat: .3, n: 7, up: [1, 0, 0] })); P.headdress = 'frill'
  },
  qipao(P) { qipaoTop(P, { hem: .02 }); safety(P); skirt(P, { top: .06, len: .82, r: .02, slit: true }); beltAt(P, .05, .004, P.c[0], null, .01, 'hips', 'cloth') },
  kimono(P) {
    const { c } = P, lift = bodice(P, { neck: 'v', loose: .02, hem: .02, fold: .5 }); crossed(P, c[2], lift(.4), W); sleeves(P, 1.8, { loose: .026, fold: .7 }); skirt(P, { top: .08, len: .84, r: .028, wave: 3, depth: .004 }); const obi = c[3] === W ? GOLD : c[3]
    P.on('torso').loft('cloth', [[.262, ...grow('f', .262, .026)], [.258, ...grow('f', .258, .032)], [.1, ...grow('f', .1, .034)], [.096, ...grow('f', .096, .028)]], { n: 34, tint: obi }); P.on('torso').loft('cloth', [[.196, ...grow('f', .196, .036)], [.17, ...grow('f', .17, .036)]], { n: 34, tint: '#c0392b' }); bow(P.on('torso'), [0, .22, -.15], .12, obi, { rot: [0, PI, 0] })
    both(s => P.drapes.push({ s, from: .06, to: .8, len: .36, tint: '#fff', bucket: 'main' }))
  },
  catsuit(P) { furry(P, {}, {}); panel(P.on('torso'), 'cloth', 'f', { a: [v => -.9 * sin(PI * clamp(v, .06, .94)) ** .6, v => .9 * sin(PI * clamp(v, .06, .94)) ** .6], y: [.42, .09], lift: v => .064 - .026 * v ** 6, tint: P.c[2], nu: 14, nv: 14 }); ears(P, P.c[0], '#ff9fbc'); P.tail = true; P.on('torso').ring('cloth', [0, .592, 0], .078, .009, { tint: '#d63c3a', n: 26 }); P.on('torso').ball('metal', [0, .565, .1], .017, { tint: GOLD }) },
  idol(P) { idolTop(P); sleeves(P, .46, { loose: .012, puff: .036, cuff: W, cuffLen: .1 }); safety(P); for (const [len, r] of [[.17, .19], [.22, .15]]) skirt(P, { len, r, wave: 20, depth: .024, tint: P.c[2], bucket: 'veil', stiff: 1 }); skirt(P, { len: .22, r: .14, wave: 14, depth: .02 }); skirt(P, { len: .5, r: .17, open: 1.9, wave: 8, depth: .02 }); beltAt(P, .078, .014, W, GOLD, .034, 'torso', 'cloth'); both(s => P.on('fore', s).loft('cloth', [[-.17, .042], [-.2, .046], [-.3, .034], [-.303, .028]], { n: 16, tint: W })) },
  magical(P) { const { c } = P, lift = bodice(P, { neck: 'square', loose: .01, waist: .006, collar: W }); sleeves(P, .42, { loose: .011, puff: .046, cuff: W, cuffLen: .1 }); const r = c[4] === '#ffffff' ? '#ff5f9e' : c[4]; bow(P.on('torso'), surface('f', 0, .45, .036), .085, r); P.on('torso').at(...surface('f', 0, .45, .056)); P.on('torso').prism('metal', starPath(.024), .014, { tint: GOLD, bevel: .004 }); P.on('torso').free(); safety(P); skirt(P, { len: .25, r: .19, wave: 12, depth: .03 }); skirt(P, { len: .29, r: .16, wave: 14, depth: .024, tint: W, bucket: 'cloth' }); skirt(P, { len: .72, r: .2, open: 2.35, wave: 5, depth: .03, tint: r, bucket: 'cloth' }); beltAt(P, .08, .014, r, null, .036, 'torso', 'cloth'); bow(P.on('torso'), [0, .1, -.13], .1, r, { rot: [0, PI, 0] }); both(s => P.on('fore', s).loft('cloth', [[-.12, .048], [-.15, .05], [-.3, .03], [-.303, .026]], { n: 16, tint: W })) },
  lolita(P) { const { c } = P, lift = bodice(P, { loose: .011, waist: .006, collar: W }); sleeves(P, .5, { loose: .012, puff: .044, cuff: W, cuffLen: .1 }); frill(P, .55, W, .012); for (const y of [.42, .34, .26]) bow(P.on('torso'), surface('f', 0, y, lift(.3) + .016), .026, c[4] === '#ffffff' ? '#d9536a' : c[4], { tails: false }); safety(P); for (const [top, r, tint] of [[.075, .1, '#fff'], [-.02, .13, '#f1e9f2'], [-.115, .17, '#fff']]) skirt(P, { top, len: .13, r: r - .03, base: top < 0 ? r - .055 : 0, wave: 18, depth: .013, tint }); skirt(P, { top: -.235, len: .035, r: .02, base: .15, wave: 26, depth: .01, tint: W, bucket: 'cloth' }); bow(P.on('torso'), [0, .1, -.13], .1, c[4] === '#ffffff' ? '#d9536a' : c[4], { rot: [0, PI, 0] }) },
  princess(P) { gown(P, { r: .33, neck: 'off' }); const { c } = P; sleeves(P, .5, { from: .1, loose: .012, puff: .046 }); frill(P, .462, c[2]); const S = P.on('torso'); S.at(...surface('f', 0, .4, .034)); S.prism('metal', heartPath(.02), .01, { tint: c[3], bevel: .003 }); S.free(); both(s => P.on('fore', s).loft('cloth', [[.02, .038], [-.02, .042], [-.3, .028], [-.303, .024]], { n: 16, tint: W })) },
  ice(P) { gown(P, { r: .27, neck: 'v', spikes: true }); sleeves(P, 1.9, { loose: .006, bell: .06, bucket: 'veil', tint: P.c[2] }); both(s => { const U = P.on('upper', s); for (let i = 0; i < 5; i++) U.tube('gloss', [[s * .02, .06, (i - 2) * .02], [s * (.075 + .012 * (i % 2)), .14 + .03 * (i % 2 ? 1 : .4), (i - 2) * .04]], [.013, .0008], { tint: P.c[2], n: 5 }) }); P.capes.push({ tint: P.c[2], len: 1, wide: .46, bucket: 'veil' }) },
  bride(P) { gown(P, { r: .35, neck: 'off' }); both(s => P.on('fore', s).loft('cloth', [[.03, .036], [-.02, .04], [-.3, .027], [-.303, .023]], { n: 16, tint: W })); P.veil = true; const S = P.on('torso'); for (let i = -4; i <= 4; i++) S.ball('gloss', surface('f', i * .2, .455 - .01 * cos(i * .4), .018), .0075, { tint: W, n: 8, m: 6 }) },
}
function gown(P, { r, neck, spikes }) {
  const { c } = P; bodice(P, { neck, loose: .009, waist: .006, fold: .3, hem: .04 }); safety(P)
  skirt(P, { top: .09, len: .86, r, wave: spikes ? 11 : 9, depth: .03, icicle: spikes }); skirt(P, { top: .09, len: .8, r: r + .035, wave: 9, depth: .026, tint: c[2], bucket: 'veil' }); beltAt(P, .1, .014, c[3], null, .03, 'torso', 'metal')
  const S = P.on('torso'); for (let i = -5; i <= 5; i++) S.ball('gloss', surface('f', i * .26, .1, .022), .008, { tint: i % 2 ? c[3] : W, n: 8, m: 6 })
}

export const WEAR = { top: TOPS, bottom: BOTTOMS, socks: SOCKS, shoes: SHOES, set: SETS }

// 皮膚露出的範圍：[軀幹下緣, 手臂被蓋住的長度, 腿被蓋住的長度]。
const ARMS = { hoops: 0, teamshirt: .66, tee: .62, jersey: .74, hoodie: 2, varsity: 2, polo: .6, tank: 0, aloha: .74, shirt: 2, suit: 1.96, leather: 2, track: 2, sweater: 2, armor: 1.9, crop: .42, blouse: 1.94, sailor: .6, cardigan: 2, offshoulder: .86, cami: 0, puff: .56, qipao: .34, bolero: 2, idol: 1.94 }
const LEGS = { shorts: .52, cargo: .78, jeans: 1.92, ripped: 1.9, joggers: 1.9, baseball: 1.32, slacks: 1.95, hakama: .4, board: .86, armorlegs: 1.9, pleated: .24, aline: .24, tutu: .24, long: .24, denimshorts: .34, leggings: 1.94, culottes: 1.46, tiered: .24 }
const SETARMS = { pro: .74, ninja: 1.5, pirate: 1.86, detective: 1.96, astro: 1.94, rocker: 2, panda: 1.96, prince: 1.95, samurai: 1.9, knight: 1.9, emperor: 1.84, cheer: 0, tennis: 0, sailor: .6, maid: .5, qipao: .34, kimono: 1.8, catsuit: 1.96, idol: .46, magical: .42, lolita: .5, princess: .5, ice: 0, bride: 0 }
const SETLEGS = { pro: 1.34, ninja: 1.5, pirate: 1.7, detective: 1.94, astro: 1.9, rocker: 1.95, panda: 1.92, prince: 1.94, samurai: 1.2, knight: 1.9, emperor: 1.9, catsuit: 1.92 }
const SOCKTOP = { team: 1.14, ankle: 1.86, crew: 1.58, knee: 1.14, stirrup: 1.14, striped: 1.14, compression: 1.1, thigh: .66, lace: 1.84, warmers: 1.34 }
export function coverage(worn, g) {
  const { top, bottom, set, socks, shoes } = worn
  return {
    arm: set ? SETARMS[set.tpl] : g === 'f' && top.tpl === 'tee' ? .46 : g === 'f' && top.tpl === 'jersey' ? .56 : g === 'f' && top.tpl === 'teamshirt' ? .5 : ARMS[top.tpl],
    bare: set ? ['princess'].includes(set.tpl) : top.tpl === 'offshoulder', // 露肩：上臂根部看得到
    leg: set ? SETLEGS[set.tpl] ?? .24 : g === 'f' && bottom.tpl === 'shorts' ? .34 : LEGS[bottom.tpl],
    sock: socks ? shoes?.tpl === 'longboots' ? 1.06 : SOCKTOP[socks.tpl] : shoes?.tpl === 'longboots' ? 1.06 : 2,
    belly: !set && top.tpl === 'crop',
    chest: set ? ['cheer', 'tennis', 'princess', 'bride', 'ice', 'magical', 'pirate', 'kimono', 'sailor', 'samurai', 'ninja', 'idol'].includes(set.tpl) : ['hoops', 'teamshirt', 'tank', 'cami', 'offshoulder', 'puff', 'sailor', 'jersey', 'polo', 'aloha', 'crop', 'tee', 'idol', 'armor', 'bolero'].includes(top.tpl),
  }
}
export { grow, both, steps, GOLD, INK, W, paw }
