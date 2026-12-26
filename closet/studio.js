// 攝影棚：把穿著造型的真人角色放在打好燈的小舞台上。商城試穿和炫耀卡共用。
import * as T from 'three'
import { prepare, isReady, createAvatar, printed } from './avatar.js?v=8'
import { createWalker } from './opening.js?v=8'
import { wornItems } from './wardrobe.js?v=8'

const { sin, cos, min, max, PI } = Math
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => max(a, min(b, x))
const ease = (x, a = 0, b = 1) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

export function createStudio(canvas, { phone = false, still = false, onframe } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.NeutralToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.setClearColor(0, 0)
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(24, 1, .1, 30)
  // 主燈在左前上方、背後一盞冷色輪廓光、右側淡淡的補光。
  const key = new T.DirectionalLight('#fff1de', 2.6), rim = new T.DirectionalLight('#bcd0ff', 2.3), side = new T.DirectionalLight('#ffc6e6', .7)
  key.position.set(-2.4, 4.2, 3.6); key.target.position.set(0, .95, 0); key.castShadow = true
  key.shadow.mapSize.setScalar(phone ? 1024 : 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .01; key.shadow.radius = 3
  Object.assign(key.shadow.camera, { left: -1.25, right: 1.25, top: 1.35, bottom: -1.2, near: 1, far: 9 })
  rim.position.set(2.4, 3, -3.4); side.position.set(3.4, 1.4, 2)
  const floor = new T.Mesh(new T.CircleGeometry(1.7, 48).rotateX(-PI / 2), new T.ShadowMaterial({ opacity: .42 }))
  floor.receiveShadow = true
  scene.add(key, key.target, rim, side, new T.HemisphereLight('#e6e9ff', '#8a7280', 1.75), floor)

  let walker = null, avatar = null, wearing = '', wanted = 0, raf = 0, last = 0, clock = 1.4, born = -9, flair = 3, spin = 0, turn = -.32, goal = null, close = 0, zoom = 0, visible = true, dead = false, seen = '', carry = null, crown = 1.86, slow = 0, level = 0, skip = false
  function stand(look) {
    const female = look.g === 'f'
    if (walker?.female !== female) { walker?.dispose(); walker = Object.assign(createWalker(scene, female), { female }) }
  }
  function build(look) {
    const worn = wornItems(look)
    avatar?.dispose()
    stand(look)
    avatar = createAvatar(look, { glow: .42 })
    carry = { bat: worn.bat && !worn.bat.starter, mitt: worn.gloves && !worn.gloves.starter, girth: avatar.girth, flare: avatar.flare }
    crown = peak(avatar.root)
    avatar.mount(walker.rig)
    if (!carry.bat) avatar.groups.get('bat')?.removeFromParent()
    if (!carry.mitt) avatar.groups.get('mitt')?.removeFromParent()
  }
  function pose(time, dt, height, show) {
    walker.pose({ x: 0, z: 0, walk: 0, time, show, flair, carry, glance: -turn * .35 })
    walker.rig.root.rotation.y = turn
    const up = show > .05 && show < .95
    avatar.mood(up ? flair === 3 && !carry.bat ? 'wink' : 'happy' : 'calm')
    avatar.hands(...(up && !carry.bat ? [['relaxed', 'open'], ['open', 'open'], ['relaxed', 'relaxed'], ['relaxed', 'victory']][flair] : ['relaxed']))
    avatar.update(time, dt, { height })
  }
  // 頭頂有多高，連頭髮和帽子一起算；離頭太遠的翅膀、披風不算。
  function peak(root) {
    let top = 1.82
    root.traverse(o => { const P = o.isMesh && o.geometry.attributes.position; if (P) for (let i = 0; i < P.count; i++) if (P.getY(i) > top && Math.hypot(P.getX(i), P.getZ(i) - .04) < .17) top = P.getY(i) })
    return min(top, 2.12)
  }
  // 全身入鏡；近看時從頭髮或帽子的最高點取到上胸，臉是主角。
  function frame(aspect, k) {
    const tall = max(2.1, 1.14 / aspect), near = max(crown + .05 - 1.4, .28 / aspect), at = lerp(.93, crown + .05 - near / 2, k), span = lerp(tall, near, k), fov = lerp(24, walker?.female === false ? 9 : 24, k) // 男生近看用長焦段：貼近拍會把臉拉長、下巴縮窄
    camera.fov = fov; camera.aspect = aspect
    const far = span / 2 / Math.tan(fov * PI / 360)
    camera.position.set(0, at + lerp(.16, .03, k), far); camera.lookAt(0, at, 0); camera.updateProjectionMatrix()
  }
  function draw(now) {
    raf = 0
    if (dead || !visible) return
    // 手機站著不動時每兩格畫一格，省電。
    const idle = goal === null && Math.abs(spin) < .03 && clock - born > 3.2 && Math.abs(close - zoom) < .01
    if (phone && idle && (skip = !skip)) { raf = requestAnimationFrame(draw); return }
    const gone = last ? now - last : 16, dt = min(.05, gone / 1000), w = canvas.clientWidth, h = canvas.clientHeight
    last = now
    // 畫不動就降解析度，再不行就關掉影子。
    slow = slow * .92 + (gone > 45 && gone < 500 ? 1 : 0) * .08
    if (slow > .7 && level < 2) { level++; slow = 0; if (level === 2) renderer.shadowMap.enabled = key.castShadow = false }
    if (avatar && w && h) {
      const ratio = min(devicePixelRatio || 1, [phone ? 1.75 : 2, 1, .75][level])
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false) }
      clock += dt
      if (goal !== null) { turn += (goal - turn) * min(1, dt * 7); if (Math.abs(goal - turn) < .002) goal = null }
      else { turn += spin * dt; spin *= Math.exp(-dt * 2.6); if (!still && Math.abs(spin) < .03) turn += (sin(clock * .42) * .34 - .06 - Math.atan2(sin(turn), cos(turn))) * min(1, dt * .6) }
      zoom += (close - zoom) * min(1, dt * 6)
      pose(clock, dt, canvas.height, clamp((clock - born) / 3.1))
      frame(w / h, zoom)
      renderer.render(scene, camera)
      if (seen !== wearing) { seen = wearing; onframe?.(wearing) }
    }
    raf = requestAnimationFrame(draw)
  }
  const run = () => { if (!raf && visible && !dead) { last = 0; raf = requestAnimationFrame(draw) } }
  return {
    // 換上造型。模型還沒下載好會先等，等待中又換了別套就只穿最後那一套。
    async dress(look, { cheer = true } = {}) {
      const tag = JSON.stringify(look), ticket = ++wanted
      if (tag === wearing) return
      if (!isReady(look)) await prepare(look)
      await printed()
      if (dead || ticket !== wanted) return
      build(look)
      wearing = tag
      flair = cheer ? [3, 2, 0][ticket % 3] : 2
      born = cheer ? clock : clock - .9
      run()
    },
    get turn() { return turn },
    grab() { goal = null; spin = 0 },
    drag(dx) { turn += dx * .0105; spin = 0 },
    fling(speed) { spin = clamp(speed * .0105, -9, 9) },
    face(angle) { goal = angle },
    closeup(on) { close = on ? 1 : 0; run() },
    show(on) { visible = on; if (on) run(); else if (raf) { cancelAnimationFrame(raf); raf = 0 } },
    // 炫耀卡用的定格照：透明背景、比 YA 或扛著球棒。
    async photo(look, w, h) {
      await prepare(look); await printed()
      const before = { turn, clock, wearing }
      ++wanted
      build(look); flair = 3; turn = -.26
      for (let i = 0; i < 70; i++) pose(2.1 + i / 60, 1 / 60, h, .5)
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); frame(w / h, 0); renderer.render(scene, camera)
      const out = document.createElement('canvas')
      out.width = w; out.height = h
      out.getContext('2d').drawImage(canvas, 0, 0)
      wearing = JSON.stringify(look); turn = before.turn; born = clock - 9
      run()
      return out
    },
    dispose() { dead = true; if (raf) cancelAnimationFrame(raf); avatar?.dispose(); walker?.dispose(); renderer.dispose() },
  }
}
