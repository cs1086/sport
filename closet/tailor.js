// 裁縫：把真人的體表裁成衣服，再把鈕扣、口袋、衣領這些零件縫到布料表面上。
import { torsoAt, armAt, legAt, legDepth, BONE } from './body3d.js?v=8'
import { GRID, ORIGIN, lerp, clamp, ease } from './fit.js?v=8'
import { region, foldAt, relief } from './folds.js?v=8'

const { sin, cos, abs, max, min, hypot, atan2, exp, round, floor, PI } = Math
const { Y0, DY, NA, T0, DT, NB } = GRID, TAU = PI * 2

// ---------- 布料表面 ----------

// 一件衣服的表面離身體多遠。布料會垂：下一列至少是上一列減掉 slope，
// 所以寬鬆的上衣從胸口直直垂下，合身的才貼著腰。
// flat 是沒有皺褶的大輪廓，grid 加上皺褶的起伏，口袋和鈕扣會跟著布面走。
export function torsoLayer(fit, { lift, slope = .4, tuck = false, under, fold = 0, kind = 'torso' } = {}) {
  const rows = fit.radius.length / NA, grid = new Float32Array(rows * NA), taut = ease(lift(.3), .006, .016) * .8
  // 越寬鬆的布越是繃過身體的凹處；下襬圍著兩條腿。
  const base = under ?? fit.radius.map((r, i) => { const y = Y0 + floor(i / NA) * DY - ORIGIN; return lerp(r, fit.hull[i], kind === 'hips' ? taut * ease(y, -.02, .06) : max(taut, ease(y, .03, -.03))) })
  for (let k = rows - 1; k >= 0; k--) {
    const y = Y0 + k * DY - ORIGIN, l = lift(y)
    for (let i = 0; i < NA; i++) {
      let r = base[k * NA + i] + l
      if (y < .46 && k < rows - 1) r = max(r, grid[(k + 1) * NA + i] - slope * DY)
      grid[k * NA + i] = r
    }
  }
  if (tuck) for (let k = 0; k < rows; k++) { // 紮進褲頭：腰線上方微微鼓起，腰線以下收緊
    const y = Y0 + k * DY - ORIGIN, w = ease(y, .082, .135)
    if (w < 1) for (let i = 0; i < NA; i++) grid[k * NA + i] = lerp(base[k * NA + i] + min(lift(y), .0045), grid[k * NA + i], w)
  }
  // 寬鬆的上衣在腰臀要留空間給底下的褲子。
  const spare = kind === 'torso' && !tuck && lift(.25) > .0125, gap = i => spare ? .0025 + .0105 * ease(Y0 + floor(i / NA) * DY - ORIGIN, .13, .03) : .0025
  return { ...crease(fit.g, kind, grid, base, NA, fold, lift(.25), gap, tuck ? i => ease(Y0 + floor(i / NA) * DY - ORIGIN, .095, .15) : undefined), old: lift, kind }
}
function crease(g, kind, flat, base, cols, fold, room, gap = () => .0025, keep = () => 1) {
  const loose = room > .0175, map = fold ? relief(kind, g, loose) : null
  if (!map) return { grid: flat, flat, loose, fold }
  const grid = new Float32Array(flat.length)
  for (let i = 0; i < flat.length; i++) grid[i] = max(flat[i] + map[i] * fold * keep(i), min(flat[i], base[i] + gap(i)), flat[i] - .012)
  return { grid, flat, loose, fold }
}
export function limbLayer(fit, key, { lift, slope = .35, from = 0, fold = 0 } = {}) {
  const base = fit.tube[key], rows = base.length / NB, grid = new Float32Array(base.length), L = key === 'arm' ? .27 : .44
  for (let k = 0; k < rows; k++) {
    const t = T0 + k * DT, l = lift(t)
    for (let i = 0; i < NB; i++) { let r = base[k * NB + i] + l; if (t > from + .18 && k) r = max(r, grid[(k - 1) * NB + i] - slope * DT * L); grid[k * NB + i] = r }
  }
  return { ...crease(fit.g, key, grid, base, NB, fold, lift(.5)), old: lift, kind: key }
}

// ---------- 裁片 ----------

// fields 是每條裁線：頂點離裁線多遠（公尺），正的留下。每個三角面依序被每條線切開，
// 再窄的滾邊也裁得出平順的邊緣；邊緣往裡折一圈，看得到布料的厚度。
// 裁出來的頂點記成原本頂點的混合：[[編號, 比例], …]。
// inlays 是縫在這塊布上的滾邊、條紋：不另外疊一層，而是把同一塊布照線分開，
// 兩邊共用頂點，手腳怎麼彎都不會被底下的布蓋住。
export function cut(fit, fields, place, { rim = .0035, thin = false, smooth, fine = 3, tris, inlays = [] } = {}) {
  const index = tris ?? fit.body.index, { weld } = fit, ids = new Map(), src = [], from = [], open = new Map(), touched = [], nf = fields.length
  const all = [...fields], spans = inlays.map(list => { const start = all.length; all.push(...list); return [start, all.length] }), polys = [], along = new Map()
  const vertex = (q, t, f, tag) => {
    const s = []
    for (let k = 0; k < 3; k++) if (q[k] > 1e-4) s.push([t[k], q[k]])
    if (s.length === 2 && s[0][0] > s[1][0]) s.reverse()
    const key = s.length === 1 ? s[0][0] : s.length === 2 ? (s[0][0] * 65536 + s[1][0]) * 4096 + Math.round(s[1][1] * 4095) + 1e6 : -((f * 4096 + Math.round(q[0] * 4095)) * 4096 + Math.round(q[1] * 4095)) - 1
    if (!ids.has(key)) {
      ids.set(key, src.length)
      if (s.length === 2) { const edge = s[0][0] * 65536 + s[1][0]; if (!along.has(edge)) along.set(edge, []); along.get(edge).push([src.length, s[1][1]]) }
      src.push(s); from.push(-1)
    }
    const id = ids.get(key)
    if (tag >= 0) from[id] = tag
    return id
  }
  const lerp3 = (a, b, s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]
  // 一塊多邊形沿著第 k 條線分成裡外兩塊；e 是每條邊的來歷（-1 內部，其他是裁線）。
  const split = ({ p, e }, k) => {
    if (p.every(c => c.d[k] > 0)) return [{ p, e }, null]
    if (p.every(c => c.d[k] <= 0)) return [null, { p, e }]
    const A = { p: [], e: [] }, B = { p: [], e: [] }
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], x = a.d[k], y = b.d[k], own = x > 0 ? A : B, other = x > 0 ? B : A
      own.p.push(a); own.e.push(e[i])
      if (x > 0 === y > 0) continue
      const s = x / (x - y), c = { q: lerp3(a.q, b.q, s), d: a.d.map((v, j) => v + (b.d[j] - v) * s), tag: e[i] >= 0 ? e[i] : undefined }
      own.p.push(c); own.e.push(-1); other.p.push(c); other.e.push(e[i])
    }
    return [A.p.length > 2 ? A : null, B.p.length > 2 ? B : null]
  }
  // 至少兩個頂點屬於這塊布，共用的那條邊就要和隔壁用同一種算法。
  const known = (x, y, z) => (x > -.9) + (y > -.9) + (z > -.9) > 1
  const whole = (t, f, part) => polys.push([part, vertex([1, 0, 0], t, f), vertex([0, 1, 0], t, f), vertex([0, 0, 1], t, f)])
  for (let f = 0; f < index.length; f += 3) {
    const t = [weld[index[f]], weld[index[f + 1]], weld[index[f + 2]]]
    let out = false, cross = false, bend = false, part = 0
    for (let k = 0; k < nf && !out; k++) { const v = fields[k].v, x = v[t[0]], y = v[t[1]], z = v[t[2]]; if (x <= 0 && y <= 0 && z <= 0 && max(x, y, z) < (fields[k].at ? -.02 : 0) + 1e-9) out = true; else { const low = min(x, y, z); if (low <= (fields[k].at ? .012 : 0)) { cross = true; if (fields[k].at && known(x, y, z)) bend = true } } }
    if (out) continue
    touched.push(f)
    // 這塊三角面碰到哪些滾邊：整塊在裡面、整塊在外面，或被線穿過。
    const near = []
    spans.forEach(([a, b], k) => {
      let state = 1, soft = false
      for (let j = a; j < b && state; j++) { const v = all[j].v, x = v[t[0]], y = v[t[1]], z = v[t[2]], hi = max(x, y, z), low = min(x, y, z); if (hi <= (all[j].at ? -.02 : 0)) state = 0; else if (low <= (all[j].at ? .012 : 0)) { state = 2; if (all[j].at && known(x, y, z)) soft = true } }
      if (state === 1) part = k + 1
      if (state) near.push([k, state])
      if (state === 2) { cross = true; bend ||= soft }
    })
    if (!cross) { whole(t, f, part); continue }
    // 裁線會彎：先把三角面分成小塊，每個小角落重新算一次離裁線多遠。
    const m = bend ? fine : 1, grid = [], used = all.map((_, j) => j < nf || near.some(([k]) => j >= spans[k][0] && j < spans[k][1]))
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
      const q = [(m - i - j) / m, i / m, j / m], s = [[t[0], q[0]], [t[1], q[1]], [t[2], q[2]]]
      ;(grid[i] ??= [])[j] = { q, d: all.map(({ v, at }, c) => !used[c] ? -1 : bend && at && !s.some(([i, w]) => w > 1e-6 && v[i] <= -.9) ? at(s) : q[0] * v[t[0]] + q[1] * v[t[1]] + q[2] * v[t[2]]) }
    }
    const points = grid.flat()
    if (points.every(c => fields.every((_, k) => c.d[k] > 0))) {
      // 重新算過之後其實沒有被切到，整塊照舊。
      let single = 0, clean = true
      for (const [k] of near) { const [a, b] = spans[k]; if (points.every(c => { for (let j = a; j < b; j++) if (c.d[j] <= 0) return false; return true })) single = k + 1; else { let gone = false; for (let j = a; j < b && !gone; j++) gone = points.every(c => c.d[j] <= 0); if (!gone) clean = false } }
      if (clean) { whole(t, f, single); continue }
    }
    const small = []
    for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) { small.push([grid[i][j], grid[i + 1][j], grid[i][j + 1]]); if (j < m - i - 1) small.push([grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]) }
    const keep = ({ p, e }, to) => {
      const id = p.map(c => vertex(c.q, t, f, c.tag ?? -1)), list = id.filter((v, i) => v !== id[(i + id.length - 1) % id.length])
      if (list.length > 2) polys.push([to, ...list])
      e.forEach((k, i) => { const a = id[i], b = id[(i + 1) % id.length]; if (k >= 0 && a !== b) open.set(a + '_' + b, [a, b, 0, fields[k].name, to]) })
    }
    for (const corner of small) {
      let poly = corner, edge = [-1, -1, -1]
      for (let k = 0; k < nf && poly.length; k++) {
        if (poly.every(c => c.d[k] > 0)) continue
        const next = [], tags = []
        for (let e = 0; e < poly.length; e++) {
          const a = poly[e], b = poly[(e + 1) % poly.length], x = a.d[k], y = b.d[k]
          if (x > 0) { next.push(a); tags.push(edge[e]) }
          if (x > 0 !== y > 0) { const s = x / (x - y); next.push({ q: lerp3(a.q, b.q, s), d: a.d.map((v, c) => v + (b.d[c] - v) * s), tag: k }); tags.push(x > 0 ? k : edge[e]) }
        }
        poly = next; edge = tags
      }
      if (poly.length < 3) continue
      // 後縫的滾邊壓在先縫的上面。
      let rest = [{ p: poly, e: edge }]
      for (let c = near.length - 1; c >= 0; c--) {
        const [a, b] = spans[near[c][0]], left = []
        for (const piece of rest) { let inner = piece; for (let j = a; j < b && inner; j++) { const [x, y] = split(inner, j); if (y) left.push(y); inner = x } if (inner) keep(inner, near[c][0] + 1) }
        rest = left
      }
      for (const piece of rest) keep(piece, 0)
    }
  }
  // 隔壁三角面在共用的邊上多切了一點，這一邊也要接到那一點，彎曲時才不會裂開。
  const tri = inlays.map(() => []), main = []
  for (const list of along.values()) list.sort((a, b) => a[1] - b[1])
  const between = (a, b) => {
    const A = src[a], B = src[b]
    if (A.length > 2 || B.length > 2) return null
    const v = [...new Set([...A, ...B].map(x => x[0]))]
    if (v.length !== 2) return null
    const lo = min(v[0], v[1]), hi = max(v[0], v[1]), points = along.get(lo * 65536 + hi)
    if (!points) return null
    const where = s => s.length === 2 ? s[1][1] : s[0][0] === hi ? 1 : 0, x = where(A), y = where(B), found = points.filter(([id, w]) => id !== a && id !== b && w > min(x, y) + 1e-5 && w < max(x, y) - 1e-5).map(q => q[0])
    return found.length ? x < y ? found : found.reverse() : null
  }
  for (const [part, ...list] of polys) {
    const ring = []
    list.forEach((a, i) => { ring.push(a); const more = between(a, list[(i + 1) % list.length]); if (more) ring.push(...more) })
    const into = part ? tri[part - 1] : main
    for (let i = 2; i < ring.length; i++) into.push(ring[0], ring[i - 1], ring[i])
  }
  const n = src.length, P = [0, 0, 0]
  // 接縫（袖孔）兩側的布片用同一條算式，縫起來才不會有洞。
  const seam = from.map(k => k >= 0 && fields[k].name === 'arm')
  const borders = [...open.values()], lay = flat => { const out = new Float32Array(n * 3); src.forEach((s, k) => { for (const [i, w] of s) { place(i, P, seam[k], flat); for (let c = 0; c < 3; c++) out[k * 3 + c] += P[c] * w } }); return trimEdges(out, borders) }
  // 皺褶的明暗交給法線貼圖，頂點法線只記衣服的大輪廓。
  const pos = lay(false), normal = new Float32Array(n * 3)
  // 法線從原本的頂點內插，細分過的小三角面才不會一塊一塊的。
  const used = new Map(), flat = [], faces = []
  for (const f of touched) for (let k = 0; k < 3; k++) { const i = weld[index[f + k]]; if (!used.has(i)) { used.set(i, used.size); place(i, P, false, smooth); flat.push(P[0], P[1], P[2]) } faces.push(used.get(i)) }
  const round = smoothNormals(flat, faces)
  src.forEach((s, k) => { let x = 0, y = 0, z = 0; for (const [i, w] of s) { const j = used.get(i) * 3; x += round[j] * w; y += round[j + 1] * w; z += round[j + 2] * w } const l = hypot(x, y, z) || 1; normal[k * 3] = x / l; normal[k * 3 + 1] = y / l; normal[k * 3 + 2] = z / l })
  const edges = rim ? borders : []
  return { fit, src, seam, pos: Array.from(pos), tri: main, normal, edges, open: edges.filter(o => !o[4]), rim, thin, inlays: tri.map((list, k) => ({ tri: list, open: edges.filter(o => o[4] === k + 1) })) }
}
// 裁線磨順：領口、袖口、下襬是一條平滑的曲線，不會跟著三角面忽高忽低。
function trimEdges(P, borders, passes = 4) {
  const near = new Map()
  for (const [a, b, , tag] of borders) if (tag !== 'arm' && tag !== 'off') for (const [x, y] of [[a, b], [b, a]]) { const v = near.get(x) ?? { list: [], tag, corner: false }; v.list.push(y); if (v.tag !== tag) v.corner = true; near.set(x, v) }
  const line = [...near].filter(([, v]) => v.list.length > 1 && !v.corner)
  for (let pass = 0; pass < passes; pass++) {
    const w = pass % 2 ? -.53 : .5 // 一收一放，磨平鋸齒但不縮小
    const next = line.map(([k, { list }]) => [0, 1, 2].map(c => { let m = 0; for (const j of list) m += P[j * 3 + c]; return P[k * 3 + c] + (m / list.length - P[k * 3 + c]) * w }))
    line.forEach(([k], i) => P.set(next[i], k * 3))
  }
  return P
}
export function smoothNormals(pos, tri) {
  const N = new Float32Array(pos.length)
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z }
  }
  for (let i = 0; i < N.length; i += 3) { const l = hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l }
  return N
}

// ---------- 版片 ----------

// 一片布的裁線、放到身上的位置，以及印花、皺褶的座標。
// cut 規格在 wear3d.js：part 是部位，edges 是每條裁線（正值在布的這一側），
// lift 是離身體多遠，layer 是布面，extra 是縫在布面上的滾邊再高多少。
export function pattern(fit, c) {
  const { count: n, position: B } = fit.body, { cloth: C, clothNormal: N0, at: A, part, weld } = fit, g = fit.g, { layer, extra = 0 } = c, own = c.lift
  const names = [...Object.keys(c.edges), ...(c.part === 'torso' || c.part === 'arm' ? ['arm'] : []), 'off'], fields = names.map(name => ({ name, v: new Float32Array(n).fill(-1) })), at = Object.fromEntries(fields.map(f => [f.name, f.v]))
  const legOf = i => part[3][i] + part[4][i], armOf = i => part[1][i] + part[2][i], push = (i, out, l) => { for (let k = 0; k < 3; k++) out[k] = C[i * 3 + k] + N0[i * 3 + k] * l }
  // 裁線沒有寫到的頂點算在布外；沒有限制的裁線填一個大的正值。
  // 離裁線不到一公釐多的頂點直接當成在線上，才不會裁出碎片。
  const set = (i, list) => { for (const f of fields) f.v[i] = 9; for (const k in list) at[k][i] = k === 'arm' && abs(list[k]) < .0016 ? 0 : list[k] }
  const bendy = (k, f) => { const x = fields.find(v => v.name === k); if (x) x.at = f }
  const mix = (s, a) => { let v = 0; for (const [i, w] of s) v += a[i] * w; return v }, turn = (s, a) => { const r = a[s[0][0]]; let v = 0; for (const [i, w] of s) { let d = a[i] - r; if (d > PI) d -= TAU; else if (d < -PI) d += TAU; v += d * w } return r + v }
  // 肩膀上的布靠重力貼著身體，越接近領口越貼脖子，不會懸空露出洞。
  const shell = (spec, i) => { const y = A.y[i], l = spec.lift(y), up = spec.over ?? 0, snug = min(l, .0045 + up), neck = spec.neckline?.(A.a[i], y, abs(C[i * 3]), facing(C[i * 3 + 2]), A.neck[i]) ?? 1, top = ease(N0[i * 3 + 1], .3, .85) * ease(y, .3, .42); return lerp(lerp(l, min(l, .0065 + up), top), snug, 1 - ease(neck, 0, .075)) }
  const tone = layer?.fold ? region(layer.kind, g, layer.loose) : null
  let place, look
  if (c.part === 'torso') {
    for (let i = 0; i < n; i++) {
      if (weld[i] !== i) continue
      const y = A.y[i], a = A.a[i], x = abs(C[i * 3])
      if (part[5][i] > .6 || legOf(i) > .97 && y < -.066) continue
      const e = { arm: -A.hole[i] - (c.arms === false ? .002 : 0) }
      for (const k in c.edges) e[k] = c.edges[k](a, y, x, facing(C[i * 3 + 2]), A.neck[i])
      set(i, e)
    }
    for (const k in c.edges) bendy(k, s => { let x = 0, z = 0, y = 0; for (const [i, w] of s) { x += C[i * 3] * w; z += C[i * 3 + 2] * w; y += A.y[i] * w } return c.edges[k](turn(s, A.a), y, abs(x), facing(z), mix(s, A.neck)) })
    place = (i, out, joined, flat) => {
      const y = A.y[i], phi = A.phi[i], l = shell(c, i) + extra, hole = joined ? 0 : ease(-A.hole[i], .004, .05), w = ease(y, .5, .41) * hole
      push(i, out, l)
      if (w > 0) { const z0 = fit.axisZ(y), R = max(hypot(C[i * 3], C[i * 3 + 2] - z0) + .002, fit.sample(flat ? layer.flat : layer.grid, phi, y)) + extra; out[0] = lerp(out[0], R * sin(phi), w); out[2] = lerp(out[2], z0 + R * cos(phi), w); out[1] = lerp(out[1], C[i * 3 + 1], w) }
      if (c.warp) { const q = [out[0], y, out[2]]; c.warp(q, A.a[i], y); out[0] = q[0]; out[2] = q[2] }
    }
    look = (s, p) => { const y = p[1] - ORIGIN, z = fit.axisZ(y), a = fit.angle(atan2(p[0], p[2] - z), y), pit = exp(-((mix(s, A.hole) / .035) ** 2)) * ease(y, .46, .36); return { uv: [a / TAU * 1.08, y, 1.08], rest: [p[0], p[1], p[2] - z], ao: .99 - .22 * pit, fold: tone && foldAt(tone, a, y, layer.fold) } }
  } else if (c.part === 'arm') {
    const body = c.body
    for (let i = 0; i < n; i++) {
      if (weld[i] !== i) continue
      if (c.side && A.side[i] !== c.side || A.arm[i] > 5) continue
      const e = { arm: A.hole[i] }
      for (const k in c.edges) e[k] = c.edges[k](A.arm[i], A.armA[i] * A.side[i])
      set(i, e)
    }
    for (const k in c.edges) bendy(k, s => c.edges[k](mix(s, A.arm), turn(s, A.armA) * A.side[s[0][0]]))
    place = (i, out, joined, flat) => {
      const t = A.arm[i], s = A.side[i], a = A.armA[i], limb = fit.limbs[s > 0 ? 'arml' : 'armr'], hole = joined ? 0 : ease(A.hole[i], .004, .06), high = own(max(t, 0)), top = c.puff ? 0 : ease(N0[i * 3 + 1], -.12, .6) * ease(t, 1.05, .4), l = lerp(body ? shell(body, i) : high, lerp(high, min(high, .0075 + (body?.over ?? 0)), top), hole) + extra, w = ease(t, .16, .42) * hole * (1 - top)
      push(i, out, l)
      if (w > 0) { const f = fit.frame(limb, t), q = [0, 1, 2].map(k => C[i * 3 + k] - f.at[k]), r0 = hypot(q[0] * f.x[0] + q[1] * f.x[1] + q[2] * f.x[2], q[0] * f.z[0] + q[1] * f.z[1] + q[2] * f.z[2]), R = max(r0 + .002, fit.limbR('arm', t, s > 0 ? a : -a, flat ? layer.flat : layer.grid)) + extra; for (let k = 0; k < 3; k++) out[k] = lerp(out[k], f.at[k] + (f.x[k] * sin(a) + f.z[k] * cos(a)) * R, w) }
    }
    look = q => { const i = q[0][0], u = mix(q, A.arm), s = A.side[i], m = turn(q, A.armA), r = .05, pit = exp(-((mix(q, A.hole) / .035) ** 2)) * ease(A.y[i], .46, .36); return { uv: [m / TAU * .36, -u * .326, .36], rest: [s * .2 + r * sin(m), 1.43 - u * .326, r * cos(m)], ao: .99 - .22 * pit, fold: tone && mirror(foldAt(tone, m * s, u, layer.fold), s) } }
  } else if (c.part === 'leg' || c.part === 'sock') {
    const limits = (t, la, a, y) => {
      const e = {}
      if (c.strip && t > 5) { e.side = c.edges.side(0, abs(a)); e.edge = c.edges.edge(0, abs(a)); e.lo = c.waist(a, y) }
      else if (c.part === 'sock' || c.strip) for (const k in c.edges) e[k] = c.edges[k](t, la)
      else { e.waist = c.edges.waist(a, y); if (t < 5) e.cuff = c.edges.cuff(t) }
      return e
    }
    const sock = c.part === 'sock', hips = c.hips?.fold ? region('hips', g, layer.loose) : null
    for (let i = 0; i < n; i++) {
      if (weld[i] !== i) continue
      const t = A.leg[i], on = legOf(i)
      if (c.floor && C[i * 3 + 1] < c.floor) continue
      if (armOf(i) > .2 || A.y[i] > .3 || (sock || c.strip && !c.edges.side) && (t > 5 || on < .5)) continue
      set(i, limits(t, A.legA[i] * A.side[i], A.a[i], A.y[i]))
    }
    for (const k in c.edges) bendy(k, s => limits(s.some(([i]) => A.leg[i] > 5) ? 9 : mix(s, A.leg), turn(s, A.legA) * A.side[s[0][0]], turn(s, A.a), mix(s, A.y))[k] ?? 9)
    place = (i, out, joined, flat) => {
      const t = A.leg[i], s = A.side[i], a = A.legA[i], limb = fit.limbs[s > 0 ? 'legl' : 'legr'], on = t < 5 ? ease(t, .1, .38) * ease(legOf(i), .3, .9) : 0, far = t < 5 ? own(clamp(t, 0, 2)) : 0, l = (sock ? far : lerp(c.high, far, on)) + extra
      push(i, out, l)
      const w = t < 2 ? on * ease(t, 2, 1.94) : 0
      if (w > 0) { const f = fit.frame(limb, t), q = [0, 1, 2].map(k => C[i * 3 + k] - f.at[k]), r0 = hypot(q[0] * f.x[0] + q[1] * f.x[1] + q[2] * f.x[2], q[0] * f.z[0] + q[1] * f.z[1] + q[2] * f.z[2]), R = max(r0 + .002, fit.limbR('leg', t, s > 0 ? a : -a, flat ? layer.flat : layer.grid)) + extra; for (let k = 0; k < 3; k++) out[k] = lerp(out[k], f.at[k] + (f.x[k] * sin(a) + f.z[k] * cos(a)) * R, w) }
      else if (c.hips) { // 褲頭照著和皮帶、裙腰同一個輪廓，才不會從皮帶裡頂出來
        const y = A.y[i], phi = A.phi[i], G = flat ? c.hips.flat : c.hips.grid, w2 = ease(y, -.02, .03)
        if (hips && !flat && t > 5) push(i, out, l + fit.sample(c.hips.grid, phi, y) - fit.sample(c.hips.flat, phi, y))
        if (w2 > 0) { const R = fit.sample(G, phi, y) + extra; out[0] = lerp(out[0], R * sin(phi), w2); out[1] = lerp(out[1], C[i * 3 + 1], w2); out[2] = lerp(out[2], fit.axisZ(y) + R * cos(phi), w2) }
      }
    }
    look = (q, p) => {
      const i = q[0][0], u = mix(q, A.leg), on = u < 2.6 && u > .12, s = A.side[i], y = p[1] - ORIGIN, a = turn(q, A.legA)
      const inner = max(0, 1 - abs(p[0]) / .05) * ease(p[1], .72, .84) * ease(p[1], .98, .9)
      // 熨線：褲管正中央一道淺淺的折。
      const press = c.crease && on ? 1 + .1 * exp(-((a / .12) ** 2)) : 1
      // 骨盆和腿各用一塊圖，交界處皺褶淡出；跨在交界上的三角面整塊改用骨盆的圖。
      const upper = () => { const b = fit.angle(atan2(p[0], p[2] - fit.axisZ(y)), y); return { uv: [b / TAU * 1.08, y, 1.08], rest: [p[0], p[1], p[2] - fit.axisZ(y)], ao: .99 - .26 * inner, fold: hips && foldAt(hips, b, y, layer.fold * (u < 2.6 ? 1 - ease(u, .02, .12) : 1) * (1 - ease(-y, .02, .1) * ease(abs(p[0]), .1, .03))), chart: 1 } }
      if (!on) return upper()
      return { uv: [a / TAU * .54, -u * .438, .54], rest: [s * .093 + .07 * sin(a), .936 - u * .438, .07 * cos(a)], ao: (.99 - .24 * inner) * press, fold: tone && mirror(foldAt(tone, a * s, u, layer.fold * ease(u, .14, .34)), s), chart: 0, upper }
    }
  } else { // 蒙面布：從鼻樑往下貼著臉
    for (let i = 0; i < n; i++) if (weld[i] === i && part[5][i] + part[6][i] > .5) { const e = {}; for (const k in c.edges) e[k] = c.edges[k](B[i * 3], B[i * 3 + 1], B[i * 3 + 2]); set(i, e) }
    place = (i, out) => c.place(i, out)
    look = (s, p) => ({ uv: [p[0], p[1], 9], rest: p })
  }
  // 被布蓋住多深，用來決定底下的皮膚要不要畫。
  // joined 表示袖孔縫著另一片布，不算邊緣。
  const value = (i, joined) => { let v = 9; for (const f of fields) if (!joined || f.name !== 'arm') v = min(v, f.v[i]); return v }
  return { fields, place, look, value, tris: fit.tris[c.part] }
}
// 0 是背面、1 是正面，肩線上漸變，前後領口才會接成一條。
const facing = z => ease(z, -.014, .034)
// 右手、右腿用左邊的圖左右翻過來，繞一圈的方向也相反。
const mirror = (f, s) => { if (s < 0) f[3] = -f[3]; return f }

// ---------- 網格 ----------

const NOFOLD = [0, 0, 0]
// 同一種材質的所有零件收在一起，最後做成一個有骨架的網格。
export class Batch {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.rest = []; this.fold = []; this.joint = []; this.weight = []; this.idx = [] }
  get count() { return this.pos.length / 3 }
  vertex(p, n, uv, col, rest, joints, weights, fold) {
    fold ??= NOFOLD
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(uv[0], uv[1]); this.col.push(col[0], col[1], col[2]); this.rest.push(rest[0], rest[1], rest[2]); this.fold.push(fold[0], fold[1], fold[2]); this.joint.push(...joints); this.weight.push(...weights); return this.count - 1 }
}
// 幾個頂點的骨架權重混合，留最重的四根骨頭。
export function mixWeights(body, src) {
  const { joints: J, weights: W } = body.garment ?? body.skin ?? body
  if (src.length === 1) { const i = src[0][0] * 4; return [[J[i], J[i + 1], J[i + 2], J[i + 3]], [W[i], W[i + 1], W[i + 2], W[i + 3]]] }
  const sum = new Map()
  for (const [i, w] of src) for (let k = 0; k < 4; k++) sum.set(J[i * 4 + k], (sum.get(J[i * 4 + k]) ?? 0) + W[i * 4 + k] * w)
  const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), total = top.reduce((s, v) => s + v[1], 0) || 1
  while (top.length < 4) top.push([0, 0])
  return [top.map(v => v[0]), top.map(v => v[1] / total * 255)]
}
// 裁片加進批次。look(k) 回傳 { uv, rest, ao }；圖樣的接縫把跨過背後中線的三角面拆開。
export function sew(batch, piece, tint, look) {
  const { fit, src, pos, tri, normal, open, rim, thin } = piece, at = k => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]], N = k => [normal[k * 3], normal[k * 3 + 1], normal[k * 3 + 2]]
  const info = src.map((s, k) => look(s, at(k))), weights = src.map(s => mixWeights(fit.body, s)), ids = new Map()
  const put = (k, turn, lift) => {
    const key = k * 4 + turn + (lift ? 2 : 0)
    if (!ids.has(key)) { const { uv, rest, fold, ao = 1 } = lift ? info[k].high ??= info[k].upper() : info[k]; ids.set(key, batch.vertex(at(k), N(k), [uv[0] + turn * uv[2], uv[1]], [tint.r * ao, tint.g * ao, tint.b * ao], rest, ...weights[k], fold && [fold[0] + turn * fold[3], fold[1], fold[2]])) }
    return ids.get(key)
  }
  for (let i = 0; i < tri.length; i += 3) {
    const t = [tri[i], tri[i + 1], tri[i + 2]], mixed = t.map(k => info[k].chart === 0 && t.some(q => info[q].chart === 1)), u = t.map((k, c) => { const { uv } = mixed[c] ? info[k].high ??= info[k].upper() : info[k]; return uv[0] / (uv[2] || 1) }), hi = max(...u), split = hi - min(...u) > .5
    batch.idx.push(...t.map((k, c) => put(k, split && u[c] < hi - .5 ? 1 : 0, mixed[c])))
  }
  if (!open.length) return
  // 收邊：翻到裡面再往回折一段。
  const inward = new Map()
  for (const [a, b] of open) { const p = at(a), q = at(b), e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; for (const k of [a, b]) { const n = N(k), v = inward.get(k) ?? [0, 0, 0]; inward.set(k, [v[0] + n[1] * e[2] - n[2] * e[1], v[1] + n[2] * e[0] - n[0] * e[2], v[2] + n[0] * e[1] - n[1] * e[0]]) } }
  const ring = new Map()
  for (const [k, v] of inward) {
    const l = hypot(...v) || 1, d = v.map(x => x / l), n = N(k), p = at(k), { uv, rest, fold, ao = 1 } = info[k]
    const make = (into, depth, shade, nn) => batch.vertex(p.map((x, i) => x + d[i] * into - n[i] * depth), nn, uv, [tint.r * ao * shade, tint.g * ao * shade, tint.b * ao * shade], rest, ...weights[k], fold)
    ring.set(k, thin ? [make(0, 0, .96, n), make(-.0002, rim, .82, d.map(x => -x))] : [make(0, 0, .96, n), make(-.0008, rim * .5, .9, d.map(x => -x)), make(.001, rim, .66, n.map(x => -x))])
  }
  for (const [a, b] of open) {
    const A = ring.get(a), B = ring.get(b), p = at(a), q = at(b), n = N(a), d = inward.get(a), e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
    // 面向開口外側的繞行方向。
    const x = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]], flip = x[0] * d[0] + x[1] * d[1] + x[2] * d[2] > 0
    for (let r = 0; r < A.length - 1; r++) flip ? batch.idx.push(A[r], B[r], A[r + 1], B[r], B[r + 1], A[r + 1]) : batch.idx.push(A[r], A[r + 1], B[r], B[r], A[r + 1], B[r + 1])
  }
}

// 印花壓在真正裁出來的布面上：每個點沿著法線找到布的表面，再記下它跟著哪幾個頂點動。
export function pressOn({ piece, look }, geometry, lift = .0024) {
  const { pos, normal, src, fit } = piece, P = geometry.attributes.position.array, N = geometry.attributes.normal.array, n = P.length / 3, wide = geometry.userData.wide, reach = .035
  const lo = [9, 9, 9], hi = [-9, -9, -9]
  for (let i = 0; i < P.length; i++) { lo[i % 3] = min(lo[i % 3], P[i] - reach); hi[i % 3] = max(hi[i % 3], P[i] + reach) }
  const near = []
  for (const list of [piece.tri, ...piece.inlays.map(i => i.tri)]) for (let i = 0; i < list.length; i += 3) {
    const t = [list[i], list[i + 1], list[i + 2]]
    if ([0, 1, 2].every(c => max(pos[t[0] * 3 + c], pos[t[1] * 3 + c], pos[t[2] * 3 + c]) > lo[c] && min(pos[t[0] * 3 + c], pos[t[1] * 3 + c], pos[t[2] * 3 + c]) < hi[c])) near.push(t)
  }
  const out = { position: new Float32Array(P), normal: new Float32Array(N), fold: new Float32Array(n * 3), joints: new Uint16Array(n * 4), weights: new Float32Array(n * 4) }, turns = []
  for (let v = 0; v < n; v++) {
    const o = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], d = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]]
    let best = -reach, hit = null
    for (const t of near) {
      const [a, b, c] = t.map(k => k * 3), e = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], f = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]
      const h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]
      if (det > -1e-12) continue // 只看正面
      const s = [o[0] - pos[a], o[1] - pos[a + 1], o[2] - pos[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det
      if (u < -.001 || u > 1.001) continue
      const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det
      if (w < -.001 || u + w > 1.001) continue
      const far = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det
      if (far > best && far < reach) { best = far; hit = [t, [1 - u - w, u, w]] }
    }
    let from = null
    if (hit) {
      const [t, k] = hit, m = [0, 1, 2].map(c => k[0] * normal[t[0] * 3 + c] + k[1] * normal[t[1] * 3 + c] + k[2] * normal[t[2] * 3 + c]), l = hypot(...m) || 1, sum = new Map()
      for (let c = 0; c < 3; c++) { out.normal[v * 3 + c] = m[c] / l; out.position[v * 3 + c] = o[c] + d[c] * best + m[c] / l * lift }
      t.forEach((q, c) => { for (const [i, w] of src[q]) sum.set(i, (sum.get(i) ?? 0) + w * k[c]) })
      from = [...sum]
    } else from = fit.blend(o[0], o[1], o[2], i => fit.part[1][i] + fit.part[2][i] < .4 && fit.part[5][i] < .5)
    const [J, W] = mixWeights(fit.body, from), fold = hit && look(from, [out.position[v * 3], out.position[v * 3 + 1], out.position[v * 3 + 2]]).fold
    out.joints.set(J, v * 4); out.weights.set(W.map(w => w / 255), v * 4)
    if (fold) out.fold.set(fold.slice(0, 3), v * 3)
    turns.push(fold?.[3] ?? 0)
  }
  // 背後正中央是皺褶圖的接縫：左右兩半各自以最外側那一排為準，不跨過去。
  for (let v = 0; v < n; v++) { const col = v % wide, edge = v - col + (col * 2 < wide ? 0 : wide - 1), gap = out.fold[v * 3] - out.fold[edge * 3]; if (turns[v] && turns[edge] && abs(gap) > turns[v] * .5) out.fold[v * 3] -= Math.sign(gap) * turns[v] }
  return out
}

// 長過胯下的下襬：兩腿之間沒有身體可以裁，改沿著衣服的外輪廓圍一圈，跟著骨盆和大腿走。
export function hemTube(batch, fit, { layer, from, to, tint, rib, extra = 0 }) {
  const n = rib ? 168 : 84, rows = Math.max(2, Math.round((from - to) / .009)), W = n + 1, m = rows + 1, tone = layer.fold && !rib ? region(layer.kind, fit.g, layer.loose) : null, { body } = fit, pos = [], idx = [], skin = []
  const at = j => lerp(from, to, j / rows), thigh = Array.from({ length: 84 }, (_, i) => { const a = -PI + TAU * i / 84; return [from, to].map(y => { const sum = new Map(), wide = y === from ? 0 : 1 + round(4 * exp(-((sin(a) / .4) ** 2))); for (let d = -wide; d <= wide; d++) { const q = fit.torsoPoint(a + d * TAU / 84, y), w = 1 / (1 + d * d * .3); for (const [v, k] of fit.blend(q[0], q[1], q[2], i => fit.part[1][i] + fit.part[2][i] < .2)) sum.set(v, (sum.get(v) ?? 0) + k * w) } return sum }) })
  for (let j = 0; j < m; j++) for (let i = 0; i <= n; i++) {
    const a = -PI + TAU * i / n, y = at(j), sum = new Map(), [hi, lo] = thigh[Math.floor(i * 84 / n) % 84]
    pos.push(...fit.torsoPoint(a, y, extra, layer.grid))
    for (const [s, k] of [[hi, 1 - j / rows], [lo, j / rows]]) for (const [v, w] of s) sum.set(v, (sum.get(v) ?? 0) + w * k)
    skin.push(mixWeights(body, [...sum]))
    if (i && j) { const d = j * W + i; idx.push(d - W - 1, d - 1, d - W, d - W, d - 1, d) }
  }
  const N = smoothNormals(pos, idx), first = batch.count
  for (let j = 0; j < m; j++) for (let c = 0; c < 3; c++) { const a = j * W * 3 + c, b = a + n * 3; N[a] = N[b] = (N[a] + N[b]) / 2 }
  const put = (j, i, into, ao) => { const k = j * W + i, q = k * 3, a = -PI + TAU * i / n, y = at(j), r = rib ? .86 + .14 * (i % 2) : 1; return batch.vertex([pos[q] - N[q] * into, pos[q + 1] - N[q + 1] * into, pos[q + 2] - N[q + 2] * into], into ? [0, -1, 0] : [N[q], N[q + 1], N[q + 2]], [a / TAU * 1.08, y], [tint.r * ao * r, tint.g * ao * r, tint.b * ao * r], [pos[q], pos[q + 1], pos[q + 2] - fit.axisZ(y)], ...skin[k], tone && foldAt(tone, a, y, layer.fold)) }
  for (let j = 0; j < m; j++) for (let i = 0; i <= n; i++) put(j, i, 0, .99)
  for (const k of idx) batch.idx.push(first + k)
  // 最下緣往裡折，看得到布的厚度。
  const edge = batch.count
  for (const [into, ao] of [[0, .95], [.003, .7]]) for (let i = 0; i <= n; i++) put(m - 1, i, into, ao)
  for (let i = 1; i <= n; i++) { const d = edge + W + i; batch.idx.push(d - W - 1, d - 1, d - W, d - W, d - 1, d) }
}

// ---------- 舊座標換算 ----------

const bump = (g, x, y, front) => front <= 0 ? 0 : g === 'f' ? .03 * front * (x < .056 ? 1 - .3 * (1 - x / .056) ** 2 : exp(-(((x - .056) / .05) ** 2))) * exp(-(((y - .372) / .056) ** 2)) : .011 * front * exp(-(((x - .082) / .07) ** 2)) * exp(-(((y - .425) / .055) ** 2))
// 紙娃娃軀幹上的一點，換成角度和離表面的距離。
export function unwrapTorso(g, x, y, z) {
  const [rx, rz, zc] = torsoAt(g, y)
  let l = 0, a = 0, dz = z - zc
  for (let pass = 0; pass < 5; pass++) {
    a = atan2(x / max(.01, rx + l), dz / max(.01, rz + l))
    dz = z - zc - bump(g, abs(x), y, cos(a))
    l = (x - rx * sin(a)) * sin(a) + (dz - rz * cos(a)) * cos(a)
  }
  return [a, l]
}
const REACH = { arm: [BONE.upper, BONE.fore], leg: [BONE.thigh, BONE.shin] }
export function unwrapLimb(key, g, segment, x, y, z) {
  const t = segment - y / REACH[key][segment], v = clamp(t - segment), [deep, off] = key === 'leg' ? legDepth(segment, v) : [1, 0], dz = (z - off) / deep
  return [t, atan2(x, dz), hypot(x, dz) - (key === 'arm' ? armAt : legAt)(g, clamp(t, 0, 2))]
}
// 上衣在領口附近離皮膚多高：和 pattern 裡裁布的算式一致，配件才不會陷進衣服。
export function shellAt(fit, layer, t, s) {
  const a = fit.neckPoint(t, s, .01), b = fit.neckPoint(t, s), l = layer.old(.5), up = layer.over ?? 0, top = ease((a[1] - b[1]) / .01, .3, .85)
  return lerp(lerp(l, min(l, .0065 + up), top), min(l, .0045 + up), 1 - ease(s - .004, 0, .075))
}
// 一個零件的所有頂點搬到真人身上。layers 是它縫在哪件衣服上，沒有就直接貼身體。
export function refit(fit, key, side, layers = {}) {
  const { g } = fit.body, s = side < 0 ? -1 : 1
  if (key === 'front' || key === 'under') { // 從正面看的左右和高低（公尺），貼在外衣或身體上
    const top = key === 'front' ? layers.torso : null
    return (x, y, lift) => {
      const base = phi => { const r = fit.sample(fit.radius, phi, y); return top ? lerp(fit.sample(top.grid, phi, y), r + top.old(.45) + .001, ease(y, .41, .5)) : r }
      let p = null, q = null
      if (y < .5) { let phi = Math.asin(clamp(x / .17, -.98, .98)), r = base(phi); for (let i = 0; i < 6; i++) { phi = Math.asin(clamp(x / max(.02, r), -.985, .985)); r = base(phi) } p = [(r + lift) * sin(phi), y + ORIGIN, fit.axisZ(y) + (r + lift) * cos(phi)] }
      if (y > .43) { // 鎖骨到肩膀：在領口座標網上找正面看起來落在 (x, y) 的那一點
        let t = atan2(x, .06), d = hypot(x, max(0, .55 - y)) * .8
        for (let i = 0; i < 7; i++) {
          const c = fit.neckPoint(t, d), a = fit.neckPoint(t + .04, d), b = fit.neckPoint(t, d + .004), ax = (a[0] - c[0]) / .04, ay = (a[1] - c[1]) / .04, bx = (b[0] - c[0]) / .004, by = (b[1] - c[1]) / .004, det = ax * by - ay * bx, ex = x - c[0], ey = y + ORIGIN - c[1]
          if (abs(det) < 1e-5) break
          t = clamp(t + clamp((ex * by - ey * bx) / det, -.3, .3), -1.7, 1.7); d = clamp(d + clamp((ax * ey - ay * ex) / det, -.02, .02), -.05, .125)
        }
        q = fit.neckPoint(t, d, lift + (top ? shellAt(fit, top, t, d) + .0014 : 0))
      }
      return !p ? q : !q ? p : p.map((v, i) => lerp(v, q[i], ease(y, .43, .5)))
    }
  }
  if (key === 'collar' || key === 'inset') { const up = key === 'collar' ? layers.torso?.over ?? 0 : 0; return (t, d, lift) => fit.neckPoint(t, d, lift + .001 + .0022 * ease(d, -.012, .012) + up * ease(d, -.03, .01)) }
  if (key === 'torso' || key === 'hips') return (x, y, z) => {
    const [a, l] = unwrapTorso(g, x, y, z), top = layers[key] ?? layers.torso, high = l - (top?.old(y) ?? 0), p = y < .545 ? fit.torsoPoint(a, y, high, top?.grid) : null
    if (y < .525) return p
    // 肩膀和脖子附近改用領口座標網。
    const [t0, s0] = fit.shoulder(a), k = clamp((y - .525) / .06), q = fit.neckPoint(t0 + atan2(sin(a - t0), cos(a - t0)) * k, y < .585 ? s0 * (1 - k) : .585 - y, top ? max(.001, high) + .0055 : high)
    return p ? p.map((v, i) => lerp(v, q[i], ease(y, .525, .545))) : q
  }
  const limb = key === 'upper' || key === 'fore' ? 'arm' : 'leg', segment = key === 'fore' || key === 'shin' ? 1 : 0, layer = layers[limb]
  return (x, y, z) => { const [t, a, l] = unwrapLimb(limb, g, segment, x, y, z); return fit.limbPoint(limb, s, t, a, l - (layer?.old(t) ?? 0), layer?.grid) }
}
// 沿著裁線縫一條滾邊或羅紋領。only 挑出要滾邊的那幾條裁線。
export function pipe(batch, piece, tint, { w = .007, h = .003, rib = false }, only) {
  const { pos, normal, src, open, fit } = piece, near = new Map(), dir = new Map()
  for (const [a, b, c, tag] of open) {
    if (!only(tag)) continue
    for (const [x, y] of [[a, b], [b, a]]) near.set(x, [...near.get(x) ?? [], y])
    if (c !== undefined) for (const k of [a, b]) { const v = dir.get(k) ?? [0, 0, 0]; for (let i = 0; i < 3; i++) v[i] += pos[c * 3 + i] - pos[k * 3 + i]; dir.set(k, v) }
  }
  const seen = new Set()
  for (const start of [...near.keys()].sort((a, b) => near.get(a).length - near.get(b).length)) {
    if (seen.has(start)) continue
    const line = [start]
    seen.add(start)
    for (let at = start; ;) { const next = near.get(at).find(k => !seen.has(k)); if (next === undefined) break; line.push(next); seen.add(next); at = next }
    if (line.length < 3) continue
    const loop = near.get(line.at(-1)).includes(start), n = line.length, at = k => { const i = line[(k + n) % n] * 3; return [pos[i], pos[i + 1], pos[i + 2]] }
    // 先把裁線磨順，再沿線排橫切面。
    let P = line.map((_, k) => at(k)), N = line.map(k => [normal[k * 3], normal[k * 3 + 1], normal[k * 3 + 2]]), D = line.map(k => dir.get(k) ?? [0, 0, 0])
    const soft = (A, passes) => { for (let q = 0; q < passes; q++) A = A.map((v, k) => { if (!loop && (!k || k === n - 1)) return v; const l = A[(k + n - 1) % n], r = A[(k + 1) % n]; return v.map((x, i) => x * .5 + (l[i] + r[i]) * .25) }); return A }
    P = soft(P, 2); N = soft(N, 3); D = soft(D, 4)
    const shape = [[-.0012, -.0025], [-.0016, h * .55], [w * .35, h], [w * 1.5, h * .9], [w * 1.95, h * .2], [w * 2, -.001]], m = shape.length, rows = loop ? n + 1 : n, V = [], tri = [], long = [0]
    for (let k = 1; k < rows; k++) { const a = P[k - 1], b = P[k % n]; long.push(long[k - 1] + hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) }
    let flip = false
    for (let k = 0; k < rows; k++) {
      const i = k % n, p = P[i], nn = N[i], l = hypot(...nn) || 1, u = nn.map(x => x / l), h0 = D[i][0] * u[0] + D[i][1] * u[1] + D[i][2] * u[2], d0 = D[i].map((x, c) => x - u[c] * h0), dl = hypot(...d0) || 1, d = d0.map(x => x / dl)
      for (const [x, y] of shape) V.push(p[0] + d[0] * x + u[0] * y, p[1] + d[1] * x + u[1] * y, p[2] + d[2] * x + u[2] * y)
      if (k === 1) { const q = P[0], e = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], c = [e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]]; flip = c[0] * u[0] + c[1] * u[1] + c[2] * u[2] > 0 }
      if (k) for (let j = 1; j < m; j++) { const c = k * m + j, a = c - m - 1, b = c - m, e = c - 1; flip ? tri.push(a, e, b, b, e, c) : tri.push(a, b, e, b, c, e) }
    }
    const NN = smoothNormals(V, tri)
    if (loop) for (let j = 0; j < m; j++) for (let c = 0; c < 3; c++) { const a = j * 3 + c, b = ((rows - 1) * m + j) * 3 + c; NN[a] = NN[b] = (NN[a] + NN[b]) / 2 }
    const first = batch.count
    for (let k = 0; k < rows; k++) {
      const [J, W] = mixWeights(fit.body, src[line[k % n]]), ridge = rib ? .84 + .16 * cos(long[k] * 1500) : 1
      for (let q = 0; q < m; q++) { const c = k * m + q, v = [V[c * 3], V[c * 3 + 1], V[c * 3 + 2]], ao = (q === 0 || q === m - 1 ? .7 : 1) * ridge; batch.vertex(v, [NN[c * 3], NN[c * 3 + 1], NN[c * 3 + 2]], [long[k], q * .003], [tint.r * ao, tint.g * ao, tint.b * ao], [v[0], v[1], v[2]], J, W) }
    }
    for (const k of tri) batch.idx.push(first + k)
  }
}
export { TAU, round }
