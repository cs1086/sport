// 3D 角色：真人模組穿上商城造型，掛到各遊戲的球員骨架上。
// 身體、臉和頭髮來自 human.js，衣服由 tailor.js 裁成貼合真人的版型，
// pose.js 把每種球類的動作轉成真人骨架。裙襬、披風、髮尾跟著移動擺動。
import * as T from 'three'
import { THEMES, wornItems, outfitValue, rankFor } from './wardrobe.js?v=8'
import { Shape, V, TAU, clamp, lerp, ease, shade, themed, basics, decal, printed, stage, starPath, PI, sin, cos, abs, max, min } from './cloth3d.js?v=8'
import { BONE, REST, scalp } from './body3d.js?v=8'
import { WEAR, Piece, coverage, both, steps, RAISE, SHAFT, OPEN_SHOES } from './wear3d.js?v=8'
import { GEAR, OPEN_HATS, ironHand, hatPress } from './gear3d.js?v=8'
import { GUARD } from './guard3d.js?v=8'
import { Fit, GRID, ORIGIN } from './fit.js?v=8'
import { Batch, pattern, cut, sew, hemTube, refit, pipe, pressOn, smoothNormals, mixWeights } from './tailor.js?v=8'
import { region, foldAt, loadFolds } from './folds.js?v=8'
import { Rigging, Pose } from './pose.js?v=8'
import * as human from './human.js?v=8'

export { printed, stage }
// 看得到底下的布，皮膚不能藏。
const SHEER = ['veil', 'gauze', 'lens']
// 穿在外面、下襬蓋住皮帶的上衣。
const LOOSE = ['tee', 'hoodie', 'varsity', 'aloha', 'suit', 'leather', 'track', 'sweater', 'cardigan', 'bolero', 'armor']
// 腰上有裙子或護甲的下身：T 恤要紮進去。
const SKIRTED = ['hakama', 'armorlegs', 'pleated', 'aline', 'tutu', 'long', 'tiered']
const RANGE = { guard: [1.7, .1], set: [1.56, .06], top: [1.55, .86], bottom: [1.04, .1], socks: [.56, .06], shoes: [.24, 0], hat: [1.94, 1.66], face: [1.76, 1.62], neck: [1.6, 1.1], back: [1.7, .9], wrist: [.92, .76], gloves: [.18, -.08], bat: [.78, -.12] }
const plain = { m: { top: 'tee', bottom: 'shorts' }, f: { top: 'tee', bottom: 'shorts' } }

// 球帽和頭盔要合頭，不像草帽、巫師帽那樣寬鬆：左右、高度、前後各縮多少，再往後移一點。
const SNUG = { cap: [.87, .885, .915, -.005], backcap: [.87, .885, .915, -.005], visor: [.88, .92, .9, 0], helmet: [.93, .93, .95, -.002], catcher: [.93, .93, .95, -.002] }
// 男生的毛帽和頭巾再收緊，才不會懸在頭的四周。
const SNUG_M = { ...SNUG, beanie: [.87, .98, .89, 0], catbeanie: [.87, .98, .89, 0], headband: [.92, 1, .87, .002], ninja: [.92, 1, .87, .002] }
const SNUG_BUZZ = { ...SNUG_M, horns: [.8, .97, .92, 0], headband: [.88, 1, .87, .002], ninja: [.88, 1, .87, .002], panda: [.84, .96, 1, 0] } // 小平頭沒有髮量可以墊
// 只算玩家自己買來穿上的單品，新手基本款視為沒有另外穿。
export const boughtItems = look => Object.fromEntries(Object.entries(wornItems(look)).filter(([, item]) => !item.starter))

// ---------- 載入 ----------

// 每種性別的素體、版型和骨架只準備一次，所有人共用。
const bodies = new Map(), pending = new Map()
export function prepare(look) {
  const g = look?.g === 'f' ? 'f' : 'm', key = g + human.hairName(look)
  if (!pending.has(key)) pending.set(key, Promise.all([
    human.loadBody(g).then(body => { if (!bodies.has(g)) { const fit = new Fit(body); body.jointNames = null; const rigging = new Rigging(fit), parts = body.shared = human.bodyParts(body); body.jointNames = rigging.names; Object.assign(parts.skin, human.skinWeights(body)); bodies.set(g, { body, fit, rigging, parts }) } }),
    human.loadHairFor(look), human.textures(g), loadFolds(human.file), human.creases(stage),
  ]).then(() => true).catch(error => { pending.delete(key); throw error }))
  return pending.get(key)
}
export const prepareAll = looks => Promise.allSettled(looks.map(prepare))
export const isReady = look => bodies.has(look?.g === 'f' ? 'f' : 'm') && human.hairReady(look)

// ---------- 布料物理 ----------

// 布料每一格都要重算法線。直接讀寫陣列，比 three.js 的通用版本快好幾倍。
function normals(geometry) {
  const p = geometry.attributes.position.array, index = geometry.index.array
  if (!geometry.attributes.normal) geometry.setAttribute('normal', new T.BufferAttribute(new Float32Array(p.length), 3).setUsage(T.DynamicDrawUsage))
  const { normal } = geometry.attributes, n = normal.array
  n.fill(0)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, x = p[b], y = p[b + 1], z = p[b + 2]
    const ux = p[c] - x, uy = p[c + 1] - y, uz = p[c + 2] - z, vx = p[a] - x, vy = p[a + 1] - y, vz = p[a + 2] - z
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    n[a] += nx; n[a + 1] += ny; n[a + 2] += nz
    n[b] += nx; n[b + 1] += ny; n[b + 2] += nz
    n[c] += nx; n[c + 1] += ny; n[c + 2] += nz
  }
  for (let i = 0; i < n.length; i += 3) {
    const d = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1)
    n[i] *= d; n[i + 1] *= d; n[i + 2] *= d
  }
  geometry.attributes.position.needsUpdate = normal.needsUpdate = true
}

// 一段腿（膠囊形），先算好方向和長度。
function limb(A, B, ra, rb) {
  const x = B.x - A.x, y = B.y - A.y, z = B.z - A.z, L = Math.sqrt(x * x + y * y + z * z) || 1e-6
  return { A, B, x: x / L, y: y / L, z: z / L, L, ra, rb }
}
// 把兩條腿拆成一串球（x, y, z, 半徑），離布料多遠就只剩量每顆球；腿怎麼動，量到的距離都是連續的。
function beads(limbs, out) {
  out.length = 0
  for (const { A, x, y, z, L, ra, rb } of limbs) for (let i = 0, n = Math.ceil(L / .055); i <= n; i++) { const t = i / n * L; out.push(A.x + x * t, A.y + y * t, A.z + z * t, lerp(ra, rb, i / n)) }
  return out
}
// 從布料上一點 x,y,z 往外側 ox,oy,oz 看，要走多遠才會離開這串球。
// 裙子的直條像扇骨一樣往外張，腿伸得越遠，兩條之間越開。fan 是相鄰兩條的夾角，from 是這一點離腰的中心多遠：
// 剛好擦過腿邊的直條也要跟著讓，兩條之間拉直的布才會包住腿，不會從側面切過去。
function exit(x, y, z, ox, oy, oz, balls, fan = 0, from = 0) {
  let far = 0
  for (let q = 0; q < balls.length; q += 4) {
    const px = balls[q] - x, py = balls[q + 1] - y, pz = balls[q + 2] - z, r = balls[q + 3], t = px * ox + py * oy + pz * oz
    if (t + r <= far) continue
    const gap = fan * (from + max(0, t)), wide = r + gap, off = px * px + py * py + pz * pz - t * t
    if (off < wide * wide) far = max(far, t + r * Math.sqrt(1 - max(0, off) / (wide * wide)))
    else if (t > far && off < (wide + gap) ** 2) far = max(far, t * (1 - (Math.sqrt(off) - wide) / gap))
  }
  return far
}

// 會隨腿擺動的裙襬。腰上那一圈跟著身體的骨架走，下面照重力和雙腿撐開。
const LAYER = .006 // 疊穿的兩件裙子至少隔這麼遠
class Skirt {
  constructor(P, spec, material, band, fit, base) {
    const { g } = P, spans = spec.slit ? [[-1.3, 1.3], [PI - 1.3, PI + 1.3]] : spec.open ? [[spec.open, TAU - spec.open]] : spec.close ? [[-spec.close, spec.close]] : [[-PI, PI]]
    this.g = g
    this.spec = spec
    // 每一列離腰多遠；鑲邊的上下緣各重複一列，顏色才會俐落分開。
    const rows = spec.len > .5 ? 14 : 7, bands = [...spec.bands ?? [], ...spec.stripe ? [[.8, .9, spec.stripe]] : []], cuts = bands.flatMap(([from, to]) => [from, to]).filter(v => v > .001 && v < .999)
    const list = [...Array.from({ length: rows + 1 }, (_, j) => j / rows).filter(v => !cuts.some(c => abs(c - v) < .045)), ...cuts, ...cuts].sort((a, b) => a - b)
    this.vs = list
    this.cols = []
    const per = max(52, (spec.pleats || spec.wave || 0) * 4)
    for (const [from, to] of spans) {
      const n = Math.round(per * (to - from) / TAU)
      for (let i = 0; i <= n; i++) { const a = lerp(from, to, i / n); this.cols.push({ a, start: i === 0, end: i === n, wrap: to - from > 6.2 }) }
    }
    const n = this.cols.length, m = list.length, pos = new Float32Array(n * m * 3), rest = new Float32Array(n * m * 3), uv = new Float32Array(n * m * 2), col = new Float32Array(n * m * 3), idx = [[], []], tint = new T.Color(spec.tint), mark = new T.Color()
    // 腰上每一直條的位置、往外的方向和骨架權重（只跟骨盆和脊椎，不跟大腿）。
    const under = P.covered && !P.layers.torso && spec.top > 0, lift = under ? .003 : max(.004, (spec.flush ?? .012 + (spec.lift ?? 0) + (spec.base ?? 0)) * .8)
    for (const c of this.cols) {
      const top = spec.top, at = spec.layer ? fit.torsoPoint(c.a, top, lift, spec.layer.grid) : base(c.a, top, lift), phi = fit.polar(c.a, top), v = fit.blend(at[0], at[1], at[2], i => fit.part[1][i] + fit.part[2][i] < .3)
      c.at = at
      c.out = [sin(phi), cos(phi)]
      c.phi = phi
      c.wide = fit.sample(fit.hull, phi, top) + lift
      ;[c.joints, c.weights] = human.trunkWeights(fit.body, v)
      c.weights = c.weights.map(w => w / 255)
    }
    this.fold = this.cols.map(({ a }) => spec.pleats ? abs(((a / TAU * spec.pleats) % 1 + 1) % 1 - .5) * 2 : spec.wave ? .5 + .5 * sin(a * spec.wave) : 0)
    this.hem = this.cols.map(({ a }) => spec.icicle ? .9 + .1 * abs(((a / TAU * 13) % 1 + 1) % 1 - .5) * 2 : 1)
    const banded = (j, next) => bands.find(([from, to]) => { const v = list[j], w = next ? (v + list[j + 1]) / 2 : v; return w > from && w < to })
    for (let j = 0; j < m; j++) {
      const v = list[j], belt = list[j - 1] === v ? banded(j, true) : list[j + 1] === v ? null : banded(j)
      for (let i = 0; i < n; i++) {
        const k = j * n + i, c = this.cols[i], y = spec.top - spec.len * v
        uv.set([c.a / TAU * (.16 + spec.r) * 6, ORIGIN + y], k * 2)
        rest.set([c.at[0], ORIGIN + y, c.at[2]], k * 3)
        const inBand = belt ?? (v === 1 && bands.find(b => b[1] >= 1)), rib = inBand?.[3] ? .9 + .1 * (i % 2 * 2 - 1) : 1
        const ao = ((.8 + .2 * this.fold[i]) * (1 - .14 * (1 - v)) + .04) * rib, t = inBand ? mark.set(inBand[2]) : tint
        col.set([t.r * ao, t.g * ao, t.b * ao], k * 3)
        if (i && j && !c.start && list[j - 1] !== v) idx[banded(j - 1, true) ? 1 : 0].push(k - n - 1, k - 1, k - n, k - n, k - 1, k)
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage))
    geometry.setAttribute('rest', new T.BufferAttribute(rest, 3))
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
    geometry.setAttribute('color', new T.BufferAttribute(col, 3))
    geometry.setIndex([...idx[0], ...idx[1]])
    if (idx[1].length) { geometry.addGroup(0, idx[0].length, 0); geometry.addGroup(idx[0].length, idx[1].length, 1) }
    this.mesh = new T.Mesh(geometry, idx[1].length ? [material, band] : material)
    this.mesh.name = 'skirt'
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = spec.bucket !== 'veil'
    // 每一格至少要離腰線多遠：臀部和小腹比腰寬，裙子不能往裡穿。上衣蓋在外面的那一段先不撐開。
    this.spread = new Float32Array(n * m)
    this.open = new Float32Array(m)
    // 布面在兩條直線之間是平的，間隔越寬越容易被圓圓的腿頂穿，所以離腿要多留一點。
    this.room = list.map(v => { const gap = TAU * (.15 + spec.r * v) / per; return spec.r < .05 ? .011 : clamp(gap * gap / .4, .002, .016) + .009 })
    const near = (i, k) => { const q = this.cols[k]; if (!q) return 0; const d = q.phi - this.cols[i].phi; return abs(Math.atan2(sin(d), cos(d))) }
    this.fan = this.cols.map((c, i) => .8 * max(c.start ? 0 : near(i, i - 1), c.end ? 0 : near(i, i + 1)))
    list.forEach((v, j) => { const y = spec.top - spec.len * v, from = under ? clamp((spec.top + .05) / spec.len, 0, .8) : 0, w = clamp((v - from) / (1 - from)); this.open[j] = from ? w : 1; this.cols.forEach((c, i) => { this.spread[j * n + i] = max(spec.r * w ** .82, (fit.sample(fit.hull, c.phi, max(y, -.19)) + (under ? .003 : .006) - c.wide) * ease(y, -.2, -.1)) }) })
    this.push = new Float32Array(n * m)
    this.next = new Float32Array(n)
    this.base = new Float64Array(n * 6)
    this.above = new Float64Array(n * 3)
    this.arc = new Float32Array(n * m)
    this.full = new Float32Array(n * m * 3)
    this.lag = V()
    this.inner = []
    this.rank = 0
  }
  // 角度 a、高度 y 落在這件裙子的哪一格：[左上角的點, 往右多少, 往下多少]，不在範圍內就是 null。
  cell(a, y) {
    const { cols, vs, spec } = this, n = cols.length, v = (spec.top - y) / spec.len
    if (v < -1e-6 || v > 1 + 1e-6) return null
    for (let i = 0; i < n - 1; i++) {
      const from = cols[i].a, to = cols[i + 1].a
      if (cols[i].end) continue
      const f = (((a - from) % TAU + TAU) % TAU) / (to - from)
      if (f > 1 + 1e-6) continue
      let j = 0
      while (j < vs.length - 2 && vs[j + 1] <= v) j++
      return [j * n + i, min(1, f), clamp((v - vs[j]) / (vs[j + 1] - vs[j] || 1))]
    }
    return null
  }
  read([k, f, g], out, p = this.mesh.geometry.attributes.position.array) {
    const n = this.cols.length, a = k * 3, b = a + 3, c = a + n * 3, d = c + 3
    for (let e = 0; e < 3; e++) out[e] = lerp(lerp(p[a + e], p[b + e], f), lerp(p[c + e], p[d + e], f), g)
    return out
  }
  // 沒有動作時這一格離身體多遠。
  span([k, f, g]) {
    const n = this.cols.length, at = q => this.cols[q % n].wide + this.spread[q]
    return lerp(lerp(at(k), at(k + 1), f), lerp(at(k + n), at(k + n + 1), f), g)
  }
  // 疊穿的裙子由裡到外排好：外面那件每一格都記住它蓋著裡面哪一格。蛋糕裙的每一層縫在底裙上，荷葉邊掛在它那件的裙襬上。
  static layers(skirts) {
    // 只比兩件都有布的地方，圍裙就不會因為只圍前面而算錯。
    const whole = skirts.filter(s => !s.spec.hem && !s.spec.tier), order = new Map(), over = (a, b) => {
      const top = min(a.spec.top, b.spec.top), low = max(a.spec.top - a.spec.len, b.spec.top - b.spec.len)
      let d = 0
      if (low < top - .01) for (let k = 1; k <= 4; k++) for (const { a: turn } of a.cols) { const y = lerp(top, low, k / 4), p = a.cell(turn, y), q = b.cell(turn, y); if (p && q) d += a.span(p) - b.span(q) }
      return d
    }
    for (const s of whole) order.set(s, whole.filter(o => o !== s && over(s, o) > 0))
    // 先更新裡面的，外面的才量得到。
    const sorted = [], visit = (s, path) => { if (sorted.includes(s) || path.includes(s)) return; for (const o of order.get(s)) visit(o, [...path, s]); sorted.push(s) }
    for (const s of whole) visit(s, [])
    for (const s of sorted) {
      const under = order.get(s).filter(o => sorted.indexOf(o) < sorted.indexOf(s))
      s.rank = under.length ? 1 + max(...under.map(o => o.rank)) : 0
      // 每一點連同左右上下半格一起看，裡面那件的稜線才不會從兩點之間冒出來。
      const { top, len } = s.spec, side = (s.cols[1].a - s.cols[0].a) / 2, step = 1 / (s.vs.length - 1) / 2, around = [[0, 0], [-side, 0], [side, 0], [0, -step], [0, step]]
      s.inner = under.map(o => ({ skirt: o, cells: s.vs.flatMap(v => s.cols.map(c => { const at = around.map(([da, dv]) => o.cell(c.a + da, top - len * clamp(v + dv))).filter(Boolean); return at.length ? at : null })) })).filter(x => x.cells.some(Boolean))
    }
    for (const s of skirts) if (s.spec.hem || s.spec.tier) {
      const o = s.onto = skirts.slice(0, skirts.indexOf(s)).findLast(x => s.spec.tier ? x.spec.form : !x.spec.hem), { top, len } = o.spec, y = max(s.spec.top, top - len + .012)
      s.pins = s.spec.tier ? s.vs.flatMap(v => s.cols.map(c => o.cell(c.a, clamp(s.spec.top - s.spec.len * v, top - len, top)))) : s.cols.map(c => [o.cell(c.a, y), o.cell(c.a, min(top, y + .09)), o.cell(c.a, top - len)])
      sorted.push(s)
    }
    return sorted
  }
  // 手自然垂下的高度，裙子往兩旁張開多寬。
  get side() {
    const { spec, cols, vs } = this, n = cols.length
    let wide = 0
    vs.forEach((v, j) => { if (spec.top - spec.len * v > -.22) cols.forEach((c, i) => { wide = max(wide, abs(c.at[0] + c.out[0] * (this.spread[j * n + i] + spec.depth * this.fold[i] * v))) }) })
    return wide
  }
  // 腿往外頂時裙襬跟著張開，前後左右都不會穿出布料。
  update(pose, turn, limbs, balls, drift, floor, raised = 0, knees) {
    if (this.onto) return this.spec.tier ? this.#ride(floor) : this.#trail(balls, floor)
    const { spec, cols, vs, push, next, base, fold, hem, lag, inner, above, arc, full } = this, n = cols.length, m = vs.length, p = this.mesh.geometry.attributes.position.array, { down, out, at } = Skirt
    down.set(0, -1, 0).applyQuaternion(turn)
    down.lerp(Skirt.gravity, lerp(spec.stiff ? .3 : .78, .16, ease(1 + down.y, .28, .75))).normalize() // 躺下或撲倒時順著腿的方向
    lag.lerp(drift, spec.stiff ? .06 : .16)
    for (let i = 0; i < n; i++) {
      const c = cols[i], b = i * 6
      pose.carry(c.at[0], c.at[1], c.at[2], c.joints, c.weights, at)
      out.set(c.out[0], 0, c.out[1]).applyQuaternion(turn)
      out.y *= .3
      out.normalize()
      base[b] = at[0]; base[b + 1] = at[1]; base[b + 2] = at[2]; base[b + 3] = out.x; base[b + 4] = out.y; base[b + 5] = out.z
    }
    for (let j = 0; j < m; j++) {
      const v = vs[j], sway = v * v, row = push.subarray(j * n, j * n + n)
      for (let i = 0; i < n; i++) {
        const b = i * 6, k = (j * n + i) * 3, r = this.spread[j * n + i] + spec.depth * fold[i] * v * this.open[j], fall = spec.len * v * hem[i], ox = base[b + 3], oy = base[b + 4], oz = base[b + 5]
        const x = base[b] + down.x * fall + ox * r + lag.x * sway, y = base[b + 1] + down.y * fall + oy * r + lag.y * sway, z = base[b + 2] + down.z * fall + oz * r + lag.z * sway
        let need = v > .05 ? exit(x, y, z, ox, oy, oz, balls, this.fan[i], cols[i].wide + r) : 0
        need += this.room[j] * min(1, need / .02)
        // 裡面那件被撐到哪裡，外面這件就要再出去一點。
        if (v > .05) for (const { skirt, cells } of inner) { const c = cells[j * n + i]; if (c) for (const cell of c) { skirt.read(cell, at, skirt.full); need = max(need, (at[0] - x) * ox + (at[1] - y) * oy + (at[2] - z) * oz + LAYER) } }
        row[i] = need * ease(this.open[j], 0, .09)
        const q = i * 3
        arc[j * n + i] = j ? arc[(j - 1) * n + i] + Math.hypot(x - above[q], y - above[q + 1], z - above[q + 2]) : 0
        above[q] = x; above[q + 1] = y; above[q + 2] = z
        p[k] = x; p[k + 1] = y; p[k + 2] = z
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < n; i++) {
          const l = cols[i].start ? (cols[i].wrap ? row[n - 2] : row[i]) : row[i - 1], r = cols[i].end ? (cols[i].wrap ? row[1] : row[i]) : row[i + 1]
          next[i] = max(row[i], (l + r) * .47)
        }
        row.set(next)
      }
    }
    // 被腿頂住的地方，上面的布從腰拉直過來，下面的布從那裡垂下去，不會在腿的上下又縮回來。
    for (let i = 0; i < n; i++) {
      const b = i * 6
      let far = 0
      for (let j = 1; j < m; j++) { const q = j * n + i; far = push[q] = max(push[q], far - (vs[j] - vs[j - 1]) * spec.len * .2) }
      for (let j = m - 1, steep = 0; j > 0; j--) { const q = j * n + i; steep = max(steep, push[q] / vs[j]); push[q] = steep * vs[j] }
      for (let j = 0; j < m; j++) { const q = j * n + i, k = q * 3; p[k] += base[b + 3] * push[q]; p[k + 1] = max(floor, p[k + 1] + base[b + 4] * push[q]); p[k + 2] += base[b + 5] * push[q] }
    }
    // 布不會變長：腿把裙子撐開多少，裙襬就往上提多少。
    full.set(p)
    for (let i = 0; i < n; i++) {
      let seg = 0, run = 0, long = 0
      for (let j = 1; j < vs.length; j++) {
        const goal = arc[j * n + i], k = (j * n + i) * 3
        while (seg < vs.length - 1 && (run + long < goal || !seg)) {
          run += long
          const c = (++seg * n + i) * 3, a = c - n * 3
          long = Math.hypot(full[c] - full[a], full[c + 1] - full[a + 1], full[c + 2] - full[a + 2])
        }
        const c = (seg * n + i) * 3, a = c - n * 3, f = long > 1e-9 ? min(1, (goal - run) / long) : 1
        for (let e = 0; e < 3; e++) p[k + e] = full[a + e] + (full[c + e] - full[a + e]) * f
      }
    }
    if (raised > .01) this.#tent(p, this.rank ? limbs.map(l => limb(l.A, l.B, l.ra + LAYER * this.rank, l.rb + LAYER * this.rank)) : limbs, balls, knees, floor, raised)
    normals(this.mesh.geometry)
  }
  // 蛋糕裙的一層：整片沿著底裙的布面，越往下離得越開。底裙怎麼被腿撐開，每一層就跟到哪裡，不會互相穿過去。
  #ride(floor) {
    const { spec, cols, vs, fold, base, onto, pins } = this, n = cols.length, { position: P, normal: N } = this.onto.mesh.geometry.attributes, p = this.mesh.geometry.attributes.position.array, { at, out } = Skirt, from = Skirt.from ??= [0, 0, 0]
    for (let j = 0; j < vs.length; j++) for (let i = 0; i < n; i++) {
      const v = vs[j], k = (j * n + i) * 3, pin = pins[j * n + i], r = .004 + spec.r * v + spec.depth * fold[i] * v
      onto.read(pin, at, P.array); onto.read(pin, from, N.array)
      out.set(...from).normalize()
      p[k] = at[0] + out.x * r; p[k + 1] = max(floor, at[1] + out.y * r); p[k + 2] = at[2] + out.z * r
      if (j === vs.length - 1) out.toArray(base, i * 6 + 3)
    }
    normals(this.mesh.geometry)
  }
  // 縫在裙襬上的荷葉邊：順著裙襬的方向接著往下垂，裙子怎麼甩它就跟到哪裡。
  #trail(balls, floor) {
    const { spec, cols, vs, fold, onto, pins } = this, n = cols.length, p = this.mesh.geometry.attributes.position.array, { down, out, at } = Skirt, from = Skirt.from ??= [0, 0, 0], end = Skirt.end ??= [0, 0, 0], m = onto.cols.length
    for (let i = 0; i < n; i++) {
      const [pin, up, hem] = pins[i], b = (pin[0] % m) * 6, B = onto.base
      onto.read(pin, at); onto.read(up, from); onto.read(hem, end)
      down.set(end[0] - from[0], end[1] - from[1], end[2] - from[2]).normalize()
      out.set(lerp(B[b + 3], B[b + 9], pin[1]), lerp(B[b + 4], B[b + 10], pin[1]), lerp(B[b + 5], B[b + 11], pin[1]))
      out.addScaledVector(down, -out.dot(down)).normalize()
      for (let j = 0; j < vs.length; j++) {
        const v = vs[j], k = (j * n + i) * 3, r = this.spread[j * n + i] + spec.depth * fold[i] * v - .003, fall = spec.len * v
        let x = at[0] + down.x * fall + out.x * r, y = at[1] + down.y * fall + out.y * r, z = at[2] + down.z * fall + out.z * r
        const need = min(.06, exit(x, y, z, out.x, out.y, out.z, balls) * 1.3)
        x += out.x * need; y += out.y * need; z += out.z * need
        p[k] = x; p[k + 1] = max(floor, y); p[k + 2] = z
      }
    }
    normals(this.mesh.geometry)
  }
  // 兩腿都往前抬（蹲捕、滑壘）時像帳篷：布從腰鋪過大腿上面，撐在兩個膝蓋外側，再垂到地上。
  #tent(p, limbs, balls, knees, floor, amount) {
    const { base, cols, spec, vs } = this, n = cols.length, m = vs.length, hung = this.hung ??= new Float32Array(n * m * 3), N = 24, edge = this.edge ??= new Float64Array(N)
    // 從上往下看，把兩條腿和腰圍成一圈，布最少要撐到這一圈。
    let cx = 0, cz = 0, waist = 0
    for (let i = 0; i < n; i++) { cx += p[i * 3] / n; cz += p[i * 3 + 2] / n; waist += p[i * 3 + 1] / n }
    for (let q = 0; q < N; q++) {
      const a = q / N * TAU, x = sin(a), z = cos(a)
      let far = .1
      for (const l of limbs) far = max(far, (l.A.x - cx) * x + (l.A.z - cz) * z + l.ra, (l.B.x - cx) * x + (l.B.z - cz) * z + l.rb)
      edge[q] = far + .012
    }
    // 兩個膝蓋的方向。只有兩膝之間和膝蓋旁邊的布會被撐起來，背後照樣垂著。
    const [a0, a1] = knees.map(k => Math.atan2(k.x - cx, k.z - cz)), gap = Math.atan2(sin(a1 - a0), cos(a1 - a0)), mid = a0 + gap / 2, half = max(.12, abs(gap / 2)), knee = knees.map(k => k.y + limbs[0].rb * .8)
    // 某一點底下的腿有多高。
    const top = (x, z) => {
      let y = -9
      for (const l of limbs) {
        const flat = l.x * l.x + l.z * l.z, t = flat > 1e-5 ? clamp(((x - l.A.x) * l.x + (z - l.A.z) * l.z) / flat / l.L) : 0
        const dx = x - l.A.x - l.x * t * l.L, dz = z - l.A.z - l.z * t * l.L, r = lerp(l.ra, l.rb, t) + .012, d = dx * dx + dz * dz
        if (d < r * r) y = max(y, l.A.y + l.y * t * l.L + Math.sqrt(r * r - d) * 1.02)
      }
      return y
    }
    for (let i = 0; i < n; i++) {
      const b = i * 6, wx = p[i * 3], wy = p[i * 3 + 1], wz = p[i * 3 + 2]
      let ox = base[b + 3], oz = base[b + 5]
      const o = Math.hypot(ox, oz) || 1
      ox /= o; oz /= o
      let reach = 9
      for (let q = 0; q < N; q++) { const a = q / N * TAU, c = ox * sin(a) + oz * cos(a); if (c > .15) reach = min(reach, edge[q] / c) }
      // 兩膝之間像吊床一樣往下凹。
      const turn = Math.atan2(ox, oz) - mid, off = Math.atan2(sin(turn), cos(turn)), between = max(0, cos(min(1, abs(off) / half) * PI / 2)) ** 2, side = clamp(.5 + off / half / 2 * Math.sign(gap)), hold = 1 - ease(abs(off) - half, .12, .95)
      const ex = cx + ox * reach, ez = cz + oz * reach, span = max(.02, Math.hypot(ex - wx, ez - wz)), drop = lerp(knee[0], knee[1], side) - .02 - .15 * between, long = Math.hypot(span, wy - drop)
      this.next[i] = hold
      hung[i * 3] = wx; hung[i * 3 + 1] = wy; hung[i * 3 + 2] = wz
      for (let j = 1; j < m; j++) {
        const k = (j * n + i) * 3, s = spec.len * vs[j] * this.hem[i], u = min(1, s / long), over = max(0, s - long)
        let x = lerp(wx, ex, u), z = lerp(wz, ez, u), y = lerp(wy, drop, u) - (.02 + .07 * between) * sin(PI * u)
        y = max(y, top(x, z)) - over
        // 過了膝蓋往下垂，稍微外擴；碰到地面就往外攤開。
        const flare = over * .12 + max(0, floor - y) * .5
        x += ox * flare; z += oz * flare
        hung[k] = x; hung[k + 1] = max(floor, y); hung[k + 2] = z
      }
    }
    for (let pass = 0; pass < 2; pass++) for (let j = 1; j < m; j++) for (let i = 0; i < n; i++) {
      const c = cols[i], l = c.start ? c.wrap ? n - 2 : i : i - 1, r = c.end ? c.wrap ? 1 : i : i + 1, k = (j * n + i) * 3, a = (j * n + l) * 3, b = (j * n + r) * 3
      const x = hung[k] * .5 + (hung[a] + hung[b]) * .25, z = hung[k + 2] * .5 + (hung[a + 2] + hung[b + 2]) * .25
      hung[k] = x; hung[k + 2] = z
      hung[k + 1] = max(hung[k + 1] * .5 + (hung[a + 1] + hung[b + 1]) * .25, vs[j] * spec.len < .5 ? top(x, z) : floor)
    }
    // 膝蓋上的轉折磨圓。
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) for (let j = 1; j < m - 1; j++) {
      const k = (j * n + i) * 3, a = k - n * 3, b = k + n * 3
      if (vs[j] === vs[j - 1] || vs[j] === vs[j + 1]) continue
      for (let c = 0; c < 3; c++) hung[k + c] = hung[k + c] * .5 + (hung[a + c] + hung[b + c]) * .25
      hung[k + 1] = max(hung[k + 1], vs[j] * spec.len < .5 ? top(hung[k], hung[k + 2]) : floor)
    }
    for (let j = 1; j < m; j++) for (let i = 0; i < n; i++) { const w = amount * this.next[i], k = (j * n + i) * 3; for (let c = 0; c < 3; c++) p[k + c] += (hung[k + c] - p[k + c]) * w }
    // 兩種形狀混在一起後，小腿可能又碰到布，再往外推一次。
    for (let j = 1; j < m; j++) for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3, b = i * 6, ox = base[b + 3], oz = base[b + 5], far = exit(p[k], p[k + 1], p[k + 2], ox, 0, oz, balls)
      if (far > 0) { const need = (far + min(far, .006 + LAYER * this.rank)) * clamp(2.4 - far * 10); p[k] += ox * need; p[k + 2] += oz * need }
    }
  }
}
Skirt.gravity = V(0, -1, 0); Skirt.down = V(); Skirt.out = V(); Skirt.at = [0, 0, 0]

// 和服袖子垂下來的那一片：手臂抬平時往下掛，手放下時收在手臂後面。
class Drape {
  constructor(P, spec, material) {
    this.spec = spec
    const n = 11, m = 10, pos = new Float32Array(n * m * 3), rest = new Float32Array(n * m * 3), uv = new Float32Array(n * m * 2), col = new Float32Array(n * m * 3), idx = [], tint = new T.Color(spec.tint)
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, u = i / (n - 1), v = j / (m - 1), ao = .86 + .14 * v
      uv.set([u * .26, 1 - v * spec.len], k * 2); rest.set([spec.s * .3, 1.1 - v * spec.len, u * .26], k * 3); col.set([tint.r * ao, tint.g * ao, tint.b * ao], k * 3)
      if (i && j) idx.push(k - n - 1, k - 1, k - n, k - n, k - 1, k)
    }
    const g = new T.BufferGeometry()
    for (const [name, a, size] of [['position', pos, 3], ['rest', rest, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(name, new T.BufferAttribute(a, size))
    g.setIndex(idx)
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'drape'
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.lag = V()
  }
  update(elbow, wrist, drift, floor) {
    const { spec, lag } = this, p = this.mesh.geometry.attributes.position.array, dir = Skirt.down.subVectors(wrist, elbow), length = dir.length(), a = Skirt.out
    dir.divideScalar(length)
    const flat = Math.sqrt(max(0, 1 - dir.y * dir.y)), end = elbow.y + dir.y * length * spec.to
    lag.lerp(drift, .14)
    for (let j = 0; j < 10; j++) for (let i = 0; i < 11; i++) {
      const u = i / 10, v = j / 9, k = (j * 11 + i) * 3, t = lerp(spec.from, spec.to, u), r = lerp(.062, .048, u)
      a.copy(elbow).addScaledVector(dir, length * t)
      const top = a.y - r * flat * .8, low = lerp(a.y, end, 1 - flat) - spec.len
      p[k] = a.x + spec.s * (.02 + .012 * sin(v * 7 + u * 5)) * v + lag.x * v * v * 1.4
      p[k + 1] = max(floor, lerp(top, low, v) + .012 * sin(u * PI) * v)
      p[k + 2] = a.z - (1 - flat) * (r * .6 + (1 - u) * .15 * ease(v, 0, .5) + .03 * v) + lag.z * v * v * 1.4
    }
    normals(this.mesh.geometry)
  }
}

// ---------- 披風 ----------

// 小型布料模擬：固定在肩上，跟著跑動和轉身飄揚，不會穿過身體。
class Cape {
  // pinAt(x, y) 是肩上固定點；limit(phi, y) 是背後衣服的表面。
  // shield(p) 把肩膀附近的點推到衣服外面。
  constructor(spec, material, pinAt, limit, axis, shield) {
    this.shield = shield
    this.w = 8
    this.h = 11
    this.spec = spec
    this.limit = limit
    this.axis = axis
    const n = (this.w + 1) * (this.h + 1), pos = new Float32Array(n * 3), rest = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), idx = [], tint = new T.Color(spec.tint)
    this.p = pos
    this.o = new Float32Array(n * 3)
    this.home = Array.from({ length: this.w + 1 }, (_, i) => { const x = (i / this.w - .5) * 2; return V(...pinAt(x)) })
    this.pins = new Float32Array((this.w + 1) * 3)
    for (let j = 0; j <= this.h; j++) for (let i = 0; i <= this.w; i++) {
      const k = j * (this.w + 1) + i, u = i / this.w, v = j / this.h, ao = .9 + .1 * cos((u - .5) * TAU * 2.5)
      uv.set([(u - .5) * spec.wide * 1.4, 1 - v * spec.len], k * 2)
      rest.set([(u - .5) * spec.wide, 1.46 - v * spec.len, -.14], k * 3)
      col.set([tint.r * ao, tint.g * ao, tint.b * ao], k * 3)
      if (i && j) idx.push(k - this.w - 2, k - 1, k - this.w - 1, k - this.w - 1, k - 1, k)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('rest', new T.BufferAttribute(rest, 3))
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    g.setAttribute('color', new T.BufferAttribute(col, 3))
    g.setIndex(idx)
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'cape'
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = spec.bucket !== 'veil'
    this.live = false
  }
  // m 把綁定姿勢的背部搬到場上的位置。
  update(m, dt, time, scale, floor) {
    const { w, h, p, o, spec, home } = this, at = Cape.at, n = (w + 1) * (h + 1), row = w + 1, dy = spec.len * scale / h
    for (let i = 0; i <= w; i++) at.copy(home[i]).applyMatrix4(m).toArray(this.pins, i * 3)
    const c0 = (w / 2) * 3
    if (!this.live || Math.hypot(this.pins[c0] - p[c0], this.pins[c0 + 1] - p[c0 + 1], this.pins[c0 + 2] - p[c0 + 2]) > .9) {
      this.live = true
      const back = Cape.back.set(0, 0, -1).transformDirection(m), side = Cape.side.set(1, 0, 0).transformDirection(m)
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
        const k = (j * row + i) * 3, x = (i / w - .5) * 2
        p[k] = o[k] = this.pins[i * 3] + back.x * .02 * j + side.x * x * .012 * j
        p[k + 1] = o[k + 1] = max(floor, this.pins[i * 3 + 1] - dy * j)
        p[k + 2] = o[k + 2] = this.pins[i * 3 + 2] + back.z * .02 * j + side.z * x * .012 * j
      }
    }
    if (dt > 0) {
      const count = min(3, Math.ceil(dt / .012)), step = min(.02, dt / count), inv = Cape.inv.copy(m).invert(), drag = .952
      for (let pass = 0; pass < count; pass++) {
        for (let k = row * 3; k < n * 3; k += 3) {
          const low = Math.floor(k / 3 / row) / h, gust = sin(time * 2.1 + p[k] * 3 + low * 4) * .9 * low
          for (let c = 0; c < 3; c++) {
            const v = clamp((p[k + c] - o[k + c]) * drag, -.09, .09)
            o[k + c] = p[k + c]
            p[k + c] += v + (c === 1 ? -9.4 : gust * (c ? .8 : .5)) * step * step
          }
        }
        for (let it = 0; it < 6; it++) {
          p.set(this.pins)
          for (let j = 1; j <= h; j++) {
            const wide = spec.wide * scale * lerp(.62, 1.15, j / h) / w
            for (let i = 0; i <= w; i++) {
              const k = j * row + i
              this.hold(k - row, k, dy, j === 1)
              if (j > 1) this.part(k - 2 * row, k, dy * 1.72, j === 2)
              if (i > 1) this.part(k - 2, k, wide * 1.5, false)
              if (i) this.hold(k - 1, k, wide, false)
            }
          }
        }
        for (let k = row; k < n; k++) {
          at.set(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]).applyMatrix4(inv)
          const y = at.y - ORIGIN
          if (y >= .4 && y < .64) { if (this.shield(at)) { at.applyMatrix4(m); p[k * 3] = at.x; p[k * 3 + 1] = at.y; p[k * 3 + 2] = at.z } }
          else if (y > -.5 && y < .4 && at.z > -.6) {
            // 披風永遠留在背後：離身體太近就往後推。
            const z0 = this.axis(clamp(y, -.12, .55)), dx = at.x, dz = at.z - z0, r = this.limit(Math.atan2(dx, dz), clamp(y, -.12, .55)) + .02, d = Math.hypot(dx, dz)
            let hit = false
            if (dz > -.02 && abs(dx) < .3) { at.z = z0 - Math.sqrt(max(.0004, r * r - min(dx * dx, r * r * .9))); hit = true }
            else if (d < r) { const f = r / (d || 1e-6); at.x = dx * f; at.z = z0 + dz * f; hit = true }
            if (hit) { at.applyMatrix4(m); p[k * 3] = at.x; p[k * 3 + 1] = at.y; p[k * 3 + 2] = at.z }
          }
          if (p[k * 3 + 1] < floor) { p[k * 3 + 1] = floor; o[k * 3] = lerp(o[k * 3], p[k * 3], .5); o[k * 3 + 2] = lerp(o[k * 3 + 2], p[k * 3 + 2], .5) }
        }
      }
    }
    normals(this.mesh.geometry)
  }
  // 兩點太近才推開：布料有厚度，不會摺到自己身上。
  part(a, b, least, fixed) {
    const p = this.p, i = a * 3, j = b * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6
    if (d >= least) return
    const k = (d - least) / d * (fixed ? .7 : .35)
    if (!fixed) { p[i] += x * k; p[i + 1] += y * k; p[i + 2] += z * k }
    p[j] -= x * k; p[j + 1] -= y * k; p[j + 2] -= z * k
  }
  hold(a, b, length, fixed) {
    const p = this.p, i = a * 3, j = b * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6
    const k = (d - length) / d * (fixed ? 1 : .5)
    if (!fixed) { p[i] += x * k; p[i + 1] += y * k; p[i + 2] += z * k }
    p[j] -= x * k; p[j + 1] -= y * k; p[j + 2] -= z * k
  }
}
Cape.at = V(); Cape.back = V(); Cape.side = V(); Cape.inv = new T.Matrix4()

// ---------- 特效 ----------

const SPARKS = {
  sparkle: { n: 14, shape: 0, size: 30, life: [.7, 1.5], tint: t => ['#ffffff', t.glow ?? t.c[3]], rise: .06 },
  twinkle: { n: 16, shape: 0, size: 22, life: [1, 2.2], tint: t => ['#ffffff', t.c[4]], rise: .02 },
  ember: { n: 18, shape: 1, size: 13, life: [.8, 1.6], tint: () => ['#ffb02e', '#ff5a1f'], rise: .62, low: true },
  petals: { n: 16, shape: 2, size: 26, life: [2.4, 4], tint: t => [t.c[3], '#ffd1e1'], rise: -.34, solid: true, drift: .24 },
  feather: { n: 7, shape: 3, size: 34, life: [2.6, 4], tint: () => ['#ffffff', '#fff1c9'], rise: -.28, solid: true, drift: .2 },
  smoke: { n: 12, shape: 1, size: 60, life: [1.2, 2.2], tint: t => [t.glow, t.c[2]], rise: .3, low: true, soft: .3 },
}
class Sparks {
  constructor(list) {
    this.items = []
    for (const { kind, theme } of list) {
      const spec = SPARKS[kind]
      if (!spec) continue
      const tints = spec.tint(theme).map(c => new T.Color(c))
      for (let i = 0; i < spec.n; i++) this.items.push({ spec, tint: tints[i % 2], age: -Math.random() * 2, life: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, spin: Math.random() * 6 })
    }
    this.sets = [false, true].map(solid => {
      const items = this.items.filter(i => !!i.spec.solid === solid)
      if (!items.length) return null
      const g = new T.BufferGeometry(), n = items.length
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage))
      g.setAttribute('info', new T.BufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage))
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3))
      items.forEach((it, i) => g.attributes.color.setXYZ(i, it.tint.r, it.tint.g, it.tint.b))
      const points = new T.Points(g, new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: solid ? T.NormalBlending : T.AdditiveBlending, uniforms: { zoom: { value: 1 } },
        vertexShader: `attribute vec4 info;attribute vec3 color;varying vec4 vInfo;varying vec3 vTint;uniform float zoom;
          void main(){vInfo=info;vTint=color;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
          gl_PointSize=info.x*zoom*projectionMatrix[1][1]/max(.2,-p.z);}`,
        fragmentShader: `varying vec4 vInfo;varying vec3 vTint;
          void main(){vec2 p=gl_PointCoord*2.-1.;float a=vInfo.w,c=cos(a),s=sin(a);p=mat2(c,-s,s,c)*p;float m=0.;
          if(vInfo.z<.5){vec2 q=abs(p);m=smoothstep(.055,0.,q.x*q.y)*smoothstep(1.,.15,length(p))+smoothstep(.32,0.,length(p));}
          else if(vInfo.z<1.5)m=smoothstep(1.,0.,length(p));
          else if(vInfo.z<2.5)m=smoothstep(1.,.86,length(vec2(p.x*1.7+p.y*p.y*.5,p.y)));
          else m=smoothstep(1.,.9,length(vec2(p.x*3.4+p.y*.5*p.y,p.y)))*(.72+.28*step(.05,abs(p.x)));
          if(m*vInfo.y<.01)discard;gl_FragColor=vec4(vTint,m*vInfo.y);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`,
      }))
      points.frustumCulled = false
      points.renderOrder = 4
      return { points, items }
    }).filter(Boolean)
  }
  update(at, dt, power, height, scale) {
    for (const { points, items } of this.sets) {
      points.visible = power > .02
      points.material.uniforms.zoom.value = height * .00105 * scale
      const pos = points.geometry.attributes.position, info = points.geometry.attributes.info
      items.forEach((it, i) => {
        it.age += dt
        if (it.age > it.life) {
          const a = Math.random() * TAU, r = .24 + Math.random() * .34, [lo, hi] = it.spec.life
          it.age = 0; it.life = lerp(lo, hi, Math.random()); it.x = at.x + cos(a) * r * scale; it.z = at.z + sin(a) * r * scale
          it.y = at.y + (it.spec.rise < -.1 ? 1.2 + Math.random() * .9 : it.spec.low ? Math.random() * .9 : .1 + Math.random() * 1.85) * scale
          it.vx = (Math.random() - .5) * (it.spec.drift ?? .06); it.vz = (Math.random() - .5) * (it.spec.drift ?? .06)
          it.live = Math.random() < power
        }
        if (it.age < 0) { info.setXYZW(i, 0, 0, 0, 0); return }
        it.x += it.vx * dt; it.z += it.vz * dt; it.y += it.spec.rise * dt
        const t = it.age / it.life, fade = sin(PI * clamp(t)) ** .7
        pos.setXYZ(i, it.x + (it.spec.drift ? sin(it.age * 3 + it.spin) * .05 : 0), max(.02, it.y), it.z)
        info.setXYZW(i, it.spec.size * (it.spec.shape === 0 ? .4 + .6 * fade : 1), it.live ? fade * (it.spec.soft ?? 1) : 0, it.spec.shape, it.spec.shape > 1 ? it.spin + it.age * 1.6 : it.spin * .08)
      })
      pos.needsUpdate = info.needsUpdate = true
    }
  }
}
let glowMap, rayMap
// 光暈永遠畫在人物後面，不會蓋住手臂和裙子。
function halo(map, color) {
  const material = new T.SpriteMaterial({ map, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false })
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', `gl_Position = projectionMatrix * mvPosition;
      vec4 far = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - .8, 1.);gl_Position.z = far.z / far.w * gl_Position.w;`)
  }
  material.customProgramCacheKey = () => 'mg-wear-halo'
  return new T.Sprite(material)
}
function sprites() {
  if (glowMap || typeof document === 'undefined') return
  const make = draw => { const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d')); const m = new T.CanvasTexture(c); m.colorSpace = T.SRGBColorSpace; return m }
  glowMap = make(c => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, '#fff'); g.addColorStop(.35, '#ffffff80'); g.addColorStop(.7, '#ffffff22'); g.addColorStop(1, '#fff0'); c.fillStyle = g; c.fillRect(0, 0, 256, 256) })
  rayMap = make(c => { c.translate(128, 128); for (let i = 0; i < 14; i++) { c.rotate(TAU / 14); const g = c.createLinearGradient(0, 0, 0, 126); g.addColorStop(0, '#ffffffb0'); g.addColorStop(1, '#fff0'); c.fillStyle = g; c.beginPath(); c.moveTo(-2, 0); c.lineTo(-13, 126); c.lineTo(13, 126); c.lineTo(2, 0); c.fill() } })
}

// ---------- 套裝附屬的頭飾 ----------

// 忍者蒙面：從鼻樑往下裁一塊貼臉的布，額頭綁護額。
function ninjaMask(P, fit) {
  const S = P.on('head'), { position: B, normal: N, eye } = fit.body
  P.cuts.push({ part: 'mask', bucket: 'main', tint: '#fff', arms: false, edges: { top: (x, y, z) => eye[1] - .027 + .012 * Math.exp(-((x / .016) ** 2)) - y, low: (x, y) => y - (eye[1] - .175) }, place(i, out) {
    // 嘴唇和鼻孔的凹陷由布撐平。
    const y = B[i * 3 + 1] - eye[1], flat = Math.exp(-((B[i * 3] / .03) ** 2)) * Math.exp(-(((y + .068) / .02) ** 2)) * ease(B[i * 3 + 2], .1, .14)
    for (let c = 0; c < 3; c++) out[c] = B[i * 3 + c] + N[i * 3 + c] * .0035
    out[2] += .006 * flat
  } })
  S.sheet('main', 44, 5, (u, v) => { const a = -PI + TAU * u, q = scalp(a, lerp(1.14, 1.42, v), .017); return q }, { wrap: true })
  S.at(0, .084, .13, -.16); S.prism('metal', [[-.044, -.018], [.044, -.018], [.044, .018], [-.044, .018]], .006, { tint: '#cfd4dc', bevel: .002 }); S.prism('cloth', starPath(.012, .36, 4), .009, { tint: '#2b2430' }); S.free()
  both(s => S.tube('main', [[0, .086, -.132], [s * .03, .045, -.16], [s * .055, -.05, -.18], [s * .06, -.14, -.165]], [.01, .017, .02, .022], { flat: .22, n: 7 }))
}
const frillBand = P => { const S = P.on('head'); S.sheet('cloth', 50, 3, (u, v) => { const p = lerp(-1.45, 1.45, u), q = scalp(p < 0 ? -PI / 2 : PI / 2, abs(p), .016 + .03 * v + .006 * sin(u * 75) * v); return [q[0], q[1], q[2] + .02 + .01 * v] }, { tint: '#fbfaf6' }); S.tube('cloth', steps(-1.5, 1.5, 13).map(p => { const q = scalp(p < 0 ? -PI / 2 : PI / 2, abs(p), .017); return [q[0], q[1], q[2] + .02] }), .006, { tint: P.c[4] === '#ffffff' ? '#d9536a' : P.c[4], n: 6, up: [0, 0, 1] }) }
const bridalVeil = P => { const S = P.on('head'); S.sheet('veil', 26, 18, (u, v) => { const a = lerp(PI * .55, PI * 1.45, u), q = scalp(a, lerp(.5, 1.5, min(1, v * 4)), .02), k = max(0, v - .25) / .75; return [q[0] * (1 + k * .9) + .012 * sin(u * 24) * k, q[1] - k * .86, q[2] - k * .12 + .014 * sin(u * 24 + 1) * k] }, { tint: '#ffffff' }); for (let i = -3; i <= 3; i++) { const q = scalp(i * .42, .84, .02); S.ball('gloss', q, .015 - abs(i) * .0012, { tint: '#ffffff', n: 9, m: 6 }); S.ball('cloth', scalp(i * .42 + .2, .9, .019), .0105, { tint: P.c[1], n: 8, m: 5 }) } }
function catTail(P) {
  const part = new Shape([0, .9, -.12]), pts = [[0, 0, 0], [0, -.06, -.13], [0, .02, -.25], [0, .17, -.29], [0, .29, -.25]]
  part.tube('main', pts, [.032, .032, .03, .027, .016], { n: 11, steps: 26 })
  P.spin.push({ part, bone: 'hips', at: [0, -.01, -.13], kind: 'tail' })
}


// ---------- 組裝 ----------

const IDENTITY = new T.Matrix4()
const seamed = (b, pos) => { // 零件搬到真人身上後重算法線，接縫兩側抹平
  const N = smoothNormals(pos, b.idx)
  for (let i = 0; i < b.seams.length; i += 2) { const p = b.seams[i] * 3, q = b.seams[i + 1] * 3, x = N[p] + N[q], y = N[p + 1] + N[q + 1], z = N[p + 2] + N[q + 2], l = Math.hypot(x, y, z) || 1; for (const k of [p, q]) { N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l } }
  return N
}
const near = d => d < .02 ? max(.0015, d * .55) : d - .009
// 球棒在握把上方 from～to 公尺這一段最粗的半徑，扛在肩上時用。
function thickness(bat, from, to) {
  const p = [V(), V(), V()]
  let r = 0
  bat.traverse(m => {
    const at = m.isMesh && m.geometry.attributes.position, index = at && m.geometry.index
    if (at) for (let i = 0, n = index?.count ?? at.count; i < n; i += 3) {
      p.forEach((v, k) => v.fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld))
      for (let k = 0; k < 3; k++) {
        const a = p[k], b = p[(k + 1) % 3], dy = b.y - a.y, u = (from - a.y) / dy, v = (to - a.y) / dy, flat = abs(dy) < 1e-6
        if (flat && (a.y < from || a.y > to)) continue
        const s = flat ? 0 : max(0, min(u, v)), t = flat ? 1 : min(1, max(u, v))
        if (s <= t) for (const q of [s, t]) r = max(r, Math.hypot(a.x + (b.x - a.x) * q, a.z + (b.z - a.z) * q))
      }
    }
  })
  return r
}

// uniform 是沒買衣服時穿的球隊制服，without 是這種球類用不到的部位。
export function createAvatar(look, { uniform = {}, glow = .35, print, without = [] } = {}) {
  sprites()
  const g = look.g === 'f' ? 'f' : 'm', base = bodies.get(g)
  if (!isReady(look)) throw Error('真人模組還沒載入，先等 prepare(look)')
  const { body, fit, rigging, parts } = base, bought = boughtItems(look), pose = new Pose(rigging), n = body.count
  const pick = slot => without.includes(slot) ? null : bought[slot] ? { ...bought[slot], theme: THEMES[bought[slot].theme] } : uniform[slot] ? { cat: slot, slot, tier: 0, ...uniform[slot] } : null
  const chosen = { set: pick('set') }
  for (const slot of ['bottom', 'top', 'socks', 'shoes', 'hat', 'face', 'neck', 'back', 'wrist', 'gloves', 'bat']) if (!(chosen.set && (slot === 'top' || slot === 'bottom'))) chosen[slot] = pick(slot)
  if (!chosen.set) for (const slot of ['top', 'bottom']) chosen[slot] ??= { cat: slot, slot, tier: 0, tpl: plain[g][slot], theme: THEMES[slot === 'top' ? 'white' : 'gray'] }

  // 同材質的零件合併成一個網格。沒買帽子時，球帽和打擊頭盔各自一組，由遊戲切換。
  const sets = { main: new Map(), field: new Map(), bat: new Map(), guard: new Map() }, extras = { skirts: [], capes: [], drapes: [], spins: [], flames: [], decals: [], leg: undefined }
  const groups = new Map(), hold = key => { if (!groups.has(key)) { const group = new T.Group(); group.name = 'wear-' + key; groups.set(key, group) } return groups.get(key) }
  const solids = basics(), into = (set, material) => { if (!set.has(material)) set.set(material, new Batch()); return set.get(material) }
  const materials = (theme, range) => key => key === 'main' ? themed(theme, range) : key === 'main2' ? themed(theme, range, { thin: true }) : solids[key] ?? solids.cloth
  // 層次：褲管蓋住襪子、靴筒包住褲管、放下的上衣蓋住皮帶。
  const cover = coverage(chosen, g), info = { fit, under: cover.leg ?? 0, boots: SHAFT[chosen.shoes?.tpl], closed: !!chosen.shoes && !OPEN_SHOES.includes(chosen.shoes.tpl), skirted: SKIRTED.includes(chosen.bottom?.tpl), covered: LOOSE.includes(chosen.top?.tpl) && !(chosen.top?.tpl === 'tee' && SKIRTED.includes(chosen.bottom?.tpl)), armored: ['knight', 'samurai'].includes(chosen.set?.tpl) || chosen.bottom?.tpl === 'armorlegs', skin: '#' + human.skinTone(look).getHexString() }
  const hide = new Float32Array(n).fill(-1), tuck = new Uint8Array(n), outer = {}, tone = new T.Color(), eyeX = body.eye[0], H = fit.head, F = fit.foot
  let hatted = false, headgear = false, iron = false, masked = false

  // ----- 裁布 -----
  const A = fit.at, legOf = i => fit.part[3][i] + fit.part[4][i], armOf = i => fit.part[1][i] + fit.part[2][i]
  function stitch(P, cuts, set, materialFor) {
    const inlaid = c => c.host && c.bucket === 'trim' && cuts.includes(c.host)
    const made = cuts.filter(c => !inlaid(c)).map(c => {
      const p = pattern(fit, c), trims = cuts.filter(t => t.host === c && inlaid(t)), inlays = trims.map(t => pattern(fit, t).fields.filter(f => f.name in t.edges))
      return { c, p, trims, piece: cut(fit, p.fields, p.place, { rim: c.strip ? .0014 : .003, thin: c.strip, smooth: true, tris: p.tris, inlays }) }
    })
    // 袖孔兩側的法線抹平，看不出是兩片布。
    const joint = new Map()
    for (const { c, piece } of made) if (c.arms !== false && !c.strip) piece.src.forEach((s, k) => { if (!piece.seam[k] || s.length !== 2) return; const key = s[0][0] * 65536 + s[1][0], v = joint.get(key) ?? [0, 0, 0]; for (let i = 0; i < 3; i++) v[i] += piece.normal[k * 3 + i]; joint.set(key, v); (v.uses ??= []).push([piece.normal, k * 3]) })
    for (const v of joint.values()) { const l = Math.hypot(v[0], v[1], v[2]) || 1; for (const [N, k] of v.uses) for (let i = 0; i < 3; i++) N[k + i] = v[i] / l }
    // 袖子和衣身在袖孔縫在一起，那條縫不是布的邊緣，兩側的皮膚一樣蓋住，手抬高才不會從縫旁邊穿出來。
    const joined = made.filter(({ c }) => ['torso', 'arm'].includes(c.part) && !c.strip && c.arms !== false && !c.from && !SHEER.includes(c.bucket))
    const depth = (c, p, i) => {
      const onArm = A.hole[i] >= 0, sewn = c.part === (onArm ? 'arm' : 'torso') && joined.some(m => m.c === c)
      const mate = sewn && joined.find(m => m.c.part !== c.part && (!m.c.side || m.c.side === A.side[i]))
      if (!mate) return p.value(i)
      return onArm && A.hole[i] < .05 ? min(p.value(i, true), mate.p.value(i, true)) : p.value(i, true)
    }
    for (const { c, p, trims, piece } of made) {
      const rim = list => list.filter(o => o[3] !== 'off' && !(c.arms !== false && o[3] === 'arm') && !(c.free && o[3] === 'hem'))
      sew(into(set, materialFor(c.bucket)), { ...piece, open: rim(piece.open) }, tone.set(c.tint), p.look)
      trims.forEach((t, k) => { const { tri, open } = piece.inlays[k]; if (tri.length) sew(into(set, materialFor(t.bucket)), { ...piece, tri, open: rim(open) }, tone.set(t.tint), p.look) })
      for (const [name, o] of Object.entries(c.piping ?? {})) pipe(into(set, solids.cloth), { ...piece, open: piece.edges }, tone.set(o.tint), o, tag => tag === name)
      if (!c.strip && !SHEER.includes(c.bucket)) for (let i = 0; i < n; i++) { const v = depth(c, p, fit.weld[i]); hide[i] = max(hide[i], c.part === 'torso' && v > .006 ? v + .024 : v); if (v > 0) tuck[i] = max(tuck[i], 255 * ease(v, 0, .014)) } // 衣身貼著領口，底下的皮膚早一點收掉
    }
    return made
  }

  // ----- 縫零件 -----
  const old = { f: (x, y) => .112 * cos(Math.asin(clamp(x / .119, -1, 1))) ** .82 }
  // 帽子照真人的頭型縮放，留一公分多給頭髮，戴到額頭中間。
  const hat = (() => { const sx = (H.x + .0135) / .1195, sy = (H.top - H.eye + .02) / .1865, sz = ((H.front - H.back) / 2 + .0125) / .118; return ([kx, ky, kz, dz] = [1, 1, 1, 0]) => (x, y, z) => [x * sx * kx, H.eye - .011 + y * sy * ky, H.z - .003 + dz + (z + .006) * sz * kz] })()
  // 男生的眉骨比較突出，眼鏡往前戴一點，鏡片才不會被眉尾戳穿。
  const faceMap = (() => { const sx = eyeX / .052, dz = body.eye[2] + (g === 'm' ? .0175 : .0135) - .121 * .95; return (x, y, z) => [x * sx, H.eye + y * .62, dz + z * .95] })()
  const hug = (x, y, z) => { const X = x * eyeX / .052, Y = H.eye + y * .62; return [X, Y, human.faceDepth(fit, X, Y) + (z - old.f(x, y)) * .7] }
  // 鞋子縮放到真腳的長寬（鞋尖多留一公分），再轉到腳掌的方向。
  const size = g === 'f' ? .92 : 1.04, kx = (F.hi[0] - F.lo[0] + .012) / (.108 * size), kz = (F.hi[1] - F.lo[1] + .02) / (.242 * size), mid = (F.hi[0] + F.lo[0]) / 2
  const footAt = s => (x, y, z) => { const X = mid * s + x * kx, Z = F.lo[1] - .009 + (z + .0695 * size) * kz, c = cos(F.yaw), q = sin(F.yaw) * s; return [F.at[0] * s + X * c + Z * q, y + .083, F.at[2] - X * q + Z * c] }
  const handAt = s => { const h = rigging.hand[s > 0 ? 'l' : 'r'], c = h.W.clone().add(h.palm), kf = V().crossVectors(h.k, h.f); return (x, y, z) => [c.x + kf.x * x + h.k.x * y + h.f.x * z, c.y + kf.y * x + h.k.y * y + h.f.y * z, c.z + kf.z * x + h.k.z * y + h.f.z * z] }
  // 肩甲：以肩關節為中心，手臂自然垂下時的座標（x 往外、y 往上）。
  const capAt = s => { const L = fit.limbs[s > 0 ? 'arml' : 'armr'], [A] = L.joints, [x, y, z] = L.axes[0]; return (u, v, w) => [0, 1, 2].map(i => A[i] + x[i] * u + y[i] * v + z[i] * w) }
  const id = rigging.id, one = name => [[id[name], 0, 0, 0], [255, 0, 0, 0]]
  function attach(shape, bone, s, set, materialFor, P, slot) {
    const own = P.layers, loose = !own.torso && !own.arm && !own.leg && !own.hips
    const mapper = layers => {
      if (bone === 'head') return slot === 'face' ? P.hug ? hug : faceMap : hat((g === 'f' ? SNUG : look.h === 3 ? SNUG_BUZZ : SNUG_M)[P.item.tpl])
      if (bone === 'foot') return footAt(s)
      if (bone === 'hand') return handAt(s)
      if (bone === 'cap') return capAt(s)
      if (bone === 'real') return (x, y, z) => [x, y, z]
      if (bone === 'skull') return (x, y, z) => [x, H.eye + y, z]
      if (slot === 'guard' && bone === 'front') return refit(fit, bone, s, { torso: outer.torso })
      if (['collar', 'inset', 'front', 'under'].includes(bone) || !loose || !['torso', 'hips', 'fore', 'upper'].includes(bone)) return refit(fit, bone, s, layers)
      // 項鍊、背包、手環壓在外面那層衣服上。
      const key = bone === 'torso' || bone === 'hips' ? 'torso' : 'arm', top = outer[key]
      return refit(fit, bone, s, top ? { [key]: { grid: top.grid, old: v => top.old(v) }, near } : {})
    }
    const plane = ['collar', 'inset', 'front', 'under', 'real'].includes(bone), trunk = plane || bone === 'torso' || bone === 'hips', ok = trunk ? i => armOf(i) < .4 && fit.part[5][i] < .5 : bone === 'upper' || bone === 'fore' ? i => armOf(i) > .35 && A.side[i] === s : i => legOf(i) > .35 && A.side[i] === s
    for (const [name, b] of shape.buckets) {
      if (!b.idx.length) continue
      const count = b.pos.length / 3, pos = new Float32Array(count * 3)
      for (const [from, to, layers] of b.spans ?? [[0, count, own]]) { const map = mapper(layers); for (let i = from; i < to; i++) pos.set(map(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]), i * 3) }
      const nor = seamed(b, pos), batch = into(set, materialFor(name)), first = batch.count, o = shape.origin
      const tone = trunk && !['collar', 'inset', 'under', 'real'].includes(bone) && own.torso?.fold ? region('torso', g, own.torso.loose) : null
      for (let i = 0; i < count; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
        let w
        if (bone === 'head' || bone === 'skull') w = one('head')
        else if (bone === 'cap') { const k = s > 0 ? 'l' : 'r'; w = [[id['upperarm_root_' + k], id['clavicle_' + k], 0, 0], [170, 85, 0, 0]] }
        else if (bone === 'hand') w = one(s > 0 ? 'hand_l' : 'hand_r')
        else if (bone === 'foot') { const k = s > 0 ? 'l' : 'r', toe = ease(z, .1, .17); w = [[id['foot_' + k], id['ball_' + k], 0, 0], [255 * (1 - toe), 255 * toe, 0, 0]] }
        else { const near = fit.blend(x, y, z, ok); w = trunk && !plane ? human.trunkWeights(body, near) : mixWeights(body, near) }
        // 零件跨過背後正中央時皺褶圖會接不起來，那附近讓皺褶淡掉。
        const around = tone && y < 1.5 ? Math.atan2(x, z - fit.axisZ(y - ORIGIN)) : 0, flat = tone && y < 1.5 ? foldAt(tone, fit.angle(around, y - ORIGIN), y - ORIGIN, own.torso.fold) : undefined
        if (flat) flat[2] *= 1 - ease(abs(around), 2.5, 2.92)
        batch.vertex([x, y, z], [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], [b.uv[i * 2], b.uv[i * 2 + 1]], [b.col[i * 3], b.col[i * 3 + 1], b.col[i * 3 + 2]], plane ? [x, y, z] : [b.pos[i * 3] + o[0], b.pos[i * 3 + 1] + o[1], b.pos[i * 3 + 2] + o[2]], ...w, flat)
      }
      for (const k of b.idx) batch.idx.push(first + k)
    }
  }
  const wear = (item, set = sets.main) => {
    const cat = item.cat ?? item.slot, draw = (WEAR[cat] ?? GEAR[cat] ?? (cat === 'guard' ? GUARD : null))?.[item.tpl]
    if (!draw) return null
    const P = new Piece(print && !item.print ? { ...item, print } : item, item.theme, look), range = RANGE[item.slot] ?? RANGE.set, mat = materials(item.theme, range)
    Object.assign(P, info)
    if (item.own) P.own = item.own
    P.top = ['set', 'top'].includes(item.slot) ? null : outer.torso
    P.hug = ['stickers', 'eyeblack', 'masq'].includes(item.tpl)
    draw(P)
    if (P.mask) ninjaMask(P, fit)
    if (P.headdress && !bought.hat) frillBand(P)
    if (P.veil && !bought.hat) bridalVeil(P)
    if (P.tail) catTail(P)
    P.flush()
    const made = stitch(P, P.cuts, set, mat), torso = made.findLast(m => m.c.part === 'torso' && !m.c.strip)
    for (const tube of P.tubes) hemTube(into(set, mat(tube.bucket)), fit, { ...tube, tint: new T.Color(tube.tint) })
    for (const [key, shape] of P.parts) {
      const s = key.endsWith('R') ? -1 : key.endsWith('L') ? 1 : 0, bone = s ? key.slice(0, -1) : key
      if (bone === 'bat' || bone === 'mitt') hold(bone).add(shape.build(item.tpl, mat))
      else attach(shape, bone, s, set, mat, P, item.slot)
    }
    for (const d of P.decals) {
      const map = refit(fit, d.bone, 0, d.layers ?? P.layers), mesh = decal(d.draw, (u, v) => map(...d.surface(u, v)), { w: d.w, h: d.h, nu: 16, nv: 12, split: d.back })
      const patch = human.skinDecal(mesh, body, fit, pose, i => armOf(i) < .4 && fit.part[5][i] < .5, torso && pressOn({ piece: torso.piece, look: torso.p.look }, mesh.geometry, d.raise))
      patch.userData.back = d.back
      extras.decals.push(patch)
    }
    // 裙子掛在褲頭或上衣外面。
    const under = P.layers.hips ?? P.layers.torso ?? outer.torso, up = P.layers.torso ?? outer.torso
    const hang = (a, y, l) => { const body0 = fit.torsoPoint(a, y, l), layers = [under, y > .06 ? up : null].filter(Boolean), z = fit.axisZ(y); let q = body0, r = Math.hypot(q[0], q[2] - z); for (const layer of layers) { const p = fit.torsoPoint(a, y, .003 + l * .3, layer.grid), d = Math.hypot(p[0], p[2] - z); if (d > r) { q = p; r = d } } return q }
    if (P.skirts.length) extras.skirts.push(...Skirt.layers(P.skirts.map(spec => new Skirt(P, spec, spec.bucket === 'main' ? mat('main2') : solids[spec.bucket], solids.cloth, fit, hang))))
    // 褲管和襪子把腿撐得多粗，裙襬要讓開。
    for (const { part, layer, len, top = -1, end = len } of P.cuts) if (part === 'leg' || part === 'sock') {
      extras.leg ??= Float32Array.from(fit.tube.leg)
      for (let i = 0; i < extras.leg.length; i++) { const t = GRID.T0 + Math.floor(i / GRID.NB) * GRID.DT; if (t > top - GRID.DT && t < end + GRID.DT) extras.leg[i] = max(extras.leg[i], layer.grid[i]) }
    }
    for (const spec of P.drapes) extras.drapes.push(new Drape(P, spec, mat('main2')))
    if (P.layers.torso && ['set', 'top'].includes(item.slot)) outer.torso = P.layers.torso
    if (P.layers.arm && ['set', 'top'].includes(item.slot)) { const { grid, old: f } = P.layers.arm, len = P.cuts.findLast(c => c.part === 'arm').len, rows = grid.length / 28, G2 = Float32Array.from(grid); for (let k = 0; k < rows; k++) if (-.3 + k * .05 > len) for (let i = 0; i < 28; i++) G2[k * 28 + i] = fit.tube.arm[k * 28 + i]; outer.arm = { grid: G2, old: t => t > len ? 0 : f(t) } }
    for (const spec of P.capes) {
      const top = P.layers.torso ?? outer.torso, grid = top?.grid ?? fit.radius
      extras.capes.push(new Cape(spec, spec.bucket === 'main2' ? mat('main2') : solids[spec.bucket], x => fit.neckPoint(PI - x * 1.42, lerp(.05, .074, x * x), top ? .02 : .012), (phi, y) => fit.sample(grid, phi, y), y => fit.axisZ(y), q => {
        const v = fit.nearest(q.x, q.y, q.z), C = fit.cloth, N = fit.clothNormal, d = v < 0 ? 9 : (q.x - C[v * 3]) * N[v * 3] + (q.y - C[v * 3 + 1]) * N[v * 3 + 1] + (q.z - C[v * 3 + 2]) * N[v * 3 + 2], need = top ? top.old(.45) + .01 : .012
        if (d >= need) return false
        q.x += N[v * 3] * (need - d); q.y += N[v * 3 + 1] * (need - d); q.z += N[v * 3 + 2] * (need - d)
        return true
      }))
    }
    for (const spin of P.spin) {
      const pivot = new T.Group(), at = spin.bone === 'head' ? hat()(...spin.at) : refit(fit, spin.bone, 0, outer.torso ? { torso: outer.torso } : {})(...spin.at)
      pivot.position.set(...at)
      if (spin.bone === 'head') pivot.scale.setScalar(.74)
      pivot.add(spin.part.build(item.tpl, mat))
      extras.spins.push({ ...spin, pivot, home: at })
      hold(spin.bone).add(pivot)
    }
    for (const [s, at, r] of P.flames) {
      const flame = new T.Mesh(new T.ConeGeometry(r, r * 5.4, 10, 1, true).translate(0, -r * 2.7, 0).rotateX(PI), new T.MeshBasicMaterial({ color: item.theme.glow ?? '#ff8a3d', transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false }))
      flame.geometry.rotateX(PI)
      flame.position.set(...footAt(s)(...at))
      extras.flames.push(flame)
      hold('foot' + (s < 0 ? 'R' : 'L')).add(flame)
    }
    iron ||= !!P.iron
    headgear ||= !!(P.hood || P.mask || P.headdress || P.veil)
    masked ||= !!P.mask
    return P
  }
  for (const slot of ['set', 'bottom', 'top', 'socks', 'shoes', 'face', 'neck', 'back', 'wrist', 'gloves', 'bat']) if (chosen[slot]) wear(chosen[slot])
  // 自己買的帽子攻守都戴；套裝自帶頭飾（貓耳、頭紗、忍者頭巾）就不再戴球帽；
  // 都沒有才用球隊的，打擊時換成頭盔。
  const cap = bought.hat ? chosen.hat : headgear ? null : chosen.hat, swap = cap && !bought.hat && uniform.helmet
  if (cap) { hatted = !OPEN_HATS.includes(cap.tpl); wear(cap, swap ? sets.field : sets.main) }
  if (swap) { wear({ slot: 'hat', cat: 'hat', tier: 0, ...uniform.helmet }, sets.bat); hatted = true }
  // 捕手護具。買來的帽子、上衣、褲襪鞋照樣露出來，只補上缺的護具。
  const vested = uniform.guard && !bought.set && !bought.top
  if (uniform.guard) wear({ slot: 'guard', cat: 'guard', tier: 0, ...uniform.guard, own: { head: !!cap && !swap || headgear, face: masked, top: !vested, leg: !!(bought.set || bought.bottom || bought.socks || bought.shoes) } }, sets.guard)
  if (iron) both(s => { const S = new Shape(REST.hand(s)); ironHand(S, { c: chosen.gloves.theme.c }, s, 1, [0, 0, 0]); attach(S, 'hand', s, sets.main, materials(chosen.gloves.theme, RANGE.gloves), { layers: {} }) })

  // ----- 變成帶骨架的網格 -----
  const root = new T.Group(), shown = { field: [], bat: [], guard: [] }
  root.name = 'person'
  const skinned = (geometry, material, name) => {
    const m = new T.SkinnedMesh(geometry, material)
    m.name = name
    m.bindMode = T.DetachedBindMode
    m.bind(pose.skeleton, IDENTITY)
    m.boundingSphere = new T.Sphere(V(0, 1, 0), 1.7)
    m.castShadow = m.receiveShadow = true
    root.add(m)
    return m
  }
  // 戴著棒球手套的那隻手整個在手套裡，連同長手套、護手都不畫。左投的手套在右手。
  const inMitt = [], palm = ['_l', '_r'].map(k => new Set(rigging.names.flatMap((n, i) => /^(hand|thumb|index|middle|ring|pinky)/.test(n) && n.endsWith(k) ? [i] : [])))
  const unhand = (mesh, list, hand) => { const bare = palm.map((_, s) => new T.BufferAttribute(new (mesh.geometry.index.array.constructor)(list.filter((v, i) => { const k = i - i % 3; return !(hand(list[k], s) && hand(list[k + 1], s) && hand(list[k + 2], s)) })), 1)); inMitt.push({ mesh, whole: mesh.geometry.index, bare }) }
  for (const [kind, set] of Object.entries(sets)) for (const [material, b] of set) {
    const geo = new T.BufferGeometry(), attr = (key, list, size, Type = Float32Array) => geo.setAttribute(key, new T.BufferAttribute(Type.from(list), size))
    attr('position', b.pos, 3); attr('normal', b.nor, 3); attr('uv', b.uv, 2); attr('color', b.col, 3); attr('rest', b.rest, 3); attr('fold', b.fold, 3); attr('skinIndex', b.joint, 4, Uint16Array); attr('skinWeight', b.weight.map(v => v / 255), 4)
    geo.setIndex(b.idx)
    const m = skinned(geo, material, 'cloth')
    if ([solids.glow, solids.veil, solids.lens, solids.gauze].includes(material)) m.castShadow = false
    if (kind !== 'main') { shown[kind].push(m); m.visible = kind === 'field' }
    const hand = (v, s) => { let w = 0; for (let k = v * 4; k < v * 4 + 4; k++) if (palm[s].has(b.joint[k])) w += b.weight[k]; return w > 140 }
    if (groups.has('mitt') && b.idx.some(v => hand(v, 0) || hand(v, 1))) unhand(m, b.idx, hand)
  }
  // 衣服蓋住的皮膚不畫，動作再大也不會從布裡穿出來。
  const index = []
  for (let i = 0; i < body.index.length; i += 3) {
    const t = [body.index[i], body.index[i + 1], body.index[i + 2]]
    if (t.every(v => hide[v] > .03) || info.closed && t.every(v => body.position[v * 3 + 1] < .056) || iron && t.every(v => fit.part[2][v] > .8 && A.arm[v] > 2.1)) continue
    index.push(...t)
  }
  const skin = skinned(human.skinGeometry(body, index, tuck), human.skinMaterial(look), 'skin')
  if (index.length) unhand(skin, index, (v, s) => fit.part[2][v] > .55 && A.side[v] === (s ? -1 : 1))
  human.dressHead(look, { body, fit, parts, root, hold, skinned, hatted, press: cap ? hatPress(cap.tpl) : masked ? hatPress('ninja') : null, extras })
  for (const x of [...extras.skirts, ...extras.drapes]) if (!x.spec.form) root.add(x.mesh)
  for (const mesh of extras.decals) root.add(mesh)
  for (const [key, group] of groups) if (key !== 'bat' && key !== 'mitt') { group.matrixAutoUpdate = false; root.add(group) }
  pose.lift = RAISE[chosen.shoes?.tpl] ?? 0

  // 傳說和神話單品的光暈與粒子，取最高級的那一件為主色。
  const worn = Object.values(bought), themes = worn.map(i => ({ item: i, t: THEMES[i.theme] })).filter(x => x.t.fx?.length).sort((a, b) => b.item.tier - a.item.tier || b.item.price - a.item.price)
  const best = themes.find(x => x.t.fx.includes('glow'))?.t, kinds = new Map()
  for (const { t } of themes) for (const kind of t.fx) if (SPARKS[kind] && !kinds.has(kind) && kinds.size < 3) kinds.set(kind, { kind, theme: t })
  const sparks = new Sparks([...kinds.values()]), aura = new T.Group()
  if (best && glowMap) {
    const soft = halo(glowMap, best.glow)
    soft.scale.set(2, 2.5, 1)
    aura.add(soft)
    if (themes[0].item.tier > 4) { const rays = halo(rayMap, best.glow); rays.scale.setScalar(2.9); rays.position.y = .12; aura.add(rays) }
    aura.position.y = 1.16
  }
  for (const s of aura.children) s.renderOrder = -1

  const value = outfitValue(look), rank = rankFor(value, g), last = V(), move = V(), drift = V(), tmp = V(), thigh = V(), face = human.expression(skin, root, 1 + (look.s ?? 0) * 7 + (look.h ?? 0) * 13 + (look.c ?? 0) * 29)
  let rig = null, power = glow, moved = false, turn = 0, lastTurn = null, mood = 'calm', guarded = false
  const ANCHOR = { head: 'head', torso: 'spine_03', hips: 'pelvis', footL: 'foot_l', footR: 'foot_r' }
  // 大腿、膝蓋、腳踝的中心和粗細（肌肉偏前、小腿偏後），褲管、襪子和上面的皺褶都算進去，裙襬照這個避開雙腿。
  const balls = [], legs = ['l', 'r'].map(k => {
    const side = k === 'l' ? 1 : -1, R = (t, a) => fit.limbR('leg', t, side * a, extras.leg)
    const around = (t, x, z) => { let r = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, q = R(t, a); r = max(r, Math.hypot(q * sin(a) - x, q * cos(a) - z)) } return r }
    const list = [[.06, 'thigh_'], [.28, 'thigh_'], [.62, 'thigh_'], [1, 'thigh_'], [1, 'calf_'], [1.35, 'calf_'], [1.85, 'calf_']].map(([t, bone]) => {
      const f = fit.frame(fit.limbs['leg' + k], t), x = (R(t, PI / 2) - R(t, -PI / 2)) / 2, z = (R(t, 0) - R(t, PI)) / 2
      return { at: V(...f.at.map((v, i) => v + f.x[i] * x + f.z[i] * z)), t, x, z, r: around(t, x, z), more: 0, bone: bone + k, now: V() }
    })
    // 兩個量測點中間鼓出來的地方（肌肉、皺褶）另外補上。
    for (let i = 1; i < list.length; i++) { const a = list[i - 1], b = list[i]; if (a.bone === b.bone) for (let q = 1; q < 8; q++) { const u = q / 8; b.more = max(b.more, around(lerp(a.t, b.t, u), lerp(a.x, b.x, u), lerp(a.z, b.z, u)) - lerp(a.r, b.r, u)) } }
    return list
  })
  // 球棒最粗的地方離棒身中心多遠。棒棒糖、魔杖這類大頭的要拿得離身體更開。
  const club = new T.Box3().setFromObject(groups.get('bat') ?? new T.Group()), girth = club.isEmpty() ? 0 : max(-club.min.x, club.max.x, -club.min.z, club.max.z)
  const rest = club.isEmpty() ? 0 : thickness(groups.get('bat'), .14, .36)
  const feet = ['l', 'r'].map(k => { const s = k === 'l' ? 1 : -1, c = cos(F.yaw), q = sin(F.yaw); return { bone: 'foot_' + k, heel: V(F.at[0] * s, .07 + pose.lift, F.at[2]), tip: V((F.at[0] + q * (F.hi[1] - .02)) * s, .05 + pose.lift, F.at[2] + c * (F.hi[1] - .02)), a: V(), b: V() } })
  const api = {
    // 需要另外處理圖層（例如地板倒影）時用：身上所有會畫出來的東西。
    each(fn) { root.traverse(fn); for (const key of ['bat', 'mitt']) groups.get(key)?.traverse(fn); for (const x of extras.capes) fn(x.mesh) },
    look, g, value, rank, bought, groups, uniform, pose, root, sets: shown,
    girth, rest, flare: max(0, ...extras.skirts.map(x => x.side)),
    items: worn.sort((a, b) => b.tier - a.tier || b.price - a.price),
    trail: bought.bat ? THEMES[bought.bat.theme].glow ?? THEMES[bought.bat.theme].c[3] : null,
    // 掛到遊戲的骨架上。骨頭的位置和角度都以 root 為準，四肢沿 -Y 往下。
    // rig: { root, world, torso, hips, head, sides: [{ s, upper, fore, thigh, shin, foot }], bat, mitt,
    //        lengths 四肢長度, hold(s) 手上棍棒的角度, reach(m, { leg, spine }) 掛上時告知手臂和腿的長度、骨盆到脖子的天生傾角 }
    // 可以重新掛到另一副骨架，例如上場亮相結束後換回比賽用的。
    mount(next) {
      for (const cape of extras.capes) cape.live = false
      rig = next
      moved = false
      lastTurn = null
      rig.lengths = { ...BONE, ...rig.lengths }
      pose.mount(rig)
      // 遊戲想知道這個人的手臂有多長（肩膀中間到手腕，公尺）、腿有多長（髖到腳踝），以及站直時脖子比骨盆前面多少（弧度）。
      const { limb: { arml, legl }, pelvis, point, id } = pose.rigging, neck = point[id.neck_01]
      rig.reach?.(arml.A.x + arml.L[0] + arml.L[1], { leg: legl.L[0] + legl.L[1], spine: Math.atan2(neck.z - pelvis.z, neck.y - pelvis.y) })
      rig.root.add(root, aura)
      if (rig.bat && groups.get('bat')) rig.bat.add(groups.get('bat'))
      if (rig.mitt && groups.get('mitt')) rig.mitt.add(groups.get('mitt'))
      for (const cape of extras.capes) rig.world.add(cape.mesh)
      for (const { points } of sparks.sets) rig.world.add(points)
      return api
    },
    helmet(on) { if (swap) { for (const m of shown.field) m.visible = !on && !guarded; for (const m of shown.bat) m.visible = on && !guarded } },
    // 蹲捕時戴上面罩和護具，自己的球帽先收起來。
    guard(on) { if (on !== guarded) { guarded = on; for (const m of shown.guard) m.visible = on; if (vested) for (const m of extras.decals) m.visible = !on || m.userData.back; if (swap) for (const m of [...shown.field, ...shown.bat]) m.visible = !on && shown.field.includes(m) } },
    mood(next = 'calm') { mood = next },
    // 沒拿球棒時手指的樣子：relaxed 放鬆、open 張開、fist 握拳、victory 比 YA。
    hands(left, right = left) { pose.hands.l = left; pose.hands.r = right },
    // 投球的那隻手握著球：手指包住球，球心就是遊戲給的手掌位置。
    ball(on) { pose.ball = !!on },
    glow(next) { power = next },
    // 骨架擺好姿勢之後呼叫。height 是畫面高度，讓粒子大小不受解析度影響。
    update(time, dt, { height = 900, visible = true } = {}) {
      if (!rig) return
      stage.time.value = time % 1000
      const { root: R } = rig, scale = abs(R.scale.y), floor = rig.floor ?? 0
      for (const cape of extras.capes) cape.mesh.visible = visible
      for (const { points } of sparks.sets) points.visible = visible && power > .02
      if (!visible) { moved = false; for (const cape of extras.capes) cape.live = false; return }
      if (moved && dt > 0) move.subVectors(R.position, last).divideScalar(dt)
      else move.set(0, 0, 0)
      if (move.length() > 14) move.set(0, 0, 0)
      last.copy(R.position)
      moved = true
      const spin = lastTurn === null || dt <= 0 ? 0 : Math.atan2(sin(R.rotation.y - lastTurn), cos(R.rotation.y - lastTurn)) / dt
      lastTurn = R.rotation.y
      turn += (clamp(spin, -9, 9) - turn) * min(1, dt * 9)
      const speed = Math.hypot(move.x, move.z), pace = clamp(speed / 5), c = cos(R.rotation.y), s = sin(R.rotation.y)
      drift.set(-(move.x * c - move.z * s), 0, -(move.x * s + move.z * c)).multiplyScalar(.022 / scale)
      if (drift.length() > .16) drift.setLength(.16)
      pose.solve(dt)
      const flip = pose.mirror ? -1 : 1
      root.scale.x = flip
      drift.x *= flip
      const gloved = rig.mitt?.visible && groups.has('mitt') ? flip > 0 ? 0 : 1 : -1
      for (const { mesh, whole, bare } of inMitt) { const index = gloved < 0 ? whole : bare[gloved]; if (mesh.geometry.index !== index) mesh.geometry.setIndex(index) }
      for (const [key, group] of groups) if (ANCHOR[key]) { group.matrix.copy(pose.at(ANCHOR[key])); group.matrixWorldNeedsUpdate = true }
      face.update(mood, time + value % 7, dt)
      if (extras.skirts.length) {
        const pads = []
        for (const leg of legs) { for (const q of leg) q.now.copy(q.at).applyMatrix4(pose.at(q.bone)); for (let i = 1; i < leg.length; i++) if (leg[i].bone === leg[i - 1].bone) pads.push(limb(leg[i - 1].now, leg[i].now, leg[i - 1].r + leg[i].more + .004, leg[i].r + leg[i].more + .004)) }
        // 兩條大腿是不是都往身體前面抬（站直是 0，蹲捕和滑壘是 1）。
        const J = pose.joint, front = tmp.set(0, 0, 1).applyQuaternion(pose.rig.hips.quaternion), raised = ease(min(...['l', 'r'].map(k => thigh.subVectors(J.knee[k], J.hip[k]).normalize().dot(front))), .34, .58)
        // 長裙的下襬連腳掌一起避開。
        if (extras.skirts.some(x => x.spec.len > .6)) for (const f of feet) { f.a.copy(f.heel).applyMatrix4(pose.at(f.bone)); f.b.copy(f.tip).applyMatrix4(pose.at(f.bone)); pads.push(limb(f.a, f.b, .058, .062)) }
        beads(pads, balls)
        for (const skirt of extras.skirts) skirt.update(pose, pose.rig.hips.quaternion, pads, balls, drift, .03, raised, [J.knee.l, J.knee.r])
      }
      for (const drape of extras.drapes) { const k = drape.spec.s > 0 ? 'l' : 'r'; drape.update(pose.joint.elbow[k], pose.joint.wrist[k], drift, .02) }
      if (extras.capes.length) {
        root.updateWorldMatrix(true, false)
        tmpM.multiplyMatrices(root.matrixWorld, pose.at('spine_03'))
        for (const cape of extras.capes) cape.update(tmpM, dt, time, scale, floor + .02)
      }
      for (const spin3 of extras.spins) {
        const { pivot, kind } = spin3
        if (kind === 'wing') {
          const f = (spin3.fast ?? 1) * (1 + pace * .8), flap = spin3.stiff ? .07 * sin(time * 1.6) : .24 * sin(time * 2.6 * f) + .07 * sin(time * 5.2 * f)
          pivot.rotation.set(-.1 - .06 * flap, spin3.s * (.5 + flap + pace * .3), spin3.s * (.06 + .1 * flap))
        } else if (kind === 'halo') { pivot.position.y = spin3.home[1] + .012 * sin(time * 2.2); pivot.rotation.set(.12 + .04 * sin(time * 1.4), time * .7, .05 * cos(time * 1.7)) }
        else pivot.rotation.set(.12 * sin(time * 2.1), .34 * sin(time * 1.7), .12 * cos(time * 1.3))
      }
      face.hair(clamp(-(move.x * s + move.z * c) * .11 / scale, -.8, .9), clamp(((move.x * c - move.z * s) * .1 / scale - turn * .09) * flip, -.8, .8), time, dt)
      for (const [i, flame] of extras.flames.entries()) { flame.scale.set(1, .5 + pace * .9 + .24 * sin(time * 31 + i * 2) + .16 * sin(time * 47 + i), 1); flame.material.opacity = .45 + pace * .45 }
      if (aura.children.length) {
        aura.children[0].material.opacity = power * (.27 + .05 * sin(time * 1.9))
        if (aura.children[1]) { aura.children[1].material.opacity = max(0, power - .25) * .3; aura.children[1].material.rotation = time * .16 }
      }
      sparks.update(R.getWorldPosition(tmp), dt, power, height, scale)
    },
    dispose() {
      root.removeFromParent()
      root.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material?.userData?.own) o.material.dispose() })
      for (const group of groups.values()) { group.removeFromParent(); group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose() }) }
      for (const x of extras.capes) { x.mesh.removeFromParent(); x.mesh.geometry.dispose() }
      for (const mesh of extras.decals) { mesh.material.map?.dispose(); mesh.material.dispose() }
      for (const { points } of sparks.sets) { points.removeFromParent(); points.geometry.dispose(); points.material.dispose() }
      pose.skeleton.dispose()
      aura.removeFromParent()
      rig = null
    },
  }
  return api
}
const tmpM = new T.Matrix4()

// 籃球、足球、排球的隊服：上衣印名字號碼，褲襪鞋照各球類的樣子。
export function sportKit(sport, { main, trim, dark, shorts, number, name, team }) {
  const hoop = sport === 'basketball'
  return {
    top: { tpl: hoop ? 'hoops' : 'teamshirt', theme: kit(main, trim, dark), print: { team, number, name, fill: trim, line: dark } },
    bottom: { tpl: hoop ? 'board' : 'shorts', theme: kit(shorts ?? main, shorts ? main : trim, dark) },
    socks: { tpl: sport === 'soccer' ? 'team' : 'crew', theme: kit(sport === 'soccer' ? main : '#f7f8f4', trim, dark) },
    shoes: { tpl: { basketball: 'hightop', soccer: 'cleats' }[sport] ?? 'sneaker', theme: kit(hoop ? '#23262f' : '#f4f5f2', main, main) },
  }
}
// 球隊制服用的配色：主色、暗色、亮色、點綴、副色。
export const kit = (main, trim, accent = trim) => ({ tier: 0, c: [main, shade(main, .42), '#' + new T.Color(main).lerp(new T.Color('#fff'), .22).getHexString(), trim, accent] })
