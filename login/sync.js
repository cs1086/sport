// 進度跟著 Google 帳號走。每一頁開場前先看雲端有沒有新的進度，玩的時候有變動就存上去。
import { clear, leaveGuest, read } from './session.js?v=2'
import { dropTicket, load, peek, renew, store } from './cloud.js?v=2'
import { SAVE, crowded, leave, pending, sending, spares, state, stored, swap, take, unsent } from './saves.js?v=2'

export const me = read()
if (me) leaveGuest()
const box = localStorage
const wait = ms => new Promise(done => setTimeout(done, ms))
// 別的分頁可能已經登出或換人，每次等完網路都要再確認。
const mine = () => state(box)?.uid === me.uid

// 改過的欄位照瀏覽器的規矩發通知，遊戲本來就會處理別的分頁改過資料的情形。
function tell(changes) {
  for (const [key, oldValue, newValue] of changes) dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea: box, url: location.href }))
}

// saved：都存好了。waiting：有進度還沒存上去。expired：要重新登入才能繼續存。old：要重新整理，換成新版才能繼續存。
let status = 'saved', next = 0
const watchers = new Set()
export function watch(fn) {
  watchers.add(fn)
  fn(status)
}
function report(now) {
  status = now === 'waiting' && !pending(box) ? 'saved' : now
  for (const fn of watchers) fn(status)
}

async function round(look) {
  for (let left = 4; left && mine(); left--) {
    if (look || crowded(box)) {
      const time = await peek(me.uid)
      if (!mine()) return
      if (time === state(box).time) unsent(box)
      else {
        const cloud = time ? await load(me.uid) : null
        if (mine()) tell(take(box, cloud))
      }
    }
    const news = mine() && pending(box)
    if (!news) return
    const ids = sending(box, news)
    try {
      const time = await store(me.uid, { ...news, ids })
      if (mine()) stored(box, news, ids, time)
      next = Date.now() + 12000 // 連續買東西時，十二秒存一次就好。
      return
    } catch (error) {
      if (error.kind !== 'conflict') throw error
      look = true // 別台裝置剛剛先存了，合在一起再存一次。
    }
  }
}
// 同一個瀏覽器開了幾個分頁，也一次只讓一個分頁存。
const alone = job => navigator.locks ? navigator.locks.request('sport.save', job) : job()
let running = null
export function sync(look = true) {
  return running ??= alone(() => round(look)).then(() => { report('saved'); return true }, error => {
    // 換頁時會先請玩家重新登入，正在玩的這一場不受影響。
    if (error.kind === 'expired') dropTicket()
    next = Date.now() + 30000
    report(['expired', 'old'].includes(error.kind) ? error.kind : 'waiting')
    return false
  }).finally(() => { running = null })
}

// 切到別的 App 或離開頁面時馬上存，不等十二秒。
let leaving = false
async function flush() {
  const news = !leaving && mine() && pending(box)
  if (!news) return
  if (crowded(box)) return sync()
  leaving = true
  const ids = sending(box, news)
  try {
    const time = await store(me.uid, { ...news, ids }, true)
    if (mine()) stored(box, news, ids, time)
  } catch (error) { if (error.kind === 'conflict') sync() } finally { leaving = false }
}

export async function logout() {
  await Promise.race([sync(false), wait(3000)])
  leave(box)
  clear()
}
// 第一次登入時沒選的那一份，之後還可以換回來。
export const others = () => spares(box)
export async function change(index) {
  tell(swap(box, index))
  await Promise.race([sync(false), wait(3000)])
}

// Pages that display a saved character need the actual first sync result,
// even when the game has already started on local progress.
export let initial = Promise.resolve(true)
function start() {
  setInterval(() => {
    if (document.hidden || running || Date.now() < next) return
    if (pending(box)) sync(false)
    else renew().catch(() => { next = Date.now() + 30000 })
  }, 4000)
  document.addEventListener('visibilitychange', () => document.hidden ? flush() : sync())
  addEventListener('pagehide', flush)
  addEventListener('online', () => sync())
  // 別的分頁登出或換了帳號，這一頁也要跟著換。
  addEventListener('storage', event => { if (event.key === SAVE && !mine()) location.reload() })
  addEventListener('pageshow', event => { if (event.persisted) mine() ? sync() : location.reload() })
  initial = sync()
  return Promise.race([initial, wait(2500)])
}
// 登入紀錄和進度對不起來（例如資料只清掉一半），重新登入就會接回來。
function again() {
  clear()
  location.reload()
  return new Promise(() => {})
}
// 遊戲等這個完成才開始。網路太慢就先用這台裝置上的進度，晚一點再合在一起。
export const ready = !me ? initial : mine() ? start() : again()
