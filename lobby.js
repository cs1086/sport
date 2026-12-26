const cards = [...document.querySelectorAll('.sport')]
const sound = document.querySelector('#sound')
const help = document.querySelector('dialog')
const music = document.querySelector('#music')
let audio

function refreshSound() {
  let enabled = true
  try { enabled = (localStorage.getItem('sport.sound') ?? localStorage.getItem('rr.sound')) !== 'off' } catch {}
  let withMusic = true
  try {withMusic=(localStorage.getItem('sport.music')??localStorage.getItem('baseball.music'))!=='off'}catch{}
  music.classList.toggle('off',!withMusic)
  music.title=withMusic?'關閉比賽配樂':'開啟比賽配樂'
  music.setAttribute('aria-label',music.title)
  music.setAttribute('aria-pressed',String(withMusic))
  sound.classList.toggle('off', !enabled)
  sound.title = enabled ? '關閉音效' : '開啟音效'
  sound.setAttribute('aria-label', sound.title)
}
function tick() {
  if (sound.classList.contains('off') || !window.AudioContext) return
  audio ??= new AudioContext()
  const tone = audio.createOscillator()
  const volume = audio.createGain()
  const now = audio.currentTime
  tone.frequency.setValueAtTime(530, now)
  tone.frequency.exponentialRampToValueAtTime(880, now + .06)
  volume.gain.setValueAtTime(.08, now)
  volume.gain.exponentialRampToValueAtTime(.001, now + .09)
  tone.connect(volume).connect(audio.destination)
  tone.start(now)
  tone.stop(now + .1)
}
refreshSound()
window.addEventListener('pageshow', refreshSound)
window.addEventListener('storage', refreshSound)
music.addEventListener('click',()=>{
  const on=music.classList.contains('off')
  try {localStorage.setItem('sport.music',on?'on':'off')}catch{}
  refreshSound()
  tick()
})
sound.addEventListener('click', () => {
  const enabled = sound.classList.toggle('off') === false
  try { localStorage.setItem('sport.sound', enabled ? 'on' : 'off') } catch {}
  sound.title = enabled ? '關閉音效' : '開啟音效'
  sound.setAttribute('aria-label', sound.title)
  tick()
})
document.querySelector('#help').addEventListener('click', () => {
  help.showModal()
  tick()
})
for (const card of cards) card.addEventListener('click', tick)
document.addEventListener('keydown', event => {
  if (help.open || event.ctrlKey || event.metaKey || event.altKey) return
  if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return
  event.preventDefault()
  const cols = cards.filter(card => Math.abs(card.offsetTop - cards[0].offsetTop) < 8).length || 1
  const step = { ArrowRight: 1, ArrowDown: cols, ArrowLeft: -1, ArrowUp: -cols }[event.key]
  const current = cards.indexOf(document.activeElement)
  const next = current < 0 ? (step > 0 ? 0 : cards.length - 1) : (current + step + cards.length) % cards.length
  cards[next].focus()
  cards[next].scrollIntoView({ block: 'nearest' })
  tick()
})

// 訪客沒有登入，不發貓幣也不進商城，右上角改成登入的入口。見 scripts/login-gate.mjs。
const me = document.querySelector('#me'), guest = 'guest' in document.documentElement.dataset
if (guest) {
  me.href = './login/'
  me.title = '登入'
  me.setAttribute('aria-label', '訪客模式，登入後可以賺貓幣和逛商城')
  me.querySelector('.shop').textContent = '登入'
  document.querySelector('#me-name').textContent = '訪客'
  document.querySelector('#me-rank').textContent = '不計貓幣和紀錄'
}
// 右上角的角色頭像、稱號與貓幣，順便發每日簽到獎勵。
const short = n => n >= 1e12 ? Math.floor(n / 1e12) + '兆' : n >= 1e8 ? Math.floor(n / 1e8) + '億' : n >= 1e5 ? (n / 1e4).toFixed(n >= 1e6 ? 0 : 1).replace(/\.0$/, '') + '萬' : n.toLocaleString('en-US')
let toastTimer
function toast(html) {
  const el = document.querySelector('#toast')
  el.innerHTML = html
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.hidden = true }, 3600)
}
Promise.all([import('./closet/closet.js?v=8'), import('./closet/doll.js?v=8'), import('./closet/wardrobe.js?v=8')]).then(([closet, { renderDoll }, { rankFor, outfitValue }]) => {
  if (guest) return document.querySelector('#avatar').innerHTML = renderDoll(closet.look(), { anim: false, view: 'bust', label: '訪客' })
  function paint(state = closet.read()) {
    const look = closet.look(state)
    const rank = rankFor(outfitValue(look), look.g)
    const name = closet.nickname() || '小貓'
    const coins = closet.spendable(state)
    me.style.setProperty('--rank', rank.color)
    document.querySelector('#avatar').innerHTML = renderDoll(look, { anim: false, view: 'bust', label: name })
    document.querySelector('#me-name').textContent = name
    document.querySelector('#me-rank').textContent = rank.name
    document.querySelector('#me-coins').textContent = short(coins)
    me.setAttribute('aria-label', `貓哥商城：${name}，${rank.name}，${coins.toLocaleString('en-US')} 貓幣`)
    me.querySelector('.dot')?.remove()
    if (!state.welcomed) me.insertAdjacentHTML('beforeend', '<span class="dot" aria-hidden="true"></span>')
  }
  closet.subscribe(paint)
  window.addEventListener('pageshow', () => paint())
  const state = closet.read()
  const daily = closet.claimDaily()
  const extra = state.welcomed ? closet.takeTopup() : 0
  paint()
  if (extra) toast(`每個人開局都有 <b>${closet.WELCOME.toLocaleString('en-US')}</b> 貓幣！補發 <b>${extra.toLocaleString('en-US')}</b> 入帳`)
  else if (!state.welcomed) toast(`新手禮包 <b>${closet.WELCOME.toLocaleString('en-US')}</b> 貓幣入帳！點頭像進商城`)
  else if (daily) toast(`每日簽到第 ${daily.streak} 天 +${daily.amount.toLocaleString('en-US')} 貓幣`)
}).catch(() => {
  document.querySelector('#me').hidden = true
})

// 最下面顯示登入的 Google 帳戶，還有進度是不是都存好了。本機版不必登入，不會出現。
import('./login/sync.js?v=2').then(({ me, watch, logout, others, change }) => {
  if (!me) return
  const box = document.querySelector('#account'), kept = document.querySelector('#kept'), leave = document.querySelector('#logout')
  box.querySelector('b').textContent = me.name || 'Google 帳戶'
  if (me.picture) {
    const photo = new Image(28, 28)
    photo.alt = ''
    photo.referrerPolicy = 'no-referrer'
    photo.addEventListener('load', () => box.prepend(photo))
    photo.src = me.picture
  }
  const texts = {
    saved: '貓幣、衣服和紀錄都存在這個帳戶', waiting: '還有進度沒存到帳戶，連上網路會自動補存',
    expired: '登入過期了，<a href="./login/">重新登入</a>後會接著存', old: '貓哥體育有新版，<a href="./">重新整理</a>後會接著存',
  }
  watch(status => {
    kept.dataset.status = status
    kept.innerHTML = texts[status]
  })
  leave.addEventListener('click', async () => {
    leave.disabled = true
    leave.textContent = '存檔中'
    try {
      await logout()
      location.replace('./login/')
    } catch {
      leave.disabled = false
      leave.textContent = '登出'
      toast('登出沒有成功，請再按一次')
    }
  })
  const places = { account: '帳戶原本的進度', here: '這個瀏覽器原本的進度', line: ' LINE 裡的進度' }
  const element = (tag, textContent) => Object.assign(document.createElement(tag), { textContent })
  for (const { index, from, coins, clothes, games } of others()) {
    const button = element('button', '')
    button.type = 'button'
    // 一項一項放，換行時才不會把數字和單位拆開。
    button.append(element('b', '換成' + places[from]), ...[`${short(coins)} 貓幣，`, `${clothes} 件衣服，`, `打過 ${games} 場`].map(text => element('span', text)))
    button.addEventListener('click', async () => {
      button.disabled = true
      await change(index)
      location.reload()
    })
    document.querySelector('#spares').append(button)
    document.querySelector('#spares').hidden = false
  }
  box.hidden = document.querySelector('#login-help').hidden = false
}).catch(() => {})
