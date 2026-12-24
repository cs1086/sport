// 把外觀資料畫成 SVG 紙娃娃。外觀格式：{ g, s, h, c, e, o: [商品編號] }。
import { byId, wornItems, THEMES, SKINS, HAIR_COLORS, EYE_COLORS } from './wardrobe.js?v=5'
import { Paint, INK, fabric, shading, sparkle, star, ellipseRot, r1 } from './paint.js?v=5'
import { BODY, legs, torso, neck, arm, hand, head, hair } from './body.js?v=5'
import { DRAW } from './gear.js?v=5'

const ORDER = ['aura', 'back', 'hairBack', 'legSkin', 'socks', 'shoes', 'torsoSkin', 'bottom', 'armSkin', 'sleeve', 'wrist', 'top', 'neck', 'bat', 'hands', 'gloves', 'head', 'hairFront', 'face', 'hat', 'fx']

// 縮圖的取景範圍 [x, y, 寬, 高]。
export const CROPS = {
  hat: [46, -6, 148, 128], face: [70, 80, 100, 60], neck: [72, 128, 96, 96], back: [-6, 6, 252, 252], wrist: [52, 214, 46, 46],
  top: [50, 132, 140, 140], bottom: [64, 196, 112, 162], set: [20, 120, 200, 240], socks: [80, 256, 80, 100], shoes: [76, 318, 88, 48],
  gloves: [136, 214, 62, 70], bat: [20, 70, 110, 210],
  // 個別版型的取景。
  'acc.halo': [78, -6, 84, 48], 'acc.stickers': [84, 100, 72, 40], 'acc.eyeblack': [84, 100, 72, 40],
  'bottom.shorts': [70, 200, 100, 86], 'bottom.denimshorts': [70, 200, 100, 86], 'bottom.board': [64, 200, 112, 110],
  'bottom.cargo': [64, 200, 112, 110], 'bottom.pleated': [66, 200, 108, 80], 'bottom.aline': [66, 200, 108, 80],
  'bottom.tutu': [56, 196, 128, 76], 'bottom.tiered': [62, 200, 116, 90], 'bottom.baseball': [64, 200, 112, 130],
  'socks.ankle': [80, 300, 80, 60], 'socks.crew': [80, 290, 80, 70], 'socks.lace': [80, 300, 80, 60],
}

let serial = 0
const uid = () => 'd' + (serial++).toString(36) + '-'

export const DEFAULT_LOOK = { g: 'm', s: 1, h: 0, c: 0, e: 0, o: [] }

function context(item, g, P, L, boxes) {
  const t = THEMES[item.theme]
  const B = BODY[g]
  const ctx = {
    item, g, B, t, c: t.c, P, tier: item.tier,
    add(layer, svg) { L[layer] += svg },
    // 只用 add 畫的配件，登記範圍讓特效知道要繞著哪裡。
    track(box) { boxes.push(box) },
    fab: (box, alt) => fabric(P, t, box, alt),
    // 先畫一層外框，再疊上底色、印花和光影，拼接處不會出現內線。
    cloth(layer, pieces, box, o = {}) {
      const list = (Array.isArray(pieces) ? pieces : [pieces]).filter(Boolean)
      if (!list.length) return
      const shapes = list.map(d => `<path d="${d}"/>`).join('')
      const base = o.fill ?? fabric(P, t, box, o.alt)
      let out = o.line === false ? '' : `<g fill="${INK}" stroke="${INK}" stroke-width="${o.width ?? 3.4}" stroke-linejoin="round">${shapes}</g>`
      out += `<g fill="${base}">${shapes}</g>`
      if (t.pattern && o.pattern !== false && !o.alt && !o.fill) out += `<g fill="${P.pattern(t.pattern, t)}">${shapes}</g>`
      if (t.finish === 'crystal' && !o.alt && !o.fill) out += `<g fill="${facets(P, box)}" opacity=".7">${shapes}</g>`
      if (t.finish === 'galaxy' && !o.alt && !o.fill) out += `<g fill="${P.pattern('stardust', { c: ['#fff', '#fff', '#fff', '#fff', '#fff'] }) ?? 'none'}">${shapes}</g>`
      if (o.shade !== false) out += `<g fill="${shading(P, box)}">${shapes}</g>`
      if (P.anim && t.fx?.some(fx => fx === 'shimmer' || fx === 'prism' || fx === 'sparkle') && o.shine !== false) out += `<g fill="${sheen(P, box, t.fx.includes('prism'))}">${shapes}</g>`
      if (t.fx?.includes('glow') && o.glow !== false) out = `<g filter="${P.glow(t.glow, item.tier > 4 ? 3.2 : 2.4)}">${out}</g>`
      L[layer] += out
      if (o.track !== false) boxes.push(box)
    },
    // 小配件：寶石、鈕扣、徽章。金屬主題自動帶光澤。
    gem(layer, d, color = t.c[3], width = 1.2) {
      L[layer] += `<path d="${d}" fill="${P.shine(color)}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"/>`
    },
  }
  return ctx
}

function facets(P, box) {
  return P.once('facets' + box.join(), () => P.linear([[0, '#fff', 0], [.3, '#fff', .0], [.34, '#fff', .8], [.4, '#fff', 0], [.6, '#fff', 0], [.64, '#fff', .55], [.7, '#fff', 0], [1, '#fff', 0]], [box[0], box[1], box[2], box[3]]))
}

function sheen(P, box, prism) {
  const [x0, y0, x1, y1] = box
  const w = x1 - x0
  const band = prism
    ? [[0, '#fff', 0], [.4, '#fff', 0], [.46, '#ff9ad5', .5], [.5, '#fff7a8', .6], [.54, '#8ff0ff', .5], [.6, '#fff', 0], [1, '#fff', 0]]
    : [[0, '#fff', 0], [.42, '#fff', 0], [.5, '#fff', .62], [.58, '#fff', 0], [1, '#fff', 0]]
  const anim = `<animateTransform attributeName="gradientTransform" type="translate" values="${r1(-w * 1.6)} 0;${r1(w * 1.6)} 0" dur="3.2s" repeatCount="indefinite"/>`
  return P.linear(band, [x0, y0, x1, y1], { inner: anim })
}

// 特效：閃光、星點、火花、羽毛、花瓣、閃電。
function effects(fx, box, t, P, seed) {
  const [x0, y0, x1, y1] = box
  const at = (i, n) => {
    const a = (seed * 7.1 + i * 2.39996) % (Math.PI * 2)
    const rx = (x1 - x0) / 2 + 6, ry = (y1 - y0) / 2 + 6
    return [(x0 + x1) / 2 + Math.cos(a) * rx * (.55 + .45 * ((i * 37 + seed) % 7) / 7), (y0 + y1) / 2 + Math.sin(a) * ry * (.55 + .45 * ((i * 53 + seed) % 5) / 5)]
  }
  const delay = i => `style="animation-delay:${r1(-(i * .37 + seed * .11) % 2.4)}s"`
  let out = ''
  for (const kind of fx) {
    if (kind === 'sparkle') for (let i = 0; i < 4; i++) {
      const [x, y] = at(i)
      out += `<path class="dl-tw" ${delay(i)} d="${sparkle(x, y, 4 + (i % 2) * 2.5)}" fill="#fff" stroke="${t.glow ?? t.c[3]}" stroke-width=".8"/>`
    }
    if (kind === 'twinkle') for (let i = 0; i < 6; i++) {
      const [x, y] = at(i + 3)
      out += `<path class="dl-tw" ${delay(i)} d="${star(x, y, 2.6, .45, 4)}" fill="${i % 2 ? '#fff' : t.c[4]}"/>`
    }
    if (kind === 'ember') for (let i = 0; i < 5; i++) {
      const [x] = at(i)
      out += `<circle class="dl-rise" ${delay(i)} cx="${r1(x)}" cy="${r1(y1 - 4)}" r="${1.4 + (i % 3) * .6}" fill="${i % 2 ? '#ffb02e' : '#ff5a1f'}"/>`
    }
    if (kind === 'feather') for (let i = 0; i < 3; i++) {
      const [x, y] = at(i + 1)
      out += `<path class="dl-fall" ${delay(i)} d="${ellipseRot(x, y, 2.2, 6, .6)}" fill="#fff" stroke="#e8d9a8" stroke-width=".7"/>`
    }
    if (kind === 'smoke') for (let i = 0; i < 3; i++) {
      const [x] = at(i)
      out += `<circle class="dl-rise" ${delay(i)} cx="${r1(x)}" cy="${r1(y1)}" r="${5 + i * 2}" fill="${t.glow}" opacity=".35" filter="${P.blur(2.5)}"/>`
    }
    if (kind === 'lightning') for (let i = 0; i < 2; i++) {
      const [x, y] = at(i * 3)
      out += `<path class="dl-zap" ${delay(i * 3)} d="M${r1(x)} ${r1(y - 9)}l-4 8h4l-3 8 8-10h-4l3-6Z" fill="#fff9b0" stroke="${t.glow}" stroke-width="1"/>`
    }
  }
  return out
}

// 傳說和神話單品讓整個人散發光芒。
function aura(top, P, anim) {
  const t = THEMES[top.theme]
  let out = `<ellipse class="${anim ? 'dl-pulse' : ''}" cx="120" cy="210" rx="${top.tier > 4 ? 112 : 96}" ry="${top.tier > 4 ? 190 : 170}" fill="${P.radial([[0, t.glow, .55], [.6, t.glow, .18], [1, t.glow, 0]], [120, 210, 190])}"/>`
  if (top.tier > 4 && t.fx.includes('rays')) {
    let rays = ''
    for (let i = 0; i < 12; i++) rays += `<path d="M120 200L${r1(120 + Math.cos(i * Math.PI / 6) * 230)} ${r1(200 + Math.sin(i * Math.PI / 6) * 230)}L${r1(120 + Math.cos(i * Math.PI / 6 + .12) * 230)} ${r1(200 + Math.sin(i * Math.PI / 6 + .12) * 230)}Z" fill="${t.glow}" opacity=".22"/>`
    out += `<g class="${anim ? 'dl-spin' : ''}" style="transform-origin:120px 200px">${rays}</g>`
  }
  if (top.tier > 4 && t.fx.includes('orbit')) {
    out += `<g class="${anim ? 'dl-spin' : ''}" style="transform-origin:120px 210px">${[0, 1, 2, 3, 4, 5].map(i => `<path d="${star(120 + Math.cos(i * 1.05) * 104, 210 + Math.sin(i * 1.05) * 150, 3.4, .45, 4)}" fill="#fff"/>`).join('')}</g>`
  }
  if (top.tier > 4 && t.fx.includes('prism')) {
    out += `<ellipse cx="120" cy="214" rx="104" ry="178" fill="none" stroke="${P.linear([[0, '#ff6b9a'], [.25, '#ffd166'], [.5, '#7dffb0'], [.75, '#5ec8ff'], [1, '#b07bff']], [20, 30, 220, 390])}" stroke-width="3" opacity=".55" class="${anim ? 'dl-pulse' : ''}"/>`
  }
  return out
}

function petals(P, t, anim) {
  let out = ''
  for (let i = 0; i < 9; i++) {
    const x = 18 + (i * 61) % 210, y = 20 + (i * 97) % 330
    out += `<path class="${anim ? 'dl-drift' : ''}" style="animation-delay:${r1(-i * .7)}s" d="${ellipseRot(x, y, 4.2, 2.4, i)}" fill="${i % 2 ? t.c[3] : '#ffd1e1'}" opacity=".9"/>`
  }
  return out
}

function draw(item, g, P, L, boxes) {
  const fn = DRAW[item.cat]?.[item.tpl]
  if (!fn) return
  fn(context(item, g, P, L, boxes))
}

const BASE_TOP = { m: { id: 'base-top', cat: 'top', tpl: 'tank', theme: 'white', tier: 0 }, f: { id: 'base-top', cat: 'top', tpl: 'cami', theme: 'white', tier: 0 } }
const BASE_BOTTOM = { id: 'base-bottom', cat: 'bottom', tpl: 'shorts', theme: 'gray', tier: 0 }

export function renderDoll(look = DEFAULT_LOOK, { anim = true, view = 'full', className = '', label } = {}) {
  const g = look.g === 'f' ? 'f' : 'm'
  const B = BODY[g]
  const skin = SKINS[look.s] ?? SKINS[1]
  const hairColor = (HAIR_COLORS[look.c] ?? HAIR_COLORS[0])[1]
  const eye = (EYE_COLORS[look.e] ?? EYE_COLORS[0])[1]
  const P = new Paint(uid(), anim)
  const L = Object.fromEntries(ORDER.map(k => [k, '']))
  const worn = wornItems(look)
  const fxList = []

  L.legSkin = legs(B, skin)
  L.torsoSkin = torso(B, skin) + neck(B, skin)
  L.armSkin = arm(B, skin, -1) + arm(B, skin, 1)
  L.hands = hand(B, skin, -1, !!worn.bat) + hand(B, skin, 1, false)
  L.head = head(g, skin, eye, P)
  const [back, front] = hair(g, look.h ?? 0, hairColor, P, !!worn.hat && !['headband', 'hairband', 'catears', 'bunny', 'bow', 'tiara', 'flowercrown', 'horns', 'visor'].includes(worn.hat.tpl))
  L.hairBack = back
  L.hairFront = front

  if (!worn.set && !worn.top) draw({ ...BASE_TOP[g], g }, g, P, L, [])
  if (!worn.set && !worn.bottom) draw({ ...BASE_BOTTOM, g }, g, P, L, [])
  let seed = 1
  for (const item of Object.values(worn)) {
    const boxes = []
    draw(item, g, P, L, boxes)
    const t = THEMES[item.theme]
    const fx = (t.fx ?? []).filter(k => k !== 'glow' && k !== 'shimmer' && k !== 'prism' && k !== 'rays' && k !== 'orbit' && k !== 'petals')
    if (fx.length && boxes.length) {
      const box = boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])])
      fxList.push(effects(fx, box, t, P, seed++))
    }
  }
  const best = Object.values(worn).filter(item => THEMES[item.theme].fx?.includes('glow')).sort((a, b) => b.tier - a.tier || b.price - a.price)[0]
  if (best) L.aura = aura(best, P, anim) + L.aura
  const blossom = Object.values(worn).find(item => THEMES[item.theme].fx?.includes('petals'))
  if (blossom) fxList.push(petals(P, THEMES[blossom.theme], anim))
  L.fx = fxList.join('') + L.fx

  const box = view === 'bust' ? '38 14 164 164' : view === 'card' ? '-10 -14 260 392' : '-4 -20 248 392'
  const body = ORDER.map(k => L[k]).join('')
  return `<svg class="doll ${className}" viewBox="${box}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label ?? (g === 'f' ? '女生紙娃娃' : '男生紙娃娃')}"><defs>${P.defs.join('')}</defs>${body}</svg>`
}

// 商品縮圖只畫衣物本身。
export function renderItem(item, { anim = false } = {}) {
  const P = new Paint(uid(), anim)
  const L = Object.fromEntries(ORDER.map(k => [k, '']))
  const boxes = []
  draw(item, item.g, P, L, boxes)
  const t = THEMES[item.theme]
  if (anim && t.fx?.length && boxes.length) {
    const box = boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])])
    L.fx += effects(t.fx.filter(k => k === 'sparkle' || k === 'twinkle'), box, t, P, 3)
  }
  const [x, y, w, h] = CROPS[item.cat + '.' + item.tpl] ?? CROPS[item.slot] ?? CROPS[item.cat]
  return `<svg class="thumb" viewBox="${x} ${y} ${w} ${h}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>${P.defs.join('')}</defs>${ORDER.map(k => L[k]).join('')}</svg>`
}

export const DOLL_CSS = `
.doll .dl-tw{animation:dl-tw 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.doll .dl-rise{animation:dl-rise 2.6s linear infinite}
.doll .dl-fall{animation:dl-fall 3.4s ease-in-out infinite}
.doll .dl-zap{animation:dl-zap 1.9s steps(1) infinite}
.doll .dl-pulse{animation:dl-pulse 3s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.doll .dl-spin{animation:dl-spin 18s linear infinite}
.doll .dl-drift{animation:dl-drift 6s linear infinite}
.doll .dl-flame{animation:dl-flame .5s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:top center}
.doll .dl-blink{animation:dl-blink 1.6s steps(2) infinite}
@keyframes dl-tw{0%,100%{opacity:.15;transform:scale(.4)}50%{opacity:1;transform:scale(1.15)}}
@keyframes dl-rise{0%{opacity:0;transform:translateY(0)}20%{opacity:1}100%{opacity:0;transform:translateY(-34px)}}
@keyframes dl-fall{0%{opacity:0;transform:translate(0,-10px) rotate(0)}30%{opacity:1}100%{opacity:0;transform:translate(8px,26px) rotate(40deg)}}
@keyframes dl-zap{0%,100%{opacity:0}12%,18%{opacity:1}30%{opacity:0}62%{opacity:.9}66%{opacity:0}}
@keyframes dl-pulse{0%,100%{opacity:.75;transform:scale(.96)}50%{opacity:1;transform:scale(1.03)}}
@keyframes dl-spin{to{transform:rotate(360deg)}}
@keyframes dl-flame{from{transform:scaleY(.82);opacity:.85}to{transform:scaleY(1.12);opacity:1}}
@keyframes dl-blink{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes dl-drift{0%{transform:translate(0,-30px) rotate(0);opacity:0}10%{opacity:.9}100%{transform:translate(-40px,380px) rotate(300deg);opacity:0}}
@media (prefers-reduced-motion:reduce){.doll *{animation:none!important}}
`
