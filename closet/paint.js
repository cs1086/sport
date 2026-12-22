// 紙娃娃共用的幾何與上色工具。所有座標都在 240 × 400 的畫布上。

export const INK = '#2b2430'
export const r1 = v => Math.round(v * 10) / 10

export function mix(a, b, t) {
  const full = h => h.length === 4 ? '#' + [...h.slice(1)].map(x => x + x).join('') : h
  const p = h => [1, 3, 5].map(i => parseInt(full(h).slice(i, i + 2), 16))
  const [x, y] = [p(a), p(b)]
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
export const darker = (c, t = .25) => mix(c, '#140f1a', t)
export const lighter = (c, t = .35) => mix(c, '#ffffff', t)

// 以 Catmull-Rom 曲線串起各點；第三個值為 1 的點保留尖角。
export function smooth(points, closed = true) {
  const n = points.length
  const at = i => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]
  const tangent = i => {
    const p = at(i)
    if (p[2]) return [0, 0]
    const a = at(i - 1), b = at(i + 1)
    return [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2]
  }
  let d = `M${r1(points[0][0])} ${r1(points[0][1])}`
  const last = closed ? n : n - 1
  for (let i = 0; i < last; i++) {
    const p = at(i), q = at(i + 1), tp = tangent(i), tq = tangent(i + 1)
    d += `C${r1(p[0] + tp[0] / 3)} ${r1(p[1] + tp[1] / 3)} ${r1(q[0] - tq[0] / 3)} ${r1(q[1] - tq[1] / 3)} ${r1(q[0])} ${r1(q[1])}`
  }
  return d + (closed ? 'Z' : '')
}

export const poly = points => 'M' + points.map(([x, y]) => r1(x) + ' ' + r1(y)).join('L') + 'Z'
export const mirror = points => points.map(([x, y, k]) => k ? [240 - x, y, k] : [240 - x, y])

// 沿中心線展開成有寬度的帶狀外框，用於四肢、袖子、褲管和球棒。
export function ribbon(points, widths, { start = 'round', end = 'round' } = {}) {
  const n = points.length
  const left = [], right = []
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)]
    let dx = b[0] - a[0], dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    dx /= len; dy /= len
    const w = widths[i] / 2
    left.push([points[i][0] - dy * w, points[i][1] + dx * w])
    right.push([points[i][0] + dy * w, points[i][1] - dx * w])
  }
  // 路徑沿左緣往下、右緣往上，呈逆時針，因此圓頭使用 sweep 0。
  const cap = (to, w, kind) => kind === 'round'
    ? `A${r1(w / 2)} ${r1(w / 2)} 0 0 0 ${r1(to[0])} ${r1(to[1])}`
    : `L${r1(to[0])} ${r1(to[1])}`
  let d = smooth(left, false)
  d += cap(right[n - 1], widths[n - 1], end)
  d += smooth([...right].reverse(), false).replace(/^M[^C]*/, '')
  return d + cap(left[0], widths[0], start) + 'Z'
}

// 沿中心線取得某個比例的位置。
export function along(points, t) {
  const lengths = []
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const l = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
    lengths.push(l)
    total += l
  }
  let d = t * total
  for (let i = 1; i < points.length; i++) {
    if (d <= lengths[i - 1] || i === points.length - 1) {
      const u = Math.min(1, d / lengths[i - 1])
      return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * u, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * u]
    }
    d -= lengths[i - 1]
  }
  return points.at(-1)
}

// 取中心線前段，搭配寬度內插，做出短袖或短褲。
export function portion(points, widths, from, to) {
  const out = [], w = []
  const steps = 6
  for (let i = 0; i <= steps; i++) {
    const t = from + (to - from) * i / steps
    out.push(along(points, t))
    const f = t * (widths.length - 1)
    const k = Math.min(widths.length - 2, Math.floor(f))
    w.push(widths[k] + (widths[k + 1] - widths[k]) * (f - k))
  }
  return [out, w]
}

export const star = (x, y, r, inner = .42, n = 5, rot = -Math.PI / 2) => {
  const pts = []
  for (let i = 0; i < n * 2; i++) {
    const a = rot + i * Math.PI / n, rr = i % 2 ? r * inner : r
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr])
  }
  return poly(pts)
}
export const sparkle = (x, y, r) => `M${r1(x)} ${r1(y - r)}Q${r1(x + r * .18)} ${r1(y - r * .18)} ${r1(x + r)} ${r1(y)}Q${r1(x + r * .18)} ${r1(y + r * .18)} ${r1(x)} ${r1(y + r)}Q${r1(x - r * .18)} ${r1(y + r * .18)} ${r1(x - r)} ${r1(y)}Q${r1(x - r * .18)} ${r1(y - r * .18)} ${r1(x)} ${r1(y - r)}Z`
export const heart = (x, y, s) => `M${r1(x)} ${r1(y + s * .9)}C${r1(x - s * 1.3)} ${r1(y + s * .1)} ${r1(x - s * .9)} ${r1(y - s * .9)} ${r1(x)} ${r1(y - s * .3)}C${r1(x + s * .9)} ${r1(y - s * .9)} ${r1(x + s * 1.3)} ${r1(y + s * .1)} ${r1(x)} ${r1(y + s * .9)}Z`
export const circle = (x, y, r) => `M${r1(x - r)} ${r1(y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(r * 2)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-r * 2)} 0Z`
export const ellipse = (x, y, rx, ry) => `M${r1(x - rx)} ${r1(y)}a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(rx * 2)} 0a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(-rx * 2)} 0Z`
export const flower = (x, y, r, petals = 5) => {
  let d = ''
  for (let i = 0; i < petals; i++) {
    const a = i * Math.PI * 2 / petals - Math.PI / 2
    d += ellipseRot(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .5, r * .34, a)
  }
  return d
}
export function ellipseRot(x, y, rx, ry, a) {
  const c = Math.cos(a), s = Math.sin(a)
  const p = (u, v) => [x + u * c - v * s, y + u * s + v * c]
  const [p0, p1, p2, p3] = [p(rx, 0), p(0, ry), p(-rx, 0), p(0, -ry)]
  const k = .5523
  const q = (u, v) => p(u, v).map(r1).join(' ')
  return `M${p0.map(r1).join(' ')}C${q(rx, ry * k)} ${q(rx * k, ry)} ${p1.map(r1).join(' ')}C${q(-rx * k, ry)} ${q(-rx, ry * k)} ${p2.map(r1).join(' ')}C${q(-rx, -ry * k)} ${q(-rx * k, -ry)} ${p3.map(r1).join(' ')}C${q(rx * k, -ry)} ${q(rx, -ry * k)} ${p0.map(r1).join(' ')}Z`
}

// 每次繪製都有獨立的 defs 前綴，同一頁可以放很多個紙娃娃。
export class Paint {
  constructor(uid, anim) {
    this.uid = uid
    this.anim = anim
    this.defs = []
    this.n = 0
    this.cache = new Map()
  }
  id() { return `${this.uid}${(this.n++).toString(36)}` }
  once(key, make) {
    if (!this.cache.has(key)) this.cache.set(key, make())
    return this.cache.get(key)
  }
  linear(stops, [x1, y1, x2, y2], { spread, inner = '' } = {}) {
    const id = this.id()
    this.defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}"${spread ? ` spreadMethod="${spread}"` : ''}>${stopTags(stops)}${inner}</linearGradient>`)
    return `url(#${id})`
  }
  radial(stops, [cx, cy, r], fx, fy) {
    const id = this.id()
    this.defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}"${fx != null ? ` fx="${r1(fx)}" fy="${r1(fy)}"` : ''}>${stopTags(stops)}</radialGradient>`)
    return `url(#${id})`
  }
  glow(color, size = 3) {
    return this.once('glow' + color + size, () => {
      const id = this.id()
      this.defs.push(`<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="0" stdDeviation="${size}" flood-color="${color}" flood-opacity=".95"/></filter>`)
      return `url(#${id})`
    })
  }
  // 寶石、鈕扣這類小零件使用自身範圍的放射漸層。
  shine(color) {
    return this.once('shine' + color, () => {
      const id = this.id()
      this.defs.push(`<radialGradient id="${id}" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${lighter(color, .3)}"/><stop offset="1" stop-color="${color}"/></radialGradient>`)
      return `url(#${id})`
    })
  }
  blur(size) {
    return this.once('blur' + size, () => {
      const id = this.id()
      this.defs.push(`<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${size}"/></filter>`)
      return `url(#${id})`
    })
  }
  pattern(kind, theme) {
    return this.once('pat' + kind + theme.c.join(), () => {
      const make = PATTERNS[kind]
      if (!make) return null
      const id = this.id()
      const { w, h, body, rotate = 0, opacity = 1 } = make(theme.c)
      this.defs.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${h}"${rotate ? ` patternTransform="rotate(${rotate})"` : ''}><g opacity="${opacity}">${body}</g></pattern>`)
      return `url(#${id})`
    })
  }
}

const stopTags = stops => stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a < 1 ? ` stop-opacity="${a}"` : ''}/>`).join('')
const f = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`

// 印花使用主題的點綴色與副色。
export const PATTERNS = {
  hstripe: c => ({ w: 12, h: 12, body: `<rect y="7" width="12" height="5" fill="${c[4]}"/>` }),
  vstripe: c => ({ w: 12, h: 12, body: `<rect x="7" width="5" height="12" fill="${c[4]}"/>` }),
  racing: c => ({ w: 240, h: 12, body: `<rect x="114" width="3" height="12" fill="${c[4]}"/><rect x="123" width="3" height="12" fill="${c[4]}"/>` }),
  dots: c => ({ w: 14, h: 14, body: f(circle(3.5, 3.5, 2.4), c[4]) + f(circle(10.5, 10.5, 2.4), c[4]) }),
  seeds: c => ({ w: 12, h: 12, body: f(circle(3, 3, 1.1), c[4]) + f(circle(9, 9, 1.1), c[4]) }),
  stars: c => ({ w: 22, h: 22, body: f(star(5.5, 5.5, 3.4), c[4]) + f(star(16.5, 15.5, 2.4), c[4]) + f(circle(16, 5, .9), c[4]) }),
  hearts: c => ({ w: 18, h: 18, body: f(heart(4.5, 4.5, 2.6), c[4]) + f(heart(13.5, 13.5, 2.6), c[4]) }),
  paw: c => ({ w: 22, h: 22, body: [[6, 7, 0], [16, 17, 0]].map(([x, y]) => f(ellipse(x, y + 1.2, 2.6, 2.1), c[3]) + f(circle(x - 2.6, y - 2, 1), c[3]) + f(circle(x, y - 2.9, 1), c[3]) + f(circle(x + 2.6, y - 2, 1), c[3])).join('') + f(heart(16, 6, 1.4), c[4]) }),
  plaid: c => ({ w: 20, h: 20, body: `<rect width="20" height="7" y="6" fill="${c[4]}" opacity=".55"/><rect height="20" width="7" x="6" fill="${c[4]}" opacity=".55"/><rect y="15" width="20" height="1.2" fill="${c[3]}"/><rect x="15" width="1.2" height="20" fill="${c[3]}"/>` }),
  checker: c => ({ w: 16, h: 16, body: `<rect width="8" height="8" fill="${c[4]}"/><rect x="8" y="8" width="8" height="8" fill="${c[4]}"/>` }),
  denim: c => ({ w: 6, h: 6, rotate: 35, opacity: .35, body: `<rect width="6" height="1.1" fill="${c[4]}"/><rect y="3" width="6" height=".7" fill="${c[1]}"/>` }),
  camo: c => ({ w: 40, h: 40, body: f('M2 6C8 0 16 4 14 10S4 16 2 6Z', c[1]) + f('M22 20C30 14 38 20 34 27S20 30 22 20Z', c[3]) + f('M8 26C14 22 18 30 13 35S4 31 8 26Z', c[4]) + f('M26 2C32 0 36 6 31 9S22 7 26 2Z', c[4]) + f('M30 32C35 30 39 36 35 39S27 36 30 32Z', c[1]) }),
  floral: c => ({ w: 24, h: 24, body: f(flower(6, 6, 5), c[3]) + f(circle(6, 6, 1.3), c[4]) + f(flower(18, 17, 4), c[4]) + f(circle(18, 17, 1.1), c[3]) + f(ellipseRot(16, 5, 2.4, 1.1, .6), '#6dbb6a') }),
  hibiscus: c => ({ w: 30, h: 30, body: f(flower(8, 9, 7), c[4]) + f(circle(8, 9, 1.8), c[3]) + f(ellipseRot(22, 22, 5, 2, .7), '#2f9e5a') + f(ellipseRot(25, 7, 4, 1.6, -.5), '#2f9e5a') + f(flower(22, 22, 4), c[3]) }),
  leopard: c => ({ w: 22, h: 22, body: [[5, 5], [16, 9], [8, 16], [18, 19]].map(([x, y]) => `<path d="${ellipseRot(x, y, 3.2, 2.4, .5)}" fill="${c[4]}"/><path d="M${x - 3} ${y}q1-3 4-2.6M${x + 2} ${y + 2.4}q2-1 1.6-3" stroke="${c[3]}" stroke-width="1.2" fill="none"/>`).join('') }),
  bolts: c => ({ w: 26, h: 26, body: f('M8 2L3 11H7L5 18L12 8H8L10 2Z', c[4]) + f('M20 12L16 19H19L18 24L23 17H20L21 12Z', c[4]) }),
  bubbles: c => ({ w: 26, h: 26, body: `<circle cx="6" cy="8" r="3" fill="none" stroke="${c[3]}" stroke-width="1" opacity=".8"/><circle cx="18" cy="18" r="2" fill="none" stroke="${c[3]}" stroke-width="1" opacity=".8"/><circle cx="20" cy="6" r="1.2" fill="${c[3]}" opacity=".7"/>` }),
  snow: c => ({ w: 26, h: 26, body: `<g stroke="${c[3]}" stroke-width="1.1" stroke-linecap="round"><path d="M7 3v8M3 7h8M4.2 4.2l5.6 5.6M9.8 4.2l-5.6 5.6"/><path d="M19 15v6M16 18h6M16.9 15.9l4.2 4.2M21.1 15.9l-4.2 4.2"/></g>` }),
  sakura: c => ({ w: 28, h: 28, body: f(flower(7, 8, 6), c[3]) + f(circle(7, 8, 1.2), '#ffe18a') + f(ellipseRot(21, 20, 3, 1.6, .8), c[3]) + f(ellipseRot(22, 6, 2.2, 1.2, -.4), c[3]) }),
  cracks: c => ({ w: 34, h: 34, body: `<path d="M0 10L8 13L12 8L20 14L26 11L34 16M8 13L7 22L14 27L13 34M20 14L23 24L34 27" fill="none" stroke="${c[3]}" stroke-width="1.6" stroke-linejoin="round"/>` }),
  scales: c => ({ w: 12, h: 10, body: `<path d="M0 0A6 6 0 0 0 12 0M-6 5A6 6 0 0 0 6 5M6 5A6 6 0 0 0 18 5M0 10A6 6 0 0 0 12 10" fill="none" stroke="${c[3]}" stroke-width="1.2" opacity=".9"/>` }),
  feathers: c => ({ w: 20, h: 26, body: f(ellipseRot(6, 8, 3, 7, .35), c[4]) + `<path d="M3.6 2.5L8.6 14" stroke="${c[1]}" stroke-width=".7"/>` + f(ellipseRot(15, 20, 3, 7, .35), c[2]) }),
  candy: c => ({ w: 14, h: 14, rotate: 40, body: `<rect width="6" height="14" fill="${c[4]}"/>` }),
  argyle: c => ({ w: 16, h: 20, body: f('M8 0L16 10L8 20L0 10Z', c[4]) }),
  stardust: () => ({ w: 30, h: 30, body: f(circle(4, 6, .8), '#fff') + f(circle(19, 3, .5), '#fff') + f(circle(13, 17, 1.1), '#fff') + f(circle(26, 24, .6), '#fff') + f(circle(6, 26, .5), '#fff') + f(star(24, 12, 1.8, .4, 4), '#fff') }),
}

// 依主題回傳布料底色。box 是 [x0, y0, x1, y1]。
export function fabric(P, theme, box, alt = false) {
  const c = theme.c
  const [x0, y0, x1, y1] = box
  const main = alt ? c[4] : c[0]
  const flowing = (stops, seconds) => {
    const shift = x1 - x0
    const anim = P.anim ? `<animateTransform attributeName="gradientTransform" type="translate" values="0 0;${r1(shift)} ${r1(shift * .6)};0 0" dur="${seconds}s" repeatCount="indefinite"/>` : ''
    return P.linear(stops, [x0 - shift * .3, y0, x0 + shift * .7, y1], { spread: 'reflect', inner: anim })
  }
  if (alt) return main
  switch (theme.finish) {
    case 'soft': return P.linear([[0, c[2]], [.45, c[0]], [1, c[1]]], [x0, y0, x0, y1])
    case 'satin': return P.linear([[0, c[1]], [.3, c[0]], [.48, c[2]], [.62, c[0]], [1, c[1]]], [x0, y0, x1, y1])
    case 'metal': return P.linear([[0, c[1]], [.2, c[0]], [.34, c[2]], [.46, c[0]], [.68, c[1]], [.84, c[2]], [1, c[0]]], [x0, y0, x1, y1])
    case 'velvet': return P.radial([[0, c[2]], [.45, c[0]], [1, c[1]]], [(x0 + x1) / 2, y0 + (y1 - y0) * .25, Math.max(x1 - x0, y1 - y0) * .85])
    case 'pearl': return P.linear([[0, c[2]], [.3, c[0]], [.5, mix(c[0], c[3], .45)], [.7, mix(c[0], c[4], .45)], [1, c[1]]], [x0, y0, x1, y1])
    case 'crystal': return P.linear([[0, c[2]], [.25, c[0]], [.5, c[3]], [.62, c[2]], [1, c[1]]], [x0, y0, x1, y1])
    case 'sunset': return P.linear([[0, c[2]], [.4, c[0]], [.75, c[1]], [1, c[4]]], [x0, y0, x0, y1])
    case 'ocean': return P.linear([[0, c[2]], [.45, c[0]], [1, c[4]]], [x0, y0, x0, y1])
    case 'phoenix': return P.linear([[0, c[2]], [.45, c[0]], [1, c[1]]], [x0, y0, x0, y1])
    case 'galaxy': return P.radial([[0, c[2]], [.35, c[0]], [1, c[1]]], [x0 + (x1 - x0) * .35, y0 + (y1 - y0) * .3, Math.max(x1 - x0, y1 - y0)])
    case 'chaos': return P.radial([[0, c[2]], [.5, c[0]], [1, c[1]]], [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) * .7])
    case 'aurora': return flowing([[0, c[0]], [.35, c[4]], [.7, c[1]], [1, c[2]]], 7)
    case 'holo': return flowing([[0, '#ff6b9a'], [.2, '#ffd166'], [.4, '#7dffb0'], [.6, '#5ec8ff'], [.8, '#b07bff'], [1, '#ff6b9a']], 5)
    case 'genesis': return flowing([[0, '#ffffff'], [.3, c[0]], [.5, '#ffe9a8'], [.7, '#fffaf0'], [.85, '#dff6ff'], [1, '#ffffff']], 8)
    default: return main
  }
}

// 布料上的光影：兩側較暗，中間留白。
export function shading(P, box) {
  return P.once('shade' + box.join(), () => P.linear([[0, '#1d1328', .22], [.22, '#1d1328', 0], [.66, '#1d1328', 0], [1, '#1d1328', .26]], [box[0], 0, box[2], 0]))
}
