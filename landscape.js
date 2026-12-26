// Loaded only on sport pages. Keep the desktop and portrait menus unchanged.
if (matchMedia('(pointer: coarse)').matches) {
  const root = document.documentElement
  const landscape = matchMedia('(orientation: landscape)')
  const viewport = window.visualViewport
  const standard = document.fullscreenEnabled && root.requestFullscreen
  const request = standard || (document.webkitFullscreenEnabled && root.webkitRequestFullscreen)
  const exit = standard ? document.exitFullscreen : document.webkitExitFullscreen
  const current = () => document.fullscreenElement || document.webkitFullscreenElement
  const stage = document.querySelector('#match, #fight')
  const hud = document.querySelector('#hud')
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'sport-full'
  button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/></svg>'
  let pending = false

  function size() {
    if (!landscape.matches || viewport?.scale > 1) {
      root.style.removeProperty('--sport-height')
      return
    }
    root.style.setProperty('--sport-height', (viewport?.height || innerHeight) + 'px')
  }

  function render() {
    const full = current() === root
    button.title = full ? '離開全螢幕' : '全螢幕'
    button.setAttribute('aria-label', button.title)
    button.setAttribute('aria-pressed', String(full))
    if (!landscape.matches || !request || !exit) return button.remove()
    // Baseball's toolbar is already full in the lobby. Use the logo slot
    // there and move to the compact toolbar once play starts.
    if (hud) {
      const tools = document.querySelector(hud.hidden ? '#brand' : 'nav')
      if (button.parentNode !== tools) {
        if (hud.hidden) tools.querySelector('.sport-home').after(button)
        else tools.prepend(button)
      }
    } else if (!stage.hidden) {
      const tools = stage.querySelector('.fight-tools, #overlay') || stage
      if (button.parentNode !== tools) tools.append(button)
    } else if (!standard) {
      document.querySelector('.sport-home').after(button)
    } else button.remove()
  }

  async function toggle(enter) {
    if (!request || !exit || pending || (enter ? current() : current() !== root)) return
    pending = true
    try {
      if (enter) await request.call(root)
      else await exit.call(document)
    } catch {
      // A gesture may be required. Keep the visible viewport and the toggle.
    } finally {
      pending = false
      render()
      if (enter && !landscape.matches && current() === root) toggle(false)
    }
  }

  function changed() {
    size()
    render()
    if (!landscape.matches) toggle(false)
  }

  // Only a new landscape visit may auto-enter. Browser UI resizes and
  // fullscreenchange after a manual exit must never trigger another request.
  function orient() {
    changed()
    if (landscape.matches) toggle(true)
  }
  button.onclick = () => toggle(!current())
  new MutationObserver(render).observe(hud || stage, {
    childList: !!stage, attributes: true, attributeFilter: ['hidden']
  })
  document.addEventListener('fullscreenchange', changed)
  document.addEventListener('webkitfullscreenchange', changed)
  viewport?.addEventListener('resize', size)
  window.addEventListener('resize', size)
  window.addEventListener('pageshow', event => { if (event.persisted) orient() })
  landscape.addEventListener('change', orient)
  orient()
}
