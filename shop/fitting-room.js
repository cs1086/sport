// 真人試穿：模型下載好之後蓋在紙娃娃上面，可以拖曳轉身、推近看臉。
// 還沒下載好、瀏覽器不支援 3D 或開了省流量時，照樣看紙娃娃。
const FOCUS = { hat: true, face: true, neck: true }
const BACK = { back: true }

export function createFittingRoom({ figure, canvas, zoom }) {
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 860
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let studio = null, loading = null, latest = null, near = false

  const can3d = () => { try { return !navigator.connection?.saveData && !!document.createElement('canvas').getContext('webgl2') } catch { return false } }
  function look3d() {
    return loading ??= import('../closet/studio.js?v=7').then(module => {
      studio = module.createStudio(canvas, { phone, still: calm, onframe: () => figure.classList.add('live') })
      if (document.hidden) studio.show(false)
      return studio
    })
  }
  function closeup(on) {
    near = on
    zoom.setAttribute('aria-pressed', String(on))
    zoom.setAttribute('aria-label', zoom.title = on ? '看全身' : '近看')
    studio?.closeup(on)
  }
  // 換上造型。slot 是剛試穿的部位：帽子和飾品推近看，背後的東西轉過去給你看。
  async function dress(look, slot) {
    latest = look
    if (!can3d()) return
    try {
      await look3d()
      if (latest !== look) return
      await studio.dress(look, { cheer: !calm && !!slot })
      if (latest !== look || !slot) return
      closeup(!!FOCUS[slot])
      studio.face(BACK[slot] ? 2.6 : -.32)
    } catch (error) {
      // 載不到就繼續用紙娃娃。
      loading = null
      figure.classList.remove('live')
      console.warn('真人試穿沒有載入', error)
    }
  }

  let from = 0, speed = 0, at = 0
  canvas.addEventListener('pointerdown', event => { from = event.clientX; speed = 0; at = event.timeStamp; canvas.setPointerCapture(event.pointerId); studio?.grab(); canvas.classList.add('held') })
  canvas.addEventListener('pointermove', event => {
    if (!canvas.hasPointerCapture(event.pointerId)) return
    const dx = event.clientX - from, dt = Math.max(1, event.timeStamp - at)
    from = event.clientX; at = event.timeStamp; speed = speed * .6 + dx / dt * 1000 * .4
    studio?.drag(dx)
  })
  const drop = event => { if (!canvas.classList.contains('held')) return; canvas.classList.remove('held'); studio?.fling(event.timeStamp - at > 90 ? 0 : speed) }
  canvas.addEventListener('pointerup', drop)
  canvas.addEventListener('pointercancel', drop)
  zoom.addEventListener('click', () => closeup(!near))
  document.addEventListener('visibilitychange', () => studio?.show(!document.hidden))
  return {
    dress,
    // 炫耀卡用的定格照。沒有 3D 就回傳 null，卡片改畫紙娃娃。
    async photo(look, w, h) { try { return studio && figure.classList.contains('live') ? await studio.photo(look, w, h) : null } catch { return null } },
  }
}
