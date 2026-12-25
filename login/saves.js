// 跟著 Google 帳號走的進度。五款遊戲和商城照舊讀寫自己的欄位，這些欄位永遠放目前登入的帳號的資料。
// SAVE 另外記著資料是誰的、上次和雲端一致時的樣子，才分得出後來是哪一邊改過。
export const SAVE = 'sport.save'
const FOLLOW = /^(sport\.(closet|closet\.start|nickname)|sunport\.(career\.1|drills\.1\.\w+|rank\.[\w.]+)|rr\.profile)$/
// 只留在這台裝置，但換帳號時也要收走：打到一半的比賽、舊版存檔、還沒套用的新暱稱。
const STAY = /^(sunport\.(career|game)\.1\..+|sunport\.game\.1|sunportName|sport\.renamed\.\w+)$/

const parse = text => { try { return JSON.parse(text) } catch { return null } }
const number = value => Number.isFinite(value) ? value : 0
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('')

export function collect(storage, ...looks) {
  if (!looks.length) looks = [FOLLOW]
  return Object.fromEntries(Object.keys(storage).filter(key => looks.some(look => look.test(key))).map(key => [key, storage.getItem(key)]))
}
export function state(storage) {
  const now = parse(storage.getItem(SAVE))
  return typeof now?.uid === 'string' ? { device: random(), time: '', base: {}, ids: [], sent: [], spares: [], ...now } : null
}
const remember = (storage, now) => storage.setItem(SAVE, JSON.stringify(now))

// 換成另一份進度，回傳改過的欄位。
export function put(storage, keys) {
  const changes = []
  for (const key of new Set([...Object.keys(collect(storage)), ...Object.keys(keys)])) {
    const before = storage.getItem(key), after = keys[key] ?? null
    if (before === after || !FOLLOW.test(key) || after !== null && typeof after !== 'string') continue
    if (after === null) storage.removeItem(key)
    else storage.setItem(key, after)
    changes.push([key, before, after])
  }
  return changes
}

// 給玩家認的重點。只是看過大廳、領過簽到，不算有進度。
export function summary(keys) {
  const closet = parse(keys['sport.closet']), career = parse(keys['sunport.career.1'])
  const logs = Array.isArray(closet?.log) ? closet.log : []
  return {
    coins: number(closet?.coins), clothes: closet?.owned?.length || 0,
    games: Math.max(number(closet?.stats?.games), number(career?.totals?.games)),
    last: Math.max(0, ...logs.map(entry => number(entry?.t))),
  }
}
export function played(keys) {
  const { clothes, games } = summary(keys), career = parse(keys['sunport.career.1'])
  return clothes > 0 || games > 0 || number(career?.xp) > 0 || number(career?.coins) > 0 || Object.keys(keys).some(key => key.startsWith('sunport.drills.'))
}

// 兩台裝置都改過同一份資料時怎麼合。was 是分開之前的樣子。
function closet(was, here, there) {
  const add = pick => Math.max(0, number(pick(there)) + number(pick(here)) - number(pick(was)))
  const all = (a, b) => [...new Set([...a ?? [], ...b ?? []])]
  const same = (a, b) => a.t === b.t && a.note === b.note
  const totals = Object.fromEntries(['earned', 'spent', 'bought', 'games', 'wins'].map(name => [name, add(s => s.stats?.[name])]))
  const day = [here.daily, there.daily].sort((a, b) => (b?.day ?? '').localeCompare(a?.day ?? ''))[0]
  return {
    ...here, coins: add(s => s.coins), owned: all(there.owned, here.owned),
    stats: { ...here.stats, ...totals, best: Math.max(number(here.stats?.best), number(there.stats?.best)) },
    daily: { ...day, firstWin: [here.daily?.firstWin ?? '', there.daily?.firstWin ?? ''].sort()[1] },
    paid: all(there.paid, here.paid).slice(-30),
    log: [...there.log ?? [], ...(here.log ?? []).filter(entry => !there.log?.some(other => same(other, entry)))].sort((a, b) => a.t - b.t).slice(-40),
  }
}
function days(here, there) {
  const best = new Map()
  for (const row of [...there, ...here]) {
    const known = best.get(row.day)
    best.set(row.day, known ? { ...(row.total > known.total ? row : known), rounds: Math.max(row.rounds, known.rounds) } : row)
  }
  return [...best.values()].sort((a, b) => b.day.localeCompare(a.day)).slice(0, 31)
}
function both(key, base, mine, theirs) {
  const [was, here, there] = [base, mine, theirs].map(parse)
  // 排行榜的憑證跟著帳號，一個帳號只有一個名次。
  if (key.startsWith('sunport.rank.')) return theirs
  if (!here || !there) return mine
  if (key === 'sport.closet') return was ? JSON.stringify(closet(was, here, there)) : theirs
  // 棒球生涯的球季、配點和球幣互相牽連，不能拆開相加，留經驗比較多的那一份；一樣多就留版本新的。
  if (key === 'sunport.career.1') return (number(there.xp) - number(here.xp) || number(there.version) - number(here.version)) > 0 ? theirs : mine
  if (key.endsWith('.ten')) return JSON.stringify(days(here, there))
  if (key.startsWith('sunport.drills.')) {
    const later = key.endsWith('.daily') ? (there.day ?? '').localeCompare(here.day ?? '') : 0
    return later > 0 || later === 0 && there.score > here.score ? theirs : mine
  }
  return mine
}
function settle(key, base, mine, theirs) {
  if (mine === base || mine === theirs) return theirs
  if (theirs === base) return mine
  if (mine === undefined || theirs === undefined) return mine ?? theirs
  try { return both(key, base, mine, theirs) } catch { return mine }
}
export const merge = (base, mine, theirs) => Object.fromEntries([...new Set([...Object.keys(mine), ...Object.keys(theirs)])]
  .map(key => [key, settle(key, base[key], mine[key], theirs[key])]).filter(([, value]) => value !== undefined))

// 沒有用到的進度放在旁邊，最多留兩份。
const spare = (now, from, keys) => { if (played(keys)) now.spares = [{ from, keys }, ...now.spares].slice(0, 2) }

// 收下雲端的版本，回傳這台裝置上改過的欄位。
export function take(storage, cloud) {
  const now = state(storage), mine = collect(storage)
  // 雲端是空的：保留這台的進度，下一次存檔會整份放上去。
  if (!cloud) {
    remember(storage, { ...now, time: '', ids: [], base: {}, sent: [] })
    return []
  }
  // 雲端已經包含這台送出、卻沒等到回音的那一次，就從那一次算起，才不會重複加。
  const mark = [...now.sent].reverse().find(sent => cloud.ids.includes(sent.id))
  const base = Object.fromEntries(Object.entries({ ...now.base, ...mark?.change }).filter(([, value]) => value !== null))
  let next = merge(base, mine, cloud.keys)
  // 兩台裝置各自帶著進度第一次登入，先存的那一份算這個帳號的，另一份留著可以換。
  if (!Object.keys(base).length && played(mine) && played(cloud.keys)) {
    next = cloud.keys
    spare(now, 'here', mine)
  }
  remember(storage, { ...now, time: cloud.time, ids: cloud.ids, base: cloud.keys, sent: [] })
  return put(storage, next)
}
// 這台裝置還沒存到雲端的內容，沒有就回傳 null。
export function pending(storage) {
  const now = state(storage)
  if (!now) return null
  const keys = collect(storage)
  const changed = [...new Set([...Object.keys(keys), ...Object.keys(now.base)])].filter(key => keys[key] !== now.base[key])
  return changed.length ? { time: now.time, keys, changed } : null
}
// 送出之前先記下編號和改了什麼。頁面關掉就等不到回音，下次才認得出是自己存的。
export function sending(storage, { keys, changed }, at = Date.now()) {
  const now = state(storage), id = now.device + '.' + random()
  const change = Object.fromEntries(changed.map(key => [key, keys[key] ?? null]))
  remember(storage, { ...now, sent: [...now.sent, { id, change, at }] })
  // 每台裝置只留最後一次的編號，別台再存多少次，這台還是認得出自己存過什麼。
  return [...now.ids.filter(other => !other.startsWith(now.device + '.')), id].slice(-20)
}
// 沒等到回音的紀錄不能丟，不然會重複加。記太多次的時候要先看過雲端才能再送。
export const crowded = storage => state(storage).sent.length > 5
// 看過雲端，版本沒變，之前送的都沒有送到。上一頁離開時才送出的可能還在路上，一分鐘內的先留著。
export function unsent(storage, at = Date.now()) {
  const now = state(storage)
  remember(storage, { ...now, sent: now.sent.filter(sent => at - sent.at < 6e4) })
}
export function stored(storage, { keys }, ids, time) {
  const now = state(storage)
  // 等回音的時候已經收下更新的版本，這一次就不算了。
  if (now.sent.some(sent => sent.id === ids[ids.length - 1])) remember(storage, { ...now, time, ids, base: keys, sent: [] })
}

// 登出或換人：資料收進這個帳號自己的抽屜，同一個人回來時再拿出來。
export function leave(storage) {
  const now = state(storage), keys = collect(storage, FOLLOW, STAY)
  if (!now) return
  storage.setItem(SAVE + '.' + now.uid, JSON.stringify({ ...now, keys, left: Date.now() }))
  for (const key of [SAVE, ...Object.keys(keys)]) storage.removeItem(key)
  // 共用的電腦最多留四個帳號，最久沒來的先清掉。
  const drawers = Object.keys(storage).filter(key => key.startsWith(SAVE + '.')).map(key => [key, number(parse(storage.getItem(key))?.left)])
  for (const [key] of drawers.sort((a, b) => b[1] - a[1]).slice(4)) storage.removeItem(key)
}
// 登入完成：這個瀏覽器換成 uid 的進度。cloud 是雲端那一份，還沒有就是 null。
export function arrive(storage, uid, cloud) {
  if (state(storage) && state(storage).uid !== uid) leave(storage)
  let loose = {}
  if (!state(storage)) {
    const { keys, left, ...kept } = parse(storage.getItem(SAVE + '.' + uid)) ?? {}
    // 全新的帳號直接接著用這裡的進度。帳號已經有進度時，登入前在這裡玩出來的放在旁邊給玩家選。
    if (cloud || keys) {
      loose = collect(storage)
      put(storage, keys ?? {})
      for (const [key, value] of Object.entries(keys ?? {})) storage.setItem(key, value)
    }
    remember(storage, { from: cloud || keys ? 'account' : 'here', ...kept, uid })
    storage.removeItem(SAVE + '.' + uid)
  }
  take(storage, cloud)
  offer(storage, 'here', loose)
}
// 請玩家考慮另一份進度。LINE 帶來的有編號，同一份只問一次。
export function offer(storage, from, keys, id) {
  const now = state(storage)
  if (!played(keys) || id && now.carried === id) return
  spare(now, from, keys)
  remember(storage, { ...now, ask: true, ...(id ? { carried: id } : {}) })
}
export const spares = storage => state(storage).spares.map(({ from, keys }, index) => ({ index, from, ...summary(keys) }))
// 要請玩家選的時候回傳每一份的重點，第一份是帳號現在的。不必選就是 null。
export function choices(storage) {
  const now = state(storage), mine = collect(storage), others = spares(storage)
  if (!now.ask) return null
  if (played(mine)) return [{ index: -1, from: now.from, ...summary(mine) }, ...others]
  if (others.length > 1) return others
  // 帳號裡還沒有東西，也只有一份可以用，就不必問。
  swap(storage, 0)
  return null
}
// 換成旁邊的那一份，原本的放到旁邊。找不到那一份就維持現在的進度。
export function swap(storage, index) {
  const { ask, ...now } = state(storage), chosen = now.spares[index], mine = collect(storage)
  if (!chosen) {
    remember(storage, now)
    return []
  }
  now.spares = now.spares.filter(other => other !== chosen)
  spare(now, now.from, mine)
  remember(storage, { ...now, from: chosen.from })
  return put(storage, chosen.keys)
}
