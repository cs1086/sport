// 真人骨架：各球類的球員由幾段硬骨頭組成，這裡把它們的姿勢轉成真人的 53 根骨頭。
// 脊椎分三節彎、手臂帶動鎖骨、手肘和膝蓋用兩段反向運動學、手指會握棒或放鬆。
import * as T from 'three'
import { ease, clamp } from './fit.js?v=8'

const { max, min, sqrt, acos, PI } = Math
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), M = () => new T.Matrix4()
const DOWN = V(0, -1, 0), ONE = V(1, 1, 1), AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1)
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = M(), m2 = M(), basis = M()

const FINGERS = ['index', 'middle', 'ring', 'pinky']
// 每根手指三節彎多少（弧度），拇指另外列。
export const HANDS = {
  relaxed: { index: [.24, .34, .2], middle: [.34, .44, .24], ring: [.42, .5, .28], pinky: [.48, .5, .3], thumb: [.12, .16, .12], spread: .4 },
  // 全力跑時手輕輕握著。
  loose: { index: [.62, .86, .42], middle: [.72, .94, .46], ring: [.8, .98, .48], pinky: [.86, .98, .5], thumb: [.3, .34, .26], spread: .1 },
  open: { index: [.02, .08, .05], middle: [.02, .08, .05], ring: [.04, .1, .06], pinky: [.05, .12, .08], thumb: [-.1, .02, .02], spread: 1 },
  grip: { index: [1.02, 1.12, .62], middle: [1.12, 1.2, .66], ring: [1.18, 1.22, .68], pinky: [1.22, 1.2, .66], thumb: [.42, .62, .5], spread: 0 },
  fist: { index: [1.3, 1.5, .8], middle: [1.36, 1.5, .8], ring: [1.4, 1.5, .8], pinky: [1.42, 1.46, .8], thumb: [.5, .8, .6], spread: 0 },
  // 四縫線握法：食指和中指壓在球上，拇指在下，無名指和小指收在旁邊。
  ball: { index: [.12, .53, .36], middle: [.12, .57, .38], ring: [.6, .96, .6], pinky: [.84, 1.04, .62], thumb: [.2, .12, .22], spread: .5 },
  victory: { index: [-.06, .04, .02], middle: [-.04, .04, .02], ring: [1.3, 1.5, .8], pinky: [1.36, 1.46, .8], thumb: [.6, .8, .5], spread: 1.6 },
  // 擊掌：手指張開，手掌立起來。
  five: { index: [0, .06, .03], middle: [0, .05, .03], ring: [.02, .07, .04], pinky: [.03, .09, .06], thumb: [-.12, 0, 0], spread: 1.1 },
}
// 手掌要比前臂直立多少。
const UPRIGHT = { victory: .88, five: .62 }

export class Rigging {
  // baked：權重已經離線算好，只需要骨頭的位置。
  constructor(fit, baked = false) {
    this.fit = fit
    const src = fit.body.bones, bind = this.bind = src.map(b => M().fromArray(b.inverse).invert())
    this.names = src.map(b => b.name)
    this.parent = src.map(b => b.parent)
    this.id = Object.fromEntries(this.names.map((n, i) => [n, i]))
    this.point = bind.map(m => V().setFromMatrixPosition(m))
    // 上臂、前臂、大腿各多一根「不跟著扭轉」的骨頭，轉手腕時皮膚才不會擰成麻花。
    this.extra = []
    for (const s of ['l', 'r']) for (const [bone, note] of [['upperarm', 'root'], ['lowerarm', 'end'], ['thigh', 'root']]) { this.id[`${bone}_${note}_${s}`] = this.names.length; this.names.push(`${bone}_${note}_${s}`); this.parent.push(this.id[`${bone}_${s}`]); this.extra.push([this.id[`${bone}_${s}`], this.names.length - 1, note, s]) ; bind.push(bind[this.id[`${bone}_${s}`]].clone()); this.point.push(this.point[this.id[`${bone}_${s}`]].clone()) }
    this.inverse = bind.map(m => m.clone().invert())
    if (!baked) this.#split()
    const P = n => this.point[this.id[n]]
    const hip = P('thigh_l').clone().add(P('thigh_r')).multiplyScalar(.5)
    this.pelvis = V(0, hip.y + .004, hip.z)
    this.limb = {}
    for (const [key, a, b, c] of [['arm', 'upperarm', 'lowerarm', 'hand'], ['leg', 'thigh', 'calf', 'foot']]) for (const s of ['l', 'r']) {
      const A = P(`${a}_${s}`), B = P(`${b}_${s}`), C = P(`${c}_${s}`), u = B.clone().sub(A), w = C.clone().sub(B), L = [u.length(), w.length()]
      u.normalize(); w.normalize()
      const roll = Q().setFromUnitVectors(DOWN, u), hinge = u.clone().cross(w).normalize()
      // 膝蓋和手肘的轉軸，換成「骨頭垂直向下」時的方向，沒彎曲時就用它。
      this.limb[key + s] = { A, B, C, u, w, L, roll, hinge, rest: hinge.clone().applyQuaternion(roll.clone().invert()), first: this.#frame(u, hinge), second: this.#frame(w, hinge) }
    }
    this.hand = {}
    for (const s of ['l', 'r']) {
      const W = P(`hand_${s}`), K = P(`middle_01_${s}`), f = K.clone().sub(W).normalize(), k = P(`index_01_${s}`).clone().sub(P(`pinky_01_${s}`)), n = f.clone().cross(k).normalize().multiplyScalar(s === 'l' ? 1 : -1)
      k.addScaledVector(f, -k.dot(f)).normalize()
      const reach = K.distanceTo(W)
      // 握棒時棒子靠在掌心前緣；放鬆時手掌中心在掌根和指根之間。
      this.hand[s] = { W, f, k, n, frame: Q().setFromRotationMatrix(basis.makeBasis(k, f, v1.crossVectors(k, f))), grip: f.clone().multiplyScalar(reach * .86).addScaledVector(n, .024), palm: f.clone().multiplyScalar(reach * .8).addScaledVector(n, .012), ball: f.clone().multiplyScalar(reach * 1.14).addScaledVector(n, .049) }
    }
    this.ankle = P('foot_l').y
  }
  #frame(dir, hinge) { return Q().setFromRotationMatrix(basis.makeBasis(hinge, dir, v1.crossVectors(hinge, dir))) }
  // 權重分給不扭轉的骨頭：上臂靠肩膀的一段、前臂靠手肘的一段。
  #split() {
    const { fit } = this, { count: n, joints: J0 } = fit.body, J = this.joints = Uint8Array.from(J0), W0 = Float32Array.from(fit.body.weights)
    // 權重加起來要剛好是 1，頂點才不會往原點縮。
    for (let i = 0; i < n * 4; i += 4) { const k = 255 / (W0[i] + W0[i + 1] + W0[i + 2] + W0[i + 3] || 1); for (let c = 0; c < 4; c++) W0[i + c] *= k }
    const W = this.weights = Float32Array.from(W0)
    for (const [from, to, note, s] of this.extra) for (let i = 0; i < n; i++) {
      let slot = -1
      for (let k = 0; k < 4; k++) if (J0[i * 4 + k] === from && W0[i * 4 + k] > 0) slot = k
      if (slot < 0 || (fit.at.side[i] > 0) !== (s === 'l')) continue
      const arm = this.names[from].includes('arm'), t = (arm ? fit.at.arm : fit.at.leg)[i], v = note === 'root' ? 1 - ease(t, .05, .8) : ease(t, 1.12, 1.9)
      if (v < .02 || t > 5) continue
      let free = -1, low = Infinity
      for (let k = 0; k < 4; k++) if (k !== slot && W[i * 4 + k] < low) { low = W[i * 4 + k]; free = k }
      const w = W[i * 4 + slot], lost = W[i * 4 + free]
      J[i * 4 + free] = to; W[i * 4 + free] = w * v; W[i * 4 + slot] = w * (1 - v) + lost
    }
    // 舉手時脖子旁邊的斜方肌跟著鎖骨，不跟著上臂；轉頭時只有脖子上半段跟著轉。
    this.#calm(J, W, (kind, s, y) => kind === 'upperarm' && y > .36 ? 1 - ease(s, .035, .115) : 0)
    this.#calm(J, W, (kind, s, y) => y < .4 ? 0 : kind === 'clavicle' ? 1 - ease(s, .012, .1) : kind === 'neck' ? ease(s, -.058, .002) : 0)
    fit.body.skin = { joints: J, weights: W }
    const J2 = Uint8Array.from(J), W2 = Float32Array.from(W)
    this.#calm(J2, W2, (kind, s, y) => kind === 'thigh' ? ease(y, -.03, .04) : 0)
    fit.body.garment = { joints: J2, weights: W2 }
  }
  // 脖子根部不跟著聳肩和轉頭擠成一團；布料的腰帶那一圈完全跟著骨盆。
  // take 回傳某種骨頭在這裡要拿掉多少。
  #calm(J, W, take) {
    const { fit, id, names } = this, { neck, y } = fit.at
    const kinds = names.map(v => v.match(/^(clavicle|neck|thigh|upperarm)/)?.[0]), heir = names.map((v, j) => ({ clavicle: id.spine_03, neck: id.spine_03, thigh: id.pelvis, upperarm: id['clavicle_' + v.at(-1)] })[kinds[j]])
    for (let i = 0; i < fit.body.count; i++) {
      if (fit.part[1][i] + fit.part[2][i] > .5) continue
      const lost = new Map()
      for (let k = i * 4; k < i * 4 + 4; k++) { const kind = kinds[J[k]], cut = kind && W[k] ? take(kind, neck[i], y[i]) * W[k] : 0; if (cut > 0) { W[k] -= cut; lost.set(heir[J[k]], (lost.get(heir[J[k]]) ?? 0) + cut) } }
      for (const [to, amount] of lost) {
        let slot = -1, low = i * 4
        for (let k = i * 4; k < i * 4 + 4; k++) { if (J[k] === to && W[k] > 0) slot = k; if (W[k] < W[low]) low = k }
        if (slot < 0) { slot = low; J[slot] = to }
        W[slot] += amount
      }
    }
  }
}

// 一個角色的骨架。solve(rig) 之後 bones 就是這一格的姿勢，座標以球員的 root 為準。
export class Pose {
  constructor(rigging) {
    this.rigging = rigging
    const n = rigging.names.length
    this.move = Array.from({ length: n }, M) // 每根骨頭相對綁定姿勢的位移
    this.bones = rigging.names.map(name => { const b = new T.Bone(); b.name = name; b.matrixAutoUpdate = false; return b })
    this.skeleton = new T.Skeleton(this.bones, rigging.inverse.map(m => m.clone()))
    // 位移已經算好了，直接交給顯示卡，不必再乘一次綁定姿勢。
    this.skeleton.update = () => { const { boneMatrices: out, boneTexture } = this.skeleton; for (let i = 0; i < n; i++) this.move[i].toArray(out, i * 16); if (boneTexture) boneTexture.needsUpdate = true }
    this.hands = { l: 'relaxed', r: 'relaxed' }
    this.curl = { l: null, r: null }
    this.lift = 0 // 鞋底厚度
    this.ball = false // 投球的那隻手有沒有握著球
    this.size = 1 // 身高比例
    this.palms = { l: M(), r: M() }
    this.joint = Object.fromEntries(['hip', 'knee', 'ankle', 'shoulder', 'elbow', 'wrist'].map(k => [k, { l: V(), r: V() }]))
  }
  at(name) { return this.move[this.rigging.id[name]] }
  // 換一副遊戲骨架。有的骨頭掛在別的骨頭底下（例如頭掛在軀幹），記下中間隔了誰，
  // 每一格換算成以球員 root 為準的位置和角度。
  mount(rig) {
    const slot = node => { const chain = []; for (let n = node?.parent; n && n !== rig.root; n = n.parent) chain.push(n); return { node, chain, position: V(), quaternion: Q(), scale: node?.scale } }
    this.rig = { root: rig.root, lengths: rig.lengths, hold: rig.hold, ground: rig.ground, stand: rig.stand, inward: rig.inward, hips: slot(rig.hips), torso: slot(rig.torso), head: slot(rig.head), sides: rig.sides.map(s => ({ s: s.s, rs: s.s, fore: slot(s.fore), shin: slot(s.shin), foot: slot(s.foot) })) }
    this.slots = [this.rig.hips, this.rig.torso, this.rig.head, ...this.rig.sides.flatMap(s => [s.fore, s.shin, s.foot])]
    this.curl = { l: null, r: null }
  }
  // 左打、左投時遊戲把整副骨架左右鏡射。人不能跟著鏡射（字會反過來），
  // 所以改成把姿勢鏡射、左右手腳互換，畫出來還是同一個人。
  #read() {
    this.mirror = this.rig.root.scale.x < 0
    for (const { node, chain, position, quaternion } of this.slots) {
      position.copy(node.position); quaternion.copy(node.quaternion)
      for (const p of chain) { position.multiply(v1.set(Math.abs(p.scale.x), p.scale.y, p.scale.z)).applyQuaternion(p.quaternion).add(p.position); quaternion.premultiply(p.quaternion) }
      if (this.size !== 1) position.divideScalar(this.size)
      if (this.mirror) { position.x *= -1; quaternion.y *= -1; quaternion.z *= -1 }
    }
    for (const side of this.rig.sides) side.s = this.mirror ? -side.rs : side.rs
    if (this.rig.ground) this.#step()
  }
  // 腳踩在比地面高的東西上（壘包）就墊高那隻腳，不會陷進去。
  #step() {
    const { root, ground, sides } = this.rig, c = Math.cos(root.rotation.y), n = Math.sin(root.rotation.y), k = root.scale.y * this.size, flip = this.mirror ? -1 : 1
    for (const { foot: { position: f } } of sides) {
      const x = f.x * flip * k, z = f.z * k, up = ground(root.position.x + x * c + z * n, root.position.z - x * n + z * c) / k - max(0, f.y - .083 / this.size)
      if (up > 0) f.y += up
    }
  }
  #held(s) {
    const q = this.rig.hold?.(this.mirror ? -s : s)
    return q ? (this.mirror ? HELD.set(q.x, -q.y, -q.z, q.w) : q) : null
  }
  // 把綁定姿勢的 point 搬到 to，方向轉成 turn。
  #set(name, point, to, turn) {
    const m = this.at(name)
    m.makeRotationFromQuaternion(turn)
    v1.copy(point).applyMatrix4(m)
    m.setPosition(to.x - v1.x, to.y - v1.y, to.z - v1.z)
    return m
  }
  solve(dt = 0) {
    this.#read()
    const { rigging: R, rig } = this, { id, point } = R, P = n => point[id[n]]
    const hq = rig.hips.quaternion, tq = rig.torso.quaternion, headQ = rig.head.quaternion
    this.#set('Root', P('Root'), v2.set(0, 0, 0), q1.identity())
    this.rise = this.#stand(rig, hq)
    // 跑步和撲倒時膝蓋本來就該彎著，遊戲骨架可以要求少墊一點。沒有給就照原本的。
    const upright = rig.stand?.() ?? 1
    if (upright < 1) this.rise = this.rise * upright + .012 * (1 - upright)
    this.#set('pelvis', R.pelvis, v2.copy(rig.hips.position).setY(rig.hips.position.y + this.rise), hq)
    let below = 'pelvis'
    for (const [name, k] of [['spine_01', .32], ['spine_02', .66], ['spine_03', 1]]) { this.#set(name, P(name), v2.copy(P(name)).applyMatrix4(this.at(below)), q1.slerpQuaternions(hq, tq, k)); below = name }
    this.#set('neck_01', P('neck_01'), v2.copy(P('neck_01')).applyMatrix4(this.at('spine_03')), q1.slerpQuaternions(tq, headQ, .42))
    this.#set('head', P('head'), v2.copy(P('head')).applyMatrix4(this.at('neck_01')), headQ)
    for (const side of rig.sides) this.#arm(rig, side, side.s > 0 ? 'l' : 'r', tq, dt)
    for (const side of rig.sides) this.#leg(rig, side, side.s > 0 ? 'l' : 'r', hq)
  }
  // 遊戲骨架站著時膝蓋一直是彎的，而且腿長和真人不同。這裡算出骨盆要抬多高，
  // 讓撐著身體的那條腿像真人一樣接近打直；蹲得越低越照原本的高度。
  #stand(rig, hq) {
    const { rigging: R } = this, L = rig.lengths, full = (L.thigh + L.shin) / this.size
    let want = -9, most = 9
    for (const side of rig.sides) {
      const s = side.s > 0 ? 'l' : 'r', limb = R.limb['leg' + s], real = limb.L[0] + limb.L[1]
      const a = v1.copy(limb.A).sub(R.pelvis).applyQuaternion(hq).add(rig.hips.position), b = v2.set(0, R.ankle - .083 + this.lift, 0).applyQuaternion(side.foot.quaternion).add(side.foot.position)
      const flat = (a.x - b.x) ** 2 + (a.z - b.z) ** 2, drop = a.y - b.y, e = min(1, v3.subVectors(a, b).length() / full)
      const goal = (e + (1 - e) * .84 * ease(e, .76, .95)) * real, climb = length => sqrt(max(.0004, length * length - flat)) - drop
      want = max(want, climb(goal)); most = min(most, climb(real * .9985))
    }
    return clamp(min(want, most), -.12, .12)
  }
  // 手構不到的時候，手臂最多可以拉長一點，握棒的手才不會離開球棒。
  #stretch(name, dir, k) { if (k > 1.0005) { const m = this.at(name), p = this.rigging.point[this.rigging.id[name]], { x, y, z } = dir, j = k - 1; m2.set(1 + j * x * x, j * x * y, j * x * z, 0, j * x * y, 1 + j * y * y, j * y * z, 0, j * x * z, j * y * z, 1 + j * z * z, 0, 0, 0, 0, 1); m1.makeTranslation(p.x, p.y, p.z).multiply(m2).multiply(M2.makeTranslation(-p.x, -p.y, -p.z)); m.multiply(m1) } }
  // 兩段骨頭：從 from 伸到 to，關節偏向 hint 那一側。回傳關節位置。
  #bend(limb, from, to, hint, out, give = 1) {
    const axis = v3.subVectors(to, from), far = axis.length(), k = this.long = clamp(far / ((limb.L[0] + limb.L[1]) * .992), 1, give), a = limb.L[0] * k, b = limb.L[1] * k, d = clamp(far, abs2(a - b) + .01, a + b - .0015)
    axis.normalize()
    const along = (a * a - b * b + d * d) / (2 * d), high = sqrt(max(0, a * a - along * along)), side = v4.subVectors(hint, from)
    side.addScaledVector(axis, -side.dot(axis))
    if (side.lengthSq() < 1e-7) side.set(0, 0, -1).addScaledVector(axis, axis.z)
    side.normalize()
    out.copy(from).addScaledVector(axis, along).addScaledVector(side, high)
    to.copy(from).addScaledVector(axis, d)
  }
  // 沿著骨頭的方向和轉軸決定旋轉。
  #turn(limb, frame, dir, hinge, out) {
    v5.copy(hinge).addScaledVector(dir, -hinge.dot(dir)).normalize()
    return out.setFromRotationMatrix(basis.makeBasis(v5, dir, v1.crossVectors(v5, dir))).multiply(q3.copy(frame).invert())
  }
  #arm(rig, side, s, tq, dt) {
    const { rigging: R } = this, { id, point } = R, limb = R.limb['arm' + s], hand = R.hand[s], sign = side.s, L = rig.lengths, J = this.joint
    // 遊戲給的手掌位置和手肘方向。
    const palm = V2.copy(DOWN).multiplyScalar(L.fore * Math.abs(side.fore.scale.y) / this.size).applyQuaternion(side.fore.quaternion).add(side.fore.position)
    // 鎖骨：手往上舉肩膀跟著聳，往前伸肩膀跟著出去。
    const clav = 'clavicle_' + s, spine = this.at('spine_03'), pivot = v2.copy(point[id[clav]]).applyMatrix4(spine)
    const S0 = v3.copy(limb.A).applyMatrix4(spine), aim = v4.subVectors(palm, S0).normalize().applyQuaternion(q1.copy(tq).invert())
    const shrug = ease(aim.y, -.35, .95) * .5, forward = clamp(aim.z, -.6, 1) * .3 * (1 - .4 * max(0, -aim.y))
    q2.setFromAxisAngle(AZ, sign * shrug).premultiply(q3.setFromAxisAngle(AY, -sign * forward))
    this.#set(clav, point[id[clav]], pivot, q1.copy(tq).multiply(q2))
    const shoulder = J.shoulder[s].copy(limb.A).applyMatrix4(this.at(clav))
    // 手掌朝向：握棒時對齊棒子，其他時候順著前臂。
    const stick = this.#held(sign), ball = this.ball && !stick && side.rs < 0, k = K1, f = K2
    if (stick) {
      // 球棒斜斜地躺在手指上，手掌可以朝前臂的方向偏一點，手腕才不會折成直角。
      k.copy(AY).applyQuaternion(stick); f.subVectors(palm, side.fore.position).normalize()
      const lean = clamp(Math.asin(clamp(f.dot(k), -1, 1)), -.46, .46)
      f.addScaledVector(k, -f.dot(k)).normalize()
      v5.copy(f).multiplyScalar(Math.cos(lean)).addScaledVector(k, Math.sin(lean)); k.multiplyScalar(Math.cos(lean)).addScaledVector(f, -Math.sin(lean)); f.copy(v5)
    }
    else {
      // 手垂下時掌心朝身體，往前伸時微微朝下，舉高時朝前方。
      f.copy(DOWN).applyQuaternion(side.fore.quaternion)
      const upright = UPRIGHT[this.hands[s]] // 比 YA 和擊掌時手掌直立
      if (upright) f.lerp(v5.set(sign * -.12, 1, .12).applyQuaternion(tq), upright).normalize()
      const w = v5.copy(f).applyQuaternion(q3.copy(tq).invert()), down = max(0, -w.y), up = max(0, w.y), ahead = max(0, w.z)
      const palmward = v2.set(-sign * (down + .45 * ahead + .25 * up), -.8 * ahead * (1 - up), 1.2 * up + .001)
      // 跑步擺臂時掌心朝內，大拇指在上面。
      const inward = rig.inward?.() ?? 0
      if (inward) palmward.lerp(v1.set(-sign, -.18, .04), inward)
      palmward.applyQuaternion(tq)
      palmward.addScaledVector(f, -palmward.dot(f)).normalize().multiplyScalar(-sign)
      k.crossVectors(f, palmward).normalize()
    }
    const turn = Q1.setFromRotationMatrix(basis.makeBasis(k, f, v1.crossVectors(k, f))).multiply(q3.copy(hand.frame).invert())
    const wrist = J.wrist[s].copy(palm).sub(v1.copy(stick ? hand.grip : ball ? hand.ball : hand.palm).applyQuaternion(turn))
    const elbow = J.elbow[s]
    this.#bend(limb, shoulder, wrist, v5.copy(side.fore.position).setY(side.fore.position.y + this.rise), elbow, stick ? 1.14 : 1.04)
    const { long } = this
    const u = U1.subVectors(elbow, shoulder).normalize(), w = U2.subVectors(wrist, elbow).normalize()
    // 沒扭轉時的上臂方向；手肘彎了就讓肘尖對準彎曲的平面。
    q1.copy(tq).invert()
    const still = Q2.copy(tq).multiply(q2.setFromUnitVectors(DOWN, v1.copy(u).applyQuaternion(q1))), hinge = U3.copy(limb.rest).applyQuaternion(still), bent = v2.crossVectors(u, w), amount = ease(bent.length(), .08, .42)
    if (amount > 0) { bent.normalize(); if (bent.dot(hinge) < -.2) bent.negate(); hinge.lerp(bent, amount).normalize() }
    this.#turn(limb, limb.first, u, hinge, q2)
    this.#set('upperarm_' + s, limb.A, shoulder, q2)
    this.#stretch('upperarm_' + s, limb.u, long)
    // 肩膀那一段只轉四分之一。
    q3.copy(still).multiply(q1.copy(limb.roll).invert())
    this.#set('upperarm_root_' + s, limb.A, shoulder, Q3.copy(q3).slerp(q2, .25))
    this.#stretch('upperarm_root_' + s, limb.u, long)
    this.#turn(limb, limb.second, w, hinge, q2)
    this.#set('lowerarm_' + s, limb.B, elbow, q2)
    this.#stretch('lowerarm_' + s, limb.w, long)
    // 前臂末端跟著手掌轉六成。
    const twist = q1.copy(turn).multiply(q3.copy(q2).invert()), dot = twist.x * w.x + twist.y * w.y + twist.z * w.z, angle = 2 * Math.atan2(dot, twist.w)
    this.#set('lowerarm_end_' + s, limb.B, elbow, Q3.setFromAxisAngle(w, Math.atan2(Math.sin(angle), Math.cos(angle)) * .6).multiply(q2))
    this.#stretch('lowerarm_end_' + s, limb.w, long)
    this.#set('hand_' + s, limb.C, wrist, turn)
    this.palms[s].copy(this.at('hand_' + s))
    this.#fingers(s, stick ? 'grip' : ball ? 'ball' : this.hands[s], dt)
  }
  #fingers(s, name, dt) {
    const { rigging: R } = this, { id, bind, inverse } = R, target = HANDS[name] ?? HANDS.relaxed
    let now = this.curl[s]
    if (!now) now = this.curl[s] = JSON.parse(JSON.stringify(target))
    const k = dt > 0 ? 1 - Math.exp(-dt * 14) : 1
    const root = M1.multiplyMatrices(this.at('hand_' + s), bind[id['hand_' + s]])
    for (const finger of ['thumb', ...FINGERS]) {
      let parent = root, from = id['hand_' + s]
      for (let j = 0; j < 3; j++) {
        now[finger][j] += (target[finger][j] - now[finger][j]) * k
        const me = id[`${finger}_0${j + 1}_${s}`], local = m1.multiplyMatrices(inverse[from], bind[me])
        q1.setFromAxisAngle(AX, now[finger][j])
        if (finger === 'thumb' && !j) q1.multiply(q2.setFromAxisAngle(AZ, (s === 'l' ? -1 : 1) * now.thumb[0] * .9))
        const world = this.bones[me].userData.world ??= M()
        world.multiplyMatrices(parent, local).multiply(m2.makeRotationFromQuaternion(q1))
        this.move[me].multiplyMatrices(world, inverse[me])
        parent = world; from = me
      }
    }
  }
  #leg(rig, side, s, hq) {
    const { rigging: R } = this, { id, point } = R, limb = R.limb['leg' + s], J = this.joint, foot = side.foot
    const hip = J.hip[s].copy(limb.A).applyMatrix4(this.at('pelvis'))
    const ankle = J.ankle[s].set(0, R.ankle - .083 + this.lift, 0).applyQuaternion(foot.quaternion).add(foot.position), goal = V2.copy(ankle)
    const knee = J.knee[s]
    this.#bend(limb, hip, goal, v5.copy(side.shin.position).setY(side.shin.position.y + this.rise * .5), knee, 1.04)
    const { long } = this
    const u = U1.subVectors(knee, hip).normalize(), w = U2.subVectors(goal, knee).normalize()
    q1.copy(hq).invert()
    const still = Q2.copy(hq).multiply(q2.setFromUnitVectors(DOWN, v1.copy(u).applyQuaternion(q1))), hinge = U3.copy(limb.rest).applyQuaternion(still), bent = v2.crossVectors(u, w), amount = ease(bent.length(), .05, .3)
    if (amount > 0) { bent.normalize(); if (bent.dot(hinge) < 0) bent.negate(); hinge.lerp(bent, amount).normalize() }
    this.#turn(limb, limb.first, u, hinge, q2)
    this.#set('thigh_' + s, limb.A, hip, q2)
    this.#stretch('thigh_' + s, limb.u, long)
    this.#set('thigh_root_' + s, limb.A, hip, Q3.copy(still).multiply(q1.copy(limb.roll).invert()).slerp(q2, .3))
    this.#stretch('thigh_root_' + s, limb.u, long)
    this.#turn(limb, limb.second, w, hinge, q2)
    this.#set('calf_' + s, limb.B, knee, q2)
    this.#stretch('calf_' + s, limb.w, long)
    this.#set('foot_' + s, limb.C, ankle, foot.quaternion)
    // 腳跟抬起時腳趾留在地上。
    const pitch = Math.asin(clamp(v1.set(0, 0, 1).applyQuaternion(foot.quaternion).y, -1, 1)), bend = clamp(-pitch, 0, .75) * ease(.2 - (ankle.y - .16), 0, .16)
    q2.copy(foot.quaternion).multiply(q1.setFromAxisAngle(AX, -bend))
    const ball = point[id['ball_' + s]]
    this.#set('ball_' + s, ball, v2.copy(ball).applyMatrix4(this.at('foot_' + s)), q2)
  }
  // 綁定姿勢上的一點搬到現在的姿勢（布料邊緣用）。
  carry(x, y, z, joints, weights, out, n = 4) {
    let X = 0, Y = 0, Z = 0
    for (let k = 0; k < n; k++) { const w = weights[k]; if (!w) continue; const e = this.move[joints[k]].elements; X += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]) }
    out[0] = X; out[1] = Y; out[2] = Z
    return out
  }
}
const abs2 = Math.abs, V2 = V(), K1 = V(), K2 = V(), U1 = V(), U2 = V(), U3 = V(), Q1 = Q(), Q2 = Q(), Q3 = Q(), M1 = M(), M2 = M(), HELD = Q()
