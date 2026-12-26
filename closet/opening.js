// 開賽前的上場亮相：籃球、足球、排球共用。紙娃娃先掛在這副走路骨架上走進場，
// 亮相結束後再換回比賽用的骨架。
import * as T from 'three'
import { BONE } from './body3d.js?v=8'
import { shot, lift } from './entrance.js?v=8'

const { sin, cos, PI, min, max, sqrt } = Math
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => max(a, min(b, x))
const ease = (x, a = 0, b = 1) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const STRIDE = 1.2, SPEED = 1.42, BRAKE = .55
const DOWN = V(0, -1, 0), UP = V(0, 1, 0), axis = V(), bend = V(), joint = V(), segment = V(), start = V(), end = V(), pole = V(), hold = V()

function aim(bone, from, to, length) {
  segment.subVectors(to, from)
  bone.position.copy(from)
  bone.scale.y = segment.length() / length
  bone.quaternion.setFromUnitVectors(DOWN, segment.normalize())
}
function chain(first, second, from, to, hint, a, b) {
  axis.subVectors(to, from)
  const reach = min(axis.length(), a + b - .002)
  axis.normalize()
  to.copy(from).addScaledVector(axis, reach)
  bend.copy(hint).addScaledVector(axis, -hint.dot(axis)).normalize()
  const along = (a * a - b * b + reach * reach) / (2 * reach)
  joint.copy(from).addScaledVector(axis, along).addScaledVector(bend, sqrt(max(0, a * a - along * along)))
  aim(first, from, joint, a)
  aim(second, joint, to, b)
}

// 一副站姿自然的骨架：走路、停步、亮相。
export function createWalker(world, female) {
  const root = new T.Group(), make = (parent = root) => { const bone = new T.Group(); parent.add(bone); return bone }
  const hips = make(), torso = make(), head = make(torso), width = BONE.shoulder[female ? 'f' : 'm']
  const sides = [-1, 1].map(s => ({ s, upper: make(), fore: make(), thigh: make(), shin: make(), foot: make() })), bat = make(), mitt = make()
  root.name = 'walker'
  world.add(root)
  function pose({ x, y = 0, z, yaw = 0, step = 0, walk = 1, show = 0, flair = 0, time = 0, glance = 0, carry = null }) {
    bat.userData.held = !!carry?.bat
    const beat = sin(step), up = ease(show, .04, .32) * (1 - ease(show, .86, 1)), breath = sin(2.6 * time), idle = 1 - walk, flare = carry?.flare ?? 0, puffy = ease(flare, .24, .4)
    root.position.set(x, y, z)
    root.rotation.y = yaw
    const hop = flair === 1 ? .07 * Math.abs(sin(show * 11)) * up : 0, height = .921 + walk * .013 * cos(2 * step) + .004 * breath * idle + hop
    const lean = .03 + .02 * walk - (flair === 2 ? .07 * up : 0), turn = .12 * walk * beat - (flair === 0 ? .16 * up : 0), tilt = .03 * walk * beat + (flair === 3 ? .1 * up : 0)
    hips.position.set(walk * .017 * beat + (flair === 3 ? .03 * up : 0), height, 0)
    hips.rotation.set(lean * .4, -.11 * walk * beat, tilt * -.5, 'YXZ')
    torso.position.copy(hips.position)
    torso.rotation.set(lean, turn, tilt, 'YXZ')
    head.position.set(0, BONE.head, .02)
    head.rotation.set(-lean - .05 - .05 * up, glance - turn * .8, -tilt * .6 + (flair === 3 ? .12 * up : 0), 'YXZ')
    for (const { s, upper, fore, thigh, shin, foot } of sides) {
      start.set(s * width, .49, 0).applyQuaternion(torso.quaternion).add(torso.position)
      // 手垂在身體兩側；穿蓬裙時往外放，不插進裙子裡。
      end.set(s * max(.275 - .035 * walk, flare + .085) + hips.position.x, height - .115 + .05 * walk * max(0, -s * beat), .045 - .235 * walk * s * beat)
      pole.set(s * .5, -.6, -.85)
      if (flair === 0 && s < 0) end.lerp(hold.set(-.4 + .085 * sin(show * 30), height + .98, .17), up) // 揮手
      if (flair === 1) end.lerp(hold.set(s * .43, height + 1.12, .07), up)                              // 雙手高舉
      if (flair === 2) { end.lerp(hold.set(s * .215, height + .07 + .07 * puffy, .075), up); pole.lerp(hold.set(s, .05, -.35), up) } // 叉腰
      if (flair === 3) end.lerp(s < 0 ? hold.set(-.235, height + .7, .2) : hold.set(.225, height + .06 + .08 * puffy, .07), up)        // 眨眼比 YA
      if (flair === 3 && s > 0) pole.lerp(hold.set(s, .05, -.35), up)
      // 商城試穿：球棒豎在右肩前面，離手臂、頭髮和帽簷都有一段距離，頭越大的拿得越開；左手戴手套收在腰前。
      if (carry?.bat && s < 0) {
        const wide = ease(carry.girth ?? 0, .045, .13)
        end.set(-.285 - .04 * wide, height + .14, .305)
        pole.set(-.8, -.6, -.5)
        bat.quaternion.setFromUnitVectors(UP, segment.set(-.03 - .2 * wide, .95, -.235 + .08 * wide).normalize())
      }
      if (carry?.mitt && s > 0) { end.set(clamp(flare + .07, .285, .43), height + .06 + .08 * puffy, .17); pole.set(.75, -.6, -.5); mitt.position.copy(end); mitt.rotation.set(.05, .34, -.5) }
      chain(upper, fore, start, end, pole, BONE.upper, BONE.fore)
      if (carry?.bat && s < 0) bat.position.copy(end)
      const at = ((step / (2 * PI) + (s > 0 ? 0 : .5)) % 1 + 1) % 1, planted = at < .6, u = planted ? at / .6 : (at - .6) / .4
      const heel = planted ? ease(u, .62, 1) : 1 - ease(u, .1, .75), strike = planted ? 1 - ease(u, 0, .16) : ease(u, .7, 1)
      const wide = .092 + .05 * idle + (flair === 2 ? .05 * up : 0)
      end.set(s * lerp(wide, .088, walk), .083 + hop + walk * (planted ? .085 * heel : .085 * heel + .05 * sin(PI * u)), walk * (planted ? .3 - .72 * u : -.42 + .72 * u * u * (3 - 2 * u)))
      foot.position.copy(end)
      foot.rotation.set((.72 * heel - .26 * strike) * walk, s * .13, 0, 'YXZ')
      start.set(s * BONE.hip, -.004, 0).applyQuaternion(hips.quaternion).add(hips.position)
      chain(thigh, shin, start, end, pole.set(s * .16, 0, 1), BONE.thigh, BONE.shin)
      if (!walk) foot.position.copy(end)
    }
  }
  return { rig: { root, world, torso, hips, head, sides, bat, mitt, hold: s => s < 0 && bat.userData.held ? bat.quaternion : null, shoulder: width, fit: { head: [1.07, 1.07, 1.07], headAt: [0, -.014, 0] } }, pose, dispose() { root.removeFromParent() } }
}

// 球場的主燈照顧整座球場，陰影攤到一個人身上會粗糙。亮相時把同一盞燈移到
// 人物前側、陰影範圍縮到身邊，結束後原樣放回去；不增減燈光，材質不用重編。
const KEY = V(-.52, .74, .6).normalize()
function spotlight(scene) {
  let saved = null
  const lamp = () => { let found = null; scene.traverse(o => { if (!found && o.isDirectionalLight && o.castShadow) found = o }); return found }
  return {
    on(x, y, z, reach) {
      const light = saved?.light ?? lamp()
      if (!light) return
      const { shadow } = light, view = shadow.camera
      if (!saved) saved = { light, position: light.position.clone(), target: light.target.position.clone(), power: light.intensity, bias: shadow.bias, normalBias: shadow.normalBias, left: view.left, right: view.right, top: view.top, bottom: view.bottom, near: view.near, far: view.far }
      const far = saved.position.distanceTo(saved.target)
      light.target.position.set(x, y + .9, z)
      light.position.copy(KEY).multiplyScalar(far).add(light.target.position)
      light.intensity = saved.power * 1.12
      shadow.bias = -.0004
      shadow.normalBias = .012
      if (view.right !== reach) { Object.assign(view, { left: -reach, right: reach, top: reach, bottom: -reach, near: max(.1, far - 9), far: far + 9 }); view.updateProjectionMatrix() }
      light.updateMatrixWorld()
      light.target.updateMatrixWorld()
    },
    off() {
      if (!saved) return
      const { light, position, target, power, bias, normalBias, ...view } = saved
      light.position.copy(position)
      light.target.position.copy(target)
      light.intensity = power
      Object.assign(light.shadow, { bias, normalBias })
      Object.assign(light.shadow.camera, view)
      light.shadow.camera.updateProjectionMatrix()
      light.updateMatrixWorld()
      light.target.updateMatrixWorld()
      saved = null
    },
  }
}

// acts：一段一段出場，每段是同一隊的真人球員。place 是走到定位的地點，yaw 是面向的角度（0 朝 +z）。
export function createOpening({ scene, acts, place, brief = false, still = false }) {
  const lamp = spotlight(scene)
  const walkers = new Map(), solo = act => act.members.length === 1, length = act => brief ? 2.6 : solo(act) ? 5 : 4.4
  let at = 0
  const plan = acts.map(act => ({ ...act, from: at, to: at += length(act) }))
  function walker(member) {
    if (!walkers.has(member)) {
      const w = createWalker(scene, member.look.g === 'f')
      w.rig.root.visible = false
      member.avatar.mount(w.rig)
      walkers.set(member, w)
    }
    return walkers.get(member)
  }
  const path = (act, t) => {
    const total = act.to - act.from, walk = brief ? total * .6 : solo(act) ? total * .66 : total * .68, u = clamp(t, 0, walk)
    return { walk, total, left: u < walk - BRAKE ? SPEED * (walk - BRAKE - u) + SPEED * BRAKE / 2 : SPEED * (walk - u) ** 2 / (2 * BRAKE), slow: 1 - ease(u, walk - BRAKE, walk) }
  }
  return {
    length: at, plan,
    act: t => plan.find(a => t < a.to) ?? null,
    // 擺好這一刻的人和鏡頭。回傳正在出場的那一段；全部走完回傳 null。
    frame(t, dt, camera, { time, aspect, height }) {
      const act = plan.find(a => t < a.to)
      if (!act) { lamp.off(); return null }
      const u = t - act.from, { walk, total, left, slow } = path(act, u), spot = place(act), { yaw = 0 } = spot, c = cos(yaw), n = sin(yaw), count = act.members.length
      const group = count > 1, tall = group || act.members.some(m => m.flair === 1)
      let view = shot(u, { length: total, walk, aspect, still, brief, tall, ...(group ? { floor: 1 } : {}) })
      if (group) {
        // 多人同場時鏡頭往後拉，整排人都要入鏡。
        const x = view.x * .6, z = view.z * (1 + (count - 1) * .42)
        view = lift({ ...view, x, z, fov: max(view.fov, min(74, 2 * Math.atan((.22 + count * .54) / Math.hypot(x, z) / aspect) * 180 / PI)) }, { tall, long: 74 })
      }
      for (const [member, w] of walkers) if (!act.members.includes(member)) { w.rig.root.visible = false; member.avatar.update(time, 0, { visible: false }) }
      act.members.forEach((member, i) => {
        const w = walker(member), off = (i - (count - 1) / 2) * 1.12, behind = count > 2 && i !== 1 ? .35 : 0, z = -left - behind
        w.rig.root.visible = true
        const show = clamp((u - walk + .1) / max(.3, total - walk - .05) - .05 * i)
        w.pose({ x: spot.x + off * c + z * n, y: spot.y ?? 0, z: spot.z - off * n + z * c, yaw, step: -left / STRIDE * 2 * PI + i * 1.7, walk: slow, show, flair: member.flair, time, glance: count > 1 ? -.1 * off : 0 })
        member.avatar.mood(show > .1 && show < .97 ? member.flair === 3 ? 'wink' : 'happy' : 'calm')
        member.avatar.hands(...show > .05 && show < .95 ? [['relaxed', 'open'], ['open', 'open'], ['relaxed', 'relaxed'], ['relaxed', 'victory']][member.flair] ?? ['relaxed'] : ['relaxed'])
        member.avatar.glow(view.glow)
        member.avatar.update(time, dt, { height })
      })
      const { x } = view, z = view.z - left
      camera.position.set(spot.x + x * c + z * n, (spot.y ?? 0) + view.y, spot.z - x * n + z * c)
      camera.fov = view.fov
      const aimZ = -left
      lamp.on(spot.x + aimZ * n, spot.y ?? 0, spot.z + aimZ * c, 1.9 + count * .75)
      camera.lookAt(spot.x + aimZ * n, (spot.y ?? 0) + view.aim, spot.z + aimZ * c)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      return act
    },
    dispose() { lamp.off(); for (const w of walkers.values()) w.dispose(); walkers.clear() },
  }
}

// 每個人擺不同的姿勢，同一場比賽裡大家看到的一樣。
export const flairFor = (look, seed = 0) => { const pool = look.g === 'f' ? [0, 3, 1, 2] : [0, 2, 1]; return pool[Math.abs(seed) % pool.length] }
