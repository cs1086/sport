// Google 登入的共用部分：登入頁、大廳和每一頁最前面的守門程式都用這裡的規則。
export const KEY = 'sport.login'
export const TICKET = KEY + '.ticket' // 讀寫雲端進度的通行證，見 cloud.js。沒有它就算沒登入。
export const KEEP = 30 * 864e5 // 三十天沒來就要重新登入，常來的人會一直延長。
export const GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth'
// 訪客模式只記在這個分頁：GUEST 有值就是訪客，GUEST.xxx 是訪客的名字和音效這類設定。
// 遊戲頁由 scripts/login-gate.mjs 換成假的存檔區，訪客玩的東西不會留下來。
export const GUEST = 'sport.guest'
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com']
const PHOTO = /^https:\/\/[\w-]+\.googleusercontent\.com\//
const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
const random = () => hex(crypto.getRandomValues(new Uint8Array(16)))

export function read(storage = globalThis.localStorage, now = Date.now()) {
  try {
    const me = JSON.parse(storage.getItem(KEY))
    return me.until > now && typeof me.uid === 'string' && storage.getItem(TICKET) ? me : null
  } catch { return null }
}
export function save({ uid, name, picture }, ticket, storage = globalThis.localStorage, now = Date.now()) {
  storage.setItem(TICKET, JSON.stringify(ticket))
  storage.setItem(KEY, JSON.stringify({ uid, name, picture, until: now + KEEP }))
}
export function clear(storage = globalThis.localStorage) {
  storage.removeItem(TICKET)
  storage.removeItem(KEY)
}

export const enterAsGuest = (tab = globalThis.sessionStorage) => tab.setItem(GUEST, '1')
export function leaveGuest(tab = globalThis.sessionStorage) {
  for (const key of Object.keys(tab)) if (key === GUEST || key.startsWith(GUEST + '.')) tab.removeItem(key)
}

// 登入後要回去的網址。只接受這個網站裡面的頁面，其他一律回大廳。
export function target(value, root) {
  const home = new URL(root)
  try {
    const url = new URL(value || home, home)
    if (url.origin === home.origin && url.pathname.startsWith(home.pathname) &&
      !url.pathname.startsWith(home.pathname + 'login/')) return url.href
  } catch {}
  return home.href
}

// 只要名字和大頭貼，不要電子郵件，也不能存取帳戶裡的任何資料。
// Google 只看得到 nonce 的雜湊（seal），原文留著換通行證時證明是同一次登入。
export async function attempt(to, make = random) {
  const nonce = make()
  const seal = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))))
  return { state: make(), nonce, seal, to }
}
export function request({ clientId, redirect, state, seal }) {
  return GOOGLE + '?' + new URLSearchParams({
    client_id: clientId, redirect_uri: redirect, response_type: 'id_token', response_mode: 'fragment',
    scope: 'openid profile', state, nonce: seal, prompt: 'select_account',
  })
}

function claims(token) {
  try {
    const text = atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(text, c => c.charCodeAt(0))))
  } catch { return null }
}
// 讀 Google 放在網址 # 後面的答覆。state 和 nonce 都是這個分頁剛剛才產生的，對得上就是這一次的登入，
// 所以不看時間，手機時鐘不準的人也能登入。身分的真假由 Firebase 核對簽章。
export function answer(hash, pending, clientId) {
  const reply = new URLSearchParams(hash.replace(/^#/, ''))
  if (!reply.has('state')) return null
  if (!pending?.state || reply.get('state') !== pending.state) return { problem: 'stale' }
  if (reply.has('error')) return { problem: reply.get('error') === 'access_denied' ? 'cancelled' : 'refused' }
  const identity = reply.get('id_token'), c = claims(identity)
  if (!c || c.aud !== clientId || c.nonce !== pending.seal || !ISSUERS.includes(c.iss) || typeof c.sub !== 'string') return { problem: 'refused' }
  const text = value => typeof value === 'string' ? value : ''
  return { identity, profile: { name: text(c.name).slice(0, 60), picture: PHOTO.test(text(c.picture)) ? c.picture : '' } }
}

// Google 不讓人在 App 的內建瀏覽器裡登入。回傳 App 名稱，一般瀏覽器回傳空字串。
export function insideApp(agent, standalone = false) {
  const app = [['LINE', /\bLine\//i], ['Messenger', /MessengerForiOS|Orca-Android|FB_IAB\/MESSENGER/i], ['Instagram', /Instagram/i], ['Threads', /Barcelona/],
    ['Facebook', /FBAN|FBAV|FB_IAB/], ['TikTok', /musical_ly|TikTok|BytedanceWebview/i], ['微信', /MicroMessenger/i], ['X', /Twitter for i/]].find(([, look]) => look.test(agent))
  if (app) return app[0]
  if (/Android/.test(agent) && /; wv\)/.test(agent)) return '這個 App'
  // iPhone 的瀏覽器一定會自稱 Safari。加到主畫面的網站不會，但它可以登入。
  return /iPhone|iPad|iPod/.test(agent) && !/Safari\//.test(agent) && !standalone ? '這個 App' : ''
}
// 請 App 改用手機的瀏覽器打開同一個網址。
export function outside(address, agent) {
  const url = new URL(address)
  if (/\bLine\//i.test(agent)) url.searchParams.set('openExternalBrowser', '1')
  else if (/Android/.test(agent)) return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.slice(0, -1)};end`
  else if (/iPhone|iPad|iPod/.test(agent)) return 'x-safari-' + url.href
  return url.href
}
