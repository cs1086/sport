// 捕手護具：面罩、頭盔、護胸和護腿。蹲捕時套在球衣外面，不用另外購買。
import { TAU, lerp, ease, shade, PI, sin, cos, abs, max, min } from './cloth3d.js?v=6'
import { scalp, legAt, legDepth, BONE } from './body3d.js?v=6'
import { surface, both, steps, INK } from './wear3d.js?v=6'

const DARK = '#22252e', STEEL = '#59606e'
// 一塊有厚度的軟墊：中間鼓、四邊收到布面上，墊子之間留一道縫。
const pillow = (S, bucket, tint, box, { nu = 9, nv = 5, base = .011, high = .013 } = {}) => S.sheet(bucket, nu, nv, (u, v) => {
  const a = 2 * u - 1, b = 2 * v - 1, puff = ((1 - a ** 8) * (1 - b ** 6)) ** .5, [x, y] = box(u, v)
  return [x, y, base * (.35 + .65 * puff) + high * puff * (1 - .22 * (a * a + b * b)), .58 + .42 * puff]
}, { tint, uv: (u, v, x, y) => [x, y] })

// 鐵面罩：眼睛前面留一道寬縫，鼻子和下巴前面是鐵條。座標是真人頭部的公尺數，原點在兩眼中間。
function cage(P, c) {
  const S = P.on('skull'), at = (a, y, out = 0) => { const k = 1 - .13 * ((y + .018) / .085) ** 2; return [sin(a) * (.112 + out) * (k * .3 + .7), y, .056 + cos(a) * (.158 + out) * k] }
  const bar = (list, r, tint = STEEL, bucket = 'metal', o = {}) => S.tube(bucket, list.map(([a, y, out]) => at(a, y, out)), r, { tint, n: 7, steps: list.length * 3, up: [0, 1, 0], ...o })
  const rim = steps(-1.3, 1.3, 15), top = a => .062 - .012 * a * a, low = a => -.116 + .034 * a * a
  bar([...rim.map(a => [a, top(a)]), ...[...rim].reverse().map(a => [a, low(a)]), [rim[0], top(rim[0])]], .0046)
  // 橫桿到外框為止，下面幾根比較短。
  for (const y of [.024, -.034, -.058, -.084]) { const end = min(1.28, Math.sqrt((y + .116) / .04)); bar(steps(-end, end, 13).map(a => [a, y - .006 * a * a]), .0034) }
  for (const x of [-.15, .15]) bar(steps(0, 1, 7).map(v => [x * (1 + .3 * v), lerp(top(x), low(x), v)]), .0034)
  // 框內側的護墊：額頭、兩頰和下巴。
  const pad = (list, r) => bar(list.map(([a, y]) => [a, y, -.017]), r, DARK, 'cloth', { flat: .8, n: 9 })
  pad(steps(-1.2, 1.2, 11).map(a => [a, top(a) + .006]), .0125)
  pad(steps(-.62, .62, 7).map(a => [a, low(a) - .001]), .013)
  both(s => pad(steps(0, 1, 6).map(v => [s * lerp(1.16, .74, v), lerp(.034, -.092, v)]), .0115))
  // 固定在頭盔兩側的扣座，和下巴底下的護喉板。
  both(s => { const [x, y, z] = at(s * 1.27, .036, .001); S.ball('gloss', [x, y, z], [.0075, .0165, .0125], { tint: DARK, n: 10, m: 8 }) })
  S.sheet('gloss', 12, 6, (u, v) => { const k = 2 * u - 1, a = .4 * k * (1 - .45 * v ** 3), p = at(a, -.114, .001); return [p[0], p[1] - .038 * v * (1 - .22 * k * k), p[2] - .01 * v * v, 1 - .2 * v] }, { tint: DARK })
}
// 沒有帽簷的捕手頭盔，兩側護住耳朵，後面到後頸。
function shell(P, c) {
  const S = P.on('head'), edge = a => 1.13 + .62 * ease(abs(sin(a)), .34, .92) * (cos(a) > 0 ? 1 : .55) + .5 * ease(-cos(a), .1, .9)
  S.sheet('main', 48, 18, (u, v) => { const a = -PI + TAU * u, q = scalp(a, edge(a) * v, .036 + .003 * ease(v, .8, 1)); return [...q, 1 - .2 * ease(v, .9, 1)] }, { wrap: true, uv: (u, v) => [(u - .5) * .74, .2 - v * .2] })
  S.tube('cloth', steps(-PI, PI, 41).map(a => scalp(a, edge(a) + .01, .035)), .0056, { tint: DARK, n: 7, steps: 82, up: [0, 1, 0] })
  // 頭頂兩道透氣槽和中間的稜線。
  both(s => S.tube('cloth', steps(.34, .98, 7).map(p => scalp(s * .42, p, .0372)), .0062, { tint: INK, flat: .3, n: 7 }))
  S.tube('gloss', steps(.12, 1.06, 8).map(p => scalp(0, p, .0385)), .012, { tint: c[3], flat: .3, n: 8 })
}
// 護胸：一塊一塊的軟墊拼起來，上緣讓開脖子，下緣收圓。
function chest(P, c) {
  const S = P.on('front'), k = P.g === 'f' ? .86 : 1, half = y => k * (.152 - .034 * ease(y, .44, .56) - .05 * ease(y, .2, .06) + .008 * ease(y, .2, .36)), trim = shade(c[0], .62)
  // 墊子底下的深色底布，比墊子大一圈。
  S.sheet('cloth', 26, 26, (u, v) => {
    const a = 2 * u - 1, high = .5 + .068 * ease(abs(a), .3, .85), low = .062 + .05 * a * a, y = lerp(high, low, v), rim = (1 - a ** 10) * (1 - (2 * v - 1) ** 14)
    return [a * (half(y) + .009), y, .002 + .0125 * rim ** .4, .8 + .2 * rim]
  }, { tint: DARK, uv: (u, v, x, y) => [x, y] })
  const rows = [[.494, .424], [.416, .346], [.338, .272], [.264, .202], [.194, .134], [.126, .078]], mid = .056 * k
  for (const [i, [y1, y0]] of rows.entries()) {
    pillow(S, 'main2', '#fff', (u, v) => { const y = lerp(y1, y0, v); return [(2 * u - 1) * mid, y - (i === rows.length - 1 ? .012 * (1 - (2 * u - 1) ** 2) * v : 0)] })
    if (i < rows.length - 1) both(s => pillow(S, i === 2 ? 'cloth' : 'main2', i === 2 ? c[3] : '#fff', (u, v) => { const a = s > 0 ? u : 1 - u, y = lerp(y1, y0, v); return [s * lerp(mid + .007, half(y), a), y + .004 * a] }))
  }
  // 肩膀前面的兩塊，扣帶從這裡繞到背後。
  both(s => pillow(S, 'cloth', trim, (u, v) => { const a = s > 0 ? u : 1 - u; return [s * k * lerp(.082, .142, a), lerp(.562, .503, v) - .012 * a] }, { base: .012, high: .011 }))
  const B = P.on('torso'), g = P.g, strap = (points, r = .0135) => B.tube('cloth', points.map(([a, y]) => surface(g, a, y, .0255)), r, { tint: DARK, flat: .22, n: 8, steps: 26, up: [0, 1, 0] })
  both(s => { strap([[s * .72, .535], [s * 1.15, .552], [s * 1.9, .55], [s * 2.5, .5], [s * 2.95, .4], [PI * s * .995, .345]]); strap([[s * 1.2, .24], [s * 1.8, .245], [s * 2.5, .27], [PI * s * .99, .325]]) })
}
// 護腿：膝蓋三片疊起來，小腿一片長甲，後面三條扣帶。
function legs(P, c) {
  const { g } = P, trim = shade(c[0], .62)
  both(s => {
    const S = P.on('shin', s), T = P.on('thigh', s), r = t => legAt(g, 1 + t) + .017 * ease(t, .42, .3) // 球褲在膝蓋下面收口，那裡比較厚
    const plate = (shape, bucket, tint, y0, y1, wide, lift, ridge = 0, o = {}) => shape.sheet(bucket, o.nu ?? 20, o.nv ?? 10, (u, v) => {
      const a = lerp(-wide, wide, u), y = lerp(y0, y1, v), t = max(0, -y / BONE.shin), e = 1 - (2 * u - 1) ** 8, f = 1 - (2 * v - 1) ** 12, [deep, z] = legDepth(1, t)
      const k = r(t) + lift * (.3 + .7 * (e * f) ** .5) + ridge * abs(cos(a * 2.3)) ** 5 * e * f + (o.warp?.(a, v) ?? 0)
      return [k * sin(a), y, k * deep * cos(a) + z, (.66 + .34 * (e * f) ** .5) * (o.groove ? 1 - .5 * Math.exp(-(((abs(a) - .46) / .05) ** 2)) - .4 * Math.exp(-(((abs(a) - .9) / .05) ** 2)) : 1)]
    }, { tint, uv: (u, v, x, y) => [u * .2, y] })
    plate(S, 'cloth', DARK, -.052, -.392, 1.92, .017)
    plate(S, 'main', '#fff', -.07, -.37, 1.24, .027, .0075, { nu: 52, nv: 12, groove: true, warp: (a, v) => .016 * ease(v, .86, 1) * cos(a) ** 2 })
    for (const [y0, y1, lift] of [[-.036, -.086, .034], [.012, -.05, .039]]) plate(S, 'main', '#fff', y0, y1, 1.2, lift, 0, { nu: 18, nv: 6 })
    plate(S, 'gloss', trim, .006, -.044, .5, .0445, 0, { nu: 10, nv: 5 })
    // 膝蓋上方的護片跟著大腿。
    T.sheet('main', 18, 6, (u, v) => { const a = lerp(-1.18, 1.18, u), y = lerp(-.35, -.432, v), t = -y / BONE.thigh, e = 1 - (2 * u - 1) ** 8, f = 1 - (2 * v - 1) ** 10, [deep, z] = legDepth(0, t), k = legAt(g, t) + .034 * (.35 + .65 * (e * f) ** .5) + .008; return [k * sin(a), y, k * deep * cos(a) + z, .66 + .34 * (e * f) ** .5] }, { tint: '#fff' })
    for (const y of [-.168, -.25, -.33]) { const t = -y / BONE.shin, z = legDepth(1, t)[1]; S.loft('cloth', [[y + .011, r(t) + .012, r(t) + .012, z], [y + .009, r(t) + .0165, r(t) + .0165, z], [y - .009, r(t) + .0165, r(t) + .0165, z], [y - .011, r(t) + .012, r(t) + .012, z]], { n: 24, tint: DARK, from: 1.7, to: TAU - 1.7 }) }
  })
}
// 買來的衣服不會被護具蓋住：有自己的上衣就不穿護胸，有自己的褲襪鞋就不綁護腿。
export function catcherGear(P) {
  const { c, own = {} } = P
  if (!own.face) cage(P, c)
  if (!own.head) shell(P, c)
  if (!own.top) chest(P, c)
  if (!own.leg) legs(P, c)
}
// 主審：面罩戴在帽子外面，腰上掛兩個球袋。
function umpireGear(P) {
  cage(P, P.c)
  // 球袋掛在皮帶上，貼著骨盆外側。
  const S = P.on('real')
  both(s => { S.box('cloth', [s * .196, .915, .012], [.05, .17, .15], { tint: DARK, bevel: .014, rot: [0, s * .1, s * .06] }); S.box('main', [s * .2, .982, .012], [.056, .045, .158], { bevel: .01, rot: [0, s * .1, s * .06] }) })
}
export const GUARD = { catcher: catcherGear, umpire: umpireGear }
