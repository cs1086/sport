// 玩家的貓幣、衣櫃與角色設定。存在瀏覽器裡，五款遊戲和商城共用同一份資料。
import { byId, items, STARTERS, SKINS, HAIR_COLORS, EYE_COLORS, outfitValue, rankFor, dealsFor } from './wardrobe.js?v=6'

export const KEY = 'sport.closet'
export const NAME_KEY = 'sport.nickname'
// 新手禮包、每日簽到（連續天數）與比賽獎勵。
export const WELCOME = 1000000
export const DAILY = [300, 500, 700, 900, 1200, 1500, 3000]
export const FIRST_WIN = 1500
const MAX_COINS = 999999999
// 暱稱叫「人馬王」的玩家另有一兆貓幣。存檔的 gift 是剩下多少，還沒花過就是整筆。
// 這筆錢和自己的貓幣分開記，改成別的名字就用不到。棒球的球幣在 economy.mjs 有同樣的規則。
export const KING = '人馬王'
export const KING_COINS = 1e12
// 已經領過多少開局貓幣。開局金額調高時，老玩家補發差額；另外存一格，
// 同時開著舊版分頁也不會重複補發。
const START_KEY = 'sport.closet.start', FIRST_START = 12000

let storage = null
try { storage = typeof window === 'undefined' ? null : window.localStorage } catch {}
const listeners = new Set()
let cache = null
let lastReward = null

// 測試時可換成記憶體儲存。
export function useStorage(next) {
  storage = next
  cache = null
  lastReward = null
}

// 以台灣時間換日。
export const dayOf = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10)
const yesterday = t => dayOf(t - 864e5)

function fresh() {
  return {
    v: 1,
    coins: WELCOME,
    owned: [],
    outfits: { m: [...STARTERS.m], f: [...STARTERS.f] },
    profile: { g: 'm', s: 1, h: 0, c: 0, e: 0 },
    stats: { earned: 0, spent: 0, bought: 0, games: 0, wins: 0, streak: 0, best: 0 },
    daily: { day: '', streak: 0, firstWin: '' },
    paid: [],
    log: [],
    welcomed: false,
    topup: 0,
  }
}

const count = (v, max = MAX_COINS) => Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0
const index = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : 0

// 讀到壞掉或被改過的資料時，只保留合理的部分。
function clean(raw) {
  const s = fresh()
  if (!raw || typeof raw !== 'object') return s
  s.coins = count(raw.coins)
  if (Number.isInteger(raw.gift) && raw.gift >= 0 && raw.gift <= KING_COINS) s.gift = raw.gift
  // 認不得的衣服可能是在別台裝置用新版買的。留著才不會存檔時弄丟，只是還不能穿。
  s.owned = [...new Set(Array.isArray(raw.owned) ? raw.owned.filter(id => /^[mf]-[\w-]{1,60}$/.test(id) && !byId.get(id)?.starter) : [])]
  for (const g of ['m', 'f']) {
    const list = Array.isArray(raw.outfits?.[g]) ? raw.outfits[g] : STARTERS[g]
    const slots = new Map()
    for (const id of list) {
      const item = byId.get(id)
      if (item && item.g === g && (item.starter || s.owned.includes(id))) slots.set(item.slot, id)
    }
    if (slots.has('set')) slots.delete('top'), slots.delete('bottom')
    s.outfits[g] = [...slots.values()]
  }
  const p = raw.profile ?? {}
  s.profile = { g: p.g === 'f' ? 'f' : 'm', s: index(p.s, SKINS.length), h: index(p.h, 6), c: index(p.c, HAIR_COLORS.length), e: index(p.e, EYE_COLORS.length) }
  for (const k of Object.keys(s.stats)) s.stats[k] = count(raw.stats?.[k], Number.MAX_SAFE_INTEGER)
  const d = raw.daily ?? {}
  s.daily = { day: typeof d.day === 'string' ? d.day.slice(0, 10) : '', streak: count(d.streak, 9999), firstWin: typeof d.firstWin === 'string' ? d.firstWin.slice(0, 10) : '' }
  s.paid = Array.isArray(raw.paid) ? raw.paid.filter(k => typeof k === 'string').slice(-30) : []
  s.log = Array.isArray(raw.log) ? raw.log.filter(e => e && typeof e.note === 'string' && Number.isFinite(e.amount)).slice(-40) : []
  s.welcomed = !!raw.welcomed
  s.topup = count(raw.topup)
  return s
}

function raise(state) {
  let had = WELCOME
  try { had = Number(storage?.getItem(START_KEY)) || FIRST_START } catch {}
  if (had >= WELCOME) return state
  state.coins = count(state.coins + WELCOME - had)
  state.topup += WELCOME - had
  log(state, WELCOME - had, '開局貓幣補發')
  return state
}

export function read() {
  let raw = null
  try { raw = storage?.getItem(KEY) } catch {}
  if (cache && cache.raw === raw) return structuredClone(cache.state)
  let parsed = null
  try { parsed = raw ? JSON.parse(raw) : null } catch {}
  const state = raw ? raise(clean(parsed)) : fresh()
  cache = { raw, state }
  return structuredClone(state)
}

function write(state) {
  const raw = JSON.stringify(state)
  try {
    storage?.setItem(START_KEY, String(WELCOME))
    storage?.setItem(KEY, raw)
  } catch {}
  cache = { raw, state: structuredClone(state) }
  for (const fn of listeners) fn(structuredClone(state))
}

// 每次修改都重新讀一次，避免和其他分頁互相覆蓋。
function update(change) {
  const state = read()
  const result = change(state)
  write(state)
  return result
}

function log(state, amount, note) {
  state.log.push({ t: Date.now(), amount, note })
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40)
}

function earn(state, amount, note) {
  if (amount <= 0) return
  state.coins = count(state.coins + amount)
  state.stats.earned += amount
  log(state, amount, note)
}

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key !== KEY && event.key !== NAME_KEY && event.key !== null) return
    const state = read()
    for (const fn of listeners) fn(state)
  })
}

export const owns = (state, id) => !!byId.get(id)?.starter || state.owned.includes(id)

// 目前角色的外觀，也是線上傳給其他玩家的資料。
export function look(state = read()) {
  const { g, s, h, c, e } = state.profile
  return { g, s, h, c, e, o: [...state.outfits[g]] }
}

export function value(state = read()) {
  return outfitValue(look(state))
}

export function rank(state = read()) {
  return rankFor(value(state), state.profile.g)
}

// 暱稱和各款遊戲共用；還沒設定時沿用棒球或籃球以前存的名字。
const tidy = name => [...String(name ?? '').replace(/[<>&"'`\p{Cc}\p{Cf}]/gu, '').trim()].slice(0, 12).join('')
export function nickname() {
  try {
    const own = storage?.getItem(NAME_KEY)
    if (own != null) return tidy(own)
    return tidy(storage?.getItem('sunportName') || JSON.parse(storage?.getItem('rr.profile') ?? 'null')?.name)
  } catch { return '' }
}
// 現在能花的貓幣：自己的，加上人馬王還沒花完的。
export const giftOf = state => nickname() === KING ? state.gift ?? KING_COINS : 0
export const spendable = (state = read()) => state.coins + giftOf(state)

// 在商城改名時各留一張字條，棒球和籃球開啟時才換上新名字。足球、排球會自動存下
// 預設暱稱，直接共用會蓋掉老玩家原本的名字，連全服排行榜上的也一起改掉。
export const RENAMED = 'sport.renamed.'
export function setNickname(name) {
  const clean = tidy(name)
  try {
    storage?.setItem(NAME_KEY, clean)
    if (clean) for (const game of ['baseball', 'basketball']) storage?.setItem(RENAMED + game, clean)
  } catch {}
  for (const fn of listeners) fn(read())
  return clean
}

// 今天的特價。回傳 Map：商品編號 → { off, price }。
export function deals(day = dayOf()) {
  const map = new Map()
  for (const g of ['m', 'f']) for (const { id, off } of dealsFor(day, g)) {
    const item = byId.get(id)
    map.set(id, { off, price: Math.round(item.price * (100 - off) / 1000) * 10 })
  }
  return map
}

export const priceOf = (id, day = dayOf()) => deals(day).get(id)?.price ?? byId.get(id)?.price ?? Infinity

export function buy(ids, day = dayOf()) {
  const list = [...new Set(Array.isArray(ids) ? ids : [ids])]
  return update(state => {
    const want = list.map(id => byId.get(id)).filter(Boolean).filter(item => !owns(state, item.id))
    if (!want.length) return { ok: false, reason: list.every(id => byId.has(id)) ? 'owned' : 'missing' }
    const sale = deals(day)
    const total = want.reduce((sum, item) => sum + (sale.get(item.id)?.price ?? item.price), 0)
    const have = spendable(state)
    if (total > have) return { ok: false, reason: 'coins', need: total - have, total }
    const gift = giftOf(state), paid = Math.min(gift, total)
    if (paid) state.gift = gift - paid
    state.coins -= total - paid
    state.owned.push(...want.map(item => item.id))
    state.stats.spent += total
    state.stats.bought += want.length
    log(state, -total, want.length === 1 ? '購買 ' + want[0].name : `購買 ${want.length} 件商品`)
    return { ok: true, items: want, total, coins: spendable(state) }
  })
}

// 穿上或脫下。性別不同或還沒買的衣服不能穿。
export function equip(id) {
  return update(state => {
    const item = byId.get(id)
    if (!item) return { ok: false, reason: 'missing' }
    const g = state.profile.g
    if (item.g !== g) return { ok: false, reason: 'gender' }
    if (!owns(state, id)) return { ok: false, reason: 'locked' }
    const outfit = state.outfits[g]
    if (outfit.includes(id)) {
      state.outfits[g] = outfit.filter(x => x !== id)
      return { ok: true, worn: false }
    }
    state.outfits[g] = outfit.filter(x => {
      const other = byId.get(x)
      if (other.slot === item.slot) return false
      if (item.slot === 'set' && (other.slot === 'top' || other.slot === 'bottom')) return false
      if ((item.slot === 'top' || item.slot === 'bottom') && other.slot === 'set') return false
      return true
    })
    state.outfits[g].push(id)
    return { ok: true, worn: true }
  })
}

// 一次換上整套（試穿後買下時使用）。只會穿上同性別且已擁有的衣服。
export function wear(ids, g) {
  return update(state => {
    const gender = g ?? state.profile.g
    const slots = new Map()
    for (const id of ids) {
      const item = byId.get(id)
      if (item && item.g === gender && owns(state, id)) slots.set(item.slot, id)
    }
    if (slots.has('set')) slots.delete('top'), slots.delete('bottom')
    state.outfits[gender] = [...slots.values()]
    return state.outfits[gender]
  })
}

export function setProfile(patch) {
  return update(state => {
    const p = state.profile
    if (patch.g === 'm' || patch.g === 'f') p.g = patch.g
    if ('s' in patch) p.s = index(patch.s, SKINS.length)
    if ('h' in patch) p.h = index(patch.h, 6)
    if ('c' in patch) p.c = index(patch.c, HAIR_COLORS.length)
    if ('e' in patch) p.e = index(patch.e, EYE_COLORS.length)
    return { ...p }
  })
}

export function welcome() {
  return update(state => {
    if (state.welcomed) return 0
    state.welcomed = true
    state.topup = 0
    log(state, WELCOME, '新手禮包')
    return WELCOME
  })
}

// 剛補發的開局貓幣，畫面通知一次就清掉。
export function takeTopup() {
  if (!read().topup) return 0
  return update(state => {
    const amount = state.topup
    state.topup = 0
    return amount
  })
}

// 每日簽到：連續登入天數越多，獎勵越高，第七天起每天 3,000。
export function claimDaily(now = Date.now()) {
  return update(state => {
    const today = dayOf(now)
    if (state.daily.day === today) return null
    const streak = state.daily.day === yesterday(now) ? state.daily.streak + 1 : 1
    const amount = DAILY[Math.min(streak, DAILY.length) - 1]
    state.daily.day = today
    state.daily.streak = streak
    earn(state, amount, `每日簽到第 ${streak} 天`)
    return { amount, streak, coins: spendable(state), next: DAILY[Math.min(streak + 1, DAILY.length) - 1] }
  })
}

export const dailyReady = (state = read(), now = Date.now()) => state.daily.day !== dayOf(now)

// 比賽結束發貓幣。key 是這場比賽的編號，同一場只會發一次。
// mode：cpu 電腦對戰、online 線上、local 同機雙人（只給參加獎）。
// perf 是 0～1 的表現分數；level 是電腦難度 0～2。
export function reward({ game = '', key, won = false, draw = false, perf = 0, mode = 'cpu', level = 1, now = Date.now() } = {}) {
  const id = String(key ?? game + now)
  if (lastReward?.id === id) return lastReward.result
  const result = update(state => {
    if (state.paid.includes(id)) return null
    state.paid.push(id)
    if (state.paid.length > 30) state.paid.splice(0, state.paid.length - 30)
    const lines = []
    const add = (label, amount) => { if (amount > 0) lines.push({ label, amount: Math.round(amount / 10) * 10 }) }
    state.stats.games++
    if (mode === 'local') {
      add('友誼賽參加獎', 200)
    } else {
      add(won ? '勝利獎金' : draw ? '平手獎金' : '參賽獎金', won ? 800 : draw ? 450 : 300)
      add('表現加成', Math.max(0, Math.min(1, perf)) * 700)
      const base = lines.reduce((sum, line) => sum + line.amount, 0)
      if (mode === 'cpu' && level >= 2) add('困難電腦加成', base * .5)
      else if (mode === 'cpu' && level === 1) add('普通電腦加成', base * .2)
      if (mode === 'online') add('線上對戰加成', 400)
      if (won) {
        state.stats.wins++
        state.stats.streak++
        state.stats.best = Math.max(state.stats.best, state.stats.streak)
        if (state.stats.streak >= 2) add(`${state.stats.streak} 連勝`, Math.min(5, state.stats.streak - 1) * 250)
        const today = dayOf(now)
        if (state.daily.firstWin !== today) {
          state.daily.firstWin = today
          add('每日首勝', FIRST_WIN)
        }
      } else if (!draw) state.stats.streak = 0
    }
    const total = lines.reduce((sum, line) => sum + line.amount, 0)
    earn(state, total, (game ? game + ' ' : '') + (mode === 'local' ? '友誼賽' : won ? '勝利' : draw ? '平手' : '比賽'))
    return { lines, total, coins: spendable(state), streak: state.stats.streak }
  })
  lastReward = { id, result }
  return result
}

// 收藏進度：已擁有的件數（含基本款）。
export function collection(state = read(), g) {
  const list = items.filter(item => !g || item.g === g)
  const have = list.filter(item => owns(state, item.id)).length
  return { have, total: list.length }
}
