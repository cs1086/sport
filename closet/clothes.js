// 上衣、下衣、套裝、襪子和鞋子的畫法。
import { INK, r1, smooth, ribbon, mirror, portion, along, poly, circle, ellipse, star, heart, sparkle, flower, ellipseRot, darker, lighter, mix } from './paint.js?v=1'
import { flip } from './body.js?v=1'

const W = '#fbfaf6'
const line = (d, color, width = 1.4, extra = '') => `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"${extra}/>`
const dot = (x, y, r, color, stroke = INK) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="${color}" stroke="${stroke}" stroke-width="1"/>`

// ---------- 版型 ----------

function sideX(B, y) {
  const rows = [[B.sh.y + 4, B.sh.x], [B.pit.y, B.pit.x], [B.waist.y, B.waist.x], [B.hip.y, B.hip.x], [B.hip.y + 80, B.hip.x + 8]]
  for (let i = 1; i < rows.length; i++) {
    if (y <= rows[i][0]) {
      const [y0, x0] = rows[i - 1], [y1, x1] = rows[i]
      return x0 + (x1 - x0) * Math.max(0, (y - y0) / (y1 - y0))
    }
  }
  return rows.at(-1)[1]
}

// 上半身衣片。neck：crew、v、deepv、scoop、square、high、off、strap。
export function bodice(B, o = {}) {
  const loose = o.loose ?? 2
  const nx = B.neck.x + (o.wide ?? 3)
  const ny = B.sh.y - 9
  const hem = o.hem ?? B.hip.y + 6
  const flare = o.flare ?? 0
  const neckline = o.neck ?? 'crew'
  const R = []
  if (neckline === 'strap') {
    const sw = o.strapWidth ?? 6
    R.push([120 + nx, ny + 2, 1], [120 + nx + sw, ny + 2, 1], [120 + nx + sw + 3, (ny + B.pit.y) / 2 + 6], [120 + B.pit.x - 1 + loose, B.pit.y + 3, 1])
  } else if (neckline === 'off') {
    R.push([120 + B.sh.x + loose + 3, B.sh.y + 12, 1], [120 + B.pit.x + loose + 1, B.pit.y + 2])
  } else {
    R.push([120 + nx, ny, 1], [120 + B.sh.x - 7, B.sh.y - 3], [120 + B.sh.x + loose, B.sh.y + 4, 1], [120 + B.pit.x + loose, B.pit.y])
  }
  if (hem > B.waist.y + 6) R.push([120 + B.waist.x + loose + (o.waistIn ?? 0), B.waist.y])
  R.push([120 + sideX(B, hem) + loose + flare, hem, 1])
  const top = {
    crew: [[120 - nx * .55, ny + 5], [120, ny + 7.5], [120 + nx * .55, ny + 5]],
    v: [[120, ny + 20, 1]],
    deepv: [[120, ny + 34, 1]],
    scoop: [[120 - nx * .6, ny + 10], [120, ny + 14], [120 + nx * .6, ny + 10]],
    square: [[120 - nx, ny + 13, 1], [120 + nx, ny + 13, 1]],
    high: [[120 - nx * .5, ny - 2], [120 + nx * .5, ny - 2]],
    off: [[120 - 18, B.sh.y + 15], [120, B.sh.y + 18], [120 + 18, B.sh.y + 15]],
    strap: [[120 - nx * .5, ny + 15], [120, ny + 18], [120 + nx * .5, ny + 15]],
  }[neckline]
  const bottom = o.curve ? [[120, hem + o.curve]] : []
  const d = smooth([...mirror(R).reverse(), ...top, ...R, ...bottom])
  return { d, hem, ny, nx, box: [B.arm[2][0] - 12, ny - 4, 240 - B.arm[2][0] + 12, Math.max(hem, B.arm[2][1]) + 4] }
}

// 袖子沿手臂展開。len 是從肩膀到手腕的比例。
export function sleeves(B, len, extra = 6, o = {}) {
  return [B.arm, flip(B.arm)].map(arm => {
    const [pts, w] = portion(arm, B.armW, o.from ?? 0, len)
    const widths = w.map((v, i) => v + extra + (o.puff ? Math.sin(Math.PI * i / (w.length - 1)) * o.puff : 0) + (o.bell ? (i / (w.length - 1)) ** 2 * o.bell : 0))
    return ribbon(pts, widths, { start: 'round', end: o.round ? 'round' : 'flat' })
  })
}
export function cuffs(B, len, extra, color, width = 4) {
  let out = ''
  for (const arm of [B.arm, flip(B.arm)]) {
    const a = along(arm, Math.max(0, len - .035)), b = along(arm, len)
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
    const f = len * (B.armW.length - 1), k = Math.min(B.armW.length - 2, Math.floor(f))
    const w = (B.armW[k] + (B.armW[k + 1] - B.armW[k]) * (f - k) + extra) / 2
    const nx = -dy / l * w, ny = dx / l * w
    out += `<path d="M${r1(a[0] + nx)} ${r1(a[1] + ny)}L${r1(a[0] - nx)} ${r1(a[1] - ny)}" stroke="${color}" stroke-width="${width}"/>`
  }
  return out
}

// 褲子：臀部一片加兩條褲管。len 是從胯下到腳踝的比例。
export function trousers(B, o = {}) {
  const waistY = o.waist ?? B.waist.y
  const len = o.len ?? 1
  const extra = o.extra ?? 5
  const hipW = B.hip.x + (o.hipExtra ?? 2)
  const top = sideX(B, waistY) + (o.hipExtra ?? 2)
  const hip = smooth([[120 - top, waistY, 1], [120 + top, waistY, 1], [120 + hipW + 1, B.hip.y], [120 + hipW, B.crotch + 4, 1], [120 - hipW, B.crotch + 4, 1], [120 - hipW - 1, B.hip.y]])
  const legs = [B.leg, flip(B.leg)].map(leg => {
    const [pts, w] = portion(leg, B.legW, 0, len)
    return ribbon(pts, w.map((v, i) => v + extra + (o.flare ? (i / (w.length - 1)) ** 1.6 * o.flare : 0) - (o.taper ? (i / (w.length - 1)) * o.taper : 0)), { start: 'flat', end: 'flat' })
  })
  const end = along(B.leg, len)[1]
  // 胯下中線，讓短褲也看得出是兩條褲管。
  const seam = line(`M120 ${r1(B.crotch - 9)}V${r1(Math.min(end - 1.5, B.crotch + 14))}`, INK, 1.3, ' opacity=".6"')
  return { pieces: [hip, ...legs], waistY, end, seam, box: [120 - hipW - 14, waistY - 2, 120 + hipW + 14, end + 2] }
}

// 裙子：腰到下擺，下擺可做百褶、荷葉或波浪。
export function skirtShape(B, o = {}) {
  const waistY = o.waist ?? B.waist.y
  const hem = o.hem ?? 262
  const half = o.half ?? 40
  const top = sideX(B, waistY) + 1.5
  const pts = [[120 - top, waistY, 1], [120 + top, waistY, 1], [120 + top + (half - top) * .55, (waistY + hem) / 2 + (o.bell ?? 0)], [120 + half, hem, 1]]
  const n = o.waves ?? 0
  const hemPts = []
  for (let i = 1; i < n; i++) {
    const x = 120 + half - 2 * half * i / n
    hemPts.push([x, hem + (o.pleat ? (i % 2 ? 4 : 0) : (i % 2 ? 6 : -1)), o.pleat ? 1 : 0])
  }
  if (!n && o.curve) hemPts.push([120, hem + o.curve])
  const d = smooth([...pts, ...hemPts, [120 - half, hem, 1], [120 - top - (half - top) * .55, (waistY + hem) / 2 + (o.bell ?? 0)]])
  return { d, waistY, hem, half, box: [120 - half - 4, waistY - 2, 120 + half + 4, hem + 8] }
}

function legPoint(B, t, side) {
  const p = along(B.leg, t)
  return side < 0 ? p : [240 - p[0], p[1]]
}

// 在褲管或襪子上畫橫條紋。
function legBand(B, t, extra, color, width = 3, side = 0) {
  let out = ''
  for (const s of side ? [side] : [-1, 1]) {
    const p = legPoint(B, t, s)
    const f = t * (B.legW.length - 1), k = Math.min(B.legW.length - 2, Math.floor(f))
    const w = (B.legW[k] + (B.legW[k + 1] - B.legW[k]) * (f - k) + extra) / 2
    out += `<path d="M${r1(p[0] - w)} ${r1(p[1])}H${r1(p[0] + w)}" stroke="${color}" stroke-width="${width}"/>`
  }
  return out
}

function placket(x, y0, y1, color, buttons = 4, btn = W) {
  let out = line(`M${x} ${y0}V${y1}`, color, 1.3)
  for (let i = 0; i < buttons; i++) out += dot(x + 3, y0 + 6 + i * (y1 - y0 - 10) / Math.max(1, buttons - 1), 1.7, btn)
  return out
}

function collarFlaps(c, ny, nx, color, size = 12) {
  const d = poly([[120 - nx - 1, ny - 2], [120 - 2, ny + 10], [120 - nx + 3, ny + size + 2]]) + poly([[120 + nx + 1, ny - 2], [120 + 2, ny + 10], [120 + nx - 3, ny + size + 2]])
  return d
}

function emblem(cx, cy, c, kind = 'paw') {
  if (kind === 'paw') return `<path d="${ellipse(cx, cy + 1.4, 3.6, 2.9)}${circle(cx - 3.6, cy - 2.6, 1.4)}${circle(cx, cy - 4, 1.4)}${circle(cx + 3.6, cy - 2.6, 1.4)}" fill="${c}"/>`
  if (kind === 'star') return `<path d="${star(cx, cy, 5.5)}" fill="${c}" stroke="${INK}" stroke-width=".9"/>`
  return `<path d="${heart(cx, cy, 4.4)}" fill="${c}" stroke="${INK}" stroke-width=".9"/>`
}

const letter = (x, y, text, fill, stroke, size = 15, skew = -8) =>
  `<text x="${x}" y="${y}" font-family="Barlow,Impact,'Arial Black',sans-serif" font-style="italic" font-weight="900" font-size="${size}" text-anchor="middle" fill="${fill}" stroke="${stroke}" stroke-width="1" paint-order="stroke" transform="skewX(${skew})" style="transform-box:fill-box;transform-origin:center">${text}</text>`

// ---------- 上衣 ----------

function basicTop(ctx, o) {
  const { B, c } = ctx
  const shape = bodice(B, o)
  if (o.sleeve) ctx.cloth('sleeve', sleeves(B, o.sleeve, o.sleeveExtra ?? 6, o.sleeveOpts ?? {}), shape.box, { alt: o.altSleeve })
  ctx.cloth('top', shape.d, shape.box)
  return shape
}

const tops = {
  tee(ctx) {
    const { B, c, g } = ctx
    const s = basicTop(ctx, { neck: 'crew', loose: g === 'f' ? 1 : 3, hem: B.hip.y + (g === 'f' ? 2 : 6), sleeve: .42, sleeveExtra: g === 'f' ? 5 : 6, waistIn: g === 'f' ? -1 : 0 })
    ctx.add('top', line(`M${r1(120 - s.nx * .9)} ${s.ny + 2}Q120 ${s.ny + 12} ${r1(120 + s.nx * .9)} ${s.ny + 2}`, darker(c[0], .2), 2.2))
    if (ctx.tier >= 1 && !ctx.t.pattern) ctx.add('top', emblem(120, 196, c[3], g === 'f' ? 'heart' : 'star'))
  },
  jersey(ctx) {
    const { B, c, g } = ctx
    const s = basicTop(ctx, { neck: 'v', loose: g === 'f' ? 2 : 4, hem: B.hip.y + 8, sleeve: .45, sleeveExtra: 8 })
    ctx.add('sleeve', cuffs(B, .4, 8, c[3], 2.6))
    ctx.add('top', line(`M${r1(120 - s.nx)} ${s.ny}L120 ${s.ny + 20}L${r1(120 + s.nx)} ${s.ny}`, c[3], 2.6))
    ctx.add('top', placket(120, s.ny + 20, s.hem - 2, darker(c[0], .25), 4, c[3] === '#2b2430' ? W : c[3]))
    ctx.add('top', letter(102, 202, g === 'f' ? 'Cats' : 'MAO', c[3], darker(c[0], .4), g === 'f' ? 13 : 14))
    ctx.add('top', letter(140, 210, '8', c[3], darker(c[0], .4), 17))
  },
  hoodie(ctx) {
    const { B, c, g } = ctx
    const s = bodice(B, { neck: 'crew', loose: 4, hem: B.hip.y + 8 })
    ctx.cloth('sleeve', sleeves(B, 1, 7), s.box)
    ctx.add('sleeve', cuffs(B, .965, 7, darker(c[0], .18), 4))
    const hood = smooth([[120 - s.nx - 10, s.ny + 4], [120 - s.nx - 6, s.ny - 8], [120, s.ny - 14], [120 + s.nx + 6, s.ny - 8], [120 + s.nx + 10, s.ny + 4], [120 + s.nx, s.ny + 10], [120, s.ny + 13], [120 - s.nx, s.ny + 10]])
    ctx.cloth('top', [s.d], s.box)
    ctx.cloth('top', hood, s.box, { track: false })
    if (g === 'f') {
      for (const x of [-1, 1]) ctx.cloth('back', poly([[120 + x * 24, 150], [120 + x * 34, 126], [120 + x * 38, 152]]), s.box, { track: false })
      ctx.add('top', `<path d="${ellipse(120, 214, 13, 10)}" fill="${lighter(c[0], .35)}" stroke="${INK}" stroke-width="1.2"/>` + emblem(120, 214, c[3], 'paw'))
    }
    const pocket = smooth([[104, 208, 1], [136, 208, 1], [142, 232, 1], [98, 232, 1]])
    ctx.add('top', `<path d="${pocket}" fill="${darker(c[0], .08)}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`)
    for (const x of [-5, 5]) ctx.add('top', line(`M${120 + x} ${s.ny + 10}q${x / 4} 14 0 24`, c[3], 1.6) + dot(120 + x, s.ny + 35, 1.5, c[3]))
    ctx.add('top', `<rect x="${r1(120 - B.hip.x - 6)}" y="${s.hem - 7}" width="${r1(2 * B.hip.x + 12)}" height="6" fill="${darker(c[0], .18)}" opacity=".85"/>`)
  },
  varsity(ctx) {
    const { B, c, g } = ctx
    const s = bodice(B, { neck: 'v', loose: 4, hem: B.hip.y + 8, waistIn: 1 })
    ctx.cloth('sleeve', sleeves(B, 1, 7), s.box, { alt: true })
    ctx.add('sleeve', cuffs(B, .965, 7, c[0], 5) + cuffs(B, .93, 7, c[3], 1.6))
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', `<path d="M${r1(120 - B.hip.x - 4)} ${s.hem - 4}H${r1(120 + B.hip.x + 4)}" stroke="${c[4]}" stroke-width="5"/><path d="M${r1(120 - B.hip.x - 4)} ${s.hem - 5}H${r1(120 + B.hip.x + 4)}" stroke="${c[3]}" stroke-width="1.4"/>`)
    ctx.add('top', line(`M${r1(120 - s.nx)} ${s.ny}L120 ${s.ny + 20}L${r1(120 + s.nx)} ${s.ny}`, c[4], 4))
    ctx.add('top', line(`M120 ${s.ny + 20}V${s.hem - 2}`, INK, 1.2))
    for (let i = 0; i < 4; i++) ctx.add('top', dot(124, s.ny + 26 + i * 13, 1.8, c[3]))
    ctx.add('top', letter(102, 204, g === 'f' ? 'G' : 'M', c[4], c[3], 22, -4))
  },
  polo(ctx) {
    const { B, c } = ctx
    const s = basicTop(ctx, { neck: 'crew', loose: 3, hem: B.hip.y + 6, sleeve: .4, sleeveExtra: 6 })
    ctx.add('sleeve', cuffs(B, .37, 6, darker(c[0], .15), 3))
    ctx.cloth('top', collarFlaps(c, s.ny, s.nx), s.box, { track: false })
    ctx.add('top', placket(120, s.ny + 8, s.ny + 26, darker(c[0], .3), 2))
    ctx.add('top', emblem(134, 190, c[3] === '#ffffff' ? '#2f8f74' : c[3], 'paw'))
  },
  tank(ctx) {
    const { B, c, g } = ctx
    const s = bodice(B, { neck: 'strap', strapWidth: g === 'f' ? 4 : 7, loose: 1, hem: B.hip.y + 4 })
    ctx.cloth('top', s.d, s.box)
    if (ctx.item.id !== 'base-top' && ctx.tier >= 1) ctx.add('top', letter(120, 206, '23', c[3], darker(c[0], .4), 16))
  },
  cami(ctx) {
    const { B, c } = ctx
    const s = bodice(B, { neck: 'strap', strapWidth: 2.4, loose: 1, hem: B.hip.y + 2, waistIn: -1 })
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', line(`M${r1(120 - s.nx - 3)} ${s.ny + 10}Q120 ${s.ny + 24} ${r1(120 + s.nx + 3)} ${s.ny + 10}`, lighter(c[0], .5), 2.4, ' stroke-dasharray="2 2"'))
    if (ctx.item.id !== 'base-top') ctx.add('top', `<path d="${heart(120, s.ny + 22, 3)}" fill="${c[3] === '#ffffff' ? '#f37ea8' : c[3]}"/>`)
  },
  aloha(ctx) {
    const { B, c, P, t } = ctx
    const s = bodice(B, { neck: 'v', loose: 5, hem: B.hip.y + 8 })
    ctx.cloth('sleeve', sleeves(B, .42, 10), s.box, { pattern: false })
    ctx.cloth('top', s.d, s.box, { pattern: false })
    const flowers = P.pattern('hibiscus', t)
    ctx.add('sleeve', sleeves(B, .42, 10).map(d => `<path d="${d}" fill="${flowers}"/>`).join(''))
    ctx.add('top', `<path d="${s.d}" fill="${flowers}"/>`)
    ctx.cloth('top', collarFlaps(c, s.ny, s.nx, c[0], 14), s.box, { track: false, pattern: false })
    ctx.add('top', placket(120, s.ny + 20, s.hem - 2, darker(c[0], .3), 4))
  },
  shirt(ctx) {
    const { B, c } = ctx
    const s = basicTop(ctx, { neck: 'crew', loose: 3, hem: B.hip.y + 6, sleeve: 1, sleeveExtra: 6 })
    ctx.add('sleeve', cuffs(B, .965, 6, darker(c[0], .12), 5))
    ctx.cloth('top', collarFlaps(c, s.ny, s.nx, c[0], 13), s.box, { track: false })
    ctx.add('top', placket(120, s.ny + 10, s.hem - 2, darker(c[0], .28), 5))
    ctx.add('top', `<path d="M128 184h12v12h-12z" fill="none" stroke="${darker(c[0], .3)}" stroke-width="1.2"/>`)
  },
  suit(ctx) {
    const { B, c, P } = ctx
    const s = bodice(B, { neck: 'deepv', loose: 4, hem: B.hip.y + 14, waistIn: -1 })
    ctx.cloth('sleeve', sleeves(B, 1, 6), s.box)
    ctx.add('sleeve', cuffs(B, .965, 6, W, 3))
    ctx.cloth('top', s.d, s.box)
    const inner = poly([[120 - s.nx + 2, s.ny + 1], [120 + s.nx - 2, s.ny + 1], [120, s.ny + 34]])
    ctx.add('top', `<path d="${inner}" fill="${W}" stroke="${INK}" stroke-width="1.2"/>`)
    ctx.add('top', `<path d="M117 ${s.ny + 5}h6l-1 4 3 20-5 5-5-5 3-20z" fill="${c[4] === '#ffffff' ? '#c0392b' : c[4]}" stroke="${INK}" stroke-width="1"/>`)
    for (const x of [-1, 1]) ctx.cloth('top', poly([[120 + x * (s.nx + 1), s.ny - 1], [120 + x * 3, s.ny + 34], [120 + x * 11, s.ny + 22], [120 + x * (s.nx + 10), s.ny + 12], [120 + x * (s.nx + 6), s.ny + 4]]), s.box, { track: false, shade: false })
    ctx.add('top', line(`M120 ${s.ny + 34}V${s.hem}`, INK, 1.2) + dot(124, s.ny + 44, 1.9, c[3]) + dot(124, s.ny + 56, 1.9, c[3]))
    ctx.add('top', `<path d="M131 186l8-2 1 4-8 2z" fill="${c[3]}" stroke="${INK}" stroke-width=".8"/>`)
  },
  leather(ctx) {
    const { B, c } = ctx
    const s = bodice(B, { neck: 'v', loose: 4, hem: B.hip.y + 6 })
    ctx.cloth('sleeve', sleeves(B, 1, 7), s.box)
    ctx.add('sleeve', cuffs(B, .96, 7, '#c9ced6', 2))
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', `<path d="${poly([[120 - s.nx + 1, s.ny + 1], [120 + s.nx - 1, s.ny + 1], [120 + 4, s.ny + 26], [120 - 4, s.ny + 26]])}" fill="${c[4] === '#e8e6ee' ? '#f4f2ee' : '#2d2c34'}" stroke="${INK}" stroke-width="1.2"/>`)
    for (const x of [-1, 1]) ctx.cloth('top', poly([[120 + x * (s.nx + 1), s.ny - 2], [120 + x * 4, s.ny + 26], [120 + x * 16, s.ny + 30], [120 + x * (s.nx + 14), s.ny + 8]]), s.box, { track: false })
    ctx.add('top', line(`M124 ${s.ny + 28}L132 ${s.hem - 2}`, '#cfd5dd', 2.2, ' stroke-dasharray="1.6 1.4"'))
    for (const [x, y] of [[100, 176], [140, 176], [96, 228], [144, 228]]) ctx.add('top', `<path d="${star(x, y, 2.4, .5, 4)}" fill="#dfe3ea" stroke="${INK}" stroke-width=".6"/>`)
    ctx.add('top', line(`M${r1(120 - B.hip.x - 3)} ${s.hem - 6}H${r1(120 + B.hip.x + 3)}`, darker(c[0], .4), 3))
  },
  track(ctx) {
    const { B, c } = ctx
    const s = bodice(B, { neck: 'high', loose: 4, hem: B.hip.y + 6 })
    ctx.cloth('sleeve', sleeves(B, 1, 7), s.box)
    for (const arm of [B.arm, flip(B.arm)]) {
      const side = arm[0][0] < 120 ? -1 : 1
      const pts = arm.map(([x, y]) => [x + side * 6, y])
      ctx.add('sleeve', line(smooth(pts, false), c[4], 2) + line(smooth(pts.map(([x, y]) => [x + side * -3, y]), false), c[4], 2))
    }
    ctx.add('sleeve', cuffs(B, .965, 7, darker(c[0], .2), 4))
    ctx.cloth('top', s.d, s.box)
    ctx.cloth('top', smooth([[120 - s.nx - 1, s.ny + 2], [120 - s.nx, s.ny - 9, 1], [120 + s.nx, s.ny - 9, 1], [120 + s.nx + 1, s.ny + 2], [120, s.ny + 5]]), s.box, { track: false })
    ctx.add('top', line(`M120 ${s.ny + 4}V${s.hem - 2}`, '#d8dde5', 2.4) + `<rect x="118" y="${s.ny + 8}" width="4" height="7" rx="1" fill="#d8dde5" stroke="${INK}" stroke-width=".8"/>`)
    ctx.add('top', line(`M${r1(120 - B.hip.x - 4)} ${s.hem - 5}H${r1(120 + B.hip.x + 4)}`, darker(c[0], .2), 5))
  },
  sweater(ctx) {
    const { B, c } = ctx
    const s = basicTop(ctx, { neck: 'crew', loose: 5, hem: B.hip.y + 8, sleeve: 1, sleeveExtra: 8 })
    ctx.add('sleeve', cuffs(B, .965, 8, darker(c[0], .14), 6))
    ctx.add('top', line(`M${r1(120 - s.nx)} ${s.ny + 1}Q120 ${s.ny + 13} ${r1(120 + s.nx)} ${s.ny + 1}`, darker(c[0], .16), 5))
    for (let x = 98; x <= 142; x += 11) ctx.add('top', line(`M${x} 178q3 6 0 12t0 12 0 12 0 12 0 12`, darker(c[0], .15), 1.6, ' opacity=".8"'))
    if (ctx.tier >= 1) for (let i = 0; i < 4; i++) ctx.add('top', `<path d="M${100 + i * 13} 196l6.5-7 6.5 7-6.5 7z" fill="${c[3]}" opacity=".85"/>`)
    ctx.add('top', line(`M${r1(120 - B.hip.x - 6)} ${s.hem - 4}H${r1(120 + B.hip.x + 6)}`, darker(c[0], .14), 6))
  },
  armor(ctx) {
    const { B, c, P } = ctx
    const s = bodice(B, { neck: 'crew', loose: 5, hem: B.hip.y + 4, wide: 1 })
    const mail = P.pattern('scales', { c: ['#777', '#555', '#999', '#4d5360', '#777'] })
    const sl = sleeves(B, 1, 5)
    ctx.cloth('sleeve', sl, s.box, { fill: '#8d949f', glow: false })
    ctx.add('sleeve', sl.map(d => `<path d="${d}" fill="${mail}"/>`).join(''))
    ctx.cloth('top', s.d, s.box)
    for (let i = 0; i < 3; i++) ctx.add('top', line(`M${r1(120 - B.waist.x - 2)} ${206 + i * 11}Q120 ${212 + i * 11} ${r1(120 + B.waist.x + 2)} ${206 + i * 11}`, darker(c[0], .4), 1.8))
    ctx.add('top', line(`M120 ${s.ny + 8}V202`, lighter(c[0], .5), 2.4))
    for (const x of [-1, 1]) {
      const pad = smooth([[120 + x * 20, 162], [120 + x * 40, 160], [120 + x * 52, 176], [120 + x * 46, 192, 1], [120 + x * 26, 178]])
      ctx.cloth('top', pad, [120 + Math.min(x * 20, x * 52), 158, 120 + Math.max(x * 20, x * 52), 194])
    }
    ctx.gem('top', star(120, 190, 7, .45, 4), c[3] === '#fff8d6' ? '#e74c3c' : c[3])
  },
  crop(ctx) {
    const { B, c } = ctx
    const s = basicTop(ctx, { neck: 'crew', loose: 1, hem: B.waist.y - 8, sleeve: .4, sleeveExtra: 5, curve: 0 })
    ctx.add('top', line(`M${r1(120 - B.pit.x - 2)} ${s.hem - 3}H${r1(120 + B.pit.x + 2)}`, darker(c[0], .16), 3.5))
    ctx.add('top', line(`M${r1(120 - s.nx * .9)} ${s.ny + 2}Q120 ${s.ny + 12} ${r1(120 + s.nx * .9)} ${s.ny + 2}`, darker(c[0], .2), 2))
  },
  blouse(ctx) {
    const { B, c } = ctx
    const s = basicTop(ctx, { neck: 'crew', loose: 2, hem: B.hip.y + 4, sleeve: .4, sleeveExtra: 7, sleeveOpts: { puff: 6 }, waistIn: -1 })
    ctx.cloth('top', collarFlaps(c, s.ny, s.nx, c[0], 9), s.box, { track: false })
    for (let i = 0; i < 4; i++) ctx.add('top', dot(120, s.ny + 20 + i * 12, 1.6, W))
    bow(ctx, 'top', 120, s.ny + 10, 9, c[3] === '#2b2430' ? '#e85d8e' : c[3])
  },
  sailor(ctx) {
    const { B, c } = ctx
    const s = basicTop(ctx, { neck: 'v', loose: 2, hem: B.hip.y + 4, sleeve: .42, sleeveExtra: 6 })
    ctx.add('sleeve', cuffs(B, .38, 6, c[3], 2.4))
    const collar = poly([[120 - s.nx - 1, s.ny - 1], [120, s.ny + 22], [120 + s.nx + 1, s.ny - 1], [120 + B.sh.x - 2, B.sh.y + 4], [120 + 12, s.ny + 34], [120 - 12, s.ny + 34], [120 - B.sh.x + 2, B.sh.y + 4]])
    const blue = c[0] === '#f6f5f1' || c[0] === '#ffd1e1' ? '#2b3d74' : darker(c[0], .2)
    ctx.cloth('top', collar, s.box, { fill: blue, track: false })
    ctx.add('top', line(`M${120 - B.sh.x + 6} ${B.sh.y + 4}L118 ${s.ny + 29}M${120 + B.sh.x - 6} ${B.sh.y + 4}L122 ${s.ny + 29}`, W, 1.6))
    bow(ctx, 'top', 120, s.ny + 26, 9, '#d63c3a')
  },
  cardigan(ctx) {
    const { B, c } = ctx
    const s = bodice(B, { neck: 'v', loose: 4, hem: B.hip.y + 6 })
    ctx.cloth('sleeve', sleeves(B, 1, 7), s.box)
    ctx.add('sleeve', cuffs(B, .965, 7, darker(c[0], .14), 5))
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', `<path d="${poly([[120 - s.nx + 1, s.ny + 1], [120 + s.nx - 1, s.ny + 1], [120, s.ny + 20]])}" fill="${W}" stroke="${INK}" stroke-width="1.1"/>`)
    ctx.add('top', line(`M120 ${s.ny + 20}V${s.hem - 1}`, INK, 1.1))
    for (let i = 0; i < 4; i++) ctx.add('top', dot(124, s.ny + 26 + i * 12, 1.8, c[3] === '#ffffff' ? '#e9b7c9' : c[3]))
    ctx.add('top', line(`M${r1(120 - B.hip.x - 4)} ${s.hem - 4}H${r1(120 + B.hip.x + 4)}`, darker(c[0], .14), 6))
    ctx.add('top', `<path d="${heart(106, 210, 4)}" fill="${c[4] === '#ffffff' ? '#f37ea8' : c[4]}" stroke="${INK}" stroke-width=".8"/>`)
  },
  offshoulder(ctx) {
    const { B, c } = ctx
    const s = bodice(B, { neck: 'off', loose: 2, hem: B.hip.y + 4, waistIn: -1 })
    ctx.cloth('sleeve', sleeves(B, .48, 8, { from: .2, puff: 5, round: true }), s.box)
    ctx.cloth('top', s.d, s.box)
    const ruffle = []
    for (let i = 0; i <= 10; i++) ruffle.push([120 - B.sh.x - 4 + i * (B.sh.x * 2 + 8) / 10, B.sh.y + 11 + (i % 2 ? 5 : 0) + Math.sin(i / 10 * Math.PI) * 6])
    ctx.cloth('top', smooth([[120 - B.sh.x - 5, B.sh.y + 7], [120, B.sh.y + 12], [120 + B.sh.x + 5, B.sh.y + 7], ...ruffle.reverse()]), s.box, { track: false })
  },
  puff(ctx) {
    const { B, c } = ctx
    const s = basicTop(ctx, { neck: 'square', loose: 2, hem: B.hip.y + 4, sleeve: .38, sleeveExtra: 8, sleeveOpts: { puff: 10, round: true }, waistIn: -1 })
    ctx.add('top', `<path d="M${r1(120 - B.waist.x - 3)} ${B.waist.y - 4}H${r1(120 + B.waist.x + 3)}" stroke="${c[3] === '#ffffff' ? '#f2789f' : c[3]}" stroke-width="5"/>`)
    bow(ctx, 'top', 120, B.waist.y - 4, 8, c[3] === '#ffffff' ? '#f2789f' : c[3])
    ctx.add('top', line(`M${r1(120 - s.nx - 1)} ${s.ny + 12}H${r1(120 + s.nx + 1)}`, W, 2.2, ' stroke-dasharray="2 1.5"'))
  },
  qipao(ctx) {
    const { B, c } = ctx
    const s = basicTop(ctx, { neck: 'high', loose: 1, hem: B.hip.y + 6, sleeve: .22, sleeveExtra: 5, waistIn: -1 })
    qipaoDetails(ctx, s)
  },
  bolero(ctx) {
    const { B, c } = ctx
    const inner = bodice(B, { neck: 'strap', strapWidth: 2.4, loose: 1, hem: B.hip.y + 2, waistIn: -1 })
    ctx.cloth('top', inner.d, inner.box, { fill: W, pattern: false, track: false })
    const s = bodice(B, { neck: 'deepv', loose: 3, hem: B.pit.y + 12, curve: 0 })
    ctx.cloth('sleeve', sleeves(B, 1, 6), s.box)
    ctx.add('sleeve', cuffs(B, .965, 6, c[3], 2))
    const jacket = smooth([[120 - B.sh.x - 3, B.sh.y + 4, 1], [120 - B.sh.x + 6, B.sh.y - 3], [120 - s.nx, s.ny, 1], [120 - 6, B.pit.y + 6], [120 - 10, B.pit.y + 14, 1], [120 - B.pit.x - 4, B.pit.y + 12, 1]])
    ctx.cloth('top', [jacket, smooth(mirror([[120 - B.sh.x - 3, B.sh.y + 4, 1], [120 - B.sh.x + 6, B.sh.y - 3], [120 - s.nx, s.ny, 1], [120 - 6, B.pit.y + 6], [120 - 10, B.pit.y + 14, 1], [120 - B.pit.x - 4, B.pit.y + 12, 1]]))], s.box)
  },
  idol(ctx) {
    const { B, c, P } = ctx
    const s = bodice(B, { neck: 'v', loose: 3, hem: B.hip.y + 4, waistIn: -1 })
    ctx.cloth('sleeve', sleeves(B, .9, 7, { puff: 6 }), s.box)
    ctx.add('sleeve', cuffs(B, .88, 7, c[3], 3))
    const peplum = smooth([[120 - B.waist.x - 2, B.waist.y, 1], [120 + B.waist.x + 2, B.waist.y, 1], [120 + B.hip.x + 14, B.hip.y + 8], [120 + 8, B.hip.y + 4], [120 - 8, B.hip.y + 4], [120 - B.hip.x - 14, B.hip.y + 8]])
    ctx.cloth('top', peplum, s.box)
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', `<path d="${s.d}" fill="${P.pattern('dots', { c: [c[0], c[0], c[0], c[3], c[3]] })}" opacity=".55"/>`)
    for (const x of [-1, 1]) ctx.cloth('top', smooth([[120 + x * 18, 160], [120 + x * 36, 158], [120 + x * 44, 168], [120 + x * 38, 174, 1], [120 + x * 22, 170]]), s.box, { fill: c[3], track: false })
    ctx.gem('top', star(120, s.ny + 26, 6.5), c[3])
  },
}

function qipaoDetails(ctx, s) {
  const { B, c } = ctx
  ctx.cloth('top', smooth([[120 - s.nx - 1, s.ny + 3], [120 - s.nx, s.ny - 9, 1], [120 + s.nx, s.ny - 9, 1], [120 + s.nx + 1, s.ny + 3], [120, s.ny + 4]]), s.box, { track: false })
  ctx.add('top', line(`M120 ${s.ny + 3}Q132 ${s.ny + 6} ${120 + B.pit.x - 1} ${B.pit.y + 2}`, c[3], 2.2))
  for (const [x, y] of [[124, s.ny + 5], [131, s.ny + 9], [139, s.ny + 15]]) ctx.add('top', `<path d="M${x - 3} ${y}h6M${x} ${y - 2}v4" stroke="${c[3]}" stroke-width="1.8" stroke-linecap="round"/>`)
  ctx.add('top', `<path d="${flower(106, 204, 9)}" fill="${c[3]}" opacity=".85"/>` + `<circle cx="106" cy="204" r="2" fill="${c[4] === '#ffd36e' ? '#c1123f' : c[4]}"/>`)
}

function bow(ctx, layer, x, y, s, color) {
  const d = `M${x} ${y}C${x - s * 1.4} ${y - s * 1.1} ${x - s * 1.7} ${y + s * .9} ${x} ${y}ZM${x} ${y}C${x + s * 1.4} ${y - s * 1.1} ${x + s * 1.7} ${y + s * .9} ${x} ${y}Z`
  const tails = `M${x - 1} ${y}l-${s * .5} ${s * 1.3} ${s * .35} -.4M${x + 1} ${y}l${s * .5} ${s * 1.3} -${s * .35} -.4`
  ctx.add(layer, `<path d="${tails}" stroke="${color}" stroke-width="${s * .35}" fill="none" stroke-linecap="round"/><path d="${d}" fill="${color}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="${r1(s * .28)}" fill="${darker(color, .2)}" stroke="${INK}" stroke-width="1"/>`)
}

// ---------- 下衣 ----------

function waistband(ctx, y, x, color, buckle) {
  ctx.add('bottom', `<path d="M${r1(120 - x)} ${y + 2.5}H${r1(120 + x)}" stroke="${color}" stroke-width="5"/>`)
  if (buckle) ctx.add('bottom', `<rect x="115" y="${y - .5}" width="10" height="6.5" rx="1" fill="${buckle}" stroke="${INK}" stroke-width="1"/>`)
}

const bottoms = {
  shorts(ctx) {
    const { B, c, g } = ctx
    const s = trousers(B, { waist: B.waist.y + (g === 'm' ? 4 : 2), len: g === 'f' ? .28 : .34, extra: g === 'f' ? 6 : 8, hipExtra: 3 })
    ctx.cloth('bottom', s.pieces, s.box)
    ctx.add('bottom', s.seam)
    waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 3, darker(c[0], .2))
    ctx.add('bottom', line(`M118 ${s.waistY + 3}l-2 7M122 ${s.waistY + 3}l2 7`, W, 1.2))
    for (const sx of [-1, 1]) ctx.add('bottom', line(`M${r1(120 + sx * (B.hip.x + 3))} ${s.waistY + 8}L${r1(120 + sx * (B.hip.x + 4.6))} ${s.end - 1}`, c[3] === '#2b2430' ? W : c[3], 2.4))
  },
  cargo(ctx) {
    const { B, c } = ctx
    const s = trousers(B, { waist: B.waist.y + 4, len: .5, extra: 9, hipExtra: 3 })
    ctx.cloth('bottom', s.pieces, s.box)
    ctx.add('bottom', s.seam)
    waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 3, '#3b3227', '#c9b06b')
    for (const sx of [-1, 1]) {
      const p = legPoint(B, .32, sx)
      ctx.add('bottom', `<rect x="${r1(p[0] + sx * 4 - 7)}" y="${r1(p[1] - 6)}" width="14" height="15" rx="2" fill="${darker(c[0], .1)}" stroke="${INK}" stroke-width="1.2"/><path d="M${r1(p[0] + sx * 4 - 7)} ${r1(p[1] - 1)}h14" stroke="${INK}" stroke-width="1"/>`)
    }
  },
  jeans(ctx) { jeans(ctx, {}) },
  ripped(ctx) { jeans(ctx, { ripped: true }) },
  joggers(ctx) {
    const { B, c } = ctx
    const s = trousers(B, { waist: B.waist.y + 4, len: .97, extra: 8, hipExtra: 3, taper: 6 })
    ctx.cloth('bottom', s.pieces, s.box)
    ctx.add('bottom', s.seam)
    waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 3, darker(c[0], .2))
    ctx.add('bottom', legBand(B, .95, 4, darker(c[0], .22), 5))
    for (const sx of [-1, 1]) {
      const pts = B.leg.map(([x, y]) => [sx < 0 ? x - B.legW[0] / 2 - 2 : 240 - x + B.legW[0] / 2 + 2, y]).slice(0, 3)
      ctx.add('bottom', line(`M${r1(pts[0][0])} ${s.waistY + 8}L${r1(pts[2][0] + sx * -3)} ${pts[2][1] + 10}`, c[3] === '#2b2430' ? W : c[3], 2))
    }
  },
  baseball(ctx) {
    const { B, c, g } = ctx
    const s = trousers(B, { waist: B.waist.y + (g === 'm' ? 4 : 0), len: .64, extra: g === 'f' ? 6 : 8, hipExtra: 3 })
    ctx.cloth('bottom', s.pieces, s.box)
    ctx.add('bottom', s.seam)
    waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 3, INK, '#d9dde4')
    ctx.add('bottom', legBand(B, .62, 6, darker(c[0], .18), 4))
    const piping = c[0] === '#f6f5f1' || c[0] === '#a8adb6' ? '#2b3d74' : c[3]
    for (const sx of [-1, 1]) ctx.add('bottom', line(`M${r1(120 + sx * (B.hip.x + 3))} ${s.waistY + 7}L${r1(legPoint(B, .6, sx)[0] + sx * (B.legW[1] / 2 + 3))} ${s.end - 3}`, piping, 2.4))
  },
  slacks(ctx) {
    const { B, c } = ctx
    const s = trousers(B, { waist: B.waist.y + 4, len: 1, extra: 6, hipExtra: 3 })
    ctx.cloth('bottom', s.pieces, s.box)
    ctx.add('bottom', s.seam)
    waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 3, '#1d1b22', '#e6c46a')
    for (const sx of [-1, 1]) ctx.add('bottom', line(`M${r1(legPoint(B, .05, sx)[0])} ${s.waistY + 12}L${r1(legPoint(B, .98, sx)[0])} ${s.end - 2}`, darker(c[0], .25), 1.2))
  },
  hakama(ctx) {
    const { B, c } = ctx
    const s = trousers(B, { waist: B.waist.y - 2, len: .98, extra: 12, hipExtra: 6, flare: 22 })
    ctx.cloth('bottom', s.pieces, s.box)
    ctx.add('bottom', s.seam)
    for (const sx of [-1, 1]) for (const k of [-6, 0, 6]) {
      const a = legPoint(B, .08, sx), b = legPoint(B, .96, sx)
      ctx.add('bottom', line(`M${r1(a[0] + k * .6)} ${r1(a[1])}L${r1(b[0] + k * 1.6)} ${r1(b[1])}`, darker(c[0], .3), 1.2))
    }
    ctx.add('bottom', `<path d="M${r1(120 - B.waist.x - 6)} ${B.waist.y - 2}H${r1(120 + B.waist.x + 6)}" stroke="${c[3] === '#f4f1e6' ? '#f4f1e6' : c[3]}" stroke-width="7"/><path d="M114 ${B.waist.y + 2}l-8 16M122 ${B.waist.y + 2}l-6 18" stroke="${c[3]}" stroke-width="3" stroke-linecap="round"/>`)
  },
  board(ctx) {
    const { B, c, P, t } = ctx
    const s = trousers(B, { waist: B.waist.y + 4, len: .52, extra: 12, hipExtra: 4 })
    ctx.cloth('bottom', s.pieces, s.box, { pattern: false })
    ctx.add('bottom', s.pieces.map(d => `<path d="${d}" fill="${P.pattern('hibiscus', t)}"/>`).join(''))
    ctx.add('bottom', s.seam)
    waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 4, darker(c[0], .25))
    ctx.add('bottom', line(`M118 ${s.waistY + 3}q-3 10 -6 12M122 ${s.waistY + 3}q3 10 6 12`, W, 1.4))
  },
  armorlegs(ctx) {
    const { B, c } = ctx
    const under = trousers(B, { waist: B.waist.y + 4, len: 1, extra: 5, hipExtra: 3 })
    ctx.cloth('bottom', under.pieces, under.box, { fill: '#4b4f5c', glow: false, track: false })
    ctx.add('bottom', under.seam)
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) ctx.cloth('bottom', smooth([[120 + sx * 4, 230 + i * 10], [120 + sx * 34, 228 + i * 10], [120 + sx * 38, 242 + i * 10, 1], [120 + sx * 6, 244 + i * 10, 1]]), [84, 226, 156, 270])
      const a = legPoint(B, .58, sx), b = legPoint(B, .97, sx)
      ctx.cloth('bottom', ribbon([a, b], [B.legW[1] + 8, B.legW[3] + 7], { start: 'round', end: 'flat' }), [80, 280, 160, 344])
      ctx.gem('bottom', circle(a[0], a[1] + 2, 3.5), c[3])
    }
  },
  pleated(ctx) {
    const { B, c } = ctx
    const s = skirtShape(B, { hem: 266, half: 42, waves: 10, pleat: true })
    ctx.cloth('bottom', s.d, s.box)
    for (let i = 1; i < 10; i++) ctx.add('bottom', line(`M${r1(120 - B.waist.x + i * B.waist.x * 2 / 10)} ${s.waistY + 6}L${r1(120 - 42 + i * 84 / 10)} ${s.hem + (i % 2 ? 4 : 0) - 1}`, darker(c[0], .3), 1.1))
    waistband(ctx, s.waistY, B.waist.x + 2, darker(c[0], .15))
  },
  aline(ctx) {
    const { B, c } = ctx
    const s = skirtShape(B, { hem: 270, half: 38, curve: 3 })
    ctx.cloth('bottom', s.d, s.box)
    waistband(ctx, s.waistY, B.waist.x + 2, darker(c[0], .2))
    for (let i = 0; i < 4; i++) ctx.add('bottom', dot(120, s.waistY + 12 + i * 12, 1.7, c[3] === '#ffffff' ? '#d9b46a' : c[3]))
    ctx.add('bottom', line(`M120 ${s.waistY + 5}V${s.hem + 2}`, darker(c[0], .3), 1))
  },
  tutu(ctx) {
    const { B, c } = ctx
    for (const [hem, half, alpha] of [[258, 58, .55], [250, 52, .75], [242, 44, 1]]) {
      const s = skirtShape(B, { hem, half, waves: 14, bell: -6 })
      ctx.cloth('bottom', s.d, [62, 206, 178, 264], { width: 2.6, shade: alpha === 1 })
      if (alpha < 1) ctx.add('bottom', `<path d="${s.d}" fill="${W}" opacity="${1 - alpha}"/>`)
    }
    waistband(ctx, B.waist.y, B.waist.x + 2, darker(c[0], .15))
    ctx.add('bottom', `<path d="${sparkle(100, 236, 3)}${sparkle(142, 230, 2.6)}${sparkle(126, 248, 2.2)}" fill="#fff"/>`)
  },
  long(ctx) {
    const { B, c } = ctx
    const s = skirtShape(B, { hem: 330, half: 50, waves: 8 })
    ctx.cloth('bottom', s.d, s.box)
    for (const x of [-26, -10, 10, 26]) ctx.add('bottom', line(`M${120 + x * .3} ${s.waistY + 10}Q${120 + x * .7} 280 ${120 + x * 1.4} ${s.hem - 2}`, darker(c[0], .2), 1.1, ' opacity=".8"'))
    waistband(ctx, s.waistY, B.waist.x + 2, darker(c[0], .15))
    bow(ctx, 'bottom', 132, s.waistY + 2, 6, c[3] === '#ffffff' ? '#b08a4e' : c[3])
  },
  denimshorts(ctx) {
    const { B, c } = ctx
    const s = trousers(B, { waist: B.waist.y, len: .22, extra: 7, hipExtra: 2 })
    ctx.cloth('bottom', s.pieces, s.box)
    ctx.add('bottom', s.seam)
    waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 2, darker(c[0], .15), '#d9b46a')
    ctx.add('bottom', legBand(B, .2, 8, lighter(c[0], .2), 5))
    ctx.add('bottom', line(`M106 ${s.waistY + 6}q4 9 10 9M134 ${s.waistY + 6}q-4 9 -10 9`, c[3], 1.1, ' stroke-dasharray="2 1.6"'))
  },
  leggings(ctx) {
    const { B, c } = ctx
    const s = trousers(B, { waist: B.waist.y, len: .97, extra: 1.5, hipExtra: 1 })
    ctx.cloth('bottom', s.pieces, s.box)
    ctx.add('bottom', s.seam)
    waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 1, darker(c[0], .2))
    for (const sx of [-1, 1]) ctx.add('bottom', line(`M${r1(120 + sx * (B.hip.x + 1))} ${s.waistY + 8}L${r1(legPoint(B, .95, sx)[0] + sx * (B.legW[3] / 2 + 1))} ${s.end - 3}`, lighter(c[0], .35), 1.6))
  },
  culottes(ctx) {
    const { B, c } = ctx
    const s = trousers(B, { waist: B.waist.y - 2, len: .8, extra: 10, hipExtra: 4, flare: 16 })
    ctx.cloth('bottom', s.pieces, s.box)
    ctx.add('bottom', s.seam)
    waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 4, darker(c[0], .2))
    bow(ctx, 'bottom', 120, s.waistY + 2, 6, darker(c[0], .3))
  },
  tiered(ctx) {
    const { B, c } = ctx
    const tiers = [[276, 48], [256, 40], [236, 32]]
    for (const [hem, half] of tiers) {
      const s = skirtShape(B, { hem, half, waves: 12, bell: -4 })
      ctx.cloth('bottom', s.d, [70, 206, 170, 284])
      ctx.add('bottom', line(`M${120 - half + 4} ${hem - 3}Q120 ${hem + 2} ${120 + half - 4} ${hem - 3}`, W, 2, ' stroke-dasharray="1.6 2.2"'))
    }
    waistband(ctx, B.waist.y, B.waist.x + 2, darker(c[0], .15))
  },
}

function sideXFor(B, y) { return sideX(B, y) }

function jeans(ctx, o) {
  const { B, c, g } = ctx
  const s = trousers(B, { waist: B.waist.y + (g === 'm' ? 4 : 0), len: 1, extra: g === 'f' ? 4 : 6, hipExtra: 3 })
  ctx.cloth('bottom', s.pieces, s.box)
  ctx.add('bottom', s.seam)
  waistband(ctx, s.waistY, sideXFor(B, s.waistY) + 3, darker(c[0], .2), '#d6b36a')
  const thread = c[3] === '#e8e6ee' ? '#bfbcc8' : '#e8b25a'
  ctx.add('bottom', line(`M${r1(120 - B.hip.x + 2)} ${s.waistY + 6}q8 10 15 9M${r1(120 + B.hip.x - 2)} ${s.waistY + 6}q-8 10 -15 9M120 ${s.waistY + 6}v15`, thread, 1, ' stroke-dasharray="2 1.6"'))
  ctx.add('bottom', legBand(B, .97, 6, lighter(c[0], .15), 4))
  if (o.ripped) for (const sx of [-1, 1]) for (const t of [.44, .56]) {
    const p = legPoint(B, t, sx)
    ctx.add('bottom', `<path d="${ellipse(p[0], p[1], 5.5, 1.8)}" fill="#f3e6d6" stroke="${W}" stroke-width="1"/>` + line(`M${r1(p[0] - 5)} ${r1(p[1] - 1)}h10M${r1(p[0] - 4)} ${r1(p[1] + 1)}h8`, W, .9))
  }
}

// ---------- 襪子與鞋子 ----------

function sockPieces(B, from, extra = 1.5) {
  return [B.leg, flip(B.leg)].map(leg => {
    const [pts, w] = portion(leg, B.legW, from, 1)
    return ribbon(pts, w.map(v => v + extra), { start: 'flat', end: 'flat' })
  })
}
function sockFeet(B) {
  return [B.leg[3][0], 240 - B.leg[3][0]].map(x => smooth([[x - 8.6, B.foot - 7], [x + 8.6, B.foot - 7], [x + 10.6, B.foot + 2], [x, B.foot + 6.6], [x - 10.6, B.foot + 2]]))
}

function sock(ctx, from, o = {}) {
  const { B, c } = ctx
  const pieces = [...sockPieces(B, from, o.extra ?? 1.5), ...sockFeet(B)]
  ctx.cloth('socks', pieces, [84, along(B.leg, from)[1] - 2, 156, B.foot + 8])
  if (o.cuff !== false) ctx.add('socks', legBand(B, from + .025, 2.5, darker(c[0], .14), 4))
  return pieces
}

const socks = {
  ankle(ctx) { sock(ctx, .9) },
  crew(ctx) {
    sock(ctx, .74)
    if (ctx.tier >= 1 || ctx.item.theme !== 'white') ctx.add('socks', legBand(ctx.B, .8, 2.5, ctx.c[3] === '#2b2430' ? '#d63c3a' : ctx.c[3], 2.2))
  },
  knee(ctx) {
    sock(ctx, .52)
    ctx.add('socks', legBand(ctx.B, .58, 2.5, ctx.c[3], 2))
  },
  thigh(ctx) {
    sock(ctx, .2, { extra: 2 })
    ctx.add('socks', legBand(ctx.B, .245, 3, darker(ctx.c[0], .2), 2.4))
    if (ctx.tier >= 2) for (const s of [-1, 1]) {
      const p = legPoint(ctx.B, .24, s)
      bow(ctx, 'socks', p[0] + s * 6, p[1] + 2, 5, ctx.c[3] === '#ffffff' ? '#f37ea8' : ctx.c[3])
    }
  },
  stirrup(ctx) {
    const { B, c } = ctx
    ctx.cloth('socks', [...sockPieces(B, .52, 1.5), ...sockFeet(B)], [84, 288, 156, B.foot + 8], { fill: W, pattern: false, glow: false, track: false })
    const outer = sockPieces(B, .52, 2.5)
    ctx.cloth('socks', outer, [84, 288, 156, B.foot + 8])
    for (const s of [-1, 1]) {
      const p = legPoint(B, .86, s)
      ctx.add('socks', `<path d="M${r1(p[0] - 6)} ${r1(p[1] + 16)}Q${r1(p[0])} ${r1(p[1] - 12)} ${r1(p[0] + 6)} ${r1(p[1] + 16)}Z" fill="${W}" stroke="${INK}" stroke-width="1.2"/>`)
    }
    ctx.add('socks', legBand(B, .6, 3, c[3] === '#f4f1e6' ? '#d13d3d' : c[3], 2.4) + legBand(B, .65, 3, W, 2))
  },
  striped(ctx) {
    const { B, c } = ctx
    sock(ctx, .5, { cuff: false })
    for (const t of [.54, .6, .66]) ctx.add('socks', legBand(B, t, 2.5, c[3] === '#2b2430' ? '#d63c3a' : c[3], 2.6))
  },
  compression(ctx) {
    sock(ctx, .5, { extra: 1 })
    for (const s of [-1, 1]) {
      const p = legPoint(ctx.B, .72, s)
      ctx.add('socks', line(`M${r1(p[0] - 5)} ${r1(p[1] - 10)}L${r1(p[0] + 5)} ${r1(p[1] + 2)}M${r1(p[0] - 5)} ${r1(p[1])}L${r1(p[0] + 5)} ${r1(p[1] + 12)}`, ctx.c[3] === '#2b2430' ? '#2f80ff' : ctx.c[3], 2))
    }
  },
  lace(ctx) {
    const { B, c } = ctx
    sock(ctx, .84, { cuff: false })
    for (const s of [-1, 1]) {
      const p = legPoint(B, .84, s)
      let d = ''
      for (let i = 0; i < 5; i++) d += circle(p[0] - 9 + i * 4.5, p[1] + 1, 2.6)
      ctx.add('socks', `<path d="${d}" fill="${W}" stroke="${INK}" stroke-width=".9"/>`)
    }
  },
  warmers(ctx) {
    const { B, c } = ctx
    const pieces = []
    for (const s of [-1, 1]) {
      const pts = []
      for (let i = 0; i <= 6; i++) {
        const p = legPoint(B, .62 + i * .06, s)
        pts.push([p[0] - 11 - (i % 2) * 2, p[1]])
      }
      const right = pts.map(([x, y]) => [2 * legPoint(B, .62 + (y - pts[0][1]) / 400, s)[0] - x, y])
      pieces.push(smooth([...pts, ...right.reverse()]))
    }
    sock(ctx, .9, { cuff: false })
    ctx.cloth('socks', pieces, [84, 296, 156, 346])
    for (let i = 0; i < 5; i++) ctx.add('socks', legBand(B, .66 + i * .065, 4, darker(c[0], .16), 1.2))
  },
}

function shoeShape(x, top, o = {}) {
  const f = 343
  const w = o.wide ?? 0
  return smooth([[x - 10 - w, top, 1], [x + 10 + w, top, 1], [x + 12 + w, f - 4], [x + 14 + w, f + 4], [x + 9 + w, f + 9, 1], [x - 9 - w, f + 9, 1], [x - 14 - w, f + 4], [x - 12 - w, f - 4]])
}
function soleShape(x, h = 4, w = 0) {
  return smooth([[x - 14.5 - w, 347, 1], [x + 14.5 + w, 347, 1], [x + 13.5 + w, 352 + h - 4], [x + 10 + w, 352 + h - 2, 1], [x - 10 - w, 352 + h - 2, 1], [x - 13.5 - w, 352 + h - 4]])
}
const feet = B => [B.leg[3][0], 240 - B.leg[3][0]]

function shoe(ctx, o = {}) {
  const { B, c } = ctx
  const xs = feet(B)
  const top = o.top ?? 333
  const bodies = xs.map(x => shoeShape(x, top, o))
  if (o.shaft) for (const s of [-1, 1]) bodies.push(ribbon([legPoint(B, o.shaft, s), legPoint(B, .97, s)], [B.legW[1] + 5, B.legW[3] + 7], { start: 'flat', end: 'flat' }))
  const box = [80, (o.shaft ? along(B.leg, o.shaft)[1] : top) - 2, 160, 358]
  ctx.cloth('shoes', bodies, box)
  if (o.sole !== false) ctx.cloth('shoes', xs.map(x => soleShape(x, o.soleH ?? 4, o.wide ?? 0)), box, { fill: o.soleColor ?? W, pattern: false, track: false, glow: false })
  return xs
}

const shoes = {
  sneaker(ctx) {
    const { c } = ctx
    const xs = shoe(ctx)
    for (const x of xs) {
      ctx.add('shoes', `<path d="${ellipse(x, 349, 9, 3)}" fill="${lighter(c[0], .35)}" opacity=".55"/>`)
      ctx.add('shoes', line(`M${x - 5} 336l10 3M${x - 5} 340l10-3M${x - 5} 343l10 2`, c[3] === '#2b2430' ? '#e8e6ee' : W, 1.3))
      const s = x < 120 ? -1 : 1
      ctx.add('shoes', line(`M${x + s * 3} 345q${s * 6} -1 ${s * 10} -6`, c[3] === '#2b2430' ? '#d63c3a' : c[3], 2.2))
    }
  },
  hightop(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { shaft: .8 })
    for (const x of xs) {
      ctx.add('shoes', line(`M${x - 4} 318l8 3M${x - 4} 324l8-3M${x - 4} 330l8 3M${x - 4} 336l8-3`, W, 1.2))
      const s = x < 120 ? -1 : 1
      ctx.add('shoes', `<circle cx="${x + s * 7}" cy="326" r="3.6" fill="${c[3] === '#2b2430' ? '#d63c3a' : c[3]}" stroke="${INK}" stroke-width="1"/>`)
      ctx.add('shoes', line(`M${x + s * 2} 346q${s * 6} -1 ${s * 10} -7`, c[4] === '#ffffff' ? '#ffce23' : c[4], 2.2))
    }
  },
  cleats(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { soleColor: darker(c[0], .3) })
    for (const x of xs) {
      ctx.add('shoes', `<path d="M${x - 10} 354l2 5 2-5M${x - 1} 355l1.5 5 1.5-5M${x + 7} 354l2 5 2-5" fill="#c9ced6" stroke="${INK}" stroke-width=".8"/>`)
      ctx.add('shoes', line(`M${x - 5} 336l10 3M${x - 5} 340l10-3`, W, 1.3))
      const s = x < 120 ? -1 : 1
      ctx.add('shoes', line(`M${x + s * 2} 344l${s * 9} -7M${x + s * 4} 347l${s * 9} -7`, c[3] === '#2b2430' ? W : c[3], 1.8))
    }
  },
  slipon(ctx) {
    const xs = shoe(ctx, { top: 337 })
    for (const x of xs) ctx.add('shoes', `<path d="M${x - 7} 337q7 4 14 0" stroke="${INK}" stroke-width="1.2" fill="none"/>`)
  },
  boots(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { shaft: .7, soleColor: '#3b2a1f', soleH: 5 })
    for (const x of xs) ctx.add('shoes', line(`M${x - 4} 312l8 3M${x - 4} 318l8-3M${x - 4} 324l8 3M${x - 4} 330l8-3`, c[3], 1.4) + `<path d="M${x - 9} 306h18" stroke="${darker(c[0], .25)}" stroke-width="3"/>`)
  },
  loafer(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { top: 338, soleColor: '#2a1d17' })
    for (const x of xs) ctx.add('shoes', `<path d="M${x - 8} 341h16" stroke="${darker(c[0], .3)}" stroke-width="3"/><path d="${ellipse(x, 341, 3, 1.6)}" fill="#e6c46a" stroke="${INK}" stroke-width=".6"/><path d="${ellipse(x - 3, 347, 4, 1.6)}" fill="#fff" opacity=".35"/>`)
  },
  sandal(ctx) {
    const { B, c } = ctx
    const xs = feet(B)
    ctx.cloth('shoes', xs.map(x => soleShape(x, 5)), [80, 330, 160, 358], { fill: darker(c[0], .2) })
    for (const x of xs) {
      ctx.cloth('shoes', [`M${x - 12} 334h24v6h-24z`, `M${x - 12} 342h24v5h-24z`], [80, 330, 160, 358], { track: false })
    }
  },
  geta(ctx) {
    const { B, c } = ctx
    const xs = feet(B)
    for (const x of xs) {
      ctx.cloth('shoes', [`M${x - 13} 347h26v5h-26z`, `M${x - 10} 352h5v6h-5zM${x + 5} 352h5v6h-5z`], [80, 330, 160, 360])
      ctx.add('shoes', `<path d="M${x - 9} 347L${x} 337L${x + 9} 347" stroke="${c[3] === '#5b3a22' ? '#c0392b' : '#c0392b'}" stroke-width="3" fill="none" stroke-linecap="round"/>`)
    }
  },
  rocket(ctx) {
    const { c, P } = ctx
    const xs = shoe(ctx, { shaft: .72, soleColor: '#5d6573', soleH: 6, wide: 1 })
    for (const x of xs) {
      ctx.add('shoes', `<rect x="${x - 7}" y="314" width="14" height="5" rx="2" fill="${c[3]}" stroke="${INK}" stroke-width="1"/><circle cx="${x}" cy="330" r="3" fill="${c[4]}" stroke="${INK}" stroke-width="1"/>`)
      ctx.add('fx', `<path class="${P.anim ? 'dl-flame' : ''}" d="M${x - 8} 357Q${x} 384 ${x + 8} 357Q${x} 362 ${x - 8} 357Z" fill="${P.linear([[0, '#fff6a8'], [.5, '#ffb02e'], [1, '#ff3d1f', 0]], [0, 357, 0, 384])}"/>`)
    }
  },
  winged(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { top: 330 })
    for (const x of xs) {
      const s = x < 120 ? -1 : 1
      ctx.cloth('shoes', smooth([[x + s * 12, 340], [x + s * 26, 322], [x + s * 30, 330], [x + s * 24, 334], [x + s * 30, 338], [x + s * 22, 342], [x + s * 14, 346]]), [70, 318, 170, 350], { fill: c[2], track: false })
      ctx.add('shoes', line(`M${x - 5} 336l10 3M${x - 5} 340l10-3`, c[3], 1.3))
    }
  },
  maryjane(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { top: 338, soleColor: darker(c[0], .3) })
    for (const x of xs) ctx.add('shoes', `<path d="M${x - 10} 337h20" stroke="${darker(c[0], .2)}" stroke-width="3"/><circle cx="${x + (x < 120 ? -6 : 6)}" cy="337" r="2" fill="#f3e6b0" stroke="${INK}" stroke-width=".7"/><path d="${ellipse(x - 3, 347, 4, 1.6)}" fill="#fff" opacity=".4"/>`)
  },
  flats(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { top: 340, soleH: 2 })
    for (const x of xs) bow(ctx, 'shoes', x, 342, 4, c[3] === '#ffffff' ? '#f37ea8' : darker(c[0], .2))
  },
  platform(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { soleH: 11, soleColor: c[3] === '#ffffff' ? '#fbfaf6' : lighter(c[3], .4) })
    for (const x of xs) ctx.add('shoes', line(`M${x - 5} 336l10 3M${x - 5} 340l10-3`, W, 1.3) + line(`M${x - 14} 353h28`, darker(c[0], .2), 1.2))
  },
  longboots(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { shaft: .5, soleColor: '#2a1d17', soleH: 5 })
    for (const s of [-1, 1]) {
      const p = legPoint(ctx.B, .52, s)
      ctx.add('shoes', `<path d="M${r1(p[0] - 11)} ${r1(p[1] + 3)}h22" stroke="${darker(c[0], .25)}" stroke-width="4"/>`)
    }
    for (const x of xs) ctx.add('shoes', `<path d="${ellipse(x - 3, 347, 4, 1.6)}" fill="#fff" opacity=".3"/>`)
  },
  rollers(ctx) {
    const { c } = ctx
    const xs = shoe(ctx, { shaft: .8, soleColor: '#e9e4d8', soleH: 4 })
    for (const x of xs) {
      ctx.add('shoes', `<circle cx="${x - 7}" cy="358" r="4.5" fill="${c[3] === '#ffffff' ? '#f37ea8' : c[3]}" stroke="${INK}" stroke-width="1.2"/><circle cx="${x + 7}" cy="358" r="4.5" fill="${c[3] === '#ffffff' ? '#f37ea8' : c[3]}" stroke="${INK}" stroke-width="1.2"/>`)
      ctx.add('shoes', line(`M${x - 4} 320l8 3M${x - 4} 326l8-3M${x - 4} 332l8 3`, W, 1.2))
    }
  },
  glass(ctx) {
    const { c, P } = ctx
    const xs = feet(ctx.B)
    const glassy = P.linear([[0, '#ffffff', .95], [.4, c[0], .55], [.6, c[3], .45], [1, '#ffffff', .9]], [80, 330, 160, 356])
    ctx.cloth('shoes', xs.map(x => shoeShape(x, 336)), [80, 330, 160, 356], { fill: glassy })
    for (const x of xs) ctx.add('shoes', `<path d="M${x - 6} 341l4 5M${x + 3} 339l3 6" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><path d="${star(x, 337, 3.2, .45, 4)}" fill="#fff"/>`)
  },
}

// ---------- 套裝 ----------

function longCoat(ctx, o = {}) {
  const { B } = ctx
  const s = bodice(B, { neck: o.neck ?? 'v', loose: o.loose ?? 5, hem: o.hem ?? 286, flare: o.flare ?? 6, waistIn: o.waistIn ?? 0 })
  ctx.cloth('sleeve', sleeves(B, o.sleeve ?? 1, o.sleeveExtra ?? 7, o.sleeveOpts ?? {}), s.box)
  ctx.cloth('top', s.d, s.box)
  return s
}

const sets = {
  pro(ctx) {
    const { B, c, g, P } = ctx
    const light = lighter(c[0], .88)
    const pin = P.pattern('vstripe', { c: [light, light, light, c[0], c[0]] })
    const s = bodice(B, { neck: 'v', loose: 4, hem: B.hip.y + 8 })
    const sl = sleeves(B, .45, 8)
    const pants = trousers(B, { waist: B.waist.y + (g === 'm' ? 4 : 0), len: .64, extra: 8, hipExtra: 3 })
    ctx.cloth('bottom', pants.pieces, pants.box, { fill: light })
    ctx.add('bottom', pants.seam)
    ctx.add('bottom', pants.pieces.map(d => `<path d="${d}" fill="${pin}" opacity=".5"/>`).join(''))
    ctx.add('bottom', legBand(B, .62, 6, c[0], 4))
    ctx.cloth('sleeve', sl, s.box, { fill: light })
    ctx.add('sleeve', sl.map(d => `<path d="${d}" fill="${pin}" opacity=".5"/>`).join('') + cuffs(B, .42, 8, c[0], 3))
    ctx.cloth('top', s.d, s.box, { fill: light })
    ctx.add('top', `<path d="${s.d}" fill="${pin}" opacity=".5"/>`)
    ctx.add('top', line(`M${r1(120 - s.nx)} ${s.ny}L120 ${s.ny + 20}L${r1(120 + s.nx)} ${s.ny}`, c[0], 3) + placket(120, s.ny + 20, s.hem - 2, c[0], 4, c[0]))
    ctx.add('top', letter(108, 202, 'Maoge', c[0], W, 15))
    ctx.add('top', letter(140, 216, '1', c[0], W, 14))
    waistband(ctx, pants.waistY, B.hip.x + 3, INK, '#d9dde4')
    if (ctx.tier >= 4) ctx.gem('top', star(102, 186, 5), c[0])
  },
  ninja(ctx) {
    const { B, c } = ctx
    const pants = trousers(B, { waist: B.waist.y, len: 1, extra: 10, hipExtra: 4, taper: 6 })
    ctx.cloth('bottom', pants.pieces, pants.box)
    ctx.add('bottom', pants.seam)
    for (const t of [.7, .78, .86, .94]) ctx.add('bottom', legBand(B, t, 5, darker(c[0], .35), 2))
    const s = bodice(B, { neck: 'v', loose: 5, hem: B.hip.y + 10 })
    ctx.cloth('sleeve', sleeves(B, 1, 7), s.box)
    for (const t of [.74, .82, .9]) ctx.add('sleeve', cuffs(B, t, 6, darker(c[0], .35), 1.6))
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', line(`M${r1(120 - s.nx)} ${s.ny}L${120 + 14} ${B.waist.y}`, darker(c[0], .35), 2))
    ctx.add('top', `<path d="M${r1(120 - B.waist.x - 5)} ${B.waist.y - 2}H${r1(120 + B.waist.x + 5)}" stroke="${c[3] === '#e8e6ee' ? '#c0392b' : c[3]}" stroke-width="8"/><path d="M134 ${B.waist.y}l6 20M138 ${B.waist.y}l10 16" stroke="${c[3] === '#e8e6ee' ? '#c0392b' : c[3]}" stroke-width="3.6" stroke-linecap="round"/>`)
    ctx.cloth('face', smooth([[80, 118], [120, 112], [160, 118], [156, 136], [120, 156, 1], [84, 136]]), [80, 110, 160, 156])
    ctx.add('face', line('M92 124Q120 120 148 124', darker(c[0], .4), 1.2))
  },
  pirate(ctx) {
    const { B, c } = ctx
    const pants = trousers(B, { waist: B.waist.y + 4, len: .9, extra: 6, hipExtra: 3 })
    ctx.cloth('bottom', pants.pieces, pants.box, { fill: '#e9dfc9' })
    ctx.add('bottom', pants.seam)
    const inner = bodice(B, { neck: 'v', loose: 2, hem: B.hip.y + 4 })
    ctx.cloth('top', inner.d, inner.box, { fill: '#f6efe0', pattern: false, glow: false, track: false })
    for (let i = 0; i < 4; i++) ctx.add('top', `<path d="${ellipse(120, inner.ny + 18 + i * 7, 7 - i, 3.2)}" fill="#fff" stroke="${INK}" stroke-width="1"/>`)
    const s = bodice(B, { neck: 'deepv', loose: 6, hem: 290, flare: 10, wide: 7 })
    ctx.cloth('sleeve', sleeves(B, 1, 9, { bell: 6 }), s.box)
    ctx.add('sleeve', cuffs(B, .9, 14, c[3], 6))
    const coatL = smooth([[120 - B.sh.x - 6, B.sh.y + 4, 1], [120 - B.sh.x + 4, B.sh.y - 4], [120 - s.nx, s.ny, 1], [120 - 14, 236], [120 - 24, 292, 1], [120 - B.hip.x - 18, 292, 1], [120 - B.pit.x - 6, B.pit.y]])
    ctx.cloth('top', [coatL, smooth(mirror([[120 - B.sh.x - 6, B.sh.y + 4, 1], [120 - B.sh.x + 4, B.sh.y - 4], [120 - s.nx, s.ny, 1], [120 - 14, 236], [120 - 24, 292, 1], [120 - B.hip.x - 18, 292, 1], [120 - B.pit.x - 6, B.pit.y]]))], s.box)
    ctx.add('top', line(`M${120 - s.nx} ${s.ny}L${120 - 14} 236L${120 - 24} 290M${120 + s.nx} ${s.ny}L${120 + 14} 236L${120 + 24} 290`, c[3], 3))
    ctx.add('top', `<path d="M${r1(120 - B.waist.x - 4)} ${B.waist.y + 4}H${r1(120 + B.waist.x + 4)}" stroke="#3b2a1f" stroke-width="8"/><rect x="113" y="${B.waist.y - 1}" width="14" height="10" rx="2" fill="#e6c46a" stroke="${INK}" stroke-width="1.2"/>`)
    for (const y of [190, 206, 222]) ctx.add('top', dot(102, y, 2, '#e6c46a') + dot(138, y, 2, '#e6c46a'))
  },
  detective(ctx) {
    const { B, c } = ctx
    const pants = trousers(B, { waist: B.waist.y + 4, len: 1, extra: 6, hipExtra: 3 })
    ctx.cloth('bottom', pants.pieces, pants.box, { fill: '#3b3a44' })
    ctx.add('bottom', pants.seam)
    const s = longCoat(ctx, { neck: 'v', hem: 300, flare: 8, sleeveExtra: 8 })
    ctx.add('sleeve', cuffs(B, .86, 8, darker(c[0], .25), 3))
    ctx.add('top', `<path d="${poly([[120 - s.nx + 1, s.ny + 1], [120 + s.nx - 1, s.ny + 1], [120, s.ny + 20]])}" fill="${W}" stroke="${INK}" stroke-width="1.1"/>`)
    for (const x of [-1, 1]) ctx.cloth('top', poly([[120 + x * (s.nx + 1), s.ny - 2], [120 + x * 2, s.ny + 22], [120 + x * 14, s.ny + 26], [120 + x * (s.nx + 18), s.ny + 10], [120 + x * (s.nx + 10), s.ny]]), s.box, { track: false })
    ctx.add('top', `<path d="M${r1(120 - B.waist.x - 7)} ${B.waist.y}H${r1(120 + B.waist.x + 7)}" stroke="${darker(c[0], .3)}" stroke-width="6"/><rect x="114" y="${B.waist.y - 4}" width="12" height="8" fill="none" stroke="${INK}" stroke-width="1.5"/>`)
    for (const y of [194, 208, 236, 252]) ctx.add('top', dot(110, y, 2, '#3b2a1f') + dot(130, y, 2, '#3b2a1f'))
    ctx.add('top', line('M120 242V298', INK, 1.2))
  },
  astro(ctx) {
    const { B, c } = ctx
    const pants = trousers(B, { waist: B.waist.y, len: 1, extra: 12, hipExtra: 6 })
    ctx.cloth('bottom', pants.pieces, pants.box)
    ctx.add('bottom', pants.seam)
    for (const s of [-1, 1]) {
      const p = legPoint(B, .52, s)
      ctx.add('bottom', `<rect x="${r1(p[0] - 10)}" y="${r1(p[1] - 6)}" width="20" height="13" rx="5" fill="${darker(c[0], .12)}" stroke="${INK}" stroke-width="1.2"/>`)
    }
    ctx.add('bottom', legBand(B, .95, 12, c[3] === '#2b2430' ? '#d63c3a' : c[3], 6))
    const s = bodice(B, { neck: 'high', loose: 8, hem: B.hip.y + 6 })
    ctx.cloth('sleeve', sleeves(B, 1, 12), s.box)
    ctx.add('sleeve', cuffs(B, .95, 12, c[3] === '#2b2430' ? '#d63c3a' : c[3], 6))
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', `<rect x="106" y="184" width="28" height="22" rx="3" fill="#dfe5ee" stroke="${INK}" stroke-width="1.4"/><circle cx="113" cy="191" r="2.6" fill="#ff4d4d"/><circle cx="121" cy="191" r="2.6" fill="#ffce23"/><circle cx="129" cy="191" r="2.6" fill="#3fb950"/><rect x="110" y="198" width="20" height="4" rx="1" fill="#2f80ff"/>`)
    ctx.add('top', `<path d="M${r1(120 - B.hip.x - 6)} ${B.waist.y + 8}H${r1(120 + B.hip.x + 6)}" stroke="#5d6573" stroke-width="5"/>`)
    for (const s of [-1, 1]) ctx.add('sleeve', `<path d="${circle(120 + s * 38, 190, 6)}" fill="#2f80ff" stroke="${INK}" stroke-width="1.2"/><path d="${star(120 + s * 38, 190, 3.6)}" fill="#fff"/>`)
  },
  rocker(ctx) {
    const { B, c } = ctx
    const pants = trousers(B, { waist: B.waist.y + 4, len: 1, extra: 3, hipExtra: 2 })
    ctx.cloth('bottom', pants.pieces, pants.box, { fill: '#25242b' })
    ctx.add('bottom', pants.seam)
    for (const s of [-1, 1]) {
      const p = legPoint(B, .5, s)
      ctx.add('bottom', line(`M${r1(p[0] - 5)} ${r1(p[1])}h10M${r1(p[0] - 4)} ${r1(p[1] + 3)}h8`, '#b9b6c2', 1))
    }
    const tee = bodice(B, { neck: 'crew', loose: 2, hem: B.hip.y + 4 })
    ctx.cloth('top', tee.d, tee.box, { fill: '#f4f2ee', pattern: false, glow: false, track: false })
    ctx.add('top', `<path d="M122 180l-8 14h6l-4 14 12-18h-6l4-10z" fill="${c[3]}" stroke="${INK}" stroke-width="1"/>`)
    const s = bodice(B, { neck: 'deepv', loose: 4, hem: B.hip.y + 4, wide: 6 })
    ctx.cloth('sleeve', sleeves(B, 1, 7), s.box)
    const jacket = side => smooth([[120 + side * (B.sh.x + 4), B.sh.y + 4, 1], [120 + side * (B.sh.x - 6), B.sh.y - 4], [120 + side * s.nx, s.ny, 1], [120 + side * 14, 200], [120 + side * 16, B.hip.y + 4, 1], [120 + side * (B.hip.x + 4), B.hip.y + 4, 1], [120 + side * (B.pit.x + 4), B.pit.y]])
    ctx.cloth('top', [jacket(-1), jacket(1)], s.box)
    for (const [x, y] of [[96, 170], [144, 170], [92, 196], [148, 196]]) ctx.add('top', `<path d="${star(x, y, 2.6, .5, 4)}" fill="#e3e6ec" stroke="${INK}" stroke-width=".6"/>`)
    ctx.add('top', line(`M104 ${B.hip.y + 2}Q116 ${B.hip.y + 16} 134 ${B.hip.y + 4}`, '#c9ced6', 2.2, ' stroke-dasharray="2.4 1.6"'))
  },
  panda(ctx) {
    const { B, c } = ctx
    const black = '#25232b'
    for (const x of [-1, 1]) ctx.cloth('back', circle(120 + x * 42, 44, 13), [100, 30, 140, 60], { fill: black, track: false })
    const pants = trousers(B, { waist: B.waist.y - 4, len: 1, extra: 10, hipExtra: 6 })
    ctx.cloth('bottom', pants.pieces, pants.box)
    ctx.add('bottom', pants.seam)
    const legs = [B.leg, flip(B.leg)].map(leg => { const [p, w] = portion(leg, B.legW, .45, 1); return ribbon(p, w.map(v => v + 10), { start: 'round', end: 'flat' }) })
    ctx.cloth('bottom', legs, pants.box, { fill: black, track: false })
    const s = bodice(B, { neck: 'high', loose: 8, hem: B.hip.y + 10 })
    ctx.cloth('sleeve', sleeves(B, 1, 10), s.box, { fill: black })
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', `<path d="${ellipse(120, 214, 20, 18)}" fill="${lighter(c[0], .4)}" stroke="${INK}" stroke-width="1.2"/>` + emblem(120, 212, c[3] === '#2b2430' ? '#f5a3b8' : c[3], 'paw'))
    ctx.add('top', line(`M120 ${s.ny + 2}V196`, INK, 1.2, ' stroke-dasharray="2 2"'))
  },
  prince(ctx) {
    const { B, c } = ctx
    const capeColor = c[4] === '#d9dde6' ? '#c0392b' : c[4] === '#e8ecf8' ? '#1d4fd1' : c[4]
    ctx.cloth('back', smooth([[86, 160], [154, 160], [176, 300], [150, 318], [120, 312], [90, 318], [64, 300]]), [60, 156, 180, 320], { fill: capeColor })
    const pants = trousers(B, { waist: B.waist.y + 4, len: 1, extra: 5, hipExtra: 3 })
    ctx.cloth('bottom', pants.pieces, pants.box, { fill: '#fbf8f0' })
    ctx.add('bottom', pants.seam)
    for (const sx of [-1, 1]) ctx.add('bottom', line(`M${r1(120 + sx * (B.hip.x + 3))} ${pants.waistY + 8}L${r1(legPoint(B, .97, sx)[0] + sx * (B.legW[3] / 2 + 3))} ${pants.end - 2}`, '#e6c46a', 2.6))
    const s = longCoat(ctx, { neck: 'high', hem: B.hip.y + 22, flare: 4, loose: 5 })
    ctx.add('sleeve', cuffs(B, .95, 7, '#e6c46a', 5))
    ctx.add('top', line(`M120 ${s.ny}V${s.hem - 2}`, '#e6c46a', 2))
    for (const y of [176, 190, 204, 218]) ctx.add('top', dot(114, y, 2, '#e6c46a') + dot(126, y, 2, '#e6c46a'))
    ctx.add('top', `<path d="M${120 - B.sh.x + 2} ${B.sh.y + 2}L${120 + B.waist.x + 2} ${B.waist.y + 4}" stroke="${capeColor}" stroke-width="7" stroke-linecap="round"/>`)
    for (const x of [-1, 1]) {
      ctx.cloth('top', smooth([[120 + x * 22, 162], [120 + x * 42, 160], [120 + x * 48, 170], [120 + x * 42, 176, 1], [120 + x * 24, 172]]), s.box, { fill: '#e6c46a', track: false, pattern: false })
      for (let i = 0; i < 4; i++) ctx.add('top', line(`M${120 + x * (26 + i * 5)} 175v8`, '#e6c46a', 1.6))
    }
    ctx.gem('top', star(106, 196, 6), '#e6c46a')
  },
  samurai(ctx) {
    const { B, c } = ctx
    const pants = trousers(B, { waist: B.waist.y, len: .98, extra: 12, hipExtra: 6, flare: 14 })
    ctx.cloth('bottom', pants.pieces, pants.box, { fill: '#2b2a35' })
    ctx.add('bottom', pants.seam)
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) ctx.cloth('bottom', smooth([[120 + sx * 4, 226 + i * 11], [120 + sx * 38, 224 + i * 11], [120 + sx * 42, 238 + i * 11, 1], [120 + sx * 6, 240 + i * 11, 1]]), [76, 222, 164, 270])
    const s = bodice(B, { neck: 'v', loose: 6, hem: B.hip.y })
    ctx.cloth('sleeve', sleeves(B, 1, 8), s.box, { fill: '#2b2a35' })
    ctx.cloth('top', s.d, s.box)
    for (let i = 0; i < 5; i++) ctx.add('top', line(`M${r1(120 - B.waist.x - 3)} ${180 + i * 11}Q120 ${184 + i * 11} ${r1(120 + B.waist.x + 3)} ${180 + i * 11}`, c[3], 1.8, ' stroke-dasharray="3 2"'))
    for (const x of [-1, 1]) for (let i = 0; i < 3; i++) ctx.cloth('top', poly([[120 + x * 26, 164 + i * 9], [120 + x * 52, 168 + i * 9], [120 + x * 52, 178 + i * 9], [120 + x * 26, 174 + i * 9]]), [66, 160, 174, 200])
    ctx.gem('top', circle(120, 200, 4.5), c[3])
  },
  knight(ctx) {
    const { B, c } = ctx
    const capeColor = c[4] === '#ffffff' ? '#2f5bd8' : c[4]
    ctx.cloth('back', smooth([[88, 160], [152, 160], [170, 306], [120, 318], [70, 306]]), [66, 156, 174, 320], { fill: capeColor === '#596170' ? '#1d4fd1' : capeColor })
    bottoms.armorlegs(ctx)
    tops.armor(ctx)
    ctx.add('top', `<path d="M112 196h16v26l-8 8-8-8z" fill="#fbfaf6" stroke="${INK}" stroke-width="1.2"/><path d="M120 200v24M114 208h12" stroke="#c0392b" stroke-width="3"/>`)
  },
  emperor(ctx) {
    const { B, c, P } = ctx
    ctx.cloth('back', smooth([[84, 160], [156, 160], [186, 330], [120, 346], [54, 330]]), [50, 156, 190, 350], { fill: darker(c[0], .35), pattern: false })
    const robe = skirtShape(B, { waist: B.waist.y, hem: 350, half: 54, waves: 0, curve: 2 })
    ctx.cloth('bottom', robe.d, robe.box)
    ctx.add('bottom', `<path d="M120 ${B.waist.y + 6}V348" stroke="${c[3]}" stroke-width="3"/>`)
    const s = bodice(B, { neck: 'v', loose: 7, hem: B.hip.y + 8 })
    ctx.cloth('sleeve', sleeves(B, .95, 10, { bell: 16 }), s.box)
    ctx.add('sleeve', cuffs(B, .9, 24, c[3], 4))
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', line(`M${120 - s.nx} ${s.ny}L120 ${s.ny + 20}L${120 + s.nx} ${s.ny}`, c[3], 4))
    ctx.add('top', `<path d="M${r1(120 - B.waist.x - 6)} ${B.waist.y}H${r1(120 + B.waist.x + 6)}" stroke="${c[3]}" stroke-width="10"/>`)
    ctx.gem('top', circle(120, B.waist.y, 5.5), '#e74c3c')
    const dragon = `M96 280Q84 250 104 238Q126 228 120 256Q114 282 140 276Q158 270 150 300`
    ctx.add('bottom', line(dragon, c[3], 5, ' opacity=".9"') + `<path d="${circle(150, 302, 4)}" fill="${c[3]}"/>`)
    for (const x of [-1, 1]) ctx.cloth('top', smooth([[120 + x * 18, 160], [120 + x * 44, 156], [120 + x * 54, 170], [120 + x * 46, 180, 1], [120 + x * 22, 172]]), s.box, { fill: c[3], track: false, pattern: false })
  },
  cheer(ctx) {
    const { B, c } = ctx
    const skirt = skirtShape(B, { hem: 262, half: 44, waves: 12, pleat: true })
    ctx.cloth('bottom', skirt.d, skirt.box)
    for (let i = 1; i < 12; i++) ctx.add('bottom', line(`M${r1(120 - B.waist.x + i * B.waist.x * 2 / 12)} ${skirt.waistY + 6}L${r1(120 - 44 + i * 88 / 12)} ${skirt.hem + (i % 2 ? 4 : 0) - 1}`, i % 3 ? darker(c[0], .3) : W, 1.2))
    const s = bodice(B, { neck: 'v', loose: 1, hem: B.waist.y - 4, curve: 0 })
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', `<path d="M${120 - B.pit.x} 194L120 212L${120 + B.pit.x} 194" stroke="${W}" stroke-width="5" fill="none"/><path d="M${120 - B.pit.x} 194L120 212L${120 + B.pit.x} 194" stroke="${c[3] === '#2b2430' ? '#ffce23' : c[3]}" stroke-width="2" fill="none"/>`)
    ctx.add('top', letter(120, 192, 'GO!', W, darker(c[0], .4), 12))
  },
  tennis(ctx) {
    const { B, c } = ctx
    const skirt = skirtShape(B, { hem: 260, half: 40, waves: 10, pleat: true })
    ctx.cloth('bottom', skirt.d, skirt.box)
    const s = bodice(B, { neck: 'strap', strapWidth: 8, loose: 1, hem: B.waist.y + 2 })
    ctx.cloth('top', s.d, s.box)
    const trim = c[0] === '#f6f5f1' ? '#3fb950' : '#ffffff'
    ctx.add('top', line(`M${r1(120 - s.nx)} ${s.ny + 2}Q120 ${s.ny + 20} ${r1(120 + s.nx)} ${s.ny + 2}`, trim, 2.4))
    ctx.add('bottom', line(`M${120 - 40} 257H${120 + 40}`, trim, 2))
    ctx.add('top', emblem(132, 192, trim, 'star'))
  },
  sailor(ctx) {
    const { B, c } = ctx
    const skirt = skirtShape(B, { hem: 270, half: 42, waves: 10, pleat: true })
    const navy = c[0] === '#f6f5f1' || c[0] === '#ffd1e1' ? '#2b3d74' : c[0]
    ctx.cloth('bottom', skirt.d, skirt.box, { fill: navy })
    for (let i = 1; i < 10; i++) ctx.add('bottom', line(`M${r1(120 - B.waist.x + i * B.waist.x * 2 / 10)} ${skirt.waistY + 6}L${r1(120 - 42 + i * 84 / 10)} ${skirt.hem + (i % 2 ? 4 : 0) - 1}`, darker(navy, .4), 1.1))
    tops.sailor({ ...ctx, c: [c[0] === '#2b3d74' ? '#f6f5f1' : c[0], ...c.slice(1)] })
  },
  maid(ctx) {
    const { B, c } = ctx
    for (const [hem, half, fill] of [[286, 50, W], [278, 46, c[0]]]) {
      const s = skirtShape(B, { hem, half, waves: 14 })
      ctx.cloth('bottom', s.d, s.box, { fill: fill === W ? W : undefined, pattern: fill !== W })
    }
    const apron = smooth([[106, 212, 1], [134, 212, 1], [142, 262], [146, 272, 1], [94, 272, 1], [98, 262]])
    ctx.cloth('bottom', apron, [90, 210, 150, 276], { fill: W, track: false })
    ctx.add('bottom', line('M98 268Q120 274 142 268', '#e9b7c9', 2, ' stroke-dasharray="2 2"'))
    const s = bodice(B, { neck: 'crew', loose: 2, hem: B.waist.y + 4 })
    ctx.cloth('sleeve', sleeves(B, .36, 8, { puff: 8, round: true }), s.box)
    ctx.cloth('top', s.d, s.box)
    ctx.cloth('top', collarFlaps(c, s.ny, s.nx, W, 9), s.box, { fill: W, track: false })
    bow(ctx, 'top', 120, s.ny + 10, 7, c[3] === '#ffffff' ? '#e85d8e' : '#e85d8e')
    ctx.add('top', `<path d="M108 ${s.ny + 18}h24v22h-24z" fill="${W}" stroke="${INK}" stroke-width="1.1"/>`)
  },
  qipao(ctx) {
    const { B, c } = ctx
    const dress = skirtShape(B, { waist: B.waist.y, hem: 332, half: 30, curve: 2 })
    ctx.cloth('bottom', dress.d, dress.box)
    ctx.add('bottom', `<path d="M136 268L${120 + 30} 332H134Z" fill="#f3d9c4" stroke="${INK}" stroke-width="1.2"/>` + line(`M136 268L134 332`, ctx.c[3], 2))
    const s = bodice(B, { neck: 'high', loose: 1, hem: B.waist.y + 8, waistIn: -1 })
    ctx.cloth('sleeve', sleeves(B, .22, 5), s.box)
    ctx.cloth('top', s.d, s.box)
    qipaoDetails(ctx, s)
    ctx.add('bottom', `<path d="${flower(106, 296, 10)}" fill="${c[3]}" opacity=".7"/>`)
  },
  kimono(ctx) {
    const { B, c } = ctx
    for (const side of [-1, 1]) {
      const arm = side < 0 ? B.arm : flip(B.arm)
      const [x, y] = along(arm, .55)
      ctx.cloth('sleeve', smooth([[x - 14, y - 16], [x + 14, y - 16], [x + side * 4 + 16, 296], [x + side * 4, 304, 1], [x + side * 4 - 16, 296]]), [40, 170, 200, 306])
    }
    const robe = skirtShape(B, { waist: B.waist.y, hem: 340, half: 34, curve: 2 })
    ctx.cloth('bottom', robe.d, robe.box)
    const s = bodice(B, { neck: 'deepv', loose: 3, hem: B.waist.y + 10 })
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', line(`M${120 - s.nx} ${s.ny}L${120 + 6} ${s.ny + 34}`, W, 3) + line(`M${120 + s.nx} ${s.ny}L${120 - 2} ${s.ny + 28}`, c[3], 2))
    ctx.add('top', `<path d="M${r1(120 - B.waist.x - 3)} ${B.waist.y - 6}H${r1(120 + B.waist.x + 3)}V${B.waist.y + 8}H${r1(120 - B.waist.x - 3)}Z" fill="${c[3] === '#ffffff' ? '#e85d8e' : c[3]}" stroke="${INK}" stroke-width="1.4"/><path d="M${r1(120 - B.waist.x - 3)} ${B.waist.y + 1}H${r1(120 + B.waist.x + 3)}" stroke="${c[4]}" stroke-width="2"/>`)
    ctx.add('bottom', line(`M${120 + 4} ${B.waist.y + 10}L${120 + 10} 338`, darker(c[0], .3), 1.4))
  },
  catsuit(ctx) {
    const { B, c } = ctx
    for (const x of [-1, 1]) ctx.cloth('back', poly([[120 + x * 26, 56], [120 + x * 48, 18], [120 + x * 58, 66]]), [60, 16, 180, 68], { track: false })
    ctx.cloth('back', smooth([[150, 250], [186, 236], [196, 200], [204, 190], [206, 206], [196, 246], [156, 262]]), [146, 186, 210, 264], { track: false })
    const pants = trousers(B, { waist: B.waist.y - 4, len: 1, extra: 10, hipExtra: 6 })
    ctx.cloth('bottom', pants.pieces, pants.box)
    ctx.add('bottom', pants.seam)
    const s = bodice(B, { neck: 'high', loose: 7, hem: B.hip.y + 10 })
    ctx.cloth('sleeve', sleeves(B, 1, 10), s.box)
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', `<path d="${ellipse(120, 214, 18, 17)}" fill="${lighter(c[0], .45)}" stroke="${INK}" stroke-width="1.2"/>` + emblem(120, 212, '#f5a3b8', 'paw'))
    bow(ctx, 'top', 120, s.ny + 6, 7, '#f37ea8')
  },
  idol(ctx) {
    const { B, c, P } = ctx
    for (const [hem, half] of [[262, 56], [252, 48], [244, 40]]) {
      const s = skirtShape(B, { hem, half, waves: 14, bell: -5 })
      ctx.cloth('bottom', s.d, [62, 206, 178, 268])
    }
    tops.idol(ctx)
    for (const x of [-1, 1]) bow(ctx, 'bottom', 120 + x * 26, B.waist.y + 4, 7, c[3])
    ctx.add('bottom', `<path d="${sparkle(96, 238, 3.4)}${sparkle(150, 232, 3)}${sparkle(124, 252, 2.6)}" fill="#fff"/>`)
  },
  magical(ctx) {
    const { B, c } = ctx
    for (const side of [-1, 1]) ctx.cloth('back', smooth([[120 + side * 8, 212], [120 + side * 40, 230], [120 + side * 58, 300], [120 + side * 46, 296], [120 + side * 36, 314], [120 + side * 22, 250]]), [60, 208, 180, 316], { fill: c[3] === '#ffffff' ? '#ffb3d1' : lighter(c[3], .2), track: false })
    for (const [hem, half] of [[264, 52], [252, 44]]) {
      const s = skirtShape(B, { hem, half, waves: 12, bell: -4 })
      ctx.cloth('bottom', s.d, [64, 206, 176, 270])
    }
    const s = bodice(B, { neck: 'square', loose: 1, hem: B.waist.y + 6, waistIn: -1 })
    ctx.cloth('sleeve', sleeves(B, .36, 8, { puff: 10, round: true }), s.box)
    ctx.cloth('top', s.d, s.box)
    bow(ctx, 'top', 120, s.ny + 22, 12, c[3] === '#ffffff' ? '#ff5f9e' : c[3])
    ctx.gem('top', heart(120, s.ny + 22, 4), '#ffd36b')
    ctx.add('top', `<path d="M${r1(120 - B.waist.x - 2)} ${B.waist.y}H${r1(120 + B.waist.x + 2)}" stroke="#ffd36b" stroke-width="3"/>`)
    ctx.gem('bottom', star(120, 250, 6), '#ffd36b')
  },
  lolita(ctx) {
    const { B, c } = ctx
    for (const [hem, half, i] of [[282, 52, 0], [266, 48, 1], [250, 42, 2]]) {
      const s = skirtShape(B, { hem, half, waves: 16, bell: -8 })
      ctx.cloth('bottom', s.d, [64, 206, 176, 288])
      ctx.add('bottom', line(`M${120 - half + 4} ${hem - 3}Q120 ${hem + 2} ${120 + half - 4} ${hem - 3}`, W, 2.6, ' stroke-dasharray="1.4 2"'))
      if (i === 0) for (const x of [-30, 0, 30]) bow(ctx, 'bottom', 120 + x, hem - 10, 5, darker(c[0], .25))
    }
    const s = bodice(B, { neck: 'square', loose: 1, hem: B.waist.y + 6, waistIn: -1 })
    ctx.cloth('sleeve', sleeves(B, .4, 8, { puff: 9, round: true }), s.box)
    ctx.cloth('top', s.d, s.box)
    for (let i = 0; i < 3; i++) ctx.add('top', `<path d="M110 ${s.ny + 18 + i * 9}q10 6 20 0" stroke="${W}" stroke-width="2.4" fill="none" stroke-dasharray="1.6 1.6"/>`)
    bow(ctx, 'top', 120, s.ny + 12, 8, c[3] === '#ffffff' ? '#f37ea8' : c[3])
  },
  princess(ctx) {
    const { B, c } = ctx
    const gown = skirtShape(B, { hem: 352, half: 78, waves: 10, bell: -18 })
    ctx.cloth('bottom', gown.d, gown.box)
    for (const x of [-44, -14, 14, 44]) ctx.add('bottom', line(`M${120 + x * .2} ${B.waist.y + 10}Q${120 + x * .8} 290 ${120 + x * 1.5} 350`, darker(c[0], .2), 1.4, ' opacity=".7"'))
    const drape = smooth([[94, 218], [146, 218], [160, 252], [140, 270], [120, 256], [100, 270], [80, 252]])
    ctx.cloth('bottom', drape, [76, 214, 164, 274], { track: false })
    for (const x of [-30, 0, 30]) ctx.gem('bottom', circle(120 + x, 250 + Math.abs(x) * .2, 3.2), c[3] === '#ffffff' ? '#ff9ad5' : c[3])
    const s = bodice(B, { neck: 'square', loose: 1, hem: B.waist.y + 6, waistIn: -1 })
    ctx.cloth('sleeve', sleeves(B, .38, 8, { puff: 12, round: true }), s.box)
    ctx.cloth('top', s.d, s.box)
    ctx.gem('top', heart(120, s.ny + 22, 5), c[3] === '#ffffff' ? '#ff5f9e' : c[3])
    ctx.add('top', `<path d="M${r1(120 - B.waist.x - 2)} ${B.waist.y + 1}Q120 ${B.waist.y + 8} ${r1(120 + B.waist.x + 2)} ${B.waist.y + 1}" stroke="${c[3]}" stroke-width="3" fill="none"/>`)
  },
  ice(ctx) {
    const { B, c, P } = ctx
    ctx.add('back', `<path d="${smooth([[86, 160], [154, 160], [200, 340], [120, 356], [40, 340]])}" fill="${P.linear([[0, '#ffffff', .85], [1, c[0], .35]], [0, 160, 0, 356])}" stroke="${INK}" stroke-width="1.6"/>`)
    const gown = skirtShape(B, { hem: 354, half: 66, waves: 9, bell: -10 })
    ctx.cloth('bottom', gown.d, gown.box)
    for (let i = 0; i < 6; i++) ctx.add('bottom', `<path d="${star(90 + i * 12, 330 - (i % 2) * 14, 4, .3, 6)}" fill="#fff" opacity=".85"/>`)
    const s = bodice(B, { neck: 'v', loose: 1, hem: B.waist.y + 6, waistIn: -1 })
    ctx.cloth('sleeve', sleeves(B, 1, 3), s.box, { fill: P.linear([[0, '#ffffff', .8], [1, c[0], .6]], [60, 170, 60, 240]) })
    ctx.cloth('top', s.d, s.box)
    for (const x of [-1, 1]) ctx.cloth('top', poly([[120 + x * 20, 162], [120 + x * 30, 146], [120 + x * 34, 160], [120 + x * 42, 150], [120 + x * 44, 168], [120 + x * 30, 172]]), s.box, { fill: c[2], track: false })
    ctx.gem('top', star(120, s.ny + 20, 7, .4, 6), c[3])
  },
  bride(ctx) {
    const { B, c, P } = ctx
    ctx.add('back', `<path d="${smooth([[94, 50], [146, 50], [196, 330], [120, 364], [44, 330]])}" fill="${P.linear([[0, '#ffffff', .9], [1, '#ffffff', .45]], [0, 50, 0, 364])}" stroke="#d8d2e0" stroke-width="1.6"/>`)
    const gown = skirtShape(B, { hem: 356, half: 80, waves: 12, bell: -16 })
    ctx.cloth('bottom', gown.d, gown.box)
    ctx.add('bottom', `<path d="${gown.d}" fill="${P.pattern('floral', { c: ['#fff', '#fff', '#fff', '#f3e6ee', '#e9eef7'] })}" opacity=".7"/>`)
    const s = bodice(B, { neck: 'off', loose: 1, hem: B.waist.y + 6, waistIn: -1 })
    ctx.cloth('top', s.d, s.box)
    ctx.add('top', line(`M${120 - B.sh.x - 3} ${B.sh.y + 12}Q120 ${B.sh.y + 22} ${120 + B.sh.x + 3} ${B.sh.y + 12}`, '#f0e4c8', 3, ' stroke-dasharray="2 2"'))
    ctx.add('top', `<path d="M${r1(120 - B.waist.x - 2)} ${B.waist.y + 2}H${r1(120 + B.waist.x + 2)}" stroke="${c[3]}" stroke-width="3"/>`)
    ctx.gem('top', circle(120, B.waist.y + 2, 3.5), c[3] === '#f2c94c' ? '#ffffff' : c[3])
    ctx.add('hat', `<path d="${flower(98, 56, 9)}${flower(142, 56, 9)}" fill="#fff" stroke="#e7dce8" stroke-width=".8"/><circle cx="98" cy="56" r="2.4" fill="#ffd36b"/><circle cx="142" cy="56" r="2.4" fill="#ffd36b"/>`)
  },
}

export const CLOTHES = { top: tops, bottom: bottoms, set: sets, socks, shoes }
export { bow, line, dot, legPoint, legBand, emblem, letter }
