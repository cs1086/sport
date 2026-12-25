import { clientId } from './config.js?v=2'
import { read, save, target, attempt, request, answer, insideApp, outside, enterAsGuest } from './session.js?v=2'
import { signIn, load } from './cloud.js?v=2'
import { arrive, choices, offer, state, swap } from './saves.js?v=2'
import { pack, unpack } from './carry.js?v=2'

const $ = id => document.getElementById(id)
const page = location.origin + location.pathname.replace(/index\.html$/, ''), root = new URL('../', page).href
const WAIT = 'sport.login.wait', CARRY = 'sport.login.carry' // 去 Google 的這段時間，記著要回哪一頁、從 LINE 帶來什麼。
const query = new URLSearchParams(location.search), agent = navigator.userAgent
const app = insideApp(agent, navigator.standalone)
const names = { baseball: '棒球', basketball: '籃球', soccer: '足球', volleyball: '排球', fight: '貓哥格鬥' }, SHOP = root + 'shop/'
const messages = {
  cancelled: '你取消了登入。再按一次就能登入，也可以先用訪客試玩。',
  stale: '這次登入隔太久了，請再按一次。',
  refused: 'Google 沒有完成登入，請再試一次。',
  blocked: '瀏覽器擋住了網站資料，沒辦法記住登入。請離開無痕模式或允許 Cookie，再重新整理。',
  offline: '目前沒有網路，連上之後再按一次。',
  cloud: '暫時讀不到你的進度，請過一會兒再按一次。',
  old: '貓哥體育有新版，請重新整理這一頁再登入。',
}

// 一句一句放進畫面，換行時才不會把詞拆開。
const element = (tag, textContent) => Object.assign(document.createElement(tag), { textContent })
const phrases = text => (text.match(/[^，。]+[，。]?/g) ?? []).map(part => element('span', part))
const write = (id, text) => $(id).replaceChildren(...phrases(text))
function say(text = '') {
  write('problem', text)
  $('problem').hidden = !text
}
function welcome(to) {
  const url = new URL(to), sport = names[url.pathname.slice(new URL(root).pathname.length).split('/')[0]]
  const room = url.searchParams.get('room')?.trim().toUpperCase()
  if (sport && /^[A-Z0-9]{4,8}$/.test(room ?? '')) {
    $('title').textContent = `朋友約你打${sport.replace('貓哥', '')}`
    write('lead', `登入或訪客試玩，都會直接進房間 ${room}。`)
  } else if (to.startsWith(SHOP)) write('lead', '商城要登入才能逛，訪客會先回大廳。')
  else if (sport) write('lead', `登入或訪客試玩，都會直接進入${sport}。`)
}
// App 的內建瀏覽器不能登入，改請手機的瀏覽器打開。
async function leaveApp(to) {
  const bag = app === 'LINE' ? await pack(localStorage).catch(() => '') : ''
  const link = outside(page + '?to=' + encodeURIComponent(to.slice(location.origin.length)), agent) + (bag ? '#carry=' + bag : '')
  $('title').textContent = '請用瀏覽器開啟'
  write('lead', `${app} 裡面不能用 Google 登入。用手機的瀏覽器打開就能登入${bag ? '，貓幣、衣服和球員會一起帶過去' : ''}。`)
  write('note', '沒有反應的話，點畫面上的「⋯」選單，選擇用瀏覽器開啟。訪客試玩不會留下貓幣和紀錄，也不能逛商城。')
  $('google').hidden = true
  $('outside').href = link
  document.querySelector('.away').hidden = false
  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(to)
      $('copy').textContent = '已複製，貼到瀏覽器打開'
    } catch {
      $('address').value = to
      $('address').hidden = false
      $('address').select()
    }
  })
  if (app === 'LINE' && !query.has('openExternalBrowser')) location.replace(link)
}

// 帳號和這個瀏覽器各有一份進度時，請玩家選一份。
const places = { account: '帳戶裡的進度', here: '這個瀏覽器的進度', line: 'LINE 裡的進度' }
function choose(list) {
  $('title').textContent = '要用哪一份進度？'
  write('lead', '帳戶只能放一份。沒選的先留在這個瀏覽器，之後可以在大廳的說明裡換回來。')
  document.body.classList.add('choose')
  return new Promise(done => $('saves').replaceChildren(...list.map(({ index, from, coins, clothes, games, last }) => {
    const card = element('button', ''), more = element('p', '')
    card.type = 'button'
    more.append(...phrases(`${clothes} 件衣服，打過 ${games.toLocaleString('zh-TW')} 場`))
    card.append(element('b', places[from]), element('strong', coins.toLocaleString('zh-TW') + ' 貓幣'), more,
      element('small', last ? new Date(last).toLocaleDateString('zh-TW', { month: 'long', day: 'numeric' }) + '玩過' : ''))
    card.addEventListener('click', () => done(index))
    return card
  })))
}

let usable = false, waiting = null
try {
  for (const box of [sessionStorage, localStorage]) {
    box.setItem(WAIT + '.test', '1')
    box.removeItem(WAIT + '.test')
  }
  usable = true
  waiting = JSON.parse(sessionStorage.getItem(WAIT))
} catch {}

const reply = answer(location.hash, waiting, clientId), bag = new URLSearchParams(location.hash.slice(1)).get('carry')
// 身分資料和帶來的進度都不留在網址列。
if (location.hash) history.replaceState(null, '', location.pathname + location.search)
if (usable && reply) sessionStorage.removeItem(WAIT)
if (usable && bag) sessionStorage.setItem(CARRY, bag)
const to = target((reply && waiting?.to) || query.get('to'), root)

// 登入的帳號就位以後，把 LINE 帶來的進度也拿出來，需要的話請玩家選。
async function settle() {
  const saved = sessionStorage.getItem(CARRY)
  sessionStorage.removeItem(CARRY)
  if (saved) await unpack(saved).then(({ id, keys }) => offer(localStorage, 'line', keys, id)).catch(() => {})
  const list = choices(localStorage)
  if (list) swap(localStorage, await choose(list))
}
function go() {
  document.body.className = 'in ready'
  write('lead', '登入成功，正在進場。')
  location.replace(to)
}
async function finish({ identity, profile }) {
  document.body.classList.add('in')
  write('lead', '正在讀取你的進度。')
  const ticket = await signIn(identity, waiting.nonce)
  arrive(localStorage, ticket.uid, await load(ticket.uid, ticket))
  await settle()
  save({ uid: ticket.uid, ...profile }, ticket)
  go()
}
function ready(problem) {
  document.body.className = 'ready'
  welcome(to)
  say(usable ? messages[problem] : messages.blocked)
  $('google').disabled = !usable || !clientId
}
$('guest').disabled = !usable
$('guest').addEventListener('click', () => {
  enterAsGuest()
  location.replace(to.startsWith(SHOP) ? root : to)
})
$('google').addEventListener('click', async () => {
  if (!navigator.onLine) return say(messages.offline)
  const wait = await attempt(to)
  sessionStorage.setItem(WAIT, JSON.stringify(wait))
  location.href = request({ clientId, redirect: page, ...wait })
})

const me = usable && read()
if (me && state(localStorage)?.uid === me.uid) await settle().then(go)
else if (app) await leaveApp(to)
else if (usable && reply?.profile) await finish(reply).catch(error => { console.error(error); ready(error.kind === 'old' ? 'old' : navigator.onLine ? 'cloud' : 'offline') })
else ready(reply?.problem)
document.body.classList.add('ready')
