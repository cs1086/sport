// 3D 衣服：上衣、下衣、襪子、鞋子和套裝。版型對照商城的 2D 紙娃娃。
// 每件衣服把零件加到對應的骨頭上，裙子和披風另外描述成會飄動的布片。
import { torsoLayer, limbLayer } from './tailor.js?v=5'
import { Shape, TAU, clamp, lerp, ease, shade, starPath, heartPath, circlePath, PI, sin, cos, abs, max, min } from './cloth3d.js?v=5'
import { REST, BONE, torsoAt, chest, limbRows, armAt, legAt, legDepth, toeSpring } from './body3d.js?v=5'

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
    this.tubes = []
    // 從真人體表裁下來的布片，以及每個部位目前最外面那層布的位置。
    this.cuts = []
    this.layers = {}
  }
  on(bone, s) {
    const key = s === undefined ? bone : bone + (s < 0 ? 'R' : 'L')
    if (!this.parts.has(key)) {
      const at = REST[bone]
      this.parts.set(key, new Shape(typeof at === 'function' ? at(s) : at ?? [0, 0, 0]))
    }
    return this.parts.get(key)
  }
  // 換一層布之前，記下已經畫好的零件縫在哪一層上。
  flush() {
    for (const shape of this.parts.values()) for (const b of shape.buckets.values()) { const n = b.pos.length / 3, from = b.spans?.at(-1)?.[1] ?? 0; if (n > from) (b.spans ??= []).push([from, n, { ...this.layers }]) }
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
// 領口。ring 是貼著脖子根部的一圈（往外幾公尺）；w、d 是從正面看的開口半寬和深度，
// p 是形狀：1 是 V 領、2 是圓弧、越大越方；b 是後面往下開多深。
const NECK = {
  m: { crew: { ring: .004 }, high: { ring: -.004 }, scoop: { w: .095, d: .078, b: .01, p: 2 }, v: { ring: .004, w: .074, d: .118, p: 1.12 }, deep: { ring: .006, w: .08, d: .215, p: 1 }, square: { w: .1, d: .09, b: .012, p: 7 } },
  f: { crew: { ring: .004 }, high: { ring: -.004 }, scoop: { w: .094, d: .074, b: .012, p: 2.2 }, v: { ring: .004, w: .069, d: .108, p: 1.12 }, deep: { ring: .006, w: .076, d: .2, p: 1 }, square: { w: .104, d: .082, b: .012, p: 7 } },
}
export function neckline(g, { ring, w, d, b = 0, p = 2 }) {
  const top = ring === undefined ? (g === 'f' ? .6 : .612) - (w - .06) * .85 : g === 'f' ? .592 : .598
  const mouth = (x, y, deep) => { const u = x / w, v = max(0, top - y) / deep, r = (u ** p + v ** p) ** (1 / p); return v ? (r - 1) / Math.hypot((u / r) ** (p - 1) / w, (v / r) ** (p - 1) / deep) : x - w }
  if (ring === undefined) return (a, y, x, front) => mouth(x, y, lerp(b, d, front))
  return (a, y, x, front, s) => min(s - ring, w && front > .25 ? mouth(x, y, d) : 9)
}
const LOW = { off: a => .468 - .012 * cos(a), strap: a => .468 - .03 * max(0, cos(a)) + .028 * max(0, -cos(a)) - .02 * abs(sin(a)) ** 3 }
// 衣身：從真人的軀幹裁出來。fold 是皺褶強度，waist 收腰，flare 讓下襬外擴。
// 沒給 hem 就是紮進褲頭；負的 hem 放在外面，下襬會跟著腿擺動。
// keep(x, y, front) 用來裁背心那種不規則的領口和袖口，單位是公尺。
export function bodice(P, { neck = 'crew', hem: at, loose = .015, fold = 1, flare = 0, bucket = 'main', tint = '#fff', rib, collar, waist = 0, extra, warp, top, line: seam, keep, arms = true, trim, over = P.layers.torso ? .006 : 0 } = {}) {
  const tuck = at === undefined, free = at < 0, long = at < -.052, hem = tuck ? .05 : long ? -.046 : at
  const roomy = P.skirted && at < 0 ? .024 : 0 // 罩在裙子外面
  const lift = y => (loose + flare * ease(y, .08, -.1) + roomy * ease(y, .1, .0) + (extra?.(y) ?? 0) - waist * Math.exp(-(((y - .17) / .08) ** 2)) + .004 * ease(y, .5, .56)) * (tuck ? 1 - .82 * ease(.115 - y, 0, .04) : 1)
  // 收腰或合身的衣服貼著身體；寬鬆的從胸口直直垂下來。
  P.flush()
  const slope = waist > 0 || loose < .0125 ? .9 : loose < .018 ? .3 : loose < .024 ? .22 : .16
  const layer = P.layers.torso = torsoLayer(P.fit, { lift, slope, tuck, fold: fold * .9 })
  layer.over = over // 裡面還有一件時，肩膀和領口多留一點空間
  const line = top ?? LOW[neck], open = keep ? (a, y, x, front) => keep(x, y, front) : typeof line === 'function' ? (a, y) => line(a) - y : neckline(P.g, line ?? NECK[P.g][neck])
  P.mouth = typeof line === 'function' ? null : line ?? NECK[P.g][neck]
  P.cuts.push({ part: 'torso', layer, bucket, tint, lift, warp, arms, over, neckline: open, edges: { neck: open, hem: (a, y) => y - hem }, free: long })
  const end = rib ? at + .046 : at
  if (long && end < hem) P.tubes.push({ layer, from: hem + .01, to: end, bucket, tint, extra: -.0005 })
  if (long && rib) P.tubes.push({ layer, from: end, to: at, bucket: 'trim', tint: rib, rib: true, extra: .0014 })
  else if (free && rib) strip(P, 'torso', hem, hem + .046, rib)
  const edge = trim?.neck ?? (collar && neck !== 'crew' && { tint: collar, w: .014 })
  if (collar && neck === 'crew') band(P, collar)
  if (edge) P.cuts.push({ ...P.cuts.at(-1), host: P.cuts.at(-1), free: false, strip: true, bucket: 'trim', tint: edge.tint, extra: edge.h ?? .0012, edges: { neck: open, inner: (...q) => edge.w - open(...q) } })
  return lift
}
function grow(g, y, k) { const [rx, rz, z] = torsoAt(g, y); return [rx + k, rz + k, z] }
function buttons(P, a, ys, lift, tint = W, r = .0075, bucket = 'gloss') {
  for (const y of ys) { const p = surface(P.g, a, y, lift); P.on('torso').ball(bucket, p, [r, r, r * .42], { tint, rot: [0, a, 0], n: 9, m: 6 }) }
}
const steps = (from, to, n) => Array.from({ length: n }, (_, i) => lerp(from, to, n > 1 ? i / (n - 1) : 0))
function placket(P, lift, { from = .56, to = .088, w = .055, tint, n = 5, btn = W, a = 0 } = {}) {
  panel(P.on('torso'), 'cloth', P.g, { a: [a - w, a + w], y: [from, to], lift: lift + .003, tint: tint ?? shade(P.c[0], .9), nu: 3, nv: 14 })
  if (n) buttons(P, a, steps(from - .03, to + .04, n), lift + .008, btn)
}
// 領子都在領口座標上做：u 繞脖子一圈，每一列是 [離脖子根部多遠, 離皮膚多高]，負的往脖子上走。
export function around(P, bucket, rows, { tint, from = 0, to = TAU, n = 72, ribs = 0, warp, bone = 'collar' } = {}) {
  P.on(bone).sheet(bucket, n, rows.length - 1, (u, v, i, j) => { const t = lerp(to, from, u), q = [t, ...rows[j]]; warp?.(q, 1 - u, v, j); return [...q, (ribs ? .9 + .1 * cos(t * ribs) : 1) * (rows[j][2] ?? 1)] }, { tint, wrap: to - from > 6.2, uv: (u, v, x, y) => [x * .075, y] })
}
// 圓領的羅紋。
const band = (P, tint, { w = .016, up = .005, ribs = 0 } = {}) => around(P, 'cloth', [[w + .0006, .0046, .8], [w, .0062], [w * .5, .0072], [-up * .4, .0064], [-up, .0052], [-up - .0006, .0026, .6]], { tint, n: ribs ? 144 : 84, ribs })
// 立領：沿著脖子往上 h 公尺，正面留一道開口。
export function stand(P, h, tint, { bucket = 'cloth', gap = 0, ease: soft = .004, foot = .018, ribs = 0, edge } = {}) {
  const wide = soft + .004, o = { tint, from: gap, to: TAU - gap, n: ribs ? 160 : 84, ribs }
  around(P, bucket, [[foot, .0052], [foot * .4, wide * .9 + .002], [-h * .4, wide], [-h, wide], [-h - .0012, wide - .0012, .9], [-h, wide - .0026, .7], [-h * .3, wide - .0034, .5]], o)
  if (edge) around(P, 'cloth', [[-h + .0045, wide + .0004], [-h + .004, wide + .0016], [-h - .001, wide + .0016], [-h - .002, wide - .001]], { ...o, tint: edge })
}
// 襯衫領：領座立起來再往外翻，前面兩個尖角，後面連成一片。
function flaps(P, { tint, drop = .07, stand: extra = 0, gap = .1, bucket = 'cloth', bone } = {}) {
  const h = .026 + extra, dark = shade(tint, .82)
  around(P, bucket, [[.012, .005], [0, .0068], [-h, .0074], [-h - .001, .0062]], { tint: dark, from: gap * .5, to: TAU - gap * .5, bone })
  both(s => P.on(bone ?? 'collar').sheet(bucket, 34, 9, (u, v) => {
    // u：0 領尖，1 後頸正中央。
    const tip = (1 - u) ** 2.6, t = s * lerp(gap + .30 * v * tip, PI, u ** .92), long = lerp(.021, drop * .56, tip), k = max(0, v - .14) / .86
    return v < .14 ? [t, -h - .0016 * sin(v / .14 * PI), lerp(.0074, .0122, v / .14)] : [t, lerp(-h, long, k), lerp(.0125, .0094, k) + .0022 * sin(k * PI), 1 - .1 * (1 - k)]
  }, { tint }))
}
// 西裝駁領：沿著 V 領的邊往外翻，上面接一圈衣領，中間留一個缺口。
export function lapels(P, { tint, width = .07, collar = true, notch = .036, bucket = 'cloth', rise = .02 } = {}) {
  const { w, d } = P.mouth, top = P.g === 'f' ? .592 : .598, y0 = top - .046, y1 = top - d + .004, edge = y => w * clamp(1 - (top - y) / d)
  both(s => P.on('front').sheet(bucket, 8, 26, (u, v) => {
    const y = lerp(y0, y1, v), wide = width * (v < .12 ? lerp(.86, 1, ease(v, 0, .12)) : (1 - (v - .12) / .88) ** .72 + .03), x = edge(y) - .003 + wide * u
    // 尖角往上翹一點；翻折處有厚度。
    return [s * x, y - .012 * u * v, .0042 + .0036 * sin(PI * min(1, u * 1.15)) ** .6, 1 - .14 * (1 - u) ** 4]
  }, { tint }))
  if (collar) both(s => P.on('collar').sheet(bucket, 28, 8, (u, v) => { // u：0 缺口、1 後頸
    const t = s * lerp(.74 + .2 * v, PI, u), long = lerp(notch, .03, ease(u, 0, .5))
    return v < .16 ? [t, -rise - .0016 * sin(v / .16 * PI), lerp(.0074, .0118, v / .16)] : [t, lerp(-rise, long, (v - .16) / .84), .0122 + .002 * sin((v - .16) / .84 * PI), 1 - .1 * (1 - v)]
  }, { tint }))
}
// 開襟外套裡面的襯衫，只露出胸前的 V 字；要打領帶就多一副襯衫領。
function inner(P, tint, { lift = .006, tie, knot, collar = !!tie } = {}) {
  const { w, d } = P.mouth, top = P.g === 'f' ? .592 : .598, low = top - d - .03
  P.on('under').sheet('cloth', 16, 18, (u, v) => { const y = lerp(top + .012, low, v ** .9), x = min(.105, w * clamp(1.24 - (top - y) / d) + .03) * (2 * u - 1); return [x, y, lift] }, { tint, uv: (u, v, x, y) => [x, y] })
  if (collar) flaps(P, { tint, drop: .056, gap: .06, bone: 'inset' })
  else around(P, 'cloth', [[.016, .0052], [.012, .0066], [-.002, .0066], [-.0036, .004]], { tint: shade(tint, .92), bone: 'inset' })
  if (!tie) return
  P.on('under').sheet('cloth', 6, 14, (u, v) => { const y = lerp(top - .062, low + .004, v), h = lerp(.0135, .037, v ** .8); return [(2 * u - 1) * h, y, lift + .004 + .004 * (1 - (2 * u - 1) ** 2), .92 + .08 * (1 - (2 * u - 1) ** 2)] }, { tint: tie, uv: (u, v, x, y) => [x, y] })
  P.on('under').sheet('cloth', 8, 6, (u, v) => { const h = lerp(.0205, .0125, v), k = 2 * u - 1; return [k * h, lerp(top - .036, top - .066, v), lift + .003 + .0105 * Math.sqrt(max(0, 1 - k * k)) * sin(PI * clamp(v * .8 + .15)) ** .5] }, { tint: knot ?? shade(tie, .86) })
}
// 布料字樣：球衣、校隊外套。
// raise 是離布面多高：胸前的字要蓋過門襟。
export function print(P, draw, { a = [-.8, .8], y = [.47, .32], lift = .022, w = 512, h = 256, back = false, raise } = {}) {
  P.decals.push({ bone: 'torso', back, raise, layers: { ...P.layers }, draw, w, h, surface: (u, v) => { const p = surface(P.g, (back ? PI : 0) + lerp(a[0], a[1], u), lerp(y[0], y[1], v), lift); return p } })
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

// 縫在布面上的帶子：羅紋、滾邊、側邊條。跟著同一塊布面走，皺褶也一致。
// lo、hi 是帶子上下緣（四肢用 t，軀幹用高度），arc 限制在左右側的一條。
export function strip(P, part, lo, hi, tint, { bucket = 'trim', arc, extra = .0011, rib = false } = {}) {
  const base = P.cuts.findLast(c => c.part === part && !c.strip), long = part === 'arm' ? .27 : part === 'torso' ? 1 : .44
  if (!base) return
  // 側邊條的左右兩緣各是一條裁線，再細的條紋也不會斷。
  const beside = s => part === 'torso' ? a => arc[1] + s * (abs(a) - arc[0]) * .14 : (t, a) => { const d = Math.atan2(sin(a - arc[0]), cos(a - arc[0])); return abs(d) > 1.7 ? -.1 : arc[1] + s * d * (part === 'arm' ? .05 : .075) }
  const edges = { ...(part === 'torso' ? { lo: (a, y) => y - val(lo, a), hi: (a, y) => val(hi, a) - y } : { lo: t => (t - lo) * long, hi: t => (hi - t) * long }), ...(arc ? { side: beside(1), edge: beside(-1) } : {}) }
  P.cuts.push({ ...base, host: base, waist: base.edges.waist, piping: null, free: false, strip: true, rib, bucket, tint, extra, edges })
}

// ---------- 袖子 ----------

// len 以手臂計算：1 到手肘、2 到手腕。from 大於 0 時從上臂中段開始（露肩）。
export function sleeves(P, len, { loose = .013, bucket = 'main', tint = '#fff', puff = 0, bell = 0, cuff, cuffLen = .1, trim, fold = 1, from = 0, side, stripes, gather } = {}) {
  const { g } = P, wide = t => loose + puff * sin(PI * clamp((t - from) / (len - from))) ** .8 + bell * max(0, (t - .7) / max(.3, len - .7)) ** 1.5 + (gather && t > len - .12 ? -loose * .4 : 0)
  P.flush()
  P.layers.arm = limbLayer(P.fit, 'arm', { lift: wide, slope: loose < .01 ? 1.2 : gather ? .5 : .16, from, fold: fold * .9 })
  P.cuts.push({ part: 'arm', layer: P.layers.arm, bucket, tint, side, puff, lift: wide, body: P.cuts.findLast(c => c.part === 'torso' && !c.strip), edges: { cuff: t => (len - t) * .27, ...(from > 0 ? { from: t => (t - from) * .27 } : {}) }, len, from })
  if (cuff) strip(P, 'arm', len - cuffLen, len + .008, cuff, { extra: gather ? .0022 : .0014 })
  for (const [at, h, color] of trim ?? []) strip(P, 'arm', len - at, len - at + h, color)
  for (const [k, color] of stripes ?? []) strip(P, 'arm', -.2, len, color, { arc: [PI / 2 + k, .0055] })
}

// 直接貼在皮膚上的一段布：綁帶、長手套、護腕。t 是四肢座標，手套可以一路包到指尖（大於 2.2）。
export function wrap(P, part, lo, hi, tint, { bucket = 'cloth', lift = .0022, side, bands } = {}) {
  P.flush()
  const layer = limbLayer(P.fit, part, { lift: () => lift, slope: 9 }), long = part === 'arm' ? .27 : .44
  P.cuts.push({ part: part === 'arm' ? 'arm' : 'sock', layer, bucket, tint, side, lift: () => lift, edges: { lo: t => (t - lo) * long, hi: t => (hi - t) * long }, puff: 1, arms: true })
  for (let t = lo + .05, i = 0; bands && t < hi - .02; t += bands, i++) strip(P, part === 'arm' ? 'arm' : 'sock', t, t + .012, shade(tint, .74), { extra: .0005 })
}

// ---------- 褲子與裙子 ----------

export function trousers(P, len, { loose = .014, taper = 0, flare = 0, bucket = 'main', tint = '#fff', belt, buckle = GOLD, cuff, waist = .085, fold = 1, stripe, crease = 0, seat = 0, gather } = {}) {
  // 穿靴子時褲管塞進靴筒。
  if (P.boots && len > P.boots) { len = P.boots + .04; cuff = undefined; flare = 0; taper = max(taper, .008) }
  const { g } = P
  const wide = t => loose + seat * max(0, 1 - t * 2.5) + flare * max(0, (t - .3) / max(.2, len - .3)) ** 1.4 - taper * clamp((t - .6) / 1.2) + (gather && t > len - .1 ? .006 : 0)
  P.bulk = max(P.bulk, loose + seat + flare * .3)
  P.flush()
  // 上衣放在外面時，褲頭貼身，才不會從下襬頂出來。
  if (P.covered) waist = min(waist, .06)
  const high = P.covered ? min(.0055, loose * .7 + .002) : loose * .7 + .002, layer = P.layers.leg = limbLayer(P.fit, 'leg', { lift: wide, slope: loose < .007 ? 1.4 : taper > .004 ? .32 : .13, fold: fold * .9 })
  P.layers.hips = torsoLayer(P.fit, { lift: () => high, slope: 2, fold: fold * .8, kind: 'hips' })
  P.cuts.push({ part: 'leg', layer, hips: P.layers.hips, bucket, tint, crease, lift: wide, high, edges: { waist: (a, y) => waist - y, cuff: t => (len - t) * .44 }, len })
  if (stripe) strip(P, 'leg', -.3, cuff ? len - (cuff.h ?? .07) : len, stripe.tint, { arc: [PI / 2, (stripe.w ?? .24) * .036] })
  if (cuff) strip(P, 'leg', len - (cuff.h ?? .07), len + .01, cuff.tint, { extra: gather ? .0026 : .0015 })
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
// 帽 T 的帽子：繞著脖子的一圈厚布，在背後垂成一個口袋。
function hood(P, tint, ears) {
  around(P, 'main', Array.from({ length: 17 }, () => [0, 0]), { from: .16, to: TAU - .16, n: 88, warp: (q, u, v) => {
    const back = ease(-cos(q[0]), -.35, .95), end = sin(PI * clamp(u, .012, .988)) ** .3, b = TAU * v, rs = lerp(.0135, .06, back) * end, rl = lerp(.0095, .021, back) * end
    // 上緣往裡凹，看得到帽口。
    const c = cos(b), h = sin(b), dip = back * Math.exp(-(((b - 2.35) / .5) ** 2)) * .012
    q[1] = lerp(.008, .044, back) + rs * c; q[2] = lerp(.0135, .0235, back) + rl * h - dip + .0022 * back * sin(q[0] * 7 + b * 2)
  } })
  both(s => { if (!ears) return; const S = P.on('torso'); S.at(s * .05, .53, -.142, -.75, 0, s * -.32); S.prism('main', [[-.034, -.012], [.034, -.012], [0, .06]], .016, { bevel: .004 }); S.at(s * .05, .533, -.133, -.75, 0, s * -.32); S.prism('cloth', [[-.019, 0], [.019, 0], [0, .036]], .008, { tint: '#ff9fbc' }); S.free() })
  both(s => { const S = P.on('torso'), pts = [surface(P.g, s * .3, .545, .032), surface(P.g, s * .27, .48, .036), surface(P.g, s * .25, .41, .034)]; S.tube('cloth', pts, .0042, { tint, n: 6 }); S.ball('cloth', pts[2], [.006, .011, .006], { tint, n: 8, m: 6 }) })
}
const TOPS = {
  tee: P => { const { c } = P, f = P.g === 'f'; bodice(P, { neck: f ? 'scoop' : 'crew', loose: f ? .0135 : .018, hem: P.skirted ? undefined : f ? -.02 : -.05, collar: shade(c[0], .9) }); sleeves(P, f ? .46 : .66, { loose: f ? .014 : .021 }); strip(P, 'arm', (f ? .46 : .66) - .062, (f ? .46 : .66) - .056, shade(c[0], .8)) },
  jersey(P) {
    const { c, g } = P, f = g === 'f', u = P.item?.print
    const lift = bodice(P, { neck: 'v', loose: f ? .012 : .018, waist: f ? .004 : 0, collar: c[3] })
    panel(P.on('torso'), 'cloth', g, { a: [-.012, .012], y: [.5, .09], lift: lift(.3) + .003, tint: shade(c[1], .9), nu: 2, nv: 12 })
    both(s => panel(P.on('torso'), 'cloth', g, { a: [s * .07, s * .1], y: [.505, .09], lift: lift(.3) + .003, tint: c[3], nu: 2, nv: 14 }))
    buttons(P, 0, steps(.46, .13, 5), lift(.3) + .005, W)
    sleeves(P, f ? .56 : .74, { loose: f ? .014 : .022, trim: [[.1, .045, c[3]], [.05, .02, c[1]]] })
    print(P, lettering(u?.team ?? 'MAOGE', { fill: u?.fill ?? c[3], line: u?.line ?? c[1], swash: true, size: .5 }), { lift: lift(.4) + .006, a: [-.86, .86], y: [.47, .3], raise: .0066 })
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
    stand(P, .012, c[1], { ribs: 80, gap: .05 })
    print(P, lettering('M', { fill: c[3], line: c[1], italic: false, size: .84 }), { a: [.22, .72], y: [.46, .34], lift: lift(.4) + .006, w: 256 })
  },
  polo(P) { const { c } = P, lift = bodice(P, { neck: 'v', loose: .015 }); sleeves(P, .6, { loose: .016, cuff: c[3], cuffLen: .05 }); flaps(P, { tint: c[3], lift: lift(.55) }); placket(P, lift(.4), { from: .53, to: .36, w: .035, n: 2 }); print(P, paw(c[3]), { a: [.34, .56], y: [.44, .39], lift: lift(.4) + .005, w: 128, h: 128 }) },
  tank(P) { const lift = vest(P, P.c[3], .013); print(P, paw(P.c[3]), { a: [-.2, .2], y: [.4, .28], lift: lift(.35) + .005, w: 160, h: 160 }) },
  // 籃球背心和足排球的短袖隊服：沒買上衣的人穿這兩件，印上自己的名字和號碼。
  hoops(P) {
    const { c, g } = P, lift = vest(P, c[3], g === 'f' ? .013 : .018)
    strip(P, 'torso', .05, .44, c[3], { arc: [PI / 2, .03] })
    teamPrint(P, lift)
  },
  teamshirt(P) {
    const { c, g } = P, f = g === 'f', lift = bodice(P, { neck: 'crew', loose: f ? .012 : .018, waist: f ? .004 : 0, collar: c[3] })
    strip(P, 'torso', .05, .44, c[3], { arc: [PI / 2, .022] })
    sleeves(P, f ? .5 : .66, { loose: f ? .014 : .021, cuff: c[3], cuffLen: .06 })
    strip(P, 'arm', -.2, f ? .5 : .66, c[3], { arc: [PI / 2, .009] })
    teamPrint(P, lift)
  },
  aloha(P) { const { c } = P, lift = bodice(P, { neck: 'v', loose: .028, fold: 1.5, hem: -.085, flare: .014 }); sleeves(P, .74, { loose: .034 }); lapels(P, { tint: c[2], width: .06, notch: .044 }); placket(P, lift(.2), { from: .42, w: .03, n: 4, btn: c[3] }) },
  shirt(P) { const { c, g } = P, lift = bodice(P, { loose: .015 }); sleeves(P, 2, { loose: .014, cuff: c[2], cuffLen: .13 }); flaps(P, { tint: c[2], lift: lift(.55) }); placket(P, lift(.3), { n: 6 }); panel(P.on('torso'), 'main', g, { a: [.28, .62], y: [.45, .37], lift: lift(.4) + .005, nu: 6, nv: 4 }) },
  suit(P) {
    const { c } = P, lift = bodice(P, { over: .007, neck: 'deep', loose: .02, hem: -.11, flare: .014, waist: .004, fold: .5 })
    sleeves(P, 1.96, { loose: .017, fold: .6, trim: [[-.02, .05, W]] })
    inner(P, W, { tie: c[4] === c[0] ? '#b32b3a' : c[4] })
    lapels(P, { tint: P.t.tier > 2 ? c[1] : shade(c[0], .86), width: .078 })
    buttons(P, .07, [.2, .1], lift(.2) + .006, c[3], .009)
    panel(P.on('torso'), 'cloth', P.g, { a: [.42, .62], y: [.435, .415], lift: lift(.4) + .008, tint: c[3], nu: 3, nv: 2, thick: .004 })
    both(s => panel(P.on('torso'), 'cloth', P.g, { a: [s * .55, s * 1], y: [.13, .105], lift: lift(.1) + .006, tint: shade(c[0], .78), nu: 5, nv: 2 }))
  },
  leather(P) { biker(P); sleeves(P, 2, { loose: .019, cuff: shade(P.c[0], .7), cuffLen: .06 }) },
  track(P) {
    const { c, g } = P, lift = bodice(P, { neck: 'high', loose: .02, rib: c[1], hem: -.06, line: '#cfd4dc' })
    sleeves(P, 2, { loose: .019, cuff: c[1], gather: true, stripes: [[-.16, c[3]], [.16, c[3]]] })
    stand(P, .038, '#fff', { bucket: 'main', gap: .035, ease: .007 })
    panel(P.on('torso'), 'metal', g, { a: [-.018, .018], y: [.6, .072], lift: lift(.3) + .005, tint: '#cfd4dc', nu: 2, nv: 20 })
    P.on('torso').box('metal', surface(g, 0, .5, lift(.5) + .012), [.008, .026, .005], { tint: '#e8ecf2' })
  },
  sweater(P) { const { c } = P; bodice(P, { loose: .024, fold: .5, hem: -.06, rib: shade(c[0], .84), collar: shade(c[0], .86), trim: { neck: { tint: shade(c[0], .86), w: .015, h: .005, rib: true } }, warp: (p, a, y) => { const k = .003 * abs(sin(a * 11)) + .0014 * sin(y * 210); p[0] += k * sin(a); p[2] += k * cos(a) } }); sleeves(P, 2, { loose: .024, cuff: shade(c[0], .84), gather: true, fold: .7 }); },
  armor(P) { sleeves(P, 1.9, { loose: .008, bucket: 'cloth', tint: '#33313c', fold: .4 }); breastplate(P); pauldrons(P) },
  crop(P) { const { c } = P; bodice(P, { neck: 'scoop', loose: .011, hem: .235, collar: shade(c[0], .84) }); sleeves(P, .42, { loose: .012, cuff: shade(c[0], .9), cuffLen: .05 }) },
  blouse(P) { const { c } = P, lift = bodice(P, { loose: .016, waist: .005 }); sleeves(P, 1.94, { loose: .016, puff: .024, cuff: c[2], cuffLen: .1 }); flaps(P, { tint: c[2], lift: lift(.55), drop: .055 }); placket(P, lift(.3), { n: 5, btn: c[3] === '#ffffff' ? c[4] : c[3] }); bow(P.on('torso'), surface('f', 0, .54, .042), .05, c[4] === '#ffffff' ? '#d9536a' : c[4]) },
  sailor(P) { const { c } = P; bodice(P, { neck: 'v', loose: .013, waist: .004 }); sleeves(P, .6, { loose: .017, cuff: c[4], cuffLen: .1, trim: [[.075, .014, W]] }); sailorCollar(P, c[4] === c[0] ? '#2b4a8b' : c[4], c[3] === INK ? W : W) },
  cardigan(P) { const { c, g } = P; const lift = bodice(P, { over: .006, neck: 'deep', loose: .02, fold: .8, hem: -.075, rib: shade(c[0], .86), top: { ring: .006, w: .078, d: .275, p: 1 } }); inner(P, W); sleeves(P, 2, { loose: .02, cuff: shade(c[0], .86), gather: true }); panel(P.on('torso'), 'cloth', g, { a: [-.05, .05], y: [.33, .073], lift: lift(.2) + .004, tint: shade(c[0], .9), nu: 3, nv: 10 }); buttons(P, 0, steps(.29, .1, 4), lift(.2) + .008, c[3] === '#ffffff' ? c[4] : c[3], .009) },
  offshoulder(P) { const { c } = P; bodice(P, { neck: 'off', loose: .012, waist: .004 }); sleeves(P, .86, { from: .16, loose: .014, puff: .016, cuff: c[2], cuffLen: .05 }); frill(P, .462, c[2]) },
  cami(P) { sleeveless(P, { trim: P.c[2], thin: true, loose: .008 }) },
  puff(P) { const { c } = P; bodice(P, { neck: 'square', loose: .012, waist: .006, collar: c[2] }); sleeves(P, .56, { loose: .012, puff: .042, cuff: c[2], cuffLen: .08, fold: 1.8 }); panel(P.on('torso'), 'cloth', 'f', { a: [-PI, PI], y: [.2, .165], lift: .014, tint: c[3] === '#ffffff' ? c[4] : c[3], nu: 34, nv: 2 }); bow(P.on('torso'), surface('f', 0, .18, .028), .036, c[3] === '#ffffff' ? c[4] : c[3]) },
  qipao(P) { qipaoTop(P) },
  bolero(P) { const { c } = P; bodice(P, { bucket: 'cloth', tint: W, neck: 'scoop', loose: .008 }); const lift = bodice(P, { top: { w: .1, d: .37, b: .008, p: 1.05 }, loose: .02, hem: .2 }); sleeves(P, 2, { loose: .018, cuff: c[1], cuffLen: .07 }); lapels(P, { tint: c[1], width: .05, collar: false }); buttons(P, .62, [.29, .24], lift(.3) + .005, c[3], .009, 'metal') },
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
  const f = P.g === 'f', edge = { tint: trim, w: .007, h: .0028 }
  return bodice(P, { loose, waist: f ? .004 : 0, arms: false, trim: { neck: edge }, keep: (x, y, front) => {
    const scoop = (front > .5 ? lerp(low - .02, .64, ease(x, .018, .088)) : lerp(.53, .64, ease(x, .03, .09))) - y
    const arm = lerp(f ? .15 : .172, f ? .112 : .124, ease(y, .36, .5)) - x
    return min(scoop, y > .33 ? arm : 9)
  } })
}
// 細肩帶和一般無袖上衣：胸口一圈裁平，肩帶跨過肩膀。
function sleeveless(P, { trim, thin, loose = .012 }) {
  const f = P.g === 'f', wide = thin ? .0065 : .021, mid = thin ? .096 : .1, edge = { tint: trim, w: .005, h: .0024 }
  return bodice(P, { loose, waist: f ? .002 : 0, arms: false, trim: { neck: edge }, keep: (x, y, front) => {
    const body = min((front > .5 ? .452 + .014 * ease(x, .03, .1) - .05 * ease(x, .11, .17) : .43 + .02 * ease(x, .02, .1) - .02 * ease(x, .1, .17)) - y, y > .33 ? (f ? .16 : .178) - x : 9)
    return max(body, y > .4 ? min(wide - abs(x - mid + .012 * ease(y, .5, .6)), .64 - y) : -9)
  } })
}
function frill(P, y, tint, k = .02) {
  if (y > .5) return around(P, 'cloth', [[.006, .0062], [.02, .0085], [.036, .0115], [.046, .0125]], { tint, n: 144, warp: (q, u, v, j) => { q[2] += .0042 * (j / 3) * sin(q[0] * 26) } })
  P.on('torso').sheet('cloth', 96, 4, (u, v) => { const a = -PI + TAU * u, p = surface(P.g, a, y - v * .055, .016 + k * v + .01 * v * sin(a * 18)); return [...p, 1 - .22 * abs(sin(a * 9)) * v] }, { tint, wrap: true })
}
function biker(P, o = {}) {
  const { c, g } = P, lift = bodice(P, { over: .007, neck: 'deep', loose: .02, hem: -.05, fold: .7, ...o })
  inner(P, o.shirt ?? W)
  lapels(P, { tint: shade(c[0], .8), width: .092, notch: .05, bucket: 'gloss' })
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
  stand(P, .016, c[3], { bucket: 'metal', ease: .012, foot: .03 })
  both(s => { for (const [a, y] of [[.34, .5], [.6, .33], [1.15, .24]]) S.ball('metal', surface(g, s * a, y, .036), .0085, { tint: c[3], n: 8, m: 6 }) })
  const gem = surface(g, 0, .44, .05)
  S.at(...gem); S.prism('metal', circlePath(.03, 18), .012, { tint: c[3], bevel: .004 }); S.ball('gloss', [0, 0, .008], [.017, .017, .01], { tint: c[4] === c[3] ? '#4dc3ff' : c[4] }); S.free()
}
// 肩甲：一片一片像魚鱗的弧形甲片，從肩頭往手臂外側疊下來。
function pauldrons(P, { spikes, big = 1 } = {}) {
  const { c } = P
  both(s => {
    const S = P.on('cap', s), plate = (y0, y1, r0, r1, wide, up) => {
      const at = (u, v, out = 0) => { const a = lerp(-wide, wide, u), b = lerp(up, 0, v), r = (lerp(r0, r1, v) + out) * big; return [s * (cos(a) * r * cos(b) + .004), lerp(y0, y1, v) * big + r * .52 * sin(b), sin(a) * r * 1.06 * cos(b * .8)] }
      S.sheet('main2', 22, 7, (u, v) => [...at(u, v, .0035 * sin(PI * v)), 1 - .16 * (1 - v)])
      S.tube('metal', steps(0, 1, 15).map(u => at(u, 1, .0008)), .0034, { tint: c[3], n: 6, steps: 30, up: [0, 1, 0] })
    }
    plate(-.112, -.168, .078, .086, 1.25, 0); plate(-.062, -.122, .083, .092, 1.32, .05); plate(.012, -.07, .082, .098, 1.42, 1.15)
    S.ball('metal', [s * .088 * big, -.012 * big, 0], [.0085, .0085, .0085], { tint: c[3], n: 10, m: 8 })
    if (spikes) for (const a of [-.7, 0, .7]) S.tube('metal', [[s * .062 * big, .05 * big, a * .06], [s * .118 * big, .108 * big, a * .098]], [.013, .0008], { tint: c[3], n: 9 })
  })
}
// 水手領：前面沿 V 領收到蝴蝶結，後面是一片方形披肩。
function sailorCollar(P, tint, line) {
  const long = t => lerp(.052, .118 / max(.62, abs(cos(PI - t))), ease(t, 1.3, 2.35))
  lapels(P, { tint, width: .056, collar: false })
  both(s => {
    P.on('collar').sheet('cloth', 36, 10, (u, v) => { const t = lerp(.86, PI, u); return [s * t, lerp(-.004, long(t), v), .0082 + .0022 * sin(PI * v), 1 - .08 * v] }, { tint })
    for (const k of [.012, .021]) P.on('collar').sheet('cloth', 36, 1, (u, v) => { const t = lerp(.9, PI, u); return [s * t, long(t) - k - .0034 * v, .0098] }, { tint: line })
  })
  const { d } = P.mouth
  bow(P.on('torso'), surface('f', 0, .592 - d - .006, .03), .055, '#d63c3a')
}
function qipaoTop(P, o = {}) {
  const { c } = P, lift = bodice(P, { neck: 'high', loose: .01, waist: .005, fold: .4, ...o })
  sleeves(P, .34, { loose: .013, fold: .4, cuff: c[3], cuffLen: .05 })
  const S = P.on('torso')
  stand(P, .038, '#fff', { bucket: 'main', gap: .07, ease: .003, edge: c[3] })
  const line = steps(0, 1, 12).map(v => surface('f', v < .3 ? lerp(0, .3, v / .3) : lerp(.3, 1.45, (v - .3) / .7), lerp(.585, .37, v ** 1.2), lift(.5) + .004))
  S.tube('cloth', line, .0042, { tint: c[3], n: 6, steps: 30 })
  for (const i of [1, 5, 9]) { const p = line[i]; S.ball('metal', p, .0085, { tint: c[3], n: 8, m: 6 }); both(s => S.ring('cloth', [p[0] + s * .017, p[1], p[2] + .001], .0085, .0026, { tint: c[3], rot: [PI / 2, 0, 0], n: 12, m: 5 })) }
}
function idolTop(P) {
  const { c, g } = P, S = P.on('torso'), lift = bodice(P, { neck: 'v', loose: .014, waist: .005, hem: .06 })
  lapels(P, { tint: W, width: .06 })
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
    if (P.covered) return
    P.on('hips').tube('cloth', steps(0, 1, 5).map(v => surface(P.g, s * lerp(.5, 1.2, v), lerp(.05, .005, v ** .6), .015)), .0018, { tint: stitch, n: 4 })
    panel(P.on('hips'), 'main', P.g, { a: [s * 2.35, s * 2.95], y: [.02, -.06], lift: .014, nu: 5, nv: 4 })
  })
}
// 橫切面之間補上中間的幾層，貼在真人身上時才跟得上肌肉的弧度。
const dense = (rows, step = .03) => rows.flatMap((r, i) => { const q = rows[i + 1]; if (!q) return [r]; const n = Math.ceil(abs(r[0] - q[0]) / step); return Array.from({ length: n }, (_, k) => r.map((v, c) => lerp(v, q[c], k / n))) })
function greaves(P) {
  // 褲子越寬，甲片就要離腿越遠。
  const { c, g } = P, pad = max(0, (P.layers.leg?.old(1.1) ?? .008) - .008)
  both(s => {
    const S = P.on('shin', s), T1 = P.on('thigh', s)
    S.loft('main', dense([[-.03, .068, .068, .004], [-.07, .073, .077, .002], [-.2, .07, .077, -.004], [-.34, .053, .061, .003], [-.385, .056, .066, .008], [-.39, .046, .054, .006]]).map(([y, x, d, z]) => [y, x + pad * ease(-y, .32, .2), d + pad * ease(-y, .32, .2), z]), { n: 28, warp: (p, a) => { p[2] += .009 * max(0, cos(a)) ** 6; return 1 } })
    for (const y of [-.07, -.34]) S.ring('metal', [0, y, .004], y < -.2 ? .056 : .072, .0045, { tint: c[3], n: 26, m: 6, sy: 1.08 })
    // 膝甲：中間鼓起、邊緣貼著褲管的弧形甲片。
    S.sheet('main', 20, 10, (u, v) => { const a = lerp(-1.25, 1.25, u), y = lerp(.056, -.05, v), t = -y / BONE.shin, dome = ((1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2)) ** .5, r = legAt(g, 1 + t) + pad + .019 + .021 * dome, [deep, z] = legDepth(1, max(0, t)); return [r * sin(a), y * (1 - .16 * (2 * u - 1) ** 2), r * deep * cos(a) + z, .78 + .22 * dome] })
    S.ball('metal', [0, .004, legAt(g, 1) + pad + .043], [.016, .016, .009], { tint: c[3] })
    T1.sheet('main', 14, 8, (u, v) => { const a = lerp(-1.5, 1.5, u), t = lerp(.24, .74, v), r = legAt(g, t) + pad + .018 + .004 * cos(a * 2), [deep, z] = legDepth(0, t); return [r * sin(a), -t * BONE.thigh, r * (deep + .03) * cos(a) + z * .5] })
  })
}
function tassets(P) {
  const { c, g } = P, S = P.on('hips')
  beltAt(P, .068, .03, c[1], c[3], .044, 'hips', 'metal')
  for (const a of [-1.05, -.36, .36, 1.05, 2.1, -2.1, PI]) S.sheet('main', 5, 5, (u, v) => { const k = a + (u - .5) * .6 * (1 - .2 * v), p = surface(g, k, max(-.09, .05 - .14 * v), .028 + .056 * v); p[1] = .05 - .15 * v * (1 - .25 * (2 * u - 1) ** 2); return p })
}

// ---------- 襪子 ----------

const round96 = a => Math.round((a + PI) / TAU * 96)
function sock(P, top, { loose = .005, bucket = 'main', tint = '#fff', cuff, rings = [], foot = true, bulk } = {}) {
  // 褲管蓋住的部分不畫，厚襪口才不會從褲子外面穿出來；穿靴子時只畫到靴筒。
  const { g } = P, under = (P.under ?? 0) - .08, end = P.boots ? min(1, P.boots - .96) : 1
  if (under > top) { top = min(1.9, under); cuff = undefined; bulk = undefined; rings = rings.filter(([t]) => t > under + .08) }
  P.flush()
  const fat = t => loose + (bulk?.(t) ?? 0), layer = P.layers.leg = limbLayer(P.fit, 'leg', { lift: fat, slope: 9 }), low = end < 1 ? 1 + end : foot ? 3 : 1.97
  P.cuts.push({ part: 'sock', layer, bucket, tint, fold: 0, lift: fat, floor: P.closed ? .05 : 0, edges: { top: t => (t - top) * .44, end: t => (low - t) * .44 }, piping: cuff && top < 1 ? { top: { tint: cuff, w: .009, h: .0025 } } : {}, top, end: low })
  both(s => {
    const S = P.on('shin', s), from = max(0, top - 1)
    if (from >= end - .02) return
    if (cuff && top >= 1) {
      const y = -from * BONE.shin, r = legAt(g, top) + loose, z = legDepth(1, from)[1]
      S.loft('cloth', [[y + .0015, r - .002, r - .002, z], [y, r + .0008, r + .0008, z], [y - .002, r + .0016, r + .0016, z], [y - .026, r + .0014, r + .0014, z], [y - .027, r, r, z]], { n: 96, tint: cuff, warp: (p, a) => .86 + .14 * (round96(a) % 2) })
    }
  })
  for (const [t, h, color] of rings) if (t + h < 1 + end) strip(P, 'sock', t, t + h, color)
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

// 鞋楦照真腳量的：鞋底輪廓 [前後, 內側, 外側]，鞋尖偏向大拇趾，腳弓往內縮。
const PLAN = [[-.0695, -.004, .004], [-.0665, -.0145, .0145], [-.058, -.0245, .025], [-.0486, -.0295, .0305], [-.0234, -.033, .037], [.0017, -.0345, .0405], [.0268, -.0355, .046], [.052, -.039, .0515], [.0771, -.047, .0555], [.1022, -.0525, .0545], [.1273, -.052, .0485], [.147, -.0475, .036], [.161, -.039, .019], [.169, -.0275, .004], [.1725, -.0165, -.009]]
// 鞋面在每個高度最前面到哪裡、收窄多少：前掌低，往腳背斜上去。
const RISE = [[-.062, .1725, 1], [-.05, .1705, .998], [-.04, .1615, .985], [-.03, .142, .96], [-.02, .117, .925], [-.01, .0965, .885], [0, .0815, .84], [.01, .071, .8], [.02, .063, .765], [.03, .057, .74], [.045, .051, .72]]
const HUB = .045, RIM = 128
const OUTLINE = (() => { // 從腳掌中心看出去，每個角度的輪廓有多遠
  const poly = [...PLAN.map(([z, m]) => [m, z]), ...PLAN.map(([z, , l]) => [l, z]).reverse()], out = Array.from({ length: RIM }, (_, i) => {
    const dx = sin(TAU * i / RIM), dz = cos(TAU * i / RIM)
    let r = 0
    for (let e = 0; e < poly.length; e++) { const [x0, z0] = poly[e], [x1, z1] = poly[(e + 1) % poly.length], ex = x1 - x0, ez = z1 - z0, det = dx * ez - dz * ex; if (abs(det) < 1e-9) continue; const d = (x0 * ez - (z0 - HUB) * ex) / det, t = (x0 * dz - (z0 - HUB) * dx) / det; if (d > r && t >= -1e-6 && t <= 1 + 1e-6) r = d }
    return r
  })
  return out.map((v, i) => (v * 2 + out[(i + 1) % RIM] + out[(i + RIM - 1) % RIM]) / 4)
})()
let foot = 1 // 正在做哪一腳：1 左、-1 右
function shell(k, a, y) { // 鞋面上的一點：a 是從上面看的角度，0 是鞋尖、正的往外側
  const u = ((a * foot / TAU % 1 + 1) % 1) * RIM, i = Math.floor(u) % RIM, r = lerp(OUTLINE[i], OUTLINE[(i + 1) % RIM], u - Math.floor(u)), x = r * sin(a * foot), z = HUB + r * cos(a)
  let j = 1
  while (j < RISE.length - 1 && y > RISE[j][0]) j++
  const p = RISE[j - 1], q = RISE[j], t = clamp((y - p[0]) / (q[0] - p[0])), far = lerp(p[1], q[1], t), w = lerp(p[2], q[2], t), A = -.02, zz = z > A ? A + (z - A) * (far - A) / (.1725 - A) : A + (z - A) * (1 - .07 * ease(y, -.045, .03)), X = x * w * foot
  return [X * k, y + toeSpring(zz * k, y, k), zz * k]
}
function lastAt(k, a, y, lift = 0) {
  const p = shell(k, a, y)
  if (!lift) return p
  const q = shell(k, a + .03, y), r = shell(k, a, y + .003), u = q.map((v, i) => v - p[i]), v = r.map((w, i) => w - p[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, out = n[0] * p[0] + n[2] * (p[2] - .045 * k) + n[1] * .02 < 0 ? -1 : 1
  return p.map((w, i) => w + n[i] / l * out * lift)
}
// 鞋口高低：front 腳背、side 腳踝兩側、heel 後跟。
const mouth = ({ front, side, heel }) => a => side + (front - side) * ease(cos(a), .32, .86) + (heel - side) * ease(-cos(a), .5, 1)
const LOW_TOP = { front: .016, side: -.012, heel: .014 }
function upper(S, k, { bucket = 'main', tint = '#fff', top = LOW_TOP, wide = 0, pad, low = -.06 } = {}) {
  const edge = mouth(top)
  S.sheet(bucket, 44, 10, (u, v) => { const a = -PI + TAU * u, y = lerp(edge(a), low, v ** .86), p = lastAt(k, a, y, wide - .0035 * (1 - ease(v, 0, .05))); return [...p, .97 - .1 * ease(v, .9, 1) - .04 * abs(sin(a)) ** 6] }, { tint, wrap: true, uv: (u, v) => [(u - .5) * .66, -v * .09] })
  // 裡面深色的內襯，從鞋口往下折。
  S.sheet('cloth', 32, 2, (u, v) => { const a = PI - TAU * u, y = edge(a) - .022 * v; return [...lastAt(k, a, y, wide - .0036 - .003 * v), .7 - .35 * v] }, { tint: pad ?? '#6d6a72', wrap: true })
  if (pad) S.tube('cloth', steps(.62, TAU - .62, 28).map(a => lastAt(k, a, edge(a) - .0015, wide - .0012)), .0042, { tint: pad, n: 6, steps: 36, flat: .8, up: [0, 1, 0] })
}
function sole(S, k, tint, { h = .022, bucket = 'cloth', wide = .0035, y = -.0585, base, heel = 0 } = {}) {
  // 側牆微微往外鼓，上下各收一點圓角；鞋跟可以墊高。
  const wall = [[0, -.0016, .94], [.06, .0002, 1], [.35, .0012, 1], [.7, .001, .98], [.93, .0002, .94], [1, -.0022, .82]], at = (a, t, out) => { const p = shell(k, a, -.06), q = lastAt(k, a, -.06, wide + out), low = y - h - heel * ease(-p[2], -.03 * k, .02 * k); return [q[0], lerp(y, low, t) + toeSpring(q[2], -1, k) * lerp(1, .82, t), q[2]] }
  S.sheet(bucket, 44, wall.length - 1, (u, v, i, j) => { const a = -PI + TAU * u, [t, out, ao] = wall[j]; return [...at(a, t, out), ao] }, { tint, wrap: true, uv: (u, v) => [u * .7, v * .03] })
  if (base) S.sheet('cloth', 44, 1, (u, v) => { const a = -PI + TAU * u; return [...at(a, .8 + .2 * v, .0016), .95] }, { tint: base, wrap: true })
  S.sheet('cloth', 32, 1, (u, v) => { const a = PI - TAU * u, p = at(a, 1, -.0022), c = [-.004 * foot * k, p[1], .05 * k]; return [lerp(p[0], c[0], v), p[1] - .0004, lerp(p[2], c[2], v), .6] }, { tint: base ?? shade(tint, .7), wrap: true })
}
// 橫過腳背的帶子，貼著鞋面走。
const strap = (S, k, bucket, tint, y, w, { reach = 1.5, sag = .03, lift = .0035 } = {}) => S.sheet(bucket, 30, 4, (u, v) => { const a = lerp(-reach, reach, u); return lastAt(k, a, y - sag * (a / reach) ** 2 + (.5 - v) * w, lift + .002 * sin(PI * v)) }, { tint })
// 鞋舌從鞋帶底下伸出來，頂端圓圓厚厚的。
function tongue(S, k, tint, { top = .034, bucket = 'cloth' } = {}) {
  S.sheet(bucket, 10, 8, (u, v) => { const x = 2 * u - 1, y = lerp(top - .007 * x * x, -.024, v), w = lerp(.5, .3, v), q = lastAt(k, x * w, y, .0008 + .0032 * ease(y, .012, .03)); return [...q, .96 - .12 * abs(x) ** 3] }, { tint })
  S.tube(bucket, steps(-1, 1, 9).map(x => lastAt(k, x * .49, top - .007 * x * x, .0012)), .0034, { tint, n: 6, steps: 12, up: [0, 1, 0] })
}
// 鞋帶：兩排鞋眼、一條一條交錯，最上面打結。
function laces(S, k, tint, n = 5, y0 = .014, { knot = true, stay } = {}) {
  const w = i => lerp(.5, .31, i / max(1, n - 1)), y = i => y0 - .0088 * i
  if (stay) both(j => S.sheet('cloth', 4, 10, (u, v) => { const t = v * (n - 1) * 1.12 - .06 * (n - 1); return lastAt(k, j * (w(clamp(t, 0, n - 1)) + lerp(-.05, .17, u)), y(t), .0016 + .0008 * sin(PI * u)) }, { tint: stay }))
  for (let i = 0; i < n; i++) {
    const cross = i % 2 ? .0022 : -.0022
    S.tube('cloth', [-1, -.5, 0, .5, 1].map(x => lastAt(k, x * w(i), y(i) + x * cross, .0034 + .0022 * (1 - x * x))), .0023, { tint, n: 5, flat: .62, steps: 7, up: [0, 1, 0] })
    both(j => S.ball('metal', lastAt(k, j * (w(i) + .035), y(i) + j * cross, .0024), [.0022, .0022, .0014], { tint: '#c9ccd4', n: 6, m: 3 }))
  }
  if (!knot) return
  const c = lastAt(k, 0, y0 + .004, .0065)
  both(j => { S.tube('cloth', [c, [c[0] + j * .011, c[1] + .004, c[2] + .005], [c[0] + j * .02, c[1] - .004, c[2] + .006], [c[0] + j * .012, c[1] - .008, c[2] + .006], c], .0017, { tint, n: 5, steps: 14 }); S.tube('cloth', [c, [c[0] + j * .008, c[1] - .009, c[2] + .009], [c[0] + j * .014, c[1] - .019, c[2] + .012]], .0015, { tint, n: 5 }) })
  S.ball('cloth', c, [.0035, .003, .003], { tint, n: 8, m: 6 })
}
const patch = (S, k, tint, a0, a1, y0, y1, lift = .0017, bucket = 'cloth') => S.sheet(bucket, 16, 4, (u, v) => { const a = lerp(a0, a1, u), top = typeof y0 === 'function' ? y0(a) : y0; return [...lastAt(k, a, lerp(top, y1, v), lift * sin(PI * clamp(.12 + .76 * u)) ** .25), .98] }, { tint, uv: (u, v) => [u * .1, v * .04] })
const toe = (S, k, tint) => patch(S, k, tint, -.98, .98, a => -.034 - .012 * (a / .98) ** 2, -.0605, .002, 'gloss')
const counter = (S, k, tint, top = LOW_TOP) => { const edge = mouth(top); patch(S, k, tint, PI - .82, PI + .82, a => edge(a) - .004 - .02 * ease(abs(a - PI), .35, .82), -.0605, .0019) }
const flank = (S, k, tint) => both(j => S.sheet('cloth', 12, 3, (u, v) => { const t = clamp(u), a = j * lerp(2.35, .78, t), y = lerp(-.002, -.034, t ** .7) - .012 * sin(PI * t), w = lerp(.004, .013, sin(PI * clamp(t * .86 + .02)) ** .8); return lastAt(k, a, y + (.5 - v) * w, .0016) }, { tint }))
const SHIN = -BONE.shin
// 靴筒掛在小腿上，跑步時才會跟著腳踝彎。
// 小腿穿了護甲時，靴筒收在護甲裡，不另外畫。
function shaft(P, s, rows, { bucket = 'main', tint = '#fff', n = 24 } = {}) { const S = P.armored ? new Shape() : P.on('shin', s); S.loft(bucket, rows.map(([y, r, rz = r + .002]) => [SHIN + y, r, rz, -.002]), { n, tint }); return S }
const shinLaces = (S, r, tint, n, y0) => { for (let i = 0; i < n; i++) { const y = SHIN + y0 - i * .0165, d = i % 2 ? .003 : -.003; S.tube('cloth', [[-.03, y - .003 + d, r * .82], [0, y + .003, r + .004], [.03, y - .003 - d, r * .82]], .0033, { tint, n: 5 }) } }
const shoe = fn => P => both(s => { foot = s; fn(P.on('foot', s), P.g === 'f' ? .92 : 1.04, P.c, P, s) })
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
// 腳看得到的鞋款；其他鞋子裡的腳和襪子不畫。
export const OPEN_SHOES = ['sandal', 'geta', 'flats', 'maryjane', 'glass']
const HIGH = { front: .046, side: .034, heel: .044 }
const SHOES = {
  sneaker: shoe((S, k, c) => { upper(S, k, { pad: c[4] === c[0] ? shade(c[0], .82) : c[4] }); tongue(S, k, shade(c[0], .94)); toe(S, k, shade(W, .97)); counter(S, k, c[4] === c[0] ? shade(c[0], .84) : c[4]); sole(S, k, W, { base: shade(c[4], .8), heel: .004 }); laces(S, k, lace(c), 5, .014, { stay: shade(c[0], .9) }); flank(S, k, c[4] === c[0] ? c[3] : c[4]) }),
  hightop: shoe((S, k, c, P, s) => { upper(S, k, { top: HIGH }); toe(S, k, W); counter(S, k, c[4] === c[0] ? shade(c[0], .82) : c[4]); sole(S, k, W, { h: .024, base: shade(c[1], .8), heel: .004 }); laces(S, k, lace(c), 6, .026, { stay: shade(c[0], .86), knot: false }); flank(S, k, c[4] === W ? '#d63c3a' : c[4]); const r = .046 * k, L = shaft(P, s, [[.098, r - .003], [.108, r + .003], [.09, r + .002], [.05, r + .001], [.01, r + .002]]); shinLaces(L, r + .002, lace(c), 4, .094); shaft(P, s, [[.109, r + .001], [.112, r + .005], [.1, r + .0065], [.094, r + .003]], { bucket: 'cloth', tint: c[4] === W ? shade(c[0], .8) : c[4] }); both(j => { L.at(j * (r + .003), SHIN + .058, -.004, 0, j * PI / 2, 0); L.prism('cloth', circlePath(.0165, 18), .003, { tint: W }); L.prism('cloth', starPath(.0118), .006, { tint: c[4] === W ? '#d63c3a' : c[4] }); L.free() }) }),
  cleats: shoe((S, k, c) => { upper(S, k, { pad: shade(c[0], .8) }); tongue(S, k, shade(c[0], .9)); counter(S, k, c[3]); sole(S, k, shade(c[1], .7), { h: .009, y: -.0605, bucket: 'gloss', wide: .001 }); laces(S, k, c[3], 5); flank(S, k, c[3]); for (const [x, z] of [[-.024, -.045], [.024, -.045], [-.026, -.012], [.03, -.012], [-.038, .085], [.043, .08], [-.04, .125], [.03, .128], [-.018, .155]]) S.tube('metal', [[x * foot * k, -.069, z * k], [x * foot * k, -.083, z * k]], [.0085, .0035], { tint: '#cfd4dc', n: 8 }) }),
  slipon: shoe((S, k, c) => { const top = { front: .004, side: -.008, heel: .01 }; upper(S, k, { top, pad: shade(c[0], .84) }); counter(S, k, shade(c[0], .9), top); sole(S, k, W, { h: .023, base: c[1] }); both(j => patch(S, k, c[1], j * .98, j * 1.5, mouth(top), -.034, .0012)) }),
  boots: shoe((S, k, c, P, s) => { upper(S, k, { top: HIGH, wide: .003 }); patch(S, k, shade(c[0], .86), -.9, .9, a => -.024 - .014 * (a / .9) ** 2, -.0605, .005); counter(S, k, shade(c[0], .86), HIGH); sole(S, k, shade(c[1], .55), { h: .026, wide: .008, base: '#26222b', heel: .008 }); laces(S, k, c[3], 6, .024, { stay: shade(c[0], .8), knot: false }); const r = .053 * k, L = shaft(P, s, [[.13, r], [.08, r - .001], [.03, r + .001], [.004, r + .003]]); shinLaces(L, r + .001, c[3], 5, .112); shaft(P, s, [[.142, r - .002], [.138, r + .0065], [.118, r + .0065], [.114, r + .001]], { bucket: 'cloth', tint: shade(c[0], .72) }) }),
  loafer: shoe((S, k, c) => { const top = { front: -.012, side: -.012, heel: .006 }; upper(S, k, { top, low: -.071 }); sole(S, k, shade(c[1], .5), { h: .012, y: -.07, wide: .003, base: '#2a2320', heel: .009 }); patch(S, k, c[0], -.62, .62, a => -.015 - .004 * (a / .62) ** 2, -.044, .0026, 'main2'); strap(S, k, 'main2', '#d8d8d8', -.022, .017, { reach: 1.12, sag: .014, lift: .0042 }); S.box('metal', lastAt(k, 0, -.022, .009), [.03, .01, .005], { tint: GOLD, rot: [-.9, 0, 0] }) }),
  sandal: shoe((S, k, c) => { const t = c[4] === c[0] ? '#33303b' : c[4]; sole(S, k, t, { y: -.066, h: .029, wide: .002, base: shade(t, .7) }); S.sheet('cloth', 40, 4, (u, v) => { const a = PI - TAU * u, p = shell(k, a, -.06), c0 = [-.004 * foot * k, 0, .05 * k]; return [lerp(p[0], c0[0], v), -.0665 + toeSpring(p[2] * (1 - v), -1, k), lerp(p[2], c0[2], v), .96] }, { tint: shade(t, 1.25), wrap: true }); strap(S, k, 'main2', '#fff', -.036, .032, { sag: .016, reach: 1.32 }); strap(S, k, 'main2', '#fff', .006, .022, { sag: .05, reach: 1.7 }); S.sheet('main2', 26, 3, (u, v) => lastAt(k, lerp(1.45, TAU - 1.45, u), .012 - v * .018, .0045)) }),
  geta: shoe((S, k, c) => { S.box('main', [-.004 * foot * k, -.084, .0515 * k], [.108 * k, .017, .262 * k], { bevel: .004 }); for (const z of [0, .098]) S.box('main', [-.004 * foot * k, -.104, z * k], [.1 * k, .026, .026], { bevel: .003 }); both(j => S.tube('cloth', [lastAt(k, -.16 * foot, -.052, .004), lastAt(k, j * .42, -.024, .004), lastAt(k, j * 1.1, -.03, .004), lastAt(k, j * 1.5, -.058, .003)], .0068, { tint: '#d63c3a', n: 9, steps: 18 })) }),
  rocket: shoe((S, k, c, P, s) => { upper(S, k, { top: HIGH, wide: .005 }); toe(S, k, c[3]); counter(S, k, c[3], HIGH); sole(S, k, '#50525e', { h: .028, wide: .009, bucket: 'metal' }); const r = .055 * k; shaft(P, s, [[.132, r - .004], [.146, r + .003], [.08, r], [.03, r + .002], [.004, r + .004]]); for (const y of [.112, .058]) shaft(P, s, [[y + .012, r + .001], [y + .008, r + .008], [y - .008, r + .008], [y - .012, r + .001]], { bucket: 'metal', tint: c[3] }); both(j => { S.tube('metal', [[j * .062 * k, .05, -.03], [j * .068 * k, -.02, -.034], [j * .068 * k, -.05, -.036]], [.014, .02, .024], { tint: '#8b909c', n: 10 }); P.flames.push([s, [j * .068 * k, -.055, -.036], .02]) }); P.flames.push([s, [0, -.085, .02], .026]) }),
  winged: shoe((S, k, c, P, s) => { upper(S, k, { top: HIGH }); toe(S, k, c[2]); counter(S, k, c[3], HIGH); sole(S, k, W, { base: c[3], heel: .004 }); laces(S, k, c[3], 6, .026, { stay: shade(c[0], .9), knot: false }); const r = .0455 * k; shaft(P, s, [[.07, r - .003], [.078, r + .003], [.05, r + .002], [.01, r + .002]]); both(j => wing(S, lastAt(k, j * 2.05, .006), j, .13, W)) }),
  maryjane: shoe((S, k, c) => { const top = { front: -.036, side: -.018, heel: .004 }; upper(S, k, { top, low: -.07 }); sole(S, k, shade(c[1], .6), { h: .014, y: -.069, base: '#2a2320' }); strap(S, k, 'main2', '#fff', .0, .014, { sag: .024, reach: 1.62, lift: .004 }); S.ball('metal', lastAt(k, 1.15 * foot, -.012, .008), .0075, { tint: GOLD, n: 10, m: 8 }) }),
  flats: shoe((S, k, c) => { upper(S, k, { top: { front: -.041, side: -.03, heel: -.004 }, low: -.075 }); sole(S, k, shade(c[1], .85), { h: .009, y: -.074, wide: .0012, base: shade(c[1], .5) }); bow(S, lastAt(k, 0, -.042, .005), .018, c[3] === '#ffffff' ? c[4] : c[3], { rot: [-.9, 0, 0], tails: false }) }),
  platform: shoe((S, k, c) => { upper(S, k, { pad: shade(c[0], .84) }); tongue(S, k, shade(c[0], .94)); toe(S, k, W); sole(S, k, c[3] === INK ? W : c[3], { h: .044, wide: .004, base: shade(c[1], .8) }); laces(S, k, W, 5, .014, { stay: shade(c[0], .9) }) }),
  longboots: shoe((S, k, c, P, s) => { upper(S, k, { top: HIGH }); sole(S, k, shade(c[1], .5), { h: .024, y: -.0595, base: '#201c22' }); const L = P.on('shin', s); L.loft('main', [...limbRows('leg', P.g, 1, .1, 1, t => .012 + .006 * ease(t, .7, 1), 12), [SHIN - .012, .046]], { n: 28 }); const z = legDepth(1, .12)[1], r = legAt(P.g, 1.12); L.loft('cloth', [[-.1 * BONE.shin + .004, r + .008, r + .008, z], [-.1 * BONE.shin, r + .015, r + .015, z], [-.1 * BONE.shin - .03, r + .015, r + .015, z], [-.1 * BONE.shin - .034, r + .012, r + .012, z]], { n: 28, tint: c[3] }) }),
  rollers: shoe((S, k, c, P, s) => { upper(S, k, { top: HIGH }); sole(S, k, W, { h: .012 }); S.box('metal', [-.003 * foot * k, -.08, .0515 * k], [.066, .012, .2 * k], { tint: '#cfd4dc' }); const t = c[3] === '#ffffff' ? c[4] : c[3], r = .046 * k; laces(S, k, t, 6, .026, { stay: shade(c[0], .9), knot: false }); shinLaces(shaft(P, s, [[.098, r - .004], [.11, r + .0025], [.03, r + .002], [.006, r + .003]]), r + .001, t, 4, .094); for (const z of [-.028, .115]) both(j => S.ring('gloss', [j * .031, -.093, z * k], .013, .0095, { tint: c[4] === '#ffffff' ? '#ff5f9e' : c[4], rot: [0, 0, PI / 2], n: 18, m: 8 })) }),
  glass: shoe((S, k, c) => { upper(S, k, { top: { front: -.04, side: -.028, heel: 0 }, low: -.075 }); sole(S, k, c[2], { h: .009, y: -.074, wide: .0012, bucket: 'gloss' }); S.tube('main', [[0, -.05, -.05 * k], [0, -.083, -.06 * k]], [.017, .008], { n: 10 }); S.at(...lastAt(k, 0, -.04, .006), -.9); S.prism('metal', starPath(.019), .01, { tint: c[3], bevel: .003 }); S.free() }),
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
// 和服式交領：兩片領子從後頸繞過來，在胸前交叉，左邊壓在上面。
const crossed = (P, tint, lift, line = W) => {
  const top = P.g === 'f' ? .592 : .598
  for (const [s, k] of [[-1, 0], [1, .0032]]) for (const [w0, w1, color, h] of [[-.007, .002, line, .002], [0, .038, tint, .0034]]) {
    P.on('front').sheet('cloth', 5, 26, (u, v) => { const y = lerp(top - .038, .17, v), x = lerp(.062, -.078, ease(v, 0, 1) * .35 + v * .65), n = lerp(w0, w1, u); return [s * (x + n * .94), y + n * .34, h + k + .0016 * sin(PI * u)] }, { tint: color })
    P.on('collar').sheet('cloth', 26, 5, (u, v) => { const t = lerp(.86, PI, u); return [s * t, lerp(w0, w1 * .8, v) - .006, .0075 + h + k * (1 - u) + .0016 * sin(PI * v)] }, { tint: color })
  }
}
const SETS = {
  pro(P) { const { c } = P; TOPS.jersey(P); trousers(P, 1.34, { loose: .02, taper: .006, belt: INK, gather: true, stripe: { tint: c[3], w: .12 }, cuff: { tint: shade(c[0], .86), h: .06 } }) },
  ninja(P) {
    const { c } = P, lift = bodice(P, { neck: 'v', loose: .02, hem: -.09, flare: .012 })
    crossed(P, shade(c[0], .72), lift(.4), c[4] === c[0] ? '#8d93a3' : c[4]); sleeves(P, 1.5, { loose: .026 })
    wrap(P, 'arm', 1.42, 1.97, '#d9dce4', { lift: .0035, bands: .085 })
    trousers(P, 1.5, { loose: .03, taper: .014 }); wrap(P, 'leg', 1.42, 1.97, '#d9dce4', { lift: .006, bands: .06 }); beltAt(P, .07, lift(.07) + .004, c[4] === c[0] ? '#c0392b' : c[4], null, .05, 'torso', 'cloth')
    const K = P.on('torso'); for (const k of [0, 1]) K.tube('cloth', [[-.07, .07, .15], [-.085 - k * .022, -.01, .162], [-.095 - k * .03, -.1, .16]], [.012, .017, .019], { tint: c[4] === c[0] ? '#c0392b' : c[4], flat: .2, n: 9 })
    P.mask = 'ninja'
  },
  pirate(P) {
    const { c } = P; bodice(P, { bucket: 'cloth', tint: '#f7f0df', neck: 'v', loose: .012 })
    const lift = bodice(P, { loose: .026, hem: .06, top: { w: .1, d: .52, b: .008, p: 1.05 } }); lapels(P, { tint: c[3], width: .062 })
    skirt(P, { top: .1, len: .56, r: .1, open: .62, wave: 6, depth: .012 }); sleeves(P, 1.86, { loose: .024, bell: .02, cuff: c[3], cuffLen: .2 })
    const S = P.on('torso'); for (let i = 0; i < 4; i++) S.ball('cloth', surface('m', 0, .53 - i * .042, .022), [.036 - i * .005, .02, .016], { tint: W, warp: a => 1 + .12 * sin(a * 9) })
    both(s => buttons(P, s * .74, steps(.4, .12, 4), lift(.3) + .006, c[3], .011, 'metal')); trousers(P, 1.7, { bucket: 'cloth', tint: '#ece1c6', loose: .02 }); beltAt(P, .075, .031, '#3a2418', c[3], .052, 'torso')
    S.ball('gloss', [0, .077, .176], [.017, .018, .008], { tint: W }); both(s => S.ball('gloss', [s * .006, .079, .183], [.004, .005, .003], { tint: INK }))
  },
  detective(P) {
    const { c } = P, lift = bodice(P, { over: .008, neck: 'deep', loose: .028, hem: .04, fold: .8 }); inner(P, W, { tie: '#6b2f3a' }); lapels(P, { tint: shade(c[0], .9), width: .1, notch: .056, rise: .026 })
    skirt(P, { top: .08, len: .5, r: .1, wave: 5, depth: .008 }); sleeves(P, 1.96, { loose: .026, trim: [[.16, .05, shade(c[0], .74)]] }); beltAt(P, .1, lift(.1) + .006, shade(c[0], .7), GOLD, .042, 'torso', 'cloth')
    both(s => { buttons(P, s * .3, [.22, .16], lift(.2) + .007, c[3] === W ? INK : c[3], .012); const U = P.on('upper', s); U.tube('cloth', [[-s * .05, .066, 0], [s * .01, .07, 0], [s * .062, .045, 0], [s * .084, .002, 0]], .021, { tint: shade(c[0], .74), flat: .24, n: 8, steps: 12, up: [0, 0, 1] }) }); trousers(P, 1.94, { bucket: 'cloth', tint: '#3b3a45', loose: .015, crease: 1 })
  },
  astro(P) {
    const { c } = P, puffy = { loose: .036, fold: 1.6 }; bodice(P, { ...puffy, neck: 'high' }); sleeves(P, 1.94, { loose: .032, fold: 1.8, trim: [[.1, .06, '#4d9bff']] }); trousers(P, 1.9, { loose: .034, fold: 1.8, belt: '#4d5464', buckle: '#cfd4dc', cuff: { tint: '#4d9bff', h: .06 } })
    const S = P.on('torso'); around(P, 'metal', Array.from({ length: 11 }, (_, i) => { const a = TAU * i / 10; return [.004 + .014 * cos(a), .022 + .014 * sin(a)] }), { tint: '#c9ced8' }); boxy(P, surface('m', 0, .36, .05), [.13, .085, .022], '#e7eaf0'); for (const [x, y, t] of [[-.04, .378, '#ff5a5a'], [-.012, .378, '#ffd23f'], [.016, .378, '#4dd98a']]) S.ball('glow', [x, y, .2], .0075, { tint: t, n: 8, m: 6 }); S.box('glow', [.035, .345, .197], [.04, .02, .004], { tint: '#7fd8ff' })
    for (const [part, t] of [['arm', .5], ['arm', 1.06], ['leg', 1.02]]) strip(P, part, t, t + (part === 'arm' ? .085 : .055), '#aeb5c2', { bucket: 'metal', extra: .0055 }); S.box('gloss', [0, .33, -.2], [.26, .32, .1], { tint: '#e2e6ee', bevel: .025 }); print(P, lettering('MAO', { fill: '#2b4a8b', line: W, size: .6 }), { a: [.42, .9], y: [.48, .44], lift: .05, h: 128 })
  },
  rocker(P) {
    const { c } = P; biker(P, { shirt: '#26242d' }); sleeves(P, 2, { loose: .018, cuff: shade(c[0], .7) }); trousers(P, 1.95, { bucket: 'gloss', tint: '#24232b', loose: .007, fold: .7, belt: '#1a1920', buckle: '#d9dde4' })
    both(s => { const U = P.on('upper', s); for (const a of [-.9, -.3, .3, .9]) for (const r of [.055, .035]) U.tube('metal', [[s * (.06 - abs(a) * .012), .055 - (r < .05 ? .03 : 0) + .01, a * .05], [s * (.088 - abs(a) * .012), .078 - (r < .05 ? .035 : 0), a * .062]], [.0075, .001], { tint: '#dfe3ea', n: 6 }); P.on('hips').tube('metal', [surface('m', s * .4, .05, .02), [s * .15, -.05, .13], surface('m', s * 1.4, .03, .02)], .0045, { tint: '#d9dde4', n: 6 }) })
  },
  panda(P) { furry(P, { bucket: 'main' }, { bucket: 'cloth', tint: '#2c2a33' }); panel(P.on('torso'), 'cloth', 'm', { a: [v => -.95 * sin(PI * clamp(v, .06, .94)) ** .6, v => .95 * sin(PI * clamp(v, .06, .94)) ** .6], y: [.42, .09], lift: v => .064 - .026 * v ** 6, tint: W, nu: 14, nv: 14 }); ears(P, '#2c2a33', '#4a4654', true); P.on('hips').ball('cloth', [0, -.03, -.17], .04, { tint: '#2c2a33' }) },
  prince(P) {
    const { c } = P, gold = GOLD, lift = bodice(P, { neck: 'high', loose: .018, fold: .5, hem: -.06, waist: .003 }); sleeves(P, 1.95, { loose: .015, fold: .6, cuff: c[4] === c[0] ? c[1] : c[4], cuffLen: .14, trim: [[.15, .018, gold]] }); trousers(P, 1.94, { bucket: 'cloth', tint: c[0] === W || c[0] === '#f6f5f1' ? '#e9e6dc' : W, loose: .009, stripe: { tint: gold, w: .16 } })
    stand(P, .036, '#fff', { bucket: 'main', gap: .05, edge: gold }); epaulettes(P, gold)
    both(s => { buttons(P, s * .24, steps(.47, .04, 5), lift(.3) + .005, gold, .0105, 'metal'); P.on('torso').tube('metal', steps(0, 1, 6).map(v => surface('m', s * lerp(.24, .28, v), lerp(.49, .02, v), lift(.3) + .003)), .0028, { tint: gold, n: 5 }) }); for (const y of steps(.47, .04, 5)) P.on('torso').tube('metal', steps(-.22, .22, 6).map(a => surface('m', a, y - .008 * cos(a * 6), lift(y) + .003)), .003, { tint: gold, n: 5 })
    panel(P.on('torso'), 'cloth', 'm', { a: [v => lerp(1.25, -1.35, v), v => lerp(1.72, -.98, v)], y: [.5, .04], lift: lift(.3) + .012, tint: '#c0392b', nu: 5, nv: 16 }); beltAt(P, .05, lift(.05) + .004, '#c0392b', gold, .036, 'torso', 'cloth'); P.capes.push({ tint: c[1], len: .86, wide: .5, bucket: 'main2' })
  },
  samurai(P) {
    const { c } = P; bodice(P, { bucket: 'cloth', tint: '#2a2730', loose: .014, neck: 'v' }); sleeves(P, 1.9, { bucket: 'cloth', tint: '#2a2730', loose: .02 }); const S = P.on('torso')
    for (let i = 0; i < 6; i++) { const y = .47 - i * .066; S.loft('main', [[y + .008, ...grow('m', y, .022)], [y - .004, ...grow('m', y, .036)], [y - .052, ...grow('m', y - .05, .037)], [y - .058, ...grow('m', y - .05, .026)]], { n: 36, warp: (p, a) => .9 + .12 * abs(sin(a * 18)) }); S.ring('cloth', [0, y - .03, 0], torsoAt('m', y - .03)[0] + .039, .0032, { tint: c[3], n: 44, m: 5, sy: (torsoAt('m', y - .03)[1] + .039) / (torsoAt('m', y - .03)[0] + .039) }) }
    both(s => { panel(S, 'cloth', 'm', { a: [s * .62, s * .9], y: [.57, .46], lift: .04, tint: c[3], nu: 3, nv: 6 }); const U = P.on('upper', s); for (let i = 0; i < 5; i++) U.sheet('main', 8, 2, (u, v) => { const a = s * PI / 2 + (u - .5) * 2.5, r = .08 + i * .003 + v * .006; return [r * sin(a), .055 - i * .044 - v * .049, r * 1.1 * cos(a), .92 + .1 * abs(sin(u * 14))] }); U.sheet('main', 10, 5, (u, v) => { const a = s * PI / 2 + (u - .5) * 2.5, b = PI / 2 * v; return [.081 * sin(b) * sin(a), .055 + .022 * cos(b), .089 * sin(b) * cos(a)] }); for (const k of [-1, 1]) U.tube('cloth', [[s * .034, .056, k * .086], [s * .038, -.05, k * .092], [s * .042, -.158, k * .098]], .0045, { tint: c[3], n: 5 }) })
    for (const a of [-1.2, -.4, .4, 1.2, 2.2, -2.2, PI]) for (let i = 0; i < 4; i++) P.on('hips').sheet('main', 5, 2, (u, v) => { const p = surface('m', a + (u - .5) * .8, max(-.02, .07 - i * .04), .03 + i * .0135 + v * .012); p[1] = .07 - i * .052 - v * .056; return [...p, .9 + .12 * abs(sin(u * 11))] }); trousers(P, 1.2, { bucket: 'cloth', tint: '#3a3642', loose: .02, taper: .012 }); greaves(P); beltAt(P, .085, .043, c[3], null, .04, 'torso', 'cloth')
  },
  knight(P) {
    const { c } = P; sleeves(P, 1.9, { bucket: 'metal', tint: '#7f8694', loose: .008, fold: .3 }); breastplate(P); pauldrons(P, { big: 1.08 }); trousers(P, 1.9, { bucket: 'metal', tint: '#7f8694', loose: .008, fold: .3 }); tassets(P); greaves(P)
    wrap(P, 'arm', 1.12, 1.96, '#fff', { bucket: 'main', lift: .0125 }); for (const t of [1.13, 1.9]) strip(P, 'arm', t, t + .045, c[3], { bucket: 'metal', extra: .002 }); const S = P.on('torso'); S.at(...surface('m', 0, .32, .05)); S.box('metal', [0, 0, 0], [.026, .13, .01], { tint: c[3] }); S.box('metal', [0, .024, 0], [.084, .026, .01], { tint: c[3] }); S.free(); P.capes.push({ tint: '#b3202e', len: .92, wide: .52, bucket: 'cloth' })
  },
  emperor(P) {
    const { c } = P, gold = c[3], lift = bodice(P, { neck: 'v', loose: .026, hem: .05, fold: .7 }); crossed(P, gold, lift(.4), c[1]); skirt(P, { top: .09, len: .84, r: .17, wave: 7, depth: .016 }); skirt(P, { top: .09, len: .8, r: .19, wave: 7, depth: .014, open: 2.7, tint: '#ddd' }); trousers(P, 1.9, { bucket: 'cloth', tint: '#3a2a2a', loose: .012 })
    sleeves(P, 1.84, { loose: .028, bell: .09, cuff: gold, cuffLen: .07 }); beltAt(P, .085, lift(.08) + .008, shade(c[1], .8), gold, .062, 'torso'); const S = P.on('torso'); S.ball('gloss', [0, .085, .185], [.022, .026, .01], { tint: '#3fc995' })
    P.on('torso').loft('metal', [[.63, .09, .085, 0], [.6, .115, .1, -.004], [.555, .2, .13, -.01], [.53, .245, .14, -.012], [.524, .24, .132, -.012]], { n: 40, tint: gold, warp: (p, a) => .86 + .16 * abs(sin(a * 13)) }); pauldrons(P, { spikes: true, big: 1.02 })
    const coil = steps(0, 1, 26).map(v => surface('m', 1.15 * sin(v * 7.4), lerp(.5, .13, v), lift(.3) + .012)); S.tube('metal', coil, steps(0, 1, 26).map(v => .0135 * (1 - .75 * v)), { tint: gold, n: 8, steps: 90 }); S.ball('metal', coil[0], [.026, .02, .02], { tint: gold }); both(s => S.tube('metal', [coil[0], [coil[0][0] + s * .018, coil[0][1] + .024, coil[0][2] + .004], [coil[0][0] + s * .03, coil[0][1] + .05, coil[0][2]]], [.006, .001], { tint: gold, n: 6 })); P.capes.push({ tint: c[1], len: .95, wide: .56, bucket: 'main2' })
  },
  cheer(P) { const { c } = P, lift = sleeveless(P, { trim: c[3], loose: .01 }); for (const [y, t] of [[.33, c[3]], [.3, c[4]]]) P.on('torso').sheet('cloth', 34, 1, (u, v) => { const a = lerp(-1.6, 1.6, u); return surface('f', a, y - .1 * (1 - abs(a) / 1.6) - v * .017, lift(.3) + .004) }, { tint: t }); print(P, lettering('GO!', { fill: c[3], line: c[1], size: .6 }), { a: [-.5, .5], y: [.44, .36], lift: lift(.4) + .005 }); safety(P); skirt(P, { len: .24, r: .1, pleats: 18, depth: .022, stripe: c[3] }); wrap(P, 'arm', 1.76, 1.92, c[3], { lift: .0034 }) },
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
  catsuit(P) { furry(P, {}, {}); panel(P.on('torso'), 'cloth', 'f', { a: [v => -.9 * sin(PI * clamp(v, .06, .94)) ** .6, v => .9 * sin(PI * clamp(v, .06, .94)) ** .6], y: [.42, .09], lift: v => .064 - .026 * v ** 6, tint: P.c[2], nu: 14, nv: 14 }); ears(P, P.c[0], '#ff9fbc'); P.tail = true; around(P, 'cloth', [[.012, .006], [.01, .011], [-.004, .011], [-.006, .006]], { tint: '#d63c3a' }); P.on('torso').ball('metal', [0, .565, .1], .017, { tint: GOLD }) },
  idol(P) { idolTop(P); sleeves(P, .46, { loose: .012, puff: .036, cuff: W, cuffLen: .1 }); safety(P); for (const [len, r] of [[.17, .19], [.22, .15]]) skirt(P, { len, r, wave: 20, depth: .024, tint: P.c[2], bucket: 'veil', stiff: 1 }); skirt(P, { len: .22, r: .14, wave: 14, depth: .02 }); skirt(P, { len: .5, r: .17, open: 1.9, wave: 8, depth: .02 }); beltAt(P, .078, .014, W, GOLD, .034, 'torso', 'cloth'); wrap(P, 'arm', 1.66, 3, W, { lift: .0018 }); strip(P, 'arm', 1.66, 1.72, GOLD, { extra: .001 }) },
  magical(P) { const { c } = P, lift = bodice(P, { neck: 'square', loose: .01, waist: .006, collar: W }); sleeves(P, .42, { loose: .011, puff: .046, cuff: W, cuffLen: .1 }); const r = c[4] === '#ffffff' ? '#ff5f9e' : c[4]; bow(P.on('torso'), surface('f', 0, .45, .036), .085, r); P.on('torso').at(...surface('f', 0, .45, .056)); P.on('torso').prism('metal', starPath(.024), .014, { tint: GOLD, bevel: .004 }); P.on('torso').free(); safety(P); skirt(P, { len: .25, r: .19, wave: 12, depth: .03 }); skirt(P, { len: .29, r: .16, wave: 14, depth: .024, tint: W, bucket: 'cloth' }); skirt(P, { len: .72, r: .2, open: 2.35, wave: 5, depth: .03, tint: r, bucket: 'cloth' }); beltAt(P, .08, .014, r, null, .036, 'torso', 'cloth'); bow(P.on('torso'), [0, .1, -.13], .1, r, { rot: [0, PI, 0] }); wrap(P, 'arm', 1.42, 3, W, { lift: .0018 }); strip(P, 'arm', 1.42, 1.49, r, { extra: .0012 }) },
  lolita(P) { const { c } = P, lift = bodice(P, { loose: .011, waist: .006, collar: W }); sleeves(P, .5, { loose: .012, puff: .044, cuff: W, cuffLen: .1 }); frill(P, .55, W, .012); for (const y of [.42, .34, .26]) bow(P.on('torso'), surface('f', 0, y, lift(.3) + .016), .026, c[4] === '#ffffff' ? '#d9536a' : c[4], { tails: false }); safety(P); for (const [top, r, tint] of [[.075, .1, '#fff'], [-.02, .13, '#f1e9f2'], [-.115, .17, '#fff']]) skirt(P, { top, len: .13, r: r - .03, base: top < 0 ? r - .055 : 0, wave: 18, depth: .013, tint }); skirt(P, { top: -.235, len: .035, r: .02, base: .15, wave: 26, depth: .01, tint: W, bucket: 'cloth' }); bow(P.on('torso'), [0, .1, -.13], .1, c[4] === '#ffffff' ? '#d9536a' : c[4], { rot: [0, PI, 0] }) },
  princess(P) { gown(P, { r: .33, neck: 'off' }); const { c } = P; sleeves(P, .5, { from: .1, loose: .012, puff: .046 }); frill(P, .462, c[2]); const S = P.on('torso'); S.at(...surface('f', 0, .4, .034)); S.prism('metal', heartPath(.02), .01, { tint: c[3], bevel: .003 }); S.free(); wrap(P, 'arm', .98, 3, W, { lift: .0016 }) },
  ice(P) { gown(P, { r: .27, neck: 'v', spikes: true }); sleeves(P, 1.9, { loose: .006, bell: .06, bucket: 'veil', tint: P.c[2] }); both(s => { const U = P.on('upper', s); for (let i = 0; i < 5; i++) U.tube('gloss', [[s * .02, .06, (i - 2) * .02], [s * (.075 + .012 * (i % 2)), .14 + .03 * (i % 2 ? 1 : .4), (i - 2) * .04]], [.013, .0008], { tint: P.c[2], n: 5 }) }); P.capes.push({ tint: P.c[2], len: 1, wide: .46, bucket: 'veil' }) },
  bride(P) { gown(P, { r: .35, neck: 'off' }); wrap(P, 'arm', .9, 3, W, { lift: .0016 }); P.veil = true; const S = P.on('torso'); for (let i = -4; i <= 4; i++) S.ball('gloss', surface('f', i * .2, .455 - .01 * cos(i * .4), .018), .0075, { tint: W, n: 8, m: 6 }) },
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
