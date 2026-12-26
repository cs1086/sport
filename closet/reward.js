// 遊戲結算的貓幣面板與選單上的角色小卡，五款遊戲共用。
import * as closet from './closet.js?v=8'
import { rankFor, outfitValue, cleanLook } from './wardrobe.js?v=8'
import { renderDoll } from './doll.js?v=8'

// 訪客在登入頁選了訪客試玩：不計貓幣和紀錄，也不能進商城。scripts/login-gate.mjs 會先在網頁上標記。
export const guest = typeof document !== 'undefined' && 'guest' in document.documentElement.dataset
// 房間裡每個人都看得到的訪客標籤。顏色和稱號的都不一樣，才不會看錯。
export const GUEST = { name: '訪客', color: '#7fd4ff' }
export const signIn = () => '../login/?to=' + encodeURIComponent(location.pathname + location.search)

const fmt = n => Math.round(n).toLocaleString('en-US')
const short = n => n >= 1e12 ? Math.floor(n / 1e12) + '兆' : n >= 1e8 ? Math.floor(n / 1e8) + '億' : n >= 1e5 ? (n / 1e4).toFixed(n >= 1e6 ? 0 : 1).replace(/\.0$/, '') + '萬' : fmt(n)
const COIN = `url('data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Ccircle cx="12" cy="12" r="10.6" fill="%23ffce23" stroke="%23593d00" stroke-width="1.6"/%3E%3Ccircle cx="12" cy="12" r="7.6" fill="%23ffb400" stroke="%23ffe58a" stroke-width="1"/%3E%3Cpath fill="%23593d00" d="M12 11.2c2.3 0 4 1.7 4 3.2 0 1.2-1 1.7-2 1.5-.8-.2-1.3-.4-2-.4s-1.2.2-2 .4c-1 .2-2-.3-2-1.5 0-1.5 1.7-3.2 4-3.2Z"/%3E%3Ccircle cx="8.2" cy="9.6" r="1.35" fill="%23593d00"/%3E%3Ccircle cx="10.6" cy="7.6" r="1.35" fill="%23593d00"/%3E%3Ccircle cx="13.4" cy="7.6" r="1.35" fill="%23593d00"/%3E%3Ccircle cx="15.8" cy="9.6" r="1.35" fill="%23593d00"/%3E%3C/svg%3E')`

const CSS = `
.mg-coin{display:inline-block;flex:none;width:1.1em;height:1.1em;background:${COIN} center/contain no-repeat;vertical-align:-.2em}
.mg-slot:empty{display:none}
.mg-reward{margin:14px 0 6px;padding:12px 14px;border-radius:16px;text-align:left;color:#f7f4ec;box-sizing:border-box;width:100%;
  background:radial-gradient(120% 90% at 0 0,#ffce2330,transparent 60%),linear-gradient(160deg,#2b2312,#120e07);border:1px solid #ffce2380;
  box-shadow:0 10px 26px -16px #000,inset 0 1px 0 #ffffff1a;font:600 14px/1.45 'PingFang TC','Microsoft JhengHei',system-ui,sans-serif;animation:mg-in .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes mg-in{from{opacity:0;transform:translateY(8px) scale(.96)}}
.mg-reward .mg-total{display:flex;align-items:center;gap:8px;font:900 15px/1.2 'Noto Sans TC','PingFang TC',sans-serif}
.mg-reward .mg-total b{font:italic 900 30px/1 Barlow,Impact,sans-serif;color:#ffce23;letter-spacing:.02em}
.mg-reward ul{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.mg-reward li{display:flex;gap:6px;align-items:baseline;padding:3px 9px;border-radius:99px;background:#00000040;font-size:12.5px;white-space:nowrap}
.mg-reward li b{color:#ffe17a;font-weight:900}
.mg-reward .mg-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;font-size:12.5px;color:#c9cdd6}
.mg-reward a{display:inline-flex;flex:none;align-items:center;gap:4px;min-height:36px;white-space:nowrap;padding:0 14px;border-radius:99px;font:900 14px/1 'Noto Sans TC','PingFang TC',sans-serif;color:#1d1300;text-decoration:none;
  background:linear-gradient(180deg,#ffe066,#ffb800);box-shadow:0 3px 0 #9a6b00}
.mg-reward a:active{transform:translateY(2px);box-shadow:0 1px 0 #9a6b00}
.mg-reward a:focus-visible,.mg-me:focus-visible{outline:3px solid #6fb3ff;outline-offset:2px}
.mg-me{display:inline-flex;align-items:center;gap:8px;height:44px;padding:2px 12px 2px 2px;border-radius:999px;flex:none;color:#f7f4ec;text-decoration:none;
  border:1.5px solid #ffce2380;background:linear-gradient(180deg,#2b2312e6,#15110ae6);font:900 13px/1.15 'Noto Sans TC','PingFang TC',sans-serif;box-shadow:0 0 18px -8px #ffce23}
.mg-me .mg-face{width:38px;height:38px;border-radius:50%;overflow:hidden;flex:none;border:2px solid var(--mg-rank,#8b919b);background:radial-gradient(circle at 50% 38%,#fff 0,#e9e2f3 60%,#cfc6df 100%)}
.mg-me .mg-face svg{width:100%;height:100%;display:block}
.mg-me .mg-who{display:flex;flex-direction:column;min-width:0}
.mg-me .mg-who i{font-style:normal;font-size:11px;color:var(--mg-rank,#8b919b);white-space:nowrap}
.mg-me .mg-cash{display:flex;align-items:center;gap:4px;font:italic 900 17px/1 Barlow,Impact,sans-serif;color:#ffce23;white-space:nowrap}
.mg-me.mg-compact .mg-who{display:none}
.mg-me.mg-visitor{border-color:#7fd4ff99;background:linear-gradient(180deg,#11283ae6,#0a1620e6);box-shadow:0 0 18px -8px #7fd4ff}
.mg-me.mg-visitor .mg-cash{font:900 14px/1 'Noto Sans TC','PingFang TC',sans-serif;color:#7fd4ff}
.mg-badge{display:inline-flex;align-items:center;gap:5px;vertical-align:middle;min-width:0}
.mg-badge .mg-face{width:30px;height:30px;border-radius:50%;overflow:hidden;flex:none;border:2px solid var(--mg-rank,#8b919b);background:radial-gradient(circle at 50% 38%,#fff 0,#e9e2f3 60%,#cfc6df 100%)}
.mg-badge .mg-face svg{width:100%;height:100%;display:block}
.mg-badge i{font:normal 900 11px/1.2 'Noto Sans TC','PingFang TC',sans-serif;color:var(--mg-rank,#8b919b);white-space:nowrap;padding:2px 7px;border-radius:99px;background:#0000004d;border:1px solid var(--mg-rank,#8b919b)}
.mg-badge.mg-guest i{color:#04263a;border-color:var(--mg-rank,#7fd4ff);background:var(--mg-rank,#7fd4ff)}
.mg-badge.mg-rainbow i{color:#fff;border-color:#fff8;background:linear-gradient(90deg,#ff3d7f,#ffb000,#3fb950,#2f8cff,#a855f7)}
@media(max-width:520px){.mg-me .mg-who{display:none}}
@media(prefers-reduced-motion:reduce){.mg-reward *{animation:none!important}}
`

function style() {
  if (typeof document === 'undefined' || document.getElementById('mg-reward-css')) return
  const el = document.createElement('style')
  el.id = 'mg-reward-css'
  el.textContent = CSS
  document.head.append(el)
}

// 發獎並回傳結算面板的 HTML；同一場比賽重複呼叫只會發一次錢。
export function payout(info, { shop = '../shop/' } = {}) {
  style()
  if (guest) return `<section class="mg-reward" aria-label="訪客模式">
    <div class="mg-total">訪客模式</div>
    <div class="mg-foot"><span>這場不計貓幣和紀錄。登入後打球就能賺貓幣、買衣服。</span><a href="${signIn()}">登入</a></div>
  </section>`
  const result = closet.reward(info)
  if (!result) return ''
  return `<section class="mg-reward" aria-label="本場獲得貓幣">
    <div class="mg-total"><span class="mg-coin" aria-hidden="true"></span>本場獲得<b data-count="${result.total}">+${fmt(result.total)}</b>貓幣</div>
    <ul>${result.lines.map(line => `<li>${line.label}<b>+${fmt(line.amount)}</b></li>`).join('')}</ul>
    <div class="mg-foot"><span>目前 ${fmt(result.coins)} 貓幣${result.streak >= 2 ? `・${result.streak} 連勝中` : ''}</span><a href="${shop}">去商城花掉</a></div>
  </section>`
}

// 結算面板插入畫面後，讓數字跳動。
let animated = ''
export function animate(root = document) {
  const el = root.querySelector?.('.mg-reward [data-count]')
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const to = Number(el.dataset.count)
  const start = performance.now()
  const step = now => {
    const t = Math.min(1, (now - start) / 900)
    el.textContent = '+' + fmt(to * (1 - (1 - t) ** 3))
    if (t < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

// 把結算面板放進 slot。同一場比賽重複結算（例如每格畫面都呼叫）只發一次錢，也只跳一次數字。
export function settle(slot, info, options) {
  const html = payout(info, options)
  if (!slot || !html) return false
  slot.innerHTML = html
  const key = String(info.key)
  if (animated !== key) {
    animated = key
    animate(slot)
  } else slot.querySelector('.mg-reward').style.animation = 'none'
  return true
}

// 選單上的角色小卡：頭像、暱稱、稱號和貓幣，點了進商城。訪客的寫著訪客，點了去登入。
export function chip({ shop = '../shop/', compact = false } = {}) {
  style()
  const state = closet.read()
  const coins = closet.spendable(state)
  const look = closet.look(state)
  const rank = guest ? GUEST : rankFor(outfitValue(look), look.g)
  const name = closet.nickname() || '小貓'
  const [href, title, about, last] = guest
    ? [signIn(), '登入', `訪客模式：${name}，登入後可以賺貓幣和逛商城`, '訪客・登入']
    : [shop, '貓哥商城', `貓哥商城：${name}，${rank.name}，${fmt(coins)} 貓幣`, `<span class="mg-coin"></span>${short(coins)}`]
  return `<a class="mg-me${compact ? ' mg-compact' : ''}${guest ? ' mg-visitor' : ''}" href="${href}" style="--mg-rank:${rank.color}" aria-label="${about}" title="${title}">
    <span class="mg-face" aria-hidden="true">${renderDoll(look, { anim: false, view: 'bust', label: name })}</span>
    <span class="mg-who" aria-hidden="true">${name.replace(/[<>&"']/g, '')}<i>${rank.name}</i></span>
    <span class="mg-cash" aria-hidden="true">${last}</span>
  </a>`
}

// 在指定容器內放角色小卡，資料改變時自動更新。
export function mountChip(container, options) {
  if (!container) return () => {}
  let name
  const draw = () => { name = closet.nickname(); container.innerHTML = chip(options) }
  draw()
  const stop = closet.subscribe(draw)
  addEventListener('pageshow', draw)
  // 各遊戲的暱稱欄直接存進瀏覽器，不會通知這裡。改完名字馬上重畫，人馬王才看得到錢。
  for (const type of ['change', 'submit']) addEventListener(type, () => setTimeout(() => { if (name !== closet.nickname()) draw() }))
  return stop
}

// 連線房間裡玩家的小頭像和稱號，訪客的稱號換成訪客標籤。造型來自網路，先檢查格式，畫圖時只採用目錄裡有的商品。
export function badge(raw, { label = '', visitor = false } = {}) {
  const look = raw && cleanLook(raw)
  if (!look && !visitor) return ''
  style()
  const rank = visitor ? GUEST : rankFor(outfitValue(look), look.g)
  return `<span class="mg-badge${visitor ? ' mg-guest' : rank.rainbow ? ' mg-rainbow' : ''}" style="--mg-rank:${rank.color}" title="${rank.name}">
    ${look ? `<span class="mg-face" aria-hidden="true">${renderDoll(look, { anim: false, view: 'bust', label: label.replace(/[<>&"']/g, '') })}</span>` : ''}<i>${rank.name}</i></span>`
}

// 只要大頭，給比賽畫面的名牌使用。
export const face = look => renderDoll(cleanLook(look), { anim: false, view: 'bust' })
// 只要稱號（名稱與顏色），給版面比較窄的座位使用。
export function rankOf(raw) {
  const look = raw && cleanLook(raw)
  return look ? rankFor(outfitValue(look), look.g) : null
}

// 線上房間要傳給其他玩家的外觀與暱稱。
export const look = () => closet.look()
export const nickname = () => closet.nickname()
// 在商城換了衣服（另一個分頁也算），球場上的角色跟著換。
export const subscribe = fn => closet.subscribe(fn)
export { rankFor, outfitValue }
