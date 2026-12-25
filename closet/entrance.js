// 球員上場的亮相：鏡頭路線和畫面上的名牌，各種球類共用。
import { TIERS, wornItems, rankFor, outfitValue } from './wardrobe.js?v=7'
import { renderItem } from './doll.js?v=7'

const { sin, cos, tan, atan, hypot, min, max, PI } = Math
const lerp = (a, b, t) => a + (b - a) * t
const ease = (x, a = 0, b = 1) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// ---------- 設定 ----------

export const MODES = { all: '每次上場', first: '每場第一次', off: '關閉' }
const KEY = 'sport.entrance'
export function entranceMode() {
  try { const mode = localStorage.getItem(KEY); return MODES[mode] ? mode : 'all' } catch { return 'all' }
}
export function setEntranceMode(mode) { try { localStorage.setItem(KEY, mode) } catch { /* 無痕模式 */ } }

// 放進各遊戲操作說明的開關，沿用該頁的字體和顏色。
export function mountSetting(container) {
  if (!container) return
  const box = document.createElement('div')
  box.className = 'mg-setting'
  box.setAttribute('role', 'group')
  box.setAttribute('aria-label', '上場動畫')
  box.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:14px 0 4px'
  const draw = () => {
    const now = entranceMode()
    box.innerHTML = `<b style="flex:1 0 100%">上場動畫</b>` + Object.entries(MODES).map(([id, label]) => `<button type="button" data-entrance="${id}" aria-pressed="${id === now}" style="flex:1 1 90px;min-height:44px;padding:0 12px;border-radius:10px;font:inherit;font-weight:900;cursor:pointer;color:${id === now ? '#1d1300' : 'inherit'};background:${id === now ? '#ffce23' : 'transparent'};border:1.5px solid ${id === now ? '#ffce23' : 'currentColor'}">${label}</button>`).join('')
  }
  box.addEventListener('click', event => {
    const button = event.target.closest('[data-entrance]')
    if (!button) return
    setEntranceMode(button.dataset.entrance)
    draw()
    box.querySelector(`[data-entrance="${button.dataset.entrance}"]`).focus()
  })
  draw()
  container.append(box)
}

// ---------- 鏡頭 ----------

// 名牌從畫面高度的哪裡開始蓋住人物。手機直向和多人名牌會擋到腳，其他版面只在角落，記成 1。
let cover = 1

// 人往上移、鏡頭退一點，從帽子到鞋子都站在名牌上方。long 是鏡頭最廣能到幾度。
export function lift(view, { tall = false, long = 58, floor = cover } = {}) {
  if (floor >= .9) return view
  const far = hypot(view.x, view.z), free = floor - .115, body = tall ? 2.32 : 2.12, { settle } = view
  const span = max(2 * far * tan(view.fov * PI / 360), body / free), lens = min(view.fov, long)
  const away = lerp(1, span / (2 * tan(lens * PI / 360)) / far, settle)
  // 上面有空位時留一些在腳下，人不會貼著名牌。
  return { ...view, x: view.x * away, z: view.z * away, fov: lerp(view.fov, lens, settle), aim: lerp(view.aim, (floor - .53) * span - .4 * (span * free - body), settle) }
}

// 以球員為中心的鏡頭：x 往球員左手邊、y 是高度、z 往球員正前方，單位是公尺。
// t 是這段亮相進行了幾秒，walk 是走路的秒數，之後是定格亮相。
export function shot(t, { length, walk, aspect = 1.6, still = false, brief = false, mirror = 1, tall = false, floor = cover }) {
  const pose = max(.01, length - walk), hero = ease((t - walk + .25) / .7), push = ease((t - walk) / pose)
  let angle, far, high, aim, view, wide
  if (still) { angle = .5; far = 3.5; high = 1.3; aim = 1; view = 36; wide = .95 } else if (brief) {
    // 短版：貼著球員半圈繞到正面。
    const u = ease(t / walk)
    angle = lerp(1.05, .42, u); far = lerp(2.9, 2.5, u); high = lerp(1, 1.25, u); aim = lerp(.95, 1.12, u); view = 37; wide = .82
  } else {
    // 先看鞋子往上帶到臉，再繞半圈看清楚整套衣服。
    const rise = ease(t / 1.35), orbit = ease((t - 1) / max(.4, walk - 1.1))
    angle = lerp(lerp(.62, .8, rise), -.55, orbit)
    far = lerp(lerp(1.7, 3.2, rise), 3.5, orbit)
    high = lerp(lerp(.3, 1.25, rise), 1.35, orbit)
    aim = lerp(lerp(.22, 1.08, rise), 1.02, orbit)
    view = lerp(30, 37, rise); wide = lerp(.5, .95, rise)
  }
  if (!still) {
    // 亮相：低角度正面推近，人物占滿畫面。
    // 雙手高舉的亮相多留一點頭上的空間。
    angle = lerp(angle, .3, hero); far = lerp(far, (tall ? 3.5 : 2.95) - .3 * push, hero); high = lerp(high, tall ? .9 : .82, hero); aim = lerp(aim, tall ? 1.3 : 1.14, hero); view = lerp(view, tall ? 41 : 38, hero); wide = lerp(wide, .84, hero)
  }
  // 直向畫面放寬視角，翅膀和球棒才不會被切掉。
  const fov = min(72, max(view, 2 * atan(wide / far / aspect) * 180 / PI))
  return lift({ x: sin(angle) * far * mirror, y: high, z: cos(angle) * far, aim, fov, glow: ease(t / .8) * (.65 + .35 * hero), hero, settle: still ? 1 : ease(t / (brief ? .4 : 1.35)) }, { tall, floor })
}

// ---------- 名牌 ----------

const CSS = `
.mg-stage{position:fixed;inset:0;z-index:60;overflow:hidden;color:#fff;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;
  font:700 15px/1.3 'Noto Sans TC','PingFang TC','Microsoft JhengHei',system-ui,sans-serif;--tone:#ffce23}
.mg-stage[hidden]{display:none}
.mg-stage::before,.mg-stage::after{content:'';position:absolute;left:0;right:0;height:7.5vh;background:#07090d;transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.mg-stage::before{top:0;transform:translateY(-100%)}.mg-stage::after{bottom:0;transform:translateY(100%)}
.mg-stage.on::before,.mg-stage.on::after{transform:none}
.mg-plate{position:absolute;left:max(28px,env(safe-area-inset-left));bottom:calc(7.5vh + 24px);max-width:min(560px,calc(100vw - 452px));padding:14px 26px 16px 22px;
  background:linear-gradient(100deg,#0b0f17f2 0,#0b0f17d9 62%,#0b0f1700);border-left:7px solid var(--tone);opacity:0;transform:translateX(-40px);transition:opacity .35s,transform .5s cubic-bezier(.2,.9,.2,1)}
.bare .mg-plate{max-width:min(560px,calc(100vw - 56px))}.bare .mg-plate b{font-size:min(clamp(34px,5.4vw,64px),calc((min(560px,100vw - 56px) - 60px)/var(--n)))}
.mg-stage.on .mg-plate{opacity:1;transform:none;transition-delay:.18s}
.mg-plate small{display:block;font-weight:900;font-size:15px;color:var(--tone)}
.mg-plate b{display:block;margin:2px 0 6px;font-weight:900;font-size:min(clamp(34px,5.4vw,64px),calc((min(560px,100vw - 452px) - 60px)/var(--n)));line-height:1.08;overflow-wrap:anywhere;text-shadow:0 3px 0 #0008}
.mg-plate p{margin:0;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;font-size:16px}
.mg-plate em{font-style:normal;font-weight:900;padding:3px 12px;border-radius:99px;color:#10131a;background:var(--tone)}
.mg-stage.rainbow .mg-plate{border-image:linear-gradient(#ff3d7f,#ffb000,#3fb950,#2f8cff,#a855f7) 1}
.mg-stage.rainbow .mg-plate em{color:#fff;background:linear-gradient(90deg,#ff3d7f,#ff8a00,#2fa84f,#2f7cff,#a855f7)}
.mg-looks{position:absolute;right:max(28px,env(safe-area-inset-right));bottom:calc(7.5vh + 24px);display:flex;gap:10px;margin:0;padding:0;list-style:none}
.mg-looks li{width:112px;padding:8px 8px 9px;border-radius:12px;text-align:center;background:#0b0f17e0;border:2px solid var(--c);opacity:0;transform:translateY(26px);transition:opacity .3s,transform .45s cubic-bezier(.2,1.2,.3,1)}
.mg-stage.on .mg-looks li{opacity:1;transform:none;transition-delay:calc(.45s + var(--i)*.13s)}
.mg-looks svg{display:block;width:100%;height:76px}
.mg-looks span{display:block;font-size:13px;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;min-height:2.5em}
.mg-looks i{display:block;font-style:normal;font-weight:900;font-size:13px;color:var(--c)}
.mg-lineup{position:absolute;left:0;right:0;bottom:calc(7.5vh + 22px);display:flex;justify-content:center;gap:14px;margin:0;padding:0 18px;list-style:none}
.mg-lineup li{flex:0 1 250px;min-width:0;padding:10px 14px 12px;text-align:center;background:#0b0f17e6;border-top:5px solid var(--c);opacity:0;transform:translateY(26px);transition:opacity .3s,transform .45s cubic-bezier(.2,1.2,.3,1)}
.mg-stage.on .mg-lineup li{opacity:1;transform:none;transition-delay:calc(.2s + var(--i)*.12s)}
.mg-lineup b{display:block;font-weight:900;font-size:clamp(18px,2.4vw,28px);line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mg-lineup em{display:inline-block;margin-top:5px;padding:2px 10px;border-radius:99px;font-style:normal;font-weight:900;font-size:13px;color:#10131a;background:var(--c)}
.mg-lineup .rainbow em{color:#fff;background:linear-gradient(90deg,#ff3d7f,#ff8a00,#2fa84f,#2f7cff,#a855f7)}
.mg-title{position:absolute;left:50%;top:calc(7.5vh + 16px);transform:translateX(-50%);padding:6px 22px 8px;white-space:nowrap;background:#0b0f17e0;border-bottom:4px solid var(--tone);font-weight:900;font-size:clamp(18px,2.6vw,30px)}
.mg-skip{position:absolute;right:max(20px,env(safe-area-inset-right));top:max(calc(7.5vh + 14px),env(safe-area-inset-top));min-height:44px;padding:0 18px;border:0;border-radius:99px;color:#fff;background:#0b0f17cc;font:inherit;font-size:15px;cursor:pointer}
.mg-skip:focus-visible{outline:3px solid var(--tone);outline-offset:2px}
.mg-stage.watching{cursor:default}.mg-stage.watching .mg-skip{display:none}
@media(max-width:760px),(max-width:900px) and (max-aspect-ratio:1/1){
  .mg-plate,.bare .mg-plate{left:0;right:0;max-width:none;bottom:calc(7.5vh + 122px);padding:10px 18px 12px 16px}
  .bare .mg-plate{bottom:calc(7.5vh + 12px)}
  .mg-lineup{gap:8px;padding:0 10px}.mg-lineup li{padding:8px 6px 9px}
  .mg-plate b,.bare .mg-plate b{font-size:min(clamp(28px,9vw,40px),calc((100vw - 44px)/var(--n)))}.mg-plate p{font-size:14px}
  .mg-looks{left:12px;right:12px;bottom:calc(7.5vh + 12px);gap:8px}
  .mg-looks li{flex:1;width:auto;min-width:0;padding:6px;display:grid;grid-template-columns:32px 1fr;grid-template-rows:auto auto;column-gap:5px;text-align:left;align-items:center}
  .mg-looks svg{height:40px;grid-row:1/3}.mg-looks span{font-size:12px;min-height:0}.mg-looks i{font-size:12px;align-self:end}
}
@media(max-width:340px){.mg-looks li{grid-template-columns:24px 1fr;padding:5px 4px}.mg-looks span{font-size:11px}}
@media(max-width:760px) and (min-aspect-ratio:1/1),(max-height:480px){
  .mg-plate,.bare .mg-plate{left:16px;right:auto;bottom:calc(7.5vh + 10px);padding:8px 18px 10px 14px;max-width:46vw}.mg-plate b,.bare .mg-plate b{font-size:min(28px,calc((46vw - 40px)/var(--n)));margin:0 0 3px}.mg-plate p{font-size:13px}
  .mg-looks{left:auto;right:16px;bottom:calc(7.5vh + 10px)}.mg-looks li{flex:none;width:86px;display:block;text-align:center;padding:5px}.mg-looks svg{height:46px}.mg-looks span{display:none}
}
/* 亮相時蓋掉比分和按鈕，只留球場畫面。 */
#match.on-stage>:not(canvas){visibility:hidden!important}
@media(prefers-reduced-motion:reduce){.mg-stage *,.mg-stage::before,.mg-stage::after{transition:opacity .2s!important;transform:none!important}}
`
const text = value => String(value ?? '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c])
// 名字有幾個字寬，英數字算半個多一點；字級照這個縮小，長暱稱才放得進一行。
const wide = name => max(2, [...String(name ?? '')].reduce((sum, c) => sum + (c.codePointAt(0) < 0x2000 ? .62 : 1), 0)).toFixed(2)
const money = n => n >= 1e8 ? (n / 1e8).toFixed(1).replace(/\.0$/, '') + ' 億' : n >= 1e4 ? (n / 1e4).toFixed(1).replace(/\.0$/, '') + ' 萬' : n.toLocaleString('en-US')

// 身上最值得看的三件。沒買過東西就只報名字。
const best = (look, without = []) => Object.values(wornItems(look)).filter(i => !i.starter && !without.includes(i.slot)).sort((a, b) => b.tier - a.tier || b.price - a.price).slice(0, 3)

export function createStage(onSkip) {
  let el, shown = null, paused = false
  const press = event => {
    if (!shown || shown.watching || paused) return
    event.preventDefault()
    event.stopImmediatePropagation()
    onSkip()
  }
  const keys = event => {
    if (!shown || paused || event.ctrlKey || event.metaKey || event.altKey || ['Escape', 'Tab', 'Shift'].includes(event.key) || /^F\d/.test(event.key)) return
    // 亮相時比賽不收操作，其他按鍵也攔下來，免得畫面和主機的狀態對不上。
    if ([' ', 'Enter'].includes(event.key) && !shown.watching && !event.repeat) return press(event)
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  // 只看版面位置，不受滑入動畫影響。
  const measure = () => {
    const panel = shown && el.querySelector('.mg-plate,.mg-lineup')
    cover = panel && (shown.people || panel.offsetWidth > innerWidth * .8) ? panel.offsetTop / innerHeight : 1
  }
  function build() {
    if (!document.getElementById('mg-stage-css')) { const style = document.createElement('style'); style.id = 'mg-stage-css'; style.textContent = CSS; document.head.append(style) }
    el = document.createElement('div')
    el.className = 'mg-stage'
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-label', '球員上場')
    el.addEventListener('click', press)
    addEventListener('keydown', keys, true)
    addEventListener('resize', measure)
    document.body.append(el)
  }
  // 線上比賽一隊好幾個人一起出場，每個人一張小名牌。
  function lineup(info) {
    el.hidden = false
    el.classList.remove('on', 'rainbow', 'bare')
    el.classList.toggle('watching', !!info.watching)
    el.style.setProperty('--tone', info.tone ?? '#ffce23')
    el.innerHTML = `<ul class="mg-lineup" aria-label="${text(info.title)}">${info.people.map((p, i) => { const rank = rankFor(outfitValue(p.look), p.look.g); return `<li style="--c:${rank.color};--i:${i}"${rank.rainbow ? ' class="rainbow"' : ''}><b>${text(p.name)}</b><em>${rank.name}</em></li>` }).join('')}</ul>
      <div class="mg-title">${text(info.title)}</div><button type="button" class="mg-skip">跳過</button>`
    measure()
    el.classList.add('on')
  }
  return {
    get open() { return !!shown },
    // info: { key, look, name, title 上場身分, watching 看別人上場, brief 短版, without 這種球類用不到的部位 }
    show(info) {
      if (shown?.key === info.key) return
      if (!el) build()
      shown = info
      if (info.people) return lineup(info)
      const rank = info.look && rankFor(outfitValue(info.look), info.look.g), items = info.look && !info.brief ? best(info.look, info.without) : [], value = info.look ? outfitValue(info.look) : 0
      el.hidden = false
      el.classList.remove('on')
      el.classList.toggle('watching', !!info.watching)
      el.classList.toggle('bare', !items.length)
      el.classList.toggle('rainbow', !!rank?.rainbow)
      el.style.setProperty('--tone', rank?.color ?? '#ffce23')
      el.innerHTML = `<div class="mg-plate" role="status"><small>${text(info.title)}</small><b style="--n:${wide(info.name)}">${text(info.name)}</b>${rank ? `<p><em>${rank.name}</em>${value ? `<span>全身行頭 ${money(value)} 貓幣</span>` : ''}</p>` : ''}</div>
        ${items.length ? `<ul class="mg-looks" aria-label="身上最貴的單品">${items.map((item, i) => `<li style="--c:${TIERS[item.tier].color};--i:${i}">${renderItem(item)}<i>${TIERS[item.tier].name}</i><span>${text(item.name)}</span></li>`).join('')}</ul>` : ''}
        <button type="button" class="mg-skip">跳過</button>`
      measure()
      el.classList.add('on')
    },
    hide() {
      if (!shown) return
      shown = null
      cover = 1
      el.hidden = true
      el.classList.remove('on')
      el.replaceChildren()
    },
    // 暫停選單打開時，空白鍵留給選單用。
    pause(value) { paused = value },
    remove() { shown = null; cover = 1; removeEventListener('keydown', keys, true); removeEventListener('resize', measure); el?.remove(); el = null },
  }
}
