// Each pointer owns its original control until release, even if it moves across
// another button. Keyboard and pointer sources can hold the same action.
export function controls(root, keys, onChange, pause) {
  const events = new AbortController()
  const opt = { signal: events.signal }
  const stick = root.querySelector('#stick')
  const nub = stick.querySelector('b')
  const buttons = Array.from(root.querySelectorAll('[data-control]'))
  const down = new Set()
  const touches = new Map()
  let x = 0, z = 0, stickId = null

  function emit() {
    const [layout, dashKey, passKey, shootKey, guardKey, dunkKey] = keys()
    const alt = layout === 'WASD'
    const active = code => Number(down.has(code))
    const pressed = Array.from(touches.values())
    const held = (button, key) => down.has('Key' + key) || pressed.includes(button)
    const pass = held('pass', passKey)
    const clamp = n => Math.max(-1, Math.min(1, n))
    const input = {
      x: clamp(x + active('ArrowRight') - active('ArrowLeft') + (alt ? active('KeyD') - active('KeyA') : 0)),
      z: clamp(z + active('ArrowDown') - active('ArrowUp') + (alt ? active('KeyS') - active('KeyW') : 0)),
      pass, steal: pass,
      dash: held('dash', dashKey) || down.has('ShiftLeft') || down.has('ShiftRight'),
      shoot: held('shoot', shootKey) || down.has('Space')
    }
    // Extra basketball actions are absent from the other sports' layouts.
    if (guardKey) input.guard = held('guard', guardKey)
    if (dunkKey) input.dunk = held('dunk', dunkKey)
    for (const button of buttons) button.classList.toggle('pressed', input[button.dataset.control])
    onChange(input)
  }

  function key(e) {
    const press = e.type === 'keydown'
    if (press && (document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey)) return
    if (e.code === 'Escape' && press && !e.repeat) {
      e.preventDefault()
      pause()
      return
    }
    if (!/^(Arrow(Up|Left|Down|Right)|Space|Shift(Left|Right))$/.test(e.code) &&
        !(e.code.startsWith('Key') && (keys().slice(1).includes(e.code.slice(3)) ||
          (keys()[0] === 'WASD' && /^Key[WASD]$/.test(e.code))))) return
    if (!press && !down.has(e.code)) return
    e.preventDefault()
    if (e.repeat) return
    if (press) down.add(e.code)
    else down.delete(e.code)
    emit()
  }

  function center() {
    stickId = null
    x = z = 0
    nub.style.translate = '0 0'
    stick.classList.remove('active')
  }
  function reset() {
    down.clear()
    touches.clear()
    center()
    emit()
  }
  function steer(e) {
    if (stickId !== e.pointerId) return
    const rect = stick.getBoundingClientRect()
    const radius = Math.max(1, rect.width * .35)
    const dx = e.clientX - rect.left - rect.width * .5
    const dz = e.clientY - rect.top - rect.height * .5
    const d = Math.hypot(dx, dz)
    const scale = d < radius * .14 ? 0 : 1 / Math.max(radius, d)
    x = dx * scale
    z = dz * scale
    nub.style.translate = x * radius + 'px ' + z * radius + 'px'
    emit()
  }
  function release(e) {
    if (e.pointerId === stickId) center()
    else if (!touches.delete(e.pointerId)) return
    emit()
  }

  for (const el of [stick, ...buttons]) {
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || (el === stick && stickId !== null)) return
      e.preventDefault()
      // Window listeners still receive release events if capture is unavailable.
      try { el.setPointerCapture(e.pointerId) } catch {}
      if (el === stick) {
        stickId = e.pointerId
        stick.classList.add('active')
        steer(e)
      } else {
        touches.set(e.pointerId, el.dataset.control)
        emit()
      }
    }, opt)
    el.addEventListener('lostpointercapture', release, opt)
  }
  window.addEventListener('pointermove', steer, opt)
  window.addEventListener('pointerup', release, opt)
  window.addEventListener('pointercancel', release, opt)
  window.addEventListener('keydown', key, opt)
  window.addEventListener('keyup', key, opt)
  window.addEventListener('blur', reset, opt)
  document.addEventListener('visibilitychange', reset, opt)
  root.addEventListener('contextmenu', e => e.preventDefault(), opt)
  return { reset, dispose: () => events.abort() }
}
