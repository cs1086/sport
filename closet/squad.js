// 電腦球員：四隊共用一副真人模型（scripts/human/squad.mjs 烘焙），穿自己球隊的制服，
// 臉是每個人自己的照片。和玩家的角色用同一套骨架、布料和皮膚。
import * as T from 'three'
import { file, texture, creases, skinMaterial } from './human.js?v=8'
import { unpack } from './unpack.js?v=8'
import { loadFace, wearFace } from './face.js?v=8'
import { clubCloth, printCloth, stage, clamp } from './cloth3d.js?v=8'
import { lettering } from './wear3d.js?v=8'
import { BONE } from './body3d.js?v=8'
import { Rigging, Pose } from './pose.js?v=8'

const IDENTITY = new T.Matrix4()
let data = null, waiting = null
const attribute = (list, size, normalized = false) => new T.BufferAttribute(list, size, normalized)

// ---------- 讀取 ----------

function read(raw) {
  const place = p => ({ position: unpack(p.position), swell: unpack(p.bulk) })
  const wrap = p => ({ normal: attribute(unpack(p.normal), 3, true), skinIndex: attribute(unpack(p.joints), 4), skinWeight: attribute(unpack(p.weights), 4, true) })
  // 每隊的顏色：色塊乘上明暗。
  const paint = (p, club) => { const slot = unpack(p.slot), shade = unpack(p.shade), out = new Float32Array(slot.length * 3); for (let i = 0; i < slot.length; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = p.table[slot[i]][club * 3 + c] * shade[i] / 255; return attribute(out, 3) }
  const { skin } = raw, scalp = unpack(skin.facial), facial = new Float32Array(skin.count * 4)
  for (let i = 0; i < skin.count; i++) { facial[i * 4] = scalp[i * 3] / 255; facial[i * 4 + 1] = scalp[i * 3 + 2] / 255; facial[i * 4 + 2] = scalp[i * 3 + 1] / 255 }
  return {
    raw, swell: raw.swell, rigging: new Rigging({ body: { bones: raw.bones } }, true),
    ...Object.fromEntries(Object.entries(raw.kits).map(([name, kit]) => [name, { ...place(kit), shared: { ...wrap(kit), fold: attribute(unpack(kit.fold), 3) }, sets: Object.fromEntries(Object.entries(kit.sets).map(([k, l]) => [k, l.map(unpack)])), paint: c => paint(kit, c) }])),
    skin: { ...place(skin), shared: { ...wrap(skin), uv: attribute(unpack(skin.uv), 2), tint: attribute(Float32Array.from(unpack(skin.tint), v => v / 255 * 1.4), 3), facial: attribute(facial, 4), tuck: attribute(unpack(skin.tuck), 1, true) }, levels: skin.levels.map(l => l.map(unpack)) },
    prints: raw.prints.map(p => ({ back: p.back, ...place(p), shared: { ...wrap(p), fold: attribute(unpack(p.fold), 3) }, uv: unpack(p.uv), index: unpack(p.index) })),
    gears: Object.fromEntries(Object.entries(raw.gears).map(([name, g]) => [name, { shared: { position: attribute(unpack(g.position), 3), normal: attribute(unpack(g.normal), 3, true), fold: attribute(unpack(g.fold), 3) }, levels: g.levels.map(unpack), paint: c => paint(g, c), made: new Map() }])),
    shapes: new Map(), made: new Map(),
  }
}
export function prepareSquad() {
  return waiting ??= Promise.all([file('squad.json'), texture('skin.webp').ready, texture('skin-n.webp', { srgb: false }).ready, creases(stage)]).then(([raw]) => { data = read(raw); return true }).catch(error => { waiting = null; throw error })
}
export const squadReady = () => !!data

// ---------- 共用的網格 ----------

// 體型相同的人共用頂點；同一隊、同一種裝備、同樣遠近的人連整個網格都共用。
function positions(part, build) {
  const key = part + ':' + build
  if (!data.shapes.has(key)) { const { position: P, swell } = data.prints[part] ?? data[part], k = build * data.swell / 127; data.shapes.set(key, attribute(build ? P.map((v, i) => v + swell[i] * k) : P, 3)) }
  return data.shapes.get(key)
}
const join = lists => { const out = new Uint16Array(lists.reduce((n, l) => n + l.length, 0)); let at = 0; for (const l of lists) { out.set(l, at); at += l.length } return out }
const cached = (key, make) => { if (!data.made.has(key)) data.made.set(key, make()); return data.made.get(key) }
const solid = (shared, position, index, extra) => { const g = new T.BufferGeometry(); g.setAttribute('position', position); for (const [k, a] of Object.entries({ ...shared, ...extra })) g.setAttribute(k, a); g.setIndex(index); g.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.7); g.userData.shared = true; return g }
const kitGeometry = (kit, club, build, state, level) => cached([kit, club, build, state, level].join(), () => { const k = data[kit]; return solid(k.shared, positions(kit, build), cached(kit + state + level, () => attribute(join([k.sets.main[level], k.sets[state]?.[level] ?? []]), 1)), { color: cached('color' + kit + club, () => k.paint(club)) }) })
// gloved：0 兩手都露出來，1 左手在手套裡，2 右手在手套裡。
const skinGeometry = (build, gloved, level) => cached(['skin', build, gloved, level].join(), () => solid(data.skin.shared, positions('skin', build), cached('skin' + gloved + level, () => attribute(join(data.skin.levels[level].filter((_, k) => !k || k !== gloved)), 1))))
const gearGeometry = (name, club, level) => cached(['gear', name, club, level].join(), () => { const g = data.gears[name]; return solid(g.shared, g.shared.position, attribute(g.levels[level], 1), { color: cached('paint' + name + club, () => g.paint(club)) }) })

// ---------- 背號 ----------

// 一隊一張圖：上排是胸前隊名，下面每個人一格姓名和背號。
const SHEET = 1024, CELL = 256, spots = Array.from({ length: 12 }, (_, i) => [i % 4 * CELL, CELL + Math.floor(i / 4) * CELL]), boards = new Map()
class Board {
  constructor(style) {
    this.style = style
    this.canvas = typeof document === 'undefined' ? null : document.createElement('canvas')
    if (this.canvas) this.canvas.width = this.canvas.height = SHEET
    this.map = this.canvas ? new T.CanvasTexture(this.canvas) : new T.Texture()
    this.map.colorSpace = T.SRGBColorSpace
    this.map.anisotropy = 8
    this.material = printCloth(this.map)
    this.taken = 0
    const { fill, line } = style
    this.#draw([0, 0, 512, 256], lettering(style.name, { fill, line, swash: true, size: .5 }))
  }
  #draw([x, y, w, h], paint) { if (!this.canvas) return; const c = this.canvas.getContext('2d'); c.save(); c.clearRect(x, y, w, h); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); paint(c, w, h); c.restore(); this.map.needsUpdate = true }
  seat() { return this.taken++ % spots.length }
  write(seat, number, name) {
    const { fill, line } = this.style, [x, y] = spots[seat]
    this.#draw([x, y, 256, 64], lettering(name, { fill, line, italic: false, size: .62 }))
    this.#draw([x + 32, y + 64, 192, 192], lettering(String(number), { fill, line, italic: false, size: .86 }))
  }
}
const board = style => { if (!boards.has(style.name)) boards.set(style.name, new Board(style)); return boards.get(style.name) }

// 三塊印花併成一片，座標改到共用的圖上。
function inscribe({ style, number, name, body, skinned }) {
  const sheet = board(style), seat = sheet.seat(), [cx, cy] = spots[seat], cells = [[0, 0, 512, 256], [cx, cy, 256, 64], [cx + 32, cy + 64, 192, 192]], P = data.prints
  const counts = P.map(p => p.uv.length / 2), total = counts.reduce((a, b) => a + b, 0), uv = new Float32Array(total * 2), front = [], back = []
  let at = 0, printed = ''
  P.forEach((p, k) => {
    const [x, y, w, h] = cells[k]
    for (let i = 0; i < counts[k]; i++) { uv[(at + i) * 2] = (x + p.uv[i * 2] * w) / SHEET; uv[(at + i) * 2 + 1] = 1 - (y + (1 - p.uv[i * 2 + 1]) * h) / SHEET }
    const first = at; (p.back ? back : front).push(...Array.from(p.index, v => v + first)); at += counts[k]
  })
  const merge = (key, size, Type, list, normalized) => cached('print' + key, () => { const out = new Type(total * size); let to = 0; for (const a of list) { out.set(a, to); to += a.length } return attribute(out, size, normalized) })
  const shared = {
    normal: merge('normal', 3, Int8Array, P.map(p => p.shared.normal.array), true), skinIndex: merge('skinIndex', 4, Uint8Array, P.map(p => p.shared.skinIndex.array), false),
    skinWeight: merge('skinWeight', 4, Uint8Array, P.map(p => p.shared.skinWeight.array), true), fold: merge('fold', 3, Float32Array, P.map(p => p.shared.fold.array), false),
    color: merge('color', 3, Float32Array, [new Float32Array(total * 3).fill(1)], false), uv: attribute(uv, 2),
  }
  const where = merge('position' + body, 3, Float32Array, P.map((_, k) => positions(k, body).array), false), labels = [[...front, ...back], back].map(list => solid(shared, where, list))
  const mesh = skinned(sheet.material, 'print')
  mesh.castShadow = false
  const write = (n, title) => { const tag = n + ':' + title; if (tag !== printed) { printed = tag; sheet.write(seat, n, title) } }
  write(number, name)
  return { write, show(chest, visible) { mesh.geometry = labels[chest ? 0 : 1]; mesh.visible = visible }, dispose() { for (const g of labels) g.dispose() } }
}

// ---------- 球員 ----------

// club 是第幾隊，style 是印在球衣上的 { name, fill, line }；face 是照片和五官位置；
// build 是體型（-1 精瘦到 1 壯碩），height 是身高比例，mitt 是手套款式。
// portrait 是這位球員自己的臉（human/face 裡的檔名），載好以前先用照片；coming 在換好時完成，之後是 null。
// kit 是 club（球員）或 crew（裁判，沒有背號、手套和球棒）。
export function createAthlete({ kit: worn = 'club', club = 0, style, number, name, face, portrait, build = 0, height = 1, mitt = 'mitt' }) {
  const { rigging, raw } = data, pose = new Pose(rigging), root = new T.Group(), body = Math.round(clamp(build, -1, 1) * 4) / 4
  root.name = 'athlete'
  pose.size = height
  root.scale.setScalar(height)
  const skinned = (material, title) => { const m = new T.SkinnedMesh(kitGeometry(worn, club, body, 'field', 2), material); m.name = title; m.bindMode = T.DetachedBindMode; m.bind(pose.skeleton, IDENTITY); m.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.7); m.castShadow = m.receiveShadow = true; root.add(m); return m }
  const complexion = skinMaterial({ g: 'm' }, { ...face, marks: raw.marks, at: raw.eye })
  const kit = skinned(clubCloth(), 'kit'), skin = skinned(complexion, 'skin')
  const lettered = worn === 'club' ? inscribe({ style, number, name, body, skinned }) : null
  const held = worn === 'club' ? { mitt: new T.Mesh(gearGeometry(mitt, club, 1), clubCloth()), bat: new T.Mesh(gearGeometry('bat', club, 1), clubCloth()) } : {}
  for (const [k, m] of Object.entries(held)) { m.name = k; m.castShadow = m.receiveShadow = true }
  let rig = null, head = null, gone = false, still = false, level = 1, hat = 'field', guarded = false
  const refresh = () => {
    const state = guarded ? 'guard' : hat
    kit.geometry = kitGeometry(worn, club, body, state, level)
    lettered?.show(!guarded, level < 2)
    if (held.mitt) { held.mitt.geometry = gearGeometry(mitt, club, level); held.bat.geometry = gearGeometry('bat', club, level) }
  }
  refresh()
  let coming = portrait ? loadFace(portrait).then(own => { if (gone) return; head = wearFace(own, { root, pose, skin, full: skinGeometry(0, 0, 0), body, hair: face.hair, seed: number || 1 }) }).catch(() => {}).finally(() => { coming = null }) : null
  return {
    get head() { return head },
    get coming() { return coming },
    root, pose, items: [], trail: null,
    each(fn) { root.traverse(fn); Object.values(held).forEach(fn) },
    mount(next) {
      rig = next
      rig.lengths = { ...BONE, ...rig.lengths }
      pose.mount(rig)
      rig.root.add(root)
      if (held.bat) { rig.bat.add(held.bat); rig.mitt.add(held.mitt) }
    },
    // 頭在畫面上有幾個像素高，決定要用多細的模型。
    detail(size) { const next = size > 42 ? 0 : size > 13 ? 1 : 2; if (next !== level) { level = next; refresh() } },
    helmet(on) { const next = on ? 'bat' : 'field'; if (next !== hat) { hat = next; refresh() } },
    guard(on) { if (on !== guarded) { guarded = on; refresh() } },
    ball(on) { pose.ball = !!on },
    hands(left, right = left) { pose.hands.l = left; pose.hands.r = right },
    // 拍靜態照片時用 still：張開眼睛看前方。
    mood(name) { still = name === 'still' },
    glow() {},
    label(nextNumber, nextName) { lettered?.write(nextNumber, nextName) },
    update(time, dt, { visible = true } = {}) {
      if (!rig || !visible) return
      pose.solve(dt)
      const flip = pose.mirror ? -1 : 1
      root.scale.x = flip * height
      skin.geometry = skinGeometry(body, rig.mitt?.visible ? flip > 0 ? 1 : 2 : 0, level)
      head?.update(time, dt, level, still)
    },
    dispose() { gone = true; head?.dispose(); root.removeFromParent(); for (const m of Object.values(held)) m.removeFromParent(); lettered?.dispose(); complexion.dispose(); pose.skeleton.dispose(); rig = null },
  }
}
