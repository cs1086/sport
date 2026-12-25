// 玩家的進度存在貓哥體育的 Firebase：Google 登入換成 Firebase 的通行證，再用通行證讀寫自己那一份。
// 只呼叫 Google 公開的網路介面，不必多下載 Firebase 的程式庫。
import { TICKET } from './session.js?v=1'

const DATA = 'https://firestore.googleapis.com/v1/projects/maoge-baseball-cs1086/databases/(default)/documents'
const DOCS = DATA.slice(DATA.indexOf('projects/'))
// 進度的格式編號。改成舊版網頁讀不懂的內容時加一，還開著的舊網頁就不會動到新的進度。
const FORMAT = 1

// offline：暫時連不上，之後再試。expired：要重新登入。conflict：別台裝置剛剛先存了。old：這個網頁太舊了。
export class CloudError extends Error {
  constructor(kind, detail = '') { super(kind + (detail && ': ' + detail)); this.kind = kind }
}
const EXPIRED = /TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|MISSING_REFRESH_TOKEN|USER_DISABLED|USER_NOT_FOUND|PROJECT_NUMBER_MISMATCH/

async function ask(url, options = {}) {
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 12000)
  let reply, body
  try {
    reply = await fetch(url, { signal: abort.signal, ...options })
    body = await reply.json()
  } catch { throw new CloudError('offline') } finally { clearTimeout(timer) }
  if (reply.ok) return body
  const { status = '', message = '' } = body.error ?? {}
  if (EXPIRED.test(message)) throw new CloudError('expired', message)
  if (['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'ABORTED'].includes(status)) throw new CloudError('conflict', status)
  throw Object.assign(new CloudError('offline', status || message), { code: reply.status })
}
const post = (url, data, headers) => ask(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) })

// 登入服務的網頁金鑰。它不是密碼，只能在這個網站的網址使用；換新時只要改資料庫，不必重新發布網站。
const webKey = async () => (await ask(DATA + '/site/login')).fields.key.stringValue

const issue = (key, uid, token, refresh, seconds) => ({ key, uid, token, refresh, until: Date.now() + seconds * 1000 })

// 用 Google 剛給的身分換通行證。nonce 是原文，Google 那一份裡放的是它的 SHA-256。
export async function signIn(identity, nonce) {
  const key = await webKey()
  const me = await post('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=' + key, {
    postBody: String(new URLSearchParams({ id_token: identity, nonce, providerId: 'google.com' })),
    requestUri: 'http://localhost', returnSecureToken: true, // 必填但用不到，和 Firebase 的程式庫填一樣的。
  })
  return issue(key, me.localId, me.idToken, me.refreshToken, me.expiresIn)
}
export const dropTicket = () => localStorage.removeItem(TICKET)
const ticket = () => { try { return JSON.parse(localStorage.getItem(TICKET)) } catch { return null } }
// 通行證一小時換一次。還有五分鐘以上就直接用，離開頁面的那一刻才來得及存。
async function pass(renew = false) {
  const now = ticket()
  if (!now?.refresh) throw new CloudError('expired')
  if (!renew && now.until - Date.now() > 3e5) return now
  const again = key => ask('https://securetoken.googleapis.com/v1/token?key=' + key, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: now.refresh }),
  })
  let key = now.key, reply
  try { reply = await again(key) } catch (error) {
    // 金鑰換過了，拿新的再試一次。
    if (error.kind !== 'offline' || ![400, 403].includes(error.code)) throw error
    key = await webKey()
    if (key === now.key) throw error
    reply = await again(key)
  }
  const next = issue(key, now.uid, reply.id_token, reply.refresh_token, reply.expires_in)
  // 等待的時候登出了，就不能再把通行證放回去。
  if (ticket()?.refresh === now.refresh) localStorage.setItem(TICKET, JSON.stringify(next))
  return next
}
export const renew = () => pass()

async function documents(path, options = {}) {
  const send = card => ask(DATA + path, { ...options, headers: { Authorization: 'Bearer ' + card.token, ...options.headers } })
  try { return await send(options.ticket ?? await pass()) } catch (error) {
    if (error.code !== 401 || options.ticket) throw error
    return send(await pass(true))
  }
}
const missing = error => { if (error.code === 404) return null; throw error }

// 雲端那一份是什麼時候存的，還沒有就回傳空字串。內容沒變時不必整份下載。
export const peek = async uid => (await documents(`/saves/${uid}?mask.fieldPaths=v`).catch(missing))?.updateTime ?? ''
export async function load(uid, ticket) {
  const saved = await documents('/saves/' + uid, { ticket }).catch(missing)
  if (!saved) return null
  const { v, ids, data } = saved.fields
  if (Number(v.integerValue) > FORMAT) throw new CloudError('old')
  return {
    time: saved.updateTime,
    ids: (ids?.arrayValue.values ?? []).map(value => value.stringValue),
    keys: Object.fromEntries(Object.entries(data?.mapValue.fields ?? {}).map(([key, value]) => [key, value.stringValue])),
  }
}
// 只送改過的欄位。time 是這台裝置上次看到的版本，雲端已經被別台改過就不會寫進去。回傳新的版本。
export async function store(uid, { time, ids, keys, changed }, leaving = false) {
  const fields = Object.fromEntries(changed.filter(key => key in keys).map(key => [key, { stringValue: keys[key] }]))
  const body = JSON.stringify({ writes: [{
    update: { name: `${DOCS}/saves/${uid}`, fields: {
      v: { integerValue: String(FORMAT) }, ids: { arrayValue: { values: ids.map(id => ({ stringValue: id })) } }, data: { mapValue: { fields } } } },
    ...(time ? { updateMask: { fieldPaths: ['v', 'ids', ...changed.map(key => `data.\`${key}\``)] } } : {}),
    currentDocument: time ? { updateTime: time } : { exists: false },
  }] })
  // 離開頁面後還能送完的資料，瀏覽器最多收 64 KB。
  const reply = await documents(':commit', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: leaving && new Blob([body]).size < 6e4 })
  return reply.writeResults[0].updateTime
}
