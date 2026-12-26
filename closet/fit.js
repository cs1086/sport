// 真人版型：量出真人身體每個高度、每個角度的表面位置，衣服就照這個版型裁。
// 衣服原本是照紙娃娃的體型設計的。這裡保留「離身體表面多遠」，換成真人的表面，
// 所以每一款衣服的層次、口袋、鈕扣都會落在正確的地方。
const { sin, cos, abs, max, min, sqrt, hypot, atan2, PI, floor } = Math
const TAU = PI * 2
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => max(a, min(b, x))
const ease = (x, a = 0, b = 1) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const ORIGIN = .94 // 紙娃娃軀幹座標的原點高度

// ---------- 小型向量工具 ----------

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
// 把方向 a 轉到方向 b 的最小旋轉，套在向量 v 上。
export function swing(a, b, v) {
  const c = dot(a, b), k = cross(a, b), s = 1 / (1 + c), kv = dot(k, v), x = cross(k, v)
  return [v[0] * c + x[0] + k[0] * kv * s, v[1] * c + x[1] + k[1] * kv * s, v[2] * c + x[2] + k[2] * kv * s]
}
const DOWN = [0, -1, 0], PIT = 1.325 // 腋下高度

// ---------- 版型 ----------

const Y0 = .74, Y1 = 1.64, DY = .01, NA = 72, T0 = -.3, T1 = 2.1, DT = .05, NB = 28
export class Fit {
  constructor(body) {
    const { position: P, count: n, joints, weights, bones } = this.body = body
    this.g = body.g
    const names = bones.map(b => b.name)
    this.joint = Object.fromEntries(bones.map(({ name, inverse: m }) => [name, [-(m[0] * m[12] + m[1] * m[13] + m[2] * m[14]), -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14]), -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14])]]))
    // 每個頂點屬於身體哪一部分。
    const kind = names.map(k => /upperarm|lowerarm/.test(k) ? 1 : /hand|thumb|index|middle|ring|pinky/.test(k) ? 2 : /thigh|calf/.test(k) ? 3 : /foot|ball/.test(k) ? 4 : /head/.test(k) ? 5 : /neck/.test(k) ? 6 : 0)
    this.part = Array.from({ length: 7 }, () => new Float32Array(n))
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) this.part[kind[joints[i * 4 + k]]][i] += weights[i * 4 + k] / 255
    // 袖孔平面：通過肩峰和腋下，把袖子和衣身分開。
    this.hole = { at: [body.g === 'f' ? .19 : .1935, this.joint.upperarm_l[1]], n: [.985, -.172] }
    this.#weld()
    this.#limbs()
    this.cloth = this.#soften()
    this.clothNormal = this.normals(this.cloth)
    this.#torso()
    this.#tubes()
    this.#locate()
    this.#grid()
    this.#ends()
    this.#collar()
    this.#regions()
  }
  // 每種布片只需要看身體的一部分，裁布才快。
  #regions() {
    const { index } = this.body, { part, at } = this, list = { torso: [], arm: [], leg: [], sock: [], mask: [] }
    for (let i = 0; i < index.length; i += 3) {
      const t = [index[i], index[i + 1], index[i + 2]], any = f => t.some(f), arm = any(k => at.arm[k] < 5)
      if (any(k => part[5][k] + part[6][k] > .3)) list.mask.push(...t)
      if (any(k => part[5][k] < .7 && at.y[k] > -.09 && part[1][k] + part[2][k] < .995)) list.torso.push(...t)
      if (arm) list.arm.push(...t)
      if (any(k => at.y[k] < .32 && part[1][k] + part[2][k] < .3)) list.leg.push(...t)
      if (any(k => at.leg[k] < 5)) list.sock.push(...t)
    }
    this.tris = list
  }
  // 腳掌和頭骨的大小，鞋子和帽子照這個縮放。
  #ends() {
    const { position: P, count: n } = this.body, { part, joint: J } = this, box = ok => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < n; i++) if (ok(i)) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], P[i * 3 + c]); hi[c] = max(hi[c], P[i * 3 + c]) } return { lo, hi } }
    // 腳掌在綁定姿勢有點外八，轉正之後再量，鞋子跟著同一個角度。
    const A = J.foot_l, yaw = atan2(J.ball_l[0] - A[0], J.ball_l[2] - A[2]), c0 = cos(yaw), s0 = sin(yaw), lo = [9, 9], hi = [-9, -9]
    for (let i = 0; i < n; i++) if (part[4][i] > .7 && P[i * 3] > 0) { const x = P[i * 3] - A[0], z = P[i * 3 + 2] - A[2], q = [x * c0 - z * s0, x * s0 + z * c0]; for (const c of [0, 1]) { lo[c] = min(lo[c], q[c]); hi[c] = max(hi[c], q[c]) } }
    this.foot = { yaw, lo, hi, at: A }
    // 耳尖比眼睛高，不能算進頭寬，帽子才不會大一圈。
    const eye = this.body.eye[1], ear = this.body.ear, skull = box(i => part[5][i] > .9 && !(ear?.[i] > 0) && P[i * 3 + 1] > eye + .02 && P[i * 3 + 1] < eye + .075), all = box(i => part[5][i] > .9)
    this.head = { x: skull.hi[0], front: skull.hi[2], back: skull.lo[2], top: all.hi[1], z: (skull.hi[2] + skull.lo[2]) / 2, eye }
  }
  // 貼圖接縫把同一點拆成好幾個頂點，先找出彼此的對應和鄰居。
  #weld() {
    const { position: P, count: n, index } = this.body, first = new Map(), weld = this.weld = new Uint16Array(n)
    for (let i = 0; i < n; i++) { const key = Math.round(P[i * 3] * 2e4) + ',' + Math.round(P[i * 3 + 1] * 2e4) + ',' + Math.round(P[i * 3 + 2] * 2e4); if (!first.has(key)) first.set(key, i); weld[i] = first.get(key) }
    const near = this.near = Array.from({ length: n }, () => null)
    for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) { const a = weld[index[i + k]], b = weld[index[i + (k + 1) % 3]]; (near[a] ??= new Set()).add(b); (near[b] ??= new Set()).add(a) }
    for (let i = 0; i < n; i++) if (near[i]) near[i] = [...near[i]]
  }
  normals(P) {
    const { index, count: n } = this.body, { weld } = this, N = new Float32Array(n * 3)
    for (let i = 0; i < index.length; i += 3) {
      const a = weld[index[i]] * 3, b = weld[index[i + 1]] * 3, c = weld[index[i + 2]] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
      for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z }
    }
    for (let i = 0; i < n; i++) { const w = weld[i] * 3, l = hypot(N[w], N[w + 1], N[w + 2]) || 1; if (weld[i] === i) { N[w] /= l; N[w + 1] /= l; N[w + 2] /= l } else { N[i * 3] = N[w]; N[i * 3 + 1] = N[w + 1]; N[i * 3 + 2] = N[w + 2] } }
    return N
  }
  // 四肢的關節、方向，以及紙娃娃座標（手臂直直垂下、正面朝 +z）轉到綁定姿勢的旋轉。
  #limbs() {
    const J = this.joint
    this.limbs = {}
    for (const [key, side, a, b, c] of [['arm', 'l', 'upperarm', 'lowerarm', 'hand'], ['arm', 'r', 'upperarm', 'lowerarm', 'hand'], ['leg', 'l', 'thigh', 'calf', 'foot'], ['leg', 'r', 'thigh', 'calf', 'foot']]) {
      const A = J[`${a}_${side}`], B = J[`${b}_${side}`], C = J[`${c}_${side}`], u = unit(B.map((v, k) => v - A[k])), w = unit(C.map((v, k) => v - B[k]))
      const first = v => swing(DOWN, u, v), second = v => swing(u, w, first(v))
      const axes = f => [f([1, 0, 0]), f([0, 1, 0]), f([0, 0, 1])]
      this.limbs[key + side] = { key, s: side === 'l' ? 1 : -1, joints: [A, B, C], dir: [u, w], length: [hypot(...B.map((v, k) => v - A[k])), hypot(...C.map((v, k) => v - B[k]))], axes: [axes(first), axes(second)] }
    }
  }
  // 四肢上一點的中心和座標軸。t：0 肩或髖、1 肘或膝、2 腕或踝；關節附近兩段平滑相接。
  frame(limb, t) {
    const { joints: [A, B, C], axes, dir } = limb, k = ease(t, .72, 1.28)
    let at = t <= 1 ? A.map((v, i) => lerp(v, B[i], t)) : B.map((v, i) => lerp(v, C[i], t - 1))
    if (abs(t - 1) < .28) { // 轉角處沿曲線走，袖子和褲管不會折出尖角
      const h = .28, s = (t - 1 + h) / (2 * h), p = A.map((v, i) => lerp(v, B[i], 1 - h)), q = B.map((v, i) => lerp(v, C[i], h)), a = 1 - s
      at = B.map((v, i) => a * a * p[i] + 2 * a * s * v + s * s * q[i])
    }
    const x = unit(axes[0][0].map((v, i) => lerp(v, axes[1][0][i], k))), y0 = axes[0][1].map((v, i) => lerp(v, axes[1][1][i], k)), y = unit(y0.map((v, i) => v - x[i] * dot(x, y0)))
    return { at, x, y, z: cross(x, y) }
  }
  // 布料不會把鎖骨、肚臍、膝蓋骨都印出來：先把體表磨平，再推到皮膚外面。
  #soften() {
    const { position: P, normal: N, count: n } = this.body, { weld, near, part } = this
    let C = Float32Array.from(P)
    const free = new Float32Array(n)
    for (let i = 0; i < n; i++) free[i] = clamp(1 - part[5][i] * 2 - part[2][i] * 1.4 - part[4][i] * 1.2)
    for (let pass = 0; pass < 26; pass++) {
      const next = Float32Array.from(C), k = pass % 2 ? -.52 : .5
      for (let i = 0; i < n; i++) {
        if (weld[i] !== i || !near[i] || free[i] < .02) continue
        let x = 0, y = 0, z = 0
        for (const j of near[i]) { x += C[j * 3]; y += C[j * 3 + 1]; z += C[j * 3 + 2] }
        const m = near[i].length, w = k * free[i]
        next[i * 3] += (x / m - C[i * 3]) * w; next[i * 3 + 1] += (y / m - C[i * 3 + 1]) * w; next[i * 3 + 2] += (z / m - C[i * 3 + 2]) * w
      }
      C = next
    }
    for (let i = 0; i < n; i++) if (weld[i] === i) {
      const d = (P[i * 3] - C[i * 3]) * N[i * 3] + (P[i * 3 + 1] - C[i * 3 + 1]) * N[i * 3 + 1] + (P[i * 3 + 2] - C[i * 3 + 2]) * N[i * 3 + 2]
      if (d > 0) for (let c = 0; c < 3; c++) C[i * 3 + c] += N[i * 3 + c] * d
    }
    for (let i = 0; i < n; i++) if (weld[i] !== i) for (let c = 0; c < 3; c++) C[i * 3 + c] = C[weld[i] * 3 + c]
    return C
  }
  // 軀幹：從脊椎往外，每 1 公分高、每 5 度量一次。手臂切掉，袖孔補成平面。
  #torso() {
    const { index } = this.body, { cloth: C, part, weld } = this, ny = Math.round((Y1 - Y0) / DY) + 1
    const { hole } = this
    const slabs = Array.from({ length: ny }, () => [])
    for (let i = 0; i < index.length; i += 3) {
      const t = [weld[index[i]], weld[index[i + 1]], weld[index[i + 2]]], head = part[5][t[0]] + part[5][t[1]] + part[5][t[2]], arm = t.reduce((v, k) => v + part[1][k] + part[2][k], 0)
      if (head > 1.2 || arm > 2.7) continue
      const y = t.map(k => C[k * 3 + 1]), lo = max(0, Math.ceil((min(...y) - Y0) / DY)), hi = min(ny - 1, floor((max(...y) - Y0) / DY))
      for (let k = lo; k <= hi; k++) slabs[k].push(t)
    }
    this.axis = new Float32Array(ny)
    const R = this.radius = new Float32Array(ny * NA)
    for (let k = 0; k < ny; k++) {
      const y = Y0 + k * DY, seg = []
      for (const t of slabs[k]) {
        const hit = []
        for (let e = 0; e < 3; e++) { const a = t[e] * 3, b = t[(e + 1) % 3] * 3, ya = C[a + 1] - y, yb = C[b + 1] - y; if ((ya > 0) !== (yb > 0)) { const s = ya / (ya - yb); hit.push([lerp(C[a], C[b], s), lerp(C[a + 2], C[b + 2], s)]) } }
        if (hit.length === 2) seg.push(hit)
      }
      let front = -9, back = 9
      for (const s of seg) for (const [x, z] of s) if (abs(x) < .07) { front = max(front, z); back = min(back, z) }
      const zc = front > back ? (front + back) / 2 : NaN
      this.axis[k] = zc
      const limit = (dx) => { const { at, n } = hole; return max(.02, (at[0] + n[1] * (at[1] - y) / n[0]) / (abs(dx) || 1e-6)) }
      for (let i = 0; i < NA; i++) {
        const a = TAU * i / NA, dx = sin(a), dz = cos(a)
        let r = 0
        for (const [[x0, z0], [x1, z1]] of seg) {
          const ex = x1 - x0, ez = z1 - z0, det = dx * ez - dz * ex
          if (abs(det) < 1e-9) continue
          const qx = x0, qz = z0 - zc, d = (qx * ez - qz * ex) / det, s = (qx * dz - qz * dx) / det
          if (d > 0 && s >= -1e-6 && s <= 1 + 1e-6 && d > r) r = d
        }
        const cap = y > PIT ? limit(dx) : 9
        R[k * NA + i] = min(r || (y > PIT ? min(cap, .3) : 0), cap)
      }
    }
    for (let k = 1; k < ny; k++) if (!(this.axis[k] > -1)) this.axis[k] = this.axis[k - 1]
    for (let k = ny - 2; k >= 0; k--) if (!(this.axis[k] > -1)) this.axis[k] = this.axis[k + 1]
    // 兩腿之間、量不到的方向用左右鄰居補起來，裙子和下襬才有連續的邊。
    for (let k = 0; k < ny; k++) {
      const row = R.subarray(k * NA, k * NA + NA)
      for (let pass = 0; pass < NA; pass++) { let todo = 0; for (let i = 0; i < NA; i++) if (!row[i]) { const l = row[(i + NA - 1) % NA], r = row[(i + 1) % NA]; if (l || r) row[i] = -(max(l, r) * .97); else todo++ } for (let i = 0; i < NA; i++) row[i] = abs(row[i]); if (!todo) break }
    }
    this.radius = this.#smooth(R, ny, NA, 2)
    this.#wrap(ny)
    const raw = this.axis
    this.axis = raw.map((v, k) => { let s = 0, c = 0; for (let d = -4; d <= 4; d++) if (raw[k + d] !== undefined) { s += raw[k + d]; c++ } return s / c })
  }
  // 布料繃過凹處：每個高度取外輪廓的凸包，背溝、胸口中央和兩腿之間不會陷進去。
  #wrap(ny) {
    const R = this.radius, H = this.hull = new Float32Array(R.length)
    for (let k = 0; k < ny; k++) {
      const p = Array.from({ length: NA }, (_, i) => [R[k * NA + i] * sin(TAU * i / NA), R[k * NA + i] * cos(TAU * i / NA)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = list => { const h = []; for (const q of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(q) } h.pop(); return h }
      const hull = [...half(p), ...half([...p].reverse())]
      for (let i = 0; i < NA; i++) {
        const dx = sin(TAU * i / NA), dz = cos(TAU * i / NA)
        let r = R[k * NA + i]
        for (let e = 0; e < hull.length; e++) { const [x0, z0] = hull[e], [x1, z1] = hull[(e + 1) % hull.length], ex = x1 - x0, ez = z1 - z0, det = dx * ez - dz * ex; if (abs(det) < 1e-9) continue; const d = (x0 * ez - z0 * ex) / det, s = (x0 * dz - z0 * dx) / det; if (d > r && s >= -1e-6 && s <= 1 + 1e-6) r = d }
        H[k * NA + i] = r
      }
    }
    this.#smooth(H, ny, NA, 1)
    for (let i = 0; i < H.length; i++) H[i] = max(H[i], R[i])
  }
  #smooth(R, rows, cols, passes) {
    for (let p = 0; p < passes; p++) { const S = Float32Array.from(R); for (let k = 0; k < rows; k++) for (let i = 0; i < cols; i++) { const u = max(0, k - 1), d = min(rows - 1, k + 1); R[k * cols + i] = .4 * S[k * cols + i] + .15 * (S[u * cols + i] + S[d * cols + i] + S[k * cols + (i + 1) % cols] + S[k * cols + (i + cols - 1) % cols]) } }
    return R
  }
  // 四肢：沿骨頭每 5% 量一圈。
  #tubes() {
    const { index } = this.body, { cloth: C, part, weld } = this, nt = Math.round((T1 - T0) / DT) + 1
    this.tube = {}
    for (const key of ['arml', 'legl']) {
      const limb = this.limbs[key], on = limb.key === 'arm' ? i => part[1][i] + part[2][i] : i => part[3][i] + part[4][i], tris = []
      for (let i = 0; i < index.length; i += 3) { const t = [weld[index[i]], weld[index[i + 1]], weld[index[i + 2]]]; if (C[t[0] * 3] > -.01 && on(t[0]) + on(t[1]) + on(t[2]) > .12) tris.push(t) }
      const R = new Float32Array(nt * NB)
      for (let k = 0; k < nt; k++) {
        const f = this.frame(limb, T0 + k * DT), seg = []
        for (const t of tris) {
          const q = t.map(i => [C[i * 3] - f.at[0], C[i * 3 + 1] - f.at[1], C[i * 3 + 2] - f.at[2]]), h = q.map(v => dot(v, f.y)), hit = []
          if (min(abs(h[0]), abs(h[1]), abs(h[2])) > .06) continue
          for (let e = 0; e < 3; e++) { const a = h[e], b = h[(e + 1) % 3]; if ((a > 0) !== (b > 0)) { const s = a / (a - b), p = q[e].map((v, c) => lerp(v, q[(e + 1) % 3][c], s)); hit.push([dot(p, f.x), dot(p, f.z)]) } }
          if (hit.length === 2) seg.push(hit)
        }
        for (let i = 0; i < NB; i++) {
          const a = TAU * i / NB, dx = sin(a), dz = cos(a)
          let r = 0
          for (const [[x0, z0], [x1, z1]] of seg) { const ex = x1 - x0, ez = z1 - z0, det = dx * ez - dz * ex; if (abs(det) < 1e-9) continue; const d = (x0 * ez - z0 * ex) / det, s = (x0 * dz - z0 * dx) / det; if (d > 0 && d < .19 && s >= -1e-6 && s <= 1 + 1e-6 && d > r) r = d }
          R[k * NB + i] = r
        }
      }
      for (let pass = 0; pass < 40; pass++) { let todo = 0; for (let k = 0; k < nt; k++) for (let i = 0; i < NB; i++) if (!R[k * NB + i]) { const near = [R[k * NB + (i + 1) % NB], R[k * NB + (i + NB - 1) % NB], R[min(nt - 1, k + 1) * NB + i], R[max(0, k - 1) * NB + i]].filter(Boolean); if (near.length) R[k * NB + i] = near.reduce((s, v) => s + v, 0) / near.length; else todo++ } if (!todo) break }
      // 腳踝以下只取小腿的粗細，不把腳背算進來。
      if (limb.key === 'leg') { const last = Math.round((1.84 - T0) / DT); for (let k = last + 1; k < nt; k++) for (let i = 0; i < NB; i++) R[k * NB + i] = min(R[k * NB + i], R[last * NB + i] * 1.06) }
      this.tube[limb.key] = this.#smooth(R, nt, NB, 1)
    }
  }
  // 軀幹表面離脊椎多遠。a：0 正面、正值朝角色左手邊；y 是紙娃娃座標的高度。
  torsoR(a, y) {
    const k = clamp((y + ORIGIN - Y0) / DY, 0, this.radius.length / NA - 1.001), r = floor(k), f = k - r, u = ((a / TAU % 1 + 1) % 1) * NA, i = floor(u) % NA, j = (i + 1) % NA, h = u - floor(u), R = this.radius
    return lerp(lerp(R[r * NA + i], R[r * NA + j], h), lerp(R[(r + 1) * NA + i], R[(r + 1) * NA + j], h), f)
  }
  // 衣服圖樣用的角度以橢圓計：同樣的 a 在寬扁的胸口和圓的脖子上都落在合理的左右位置。
  oval(y) { return [(this.torsoR(PI / 2, y) + this.torsoR(-PI / 2, y)) / 2, (this.torsoR(0, y) + this.torsoR(PI, y)) / 2] }
  polar(a, y) { const [x, z] = this.oval(y); return atan2(x * sin(a), z * cos(a)) }
  angle(phi, y) { const [x, z] = this.oval(y); return atan2(sin(phi) / x, cos(phi) / z) }
  axisZ(y) { const k = clamp((y + ORIGIN - Y0) / DY, 0, this.axis.length - 1.001), r = floor(k); return lerp(this.axis[r], this.axis[r + 1], k - r) }
  // grid 是某件衣服自己的表面；沒給就是身體。
  sample(grid, phi, y) {
    const k = clamp((y + ORIGIN - Y0) / DY, 0, this.radius.length / NA - 1.001), r = floor(k), f = k - r, u = ((phi / TAU % 1 + 1) % 1) * NA, i = floor(u) % NA, j = (i + 1) % NA, h = u - floor(u)
    return lerp(lerp(grid[r * NA + i], grid[r * NA + j], h), lerp(grid[(r + 1) * NA + i], grid[(r + 1) * NA + j], h), f)
  }
  torsoPoint(a, y, lift = 0, grid = this.radius) { const phi = this.polar(a, y), r = this.sample(grid, phi, y) + lift; return [r * sin(phi), y + ORIGIN, this.axisZ(y) + r * cos(phi)] }
  // 四肢表面離骨頭多遠。角度以左手、左腿為準，右邊左右對稱。
  limbR(key, t, a, grid = this.tube[key]) {
    const R = grid, k = clamp((t - T0) / DT, 0, R.length / NB - 1.001), r = floor(k), f = k - r, u = ((a / TAU % 1 + 1) % 1) * NB, i = floor(u) % NB, j = (i + 1) % NB, h = u - floor(u)
    return lerp(lerp(R[r * NB + i], R[r * NB + j], h), lerp(R[(r + 1) * NB + i], R[(r + 1) * NB + j], h), f)
  }
  limbPoint(key, s, t, a, lift = 0, grid) {
    const limb = this.limbs[key + (s > 0 ? 'l' : 'r')], f = this.frame(limb, t), r = this.limbR(key, t, s > 0 ? a : -a, grid) + lift, x = r * sin(a), z = r * cos(a)
    return f.at.map((v, i) => v + f.x[i] * x + f.z[i] * z)
  }
  // 每個頂點在版型上的座標：軀幹 (a, y)、四肢 (t, a)，以及在袖孔平面的哪一側。
  #locate() {
    const { count: n } = this.body, { cloth: C, part, hole } = this
    this.at = { a: new Float32Array(n), phi: new Float32Array(n), y: new Float32Array(n), arm: new Float32Array(n).fill(9), armA: new Float32Array(n), leg: new Float32Array(n).fill(9), legA: new Float32Array(n), hole: new Float32Array(n), side: new Int8Array(n) }
    for (let i = 0; i < n; i++) {
      const p = [C[i * 3], C[i * 3 + 1], C[i * 3 + 2]], y = p[1] - ORIGIN, s = p[0] >= 0 ? 1 : -1
      this.at.y[i] = y; this.at.phi[i] = atan2(p[0], p[2] - this.axisZ(y)); this.at.a[i] = this.angle(this.at.phi[i], y); this.at.side[i] = s
      const far = (abs(p[0]) - hole.at[0]) * hole.n[0] + (p[1] - hole.at[1]) * hole.n[1], on = part[1][i] + part[2][i]
      // 腋下以下，沒有跟著手臂走的皮膚都算衣身。
      this.at.hole[i] = p[1] < PIT + .035 && on < .5 ? min(far, (on - .5) * .06) : on > .9 ? max(far, .002) : far
      for (const key of ['arm', 'leg']) {
        const on = key === 'arm' ? part[1][i] + part[2][i] : part[3][i] + part[4][i]
        if (on < .004 && !(key === 'arm' && y > .3 && abs(p[0]) > .1)) continue
        const { t, a } = this.project(this.limbs[key + (s > 0 ? 'l' : 'r')], p)
        this.at[key][i] = t; this.at[key + 'A'][i] = a
      }
    }
  }
  // 一點落在手臂或腿的哪個位置。
  project(limb, p) {
    const { joints: [A, B, C], dir, length } = limb, rel = (o, d, l) => dot(p.map((v, i) => v - o[i]), d) / l
    const t1 = rel(A, dir[0], length[0]), t2 = 1 + rel(B, dir[1], length[1])
    // 用兩段骨頭的角平分面決定屬於上段或下段。
    const mid = unit(dir[0].map((v, i) => v + dir[1][i])), over = dot(p.map((v, i) => v - B[i]), mid)
    let t = over < 0 ? min(t1, 1 + over * 2) : max(t2, 1 + over * 2)
    t = clamp(t, T0, T1 + .6)
    for (let pass = 0; pass < 2; pass++) { const f = this.frame(limb, t), h = dot(p.map((v, i) => v - f.at[i]), f.y); t = clamp(t - h / length[t < 1 ? 0 : 1], T0, T1 + .6) }
    const f = this.frame(limb, t), q = p.map((v, i) => v - f.at[i])
    return { t, a: atan2(dot(q, f.x), dot(q, f.z)), r: hypot(dot(q, f.x), dot(q, f.z)) }
  }
  // 領口座標網：從脖子根部那一圈出發，沿著皮膚往上走到下巴、往外走到肩膀。
  // 衣領、立領、帽 T、項鍊都用它定位。at(t, s, lift)：t 繞脖子的角度，s 離脖子根部多遠
  // （負的往上、正的往肩膀），lift 是離皮膚多高。
  #collar() {
    const { cloth: C, clothNormal: N, part, weld } = this, { index } = this.body, NT = 64, UP = 9, OUT = 13, H = .01, spec = NECK[this.g], tris = []
    for (let i = 0; i < index.length; i += 3) { const t = [weld[index[i]], weld[index[i + 1]], weld[index[i + 2]]]; if (t.every(k => C[k * 3 + 1] > 1.38 && C[k * 3 + 1] < 1.64 && abs(C[k * 3]) < .16 && part[5][k] < .5)) tris.push(t) }
    const ray = (x, y, front) => {
      let z = front ? -9 : 9
      for (const [a, b, c] of tris) {
        const ax = C[a * 3], ay = C[a * 3 + 1], bx = C[b * 3] - ax, by = C[b * 3 + 1] - ay, cx = C[c * 3] - ax, cy = C[c * 3 + 1] - ay, d = bx * cy - by * cx
        if (abs(d) < 1e-12) continue
        const u = ((x - ax) * cy - (y - ay) * cx) / d, v = (bx * (y - ay) - by * (x - ax)) / d
        if (u >= -.001 && v >= -.001 && u + v <= 1.001) { const q = C[a * 3 + 2] + u * (C[b * 3 + 2] - C[a * 3 + 2]) + v * (C[c * 3 + 2] - C[a * 3 + 2]); z = front ? max(z, q) : min(z, q) }
      }
      return abs(z) < 1 ? z : null
    }
    const on = k => part[1][k] + part[2][k] < .5 && part[5][k] < .75, near = p => this.nearest(p[0], p[1], p[2], on)
    // 附近幾個頂點的切面平均，落點才不會一格一格跳。
    const drop = p => { const v = near(p), list = [v, ...(this.near[v] ?? [])].filter(on); let w0 = 0, h = 0, n = [0, 0, 0]; for (const k of list) { const w = 1 / ((C[k * 3] - p[0]) ** 2 + (C[k * 3 + 1] - p[1]) ** 2 + (C[k * 3 + 2] - p[2]) ** 2 + 2e-5); w0 += w; for (let c = 0; c < 3; c++) n[c] += N[k * 3 + c] * w; h += w * ((p[0] - C[k * 3]) * N[k * 3] + (p[1] - C[k * 3 + 1]) * N[k * 3 + 1] + (p[2] - C[k * 3 + 2]) * N[k * 3 + 2]) } n = unit(n); return [p.map((x, c) => x - n[c] * h / w0), n] }
    let ring = Array.from({ length: NT }, (_, i) => { const t = TAU * i / NT, x = spec.w * sin(t), f = cos(t) > 0, y = spec.top + ORIGIN - (f ? spec.d : spec.b) * abs(cos(t)); return [x, y, ray(x, y, f)] })
    for (let i = 0; i < NT; i++) if (ring[i][2] === null) { let l = i, r = i; while (ring[(l + NT) % NT][2] === null) l--; while (ring[r % NT][2] === null) r++; ring[i][2] = lerp(ring[(l + NT) % NT][2], ring[r % NT][2], (i - l) / (r - l)) }
    for (let pass = 0; pass < 20; pass++) { const w = pass % 2 ? -.52 : .5; ring = ring.map((p, i) => p.map((v, c) => v + ((ring[(i + 1) % NT][c] + ring[(i + NT - 1) % NT][c]) / 2 - v) * w)) }
    const G = this.neck = { NT, UP, OUT, H, pos: new Float32Array(NT * (UP + OUT + 1) * 3), nor: new Float32Array(NT * (UP + OUT + 1) * 3) }, put = (i, k, p, n) => { G.pos.set(p, (i * (UP + OUT + 1) + k + UP) * 3); G.nor.set(n, (i * (UP + OUT + 1) + k + UP) * 3) }
    ring.forEach((q, i) => {
      const a = ring[(i + 1) % NT], b = ring[(i + NT - 1) % NT], [p0, n0] = drop(q), side = cross(n0, unit(a.map((v, c) => v - b[c]))), out = side[0] * sin(TAU * i / NT) + side[2] * cos(TAU * i / NT) < 0 ? side.map(v => -v) : side
      put(i, 0, p0, n0)
      for (const s of [1, -1]) {
        let p = p0, d = out.map(v => v * s)
        for (let k = 1; k <= (s > 0 ? OUT : UP); k++) {
          const [r, n] = drop(p.map((v, c) => v + d[c] * H)), step = r.map((v, c) => v - p[c]), h = dot(step, n)
          d = unit(step.map((v, c) => v - n[c] * h)); p = r
          put(i, k * s, p, n)
        }
      }
    })
    const cols = UP + OUT + 1
    for (const A of [G.pos, G.nor]) for (let pass = 0; pass < 3; pass++) { const S = Float32Array.from(A); for (let i = 0; i < NT; i++) for (let k = 0; k < cols; k++) for (let c = 0; c < 3; c++) { const at = (a, b) => S[(((a + NT) % NT) * cols + max(0, min(cols - 1, b))) * 3 + c]; A[(i * cols + k) * 3 + c] = .4 * at(i, k) + .2 * (at(i + 1, k) + at(i - 1, k)) + .1 * (at(i, k + 1) + at(i, k - 1)) } }
    // 磨平會往裡縮一點，放回皮膚表面。
    for (let k = 0; k < NT * cols; k++) { const [p] = drop([G.pos[k * 3], G.pos[k * 3 + 1], G.pos[k * 3 + 2]]); G.pos.set(p, k * 3) }
    const { at } = this, n = this.body.count
    at.neck = new Float32Array(n).fill(.2); at.turn = new Float32Array(n)
    for (let i = 0; i < n; i++) { const y = C[i * 3 + 1]; if (y < 1.36) continue; if (part[5][i] > .75 || y > 1.66) { at.neck[i] = -.1; continue } if (hypot(C[i * 3], C[i * 3 + 2] - .02) < .24) { const [t, s] = this.neckAt([C[i * 3], y, C[i * 3 + 2]]); at.turn[i] = t; at.neck[i] = s } }
  }
  // 舊座標高度 .525 那一圈（肩膀下緣）落在領口座標網的哪裡。
  shoulder(a) {
    const n = 48
    this.rimAt ??= Array.from({ length: n }, (_, i) => { const [t, s] = this.neckAt(this.torsoPoint(TAU * i / n, .525)), b = TAU * i / n; return [b + atan2(sin(t - b), cos(t - b)), min(s, .13)] })
    const u = ((a / TAU % 1 + 1) % 1) * n, i = floor(u) % n, j = (i + 1) % n, h = u - floor(u), P = this.rimAt[i], Q = this.rimAt[j], d = Q[0] + (j ? 0 : TAU) - P[0]
    return [P[0] + d * h, lerp(P[1], Q[1], h)]
  }
  // 附近幾個頂點的混合，零件的骨架權重才會平順。
  blend(x, y, z, ok) {
    const v = this.nearest(x, y, z, ok), C = this.cloth, list = []
    if (v < 0) return [[0, 1]]
    let total = 0
    for (const k of [v, ...(this.near[v] ?? [])]) { if (ok && !ok(k)) continue; const w = 1 / ((C[k * 3] - x) ** 2 + (C[k * 3 + 1] - y) ** 2 + (C[k * 3 + 2] - z) ** 2 + 4e-5); list.push([k, w]); total += w }
    for (const q of list) q[1] /= total
    return list.length ? list : [[v, 1]]
  }
  // 體表一點在領口座標網上的位置 [t, s]。
  neckAt(p) {
    const { NT, UP, OUT, H, pos } = this.neck, cols = UP + OUT + 1
    let best = 0, d = 9
    for (let k = 0; k < NT * cols; k++) { const q = (pos[k * 3] - p[0]) ** 2 + (pos[k * 3 + 1] - p[1]) ** 2 + (pos[k * 3 + 2] - p[2]) ** 2; if (q < d) { d = q; best = k } }
    const i = floor(best / cols), k = best % cols, at = (a, b) => { const j = (((a + NT) % NT) * cols + max(0, min(cols - 1, b))) * 3; return [pos[j], pos[j + 1], pos[j + 2]] }
    const slope = (A, B) => { const v = A.map((x, c) => x - B[c]); return dot(p.map((x, c) => x - at(i, k)[c]), v) / (dot(v, v) || 1) }
    return [(i + 2 * clamp(slope(at(i + 1, k), at(i - 1, k)), -.5, .5)) * TAU / NT, (k - UP + slope(at(i, k + 1), at(i, k - 1)) * (k && k < cols - 1 ? 2 : 1)) * H]
  }
  neckPoint(t, s, lift = 0) {
    const { NT, UP, OUT, H, pos, nor } = this.neck, cols = UP + OUT + 1, u = ((t / TAU % 1 + 1) % 1) * NT, i = floor(u) % NT, j = (i + 1) % NT, h = u - floor(u), k0 = clamp(s / H + UP, 0, cols - 1.001), k = floor(k0), f = k0 - k, over = s / H + UP - k0
    const mix = (A, c) => lerp(lerp(A[(i * cols + k) * 3 + c], A[(j * cols + k) * 3 + c], h), lerp(A[(i * cols + k + 1) * 3 + c], A[(j * cols + k + 1) * 3 + c], h), f)
    const n = unit([mix(nor, 0), mix(nor, 1), mix(nor, 2)]), p = [mix(pos, 0), mix(pos, 1), mix(pos, 2)]
    if (abs(over) > .01) { const q = this.neckPoint(t, (over > 0 ? cols - 3 - UP : 1 - UP) * H), l = unit(p.map((v, c) => v - q[c])); for (let c = 0; c < 3; c++) p[c] += l[c] * abs(over) * H }
    return p.map((v, c) => v + n[c] * lift)
  }
  // 找最近的身體頂點，零件借用它的骨架權重。
  #grid() {
    const { cloth: C, weld } = this, S = this.cell = .03, map = this.cells = new Map()
    for (let i = 0; i < weld.length; i++) if (weld[i] === i) { const key = floor(C[i * 3] / S) + 200 + (floor(C[i * 3 + 1] / S) + 200) * 512 + (floor(C[i * 3 + 2] / S) + 200) * 262144; (map.get(key) ?? map.set(key, []).get(key)).push(i) }
  }
  nearest(x, y, z, ok) {
    const { cell: S, cells, cloth: C } = this, cx = floor(x / S), cy = floor(y / S), cz = floor(z / S)
    let best = -1, d = Infinity
    for (let ring = 0; ring < 7; ring++) {
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) for (let k = -ring; k <= ring; k++) {
        if (max(abs(i), abs(j), abs(k)) !== ring) continue
        const list = cells.get(cx + i + 200 + (cy + j + 200) * 512 + (cz + k + 200) * 262144)
        if (list) for (const v of list) { if (ok && !ok(v)) continue; const q = (C[v * 3] - x) ** 2 + (C[v * 3 + 1] - y) ** 2 + (C[v * 3 + 2] - z) ** 2; if (q < d) { d = q; best = v } }
      }
      if (best >= 0 && sqrt(d) < ring * S) break
    }
    return best
  }
}
// 脖子根部那一圈：w 半寬、d 前面往下、b 後面往下、top 肩線高度（紙娃娃座標）。
export const NECK = { m: { w: .076, d: .05, b: .004, top: .5984 }, f: { w: .069, d: .046, b: .004, top: .5924 } }
export const GRID = { Y0, DY, NA, T0, DT, NB }
export { lerp, clamp, ease, dot, cross, unit, TAU }
