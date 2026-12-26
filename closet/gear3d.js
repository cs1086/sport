// 3D 配件：帽子、飾品、手套和球棒。頭部座標以兩眼中間為原點，球棒沿 +Y 從握把到棒頭。
import { Shape, TAU, clamp, lerp, ease, shade, blend, starPath, heartPath, circlePath, PI, sin, cos, abs, max, min } from './cloth3d.js?v=8'
import * as T from 'three'
import { scalp, armAt, torsoAt, BONE, REST } from './body3d.js?v=8'
import { refit, shellAt } from './tailor.js?v=8'
import { surface, panel, bow, ribbonBow, around, both, steps, grow, GOLD, INK, W } from './wear3d.js?v=8'

// 這些帽子不壓住頭髮，髮量照常顯示。
export const OPEN_HATS = ['headband', 'hairband', 'catears', 'bunny', 'bow', 'tiara', 'flowercrown', 'horns', 'visor', 'crown', 'minitop']
// 帽緣高度 [正面, 側面, 背面]，以上的頭髮收進帽子裡。
const LINES = { cap: [.06, .043, .028], backcap: [.052, .046, .04], beanie: [.074, .062, .05], catbeanie: [.074, .062, .05], bucket: [.094, .094, .094], cowboy: [.093, .093, .093], fedora: [.093, .093, .093], tophat: [.093, .093, .093], straw: [.095, .095, .095], sunhat: [.096, .096, .096],
  helmet: [.07, .012, 0], pirate: [.088, .088, .088], wizard: [.094, .094, .094], witch: [.094, .094, .094], kabuto: [.09, .088, .06], crown: [.12, .12, .12], beret: [.106, .1, .098] }
const BANDS = { crown: [.12, .3, 0], headband: [.082, .126, .01], ninja: [.068, .112, 0], hairband: [.095, .133, .012], visor: [.081, .119, .011], tiara: [.108, .13, .012], flowercrown: [.106, .128, .012] }
export function hatPress(tpl) {
  const line = LINES[tpl], flat = BANDS[tpl]
  return { deep: ['cap', 'backcap', 'helmet'].includes(tpl) ? -.004 : .002, line: line && (a => { const c = cos(a); return c > 0 ? lerp(line[1], line[0], c * c) : lerp(line[1], line[2], c * c) }), bands: flat ? [flat] : [] }
}
// 女裝點綴色常是白色，改用副色才有對比。
const accent = c => c[3].toLowerCase() === '#ffffff' && c[4].toLowerCase() !== '#ffffff' ? c[4] : c[3]

// ---------- 帽子 ----------

// 沿著頭型的帽冠。brim(a) 是帽緣離頭頂的角度。
function dome(S, bucket, lift, brim, { n = 40, m = 14, tint = '#fff', warp, ribs = 0, tall = 1 } = {}) {
  const grain = (a, v) => 1 - ribs * (.5 + .5 * cos(a * 36)) * ease(v, .06, .25)
  S.sheet(bucket, n, m, (u, v) => {
    const a = -PI + TAU * u, p = brim(a) * v, q = scalp(a, p, lift - ribs * .016 * (.5 + .5 * cos(a * 36)) * ease(v, .06, .25))
    q[1] = .08 + (q[1] - .08) * (q[1] > .08 ? tall : 1)
    warp?.(q, a, v)
    return [...q, grain(a, v) * (1 - .22 * ease(v, .9, 1))]
  }, { tint, wrap: true, uv: (u, v) => [(u - .5) * .74, .2 - v * .2] })
}
const level = (front, back = front) => a => lerp(back, front, .5 + .5 * cos(a))
// 帽簷：圍著頭往外展開的一圈，或只有正面的一片。
function brim(S, bucket, { y = .088, inner = .128, out = .06, drop = .02, from = -PI, to = PI, n = 48, curl = () => 0, tint = '#fff', depth = 1.04, z = 0, under, shape = () => 1 } = {}) {
  const wrap = to - from > 6.2, make = (off, name, color) => S.sheet(name, n, 6, (u, v) => {
    const a = lerp(from, to, u), k = out * shape(a), r = inner + k * v
    return [r * sin(a), y - drop * v * v + curl(a, v) + off, z + r * depth * cos(a), 1 - (off < 0 ? .4 : .14 * (1 - v))]
  }, { tint: color, wrap, uv: (u, v) => [(u - .5) * .9, v * .1] })
  make(0, bucket === 'main' ? 'main2' : bucket, tint)
  make(-.004, 'cloth', under ?? shade(tint === '#fff' ? '#8a8494' : tint, .6))
  const edge = steps(0, 1, n).map(u => { const a = lerp(from, to, u), r = inner + out * shape(a); return [r * sin(a), y - drop + curl(a, 1) - .002, z + r * depth * cos(a)] })
  S.tube(bucket, edge, .0032, { tint, n: 5, steps: n, up: [0, 1, 0] })
}
const band = (S, y0, y1, lift, tint, bucket = 'cloth', n = 40) => S.sheet(bucket, n, 3, (u, v) => {
  const a = -PI + TAU * u, y = lerp(y1, y0, v), p = Math.acos(clamp((y - .05) / .1365, -1, 1))
  return scalp(a, p, lift + .003 * sin(PI * v))
}, { tint, wrap: true })
export function pawMark(S, at, rot, size, tint, bucket = 'cloth') {
  S.at(at[0], at[1], at[2], ...rot)
  S.ball(bucket, [0, -size * .28, 0], [size * .5, size * .4, size * .12], { tint, n: 12, m: 8 })
  for (const [x, y, r] of [[-.56, .16, .2], [-.2, .46, .21], [.2, .46, .21], [.56, .16, .2]]) S.ball(bucket, [x * size, y * size, 0], [r * size, r * size * 1.25, size * .1], { tint, n: 9, m: 6 })
  S.free()
}
const visor = (S, bucket, o) => brim(S, bucket, { from: -1.1, to: 1.1, n: 28, y: .082, inner: .124, out: .084, drop: .024, depth: 1.02, shape: a => .03 + .97 * max(0, cos(a * 1.42)) ** .62, curl: (a, v) => -.026 * sin(a) ** 2 * (.3 + .7 * v), ...o })
const flowerAt = (S, at, r, tint, core = '#ffd83d') => {
  const [x, y, z] = at, a = Math.atan2(x, z)
  S.at(x, y, z, -.25, a, 0)
  for (let i = 0; i < 5; i++) { const b = i * TAU / 5; S.ball('cloth', [cos(b) * r * .62, sin(b) * r * .62, 0], [r * .5, r * .5, r * .2], { tint, n: 8, m: 5 }) }
  S.ball('cloth', [0, 0, r * .14], r * .3, { tint: core, n: 8, m: 6 })
  S.free()
}
const furEar = (S, s, x, y, z, w, h, tint, inner, tilt = .3) => {
  S.at(s * x, y, z, -.05, s * .15, -s * tilt)
  S.prism('main', [[-w, -.012], [w, -.012], [w * .62, h * .5], [0, h], [-w * .62, h * .5]], .026, { bevel: .008 })
  S.at(s * x, y + .002, z + .0135, -.05, s * .15, -s * tilt)
  S.prism('cloth', [[-w * .58, 0], [w * .58, 0], [w * .34, h * .42], [0, h * .74], [-w * .34, h * .42]], .004, { tint: inner, edge: tint })
  S.free()
}
const arc = (S, bucket, tint, r = .008, lift = .014, flat = .6) => S.tube(bucket, steps(-1.72, 1.72, 17).map(p => { const q = scalp(p < 0 ? -PI / 2 : PI / 2, abs(p), lift); return [q[0], q[1], q[2] + .012] }), r, { tint, flat, n: 8, steps: 46, up: [0, 0, 1] })
function cone(S, { h = .3, r = .118, bend = .1, base = .1, bucket = 'main', lean = -.06 }) {
  S.sheet(bucket, 34, 18, (u, v) => {
    const a = -PI + TAU * u, k = max(.0005, v), rr = r * (k ** .92) * (1 + .1 * sin(k * 9) * (1 - k)) + .003, top = 1 - k
    return [rr * sin(a) + bend * top ** 2.4, base + h * top * (1 - .1 * top), rr * 1.04 * cos(a) + lean * top ** 2, 1 - .24 * ease(k, .9, 1) - .1 * abs(sin(top * 16)) * top]
  }, { wrap: true, uv: (u, v) => [(u - .5) * .7, (1 - v) * h] })
}
const buckleAt = (S, y, r, tint = GOLD) => { S.box('metal', [0, y, r], [.05, .038, .01], { tint }); S.box('cloth', [0, y, r + .005], [.028, .018, .006], { tint: INK }) }

const HATS = {
  cap(P) { capBase(P); visor(P.on('head'), 'main', { under: P.c[1] }); const q = scalp(0, 1.02, .0205); stiff(q, 0, 1.02 / 1.45); pawMark(P.on('head'), q, [-.36, 0, 0], .021, P.c[3]) },
  backcap(P) {
    const S = P.on('head'); capBase(P, true); S.at(0, 0, 0, 0, PI, 0); visor(S, 'main', { y: .066, under: P.c[1], z: -.002 }); S.free()
    S.at(0, .1, .1265, -.42); S.prism('cloth', [[-.036, -.018], [.036, -.018], [.03, .006], [.016, .02], [-.016, .02], [-.03, .006]], .004, { tint: '#2b2430' }); S.box('cloth', [0, -.0165, .004], [.078, .0105, .006], { tint: accent(P.c) }); S.free()
  },
  beanie(P) { knit(P); if (P.g === 'f') P.on('head').ball('cloth', [0, .214, -.004], .034, { tint: P.c[4] === P.c[0] ? P.c[3] : P.c[4], n: 14, m: 10, warp: (a, b) => 1 + .09 * sin(a * 9) * sin(b * 8) }) },
  catbeanie(P) { knit(P); both(s => furEar(P.on('head'), s, .072, .168, .002, .038, .07, P.c[0], '#ff9fbc')); pawMark(P.on('head'), scalp(0, .98, .032), [-.5, 0, 0], .02, P.c[3]) },
  bucket(P) { const S = P.on('head'); dome(S, 'main', .02, level(1.32), { tall: .96, warp: q => { q[1] = min(q[1], .19 + (q[1] - .19) * .3) } }); brim(S, 'main', { y: .1, inner: .128, out: .056, drop: .052 }); band(S, .098, .108, .021, shade(P.c[0], .8)) },
  headband(P) { const S = P.on('head'); band(S, .086, .122, .015, '#fff', 'main'); band(S, .1, .108, .0185, P.c[3]); for (const [x, y] of [[-.03, -.09], [.024, -.12]]) S.tube('main', [[0, .1, -.138], [x * .6, .06, -.158], [x, .1 + y, -.162]], [.006, .013, .016], { flat: .24, n: 7 }); S.ball('main', [0, .1, -.14], [.017, .015, .012], {}) },
  cowboy(P) { const S = P.on('head'), { c } = P; crownHat(S, { h: .245, pinch: .034, dent: .034 }); brim(S, 'main', { y: .094, inner: .124, out: .1, drop: .012, curl: (a, v) => .078 * abs(sin(a)) ** 3 * v ** 1.6 - .012 * cos(a) * v }); ribbon(S, .245, .096, .12, shade(c[1], .7), 'gloss'); buckleAt(S, .108, .136, c[3]) },
  fedora(P) { const S = P.on('head'), { c } = P; crownHat(S, { h: .228, pinch: .03, dent: .03 }); brim(S, 'main', { y: .094, inner: .124, out: .056, drop: .004, curl: (a, v) => .016 * v * v * (-cos(a) * 1.3 + .3) }); ribbon(S, .228, .096, .126, c[4] === c[0] || c[4] === '#ffffff' ? shade(c[1], .55) : c[4]) },
  tophat(P) { const S = P.on('head'), { c } = P; stove(S, 1); brim(S, 'main', { y: .094, inner: .122, out: .052, drop: 0, curl: (a, v) => .02 * abs(sin(a)) ** 3 * v }); S.loft('cloth', [[.132, .128, .131], [.13, .1305, .134], [.1, .1295, .133], [.098, .127, .13]], { n: 36, tint: accent(c) }); S.ball('gloss', [0, .116, .137], [.011, .011, .006], { tint: c[4] }) },
  straw(P) { const S = P.on('head'), weave = q => { q[1] = min(q[1], .192 + (q[1] - .192) * .25) }; dome(S, 'main', .02, level(1.31), { warp: weave, ribs: .22 }); brim(S, 'main', { y: .098, inner: .126, out: .096, drop: .018, curl: (a, v) => .006 * sin(a * 7) * v }); for (const r of [.03, .055, .08]) S.ring('main', [0, .099 - r * .12, 0], .126 + r, .0022, { n: 44, m: 5, sy: 1.04 }); band(S, .1, .126, .02, accent(P.c)) },
  helmet(P) { helmet(P, P.c) },
  pirate(P) {
    const S = P.on('head'), { c } = P; dome(S, 'main', .017, level(1.36))
    for (const flip of [0, PI]) { S.at(0, 0, 0, 0, flip, 0); S.sheet('main2', 26, 7, (u, v) => { const x = lerp(-1, 1, u), w = 1 - x * x; return [x * .215, .086 + v * (.045 + .118 * w ** .8) + .02 * abs(x) ** 3, .134 * w ** .5 + .018 + v * .02 - .034 * (1 - w), .92 + .08 * v] }); S.tube('metal', steps(-1, 1, 17).map(x => { const w = 1 - x * x; return [x * .215, .131 + .118 * w ** .8 + .02 * abs(x) ** 3, .134 * w ** .5 + .038 - .034 * (1 - w)] }), .0046, { tint: c[3], n: 6, steps: 40, up: [0, 1, 0] }) } S.free()
    S.ball('cloth', [0, .188, .168], [.026, .024, .009], { tint: W }); S.box('cloth', [0, .166, .168], [.022, .014, .012], { tint: W, bevel: .004 }); both(s => { S.ball('cloth', [s * .01, .187, .1765], [.0066, .0075, .003], { tint: INK, n: 8, m: 5 }); S.tube('cloth', [[-s * .044, .146, .164], [s * .044, .17, .164]], .005, { tint: W, n: 6 }) })
  },
  wizard(P) { witchHat(P) }, witch(P) { witchHat(P) },
  horns(P) { const S = P.on('head'); both(s => { const b = scalp(s * 1.02, .82, 0); S.tube('main', [b, [s * .135, b[1] + .022, .05], [s * .162, b[1] + .068, .04], [s * .152, b[1] + .122, .046], [s * .12, b[1] + .156, .062]], [.029, .027, .021, .012, .001], { n: 12, steps: 22 }); for (let i = 0; i < 4; i++) S.ring('metal', [s * lerp(.118, .16, i / 3), b[1] + .012 + i * .02, .054 - i * .004], .027 - i * .0025, .0024, { tint: shade(P.c[1], .8), rot: [0, 0, s * lerp(-1.1, -.5, i / 3)], n: 16, m: 5 }) }) },
  kabuto(P) {
    const S = P.on('head'), { c } = P; dome(S, 'main', .03, level(1.34), { warp: (q, a, v) => { const k = 1 + .012 * abs(sin(a * 9)); q[0] *= k; q[2] *= k } }); S.ball('metal', [0, .205, 0], [.016, .013, .016], { tint: c[3] }); brim(S, 'main', { from: -1.1, to: 1.1, y: .09, inner: .134, out: .046, drop: .02, n: 20 }); S.ring('metal', [0, .092, 0], .149, .0046, { tint: c[3], n: 44, sy: 1.03 })
    both(s => { const line = k => steps(0, 1, 12).map(t => { const w = (.034 * (1 - t) ** .7 + .001) * k; return [s * (.01 + .13 * sin(t * 1.3) + w * .55), .126 + .2 * t ** 1.3 - w * .8] }); S.at(0, 0, .152, -.12); S.prism('metal', [...line(-.5), ...line(.5).reverse()], .009, { tint: c[3] }); S.free() }); S.at(0, .124, .168, -.2); S.prism('metal', circlePath(.024, 20), .012, { tint: c[3], bevel: .004 }); S.ball('gloss', [0, 0, .008], [.013, .013, .007], { tint: '#c0392b' }); S.free()
    for (let i = 0; i < 3; i++) S.sheet('main2', 26, 2, (u, v) => { const a = lerp(1.05, TAU - 1.05, u), r = .15 + i * .015 + v * .02; return [r * sin(a), .07 - i * .034 - v * .038, r * 1.02 * cos(a), .92 + .1 * abs(sin(u * 40))] })
    both(s => S.sheet('main2', 4, 4, (u, v) => [s * (.148 + .03 * u + .01 * v), .1 - v * .075, .062 + .05 * u - .01 * v]))
  },
  crown(P) {
    const S = P.on('head'), { c } = P, r = .108, y = .118; S.sheet('main', 60, 7, (u, v) => { const a = -PI + TAU * u, peak = abs(((u * 7) % 1) - .5) * 2, top = .036 + .062 * (1 - peak) ** 1.1; return [(r + .012 * (1 - v)) * sin(a), y + lerp(top, 0, v), (r + .012 * (1 - v)) * cos(a)] }, { wrap: true }); S.sheet('metal', 60, 2, (u, v) => { const a = -PI + TAU * u, peak = abs(((u * 7) % 1) - .5) * 2; return [(r - .004 + .008 * (1 - v)) * sin(-a), y + lerp(.034 + .062 * (1 - peak) ** 1.1, 0, v), (r - .004 + .008 * (1 - v)) * cos(-a)] }, { tint: shade(c[1], 1.1), wrap: true })
    for (const k of [.002, .03]) S.ring('metal', [0, y + k, 0], r + .003, .005, { tint: c[3], n: 48 })
    for (let i = 0; i < 7; i++) { const a = -PI + TAU * (i + .5) / 7; S.ball('gloss', [(r + .013) * sin(a), y + .102, (r + .013) * cos(a)], .0095, { tint: i % 2 ? W : c[4], n: 10, m: 7 }); const b = TAU * i / 7; S.ball('gloss', [(r + .007) * sin(b), y + .016, (r + .007) * cos(b)], [.012, .0095, .012], { tint: ['#e8425a', '#3f8cff', '#35c27b'][i % 3], n: 10, m: 7 }) }
    dome(S, 'cloth', .016, level(.86), { tint: '#8d1f33', n: 26, m: 6 })
  },
  hairband(P) { const S = P.on('head'); band(S, .098, .13, .017, '#fff', 'main'); band(S, .112, .118, .0205, P.c[3]) },
  visor(P) { const S = P.on('head'); band(S, .084, .116, .016, '#fff', 'main'); visor(S, 'main', { out: .092, under: P.c[1] }); S.at(0, .1, .131, -.2); S.prism('cloth', heartPath(.0095), .004, { tint: '#d9536a' }); S.free() },
  beret(P) { const S = P.on('head'); band(S, .094, .118, .014, shade(P.c[0], .8)); S.at(.014, -.004, -.006, -.05, 0, -.13); S.sheet('main', 40, 14, (u, v) => { const a = -PI + TAU * u, r = .165 * sin(min(1, v * 1.5) * PI / 2) * (v > .66 ? 1 - .24 * ease(v, .66, 1) : 1), y = v < .66 ? .196 - .05 * (v / .66) ** 2.4 : lerp(.146, .1, ease(v, .66, 1)); return [r * sin(a), y + .003 * sin(a * 6) * v, r * 1.02 * cos(a), .95 + .06 * sin(a * 6) * v - .2 * ease(v, .8, 1)] }, { wrap: true }); S.tube('cloth', [[0, .192, 0], [.004, .212, .002]], [.005, .004], { tint: shade(P.c[0], .7), n: 6 }); S.free() },
  sunhat(P) { const S = P.on('head'), { c } = P; dome(S, 'main', .02, level(1.3), { tall: 1.02 }); brim(S, 'main', { y: .1, inner: .126, out: .132, drop: .034, curl: (a, v) => .012 * sin(a * 5) * v * v }); band(S, .1, .13, .021, accent(c)); bow(S, scalp(-1.05, 1.2, .034), .044, accent(c), { rot: [0, -1.05, 0] }) },
  catears(P) { const S = P.on('head'); arc(S, 'main', '#fff'); both(s => furEar(S, s, .076, .158, .014, .036, .074, P.c[0], '#ffb3c9')) },
  bunny(P) { const S = P.on('head'); arc(S, 'main', '#fff'); both(s => { const lean = s > 0 ? .34 : .12; S.tube('main', [[s * .045, .172, .012], [s * (.056 + lean * .05), .25, .012], [s * (.062 + lean * .14), .33, .008], [s * (.066 + lean * .24), .385, .012]], [.02, .029, .025, .006], { flat: .42, n: 11, steps: 20 }); S.tube('cloth', [[s * .047, .186, .0215], [s * (.057 + lean * .05), .25, .0245], [s * (.063 + lean * .15), .325, .018]], [.009, .017, .005], { tint: '#ffb3c9', flat: .16, n: 8 }) }) },
  bow(P) { const S = P.on('head'); S.at(.07, .188, .036, -.12, .3, -.42); bowMain(S, .086, P.c); S.free() },
  flowercrown(P) { const S = P.on('head'), { c } = P; S.ring('cloth', [0, .116, -.002], .121, .006, { tint: '#5aa860', n: 44, sy: 1.02 }); for (let i = 0; i < 13; i++) { const a = TAU * i / 13, big = i % 2 === 0; flowerAt(S, [.127 * sin(a), .12 + (big ? .004 : -.002), .129 * cos(a)], big ? .026 : .019, [c[0], accent(c), W][i % 3], i % 3 === 2 ? c[4] : '#ffd83d') } for (let i = 0; i < 9; i++) { const a = TAU * (i + .4) / 9; S.ball('cloth', [.13 * sin(a), .108, .131 * cos(a)], [.013, .0055, .013], { tint: '#6dbb6a', rot: [.3, a, .4], n: 8, m: 5 }) } },
  minitop(P) { const S = P.on('head'), { c } = P; S.at(-.062, .176, .036, .2, 0, .42, .56); S.loft('main', [[.16, .086], [.158, .092], [.02, .08], [0, .082]], { n: 28 }); S.ring('main', [0, .004, 0], .112, .034, { flat: .16, n: 32 }); S.loft('cloth', [[.05, .086], [.048, .088], [.018, .0865], [.016, .084]], { n: 28, tint: accent(c) }); S.tube('cloth', [[.09, .03, .02], [.14, .12, .01], [.12, .22, -.03]], [.008, .03, .002], { tint: accent(c), flat: .25, n: 8 }); S.free() },
  tiara(P) {
    const S = P.on('head'), { c } = P, r = .122
    S.sheet('main2', 48, 5, (u, v) => { const x = lerp(-1.35, 1.35, u), k = abs(x) / 1.35, peak = .072 * Math.exp(-((x / .24) ** 2)) + .04 * Math.exp(-(((abs(x) - .62) / .16) ** 2)) + .012 * (1 - k); return [r * sin(x), .114 + lerp(peak, 0, v) + .012 * (1 - k), r * cos(x) + .006 * (1 - v)] })
    for (const [x, h, z] of [[0, .05, .016], [-.62, .03, .009], [.62, .03, .009], [-.32, .012, .007], [.32, .012, .007]]) { S.at(r * sin(x), .118 + h, r * cos(x) + .008, 0, x, 0); S.ball('gloss', [0, 0, 0], [z, z * 1.3, z * .6], { tint: x ? W : c[4] === '#ffffff' ? '#ff7fae' : c[4], n: 12, m: 8 }); S.free() }
    S.tube('metal', steps(-1.5, 1.5, 15).map(x => [r * sin(x), .115 + .012 * (1 - abs(x) / 1.35), r * cos(x)]), .004, { tint: c[3], n: 6, steps: 40, up: [0, 1, 0] })
  },
}
// 球帽正面兩片有硬襯：帽簷上方先直直往上，再往後彎到帽頂。
const stiff = (q, a, v, back) => { const f = max(0, cos(back ? PI - a : a)) ** 1.5 * sin(PI * clamp(v * .92 + .04)) ** 1.2; q[2] += (back ? -1 : 1) * .013 * f; q[1] += .012 * f * (1 - v) }
function capBase(P, back) {
  const S = P.on('head'), { c } = P
  dome(S, 'main', .019, level(back ? 1.42 : 1.45, back ? 1.48 : 1.56), { m: 18, warp: (q, a, v) => { const seam = Math.exp(-((((a / (PI / 3)) % 1 + 1) % 1 - .5) ** 2) / .0012); q[0] *= 1 - .008 * seam * sin(v * PI); q[2] *= 1 - .008 * seam * sin(v * PI); stiff(q, a, v, back) } })
  S.ball('cloth', [0, .1975, -.002], [.011, .006, .011], { tint: c[1] })
  for (let i = 0; i < 6; i++) { const a = PI / 6 + i * PI / 3, line = level(back ? 1.42 : 1.45, back ? 1.48 : 1.56); S.tube('cloth', steps(.12, 1.4, 9).map(p => { const q = scalp(a, p, .0195); stiff(q, a, p / line(a), back); return q }), .0013, { tint: shade(c[1], .9), n: 4 }); const e = scalp(a + PI / 6, .78, .0198); S.ball('cloth', e, .0034, { tint: c[1], n: 6, m: 4 }) }
}
function knit(P) { const S = P.on('head'); dome(S, 'main', .024, level(1.18, 1.4), { ribs: .24, n: 72, tall: 1.05 }); S.sheet('main', 72, 5, (u, v) => { const a = -PI + TAU * u, p = lerp(1.02, 1.34, v) + .14 * (.5 - .5 * cos(a)), q = scalp(a, p, .034 + .006 * sin(PI * v) - .004 * (.5 + .5 * cos(a * 36))); return [...q, .84 + .16 * (.5 - .5 * cos(a * 36))] }, { wrap: true, uv: (u, v) => [(u - .5) * .8, v * .04] }) }
const ribbon = (S, h, y0, y1, tint, bucket = 'cloth') => { const row = (y, k) => { const r = lerp(.098, .124, clamp((h - .012 - y) / (h - .106))) + k; return [y, r, r * 1.05] }; S.loft(bucket, [row(y1, .001), row(y1 - .002, .0042), row(y0 + .002, .0042), row(y0, .001)], { n: 44, tint }) }
function crownHat(S, { h, pinch, dent }) { S.sheet('main', 40, 14, (u, v) => { const a = -PI + TAU * u, side = max(0, cos(a)), t = v < .4 ? v / .4 : 1, r = v < .4 ? .098 * t ** .8 : lerp(.098, .124, (v - .4) / .6), y = v < .4 ? h - dent * (1 - t) - .012 * t ** 4 : lerp(h - .012, .094, (v - .4) / .6), k = v < .4 ? t : 1 - (v - .4) / .6; return [r * sin(a) * (1 - pinch * 9 * side ** 2 * k * .8), y - .016 * side * k, r * 1.05 * cos(a), .96 - .16 * ease(v, .9, 1)] }, { wrap: true, uv: (u, v) => [(u - .5) * .74, v * .2] }) }
function stove(S, k) { S.loft('main', [[.292 * k, .002], [.292 * k, .12], [.288 * k, .128, .13], [.2, .117, .12], [.12, .121, .124], [.092, .124, .128]], { n: 40 }) }
function witchHat(P) { const S = P.on('head'), { c } = P, a = accent(c); cone(S, { h: .34, r: .127, bend: P.g === 'f' ? .1 : -.08, base: .094, lean: -.07 }); brim(S, 'main', { y: .096, inner: .124, out: .108, drop: .018, curl: (b, v) => .014 * sin(b * 3 + 1) * v }); S.loft('cloth', [[.132, .121, .126], [.13, .1235, .1285], [.1, .1285, .1335], [.098, .126, .131]], { n: 36, tint: a }); buckleAt(S, .116, .135) }
const bowMain = (S, size) => ribbonBow(S, size, '#ffffff', { bucket: 'main2' })
// 亮面打擊頭盔：雙耳護片、帽簷、透氣孔和貓掌標誌。
export function helmet(P, c, mark = true) {
  const S = P.on('head')
  const edge = a => 1.345 + .32 * ease(abs(sin(a)), .55, .95) * (cos(a) > -.5 ? 1 : .6) + .42 * ease(-cos(a), .3, 1)
  dome(S, 'main', .032, edge, { n: 48, m: 20 })
  both(s => {
    S.sheet('main2', 12, 10, (u, v) => { const x = lerp(-1, 1, u), y = lerp(.07, -.062, v), w = .058 * sqrtc(1 - ((v - .38) / .72) ** 2 * .9); return [s * (.146 + .014 * sin(PI * v) - .012 * x * x), y, -.002 + x * w] })
    S.ball('cloth', [s * .163, -.008, .002], [.004, .02, .02], { tint: INK, n: 14, m: 8 }); S.ring('gloss', [s * .162, -.008, .002], .022, .0035, { tint: shade(c[1], .9), rot: [0, 0, PI / 2], n: 22, m: 6 })
    for (let i = 0; i < 3; i++) { const q = scalp(s * (.9 + i * .42), .72, .0325); S.ball('cloth', q, [.0085, .0035, .0085], { tint: INK, n: 8, m: 5 }) }
  })
  S.tube('main', steps(-PI, PI, 41).map(a => scalp(a, edge(a) + .015, .031)), .0042, { n: 6, steps: 82, up: [0, 1, 0] })
  visor(S, 'main', { y: .086, inner: .138, out: .06, drop: .014, under: shade(c[1], .8) })
  S.tube('gloss', steps(.3, 1.02, 7).map(p => scalp(0, p, .0335)), .0065, { tint: c[4], flat: .3, n: 7 })
  if (mark) pawMark(S, scalp(-.42, .98, .036), [-.5, -.42, 0], .023, c[3], 'gloss')
}
const sqrtc = x => Math.sqrt(max(0, x))

// ---------- 臉部 ----------

const EYE = .052
const lensAt = (S, s, fn, tilt = .22) => { S.at(s * EYE, -.001, .121, 0, s * tilt, 0); fn(s); S.free() }
const temples = (S, tint, r = .0036, y = .012) => both(s => S.tube('gloss', [[s * .096, y, .108], [s * .122, y + .001, .062], [s * .134, y - .004, .004], [s * .13, y - .022, -.018]], r, { tint, n: 6 }))
const bridge = (S, tint, y = .006, r = .0036) => S.tube('gloss', [[-.022, y, .1275], [0, y + .006, .13], [.022, y, .1275]], r, { tint, n: 6 })
const rim = (S, outline, r, tint, bucket = 'gloss') => S.tube(bucket, [...outline, outline[0], outline[1]].map(([x, y]) => [x, y, 0]), r, { tint, n: 6, steps: outline.length * 2, up: [0, 0, 1] })
const roundRect = (w, h, r, n = 5) => [[w - r, h - r, 0], [-w + r, h - r, 1], [-w + r, -h + r, 2], [w - r, -h + r, 3]].flatMap(([x, y, q]) => Array.from({ length: n }, (_, i) => { const a = q * PI / 2 + i / (n - 1) * PI / 2; return [x + cos(a) * r, y + sin(a) * r] }))
const spectacles = (P, outline, { frame, lens = '#17151d', r = .0042, bucket = 'gloss', clear }) => { const S = P.on('head'); both(s => lensAt(S, s, () => { S.prism(clear ? 'veil' : 'lens', outline.map(([x, y]) => [s * x, y]), .003, { tint: lens }); rim(S, outline.map(([x, y]) => [s * x, y]), r, frame, bucket) })); bridge(S, frame); temples(S, frame) }
const tear = Array.from({ length: 20 }, (_, i) => { const a = TAU * i / 20; return [cos(a) * .038 * (1 - .1 * sin(a)) - .003, sin(a) * .034 - .006 * max(0, -cos(a)) - .004] })
const cheek = (S, x, y, fn, tilt = 0) => { const a = Math.asin(clamp(x / .119, -1, 1)); S.at(x, y, .112 * cos(a) ** .82 + .004, .12, a * .8, tilt); fn(); S.free() }
const FACES = {
  shades: P => spectacles(P, roundRect(.037, .029, .013), { frame: P.c[0], r: .0052 }),
  aviator: P => spectacles(P, tear, { frame: P.c[3] === W ? P.c[0] : P.c[0], lens: '#3a4652', r: .0028, bucket: 'metal' }),
  sportshades(P) { const S = P.on('head'); S.sheet('main2', 26, 6, (u, v) => { const a = lerp(-1.2, 1.2, u), k = abs(a) / 1.2, h = lerp(.033, .017, k ** 1.6), nose = .02 * Math.exp(-((a / .13) ** 2)); return [.1275 * sin(a), lerp(h, -h + nose, v) + .004 + .006 * k, .124 * cos(a) ** .85 + .003] }); S.tube('gloss', steps(-1.2, 1.2, 15).map(a => { const k = abs(a) / 1.2; return [.129 * sin(a), lerp(.033, .017, k ** 1.6) + .005 + .006 * k, .1255 * cos(a) ** .85 + .003] }), .0045, { tint: INK, n: 6, steps: 32, up: [0, 1, 0] }); both(s => S.tube('gloss', [[s * .12, .012, .05], [s * .134, .008, 0], [s * .13, -.01, -.02]], .006, { tint: P.c[4] === P.c[0] ? INK : P.c[4], n: 6 })) },
  eyeblack(P) { const S = P.on('head'); both(s => S.sheet('main2', 7, 2, (u, v) => { const x = s * lerp(.03, .078, u), a = Math.asin(clamp(x / .119, -1, 1)); return [x, -.043 - v * .014 + .004 * u, .112 * cos(a) ** .82 + .0025] })) },
  monocle(P) { const S = P.on('head'), t = P.c[0]; lensAt(S, 1, () => { S.prism('veil', circlePath(.036, 26), .002, { tint: '#dff2ff' }); rim(S, circlePath(.037, 26), .0042, t, 'metal') }); S.tube('metal', [[.088, -.012, .104], [.1, -.06, .09], [.098, -.12, .082]], .0018, { tint: GOLD, n: 5 }) },
  cyber(P) { const S = P.on('head'), { c } = P; S.sheet('main2', 26, 5, (u, v) => { const a = lerp(-1.25, 1.25, u); return [.131 * sin(a), lerp(.03, -.026, v) + .004, .127 * cos(a) ** .8 + .004] }); for (const y of [.034, -.022]) S.tube('metal', steps(-1.25, 1.25, 13).map(a => [.132 * sin(a), y, .128 * cos(a) ** .8 + .004]), .0036, { tint: '#aeb5c2', n: 6, steps: 30, up: [0, 1, 0] }); S.tube('glow', steps(-1, .2, 7).map(a => [.1325 * sin(a), .008, .1285 * cos(a) ** .8 + .006]), .0022, { tint: c[2], n: 5, up: [0, 1, 0] }); S.ball('glow', [.05, .006, .128], .005, { tint: c[3], n: 8, m: 6 }); both(s => S.box('metal', [s * .132, .004, .028], [.012, .034, .05], { tint: '#6d7482' })) },
  round: P => spectacles(P, circlePath(.036, 26), { frame: P.c[0], r: .0036, bucket: 'metal' }),
  heartshades: P => spectacles(P, heartPath(.04, 26).map(([x, y]) => [x, y + .002]), { frame: P.c[0], lens: shade(P.c[0], .55), r: .0036 }),
  starshades: P => spectacles(P, starPath(.047, .52), { frame: P.c[4] === P.c[0] ? P.c[3] : P.c[4], lens: P.c[0], r: .0032 }),
  glasses: P => spectacles(P, roundRect(.036, .031, .02), { frame: P.c[0], lens: '#eef6ff', r: .0026, clear: true, bucket: 'metal' }),
  stickers(P) { const S = P.on('head'), a = accent(P.c); cheek(S, -.074, -.046, () => S.prism('gloss', heartPath(.011), .004, { tint: a === W ? '#ff5f8e' : a, bevel: .0014 })); cheek(S, .076, -.044, () => S.prism('gloss', starPath(.0125), .004, { tint: P.c[0] === W ? '#ffd23f' : P.c[0], bevel: .0014 }), .2); cheek(S, .058, -.06, () => S.prism('glow', starPath(.007, .3, 4), .002, { tint: W })) },
  masq(P) {
    const S = P.on('head'), { c } = P, skin = (x, y, lift) => { const a = Math.asin(clamp(x / .1265, -1, 1)); return [x, y, .1225 * cos(a) ** .82 + lift] }
    both(s => {
      S.sheet('main2', 40, 7, (u, v) => { const t = s * TAU * u, X = cos(t), Y = sin(t), wx = X * s > 0 ? .053 : EYE + .001, wy = Y > 0 ? lerp(.036, .06, clamp((X * s + .2) / 1.2)) : .036, R = 1 / (abs(X / wx) ** 2.7 + abs(Y / wy) ** 2.7) ** (1 / 2.7), r = 1 / Math.hypot(X / .0315, Y / .0245); return [...skin(s * EYE + X * lerp(r, R, v), Y * lerp(r, R, v) - .001, .006 + .003 * sin(PI * v)), .84 + .16 * v] })
      rimAt(S, s, c[3])
    })
    for (let i = 0; i < 4; i++) S.tube('cloth', [[.1, .04, .084], [.132 + i * .008, .085 + i * .014, .07 - i * .016], [.142 + i * .018, .15 - i * .014, .05 - i * .026]], [.005, .016, .001], { tint: i % 2 ? c[3] : W, flat: .24, n: 7 })
    S.ball('gloss', [0, .014, .1325], [.0085, .011, .006], { tint: accent(c) })
  },
}
const rimAt = (S, s, tint) => S.tube('metal', [...circlePath(1, 16), [1, 0], circlePath(1, 16)[1]].map(([x, y]) => { const px = s * EYE + x * .032, a = Math.asin(clamp(px / .127, -1, 1)); return [px, y * .025 - .001, .1225 * cos(a) ** .82 + .006] }), .0022, { tint, n: 5, steps: 36, up: [0, 0, 1] })

// ---------- 頸部 ----------

// 項鍊、獎牌、毛巾直接用真人身上的位置畫（P.on('real')，單位公尺），壓在最外面那件衣服上。
const V3 = p => new T.Vector3(p[0], p[1], p[2]), minus = (a, b) => a.map((v, i) => v - b[i])
const surfaceOf = P => {
  const top = P.top, chest = refit(P.fit, top ? 'front' : 'under', 0, top ? { torso: top } : {})
  return { chest, neck: (t, d, l) => P.fit.neckPoint(t, d, l + (top ? shellAt(P.fit, top, t, d) * ease(d, -.014, .004) + .0014 : .0015)), side: (a, y, l) => P.fit.torsoPoint(a, y, l + (top ? 0 : .002), top?.grid) }
}
// 一條線上的位置、法線和方向，用來排珠子、鍊子和緞帶。
const track = list => list.map((q, i) => { const n = V3(minus(q.up, q.p)).normalize(), d = V3(minus(list[min(list.length - 1, i + 1)].p, list[max(0, i - 1)].p)).normalize(), b = new T.Vector3().crossVectors(n, d).normalize(); return { p: q.p, n, d, b } })
// 從後頸繞過鎖骨垂到胸前，low 是最低點。
const necklace = (P, low, { n = 60, lift = .003, bow: sharp = 1.4, turn = 1.2, out = .016 } = {}) => {
  const { chest, neck } = surfaceOf(P), at = (a, l) => {
    const s = a < 0 ? -1 : 1, u = abs(a) / (PI / 2)
    if (u >= 1) return neck(s * lerp(turn, PI, u - 1), lerp(out, .004, u - 1), l)
    const c = neck(s * turn, out, l), x = c[0] * sin(u * PI / 2), y = low + (c[1] - .94 - low) * sin(u * PI / 2) ** sharp, q = chest(x, y, l)
    return q.map((v, i) => lerp(v, c[i], ease(u, .82, 1)))
  }
  return track(steps(-PI, PI, n + 1).map(a => ({ p: at(a, lift), up: at(a, lift + .01) })))
}
const place = (S, { p, n, d, b }, lift = 0, spin = 0) => { const m = new T.Matrix4().makeBasis(b, d, n).setPosition(p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift); S.pin = spin ? m.multiply(new T.Matrix4().makeRotationY(spin)) : m; return S }
const lying = (S, P, x, y, lift = 0, turn = 0) => { const { chest } = surfaceOf(P), p = chest(x, y, .002), n = V3(minus(chest(x, y, .012), p)).normalize(), d = new T.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), b = new T.Vector3().crossVectors(d, n).normalize(); S.pin = new T.Matrix4().makeBasis(b, d, n).setPosition(p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift).multiply(new T.Matrix4().makeRotationZ(turn)); return S }
const ribbonOn = (S, line, w, { tint = '#fff', bucket = 'cloth', lift = .001, wave = 0 } = {}) => S.sheet(bucket, 6, line.length - 1, (u, v, i, j) => { const { p, n, b } = line[j], x = (u - .5) * (typeof w === 'function' ? w(v) : w), h = lift + .0016 * sin(PI * u) + wave * sin(u * 7 + v * 5); return [p[0] + b.x * x + n.x * h, p[1] + b.y * x + n.y * h, p[2] + b.z * x + n.z * h, .94 + .06 * sin(PI * u)] }, { tint, uv: (u, v) => [u * .05, v * .6] })
const beadsOn = (S, bucket, line, r, tint, o = {}) => line.slice(0, -1).forEach(({ p, n }, i) => { const k = r * (o.size?.(i, line.length) ?? 1); S.ball(bucket, [p[0] + n.x * k, p[1] + n.y * k, p[2] + n.z * k], k, { tint: typeof tint === 'function' ? tint(i) : tint, n: o.n ?? 10, m: o.m ?? 7 }) })
const cord = (S, line, r, o) => S.tube(o.bucket ?? 'metal', line.map(({ p, n }) => [p[0] + n.x * r, p[1] + n.y * r, p[2] + n.z * r]), r, { n: 7, steps: line.length, up: [0, 1, 0], ...o })
const NECKS = {
  chain(P) {
    const S = P.on('real'), line = necklace(P, .415, { n: 66, lift: .002 })
    line.slice(0, -1).forEach((q, i) => { place(S, q, .0042, i % 2 ? 1.15 : 0); S.ring('metal', [0, 0, 0], .0056, .0021, { tint: P.c[0], rot: [PI / 2, 0, 0], n: 14, m: 7, sy: 1.5 }) })
    S.free(); lying(S, P, 0, .402, .008); S.ball('metal', [0, 0, 0], .0125, { tint: P.c[0], n: 16, m: 12 }); S.free()
  },
  medal(P) {
    const S = P.on('real'), { c } = P, tint = c[4] === c[0] || c[4] === W ? '#d63c3a' : c[4], line = necklace(P, .372, { n: 64, bow: 1.05, out: .02 })
    ribbonOn(S, line, .025, { tint }); ribbonOn(S, line, .0065, { tint: W, lift: .0022 })
    lying(S, P, 0, .338, .006); S.prism('metal', circlePath(.034, 40), .0075, { tint: GOLD, bevel: .0026 }); S.prism('main', circlePath(.0262, 36), .0098, { bevel: .0016 }); S.prism('metal', starPath(.0168), .013, { tint: GOLD, bevel: .002 }); S.ring('metal', [0, .036, 0], .006, .0016, { tint: GOLD, rot: [PI / 2, 0, 0], n: 16 }); S.free()
  },
  bowtie(P) { const S = P.on('real'), y = P.g === 'f' ? .535 : .54; lying(S, P, 0, y, .012); both(s => S.ball('main', [s * .03, 0, 0], [.027, .0195, .0105], { n: 16, m: 10, warp: a => 1 - .42 * Math.exp(-(((a + s * PI / 2) / .7) ** 2)) })); S.ball('main', [0, 0, .004], [.0095, .0115, .0095], { n: 12, m: 8 }); S.free(); cord(S, necklace(P, y, { n: 40, bow: 1, out: .006, turn: 1 }), .0036, { bucket: 'main', flat: .6 }) },
  tie(P) {
    const S = P.on('real'), { chest } = surfaceOf(P), y0 = P.g === 'f' ? .53 : .535, long = track(steps(0, 1, 22).map(v => { const y = lerp(y0 - .018, .125, v); return { p: chest(0, y, .005), up: chest(0, y, .015) } }))
    ribbonOn(S, long, v => (v > .93 ? lerp(.073, .004, (v - .93) / .07) : lerp(.029, .073, v ** .8)), { bucket: 'main2', lift: .002 })
    lying(S, P, 0, y0 - .004, .006); S.sheet('main2', 10, 5, (u, v) => { const k = 2 * u - 1, h = lerp(.0205, .0135, v); return [k * h, lerp(.016, -.017, v), .011 * Math.sqrt(max(0, 1 - k * k))] }); S.free()
    cord(S, necklace(P, y0 + .008, { n: 44, bow: 1, out: .006, turn: 1 }), .0055, { bucket: 'main', flat: .55 })
  },
  towel(P) {
    const S = P.on('real'), { chest, neck } = surfaceOf(P), side = P.g === 'f' ? .078 : .088, at = (v, l) => { const s = v < 0 ? -1 : 1, k = abs(v); if (k < .4) return neck(s * lerp(PI, 1.32, k / .4) + (s < 0 ? TAU : 0), .02, l); const q = chest(s * (side + .012 * (k - .4)), lerp(.555, .2, (k - .4) / .6), l), c = neck(s * 1.32, .02, l); return q.map((x, i) => lerp(c[i], x, ease(k, .4, .52))) }
    const line = track(steps(-1, 1, 56).map(v => ({ p: at(v, .004), up: at(v, .014) })))
    ribbonOn(S, line, .078, { bucket: 'main2', lift: .003, wave: .0022 })
    for (const k of [1, 2]) for (const part of [line.slice(k, k + 2), line.slice(-k - 2, -k)]) ribbonOn(S, part, .079, { tint: accent(P.c), lift: .0055 })
  },
  headphones(P) {
    const S = P.on('real'), { c } = P, { neck } = surfaceOf(P)
    const band = track(steps(.74, TAU - .74, 40).map(t => ({ p: neck(t, .022, .009), up: neck(t, .022, .02) })))
    cord(S, band, .0085, { bucket: 'main', flat: .7, n: 10 }); cord(S, band.slice(8, -7), .0098, { bucket: 'cloth', flat: .62, tint: accent(c), n: 10 })
    both(s => { const p = neck(s * .66, .05, .012), n = V3(minus(neck(s * .66, .05, .03), p)).normalize(), d = new T.Vector3(-s * .35, .9, .1).addScaledVector(n, -(-s * .35 * n.x + .9 * n.y + .1 * n.z)).normalize(), b = new T.Vector3().crossVectors(d, n); S.pin = new T.Matrix4().makeBasis(b, d, n).setPosition(...p); S.prism('cloth', circlePath(.036, 30, 1.12), .016, { tint: shade(c[1], .6), bevel: .006 }); S.pin.multiply(new T.Matrix4().makeTranslation(0, 0, .012)); S.prism('main', circlePath(.033, 30, 1.1), .016, { bevel: .006 }); S.prism('gloss', circlePath(.02, 24), .021, { tint: accent(c), bevel: .003 }); S.free() })
  },
  dogtag(P) { const S = P.on('real'); beadsOn(S, 'metal', necklace(P, .4, { n: 120, bow: 1.15, lift: .001 }), .0019, '#cfd4dc', { n: 7, m: 5 }); for (const k of [0, 1]) { lying(S, P, .006 * k, .374 - k * .008, .003 + k * .0032, k * .22); S.prism('main', roundRect(.0135, .0225, .0105), .003, { bevel: .001 }); S.free() } },
  pearls(P) { beadsOn(P.on('real'), 'gloss', necklace(P, .497, { n: 46, bow: 1.7 }), .0072, P.c[0] === '#f6f5f1' ? '#fdf8f2' : P.c[0], { size: (i, n) => .74 + .46 * cos((i / n - .5) * TAU * .5) ** 2, n: 14, m: 10 }) },
  choker(P) { const S = P.on('torso'); S.loft('main', [[.634, .0545, .0555, .003], [.632, .057, .058, .003], [.614, .058, .059, .002], [.612, .0555, .0565, .002]], { n: 28 }); S.ball('gloss', [0, .612, .066], [.009, .012, .007], { tint: accent(P.c) }); S.ring('metal', [0, .612, .064], .0115, .0024, { tint: GOLD, rot: [PI / 2, 0, 0], n: 16 }) },
  ribbon(P) { const S = P.on('torso'); S.at(...surface('f', 0, .548, .038)); bowMain(S, .052, P.c); S.free() },
  scarf(P) { const S = P.on('torso'), { g } = P; S.ring('main', [0, .592, .004], .082, .031, { n: 36, m: 10, flat: 1, sy: .98 }); S.ring('main', [0, .572, .006], .096, .024, { n: 36, m: 9, sy: .94 }); S.tube('main', [[.05, .575, .088], surface(g, .3, .46, .036), surface(g, .28, .32, .036), surface(g, .3, .2, .036)], [.026, .036, .038, .038], { flat: .3, n: 9, steps: 18, up: [0, 0, 1] }); for (let i = 0; i < 6; i++) { const p = surface(g, .3 + (i - 2.5) * .06, .19, .036); S.tube('cloth', [p, [p[0], p[1] - .03, p[2]]], .0035, { tint: P.c[0], n: 5 }) } },
  pendant(P) { const S = P.on('real'); cord(S, necklace(P, .438, { n: 70, bow: 1.25, lift: .001 }), .0014, { tint: GOLD }); lying(S, P, 0, .42, .005); S.prism('main', heartPath(.0165, 30), .009, { bevel: .0035 }); rim(S, heartPath(.0178, 30), .0016, GOLD, 'metal'); S.free() },
}

// ---------- 背部 ----------

// 翅膀各做一片，由外觀模組拍動。at 是背上的轉軸。
const wings = (P, make, o = {}) => both(s => { const part = new Shape([s * .05, REST.torso[1] + .42, -.14]); make(part, s); P.spin.push({ part, bone: 'torso', at: [s * .04, .4, P.g === 'f' ? -.108 : -.138], kind: 'wing', s, ...o }) })
// 一根羽毛：中間鼓起、尾端圓，從 at 沿 angle 往外長。
const plume = (S, bucket, s, [x, y, z], angle, l, w, tint, tip, curl = .16) => S.sheet(bucket, 4, 7, (u, v) => {
  const a = angle - curl * v, c = (u - .5) * 2, k = w * (v < .72 ? .42 + .58 * ease(v, 0, .55) : Math.sqrt(max(0, 1 - ((v - .72) / .28) ** 2))), d = v * l
  return [s * (x + cos(a) * d - sin(a) * c * k), y + sin(a) * d + cos(a) * c * k, z - .02 * v - .007 * (1 - c * c), .93 + .07 * (1 - abs(c)) - .1 * (1 - v), tip ? blend(tint, tip, v ** 2.4) : tint]
})
const feathered = (S, s, tint, edge, size = 1) => {
  const arm = t => { const u = t * 1; return [(.02 + .43 * u) * size, (u < .45 ? .2 * ease(u, 0, .45) : .2 - .07 * ease(u, .45, 1)) * size, -.012 - .03 * u] }
  S.tube('main', steps(0, 1, 7).map(t => { const [x, y, z] = arm(t); return [s * x, y, z] }), [.022, .026, .022, .013], { n: 9, steps: 20 })
  for (let i = 0; i < 9; i++) { const t = i / 8, b = arm(.5 + .5 * t); plume(S, 'main2', s, [b[0], b[1], b[2] - .004 * i * .4], lerp(-1.38, -.12, t ** 1.15), lerp(.31, .37, sin(PI * (t * .8 + .1))) * size, .03 * size, '#fff', edge) }
  for (let i = 0; i < 8; i++) { const t = i / 7, b = arm(.06 + .46 * t); plume(S, 'main2', s, [b[0], b[1] - .01, b[2] - .006], lerp(-1.86, -1.42, t), lerp(.15, .29, t) * size, .031 * size, '#fff', edge) }
  for (const [n, l, z, k] of [[11, .17, .013, 1], [11, .17, -.024, 1], [10, .09, .021, .97], [10, .09, -.033, .97]]) for (let i = 0; i < n; i++) { const t = i / (n - 1), b = arm(.04 + .94 * t); plume(S, 'cloth', s, [b[0], b[1] + .006, b[2] + z], lerp(-1.8, -.4, t ** 1.2), l * (.7 + .5 * sin(PI * t)) * size, .025 * size, shade(tint, k), blend(tint, edge, .3)) }
}
const membrane = (S, s, bones, { bucket = 'main2', claw = '#e9e2d2', size = 1 } = {}) => {
  const root = [0, 0, 0], elbow = [s * .17 * size, .17 * size, -.04], tips = bones.map(([x, y]) => [s * x * size, y * size, -.055])
  S.tube('main', [root, elbow], [.021, .017], { n: 9 })
  tips.forEach((t, i) => S.tube('main', [elbow, [lerp(elbow[0], t[0], .5) + s * .02, lerp(elbow[1], t[1], .5) + .02, -.06], t], [.014, .009, .0025], { n: 7 }))
  const edge = [...tips, [s * .03, -.16 * size, -.02]]
  for (let i = 0; i < edge.length - 1; i++) S.sheet(bucket, 6, 6, (u, v) => { const a = edge[i], b = edge[i + 1], sag = .3 * sin(PI * u), x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u), k = v * (1 - sag * .62); const o = i === edge.length - 2 ? [lerp(elbow[0], root[0], u), lerp(elbow[1], root[1], u)] : elbow; return [lerp(o[0], x, k), lerp(o[1], y, k), -.045 - .02 * sin(PI * v), 1 - .2 * abs(sin(PI * u))] })
  S.tube('cloth', [elbow, [elbow[0] + s * .012, elbow[1] + .05 * size, -.03]], [.012, .001], { tint: claw, n: 7 })
}
const smooth = (points, n) => { const last = points.length - 1; return Array.from({ length: n }, (_, i) => { const t = i / (n - 1) * last, k = min(last - 1, Math.floor(t)), f = t - k, p = j => points[clamp(j, 0, last)], [a, b, c, d] = [p(k - 1), p(k), p(k + 1), p(k + 2)]; return [0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f ** 3)) }) }
// 從翅根展開的薄翼，外圈一道深色邊、裡面有翅脈。
const flutter = (S, s, points, z, { tint = '#fff', rim: border, veins, scallop = .012 }) => {
  const n = 30, edge = smooth(points, n + 1).map(([x, y], i) => { const k = 1 - scallop * (.5 - .5 * cos(i / n * TAU * 6)) / Math.hypot(x, y); return [x * k, y * k] }), at = (u, v) => { const [x, y] = edge[Math.round(u * n)]; return [s * x * v, y * v, z - .03 * v * v] }
  S.sheet('main2', n, 7, (u, v) => [...at(u, v * .9), .78 + .22 * v], { tint })
  S.sheet('cloth', n, 2, (u, v) => at(u, lerp(.88, 1, v)), { tint: border })
  for (const u of veins) S.tube('cloth', steps(.06, .93, 6).map(v => { const p = at(u, v); return [p[0], p[1], p[2] + .001] }), .0032, { tint: border, n: 5, flat: .6 })
}
const BACKS = {
  cape(P) { // 披風：肩上一圈披領，胸前用鍊子扣住
    const { c, g } = P, long = g === 'f' ? .62 : .94
    P.capes.push({ tint: '#fff', len: long, wide: g === 'f' ? .42 : .52, bucket: 'main2' })
    around(P, 'main2', [[.082, .0215], [.081, .0245], [.055, .024], [.02, .0205], [-.004, .0205], [-.02, .0175], [-.0215, .0145]], { from: .8, to: TAU - .8, n: 84, tint: '#fff', warp: (q, u, v, j) => { q[2] += .0016 * cos(q[0] * 17) * (j < 4 ? 1 : 0) } })
    const S = P.on('real'), { chest, neck } = surfaceOf(P), pin = s => neck(s * .92, .03, .02), a = pin(-1), b = pin(1), low = chest(0, .475, .014)
    S.tube('metal', steps(-1, 1, 11).map(t => { const k = 1 - t * t; return [lerp(a[0], b[0], (t + 1) / 2), lerp((a[1] + b[1]) / 2, low[1], k), lerp(a[2], low[2], k ** .8)] }), .0034, { tint: accent(c), n: 7, steps: 40, up: [0, 1, 0] })
    both(s => { const p = pin(s); S.ball('metal', p, [.014, .014, .009], { tint: accent(c), n: 16, m: 10 }); S.ball('gloss', [p[0], p[1], p[2] + .006], [.0068, .0068, .005], { tint: c[1], n: 12, m: 8 }) })
  },
  backpack(P) {
    const { c, g } = P, S = P.on('torso'), w = g === 'f' ? .2 : .26, h = g === 'f' ? .24 : .33
    S.box('main', [0, .31, -.215], [w, h, .13], { bevel: .038 }); S.box('main', [0, .25, -.292], [w * .72, h * .44, .045], { bevel: .016 }); S.box('cloth', [0, .31 + h * .28, -.284], [w * .7, .008, .006], { tint: accent(c) }); S.tube('cloth', [[-.03, .31 + h / 2, -.2], [0, .345 + h / 2, -.2], [.03, .31 + h / 2, -.2]], .006, { tint: c[1], n: 6 })
    const R = P.on('real'), { chest, neck, side } = surfaceOf(P), x = g === 'f' ? .082 : .098
    both(s => {
      const at = l => [neck(s * (PI - .52), .075, l + .006), neck(s * 2.35, .06, l), neck(s * 1.62, .05, l), neck(s * 1.12, .052, l), chest(s * x, .47, l), chest(s * (x + .004), .41, l), chest(s * (x + .02), .34, l), side(s * 1.3, .27, l), side(s * 1.9, .22, l), side(s * 2.45, .19, l + .004)], smoothed = l => { const curve = new T.CatmullRomCurve3(at(l).map(V3)); return steps(0, 1, 44).map(t => curve.getPoint(t).toArray()) }, a = smoothed(.005), b = smoothed(.016), line = track(a.map((p, i) => ({ p, up: b[i] })))
      ribbonOn(R, line, v => lerp(.036, .02, ease(v, .55, .75)), { tint: shade(c[0], .72), lift: .004 }); ribbonOn(R, line.slice(3, 26), .024, { tint: shade(c[0], .9), lift: .0068 })
      place(R, line[27], .008); R.box('cloth', [0, 0, 0], [.03, .017, .005], { tint: '#26232b', bevel: .0015 }); R.free()
    })
  },
  angelwings: P => wings(P, (S, s) => feathered(S, s, '#ffffff', P.c[1], P.g === 'f' ? .98 : 1.1)),
  demonwings: P => wings(P, (S, s) => membrane(S, s, [[.42, .33], [.5, .1], [.42, -.1], [.25, -.2]], { claw: P.c[3], size: 1.02 })),
  dragonwings: P => wings(P, (S, s) => { membrane(S, s, [[.4, .42], [.56, .2], [.52, -.04], [.36, -.2], [.2, -.25]], { claw: P.c[3], size: 1.12 }); for (let i = 0; i < 4; i++) S.tube('metal', [[s * (.03 + i * .042), .03 + i * .042, -.02], [s * (.025 + i * .042), .075 + i * .046, -.034]], [.009, .001], { tint: P.c[3], n: 6 }) }),
  mechwings: P => wings(P, (S, s) => { S.box('metal', [s * .03, .02, -.02], [.07, .1, .05], { tint: '#6d7482', bevel: .01 }); for (let i = 0; i < 5; i++) { const a = lerp(1.02, -.62, i / 4), l = .46 - abs(i - 1.2) * .05; S.at(s * .05, .03, -.03 - i * .006, 0, 0, s > 0 ? a : PI - a); S.prism('main', [[.05, -.03], [l * .8, -.034], [l, .012], [l * .72, .034], [.05, .022]], .012, { bevel: .004 }); S.tube('glow', [[.08, -.002, .009], [l * .82, .002, .009]], .0034, { tint: P.c[2], n: 5 }); S.free() } }, { stiff: true }),
  butterfly: P => wings(P, (S, s) => {
    const dark = shade(P.c[1], .36), dot = accent(P.c)
    flutter(S, s, [[.01, .03], [.07, .19], [.2, .34], [.36, .43], [.47, .4], [.48, .28], [.42, .15], [.3, .05], [.12, -.01], [.01, -.01]], -.012, { rim: dark, veins: [.24, .4, .56, .72] })
    flutter(S, s, [[.01, 0], [.14, -.01], [.29, -.04], [.35, -.14], [.31, -.25], [.24, -.31], [.215, -.42], [.18, -.3], [.09, -.19], [.01, -.04]], -.03, { tint: '#eee', rim: dark, veins: [.3, .46, .62], scallop: .02 })
    for (const [x, y, r] of [[.385, .335, .017], [.425, .275, .0145], [.4, .205, .0125], [.3, -.17, .015], [.265, -.24, .0125]]) for (const z of [.004, -.05]) { S.at(s * x, y, z - .022); S.prism('gloss', circlePath(r, 14), .003, { tint: W }); S.free() }
    for (const [x, y, r] of [[.26, .24, .036], [.2, -.13, .03]]) for (const z of [.006, -.04]) { S.at(s * x, y, z - .014); S.prism('gloss', circlePath(r, 20), .003, { tint: dot }); S.prism('gloss', circlePath(r * .5, 16), .005, { tint: dark }); S.free() }
  }, { fast: 1 }),
  fairy: P => wings(P, (S, s) => {
    for (const [ang, l, w] of [[1.02, .54, .1], [.46, .47, .092], [-.52, .34, .076]]) {
      const at = (u, v) => { const x = v * l, y = u * w * sin(PI * v ** .72) ** .85; return [s * (x * cos(ang) - y * sin(ang)), x * sin(ang) + y * cos(ang), -.02 - .035 * v] }
      S.sheet('gauze', 10, 14, (u, v) => at(u * 2 - 1, v), { tint: blend(P.c[0], '#ffffff', .4) })
      S.tube('glow', steps(0, 1, 7).map(v => at(0, v * .96)), .0032, { tint: P.c[2], n: 5 })
      for (const k of [-1, 1]) { S.tube('glow', steps(0, 1, 13).map(v => at(k, v)), .0042, { tint: blend(P.c[3], '#ffffff', .35), n: 5, steps: 28 }); for (const v of [.35, .55]) S.tube('glow', [at(0, v), at(k * .5, v + .1), at(k * .94, v + .16)], .002, { tint: P.c[2], n: 4 }) }
    }
  }, { fast: 1.6 }),
  bigbow(P) { const S = P.on('torso'); S.at(0, .13, -.15, 0, PI, 0); bowMain(S, .17, P.c); S.free() },
  halo(P) { const part = new Shape([0, REST.head[1] + .3, 0]); part.ring('main', [0, 0, 0], .118, .0125, { n: 52, m: 10 }); part.ring('glow', [0, 0, 0], .118, .0045, { tint: P.c[2], n: 52, m: 6, flat: 3.4 }); P.spin.push({ part, bone: 'head', at: [0, .285, -.02], kind: 'halo' }) },
}

// ---------- 手腕 ----------

const cuffAt = (P, s, y, h, k, tint, bucket = 'cloth', o = {}) => { const S = P.on('fore', s), t = 1 + -y / BONE.fore, r = armAt(P.g, t) + k; S.loft(bucket, [[y + h / 2, r - .004], [y + h / 2 - .003, r + .002], [y, r + .004], [y - h / 2 + .003, r + .002], [y - h / 2, r - .004]], { n: 22, tint, ...o }); return r }
const WRISTS = {
  sweatband(P) { both(s => { cuffAt(P, s, -.262, .066, .012, '#fff', 'main'); cuffAt(P, s, -.262, .016, .0145, P.c[3]) }) },
  watch(P) { const r = cuffAt(P, 1, -.272, .026, .009, shade(P.c[1], .9), 'gloss'), S = P.on('fore', 1); S.at(r + .003, -.272, .004, 0, PI / 2, 0); S.prism('main', circlePath(.024, 24), .014, { bevel: .004 }); S.prism('cloth', circlePath(.017, 20), .0165, { tint: W }); S.box('cloth', [0, .004, .0095], [.0022, .011, .002], { tint: INK }); S.box('cloth', [.004, 0, .0095], [.009, .0022, .002], { tint: INK }); S.free() },
  beads(P) { ringOf(P, 1, -.275, 15, .0082, 'main') },
  spikes(P) { both(s => { const r = cuffAt(P, s, -.262, .05, .01, '#fff', 'main'), S = P.on('fore', s); for (let i = 0; i < 9; i++) { const a = TAU * i / 9; S.tube('metal', [[r * sin(a), -.262, r * cos(a)], [(r + .024) * sin(a), -.262, (r + .024) * cos(a)]], [.0095, .001], { tint: '#dfe3ea', n: 7 }) } }) },
  bangle(P) { const r = cuffAt(P, 1, -.262, .036, .013, '#fff', 'main'), S = P.on('fore', 1); for (const y of [-.245, -.279]) S.ring('metal', [0, y, 0], r + .001, .0032, { tint: P.c[3], n: 26, m: 6 }); S.at(r + .004, -.262, 0, 0, PI / 2, 0); S.ball('gloss', [0, 0, 0], [.012, .014, .008], { tint: accent(P.c) }); S.free() },
  charm(P) { const S = P.on('fore', 1); S.ring('metal', [0, -.272, 0], armAt('f', 1.83) + .007, .0028, { tint: GOLD, n: 26, m: 6 }); [[0, heartPath(.0125)], [1.3, starPath(.0145)], [2.6, circlePath(.01, 16)], [4, heartPath(.011)], [5.2, starPath(.012)]].forEach(([a, d], i) => { const r = armAt('f', 1.83) + .012; S.at(r * sin(a), -.292, r * cos(a), 0, a, 0); S.prism('gloss', d, .005, { tint: [accent(P.c), '#ffd23f', W][i % 3], bevel: .0015 }); S.free() }) },
  pearlbracelet(P) { ringOf(P, 1, -.272, 14, .0088, 'gloss', P.c[0]) },
  scrunchie(P) { const S = P.on('fore', 1), r = armAt('f', 1.82) + .012; S.sheet('main', 54, 9, (u, v) => { const a = TAU * u, b = TAU * v, k = .0145 * (1 + .22 * sin(a * 12)); return [(r + k * cos(b)) * sin(a), -.268 - k * 1.2 * sin(b), (r + k * cos(b)) * cos(a), .9 + .12 * sin(a * 12)] }, { wrap: true }) },
}
function ringOf(P, s, y, n, r, bucket, tint = '#fff') { const S = P.on('fore', s), R = armAt(P.g, 1 - y / BONE.fore) + r * .7; for (let i = 0; i < n; i++) { const a = TAU * i / n; S.ball(bucket, [R * sin(a), y, R * cos(a)], r, { tint, n: 10, m: 7 }) } }

// ---------- 手套 ----------

const stitch = (S, pts, tint, r = .0028) => S.tube('cloth', pts, [.0004, r, r, r, .0004], { tint, n: 5 })
function leatherMitt(P, { wide = 1, tall = 1, thick = 1, fingers = true } = {}) {
  const S = P.on('mitt'), { c } = P, dark = shade(c[1], .8)
  S.ball('main', [0, .025, -.004], [.104 * wide, .11 * tall, .055 * thick], { n: 22, m: 14 })
  S.ball('gloss', [.011, .035, .023 * thick], [.074 * wide, .08 * tall, .034 * thick], { tint: dark, n: 18, m: 12 })
  S.ball('main', [-.088 * wide, .05, .026], [.038, .106 * tall, .046], { rot: [.19, 0, .46], n: 14, m: 10 })
  if (fingers) for (let i = 0; i < 4; i++) { const x = (.043 * i - .021) * wide, y = (.105 - 2.4 * x * x) * tall; S.ball('main', [x, y, -.001], [.029, .098 * tall, .038], { rot: [.29, 0, -x * 2.1], n: 12, m: 10 }); stitch(S, [[x * .68, .053, -.05], [x, .115, -.033], [x * 1.08, y + .05 * tall, -.026], [x * 1.12, y + .084 * tall, .002]], dark, .0032) }
  for (let i = 0; i < 4; i++) S.box('gloss', [-.071 * wide, .087 + i * .021, .044], [.089, .015, .011], { tint: c[1], rot: [0, .39, .35] })
  for (let i = 0; i < 3; i++) S.box('main', [(-.095 + i * .023) * wide, .116, .046 - i * .007], [.012, .093, .01], { rot: [.17, .13, .26] })
  stitch(S, [[-.125 * wide, .124, .063], [-.08, .16, .059], [-.016, .174, .034]], c[3], .0042)
  S.box('gloss', [0, -.024, -.071], [.135 * wide, .047, .026], { tint: dark }); S.box('cloth', [0, -.024, -.087], [.063, .032, .006], { tint: c[4] === c[0] ? c[3] : c[4] }); pawMark(S, [0, -.024, -.092], [0, PI, 0], .012, c[3] === c[4] ? W : c[3])
}
const GLOVES = {
  mitt: P => leatherMitt(P),
  catcher(P) { const S = P.on('mitt'), { c } = P; S.ball('main', [0, .035, -.004], [.128, .132, .062], { n: 26, m: 16 }); S.ring('main', [0, .035, .02], .098, .034, { rot: [PI / 2, 0, 0], n: 34, m: 12 }); S.ball('gloss', [0, .035, .026], [.072, .074, .022], { tint: shade(c[1], .72), n: 20, m: 12 }); for (let i = 0; i < 16; i++) { const a = TAU * i / 16; S.ball('cloth', [cos(a) * .104, .035 + sin(a) * .104, .05], .006, { tint: c[3], n: 7, m: 5 }) } S.ball('main', [-.108, .03, .02], [.036, .088, .044], { rot: [0, 0, .5], n: 12, m: 9 }); S.box('gloss', [0, -.02, -.078], [.15, .05, .024], { tint: shade(c[1], .7) }) },
  first(P) { leatherMitt(P, { tall: 1.24, wide: .92, fingers: false }); const S = P.on('mitt'); S.ball('main', [.012, .1, -.002], [.078, .13, .044], { rot: [.2, 0, -.05], n: 18, m: 12 }); for (const x of [-.02, .02, .055]) stitch(S, [[x, .03, -.05], [x * 1.1, .13, -.04], [x, .222, .004]], shade(P.c[1], .8), .003) },
  paw(P) { const S = P.on('mitt'), pad = P.c[0] === '#ffb3c9' ? '#ff7fa0' : '#ff9fbc'; S.ball('main', [0, .035, -.006], [.118, .114, .066], { n: 24, m: 15, warp: (a, b) => 1 + .02 * sin(a * 9 + b * 7) }); for (const [x, y] of [[-.083, .112], [-.031, .146], [.031, .146], [.083, .112]]) { S.ball('main', [x, y, .006], [.036, .04, .038], { n: 13, m: 9 }); S.ball('gloss', [x, y + .002, .036], [.019, .022, .011], { tint: pad, n: 10, m: 7 }) } S.at(0, .024, .052); S.prism('gloss', heartPath(.046, 28), .02, { tint: pad, bevel: .008 }); S.free(); S.ring('main', [0, -.062, -.006], .056, .02, { n: 26, m: 9 }) },
  heart(P) { const S = P.on('mitt'), { c } = P; S.at(0, .045, 0); S.prism('main', heartPath(.138, 40), .076, { bevel: .03 }); S.prism('gloss', heartPath(.09, 34).map(([x, y]) => [x, y - .002]), .088, { tint: shade(c[1], .9), bevel: .01 }); S.free(); bow(S, [-.06, .13, .052], .034, W, { tails: false }); S.ring('cloth', [0, -.07, -.004], .05, .013, { tint: W, n: 24 }) },
  gauntlet(P) { ironHand(P.on('mitt'), P, 1, 1.75, [0, .02, 0]); P.iron = true },
}
export function ironHand(S, P, s, k, [x, y, z]) {
  const { c } = P
  S.at(x, y, z, 0, 0, 0, k)
  S.ball('main', [0, 0, -.004], [.046, .05, .036], { n: 16, m: 11 })
  for (let i = 0; i < 4; i++) { const yy = (1.5 - i) * .023; for (let j = 0; j < 3; j++) S.ball('main', [-s * (.006 + j * .016), yy, .026 - j * j * .008], [.013, .0125, .0125], { n: 9, m: 7 }); S.ball('metal', [-s * .002, yy, .036], [.007, .006, .006], { tint: c[3], n: 7, m: 5 }) }
  S.ball('main', [s * .016, .026, .024], [.017, .034, .019], { rot: [0, s * .2, s * .68] })
  S.free()
}

// ---------- 球棒 ----------

const KNOB = [[-.133, .001], [-.131, .023], [-.115, .023], [-.111, .016]]
const stick = (S, bucket, rows, o) => S.loft(bucket, rows.slice().reverse(), { n: 26, ...o })
const grip = (S, tint, wrap, from = -.108, to = .108, r = .0172) => { S.loft('cloth', [[to, r], [from, r]], { n: 18, tint }); for (let i = 0; i < 12; i++) S.ring('cloth', [0, lerp(from + .008, to - .008, i / 11), 0], r - .0006, .0022, { tint: wrap ?? shade(tint, 1.35), n: 18, m: 5, rot: [.16, 0, 0] }) }
const barrel = (r = .036, end = .758) => [...KNOB, [.116, .016], [.319, r * .56], [.5, r * .9], [.573, r], [end - .034, r], [end - .014, r], [end - .005, r * .94], [end - .001, r * .8], [end, .001]]
const hoop = (S, y, r, h, tint, bucket = 'gloss') => S.loft(bucket, [[y + h / 2, r], [y - h / 2, r]], { n: 26, tint })
const mark = (S, y, r, tint) => pawMark(S, [0, y, r], [0, 0, 0], .016, tint, 'gloss')
const sideWing = (S, y, size, tint) => both(s => { for (let i = 0; i < 4; i++) S.tube('cloth', [[s * .012, y - i * .008, 0], [s * size * (.6 - i * .1), y + size * (.34 - i * .16), -.004], [s * size * (1 - i * .17), y + size * (.4 - i * .3), 0]], [.006, .015, .001], { tint: i ? shade(tint, 1 - i * .05) : tint, flat: .3, n: 7, up: [0, 0, 1] }) })
const BATS = {
  wood(P) { const S = P.on('bat'); stick(S, 'main', barrel()); grip(S, P.c[4] === P.c[0] ? INK : P.c[4] === W ? P.c[3] : INK); hoop(S, .5, .0335, .01, P.c[3]); mark(S, .56, .0362, P.c[3]) },
  metal(P) { const S = P.on('bat'); stick(S, 'main', barrel(.037)); grip(S, INK); for (const y of [.42, .45]) hoop(S, y, lerp(.0285, .031, (y - .42) / .03) + .0006, .012, P.c[3], 'metal'); hoop(S, .744, .0375, .018, shade(P.c[1], .8)); mark(S, .59, .0372, P.c[3]) },
  pro(P) { const S = P.on('bat'); stick(S, 'main', barrel(.0385, .79)); grip(S, '#3a2a20', '#5a4433'); for (const [y, h] of [[.505, .012], [.53, .034], [.558, .01]]) hoop(S, y, .0372, h, h > .02 ? shade(P.c[1], .7) : P.c[3]); mark(S, .62, .0387, P.c[3]) },
  fat(P) { const S = P.on('bat'); stick(S, 'main', [...KNOB, [.1, .017], [.24, .027], [.38, .052], [.5, .067], [.62, .068], [.7, .06], [.745, .04], [.76, .018], [.764, .001]]); grip(S, INK, undefined, -.108, .09); S.at(0, .57, .066); S.prism('gloss', starPath(.028), .012, { tint: P.c[3], bevel: .003 }); S.free() },
  bamboo(P) { const S = P.on('bat'), rows = [[-.133, .001], [-.131, .022]]; for (let i = 0; i < 6; i++) { const y0 = -.12 + i * .147, r = lerp(.019, .036, clamp((y0 + .1) / .6)); rows.push([y0, r + .003], [y0 + .012, r], [y0 + .13, r + .0012]) } rows.push([.756, .034], [.758, .001]); stick(S, 'main', rows); grip(S, '#3a3b2c', '#6f7352', -.112, .06, .022); for (const y of [.33, .48, .625]) S.tube('cloth', [[.03, y, .012], [.075, y + .035, .02], [.11, y + .03, .016]], [.003, .011, .001], { tint: '#6dbb6a', flat: .3, n: 6 }) },
  fish(P) {
    const S = P.on('bat'), { c } = P, body = (k, name, tint) => S.sheet(name, 26, 26, (u, v) => { const a = -PI + TAU * u, y = lerp(.76, .1, v), t = (y - .1) / .66, r = .062 * sin(PI * clamp(t * .9 + .07)) ** .8 * (t > .8 ? 1 - .15 * ease(t, .8, 1) : 1) + .009; return [r * .66 * sin(a) * k, y, r * cos(a) * k, .95 - .1 * cos(a)] }, { tint, wrap: true })
    body(1, 'main'); S.sheet('cloth', 12, 22, (u, v) => { const a = lerp(PI - 1.1, PI + 1.1, u), y = lerp(.72, .16, v), t = (y - .1) / .66, r = .062 * sin(PI * clamp(t * .9 + .07)) ** .8 + .0102; return [r * .66 * sin(a), y, r * cos(a)] }, { tint: '#f4f7f8' }); stick(S, 'main', [[-.05, .012], [.12, .017]]); both(s => { S.ball('gloss', [s * .029, .668, .012], [.006, .013, .013], { tint: W }); S.ball('gloss', [s * .034, .669, .013], [.004, .007, .007], { tint: INK }); S.tube('main', [[0, -.045, 0], [0, -.09, s * .05], [0, -.133, s * .085]], [.012, .015, .002], { flat: .4, n: 7, up: [1, 0, 0] }) }); S.tube('cloth', [[0, .62, .066], [0, .6, .03], [0, .6, -.03]], .002, { tint: shade(c[1], .6), n: 5 })
    for (const [y, z, l] of [[.5, .062, .06], [.33, .05, .04]]) S.tube('main', [[0, y, z], [0, y - .03, z + l * .7], [0, y - .07, z + l]], [.02, .012, .001], { flat: .3, n: 7, up: [1, 0, 0] })
  },
  baguette(P) { const S = P.on('bat'); stick(S, 'main', [[-.133, .001], [-.126, .018], [-.08, .026], [.1, .031], [.4, .041], [.62, .042], [.72, .034], [.755, .016], [.76, .001]], { warp: (p, a) => .9 + .12 * sin(p[1] * 40 + a * 2) }); for (let i = 0; i < 6; i++) { const y = .14 + i * .1; S.tube('cloth', [[-.02, y - .03, .033], [0, y, .043], [.02, y + .03, .034]], [.004, .0085, .004], { tint: '#f7e2b5', n: 7 }) } S.loft('cloth', [[.06, .0325], [.055, .035], [-.1, .031], [-.105, .028]], { n: 20, tint: '#fbfaf6' }) },
  dragonbone(P) { const S = P.on('bat'), { c } = P; stick(S, 'main', [[-.133, .001], [-.13, .024], [-.108, .026], [-.1, .016], [.1, .017], [.3, .024], [.5, .034], [.7, .04], [.74, .046], [.76, .034], [.764, .001]], { warp: (p, a) => .94 + .08 * sin(p[1] * 60 + a * 3) }); grip(S, shade(c[1], .8), c[3]); for (let i = 0; i < 6; i++) { const y = .26 + i * .088, r = lerp(.024, .04, i / 5); S.tube('main', [[0, y, r * .7], [0, y + .02, r + .024], [0, y + .046, r + .05 + i * .003]], [.017, .012, .001], { n: 8 }); S.ring('main', [0, y, 0], r + .001, .006, { n: 20, m: 6 }) } both(s => S.ball('main', [s * .024, .752, 0], [.026, .024, .028], {})) },
  beam(P) { const S = P.on('bat'), { c } = P; S.loft('metal', [[.13, .02], [.126, .026], [.1, .026], [.09, .021], [-.09, .021], [-.1, .026], [-.128, .026], [-.133, .002]], { n: 22, tint: '#8b909c' }); for (let i = 0; i < 5; i++) S.ring('gloss', [0, -.07 + i * .03, 0], .0215, .003, { tint: INK, n: 20, m: 5 }); S.ball('glow', [0, .11, .026], .006, { tint: c[2], n: 8, m: 6 }); S.loft('glow', [[.76, .001], [.75, .012], [.13, .0145]], { n: 14, tint: blend(c[2], '#ffffff', .55) }); S.loft('main2', [[.772, .001], [.758, .022], [.14, .026], [.13, .02]], { n: 22 }); },
  candy(P) { const S = P.on('bat'), hook = [[0, -.133, 0], [0, .1, 0], [0, .4, 0], [0, .6, 0], [0, .69, .012], [0, .738, .055], [0, .735, .11], [0, .69, .138], [0, .652, .14]]; S.tube('main', hook, .0235, { n: 16, steps: 76, twist: 0 }); stripeTube(S, hook, .0241, P.c[4] === W ? P.c[0] : P.c[4], P.c[0] === '#d63c3a' ? W : null); bow(S, [0, .5, .024], .04, '#3fa35c') },
  lollipop(P) { const S = P.on('bat'), { c } = P; S.loft('cloth', [[.5, .0125], [-.12, .0135], [-.133, .008]], { n: 16, tint: W }); S.at(0, .63, 0); S.prism('main', circlePath(.128, 44), .046, { bevel: .018 }); for (const z of [.0245, -.0245]) S.tube('gloss', steps(0, 1, 46).map(t => [cos(t * 15) * .11 * t, sin(t * 15) * .11 * t, z]), steps(0, 1, 46).map(t => .006 + .008 * t), { tint: c[4] === c[0] ? W : blend(c[4], '#ffffff', .4), flat: .4, n: 6, steps: 110, up: [0, 0, 1] }); S.free(); bow(S, [0, .475, .02], .042, accent(c)); grip(S, accent(c), W, -.11, .06, .0145) },
  parasol(P) { const S = P.on('bat'), { c } = P; S.sheet('main', 48, 18, (u, v) => { const a = -PI + TAU * u, y = lerp(.72, .14, v), t = v, r = .008 + .058 * sin(PI * clamp(t * .72 + .06)) ** .9, f = 1 + .2 * abs(sin(a * 4 + t * 2)); return [r * f * sin(a), y, r * f * cos(a), .82 + .2 * abs(sin(a * 4 + t * 2))] }, { wrap: true }); S.sheet('cloth', 64, 2, (u, v) => { const a = TAU * u, r = .046 + .016 * v + .008 * sin(a * 16) * v; return [r * sin(a), .142 - v * .024, r * cos(a)] }, { tint: W, wrap: true }); S.tube('metal', [[0, .715, 0], [0, .76, 0]], [.006, .002], { tint: GOLD, n: 8 }); S.tube('gloss', [[0, .16, 0], [0, -.08, 0], [0, -.118, .008], [0, -.128, .034], [0, -.112, .056]], [.0125, .0125, .0125, .0125, .009], { tint: '#8a5a34', n: 10, steps: 34 }); bow(S, [0, .27, .056], .034, accent(c)) },
  wand(P) { const S = P.on('bat'), { c } = P; S.loft('main', [[.6, .0145], [.2, .017], [-.12, .0165], [-.133, .004]], { n: 18 }); S.ball('metal', [0, -.128, 0], .022, { tint: GOLD }); for (const y of [.58, .12, -.1]) S.ring('metal', [0, y, 0], .0185, .006, { tint: GOLD, n: 20 }); S.at(0, .66, 0); S.prism('main', starPath(.105, .47), .034, { bevel: .013 }); S.prism('metal', starPath(.05, .47), .046, { tint: GOLD, bevel: .006 }); S.ball('gloss', [0, 0, .024], [.018, .018, .01], { tint: accent(c) }); S.ball('gloss', [0, 0, -.024], [.018, .018, .01], { tint: accent(c) }); S.free(); sideWing(S, .6, .12, W) },
  heart(P) { const S = P.on('bat'), { c } = P; S.loft('metal', [[.56, .0145], [-.12, .0165], [-.133, .004]], { n: 18, tint: c[3] === W ? GOLD : c[3] }); S.ball('main', [0, -.128, 0], .023, {}); S.at(0, .665, 0); S.prism('main', heartPath(.108, 44), .062, { bevel: .026 }); rim(S, heartPath(.112, 40), .0062, GOLD, 'metal'); S.free(); S.ring('metal', [0, .555, 0], .02, .0075, { tint: GOLD, n: 20 }); sideWing(S, .64, .16, W); grip(S, c[1], c[2], -.11, .1, .0172) },
}
function stripeTube(S, pts, r, tint) { // 拐杖糖的螺旋條紋
  const up = pts.slice(0, 4).map(p => p[1]), top = .6
  for (let i = 0; i < 8; i++) { const y = -.11 + i * .094; S.tube('gloss', steps(0, 1, 9).map(t => { const a = t * TAU, yy = y + t * .05; return yy > top ? [cos(a) * r, top + (yy - top) * .6, sin(a) * r + (yy - top) * .25] : [cos(a) * r, yy, sin(a) * r] }), .004, { tint, n: 6, steps: 24, flat: 3.2, up: [0, 1, 0] }) }
  for (const [y, z, rx] of [[.712, .034, -.8], [.742, .083, -1.6], [.712, .126, -2.4]]) S.ring('gloss', [0, y, z], r - .002, .0045, { tint, rot: [rx, 0, 0], n: 20, m: 6, flat: 2.8 })
  return up
}

export const GEAR = { hat: HATS, acc: { ...FACES, ...NECKS, ...BACKS, ...WRISTS }, gloves: GLOVES, bat: BATS }
