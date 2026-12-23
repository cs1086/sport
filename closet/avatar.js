// 球場上的紙娃娃。依外觀資料組出 3D 角色，掛到各遊戲球員的骨架上。
// 沒有另外買的部位使用球隊制服，買了什麼就換掉什麼。
import * as T from 'three'
import { THEMES, SKINS, HAIR_COLORS, wornItems, rankFor, outfitValue } from './wardrobe.js?v=3'
import { Shape, V, TAU, PI, sin, cos, abs, max, min, clamp, lerp, ease, shade, stage, printed, themed, basics, decal, starPath } from './cloth3d.js?v=3'
import { BONE, REST, torsoAt, armAt, skinTorso, skinNeck, skinLimb, skinHand, skinFoot, headShape, hairShape, pressHair, faceMaterial, scalp } from './body3d.js?v=3'
import { Piece, WEAR, RAISE, SHAFT, coverage, both, steps } from './wear3d.js?v=3'
import { GEAR, OPEN_HATS, hatPress, ironHand } from './gear3d.js?v=3'

export { stage, printed }
const RANGE = {
  hat: [1.94, 1.74], face: [1.76, 1.62], neck: [1.55, 1.12], back: [1.72, .92], wrist: [.92, .78], top: [1.54, .88], bottom: [1.04, .1],
  set: [1.54, .08], socks: [.5, .06], shoes: [.2, 0], gloves: [.16, -.1], bat: [.77, -.13],
}
// 這些上衣放在褲子外面，皮帶不會露出來。
const LOOSE = ['hoodie', 'varsity', 'aloha', 'suit', 'leather', 'track', 'sweater', 'cardigan']
// 同一根骨頭上、共用材質的零件併成一個網格，少很多次繪製。
function merge(group) {
  const sets = new Map()
  for (const child of [...group.children]) if (child.userData.solid) for (const mesh of [...child.children]) {
    const key = mesh.material.uuid
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key).push(mesh)
  }
  for (const list of sets.values()) {
    if (list.length < 2) continue
    const out = new T.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['rest', 3]]) {
      const total = list.reduce((sum, m) => sum + m.geometry.attributes[name].array.length, 0), array = new Float32Array(total)
      let at = 0
      for (const m of list) { array.set(m.geometry.attributes[name].array, at); at += m.geometry.attributes[name].array.length }
      out.setAttribute(name, new T.BufferAttribute(array, size))
    }
    const index = []
    let base = 0
    for (const m of list) { const from = m.geometry.index.array; for (let i = 0; i < from.length; i++) index.push(from[i] + base); base += m.geometry.attributes.position.count }
    out.setIndex(index)
    for (const m of list.slice(1)) { m.geometry.dispose(); m.removeFromParent() }
    list[0].geometry.dispose()
    list[0].geometry = out
  }
  for (const child of [...group.children]) if (child.userData.solid && !child.children.length) child.removeFromParent()
}
const plain = { m: { top: 'tee', bottom: 'shorts' }, f: { top: 'tee', bottom: 'shorts' } }

// 只算玩家自己買來穿上的單品，新手基本款視為沒有另外穿。
export const boughtItems = look => Object.fromEntries(Object.entries(wornItems(look)).filter(([, item]) => !item.starter))

// ---------- 布料 ----------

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

// ---------- 裙襬 ----------

// 一段腿（膠囊形）。每次更新先算好方向和長度，布料上的每個點共用。
function limb(A, B, ra, rb) {
  const x = B.x - A.x, y = B.y - A.y, z = B.z - A.z, L = Math.sqrt(x * x + y * y + z * z) || 1e-6
  return { A, B, x: x / L, y: y / L, z: z / L, L, ra, rb, widest: max(ra, rb) }
}
function leave(x, y, z, ox, oy, oz, P, r) {
  const px = x - P.x, py = y - P.y, pz = z - P.z, k = px * ox + py * oy + pz * oz, disc = k * k - (px * px + py * py + pz * pz - r * r)
  return disc > 0 ? Math.sqrt(disc) - k : 0
}
// 從布料上一點 x,y,z 往外側 ox,oy,oz 看，要走多遠才會離開這段腿。腿抬到水平也算得準。
function exit(x, y, z, ox, oy, oz, leg) {
  const { A, ra, rb, L, widest } = leg, mx = x - A.x, my = y - A.y, mz = z - A.z
  const md = mx * leg.x + my * leg.y + mz * leg.z, od = ox * leg.x + oy * leg.y + oz * leg.z
  const a = 1 - od * od, b = mx * ox + my * oy + mz * oz - md * od, apart = mx * mx + my * my + mz * mz - md * md, space = apart - widest * widest
  // 腿在背後，或整條線都碰不到最粗的地方，就不用細算。
  if (space > 0 && (b >= 0 || b * b < a * space)) return 0
  let far = 0, R = (ra + rb) / 2
  if (a > 1e-5) for (let pass = 0; pass < 2; pass++) {
    const disc = b * b - a * (apart - R * R)
    if (disc < 0) break
    const t = (Math.sqrt(disc) - b) / a, s = (md + t * od) / L
    if (s < 0 || s > 1) break
    R = lerp(ra, rb, s)
    if (pass) far = t
  }
  return max(far, leave(x, y, z, ox, oy, oz, A, ra), leave(x, y, z, ox, oy, oz, leg.B, rb))
}

class Skirt {
  constructor(P, spec, material, band) {
    const { g } = P, spans = spec.slit ? [[-1.3, 1.3], [PI - 1.3, PI + 1.3]] : spec.open ? [[spec.open, TAU - spec.open]] : spec.close ? [[-spec.close, spec.close]] : [[-PI, PI]]
    this.g = g
    this.spec = spec
    // 每一列離腰多遠；鑲邊的上下緣各重複一列，顏色才會俐落分開。
    const rows = spec.len > .5 ? 11 : spec.hem ? 4 : 6, bands = [...spec.bands ?? [], ...spec.stripe ? [[.8, .9, spec.stripe]] : []], cuts = bands.flatMap(([from, to]) => [from, to]).filter(v => v > .001 && v < .999)
    const list = [...Array.from({ length: rows + 1 }, (_, j) => j / rows).filter(v => !cuts.some(c => abs(c - v) < .045)), ...cuts, ...cuts].sort((a, b) => a - b)
    this.vs = list
    this.cols = []
    const per = max(40, (spec.pleats || spec.wave || 0) * 4)
    for (const [from, to] of spans) {
      const n = Math.round(per * (to - from) / TAU)
      for (let i = 0; i <= n; i++) { const a = lerp(from, to, i / n); this.cols.push({ a, s: sin(a), c: cos(a), start: i === 0, end: i === n, wrap: to - from > 6.2 }) }
    }
    const n = this.cols.length, m = list.length, pos = new Float32Array(n * m * 3), rest = new Float32Array(n * m * 3), uv = new Float32Array(n * m * 2), col = new Float32Array(n * m * 3), idx = [[], []]
    const [rx, rz, z] = torsoAt(g, spec.top > -.1 ? spec.top : 0), lift = spec.flush ?? .014 + (spec.lift ?? 0) + (spec.base ?? 0), tint = new T.Color(spec.tint), mark = new T.Color()
    this.waist = [rx + lift, rz + lift, z]
    this.fold = this.cols.map(({ a }) => spec.pleats ? abs(((a / TAU * spec.pleats) % 1 + 1) % 1 - .5) * 2 : spec.wave ? .5 + .5 * sin(a * spec.wave) : 0)
    this.hem = this.cols.map(({ a }) => spec.icicle ? .9 + .1 * abs(((a / TAU * 13) % 1 + 1) % 1 - .5) * 2 : 1)
    const banded = (j, next) => bands.find(([from, to]) => { const v = list[j], w = next ? (v + list[j + 1]) / 2 : v; return w > from && w < to })
    for (let j = 0; j < m; j++) {
      const v = list[j], belt = list[j - 1] === v ? banded(j, true) : list[j + 1] === v ? null : banded(j)
      for (let i = 0; i < n; i++) {
        const k = j * n + i, a = this.cols[i].a, y = spec.top - spec.len * v
        uv.set(spec.hem ? [a / TAU * 1.08, y] : [a / TAU * (rx + spec.r) * 6, .94 + y], k * 2)
        rest.set([this.waist[0] * sin(a), .94 + y, this.waist[1] * cos(a)], k * 3)
        const inBand = belt ?? (v === 1 && bands.find(b => b[1] >= 1)), rib = inBand?.[3] ? .9 + .1 * (i % 2 * 2 - 1) : 1
        const ao = ((.8 + .2 * this.fold[i]) * (1 - .14 * (1 - v)) + .04) * (spec.hem ? .99 : 1) * rib, c = inBand ? mark.set(inBand[2]) : tint
        col.set([c.r * ao, c.g * ao, c.b * ao], k * 3)
        if (i && j && !this.cols[i].start && list[j - 1] !== v) idx[banded(j - 1, true) ? 1 : 0].push(k - n - 1, k - 1, k - n, k - n, k - 1, k)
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
    this.push = new Float32Array(n)
    this.next = new Float32Array(n)
    this.base = new Float64Array(n * 6)
    this.lag = V()
  }
  // 腿往外頂時裙襬跟著張開，前後左右都不會穿出布料。
  update(hips, legs, drift, floor, bulk) {
    const { spec, cols, vs, push, next, base, waist, fold, hem, lag } = this, n = cols.length, p = this.mesh.geometry.attributes.position.array
    const q = hips.quaternion, o = hips.position, { down, out, at } = Skirt, gap = spec.hem ? bulk + .008 : .016 + max(0, bulk - .006)
    down.set(0, -1, 0).applyQuaternion(q).lerp(Skirt.gravity, spec.stiff ? .3 : spec.hem ? .5 : .78).normalize()
    lag.lerp(drift, spec.stiff ? .06 : .16)
    // 大腿、小腿、大腿、小腿。
    const limbs = legs.flatMap(leg => leg.map(([A, B, ra, rb]) => limb(A, B, ra + gap, rb + gap)))
    // 每一直條在腰上的起點和往外的方向，整條共用。
    for (let i = 0; i < n; i++) {
      const { s, c } = cols[i], b = i * 6
      at.set(waist[0] * s, spec.top, waist[2] + waist[1] * c).applyQuaternion(q).add(o)
      out.set(s, 0, c).applyQuaternion(q)
      out.y *= .3
      out.normalize()
      base[b] = at.x; base[b + 1] = at.y; base[b + 2] = at.z; base[b + 3] = out.x; base[b + 4] = out.y; base[b + 5] = out.z
    }
    for (let j = 0; j < vs.length; j++) {
      const v = vs[j], spread = spec.r * v ** .82, sway = v * v
      for (let i = 0; i < n; i++) {
        const b = i * 6, k = (j * n + i) * 3, r = spread + spec.depth * fold[i] * v, fall = spec.len * v * hem[i], ox = base[b + 3], oy = base[b + 4], oz = base[b + 5]
        const x = base[b] + down.x * fall + ox * r + lag.x * sway, y = base[b + 1] + down.y * fall + oy * r + lag.y * sway, z = base[b + 2] + down.z * fall + oz * r + lag.z * sway
        let need = 0
        if (v > .05) for (let l = 0; l < limbs.length; l++) need = max(need, exit(x, y, z, ox, oy, oz, limbs[l]))
        push[i] = spec.hem ? min(need, .1) : need
        p[k] = x; p[k + 1] = y; p[k + 2] = z
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < n; i++) {
          const l = cols[i].start ? (cols[i].wrap ? push[n - 2] : push[i]) : push[i - 1], r = cols[i].end ? (cols[i].wrap ? push[1] : push[i]) : push[i + 1]
          next[i] = max(push[i], (l + r) * .47)
        }
        push.set(next)
      }
      for (let i = 0; i < n; i++) {
        const b = i * 6, k = (j * n + i) * 3
        p[k] += base[b + 3] * push[i]; p[k + 1] = max(floor, p[k + 1] + base[b + 4] * push[i]); p[k + 2] += base[b + 5] * push[i]
        if (spec.hem && v > .05) for (let l = 0; l < limbs.length; l += 2) {
          const { A, x: dx, y: dy, z: dz, L, ra, rb } = limbs[l], mx = p[k] - A.x, my = p[k + 1] - A.y, mz = p[k + 2] - A.z
          const t = clamp((mx * dx + my * dy + mz * dz) / L), R = lerp(ra, rb, t), x = mx - dx * t * L, y = my - dy * t * L, z = mz - dz * t * L, d = Math.sqrt(x * x + y * y + z * z)
          if (d < R && d > 1e-4) { const f = (R - d) / d; p[k] += x * f; p[k + 1] += y * f; p[k + 2] += z * f }
        }
      }
    }
    normals(this.mesh.geometry)
  }
}
Skirt.gravity = V(0, -1, 0); Skirt.down = V(); Skirt.out = V(); Skirt.at = V()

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
    this.around = Array.from({ length: n }, (_, i) => armAt(P.g, 1 + lerp(spec.from, spec.to, i / (n - 1))) + .02)
  }
  update(fore, length, drift, floor) {
    const { spec, lag } = this, p = this.mesh.geometry.attributes.position.array, dir = Skirt.down.set(0, -1, 0).applyQuaternion(fore.quaternion), a = Skirt.at, flat = Math.sqrt(max(0, 1 - dir.y * dir.y)), end = fore.position.y + dir.y * length * spec.to
    lag.lerp(drift, .14)
    for (let j = 0; j < 10; j++) for (let i = 0; i < 11; i++) {
      const u = i / 10, v = j / 9, k = (j * 11 + i) * 3, t = lerp(spec.from, spec.to, u), r = this.around[i]
      a.copy(fore.position).addScaledVector(dir, length * t)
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
  constructor(spec, material, gender) {
    this.g = gender
    this.w = 8
    this.h = 11
    this.spec = spec
    const n = (this.w + 1) * (this.h + 1), pos = new Float32Array(n * 3), rest = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), idx = [], tint = new T.Color(spec.tint)
    this.p = pos
    this.o = new Float32Array(n * 3)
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
  pin(m, i, out) {
    const x = (i / this.w - .5) * 2
    return out.set(x * this.spec.wide * .31, .54 - .045 * x * x, (this.g === 'f' ? -.082 : -.1) - .03 * (1 - x * x)).applyMatrix4(m)
  }
  update(torso, dt, time, scale, floor) {
    const { w, h, p, o, spec } = this, at = Cape.at, m = torso.matrixWorld, n = (w + 1) * (h + 1)
    const dy = spec.len * scale / h
    this.pin(m, w / 2, at)
    if (!this.live || Math.hypot(at.x - p[(w / 2) * 3], at.y - p[(w / 2) * 3 + 1], at.z - p[(w / 2) * 3 + 2]) > .9) {
      this.live = true
      const back = Cape.back.set(0, 0, -1).transformDirection(m)
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
        const k = (j * (w + 1) + i) * 3, x = (i / w - .5) * 2
        this.pin(m, i, at)
        const side = Cape.side.set(1, 0, 0).transformDirection(m)
        p[k] = o[k] = at.x + back.x * .02 * j + side.x * x * .012 * j
        p[k + 1] = o[k + 1] = max(floor, at.y - dy * j)
        p[k + 2] = o[k + 2] = at.z + back.z * .02 * j + side.z * x * .012 * j
      }
    }
    if (dt > 0) {
      const count = min(3, Math.ceil(dt / .012)), step = min(.02, dt / count), inv = Cape.inv.copy(m).invert(), drag = .952, row = w + 1
      for (let i = 0; i <= w; i++) this.pin(m, i, at).toArray(this.pins, i * 3)
      for (let pass = 0; pass < count; pass++) {
        for (let k = (w + 1) * 3; k < n * 3; k += 3) {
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
        for (let k = w + 1; k < n; k++) {
          at.set(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]).applyMatrix4(inv)
          let hit = false
          if (at.y > -.95 && at.y < .56 && at.z > -.6) {
            const [rx, rz, z] = torsoAt(this.g, clamp(at.y, -.1, .5)), gx = rx + .045, gz = rz + .042, e = (at.x / gx) ** 2 + ((at.z - z) / gz) ** 2
            if (e < 1) { const zz = z - gz * Math.sqrt(max(.02, 1 - (at.x / gx) ** 2)); if (at.z > zz) { at.z = zz; hit = true } }
            else if (at.z > z - .02 && abs(at.x) < gx * 1.6) { at.z = z - .02; hit = true }
          }
          if (hit) { at.applyMatrix4(m); p[k * 3] = at.x; p[k * 3 + 1] = at.y; p[k * 3 + 2] = at.z }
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

function ninjaMask(P) {
  const S = P.on('head')
  const face = (a, y, lift) => { const x = .12 * sin(a), w = y > -.06 ? 1 : 1 - .5 * ease(-y, .06, .118); return [x * w * (1 + lift * 8), y, cos(a) > 0 ? (.111 * cos(a) ** .82 - .012 * ease(-y, .05, .118)) + lift : (.12 * cos(a)) - lift] }
  S.sheet('main2', 40, 10, (u, v) => { const a = -PI + TAU * u, y = lerp(-.036 + .014 * max(0, -cos(a)), -.118, v); return face(a, y, .009 + .002 * sin(v * 14 + a * 2)) }, { wrap: true })
  S.sheet('main', 44, 5, (u, v) => { const a = -PI + TAU * u, q = scalp(a, lerp(1.14, 1.42, v), .017); return q }, { wrap: true })
  S.at(0, .084, .13, -.16); S.prism('metal', [[-.044, -.018], [.044, -.018], [.044, .018], [-.044, .018]], .006, { tint: '#cfd4dc', bevel: .002 }); S.prism('cloth', starPath(.012, .36, 4), .009, { tint: '#2b2430' }); S.free()
  both(s => S.tube('main', [[0, .06, -.135], [s * .03, .03, -.17], [s * .055, -.05, -.18], [s * .06, -.14, -.165]], [.01, .017, .02, .022], { flat: .22, n: 7 }))
}
const frillBand = P => { const S = P.on('head'); S.sheet('cloth', 50, 3, (u, v) => { const p = lerp(-1.45, 1.45, u), q = scalp(p < 0 ? -PI / 2 : PI / 2, abs(p), .016 + .03 * v + .006 * sin(u * 75) * v); return [q[0], q[1], q[2] + .02 + .01 * v] }, { tint: '#fbfaf6' }); S.tube('cloth', steps(-1.5, 1.5, 13).map(p => { const q = scalp(p < 0 ? -PI / 2 : PI / 2, abs(p), .017); return [q[0], q[1], q[2] + .02] }), .006, { tint: P.c[4] === '#ffffff' ? '#d9536a' : P.c[4], n: 6, up: [0, 0, 1] }) }
const bridalVeil = P => { const S = P.on('head'); S.sheet('veil', 26, 18, (u, v) => { const a = lerp(PI * .55, PI * 1.45, u), q = scalp(a, lerp(.5, 1.5, min(1, v * 4)), .02), k = max(0, v - .25) / .75; return [q[0] * (1 + k * .9) + .012 * sin(u * 24) * k, q[1] - k * .86, q[2] - k * .12 + .014 * sin(u * 24 + 1) * k] }, { tint: '#ffffff' }); for (let i = -3; i <= 3; i++) { const q = scalp(i * .42, .84, .02); S.ball('gloss', q, .015 - abs(i) * .0012, { tint: '#ffffff', n: 9, m: 6 }); S.ball('cloth', scalp(i * .42 + .2, .9, .019), .0105, { tint: P.c[1], n: 8, m: 5 }) } }
function catTail(P) {
  const part = new Shape([0, .9, -.12]), pts = [[0, 0, 0], [0, -.06, -.13], [0, .02, -.25], [0, .17, -.29], [0, .29, -.25]]
  part.tube('main', pts, [.032, .032, .03, .027, .016], { n: 11, steps: 26 })
  P.spin.push({ part, bone: 'hips', at: [0, -.01, -.13], kind: 'tail' })
}

// ---------- 手臂 ----------

// 紙娃娃的肩寬和各遊戲的球員不同。手掌位置照遊戲的動作，肩膀和手肘重新算過，
// 揮棒、傳球時手不會離開球棒，手臂也不會和身體脫開。
const DOWN = V(0, -1, 0), arc = new T.Quaternion(), inverse = new T.Quaternion(), relaxed = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), PI / 2)
const shoulder = V(), palm = V(), elbow = V(), axis = V(), bend = V(), hx = V(), hy = V(), hz = V(), basis = new T.Matrix4()
function pointBone(bone, from, direction, parent, stretch) {
  bone.position.copy(from)
  inverse.copy(parent).invert()
  hx.copy(direction).applyQuaternion(inverse)
  bone.quaternion.copy(parent).multiply(arc.setFromUnitVectors(DOWN, hx))
  bone.scale.y = stretch
}
function solveArm(arm, rig, width) {
  const { side, s } = arm, { lengths: L } = rig, q = rig.torso.quaternion
  shoulder.set(s * (width - (rig.shoulder ?? width)), 0, 0).applyQuaternion(q).add(side.upper.position)
  palm.copy(DOWN).multiplyScalar(L.fore * abs(side.fore.scale.y)).applyQuaternion(side.fore.quaternion).add(side.fore.position)
  axis.subVectors(palm, shoulder)
  const reach = axis.length() || 1e-4, full = L.upper + L.fore, stretch = max(1, reach / (full * .9995)), a = L.upper * stretch, b = L.fore * stretch
  axis.divideScalar(reach)
  bend.subVectors(side.fore.position, shoulder)
  bend.addScaledVector(axis, -bend.dot(axis))
  if (bend.lengthSq() < 1e-8) bend.set(0, 0, -1).applyQuaternion(q)
  bend.normalize()
  const along = (a * a - b * b + reach * reach) / (2 * reach), out = Math.sqrt(max(0, a * a - along * along))
  elbow.copy(shoulder).addScaledVector(axis, along).addScaledVector(bend, out)
  pointBone(arm.upper, shoulder, bend.subVectors(elbow, shoulder).normalize(), q, stretch)
  pointBone(arm.fore, elbow, axis.subVectors(palm, elbow).normalize(), arm.upper.quaternion, stretch)
  arm.hand.position.copy(palm)
  const stick = rig.hold?.(s)
  if (stick) {
    hy.set(0, 1, 0).applyQuaternion(stick)
    hz.copy(axis).addScaledVector(hy, -axis.dot(hy)).normalize()
    hx.crossVectors(hy, hz)
    arm.hand.quaternion.setFromRotationMatrix(basis.makeBasis(hx, hy, hz))
  } else arm.hand.quaternion.copy(arm.fore.quaternion).multiply(relaxed)
}

// ---------- 組裝 ----------

// uniform 是沒買衣服時穿的球隊制服，without 是這種球類用不到的部位。
export function createAvatar(look, { uniform = {}, glow = .35, print, without = [] } = {}) {
  sprites()
  const g = look.g === 'f' ? 'f' : 'm', skin = SKINS[look.s] ?? SKINS[1], bought = boughtItems(look)
  const pick = slot => without.includes(slot) ? null : bought[slot] ? { ...bought[slot], theme: THEMES[bought[slot].theme] } : uniform[slot] ? { cat: slot, slot, tier: 0, ...uniform[slot] } : null
  const chosen = { set: pick('set') }
  for (const slot of ['bottom', 'top', 'socks', 'shoes', 'hat', 'face', 'neck', 'back', 'wrist', 'gloves', 'bat']) if (!(chosen.set && (slot === 'top' || slot === 'bottom'))) chosen[slot] = pick(slot)
  if (!chosen.set) for (const slot of ['top', 'bottom']) chosen[slot] ??= { cat: slot, slot, tier: 0, tpl: plain[g][slot], theme: THEMES[slot === 'top' ? 'white' : 'gray'] }

  // 每個骨頭的零件群組：hats 分成守備用和打擊用，沒買帽子時由遊戲切換。
  const groups = new Map(), extras = { skirts: [], capes: [], drapes: [], spins: [], flames: [], decals: [], tails: [], bulk: 0 }
  const into = (bone, object) => { if (!groups.has(bone)) { const group = new T.Group(); group.name = 'wear-' + bone; groups.set(bone, group) } groups.get(bone).add(object) }
  const solids = basics(), face = faceMaterial(look)
  const materials = (theme, range) => key => key === 'main' ? themed(theme, range) : key === 'main2' ? themed(theme, range, { side: T.DoubleSide }) : key === 'face' ? face.material : solids[key]
  // 層次：褲管蓋住襪子、靴筒包住褲管、放下的上衣蓋住皮帶。
  const cover = coverage(chosen, g), layers = { under: cover.leg ?? 0, boots: SHAFT[chosen.shoes?.tpl], covered: LOOSE.includes(chosen.top?.tpl), armored: ['knight', 'samurai'].includes(chosen.set?.tpl) || chosen.bottom?.tpl === 'armorlegs', skin }
  let hatted = false, headgear = false, iron = false
  const wear = (item, holder) => {
    const cat = item.cat ?? item.slot, draw = (WEAR[cat] ?? GEAR[cat])?.[item.tpl]
    if (!draw) return null
    const P = new Piece(print && !item.print ? { ...item, print } : item, item.theme, look), range = RANGE[item.slot] ?? RANGE.set
    Object.assign(P, layers)
    draw(P)
    if (P.mask) ninjaMask(P)
    if (P.headdress && !bought.hat) frillBand(P)
    if (P.veil && !bought.hat) bridalVeil(P)
    if (P.tail) catTail(P)
    const material = materials(item.theme, range)
    for (const [key, shape] of P.parts) { const group = shape.build(item.tpl, material); group.userData.solid = true; holder ? holder.add(group) : into(key, group) }
    for (const d of P.decals) { const mesh = decal(d.draw, d.surface, { w: d.w, h: d.h, origin: REST.torso }); extras.decals.push(mesh); into(d.bone, mesh) }
    for (const spec of P.skirts) extras.skirts.push(new Skirt(P, spec, spec.bucket === 'main' ? material('main2') : solids[spec.bucket], solids.cloth))
    extras.bulk = max(extras.bulk, P.bulk)
    for (const spec of P.drapes) extras.drapes.push(new Drape(P, spec, material('main2')))
    for (const spec of P.capes) extras.capes.push(new Cape(spec, spec.bucket === 'main2' ? material('main2') : solids[spec.bucket], g))
    for (const spin of P.spin) { const pivot = new T.Group(); pivot.position.set(...spin.at); pivot.add(spin.part.build(item.tpl, material)); extras.spins.push({ ...spin, pivot }); into(spin.bone, pivot) }
    for (const [s, at, r] of P.flames) {
      const flame = new T.Mesh(new T.ConeGeometry(r, r * 5.4, 10, 1, true).translate(0, -r * 2.7, 0).rotateX(PI), new T.MeshBasicMaterial({ color: item.theme.glow ?? '#ff8a3d', transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false }))
      flame.geometry.rotateX(PI)
      flame.position.set(...at)
      extras.flames.push(flame)
      into('foot' + (s < 0 ? 'R' : 'L'), flame)
    }
    iron ||= !!P.iron
    headgear ||= !!(P.hood || P.mask || P.headdress || P.veil)
    return P
  }

  for (const slot of ['set', 'bottom', 'top', 'socks', 'shoes', 'face', 'neck', 'back', 'wrist', 'gloves', 'bat']) if (chosen[slot]) wear(chosen[slot])
  // 自己買的帽子攻守都戴；套裝自帶頭飾（貓耳、頭紗、忍者頭巾）就不再戴球帽；
  // 都沒有才用球隊的，打擊時換成頭盔。
  const field = new T.Group(), bat = new T.Group()
  const hat = bought.hat ? chosen.hat : headgear ? null : chosen.hat, swap = hat && !bought.hat && uniform.helmet
  if (hat) { hatted = !OPEN_HATS.includes(hat.tpl); wear(hat, swap ? field : undefined) }
  if (swap) { wear({ slot: 'hat', cat: 'hat', tier: 0, ...uniform.helmet }, bat); into('head', field); into('head', bat); hatted = true; bat.visible = false }

  // 皮膚：只畫衣服沒蓋住的地方。
  const body = new Map(), on = (bone, s) => { const key = s === undefined ? bone : bone + (s < 0 ? 'R' : 'L'); if (!body.has(key)) body.set(key, new Shape(typeof REST[bone] === 'function' ? REST[bone](s) : REST[bone])); return body.get(key) }
  skinNeck(on('torso'), g, skin)
  if (cover.chest || cover.belly) skinTorso(on('torso'), g, skin, .558, cover.belly ? .02 : .38)
  both(s => {
    const arm = cover.arm ?? 2, leg = cover.leg ?? 2, sock = cover.sock ?? 2
    if (cover.bare) skinLimb(on('upper', s), 'arm', g, 0, 0, .34, skin)
    if (arm < 1) skinLimb(on('upper', s), 'arm', g, 0, arm ? max(0, arm - .16) : 0, 1, skin)
    if (arm < 1.9) skinLimb(on('fore', s), 'arm', g, 1, max(0, arm - 1.06), 1, skin)
    else skinLimb(on('fore', s), 'arm', g, 1, .82, 1, skin)
    if (leg < 1) skinLimb(on('thigh', s), 'leg', g, 0, max(0, leg - .14), min(1, sock + .03), skin)
    if (leg < sock) skinLimb(on('shin', s), 'leg', g, 1, max(0, leg - 1.05), clamp(sock - 1 + .03), skin)
    skinHand(on('hand', s), g, s, skin)
    if (!chosen.shoes) skinFoot(on('foot', s), g, skin)
    else if (!chosen.socks) skinFoot(on('foot', s), g, shade(skin, .96))
  })
  const headPart = on('head')
  headShape(headPart, look)
  hairShape(headPart, look, hatted, extras.tails)
  if (hat) pressHair(headPart, hatPress(hat.tpl))
  const skinned = materials(THEMES.white, RANGE.top)
  for (const [key, shape] of body) { const group = shape.build('body', skinned); group.userData.solid = true; into(key, group) }
  for (const tail of extras.tails) { const pivot = new T.Group(); pivot.position.set(...tail.at); pivot.add(tail.part.build('hair', skinned)); tail.pivot = pivot; tail.x = tail.z = tail.vx = tail.vz = 0; into('head', pivot) }
  if (iron) both(s => { const S = new Shape(REST.hand(s)), P = { c: chosen.gloves.theme.c }; ironHand(S, P, s, 1, [0, 0, 0]); const group = S.build('gauntlet', materials(chosen.gloves.theme, RANGE.gloves)); into('hand' + (s < 0 ? 'R' : 'L'), group); groups.get('hand' + (s < 0 ? 'R' : 'L')).children[0].visible = false; group.userData.solid = false })

  for (const group of [...groups.values(), field, bat]) merge(group)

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

  const value = outfitValue(look), rank = rankFor(value, g), last = V(), move = V(), drift = V(), tmp = V()
  let rig = null, arms = [], power = glow, moved = false, turn = 0, lastTurn = null, mood = 'calm', shown = ''
  const api = {
    // 需要另外處理圖層（例如地板倒影）時用：身上所有會畫出來的東西。
    each(fn) { for (const group of groups.values()) group.traverse(fn); for (const x of [...extras.skirts, ...extras.drapes, ...extras.capes]) fn(x.mesh) },
    look, g, skin, hair: (HAIR_COLORS[look.c] ?? HAIR_COLORS[0])[1], value, rank, bought, groups, uniform,
    items: worn.sort((a, b) => b.tier - a.tier || b.price - a.price),
    trail: bought.bat ? THEMES[bought.bat.theme].glow ?? THEMES[bought.bat.theme].c[3] : null,
    shoulder: BONE.shoulder[g],
    // 掛到遊戲的骨架上。骨頭的位置和角度都以 root 為準，四肢沿 -Y 往下。
    // rig: { root, world, torso, hips, head, sides: [{ s, upper, fore, thigh, shin, foot }], bat, mitt,
    //        shoulder 骨架的肩寬, lengths 四肢長度, fit 各部位縮放, hold(s) 手上棍棒的角度 }
    // 可以重新掛到另一副骨架，例如上場亮相結束後換回比賽用的。
    mount(next) {
      for (const arm of arms) for (const bone of [arm.upper, arm.fore, arm.hand]) bone.removeFromParent()
      for (const cape of extras.capes) cape.live = false
      rig = next
      moved = false
      lastTurn = null
      const L = { ...BONE, ...rig.lengths }, fit = (key, bone, scale) => { const group = groups.get(key); if (!group || !bone) return; if (scale) group.scale.set(...scale); bone.add(group) }
      rig.lengths = L
      fit('torso', rig.torso, rig.fit?.torso); fit('hips', rig.hips, rig.fit?.hips); fit('head', rig.head, rig.fit?.head)
      groups.get('head').position.set(...rig.fit?.headAt ?? [0, 0, 0])
      for (const [key, scale] of [['torso', rig.fit?.torso], ['hips', rig.fit?.hips], ['head', rig.fit?.head], ['footR', rig.fit?.foot], ['footL', rig.fit?.foot]]) if (!scale) groups.get(key)?.scale.set(1, 1, 1)
      const [lx, lz] = rig.fit?.leg ?? [1, 1], thick = rig.fit?.arm ?? 1
      arms = rig.sides.map(side => {
        const k = side.s < 0 ? 'R' : 'L', make = () => { const bone = new T.Group(); rig.root.add(bone); return bone }, arm = { side, s: side.s, upper: make(), fore: make(), hand: make() }
        fit('upper' + k, arm.upper, [thick, L.upper / BONE.upper, thick]); fit('fore' + k, arm.fore, [thick, L.fore / BONE.fore, thick]); fit('hand' + k, arm.hand, [thick, thick, thick])
        fit('thigh' + k, side.thigh, [lx, L.thigh / BONE.thigh, lz]); fit('shin' + k, side.shin, [lx, L.shin / BONE.shin, lz]); fit('foot' + k, side.foot, rig.fit?.foot)
        const foot = groups.get('foot' + k)
        if (foot) foot.position.y = (RAISE[chosen.shoes?.tpl] ?? 0) * foot.scale.y + (rig.fit?.footAt ?? 0)
        return arm
      })
      fit('bat', rig.bat, rig.fit?.bat); fit('mitt', rig.mitt)
      for (const cloth of [...extras.skirts, ...extras.drapes]) rig.root.add(cloth.mesh)
      for (const cape of extras.capes) rig.world.add(cape.mesh)
      rig.root.add(aura)
      for (const { points } of sparks.sets) rig.world.add(points)
      return api
    },
    helmet(on) { if (swap) { field.visible = !on; bat.visible = on } },
    mood(next = 'calm') { mood = next },
    glow(next) { power = next },
    // 骨架擺好姿勢之後呼叫。height 是畫面高度，讓粒子大小不受解析度影響。
    update(time, dt, { height = 900, visible = true } = {}) {
      if (!rig) return
      stage.time.value = time % 1000
      const { root } = rig, scale = abs(root.scale.y), floor = rig.floor ?? 0
      for (const cape of extras.capes) cape.mesh.visible = visible
      for (const { points } of sparks.sets) points.visible = visible && power > .02
      if (!visible) { moved = false; for (const cape of extras.capes) cape.live = false; return }
      const blink = (time * .27 + g.length * .3 + value % 7 * .1) % 1 < .034
      const face3 = mood === 'calm' && blink ? 'blink' : mood === 'still' ? 'calm' : mood // 靜態照片不要剛好拍到眨眼
      if (face3 !== shown) face.set(shown = face3)
      if (moved && dt > 0) move.subVectors(root.position, last).divideScalar(dt)
      else move.set(0, 0, 0)
      if (move.length() > 14) move.set(0, 0, 0)
      last.copy(root.position)
      moved = true
      const spin = lastTurn === null || dt <= 0 ? 0 : Math.atan2(sin(root.rotation.y - lastTurn), cos(root.rotation.y - lastTurn)) / dt
      lastTurn = root.rotation.y
      turn += (clamp(spin, -9, 9) - turn) * min(1, dt * 9)
      const speed = Math.hypot(move.x, move.z), pace = clamp(speed / 5), c = cos(root.rotation.y), s = sin(root.rotation.y)
      drift.set(-(move.x * c - move.z * s), 0, -(move.x * s + move.z * c)).multiplyScalar(.022 / scale)
      if (drift.length() > .16) drift.setLength(.16)
      const width = rig.fit?.shoulder ?? BONE.shoulder[g]
      for (const arm of arms) solveArm(arm, rig, width)
      if (extras.skirts.length) {
        const legs = rig.sides.map(l => [[l.thigh.position, l.shin.position, .106, .062], [l.shin.position, l.foot.position, .064, .048]])
        for (const skirt of extras.skirts) skirt.update(skirt.spec.hem ? rig.torso : rig.hips, legs, drift, .03, extras.bulk)
      }
      for (const drape of extras.drapes) drape.update(arms.find(l => l.s === drape.spec.s).fore, rig.lengths.fore, drift, .02)
      if (extras.capes.length) {
        rig.torso.updateWorldMatrix(true, false)
        for (const cape of extras.capes) cape.update(rig.torso, dt, time, scale, floor + .02)
      }
      for (const spin3 of extras.spins) {
        const { pivot, kind } = spin3
        if (kind === 'wing') {
          const f = (spin3.fast ?? 1) * (1 + pace * .8), flap = spin3.stiff ? .07 * sin(time * 1.6) : .24 * sin(time * 2.6 * f) + .07 * sin(time * 5.2 * f)
          pivot.rotation.set(-.1 - .06 * flap, spin3.s * (.5 + flap + pace * .3), spin3.s * (.06 + .1 * flap))
        } else if (kind === 'halo') { pivot.position.y = spin3.at[1] + .012 * sin(time * 2.2); pivot.rotation.set(.12 + .04 * sin(time * 1.4), time * .7, .05 * cos(time * 1.7)) }
        else pivot.rotation.set(.12 * sin(time * 2.1), .34 * sin(time * 1.7), .12 * cos(time * 1.3))
      }
      for (const tail of extras.tails) {
        const step = min(dt, .04), tx = clamp(-(move.x * s + move.z * c) * .11 / scale, -.8, .9), tz = clamp((move.x * c - move.z * s) * .1 / scale - turn * .09, -.8, .8)
        tail.vx += ((-tx - tail.x) * 70 - tail.vx * 9) * step; tail.vz += ((tz - tail.z) * 70 - tail.vz * 9) * step
        tail.x += tail.vx * step; tail.z += tail.vz * step
        tail.pivot.rotation.set(clamp(tail.x, -.4, 1.1) + .03 * sin(time * 2.3), 0, tail.z)
      }
      for (const [i, flame] of extras.flames.entries()) { flame.scale.set(1, .5 + pace * .9 + .24 * sin(time * 31 + i * 2) + .16 * sin(time * 47 + i), 1); flame.material.opacity = .45 + pace * .45 }
      if (aura.children.length) {
        aura.children[0].material.opacity = power * (.27 + .05 * sin(time * 1.9))
        if (aura.children[1]) { aura.children[1].material.opacity = max(0, power - .25) * .3; aura.children[1].material.rotation = time * .16 }
      }
      sparks.update(root.getWorldPosition(tmp), dt, power, height, scale)
    },
    dispose() {
      for (const group of groups.values()) { group.removeFromParent(); group.traverse(o => o.geometry?.dispose()) }
      for (const x of [...extras.skirts, ...extras.drapes, ...extras.capes]) { x.mesh.removeFromParent(); x.mesh.geometry.dispose() }
      for (const mesh of extras.decals) { mesh.material.map?.dispose(); mesh.material.dispose() }
      for (const { points } of sparks.sets) { points.removeFromParent(); points.geometry.dispose(); points.material.dispose() }
      for (const arm of arms) for (const bone of [arm.upper, arm.fore, arm.hand]) bone.removeFromParent()
      arms = []
      aura.removeFromParent()
      face.material.dispose()
      rig = null
    },
  }
  return api
}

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
