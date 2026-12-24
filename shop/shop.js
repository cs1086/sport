// 貓哥商城：逛街、試穿、購買、衣櫃與角色設定。
import { items, byId, CATEGORIES, TIERS, RANKS, GENDERS, HAIR_STYLES, SKINS, HAIR_COLORS, EYE_COLORS, STARTERS, rankFor, outfitValue } from '../closet/wardrobe.js?v=5'
import { renderDoll, renderItem, DOLL_CSS } from '../closet/doll.js?v=5'
import * as closet from '../closet/closet.js?v=5'
import { MODES, entranceMode, setEntranceMode } from '../closet/entrance.js?v=5'
import { makeCard } from './showoff.js?v=5'
import { createFittingRoom } from './fitting-room.js?v=5'

const $ = selector => document.querySelector(selector)
const fmt = n => Math.round(n).toLocaleString('en-US')
const esc = text => String(text).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
const coin = '<span class="coin" aria-hidden="true"></span>'
const priceTag = (n, old) => `<span class="price">${coin}${old ? `<s>${fmt(old)}</s>` : ''}${fmt(n)}</span>`
const SLOT_NAME = { hat: '帽子', face: '臉部飾品', neck: '頸部飾品', back: '背部飾品', wrist: '手腕飾品', top: '上衣', bottom: '下衣', set: '套裝', socks: '襪子', shoes: '鞋子', gloves: '手套', bat: '球棒' }
const BADGE = { hot: 'HOT', new: 'NEW', limited: '限定' }
const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg>'
const BIG = 4800

document.head.insertAdjacentHTML('beforeend', `<style>${DOLL_CSS}</style>`)

let state = closet.read()
let sale = closet.deals()
let today = closet.dayOf()
let tab = 'shop'
let browse = state.profile.g
const filter = { cat: 'all', tier: -1, sort: 'hot', unowned: false, afford: false }
const trying = new Map()
const room = createFittingRoom({ figure: $('#figure'), canvas: $('#model'), zoom: $('#zoom') })
let justTried = null // 剛試穿的部位，真人模型會推近或轉身給你看
let selected = null
let shownCoins = closet.spendable(state)

// ---------- 小工具 ----------

const thumbs = new Map()
function thumb(item) {
  if (!thumbs.has(item.id)) thumbs.set(item.id, renderItem(item))
  return thumbs.get(item.id)
}
const lazy = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue
    const el = entry.target
    el.innerHTML = thumb(byId.get(el.dataset.thumb))
    lazy.unobserve(el)
  }
}, { rootMargin: '300px 0px' })
function hydrate(root) {
  root.querySelectorAll('[data-thumb]').forEach(el => { if (!el.firstChild) lazy.observe(el) })
}

const priceNow = item => sale.get(item.id)?.price ?? item.price
const mine = item => item.g === state.profile.g
const isWorn = item => mine(item) && state.outfits[item.g].includes(item.id)
const owns = item => closet.owns(state, item.id)
const name = () => closet.nickname() || '小貓'
const cash = () => closet.spendable(state)

let toastTimer
function toast(text, kind = '') {
  const el = $('#toast')
  el.textContent = text
  el.className = 'toast ' + kind
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.hidden = true }, 2600)
}

// ---------- 音效 ----------

const sfx = (() => {
  let audio
  const enabled = () => {
    try { return (localStorage.getItem('sport.sound') ?? localStorage.getItem('rr.sound')) !== 'off' } catch { return true }
  }
  function tone(freq, at, length, type = 'triangle', volume = .07) {
    if (!enabled() || !window.AudioContext) return
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    const now = audio.currentTime + at
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    gain.gain.setValueAtTime(.0001, now)
    gain.gain.exponentialRampToValueAtTime(volume, now + .012)
    gain.gain.exponentialRampToValueAtTime(.0001, now + length)
    osc.connect(gain).connect(audio.destination)
    osc.start(now)
    osc.stop(now + length + .02)
  }
  const scale = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093, 2637]
  return {
    enabled,
    tick() { tone(880, 0, .05, 'square', .025) },
    soft() { tone(620, 0, .08, 'sine', .05); tone(930, .05, .08, 'sine', .04) },
    error() { tone(240, 0, .14, 'sawtooth', .04); tone(180, .1, .2, 'sawtooth', .04) },
    coin() { tone(1318.5, 0, .09, 'square', .03); tone(1975.5, .07, .18, 'square', .03) },
    buy(tier) {
      const count = 3 + tier
      for (let i = 0; i < count; i++) tone(scale[i % scale.length], i * .075, .32, 'triangle', .06)
      if (tier >= 3) for (let i = 0; i < 6; i++) tone(2637 + i * 220, .35 + i * .05, .12, 'sine', .025)
      if (tier >= 5) for (let i = 0; i < 4; i++) tone(scale[i] / 2, .5 + i * .12, .5, 'sawtooth', .02)
    },
  }
})()

function soundButton() {
  const on = sfx.enabled()
  const el = $('#sound')
  el.classList.toggle('off', !on)
  el.title = on ? '關閉音效' : '開啟音效'
  el.setAttribute('aria-label', el.title)
}

// ---------- 預覽外觀 ----------

function put(slots, slot, id) {
  if (slot === 'set') slots.delete('top'), slots.delete('bottom')
  if (slot === 'top' || slot === 'bottom') slots.delete('set')
  slots.set(slot, id)
}
const viewGender = () => tab === 'shop' ? browse : state.profile.g
function previewLook() {
  const g = viewGender()
  const base = g === state.profile.g ? state.outfits[g] : STARTERS[g]
  const slots = new Map(base.map(id => [byId.get(id).slot, id]))
  if (tab === 'shop') for (const [slot, id] of trying) put(slots, slot, id)
  return { ...state.profile, g, o: [...slots.values()] }
}
function tryOn(item) {
  if (item.slot === 'set') trying.delete('top'), trying.delete('bottom')
  if (item.slot === 'top' || item.slot === 'bottom') trying.delete('set')
  trying.set(item.slot, item.id)
  justTried = item.slot
}

// ---------- 舞台 ----------

function renderWallet() {
  const el = $('#coins')
  // 人馬王的餘額有十幾位數，手機頁首要換小一點的字。
  const show = n => { el.textContent = fmt(n); $('#wallet').classList.toggle('long', n >= 1e9) }
  const from = shownCoins, to = cash()
  shownCoins = to
  if (from === to) return show(to)
  if (to > from) { $('#wallet').classList.remove('bump'); void $('#wallet').offsetWidth; $('#wallet').classList.add('bump') }
  const start = performance.now()
  const step = now => {
    const t = Math.min(1, (now - start) / 650)
    show(from + (to - from) * (1 - (1 - t) ** 3))
    if (t < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

function renderStage() {
  const look = previewLook()
  $('#doll').innerHTML = renderDoll(look, { anim: true, label: `${name()}的紙娃娃` })
  room.dress(look, justTried)
  justTried = null
  const real = closet.look(state)
  const worth = outfitValue(real)
  const rank = rankFor(worth, state.profile.g)
  $('#name').textContent = name()
  const chip = $('#rank')
  chip.textContent = rank.name
  chip.style.setProperty('--rank', rank.color)
  chip.classList.toggle('rainbow', rank.rainbow)
  chip.setAttribute('aria-label', `目前稱號：${rank.name}，查看全部稱號`)
  $('.stage').className = 'stage r' + rank.index
  $('#worth').textContent = fmt(worth)
  const span = rank.next ? (worth - rank.min) / (rank.next - rank.min) : 1
  $('#meter').style.width = Math.max(2, Math.min(100, span * 100)) + '%'
  $('#next').innerHTML = rank.next ? `再增加 <b>${fmt(rank.next - worth)}</b> 身價，就能成為「<b>${esc(rank.nextName)}</b>」` : '你已經是全場最閃耀的存在！'

  const box = $('#try')
  const list = tab === 'shop' ? [...trying.values()].map(id => byId.get(id)) : []
  if (!list.length) { box.hidden = true; return }
  const need = list.filter(item => !owns(item))
  const cost = need.reduce((sum, item) => sum + priceNow(item), 0)
  const after = look.g === state.profile.g ? outfitValue(look) : 0
  const afterRank = rankFor(after, look.g)
  box.hidden = false
  box.innerHTML = `<p>試穿 <b>${list.length}</b> 件${need.length ? `・未擁有 <b>${need.length}</b> 件` : ''}${after > worth ? `，穿上後身價 <b>${fmt(after)}</b>${afterRank.index > rank.index ? `，升級為「<b>${esc(afterRank.name)}</b>」！` : ''}` : ''}</p>
    <div class="row">${need.length ? `<button class="gold" data-act="buy-all">${priceTag(cost)} ${need.length > 1 ? '全部買下' : '買下'}</button>` : look.g === state.profile.g ? '<button class="gold" data-act="wear-all">全部穿上</button>' : ''}<button data-act="reset">還原</button></div>`
}

// ---------- 商品卡 ----------

function card(item, { deal = true } = {}) {
  const tier = TIERS[item.tier]
  const own = owns(item)
  const worn = own && isWorn(item)
  const off = deal ? sale.get(item.id) : null
  const price = off?.price ?? item.price
  const label = `${item.name}，${tier.name}${SLOT_NAME[item.slot]}，${own ? (worn ? '穿著中' : '已擁有') : fmt(price) + ' 貓幣'}`
  const cached = thumbs.get(item.id)
  return `<button class="item t${item.tier}" style="--tc:${tier.color}" data-id="${item.id}" aria-pressed="${selected === item.id}" aria-label="${esc(label)}">
    <span class="thumb" data-thumb="${item.id}">${cached ?? ''}</span>
    ${item.badge ? `<span class="badge ${item.badge}">${BADGE[item.badge]}</span>` : ''}
    ${off && !own ? `<span class="badge sale">-${off.off}%</span>` : ''}
    ${worn ? '<span class="state">穿著中</span>' : own ? '<span class="state own">已擁有</span>' : ''}
    <span class="name">${esc(item.name)}</span>
    <span class="meta"><span class="tier-tag">${tier.name}</span>${own ? '' : priceTag(price, off && item.price)}</span>
  </button>`
}

// 購買或穿脫後只更新卡片上的狀態，不重畫縮圖。
function patchCards() {
  const focused = document.activeElement
  document.querySelectorAll('.item[data-id]').forEach(el => {
    const item = byId.get(el.dataset.id)
    if (filter.unowned && tab === 'shop' && owns(item) && el.closest('#grid')) { el.remove(); return }
    const tmp = document.createElement('template')
    tmp.innerHTML = card(item, { deal: tab === 'shop' }).trim()
    const next = tmp.content.firstChild
    next.querySelector('.thumb').replaceWith(el.querySelector('.thumb'))
    el.replaceWith(next)
    if (focused === el) next.focus()
  })
}

// ---------- 商城分頁 ----------

function filtered() {
  let list = items.filter(item => item.g === browse && !item.starter)
  if (filter.cat !== 'all') list = list.filter(item => item.cat === filter.cat)
  if (filter.tier >= 0) list = list.filter(item => item.tier === filter.tier)
  if (filter.unowned) list = list.filter(item => !owns(item))
  const have = cash()
  if (filter.afford) list = list.filter(item => owns(item) || priceNow(item) <= have)
  const badge = item => ({ limited: 3, hot: 2, new: 1 })[item.badge] ?? 0
  const by = {
    hot: (a, b) => (sale.has(b.id) - sale.has(a.id)) || badge(b) - badge(a) || b.tier - a.tier || b.price - a.price,
    high: (a, b) => priceNow(b) - priceNow(a),
    low: (a, b) => priceNow(a) - priceNow(b),
    tier: (a, b) => b.tier - a.tier || priceNow(a) - priceNow(b),
  }[filter.sort]
  return list.sort(by)
}

function clockText() {
  const now = Date.now()
  const next = Date.parse(closet.dayOf(now) + 'T00:00:00+08:00') + 864e5
  const s = Math.max(0, Math.floor((next - now) / 1000))
  return [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':')
}

function renderShop() {
  const g = browse
  const pool = items.filter(item => item.g === g && !item.starter)
  const picks = [...sale.keys()].map(id => byId.get(id)).filter(item => item.g === g)
  const list = filtered()
  const cats = [['all', '全部'], ...CATEGORIES.map(c => [c.id, c.name])]
  const chip = (attr, value, label, pressed, extra = '') => `<button class="chip${extra}" ${attr}="${value}" aria-pressed="${pressed}">${label}</button>`
  $('#shop').innerHTML = `
    <section class="banner" aria-labelledby="deal-title">
      <div class="deal-head"><h2 id="deal-title">今日特賣 <small>台灣時間午夜換一批</small></h2><span class="clock" id="clock" aria-label="特賣剩餘時間">${clockText()}</span></div>
      <div class="deals">${picks.map(item => card(item)).join('')}</div>
    </section>
    <div class="filters">
      <div class="toolbar">
        <div class="gender" role="group" aria-label="男裝或女裝">${chip('data-browse', 'm', '男裝', g === 'm')}${chip('data-browse', 'f', '女裝', g === 'f')}</div>
        <select id="sort" aria-label="排序">${[['hot', '推薦'], ['high', '價格高到低'], ['low', '價格低到高'], ['tier', '稀有度']].map(([v, l]) => `<option value="${v}"${filter.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        ${chip('data-toggle', 'unowned', '未擁有', filter.unowned)}${chip('data-toggle', 'afford', '買得起', filter.afford)}
        <span class="count">${list.length} 件</span>
      </div>
      <div class="row-scroll" role="group" aria-label="分類">${cats.map(([id, label]) => chip('data-cat', id, `${label}<i>${id === 'all' ? pool.length : pool.filter(item => item.cat === id).length}</i>`, filter.cat === id)).join('')}</div>
      <div class="row-scroll" role="group" aria-label="稀有度">${chip('data-tier', -1, '全部稀有度', filter.tier === -1)}${TIERS.map(t => `<button class="chip tier" style="--tc:${t.color}" data-tier="${t.id}" aria-pressed="${filter.tier === t.id}">${t.name}</button>`).join('')}</div>
    </div>
    ${g !== state.profile.g ? `<p class="notice">正在逛${g === 'f' ? '女裝' : '男裝'}。${GENDERS[state.profile.g]}角色不能穿${g === 'f' ? '女裝' : '男裝'}，可以先買下收藏，到「角色設定」切換成${GENDERS[g]}就能穿。</p>` : ''}
    <div class="grid" id="grid">${list.map(item => card(item)).join('') || '<p class="empty">沒有符合條件的商品</p>'}</div>`
  hydrate($('#shop'))
}

// ---------- 衣櫃分頁 ----------

function renderCloset() {
  const g = state.profile.g
  const other = g === 'm' ? 'f' : 'm'
  const owned = items.filter(item => item.g === g && owns(item))
  const otherCount = items.filter(item => item.g === other && !item.starter && owns(item)).length
  const all = closet.collection(state, g)
  const bars = CATEGORIES.map(c => {
    const list = items.filter(item => item.g === g && item.cat === c.id)
    const have = list.filter(owns).length
    return `<div>${c.name}<b>${have}<small> / ${list.length}</small></b><i style="--p:${(have / list.length * 100).toFixed(1)}%"></i></div>`
  }).join('')
  $('#closet').innerHTML = `
    <h2>${GENDERS[g]}衣櫃 <small>收藏 ${all.have} / ${all.total} 件，點一下穿上或脫下</small></h2>
    <div class="collection">${bars}</div>
    ${CATEGORIES.map(c => {
      const list = owned.filter(item => item.cat === c.id).sort((a, b) => b.tier - a.tier || b.price - a.price)
      return list.length ? `<h2>${c.name} <small>${list.length} 件</small></h2><div class="grid">${list.map(item => card(item, { deal: false })).join('')}</div>` : ''
    }).join('')}
    ${otherCount ? `<p class="hint">另外收藏了 ${otherCount} 件${other === 'f' ? '女裝' : '男裝'}，切換成${GENDERS[other]}角色才能穿。</p>` : ''}
    <p class="hint"><button class="chip" data-act="basic">換回基本款</button></p>`
  hydrate($('#closet'))
}

// ---------- 角色設定分頁 ----------

let drawing = false
function renderMe() {
  const p = state.profile
  // 重畫時留住暱稱欄的焦點、選取範圍和還沒存的字。
  const typing = $('#nick'), active = document.activeElement === typing
  const draft = typing && (active || typing.value !== typing.defaultValue) && { value: typing.value, at: active && [typing.selectionStart, typing.selectionEnd] }
  drawing = true
  const swatch = (attr, i, color, label, pressed) => `<button class="swatch" style="--c:${color}" ${attr}="${i}" aria-pressed="${pressed}" aria-label="${label}" title="${label}"></button>`
  $('#me').innerHTML = `<div class="me">
    <section><h3>性別</h3>
      <div class="genders" role="group" aria-label="性別">${['m', 'f'].map(g => `<button data-gender="${g}" aria-pressed="${p.g === g}">${renderDoll({ ...p, g, o: state.outfits[g] }, { anim: false, view: 'bust', label: GENDERS[g] })}${GENDERS[g]}<small>${closet.collection(state, g).have} 件${g === 'f' ? '女裝' : '男裝'}</small></button>`).join('')}</div>
      <p class="hint">男生和女生的衣服分開收藏，角色只能穿自己性別的衣服。切換性別會換上該性別上次的穿搭。</p>
    </section>
    <section class="field"><h3><label for="nick">暱稱</label></h3><input id="nick" maxlength="12" value="${esc(closet.nickname())}" placeholder="小貓" autocomplete="nickname"><p class="hint">棒球、籃球、足球和排球的球員暱稱會一起更新。</p></section>
    <section><h3>膚色</h3><div class="swatches" role="group" aria-label="膚色">${SKINS.map((c, i) => swatch('data-skin', i, c, `膚色 ${i + 1}`, p.s === i)).join('')}</div></section>
    <section><h3>髮型</h3><div class="styles" role="group" aria-label="髮型">${HAIR_STYLES[p.g].map((label, i) => `<button class="chip" data-hair="${i}" aria-pressed="${p.h === i}">${label}</button>`).join('')}</div></section>
    <section><h3>髮色</h3><div class="swatches" role="group" aria-label="髮色">${HAIR_COLORS.map(([label, c], i) => swatch('data-color', i, c, label, p.c === i)).join('')}</div></section>
    <section><h3>眼睛顏色</h3><div class="swatches" role="group" aria-label="眼睛顏色">${EYE_COLORS.map(([label, c], i) => swatch('data-eye', i, c, label, p.e === i)).join('')}</div></section>
    <section><h3>上場動畫</h3><div class="styles" role="group" aria-label="上場動畫">${Object.entries(MODES).map(([id, label]) => `<button class="chip" data-entrance="${id}" aria-pressed="${entranceMode() === id}">${label}</button>`).join('')}</div>
      <p class="hint">棒球、籃球、足球和排球輪到你上場時，角色會穿著身上的造型走進球場。</p></section>
  </div>`
  drawing = false
  if (!draft) return
  const nick = $('#nick')
  nick.value = draft.value
  if (draft.at) { nick.focus({ preventScroll: true }); nick.setSelectionRange(...draft.at) }
}
// 按 Enter、點別處或切換分頁都會存；defaultValue 是上次存好的名字，同一次修改只存一次。
function saveNick(input) {
  if (drawing || input.value === input.defaultValue) return
  const value = closet.setNickname(input.value)
  input.value = input.defaultValue = value
  const gift = closet.giftOf(state)
  if (gift) sfx.coin()
  toast(value ? `暱稱改為「${value}」${gift ? `，專屬貓幣 +${fmt(gift)}` : ''}` : '已清除暱稱', gift ? 'gain' : '')
}

// ---------- 單品詳情 ----------

function renderDetail() {
  const el = $('#detail')
  const item = selected && byId.get(selected)
  if (!item) { el.hidden = true; return }
  const tier = TIERS[item.tier]
  const own = owns(item)
  const off = sale.get(item.id)
  const price = priceNow(item)
  const worn = own && isWorn(item)
  const tried = trying.get(item.slot) === item.id
  const actions = []
  if (!own) actions.push(`<button class="gold" data-act="buy">${priceTag(price, off && item.price)} 購買</button>`)
  else if (mine(item)) actions.push(`<button class="${worn ? '' : 'gold'}" data-act="equip">${worn ? '脫下' : '穿上'}</button>`)
  if (tab === 'shop' && item.g === browse && !worn) actions.push(`<button data-act="try">${tried ? '取消試穿' : '試穿'}</button>`)
  const notes = []
  if (!mine(item)) notes.push(`${GENDERS[item.g]}專屬，切換成${GENDERS[item.g]}角色才能穿`)
  if (!own && price > cash()) notes.push(`還差 ${fmt(price - cash())} 貓幣`)
  el.style.setProperty('--tc', tier.color)
  el.innerHTML = `<button class="close" data-act="close" aria-label="關閉詳情">${X}</button>
    <span class="thumb" style="--tc:${tier.color}">${thumb(item)}</span>
    <div><h3>${esc(item.name)}<small>${tier.name}・${SLOT_NAME[item.slot]}${item.g !== state.profile.g ? '・' + GENDERS[item.g] : ''}</small></h3><p>${esc(item.desc)}</p>${notes.map(n => `<div class="lock">${n}</div>`).join('')}</div>
    <div class="actions">${actions.join('')}</div>`
  el.hidden = false
}

// ---------- 對話框 ----------

let onClose = null
// 同一個對話框換內容時不關閉，避免舊的 close 事件誤觸新的回呼。
function dialog(html, done, { className = '', tc } = {}) {
  const el = $('#dialog')
  el.className = className
  if (tc) el.style.setProperty('--tc', tc)
  el.innerHTML = `<button class="close-x" value="close" aria-label="關閉">${X}</button>` + html
  onClose = done
  if (!el.open) {
    el.returnValue = ''
    el.showModal()
  }
}
$('#dialog').addEventListener('click', event => {
  const el = $('#dialog')
  const r = el.getBoundingClientRect()
  const outside = event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom
  if (event.target === el && outside) return el.close('close')
  const button = event.target.closest('button[value]')
  if (button) el.close(button.value)
})
$('#dialog').addEventListener('close', () => {
  const done = onClose
  onClose = null
  done?.($('#dialog').returnValue)
})

function confirmBuy(list, total) {
  return new Promise(resolve => {
    const one = list.length === 1 ? list[0] : null
    const tier = TIERS[Math.max(...list.map(item => item.tier))]
    dialog(`${one ? `<span class="thumb big-thumb" style="--tc:${tier.color}">${thumb(one)}</span>` : ''}
      <h2 id="dialog-title">${one ? '確定買下？' : `一次買下 ${list.length} 件？`}</h2>
      <p>${one ? `<b style="color:${tier.color}">${tier.name}</b> ${esc(one.name)}` : list.map(item => esc(item.name)).join('、')}</p>
      <div class="sum"><div><span>價格</span>${priceTag(total)}</div><div><span>目前貓幣</span>${priceTag(cash())}</div><div><span>購買後</span>${priceTag(cash() - total)}</div></div>
      <div class="buttons"><button value="no">再想想</button><button class="gold" value="yes">買下！</button></div>`, value => resolve(value === 'yes'), { tc: tier.color })
  })
}

function broke(total) {
  sfx.error()
  dialog(`<h2 id="dialog-title">貓幣不足</h2>
    <p>還差 <b>${fmt(total - cash())}</b> 貓幣。上場比賽就能賺貓幣，越厲害賺越多！</p>
    <ul><li>比賽勝利<b>+800 起</b></li><li>表現加成<b>最多 +700</b></li><li>每日首勝<b>+${fmt(closet.FIRST_WIN)}</b></li><li>連勝加成<b>每場最多 +1,250</b></li><li>每日簽到<b>最高 +${fmt(closet.DAILY.at(-1))}</b></li></ul>
    <div class="buttons"><button value="ok">知道了</button><button class="gold" value="play">去比賽賺貓幣</button></div>`, value => {
    if (value === 'play') location.href = '../'
  })
}

function burst(color) {
  const el = $('#dialog')
  const colors = [color, '#ffce23', '#ffffff', '#ff8fb1', '#7dd3fc']
  for (let i = 0; i < 34; i++) {
    const dot = document.createElement('i')
    dot.className = 'burst'
    const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 180
    dot.style.cssText = `--c:${colors[i % colors.length]};--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r}px;--r:${Math.random() * 720}deg;animation-delay:${Math.random() * .15}s`
    el.append(dot)
  }
}

function celebrate(list, wearList) {
  const best = list.reduce((a, b) => b.tier > a.tier || (b.tier === a.tier && b.price > a.price) ? b : a)
  const tier = TIERS[best.tier]
  const wearable = (wearList ?? list).filter(mine)
  dialog(`<div class="rays" aria-hidden="true"></div>
    <div class="label">${tier.en}</div>
    <span class="thumb big-thumb" style="--tc:${tier.color}">${renderItem(best, { anim: true })}</span>
    <h2 id="dialog-title">${list.length > 1 ? `入手 ${list.length} 件！` : '入手成功！'}</h2>
    <p><b style="color:${tier.color}">${tier.name}</b> ${esc(best.name)}${list.length > 1 ? ` 等 ${list.length} 件` : ''}已收進${GENDERS[best.g]}衣櫃${mine(best) ? '' : `，切換成${GENDERS[best.g]}角色就能穿`}</p>
    <div class="buttons">${wearable.length ? '<button class="gold" value="wear">立即穿上</button>' : ''}<button value="ok">繼續逛</button></div>`, value => {
    if (value === 'wear') wearItems(wearable)
  }, { className: 'win', tc: tier.color })
  burst(tier.color)
}

// ---------- 動作 ----------

function wearItems(list) {
  const g = state.profile.g
  const slots = new Map(state.outfits[g].map(id => [byId.get(id).slot, id]))
  for (const item of list) if (item.g === g && owns(item)) put(slots, item.slot, item.id)
  closet.wear([...slots.values()])
  for (const item of list) if (trying.get(item.slot) === item.id) trying.delete(item.slot)
  sfx.soft()
  toast('換上新造型了！')
}

async function purchase(ids, wearList) {
  const list = ids.map(id => byId.get(id)).filter(item => item && !owns(item))
  if (!list.length) return
  const total = list.reduce((sum, item) => sum + priceNow(item), 0)
  if (total > cash()) return broke(total)
  if (total >= BIG || list.length > 1) {
    if (!await confirmBuy(list, total)) return
  }
  const result = closet.buy(list.map(item => item.id))
  if (!result.ok) return result.reason === 'coins' ? broke(result.total) : toast('購買失敗，請再試一次')
  sfx.buy(Math.max(...list.map(item => item.tier)))
  celebrate(result.items, wearList)
}

function equip(item) {
  const result = closet.equip(item.id)
  if (result.ok) {
    sfx.soft()
    if (trying.get(item.slot) === item.id && !result.worn) trying.delete(item.slot)
    return
  }
  sfx.error()
  if (result.reason === 'gender') toast(`${GENDERS[item.g]}專屬，請先到「角色設定」切換成${GENDERS[item.g]}`)
  else if (result.reason === 'locked') toast('還沒擁有這件，先買下才能穿')
}

function pick(id) {
  const item = byId.get(id)
  if (!item) return
  sfx.tick()
  if (tab === 'closet') {
    selected = id
    equip(item)
    return
  }
  if (selected === id) {
    if (trying.get(item.slot) === id) trying.delete(item.slot)
    selected = null
  } else {
    selected = id
    if (item.g === viewGender() && !isWorn(item)) tryOn(item)
  }
  document.querySelectorAll('.item[aria-pressed=true]').forEach(el => el.setAttribute('aria-pressed', 'false'))
  document.querySelectorAll(`.item[data-id="${id}"]`).forEach(el => el.setAttribute('aria-pressed', String(selected === id)))
  renderStage()
  renderDetail()
}

function setTab(next) {
  tab = next
  for (const name of ['shop', 'closet', 'me']) {
    const button = $('#tab-' + name)
    button.setAttribute('aria-selected', String(name === next))
    button.tabIndex = name === next ? 0 : -1
    $('#' + name).hidden = name !== next
  }
  selected = null
  renderTab()
  renderStage()
  renderDetail()
}

function renderTab() {
  if (tab === 'shop') renderShop()
  else if (tab === 'closet') renderCloset()
  else renderMe()
}

// ---------- 其他對話框 ----------

function rankList() {
  const worth = closet.value(state)
  const now = rankFor(worth, state.profile.g)
  dialog(`<h2 id="dialog-title">稱號一覽</h2><p>全身穿搭的總價就是你的身價。身價越高稱號越威風，連線對戰時房間裡的其他玩家也看得到，還能做成炫耀卡分享給朋友！</p>
    <ul>${RANKS.map((r, i) => `<li class="${i === now.index ? 'on' : ''}"><span class="badge-inline" style="color:${r.color}">${esc(typeof r.name === 'string' ? r.name : r.name[state.profile.g])}</span><b>${r.min ? fmt(r.min) + ' 起' : '起點'}</b></li>`).join('')}</ul>
    <div class="buttons"><button class="gold" value="ok">去逛逛</button></div>`, value => { if (value === 'ok' && tab !== 'shop') setTab('shop') })
}

function walletLog() {
  const s = state.stats
  const gift = closet.giftOf(state)
  const recent = [...state.log].reverse().slice(0, 12)
  dialog(`<h2 id="dialog-title">貓幣收支</h2>
    <div class="sum"><div><span>目前貓幣</span>${priceTag(cash())}</div>${gift ? `<div><span>其中人馬王專屬</span>${priceTag(gift)}</div>` : ''}<div><span>累積賺得</span>${priceTag(s.earned)}</div><div><span>累積花費</span>${priceTag(s.spent)}</div><div><span>買過的商品</span><b>${fmt(s.bought)} 件</b></div><div><span>最高連勝</span><b>${s.best} 場</b></div><div><span>連續簽到</span><b>${state.daily.streak} 天</b></div></div>
    <ul>${recent.map(e => `<li><span>${esc(e.note)}</span><b style="color:${e.amount >= 0 ? '#7ee2a0' : '#ff9db6'}">${e.amount >= 0 ? '+' : ''}${fmt(e.amount)}</b></li>`).join('') || '<li>還沒有紀錄</li>'}</ul>
    <div class="buttons"><button value="ok">關閉</button></div>`)
}

async function brag() {
  sfx.tick()
  const look = closet.look(state)
  const worth = outfitValue(look)
  const rank = rankFor(worth, look.g)
  const top = look.o.map(id => byId.get(id)).filter(item => item.price > 0).sort((a, b) => b.price - a.price)
  const all = closet.collection(state, look.g)
  dialog(`<h2 id="dialog-title">炫耀卡</h2><p>產生中…</p>`)
  let canvas
  try {
    const photo = await room.photo(look, 1000, 1507)
    canvas = await makeCard({ photo, svg: renderDoll(look, { anim: false, view: 'card' }), name: name(), rank, worth, top, have: all.have, total: all.total, gender: look.g })
  } catch {
    toast('炫耀卡產生失敗')
    $('#dialog').close('close')
    return
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
  const url = URL.createObjectURL(blob)
  const file = new File([blob], 'maoge-showoff.png', { type: 'image/png' })
  const share = navigator.canShare?.({ files: [file] })
  dialog(`<h2 id="dialog-title">炫耀卡</h2><img class="share-img" src="${url}" alt="${esc(name())}的炫耀卡：${esc(rank.name)}，身價 ${fmt(worth)}">
    <div class="buttons"><button value="save" class="${share ? '' : 'gold'}">下載圖片</button>${share ? '<button class="gold" value="share">分享</button>' : ''}</div>`, async value => {
    if (value === 'save') {
      const a = document.createElement('a')
      a.href = url
      a.download = 'maoge-showoff.png'
      a.click()
    }
    if (value === 'share') {
      try { await navigator.share({ files: [file], title: '貓哥體育炫耀卡', text: `我是「${rank.name}」，身價 ${fmt(worth)}！` }) } catch {}
    }
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  })
}

function welcomeDialog(daily) {
  sfx.coin()
  dialog(`<div class="rays" aria-hidden="true"></div><div class="label">WELCOME</div>
    <h2 id="dialog-title">新手禮包 ${fmt(closet.WELCOME)} 貓幣！</h2>
    <p>歡迎來到貓哥商城！先挑幾件喜歡的衣服吧。${daily ? `今天簽到再送 <b>${fmt(daily.amount)}</b> 貓幣。` : ''}</p>
    <ul><li>比賽勝利、表現好都能賺貓幣</li><li>每天第一場勝利再加 <b>${fmt(closet.FIRST_WIN)}</b></li><li>越稀有的衣服越貴，也越閃亮</li><li>穿得越貴，稱號越威風</li></ul>
    <div class="buttons"><button class="gold" value="ok">開始逛街</button></div>`, null, { className: 'win', tc: '#ffce23' })
  burst('#ffce23')
}

// ---------- 事件 ----------

document.addEventListener('click', event => {
  const target = event.target.closest('button, [data-act]')
  if (!target || target.closest('dialog')) return
  const d = target.dataset
  if (d.id) return pick(d.id)
  if (d.browse) {
    if (browse !== d.browse) { browse = d.browse; trying.clear(); selected = null }
    sfx.tick()
    renderShop(); renderStage(); renderDetail()
    return
  }
  if (d.cat) { filter.cat = d.cat; sfx.tick(); return renderShop() }
  if (d.tier !== undefined) { filter.tier = Number(d.tier); sfx.tick(); return renderShop() }
  if (d.toggle) { filter[d.toggle] = !filter[d.toggle]; sfx.tick(); return renderShop() }
  if (d.gender) {
    if (state.profile.g === d.gender) return
    closet.setProfile({ g: d.gender })
    browse = d.gender
    trying.clear()
    sfx.soft()
    toast(`已切換成${GENDERS[d.gender]}角色`)
    return
  }
  if (d.skin !== undefined) return closet.setProfile({ s: Number(d.skin) }), sfx.tick()
  if (d.hair !== undefined) return closet.setProfile({ h: Number(d.hair) }), sfx.tick()
  if (d.color !== undefined) return closet.setProfile({ c: Number(d.color) }), sfx.tick()
  if (d.eye !== undefined) return closet.setProfile({ e: Number(d.eye) }), sfx.tick()
  if (d.entrance) return setEntranceMode(d.entrance), sfx.tick(), renderMe()
  const item = selected && byId.get(selected)
  switch (d.act) {
    case 'close': selected = null; document.querySelectorAll('.item[aria-pressed=true]').forEach(el => el.setAttribute('aria-pressed', 'false')); renderDetail(); break
    case 'buy': if (item) purchase([item.id], [item]); break
    case 'equip': if (item) equip(item); break
    case 'try':
      if (!item) break
      if (trying.get(item.slot) === item.id) trying.delete(item.slot)
      else tryOn(item)
      sfx.tick(); renderStage(); renderDetail()
      break
    case 'buy-all': {
      const list = [...trying.values()].map(id => byId.get(id))
      purchase(list.map(i => i.id), list)
      break
    }
    case 'wear-all': wearItems([...trying.values()].map(id => byId.get(id))); break
    case 'reset': trying.clear(); sfx.tick(); renderStage(); renderDetail(); break
    case 'basic': closet.wear(STARTERS[state.profile.g]); sfx.soft(); toast('已換回基本款'); break
  }
})

document.addEventListener('change', event => {
  if (event.target.id === 'sort') { filter.sort = event.target.value; renderShop() }
  if (event.target.id === 'nick') saveNick(event.target)
})
document.addEventListener('focusout', event => { if (event.target.id === 'nick') saveNick(event.target) })
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && selected && !$('#dialog').open) { selected = null; renderDetail() }
  // 中文輸入法選字也用 Enter，選字時不能當成輸入完成。
  if (event.key === 'Enter' && event.target.id === 'nick' && !event.isComposing && event.keyCode !== 229) event.target.blur()
  const tabButton = event.target.closest?.('[role=tab]')
  if (tabButton && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
    const order = ['shop', 'closet', 'me']
    const next = order[(order.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : 2)) % 3]
    setTab(next)
    $('#tab-' + next).focus()
  }
})
for (const name of ['shop', 'closet', 'me']) $('#tab-' + name).addEventListener('click', () => { sfx.tick(); setTab(name) })
$('#rank').addEventListener('click', rankList)
$('#ranks').addEventListener('click', rankList)
$('#wallet').addEventListener('click', walletLog)
$('#brag').addEventListener('click', brag)
$('#sound').addEventListener('click', () => {
  const on = !sfx.enabled()
  try { localStorage.setItem('sport.sound', on ? 'on' : 'off') } catch {}
  soundButton()
  sfx.tick()
})

// 資料改變（包含其他分頁贏得貓幣）時更新畫面。
let queued = false
closet.subscribe(next => {
  state = next
  if (queued) return
  queued = true
  requestAnimationFrame(() => {
    queued = false
    renderWallet()
    renderStage()
    if (tab === 'shop') patchCards()
    else renderTab()
    renderDetail()
  })
})
window.addEventListener('pageshow', () => { state = closet.read(); renderWallet(); renderStage() })

setInterval(() => {
  const clock = $('#clock')
  if (clock) clock.textContent = clockText()
  if (closet.dayOf() !== today) {
    today = closet.dayOf()
    sale = closet.deals()
    const daily = closet.claimDaily()
    if (daily) toast(`每日簽到第 ${daily.streak} 天 +${fmt(daily.amount)} 貓幣`, 'gain')
    if (tab === 'shop') renderShop()
  }
}, 1000)

// ---------- 開始 ----------

soundButton()
renderWallet()
setTab('shop')
const first = !state.welcomed
if (first) closet.welcome()
const daily = closet.claimDaily()
const extra = closet.takeTopup()
state = closet.read()
if (first) welcomeDialog(daily)
else if (extra) { toast(`每個人開局都有 ${fmt(closet.WELCOME)} 貓幣！補發 ${fmt(extra)} 入帳`, 'gain'); sfx.coin() }
else if (daily) { toast(`每日簽到第 ${daily.streak} 天 +${fmt(daily.amount)} 貓幣・明天 +${fmt(daily.next)}`, 'gain'); sfx.coin() }
document.documentElement.dataset.ready = 'true'
