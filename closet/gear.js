// 帽子、飾品、手套與球棒的畫法，並匯出所有類別的繪製表。
import { INK, r1, smooth, ribbon, mirror, along, poly, circle, ellipse, ellipseRot, star, heart, sparkle, flower, darker, lighter } from './paint.js?v=3'
import { flip } from './body.js?v=3'
import { CLOTHES, bow, line, dot, emblem, letter } from './clothes.js?v=3'

const W = '#fbfaf6'
const PINK = '#ff9ab8'

// ---------- 帽子 ----------

const capCrown = smooth([[67, 86, 1], [69, 58], [88, 37], [120, 29], [152, 37], [171, 58], [173, 86, 1], [120, 81]])
const capVisor = smooth([[71, 82], [120, 74], [169, 82], [173, 90], [150, 98], [120, 100], [90, 98], [67, 90]])
const HAT_BOX = [40, -30, 200, 100]

function capBase(ctx, o = {}) {
  const { c } = ctx
  if (o.back) ctx.cloth('hat', smooth([[86, 42], [120, 22], [154, 42], [150, 48], [120, 38], [90, 48]]), HAT_BOX, { alt: ctx.tier >= 1 })
  ctx.cloth('hat', capCrown, HAT_BOX)
  ctx.add('hat', line('M120 31Q103 52 97 82M120 31Q137 52 143 82', darker(c[0], .3), 1.1, ' opacity=".7"'))
  ctx.add('hat', `<circle cx="120" cy="31" r="3.4" fill="${darker(c[0], .15)}" stroke="${INK}" stroke-width="1.1"/>`)
}
function capBadge(ctx, x = 120, y = 60) {
  const { c, g } = ctx
  const face = c[3] === '#2b2430' ? '#fbfaf6' : c[3]
  if (ctx.tier >= 3) ctx.gem('hat', star(x, y, 9), face)
  else if (ctx.tier >= 1) ctx.add('hat', emblem(x, y, face, g === 'f' ? 'heart' : 'star'))
  else ctx.add('hat', emblem(x, y + 1, face, 'paw'))
}

const hats = {
  cap(ctx) {
    capBase(ctx)
    capBadge(ctx)
    ctx.cloth('hat', capVisor, HAT_BOX, { alt: ctx.tier >= 1 && ctx.c[4] !== ctx.c[0] })
    ctx.add('hat', line('M78 86Q120 78 162 86', darker(ctx.c[0], .45), 1.4, ' opacity=".6"'))
  },
  backcap(ctx) {
    const { c } = ctx
    capBase(ctx, { back: true })
    ctx.add('hat', `<path d="M98 86Q120 62 142 86Z" fill="${darker(c[0], .45)}" stroke="${INK}" stroke-width="1.3"/><path d="M101 80h38" stroke="${c[3] === '#2b2430' ? W : c[3]}" stroke-width="3"/>`)
    for (const x of [106, 114, 122, 130]) ctx.add('hat', `<circle cx="${x + 2}" cy="80" r="1.1" fill="${INK}"/>`)
  },
  beanie(ctx) {
    const { c, g } = ctx
    ctx.cloth('hat', smooth([[67, 86, 1], [70, 56], [92, 31], [120, 25], [148, 31], [170, 56], [173, 86, 1]]), HAT_BOX)
    for (let x = 84; x <= 156; x += 9) ctx.add('hat', line(`M${x} ${x < 100 || x > 140 ? 52 : 36}Q${x + (x - 120) * .06} 60 ${x} 72`, darker(c[0], .2), 1.2, ' opacity=".7"'))
    ctx.cloth('hat', smooth([[64, 72, 1], [120, 64], [176, 72, 1], [176, 92, 1], [120, 86], [64, 92, 1]]), HAT_BOX, { track: false })
    for (let x = 70; x <= 170; x += 6) ctx.add('hat', line(`M${x} ${72 - Math.cos((x - 120) / 60) * 5}v16`, darker(c[0], .22), 1, ' opacity=".6"'))
    if (g === 'f') {
      let puff = ''
      for (let i = 0; i < 10; i++) puff += circle(120 + Math.cos(i * .628) * 9, 20 + Math.sin(i * .628) * 9, 6)
      ctx.cloth('hat', [puff, circle(120, 20, 10)], HAT_BOX, { alt: true, track: false })
    }
  },
  catbeanie(ctx) {
    const { c } = ctx
    for (const s of [-1, 1]) {
      ctx.cloth('hat', poly([[120 + s * 18, 40], [120 + s * 44, 4], [120 + s * 52, 50]]), HAT_BOX)
      ctx.add('hat', `<path d="${poly([[120 + s * 25, 40], [120 + s * 42, 16], [120 + s * 46, 46]])}" fill="${PINK}"/>`)
    }
    hats.beanie({ ...ctx, g: 'm' })
    ctx.add('hat', emblem(120, 56, c[3] === '#2b2430' ? PINK : c[3], 'paw'))
  },
  bucket(ctx) {
    const { c } = ctx
    ctx.cloth('hat', smooth([[80, 76, 1], [83, 44], [100, 31], [120, 28], [140, 31], [157, 44], [160, 76, 1]]), HAT_BOX)
    ctx.cloth('hat', smooth([[60, 88], [74, 72], [120, 67], [166, 72], [180, 88], [168, 98], [120, 100], [72, 98]]), HAT_BOX, { track: false })
    ctx.add('hat', line('M80 70Q120 64 160 70', darker(c[0], .3), 3) + line('M70 90Q120 96 170 90', darker(c[0], .25), 1, ' stroke-dasharray="2 2"'))
  },
  headband(ctx) {
    const { c } = ctx
    for (const [dx, dy] of [[-16, 30], [-24, 22]]) ctx.cloth('hat', ribbon([[74, 78], [74 + dx * .6, 78 + dy * .5], [74 + dx, 78 + dy]], [9, 8, 6], { end: 'flat' }), HAT_BOX, { track: false })
    ctx.cloth('hat', smooth([[68, 72], [120, 60], [172, 72], [172, 86], [120, 75], [68, 86]]), HAT_BOX)
    ctx.add('hat', line('M70 79Q120 67 170 79', c[3] === '#2b2430' ? '#d63c3a' : c[3], 2.6))
  },
  hairband(ctx) {
    const { c } = ctx
    ctx.cloth('hat', ribbon([[73, 102], [76, 66], [96, 46], [120, 40], [144, 46], [164, 66], [167, 102]], [8, 9, 10, 10, 10, 9, 8]), HAT_BOX)
    ctx.add('hat', line(smooth([[76, 66], [96, 46], [120, 40], [144, 46], [164, 66]], false), c[3] === '#ffffff' ? '#f37ea8' : c[3], 2))
  },
  visor(ctx) {
    ctx.cloth('hat', smooth([[68, 76], [120, 64], [172, 76], [172, 88], [120, 78], [68, 88]]), HAT_BOX)
    ctx.cloth('hat', smooth([[74, 84], [120, 77], [166, 84], [170, 92], [120, 102], [70, 92]]), HAT_BOX, { alt: true, track: false })
    ctx.add('hat', emblem(120, 72, ctx.c[3] === '#ffffff' ? '#f37ea8' : ctx.c[3], 'heart'))
  },
  cowboy(ctx) {
    const { c } = ctx
    ctx.cloth('hat', smooth([[82, 80, 1], [84, 42], [102, 28], [120, 36], [138, 28], [156, 42], [158, 80, 1]]), HAT_BOX)
    ctx.add('hat', `<path d="M84 66Q120 72 156 66V78Q120 84 84 78Z" fill="${c[3]}" stroke="${INK}" stroke-width="1.2"/>`)
    ctx.cloth('hat', smooth([[30, 60], [52, 78], [120, 84], [188, 78], [210, 60], [196, 86], [150, 98], [120, 100], [90, 98], [44, 86]]), HAT_BOX, { track: false })
    if (ctx.tier >= 4) ctx.gem('hat', star(120, 72, 5), '#fff6c4')
  },
  fedora(ctx) {
    const { c } = ctx
    ctx.cloth('hat', smooth([[84, 76, 1], [86, 40], [102, 30], [120, 38], [138, 30], [154, 40], [156, 76, 1]]), HAT_BOX)
    ctx.add('hat', `<path d="M86 62Q120 68 154 62V74Q120 80 86 74Z" fill="${c[4] === c[0] ? INK : darker(c[0], .5)}" stroke="${INK}" stroke-width="1.2"/>`)
    if (ctx.tier >= 2) ctx.add('hat', `<path d="${ellipseRot(146, 58, 4, 12, .5)}" fill="${c[3]}" stroke="${INK}" stroke-width="1"/>`)
    ctx.cloth('hat', smooth([[54, 80], [70, 72], [120, 70], [170, 72], [186, 80], [170, 88], [120, 90], [70, 88]]), HAT_BOX, { track: false })
  },
  tophat(ctx) {
    const { c } = ctx
    ctx.cloth('hat', smooth([[86, 76, 1], [88, -8, 1], [152, -8, 1], [154, 76, 1]]), HAT_BOX)
    ctx.add('hat', `<path d="${ellipse(120, -8, 32, 6)}" fill="${lighter(c[0], .15)}" stroke="${INK}" stroke-width="1.4"/>`)
    ctx.add('hat', `<path d="M87 54H153V68H87Z" fill="${c[3] === '#e8e6ee' ? '#c0392b' : c[3]}" stroke="${INK}" stroke-width="1.2"/>`)
    if (ctx.tier >= 3) ctx.gem('hat', circle(140, 61, 4), '#fff')
    ctx.cloth('hat', smooth([[58, 80], [76, 72], [120, 70], [164, 72], [182, 80], [164, 88], [120, 90], [76, 88]]), HAT_BOX, { track: false })
  },
  minitop(ctx) {
    const { c, P } = ctx
    ctx.add('hat', `<g transform="rotate(14 146 52)">`)
    ctx.cloth('hat', smooth([[132, 62, 1], [133, 26, 1], [159, 26, 1], [160, 62, 1]]), HAT_BOX)
    ctx.add('hat', `<path d="${ellipse(146, 26, 13, 3.5)}" fill="${lighter(c[0], .2)}" stroke="${INK}" stroke-width="1.2"/><path d="M133 52h27v6h-27z" fill="${c[3]}"/>`)
    ctx.cloth('hat', smooth([[122, 64], [146, 58], [170, 64], [146, 70]]), HAT_BOX, { track: false })
    ctx.add('hat', `</g>`)
    bow(ctx, 'hat', 132, 64, 6, c[3])
    ctx.add('hat', `<path d="${ellipseRot(164, 56, 3.4, 13, .9)}" fill="${c[4] === c[0] ? '#fff' : c[4]}" stroke="${INK}" stroke-width="1"/><path d="${ellipseRot(166, 64, 2.6, 10, 1.3)}" fill="${c[3]}" stroke="${INK}" stroke-width="1"/>`)
  },
  straw(ctx) {
    const { c, P } = ctx
    const weave = P.pattern('plaid', { c: [c[0], c[1], c[2], darker(c[0], .3), darker(c[0], .2)] })
    ctx.cloth('hat', smooth([[84, 70, 1], [87, 40], [104, 30], [120, 28], [136, 30], [153, 40], [156, 70, 1]]), HAT_BOX, { fill: c[0] })
    ctx.add('hat', `<path d="${smooth([[84, 70, 1], [87, 40], [104, 30], [120, 28], [136, 30], [153, 40], [156, 70, 1]])}" fill="${weave}" opacity=".45"/>`)
    ctx.add('hat', `<path d="M85 58Q120 64 155 58V70Q120 76 85 70Z" fill="${c[4] === '#2b2430' ? '#c0392b' : c[4]}" stroke="${INK}" stroke-width="1.2"/>`)
    const brim = smooth([[38, 78], [64, 66], [120, 62], [176, 66], [202, 78], [180, 90], [120, 96], [60, 90]])
    ctx.cloth('hat', brim, HAT_BOX, { fill: c[0], track: false })
    ctx.add('hat', `<path d="${brim}" fill="${weave}" opacity=".45"/>`)
  },
  sunhat(ctx) {
    const { c } = ctx
    ctx.cloth('hat', smooth([[26, 80], [60, 62], [120, 56], [180, 62], [214, 80], [190, 94], [120, 100], [50, 94]]), HAT_BOX)
    ctx.cloth('hat', smooth([[84, 68, 1], [86, 40], [104, 27], [120, 25], [136, 27], [154, 40], [156, 68, 1]]), HAT_BOX, { track: false })
    const ribbonColor = c[3] === '#ffffff' ? '#f2789f' : c[3]
    ctx.add('hat', `<path d="M85 56Q120 62 155 56V68Q120 74 85 68Z" fill="${ribbonColor}" stroke="${INK}" stroke-width="1.2"/>`)
    bow(ctx, 'hat', 150, 62, 9, ribbonColor)
    if (ctx.tier >= 2) ctx.add('hat', `<path d="${flower(98, 60, 8)}" fill="${c[4]}" stroke="${INK}" stroke-width=".8"/><circle cx="98" cy="60" r="2" fill="#ffd36b"/>`)
  },
  beret(ctx) {
    const { c } = ctx
    ctx.cloth('hat', smooth([[70, 80], [62, 62], [80, 40], [114, 30], [156, 34], [180, 50], [178, 66], [168, 78], [120, 72]]), HAT_BOX)
    ctx.add('hat', line('M76 70Q120 60 172 70', darker(c[0], .3), 1.2, ' opacity=".7"'))
    ctx.add('hat', `<path d="M118 31q2 -8 7 -9" stroke="${INK}" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M118 31q2 -8 7 -9" stroke="${darker(c[0], .2)}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`)
    ctx.cloth('hat', smooth([[72, 74], [120, 66], [170, 74], [170, 84], [120, 78], [72, 84]]), HAT_BOX, { alt: true, track: false })
    if (ctx.tier >= 2) ctx.gem('hat', ctx.tier >= 4 ? star(154, 52, 7) : heart(154, 54, 5), c[3])
  },
  helmet(ctx) {
    const { c, P } = ctx
    const dome = smooth([[162, 90, 1], [177, 70], [168, 42], [146, 27], [120, 22], [94, 27], [72, 42], [61, 70], [60, 106], [70, 126, 1], [88, 120], [93, 98], [84, 90], [104, 86], [120, 85], [140, 86]])
    ctx.cloth('hat', dome, HAT_BOX)
    ctx.add('hat', `<path d="${circle(76, 106, 6)}" fill="${darker(c[0], .5)}" stroke="${INK}" stroke-width="1.2"/>`)
    for (const [x, y] of [[73, 103], [79, 103], [76, 109]]) ctx.add('hat', `<circle cx="${x}" cy="${y}" r="1.1" fill="${INK}"/>`)
    ctx.add('hat', `<path d="M86 46Q100 32 122 30" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/>`)
    ctx.cloth('hat', smooth([[90, 86], [120, 80], [150, 86], [156, 94], [120, 98], [86, 94]]), HAT_BOX, { alt: ctx.tier >= 1, track: false })
    capBadge(ctx, 128, 56)
  },
  pirate(ctx) {
    const { c } = ctx
    const hat = smooth([[44, 80, 1], [60, 50], [92, 30], [120, 24], [148, 30], [180, 50], [196, 80, 1], [160, 68], [120, 64], [80, 68]])
    ctx.cloth('hat', hat, HAT_BOX)
    ctx.add('hat', line(smooth([[46, 78], [60, 50], [92, 30], [120, 24], [148, 30], [180, 50], [194, 78]], false), '#e6c46a', 3))
    ctx.add('hat', `<path d="${circle(120, 44, 9)}" fill="#fbfaf6" stroke="${INK}" stroke-width="1.2"/><circle cx="116.5" cy="43" r="2.2" fill="${INK}"/><circle cx="123.5" cy="43" r="2.2" fill="${INK}"/><path d="M106 58l28-8M106 50l28 8" stroke="#fbfaf6" stroke-width="3.2" stroke-linecap="round"/>`)
    if (ctx.tier >= 4) ctx.add('hat', `<path d="${ellipseRot(170, 40, 5, 18, .7)}" fill="#ff5a5a" stroke="${INK}" stroke-width="1"/>`)
  },
  wizard(ctx) {
    const { c } = ctx
    ctx.cloth('hat', smooth([[84, 72, 1], [98, 42], [112, 8], [128, -20], [154, -30, 1], [142, -6], [138, 30], [156, 72, 1]]), HAT_BOX)
    ctx.add('hat', `<path d="M86 60Q120 66 154 60V72Q120 78 86 72Z" fill="${c[3]}" stroke="${INK}" stroke-width="1.2"/><rect x="113" y="61" width="14" height="11" rx="2" fill="none" stroke="#e6c46a" stroke-width="2.4"/>`)
    for (const [x, y, r] of [[112, 34, 5], [128, 6, 3.6], [100, 52, 3]]) ctx.add('hat', `<path d="${star(x, y, r)}" fill="${c[3]}"/>`)
    ctx.cloth('hat', smooth([[36, 82], [66, 70], [120, 66], [174, 70], [204, 82], [176, 94], [120, 98], [64, 94]]), HAT_BOX, { track: false })
  },
  horns(ctx) {
    for (const s of [-1, 1]) {
      const pts = [[120 + s * 26, 58], [120 + s * 42, 40], [120 + s * 52, 18], [120 + s * 44, -4]]
      ctx.cloth('hat', ribbon(pts, [16, 12, 7, 1]), [60, -8, 180, 62])
      for (let i = 1; i < 3; i++) {
        const [x, y] = along(pts, i * .25)
        ctx.add('hat', line(`M${r1(x - 6)} ${r1(y + 2)}l12 -4`, darker(ctx.c[0], .4), 1.2))
      }
    }
  },
  kabuto(ctx) {
    const { c } = ctx
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) ctx.cloth('hat', smooth([[120 + s * 52, 80 + i * 12], [120 + s * 66, 84 + i * 12], [120 + s * 68, 96 + i * 12, 1], [120 + s * 50, 94 + i * 12, 1]]), [44, 76, 196, 130])
      ctx.cloth('hat', smooth([[120 + s * 52, 82], [120 + s * 72, 62], [120 + s * 76, 74], [120 + s * 58, 92]]), [40, 60, 200, 96], { track: false })
    }
    ctx.cloth('hat', smooth([[66, 86, 1], [68, 58], [86, 35], [120, 27], [154, 35], [172, 58], [174, 86, 1], [120, 82]]), HAT_BOX)
    for (let i = 0; i < 5; i++) ctx.add('hat', line(`M${88 + i * 16} 36V82`, darker(c[0], .35), 1.2, ' opacity=".7"'))
    const crest = smooth([[120, 56], [96, 30], [74, -6, 1], [90, 12], [112, 36], [120, 40], [128, 36], [150, 12], [166, -6, 1], [144, 30]])
    ctx.add('hat', `<path d="${crest}" fill="#f6cf4a" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`)
    ctx.gem('hat', circle(120, 60, 6), '#f6cf4a')
  },
  crown(ctx) {
    const { c } = ctx
    ctx.add('hat', `<path d="M84 70Q120 40 156 70Z" fill="#a5122b" stroke="${INK}" stroke-width="1.2"/>`)
    const crown = poly([[80, 74], [82, 40], [96, 54], [104, 22], [114, 50], [120, 12], [126, 50], [136, 22], [146, 54], [158, 40], [160, 74]])
    ctx.cloth('hat', crown, [76, 8, 164, 76])
    ctx.add('hat', `<path d="M81 62H159V74H81Z" fill="${darker(c[0], .15)}" stroke="${INK}" stroke-width="1.2"/>`)
    for (const [x, y] of [[82, 38], [104, 20], [120, 10], [136, 20], [158, 38]]) ctx.gem('hat', circle(x, y, 3.4), '#fff4c4')
    for (const [x, col] of [[98, '#e8364f'], [120, '#2f7bff'], [142, '#2fbf71']]) ctx.gem('hat', ellipse(x, 68, x === 120 ? 5.6 : 4.4, 4.4), col)
  },
  tiara(ctx) {
    const { c } = ctx
    const band = ribbon([[78, 74], [96, 62], [120, 58], [144, 62], [162, 74]], [4, 5, 5, 5, 4])
    ctx.cloth('hat', band, [74, 30, 166, 78])
    ctx.cloth('hat', poly([[104, 62], [112, 46], [120, 32], [128, 46], [136, 62], [128, 56], [120, 48], [112, 56]]), [74, 30, 166, 78], { track: false })
    for (const s of [-1, 1]) ctx.cloth('hat', poly([[120 + s * 20, 62], [120 + s * 26, 48], [120 + s * 32, 64]]), [74, 30, 166, 78], { track: false })
    ctx.gem('hat', ellipse(120, 50, 5, 6.5), c[3] === '#fff1ea' ? '#ff6fa3' : c[3] === '#ffffff' ? '#7fd3ff' : '#ff6fa3')
    for (const s of [-1, 1]) ctx.gem('hat', circle(120 + s * 26, 52, 2.8), '#fff')
  },
  flowercrown(ctx) {
    const { c } = ctx
    ctx.add('hat', line(smooth([[76, 76], [92, 60], [120, 52], [148, 60], [164, 76]], false), '#4f9a4a', 4))
    const pts = [[78, 74], [90, 62], [104, 55], [120, 52], [136, 55], [150, 62], [162, 74]]
    pts.forEach(([x, y], i) => {
      ctx.add('hat', `<path d="${ellipseRot(x + 6, y + 4, 5, 2.4, .6)}" fill="#5fae5a" stroke="${INK}" stroke-width=".8"/>`)
      ctx.cloth('hat', flower(x, y, i % 2 ? 9 : 11), [70, 40, 170, 86], { fill: [c[3], c[4], c[0]][i % 3], track: i === 3, line: true, width: 2.2 })
      ctx.add('hat', `<circle cx="${x}" cy="${y}" r="2.6" fill="#ffd36b" stroke="${INK}" stroke-width=".7"/>`)
    })
  },
  catears(ctx) {
    const { c } = ctx
    hats.hairband({ ...ctx, c: [c[0], c[1], c[2], c[0], c[4]] })
    for (const s of [-1, 1]) {
      ctx.cloth('hat', poly([[120 + s * 18, 48], [120 + s * 40, 8], [120 + s * 54, 56]]), [60, 4, 180, 60])
      ctx.add('hat', `<path d="${poly([[120 + s * 25, 47], [120 + s * 39, 20], [120 + s * 48, 52]])}" fill="${PINK}"/>`)
    }
  },
  bunny(ctx) {
    const { c } = ctx
    hats.hairband({ ...ctx, c: [c[0], c[1], c[2], c[0], c[4]] })
    for (const s of [-1, 1]) {
      ctx.cloth('hat', ellipseRot(120 + s * 22, 6, 11, 34, s * .22), [90, -30, 150, 46])
      ctx.add('hat', `<path d="${ellipseRot(120 + s * 22, 8, 5.5, 26, s * .22)}" fill="${PINK}"/>`)
    }
  },
  bow(ctx) {
    const { c } = ctx
    const loops = ellipseRot(124, 40, 19, 12, -.5) + ellipseRot(160, 44, 19, 12, .5)
    ctx.cloth('hat', [loops, ribbon([[140, 46], [132, 72]], [8, 5], { end: 'flat' }), ribbon([[142, 46], [154, 72]], [8, 5], { end: 'flat' })], [100, 20, 184, 76])
    ctx.cloth('hat', circle(142, 44, 7), [100, 20, 184, 76], { track: false })
  },
}
hats.witch = hats.wizard

// ---------- 飾品 ----------

const lensPaint = (ctx, tint) => ctx.P.once('lens' + tint, () => ctx.P.linear([[0, lighter(tint, .2)], [.5, tint], [1, darker(tint, .4)]], [0, 98, 0, 122]))

function frameArms(ctx, color) {
  ctx.add('face', line('M84 104L76 101M156 104L164 101', color, 2.4))
}

const face = {
  shades(ctx) {
    const { c } = ctx
    frameArms(ctx, c[0])
    const lens = lensPaint(ctx, '#232033')
    for (const x of [101, 139]) ctx.add('face', `<rect x="${x - 15}" y="98" width="30" height="21" rx="7" fill="${lens}" stroke="${c[0]}" stroke-width="3.2"/><rect x="${x - 15}" y="98" width="30" height="21" rx="7" fill="none" stroke="${INK}" stroke-width="1"/><path d="M${x - 9} 104l6 -3" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>`)
    ctx.add('face', line('M116 104q4-3 8 0', c[0], 3))
    ctx.track([84, 96, 156, 122])
  },
  aviator(ctx) {
    const { c } = ctx
    frameArms(ctx, c[0])
    const lens = lensPaint(ctx, ctx.tier >= 4 ? '#c98a1a' : '#3d4b58')
    for (const s of [-1, 1]) {
      const d = smooth([[120 + s * 4, 101], [120 + s * 30, 99], [120 + s * 34, 108], [120 + s * 24, 122], [120 + s * 10, 116]])
      ctx.add('face', `<path d="${d}" fill="${lens}" stroke="${c[0]}" stroke-width="2.4"/><path d="M${120 + s * 12} 106l${s * 8} -3" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>`)
    }
    ctx.add('face', line('M114 100h12M114 104h12', c[0], 1.8))
  },
  sportshades(ctx) {
    const { c, P } = ctx
    const lens = P.linear([[0, c[3] === '#ffffff' ? '#ff8a3d' : c[3]], [.5, c[0]], [1, c[4]]], [80, 0, 160, 0])
    ctx.cloth('face', smooth([[78, 102], [120, 96], [162, 102], [160, 114], [140, 120], [122, 112], [118, 112], [100, 120], [80, 114]]), [78, 94, 162, 122], { fill: lens })
    ctx.add('face', line('M90 104l14 -3M136 101l14 3', '#fff', 2, ' opacity=".7"'))
  },
  eyeblack(ctx) {
    for (const x of [101, 139]) ctx.add('face', `<rect x="${x - 8}" y="121" width="16" height="5" rx="1" fill="${ctx.t.pattern === 'bolts' ? '#ffd21f' : '#1d1b22'}" stroke="${INK}" stroke-width=".8"/>`)
  },
  monocle(ctx) {
    const { c } = ctx
    ctx.add('face', `<circle cx="139" cy="109" r="14" fill="#dff2ff" opacity=".35"/><circle cx="139" cy="109" r="14" fill="none" stroke="${c[0]}" stroke-width="3"/><circle cx="139" cy="109" r="14" fill="none" stroke="${INK}" stroke-width="1"/><path d="M151 116Q160 150 150 176" stroke="${c[0]}" stroke-width="1.6" fill="none" stroke-dasharray="2 1.4"/>`)
    if (ctx.tier >= 4) ctx.gem('face', circle(152, 100, 2.6), '#fff')
  },
  cyber(ctx) {
    const { c, P } = ctx
    ctx.cloth('face', smooth([[76, 100, 1], [164, 100, 1], [164, 116, 1], [76, 116, 1]]), [76, 98, 164, 118], { fill: P.linear([[0, c[4]], [.5, c[2]], [1, c[0]]], [76, 0, 164, 0]) })
    ctx.add('face', `<path d="M84 108h22M134 108h10l4-4h8" stroke="#fff" stroke-width="1.4" fill="none" class="${P.anim ? 'dl-blink' : ''}"/><circle cx="139" cy="108" r="3" fill="#fff"/>`)
  },
  round(ctx) {
    const { c } = ctx
    frameArms(ctx, c[0])
    const lens = lensPaint(ctx, ctx.tier >= 3 ? '#b0577f' : '#2b2833')
    for (const x of [101, 139]) ctx.add('face', `<circle cx="${x}" cy="109" r="13" fill="${lens}" stroke="${c[0]}" stroke-width="2.8"/><path d="M${x - 7} 104l5 -3" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>`)
    ctx.add('face', line('M114 106q6-4 12 0', c[0], 2.4))
  },
  heartshades(ctx) {
    const { c } = ctx
    frameArms(ctx, c[0])
    for (const x of [101, 139]) ctx.add('face', `<path d="${heart(x, 108, 12)}" fill="${lensPaint(ctx, c[0] === '#f6f5f1' ? '#ff5f8f' : darker(c[0], .2))}" stroke="${c[0] === '#f6f5f1' ? '#ff5f8f' : c[3] === '#ffffff' ? darker(c[0], .3) : c[0]}" stroke-width="2.6" stroke-linejoin="round"/><path d="M${x - 6} 104l4 -3" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>`)
    ctx.add('face', line('M113 104q7-4 14 0', c[0], 2.4))
  },
  starshades(ctx) {
    const { c } = ctx
    frameArms(ctx, c[0])
    for (const x of [101, 139]) ctx.add('face', `<path d="${star(x, 110, 15, .5)}" fill="${lensPaint(ctx, c[3] === '#ffffff' ? '#3d2a8f' : darker(c[0], .3))}" stroke="${c[0]}" stroke-width="2.6" stroke-linejoin="round"/>`)
  },
  glasses(ctx) {
    const { c } = ctx
    frameArms(ctx, c[0])
    for (const x of [101, 139]) ctx.add('face', `<circle cx="${x}" cy="109" r="12.5" fill="#e8f6ff" opacity=".25" stroke="${c[0]}" stroke-width="2"/>`)
    ctx.add('face', line('M113.5 106q6.5-3 13 0', c[0], 2))
  },
  stickers(ctx) {
    const { c, t } = ctx
    const col = c[0] === '#f7a8c4' ? '#ff5f8f' : t.pattern === 'stars' ? '#ffd75a' : '#ff5f8f'
    for (const [x, y, k] of [[92, 128, 0], [148, 128, 1], [154, 120, 2]]) {
      ctx.add('face', `<path d="${k === 1 ? star(x, y, 4.4) : k === 2 ? sparkle(x, y, 3) : heart(x, y, 3.6)}" fill="${k === 2 ? '#fff' : col}" stroke="${INK}" stroke-width=".8"/>`)
    }
  },
  masq(ctx) {
    const { c } = ctx
    const d = smooth([[78, 104], [100, 94], [120, 102], [140, 94], [162, 104], [156, 118], [138, 122], [124, 114], [116, 114], [102, 122], [84, 118]])
    ctx.cloth('face', d, [76, 90, 164, 124])
    for (const x of [101, 139]) ctx.add('face', `<path d="${ellipse(x, 109, 9, 6)}" fill="${INK}" opacity=".85"/>`)
    ctx.add('face', `<path d="${ellipseRot(164, 88, 4, 16, .6)}" fill="${c[3]}" stroke="${INK}" stroke-width="1"/><path d="${ellipseRot(170, 94, 3, 12, 1)}" fill="${c[4]}" stroke="${INK}" stroke-width="1"/>`)
    ctx.gem('face', circle(160, 102, 3), '#fff')
  },
}

const NECK_BOX = [80, 140, 160, 230]
const neck = {
  chain(ctx) {
    const { c } = ctx
    let d = ''
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI * (i / 14)
      d += ellipseRot(120 - Math.cos(a) * 20, 162 + Math.sin(a) * 30, 3.2, 2, a)
    }
    ctx.cloth('neck', d, NECK_BOX, { width: 2.6 })
    if (ctx.tier >= 2) ctx.gem('neck', ctx.tier >= 4 ? star(120, 198, 7) : circle(120, 198, 5), c[0])
  },
  medal(ctx) {
    const { c } = ctx
    ctx.add('neck', `<path d="M106 156L116 196H124L134 156" fill="none" stroke="#d63c3a" stroke-width="7" stroke-linejoin="round"/><path d="M106 156L116 196H124L134 156" fill="none" stroke="#fff" stroke-width="2"/>`)
    ctx.cloth('neck', circle(120, 206, 12), [104, 190, 136, 222])
    ctx.add('neck', `<path d="${circle(120, 206, 8)}" fill="none" stroke="${darker(c[0], .3)}" stroke-width="1.4"/><path d="${star(120, 206, 5.5)}" fill="${lighter(c[0], .4)}" stroke="${darker(c[0], .4)}" stroke-width=".8"/>`)
  },
  bowtie(ctx) {
    ctx.cloth('neck', [poly([[120, 162], [104, 154], [104, 172]]), poly([[120, 162], [136, 154], [136, 172]])], [100, 150, 140, 176])
    ctx.cloth('neck', smooth([[115, 157, 1], [125, 157, 1], [125, 167, 1], [115, 167, 1]]), [100, 150, 140, 176], { track: false })
  },
  tie(ctx) {
    ctx.cloth('neck', [poly([[114, 158], [126, 158], [123, 168], [117, 168]]), poly([[117, 168], [123, 168], [129, 216], [120, 226], [111, 216]])], [108, 156, 132, 228])
  },
  towel(ctx) {
    const { c } = ctx
    for (const s of [-1, 1]) ctx.cloth('neck', smooth([[120 + s * 10, 152], [120 + s * 28, 156], [120 + s * 26, 218, 1], [120 + s * 12, 218, 1], [120 + s * 12, 170]]), NECK_BOX)
    ctx.cloth('neck', smooth([[100, 156], [120, 148], [140, 156], [140, 164], [120, 158], [100, 164]]), NECK_BOX, { track: false })
    for (const s of [-1, 1]) ctx.add('neck', line(`M${120 + s * 13} 212h${s * 13}`, c[3] === '#ffffff' ? '#2f80ff' : c[3], 2.4))
  },
  headphones(ctx) {
    const { c } = ctx
    ctx.add('neck', line('M96 170Q120 186 144 170', darker(c[0], .2), 5))
    for (const s of [-1, 1]) {
      ctx.cloth('neck', smooth([[120 + s * 22, 156], [120 + s * 32, 158], [120 + s * 34, 172], [120 + s * 28, 180], [120 + s * 20, 176]]), NECK_BOX)
      ctx.add('neck', `<path d="${ellipse(120 + s * 27, 168, 3.5, 6)}" fill="${c[3] === '#2b2430' ? '#d63c3a' : c[3]}"/>`)
    }
  },
  dogtag(ctx) {
    ctx.add('neck', line('M108 160Q114 196 120 200Q126 196 132 160', '#9aa1ab', 1.4, ' stroke-dasharray="1.4 1.2"'))
    ctx.cloth('neck', [smooth([[112, 198, 1], [124, 198, 1], [124, 214, 1], [112, 214, 1]]), smooth([[118, 202, 1], [130, 202, 1], [130, 218, 1], [118, 218, 1]])], [110, 196, 132, 220])
    ctx.add('neck', line('M114 204h8M114 208h6', INK, .9))
  },
  pearls(ctx) {
    let d = ''
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (i / 12)
      d += circle(120 - Math.cos(a) * 19, 160 + Math.sin(a) * 18, 3.3)
    }
    ctx.cloth('neck', d, NECK_BOX, { width: 2 })
    if (ctx.tier >= 4) ctx.gem('neck', heart(120, 184, 5), '#bfefff')
  },
  choker(ctx) {
    ctx.cloth('neck', smooth([[110, 146], [120, 149], [130, 146], [130, 153], [120, 156], [110, 153]]), [106, 140, 134, 166])
    ctx.gem('neck', heart(120, 158, 4), ctx.c[3] === '#f3c75b' ? '#c1123f' : ctx.c[3])
  },
  ribbon(ctx) {
    bow(ctx, 'neck', 120, 164, 11, ctx.c[0])
    if (ctx.t.pattern) ctx.add('neck', `<path d="${ellipseRot(110, 164, 7, 5, .4)}${ellipseRot(130, 164, 7, 5, -.4)}" fill="${ctx.P.pattern(ctx.t.pattern, ctx.t)}"/>`)
  },
  scarf(ctx) {
    const { c } = ctx
    ctx.cloth('neck', smooth([[100, 148], [120, 158], [140, 148], [148, 160], [140, 172], [120, 176], [100, 172], [92, 160]]), NECK_BOX)
    ctx.cloth('neck', smooth([[124, 168], [140, 170], [138, 222, 1], [122, 222, 1]]), NECK_BOX, { track: false })
    for (let x = 123; x <= 138; x += 3) ctx.add('neck', line(`M${x} 222v6`, c[0], 1.6))
    ctx.add('neck', line('M124 190h15M123 200h15', c[3] === '#ffffff' ? '#d63c3a' : c[3], 2))
  },
  pendant(ctx) {
    const { c } = ctx
    ctx.add('neck', line('M104 158Q112 190 120 192Q128 190 136 158', '#e6c46a', 1.4))
    ctx.gem('neck', heart(120, 196, 7), c[0])
    ctx.add('neck', `<path d="${sparkle(127, 190, 2.6)}" fill="#fff"/>`)
  },
}

const BACK_BOX = [0, 60, 240, 340]
function wingPair(ctx, shape, o = {}) {
  for (const s of [-1, 1]) {
    const pts = shape.map(([x, y, k]) => [120 + s * (120 - x), y, k])
    ctx.cloth('back', smooth(pts), BACK_BOX, o)
  }
}

const back = {
  cape(ctx) {
    const { c, g } = ctx
    if (g === 'm') {
      ctx.cloth('back', smooth([[88, 158], [152, 158], [178, 316], [150, 326], [120, 318], [90, 326], [62, 316]]), [58, 154, 182, 330])
      ctx.add('neck', `<circle cx="102" cy="164" r="4.6" fill="#e6c46a" stroke="${INK}" stroke-width="1.2"/><circle cx="138" cy="164" r="4.6" fill="#e6c46a" stroke="${INK}" stroke-width="1.2"/><path d="M106 166Q120 172 134 166" stroke="#e6c46a" stroke-width="1.6" fill="none"/>`)
    } else {
      ctx.cloth('back', smooth([[90, 156], [150, 156], [170, 252], [120, 264], [70, 252]]), [66, 152, 174, 268])
      ctx.cloth('neck', smooth([[100, 156], [140, 156], [156, 186], [130, 196], [120, 186], [110, 196], [84, 186]]), [80, 150, 160, 200], { track: false })
      bow(ctx, 'neck', 120, 162, 7, c[3] === '#ffffff' ? '#e85d8e' : c[3])
    }
  },
  backpack(ctx) {
    const { c, g } = ctx
    const w = g === 'f' ? 30 : 38
    ctx.cloth('back', smooth([[120 - w, 170], [120 - w + 10, 162], [120 + w - 10, 162], [120 + w, 170], [120 + w, 244, 1], [120 - w, 244, 1]]), [120 - w, 160, 120 + w, 246])
    for (const s of [-1, 1]) {
      ctx.cloth('neck', ribbon([[120 + s * 17, 160], [120 + s * 23, 190], [120 + s * 22, 216]], [7, 7, 7], { start: 'flat', end: 'flat' }), [90, 156, 150, 220], { alt: true, track: false })
      ctx.add('neck', `<rect x="${120 + s * 22 - 4.5}" y="196" width="9" height="6" rx="1" fill="#d8dde4" stroke="${INK}" stroke-width="1"/>`)
    }
    if (g === 'f') ctx.add('back', emblem(120 - w + 6, 236, c[3] === '#ffffff' ? '#f37ea8' : c[3], 'heart'))
  },
  angelwings(ctx) {
    const shape = [[104, 196], [80, 150], [44, 112], [14, 96], [20, 124], [10, 140], [26, 154], [16, 172], [36, 182], [32, 200], [56, 204], [60, 222], [86, 214]]
    wingPair(ctx, shape)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) ctx.add('back', line(`M${120 + s * (24 + i * 3)} ${200 - i * 2}Q${120 + s * (50 + i * 12)} ${170 - i * 10} ${120 + s * (84 + i * 8)} ${142 + i * 14}`, darker(ctx.c[0], .2), 1.1, ' opacity=".7"'))
  },
  demonwings(ctx) {
    const shape = [[104, 194], [80, 160], [46, 120], [12, 94, 1], [28, 132], [16, 150], [40, 160], [30, 184], [58, 188], [56, 210], [88, 206]]
    wingPair(ctx, shape)
    for (const s of [-1, 1]) ctx.add('back', line(`M${120 + s * 18} 196L${120 + s * 106} 96M${120 + s * 40} 172L${120 + s * 90} 160M${120 + s * 30} 182L${120 + s * 70} 188`, darker(ctx.c[0], .4), 1.6))
  },
  dragonwings(ctx) {
    const { c } = ctx
    const shape = [[104, 194], [84, 150], [54, 104], [20, 78, 1], [34, 120], [10, 136, 1], [38, 150], [18, 176, 1], [50, 178], [40, 206, 1], [70, 196], [86, 210]]
    wingPair(ctx, shape)
    for (const s of [-1, 1]) ctx.add('back', line(`M${120 + s * 18} 196L${120 + s * 100} 80M${120 + s * 30} 186L${120 + s * 110} 136M${120 + s * 34} 190L${120 + s * 102} 176`, c[3], 2.2))
  },
  mechwings(ctx) {
    const { c } = ctx
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const y = 110 + i * 26
        ctx.cloth('back', poly([[120 + s * 22, 190 + i * 4], [120 + s * (66 + i * 6), y - 6], [120 + s * (110 - i * 4), y - 14 + i * 4], [120 + s * (100 - i * 6), y + 4], [120 + s * 26, 200 + i * 4]]), BACK_BOX)
        ctx.add('back', line(`M${120 + s * (70 + i * 6)} ${y - 4}L${120 + s * (104 - i * 4)} ${y - 10 + i * 4}`, c[3], 2.4, ctx.P.anim ? ' class="dl-blink"' : ''))
      }
    }
  },
  halo(ctx) {
    const { c } = ctx
    ctx.add('back', `<ellipse cx="120" cy="18" rx="32" ry="8" fill="none" stroke="${INK}" stroke-width="8.4"/><ellipse cx="120" cy="18" rx="32" ry="8" fill="none" stroke="${ctx.fab([88, 10, 152, 26])}" stroke-width="5.4"/><ellipse cx="114" cy="13" rx="12" ry="2" fill="#fff" opacity=".7"/>`)
    ctx.track([88, 6, 152, 30])
  },
  butterfly(ctx) {
    const { c } = ctx
    wingPair(ctx, [[110, 196], [86, 150], [56, 108], [22, 100], [14, 130], [30, 166], [74, 196]])
    wingPair(ctx, [[110, 204], [74, 208], [42, 230], [40, 262], [68, 266], [96, 236]], { track: false })
    for (const s of [-1, 1]) {
      ctx.add('back', `<path d="${circle(120 + s * 80, 132, 10)}" fill="${c[4]}" stroke="${INK}" stroke-width="1.2" opacity=".9"/><path d="${circle(120 + s * 80, 132, 4.5)}" fill="${c[3]}"/><path d="${circle(120 + s * 60, 236, 6)}" fill="${c[4]}" opacity=".9"/>`)
    }
  },
  fairy(ctx) {
    const { c, P } = ctx
    const glass = P.linear([[0, '#ffffff', .85], [.5, c[0], .55], [1, c[4], .6]], [0, 90, 0, 270])
    wingPair(ctx, [[112, 194], [80, 140], [44, 96], [30, 104], [52, 156], [92, 196]], { fill: glass })
    wingPair(ctx, [[112, 204], [82, 220], [52, 262], [64, 270], [96, 230]], { fill: glass, track: false })
    for (const s of [-1, 1]) ctx.add('back', line(`M${120 + s * 12} 196Q${120 + s * 50} 150 ${120 + s * 80} 104M${120 + s * 12} 204Q${120 + s * 40} 232 ${120 + s * 60} 262`, '#fff', 1.2, ' opacity=".9"'))
  },
  bigbow(ctx) {
    const { c } = ctx
    ctx.cloth('back', [ellipseRot(84, 206, 34, 18, -.3), ellipseRot(156, 206, 34, 18, .3), ribbon([[112, 214], [96, 290]], [12, 10], { end: 'flat' }), ribbon([[128, 214], [146, 290]], [12, 10], { end: 'flat' })], [44, 180, 196, 294])
  },
}

function wristAt(B, t = .86) {
  const p = along(B.arm, t), q = along(B.arm, t + .04)
  return { p, angle: Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI - 90, w: B.armW[2] + 6 }
}
const wrist = {
  sweatband(ctx) {
    const { p, angle, w } = wristFrame(ctx, 9)
    ctx.add('wrist', `<g transform="rotate(${r1(angle)} ${r1(p[0])} ${r1(p[1])})"><path d="M${r1(p[0] - w / 2)} ${r1(p[1])}h${r1(w)}" stroke="${ctx.c[3] === '#2b2430' ? '#d63c3a' : ctx.c[3]}" stroke-width="2"/></g>`)
  },
  watch(ctx) {
    const { p } = wristFrame(ctx, 5)
    ctx.gem('wrist', circle(p[0] - 1, p[1], 5.4), ctx.c[0])
    ctx.add('wrist', `<circle cx="${r1(p[0] - 1)}" cy="${r1(p[1])}" r="3.4" fill="#f6f9ff" stroke="${INK}" stroke-width=".8"/><path d="M${r1(p[0] - 1)} ${r1(p[1])}v-2.4M${r1(p[0] - 1)} ${r1(p[1])}h1.8" stroke="${INK}" stroke-width=".8"/>`)
  },
  beads(ctx) {
    const { p, angle, w } = wristAt(ctx.B)
    let d = ''
    for (let i = 0; i < 6; i++) d += circle(p[0] - w / 2 + 1.5 + i * (w - 3) / 5, p[1], 2.6)
    ctx.cloth('wrist', d, [p[0] - w, p[1] - 6, p[0] + w, p[1] + 6], { width: 2 })
  },
  spikes(ctx) {
    const { p, w } = wristFrame(ctx, 7)
    for (let i = 0; i < 3; i++) ctx.add('wrist', `<path d="${star(p[0] - w / 2 + 3 + i * (w - 6) / 2, p[1], 2.6, .45, 4)}" fill="#e3e6ec" stroke="${INK}" stroke-width=".6"/>`)
  },
  bangle(ctx) {
    const { p, w } = wristFrame(ctx, 6)
    ctx.gem('wrist', ellipse(p[0], p[1], 3, 3), ctx.c[3] === '#fff8d6' ? '#e8364f' : ctx.c[3])
  },
  charm(ctx) {
    const { p, w } = wristFrame(ctx, 2.6)
    ctx.add('wrist', `<path d="${heart(p[0] - 3, p[1] + 5, 2.6)}" fill="${ctx.c[3] === '#ffffff' ? '#f37ea8' : ctx.c[3]}" stroke="${INK}" stroke-width=".6"/><path d="${star(p[0] + 4, p[1] + 5, 2.8)}" fill="#ffd36b" stroke="${INK}" stroke-width=".6"/>`)
  },
  pearlbracelet(ctx) { wrist.beads(ctx) },
  scrunchie(ctx) {
    const { p, w } = wristAt(ctx.B)
    let d = ''
    for (let i = 0; i < 5; i++) d += ellipse(p[0] - w / 2 + 1 + i * (w - 2) / 4, p[1] + (i % 2 ? 1.5 : -1.5), 4, 5)
    ctx.cloth('wrist', d, [p[0] - w, p[1] - 8, p[0] + w, p[1] + 8], { width: 2.4 })
  },
}
function wristFrame(ctx, h) {
  const { p, angle, w } = wristAt(ctx.B)
  const d = `M${r1(p[0] - w / 2)} ${r1(p[1] - h / 2)}h${r1(w)}v${h}h${r1(-w)}Z`
  ctx.add('wrist', `<g transform="rotate(${r1(angle)} ${r1(p[0])} ${r1(p[1])})">`)
  ctx.cloth('wrist', d, [p[0] - w, p[1] - h, p[0] + w, p[1] + h])
  ctx.add('wrist', '</g>')
  return { p, angle, w }
}

// ---------- 手套 ----------

function glovePos(B) { return [240 - B.hand[0], B.hand[1]] }
const gloves = {
  mitt(ctx) {
    const { B, c } = ctx
    const [x, y] = glovePos(B)
    const box = [x - 22, y - 22, x + 24, y + 34]
    const body = smooth([[x - 13, y - 16], [x + 6, y - 20], [x + 17, y - 12], [x + 21, y + 4], [x + 19, y + 22], [x + 11, y + 32], [x - 1, y + 32], [x - 13, y + 22], [x - 18, y + 4]])
    ctx.cloth('gloves', body, box)
    ctx.add('gloves', `<path d="${ellipse(x + 2, y + 6, 10, 13)}" fill="${darker(c[0], .14)}" opacity=".8"/>`)
    for (const k of [-6, 2, 10]) ctx.add('gloves', line(`M${x + k} ${y + 31}Q${x + k + 1} ${y + 18} ${x + k * .6} ${y + 8}`, darker(c[0], .35), 1.3))
    const web = smooth([[x - 18, y - 2], [x - 26, y + 10], [x - 22, y + 20], [x - 12, y + 16]])
    ctx.cloth('gloves', web, box, { track: false, alt: ctx.tier >= 1 })
    ctx.add('gloves', line(`M${x - 24} ${y + 8}l8 2M${x - 23} ${y + 14}l9 1`, darker(c[0], .4), 1.2))
    ctx.add('gloves', `<path d="M${x - 12} ${y - 15}L${x + 15} ${y - 13}" stroke="${darker(c[0], .3)}" stroke-width="5" stroke-linecap="round"/><path d="${ellipse(x + 2, y - 14, 5, 2.6)}" fill="${c[3]}" stroke="${INK}" stroke-width=".8"/>`)
    let lace = ''
    for (let i = 0; i < 6; i++) lace += circle(x - 12 + i * 5.4, y + 30 - Math.sin(i / 5 * Math.PI) * 3, 1)
    ctx.add('gloves', `<path d="${lace}" fill="${c[3]}"/>`)
  },
  catcher(ctx) {
    const { B, c } = ctx
    const [x, y] = glovePos(B)
    const box = [x - 24, y - 22, x + 26, y + 30]
    ctx.cloth('gloves', smooth([[x - 20, y - 4], [x - 12, y - 20], [x + 6, y - 22], [x + 22, y - 10], [x + 25, y + 8], [x + 16, y + 26], [x - 2, y + 29], [x - 18, y + 18]]), box)
    ctx.add('gloves', `<path d="${ellipse(x + 2, y + 4, 13, 14)}" fill="${darker(c[0], .2)}" stroke="${darker(c[0], .4)}" stroke-width="1.4"/>`)
    let lace = ''
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2
      lace += circle(x + 2 + Math.cos(a) * 19, y + 4 + Math.sin(a) * 20, 1.1)
    }
    ctx.add('gloves', `<path d="${lace}" fill="${c[3]}"/>`)
  },
  first(ctx) {
    const { B, c } = ctx
    const [x, y] = glovePos(B)
    const box = [x - 24, y - 22, x + 22, y + 40]
    ctx.cloth('gloves', smooth([[x - 12, y - 18], [x + 8, y - 20], [x + 18, y - 4], [x + 18, y + 26], [x + 8, y + 40], [x - 6, y + 38], [x - 14, y + 20]]), box)
    ctx.cloth('gloves', smooth([[x - 14, y - 6], [x - 26, y + 14], [x - 20, y + 34], [x - 8, y + 30]]), box, { track: false, alt: ctx.tier >= 1 })
    for (let i = 0; i < 4; i++) ctx.add('gloves', line(`M${x - 24} ${y + 8 + i * 7}l14 1`, darker(c[0], .4), 1.1))
    ctx.add('gloves', `<path d="${ellipse(x + 3, y + 10, 8, 16)}" fill="${darker(c[0], .14)}" opacity=".8"/>`)
    ctx.add('gloves', `<path d="M${x - 11} ${y - 15}L${x + 14} ${y - 13}" stroke="${darker(c[0], .3)}" stroke-width="5" stroke-linecap="round"/>`)
  },
  paw(ctx) {
    const { B, c } = ctx
    const [x, y] = glovePos(B)
    const box = [x - 24, y - 22, x + 24, y + 30]
    let fluff = ''
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2
      fluff += circle(x + Math.cos(a) * 17, y + 5 + Math.sin(a) * 19, 6)
    }
    ctx.cloth('gloves', [fluff, ellipse(x, y + 5, 18, 20)], box)
    const pad = c[0] === '#f7a8c4' ? '#ff6f91' : PINK
    ctx.add('gloves', `<path d="${heart(x, y + 13, 8)}" fill="${pad}" stroke="${INK}" stroke-width="1.1"/>`)
    for (const [dx, dy] of [[-11, -3], [-4, -9], [4, -9], [11, -3]]) ctx.add('gloves', `<path d="${ellipse(x + dx, y + dy, 3.6, 4.4)}" fill="${pad}" stroke="${INK}" stroke-width="1"/>`)
  },
  gauntlet(ctx) {
    const { B, c } = ctx
    const [x, y] = glovePos(B)
    const box = [x - 18, y - 24, x + 20, y + 30]
    ctx.cloth('gloves', smooth([[x - 14, y - 22, 1], [x + 16, y - 22, 1], [x + 12, y - 8], [x - 10, y - 8]]), box)
    ctx.cloth('gloves', smooth([[x - 12, y - 10], [x + 12, y - 10], [x + 13, y + 6], [x - 12, y + 6]]), box, { track: false })
    for (let i = 0; i < 4; i++) ctx.cloth('gloves', ribbon([[x - 8 + i * 5.4, y + 4], [x - 9 + i * 5.6, y + 26 - Math.abs(i - 1.5) * 3]], [5.4, 4.4]), box, { track: false })
    ctx.gem('gloves', star(x, y - 15, 4, .45, 4), c[3])
  },
  heart(ctx) {
    const { B, c } = ctx
    const [x, y] = glovePos(B)
    ctx.cloth('gloves', heart(x + 1, y + 6, 22), [x - 24, y - 20, x + 26, y + 28])
    ctx.add('gloves', `<path d="${heart(x + 1, y + 6, 13)}" fill="${darker(c[0], .12)}" opacity=".7"/>`)
    let lace = ''
    for (let i = 0; i < 7; i++) lace += circle(x - 14 + i * 5, y - 6 + Math.abs(i - 3) * -1.2, 1)
    ctx.add('gloves', `<path d="${lace}" fill="${c[3] === '#ffffff' ? '#fff' : c[3]}"/>`)
    bow(ctx, 'gloves', x - 12, y - 10, 5, c[3] === '#ffffff' ? '#fff' : c[3])
  },
}

// ---------- 球棒 ----------

function batAxis(B, len = 1) {
  const [hx, hy] = B.hand
  const knob = [hx + 3, hy + 16]
  const tip = [hx - 18 * len, hy - 140 * len]
  return t => [knob[0] + (tip[0] - knob[0]) * t, knob[1] + (tip[1] - knob[1]) * t]
}
function batShape(at, profile) {
  const pts = profile.map(([t]) => at(t))
  return ribbon(pts, profile.map(([, w]) => w))
}
const BAT_BOX = B => [B.hand[0] - 36, B.hand[1] - 156, B.hand[0] + 20, B.hand[1] + 22]
const CLASSIC = [[0, 11], [.035, 6.5], [.3, 7], [.5, 10], [.68, 15], [.84, 18.5], [1, 19]]

function grip(ctx, at, color = '#1f1d24') {
  const { P } = ctx
  const d = batShape(at, [[.02, 7.6], [.22, 7.6]])
  ctx.add('bat', `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="1.2"/>`)
  for (let i = 0; i < 7; i++) {
    const [x, y] = at(.03 + i * .027)
    ctx.add('bat', `<path d="M${r1(x - 3.8)} ${r1(y + 1.6)}l7.6 -3.2" stroke="${lighter(color, .3)}" stroke-width="1" opacity=".8"/>`)
  }
}

const bats = {
  wood(ctx, o = {}) {
    const { B, c } = ctx
    const at = batAxis(B, o.len ?? 1)
    ctx.cloth('bat', batShape(at, o.profile ?? CLASSIC), BAT_BOX(B))
    for (const k of [-3, 1, 4]) {
      const a = at(.45), b = at(.97)
      ctx.add('bat', line(`M${r1(a[0] + k * .6)} ${r1(a[1])}Q${r1((a[0] + b[0]) / 2 + k)} ${r1((a[1] + b[1]) / 2)} ${r1(b[0] + k * 1.6)} ${r1(b[1])}`, darker(c[0], .3), .9, ' opacity=".55"'))
    }
    const [lx, ly] = at(.76)
    ctx.add('bat', `<path d="${ellipseRot(lx, ly, 3.6, 8, -.14)}" fill="${c[3] === '#2b2430' ? '#e6c46a' : c[3]}" stroke="${INK}" stroke-width=".8" opacity=".9"/>`)
    grip(ctx, at, o.grip)
  },
  metal(ctx) {
    const { B, c, P } = ctx
    const at = batAxis(B)
    const [a, b] = [at(0), at(1)]
    const shine = ctx.t.finish ? ctx.fab(BAT_BOX(B)) : P.linear([[0, darker(c[0], .3)], [.35, lighter(c[0], .55)], [.5, c[0]], [1, darker(c[0], .35)]], [a[0] - 10, 0, a[0] + 10, 0])
    ctx.cloth('bat', batShape(at, [[0, 11], [.035, 6.5], [.32, 7], [.52, 12], [.7, 17], [1, 18]]), BAT_BOX(B), { fill: shine })
    const [x, y] = at(.62)
    ctx.add('bat', line(`M${r1(x - 6)} ${r1(y + 2)}l11 -3M${r1(x - 7)} ${r1(y + 8)}l13 -3.4`, c[3] === '#2b2430' ? '#ffce23' : c[3], 2.2))
    const [ex, ey] = at(1)
    ctx.add('bat', `<path d="${ellipse(ex, ey + 1, 8.6, 2.6)}" fill="#3b3a44" stroke="${INK}" stroke-width="1"/>`)
    grip(ctx, at)
  },
  pro(ctx) {
    bats.wood(ctx, { len: 1.08, profile: [[0, 10], [.035, 6], [.34, 6.4], [.55, 9], [.72, 14], [.86, 17], [1, 17.6]] })
    const { B } = ctx
    const at = batAxis(B, 1.08)
    ctx.add('bat', `<path d="${batShape(at, [[.2, 6.4], [.42, 7.6]])}" fill="${INK}" opacity=".85"/>`)
  },
  fat(ctx) {
    const { B, c } = ctx
    const at = batAxis(B, .95)
    ctx.cloth('bat', batShape(at, [[0, 11], [.04, 7], [.3, 8], [.5, 16], [.7, 30], [.88, 34], [1, 32]]), BAT_BOX(B))
    const [x, y] = at(.78)
    ctx.add('bat', `<path d="${star(x, y, 9)}" fill="${c[3] === '#ffffff' ? '#ffce23' : c[3]}" stroke="${INK}" stroke-width="1.1"/>`)
    grip(ctx, at)
  },
  bamboo(ctx) {
    const { B, c } = ctx
    const at = batAxis(B)
    ctx.cloth('bat', batShape(at, [[0, 10], [.04, 8], [.4, 10], [.7, 14], [1, 15]]), BAT_BOX(B))
    for (const t of [.3, .5, .68, .86]) {
      const [x, y] = at(t)
      ctx.add('bat', `<path d="M${r1(x - 8)} ${r1(y + 1)}l16 -2" stroke="${darker(c[0], .35)}" stroke-width="2.4" stroke-linecap="round"/>`)
    }
    grip(ctx, at, '#6b4a2b')
  },
  fish(ctx) {
    const { B, c } = ctx
    const at = batAxis(B, 1.02)
    const box = BAT_BOX(B)
    const tail = at(0), stalk = at(.08)
    ctx.cloth('bat', smooth([[tail[0] - 12, tail[1] + 8], [stalk[0], stalk[1]], [tail[0] + 12, tail[1] + 6], [tail[0], tail[1]]]), box, { track: false })
    ctx.cloth('bat', batShape(at, [[.05, 6], [.2, 8], [.45, 16], [.7, 24], [.9, 20], [1, 8]]), box)
    for (const t of [.5, .62]) {
      const [x, y] = at(t)
      ctx.cloth('bat', poly([[x + 10, y], [x + 20, y + 6], [x + 9, y + 8]]), box, { alt: true, track: false })
    }
    const [ex, ey] = at(.9)
    ctx.add('bat', `<circle cx="${r1(ex + 3)}" cy="${r1(ey)}" r="3.4" fill="#fff" stroke="${INK}" stroke-width="1"/><circle cx="${r1(ex + 3.6)}" cy="${r1(ey)}" r="1.6" fill="${INK}"/>`)
    const [gx, gy] = at(.8)
    ctx.add('bat', line(`M${r1(gx - 8)} ${r1(gy + 4)}q8 -4 16 0`, darker(c[0], .4), 1.4) + line(smooth([at(.3), at(.55), at(.85)].map(([x, y]) => [x + 2, y]), false), lighter(c[0], .5), 2.4, ' opacity=".7"'))
  },
  baguette(ctx) {
    const { B, P } = ctx
    const at = batAxis(B)
    const crust = P.linear([[0, '#a8662b'], [.5, '#e0a35c'], [1, '#8a4e1c']], [at(0)[0] - 10, 0, at(0)[0] + 10, 0])
    ctx.cloth('bat', batShape(at, [[0, 13], [.1, 15], [.9, 16], [1, 13]]), BAT_BOX(B), { fill: crust })
    for (const t of [.3, .45, .6, .75, .9]) {
      const [x, y] = at(t)
      ctx.add('bat', `<path d="M${r1(x - 4)} ${r1(y + 5)}q4 -6 7 -11" stroke="#f6d9a4" stroke-width="2.6" fill="none" stroke-linecap="round"/>`)
    }
    ctx.add('bat', `<path d="${batShape(at, [[.02, 16], [.2, 17]])}" fill="#f4efe4" stroke="${INK}" stroke-width="1.2"/>`)
    const [x, y] = at(.1)
    ctx.add('bat', `<text x="${r1(x)}" y="${r1(y + 2)}" font-size="5" font-weight="900" text-anchor="middle" fill="#c0392b">PAIN</text>`)
  },
  dragonbone(ctx) {
    const { B, c } = ctx
    const at = batAxis(B, 1.04)
    const bone = lighter(c[2], .55)
    ctx.cloth('bat', batShape(at, [[0, 12], [.05, 7], [.4, 9], [.7, 15], [1, 17]]), BAT_BOX(B), { fill: bone })
    for (const t of [.38, .5, .62, .74, .86, .97]) {
      const [x, y] = at(t)
      ctx.add('bat', `<path d="M${r1(x - 8)} ${r1(y + 1)}l16 -2" stroke="${darker(bone, .35)}" stroke-width="1.6"/>`)
      ctx.cloth('bat', poly([[x - 6, y], [x - 16 - t * 6, y - 8], [x - 5, y - 5]]), BAT_BOX(B), { track: false })
    }
    grip(ctx, at, darker(c[0], .2))
  },
  beam(ctx) {
    const { B, c, P, t } = ctx
    const at = batAxis(B, 1.04)
    const glow = t.glow ?? c[0]
    const blade = batShape(at, [[.22, 12], [.5, 15], [.98, 17], [1, 17]])
    ctx.add('bat', `<path d="${blade}" fill="${glow}" opacity=".55" filter="${P.blur(4)}" class="${P.anim ? 'dl-pulse' : ''}"/>`)
    ctx.cloth('bat', blade, BAT_BOX(B), { line: false, shade: false })
    ctx.add('bat', `<path d="${batShape(at, [[.24, 5], [.98, 7]])}" fill="#ffffff" opacity=".9"/>`)
    ctx.add('bat', `<path d="${batShape(at, [[0, 10], [.04, 8], [.24, 9]])}" fill="#4a4f5b" stroke="${INK}" stroke-width="1.4"/>`)
    const [x, y] = at(.22)
    ctx.add('bat', `<path d="M${r1(x - 9)} ${r1(y + 1)}h18" stroke="${c[3]}" stroke-width="3"/>`)
  },
  candy(ctx) {
    const { B, c, P } = ctx
    const at = batAxis(B, .92)
    const [ex, ey] = at(1)
    const pts = [at(0), at(.5), at(1), [ex - 8, ey - 16], [ex - 22, ey - 16], [ex - 28, ey - 4]]
    const d = ribbon(pts, [11, 12, 13, 13, 13, 12])
    const stripes = P.pattern('candy', { c: ['#fff', '#fff', '#fff', '#fff', c[0] === '#fff1f6' ? '#f37ea8' : c[0]] })
    ctx.cloth('bat', d, BAT_BOX(B), { fill: '#fff' })
    ctx.add('bat', `<path d="${d}" fill="${stripes}"/>`)
  },
  lollipop(ctx) {
    const { B, c, P } = ctx
    const at = batAxis(B, .98)
    ctx.add('bat', `<path d="${batShape(at, [[0, 6], [.62, 6]])}" fill="#fbfaf6" stroke="${INK}" stroke-width="1.6"/>`)
    const [x, y] = at(.8)
    ctx.cloth('bat', circle(x, y, 28), [x - 30, y - 30, x + 30, y + 30])
    let swirl = ''
    for (let i = 0; i < 4; i++) swirl += `M${x} ${y}Q${r1(x + Math.cos(i * 1.57) * 20)} ${r1(y + Math.sin(i * 1.57) * 20)} ${r1(x + Math.cos(i * 1.57 + 1.2) * 26)} ${r1(y + Math.sin(i * 1.57 + 1.2) * 26)}`
    ctx.add('bat', `<path d="${swirl}" stroke="${c[4] === '#ff7fae' || c[4] === '#ffffff' ? '#fff' : c[4]}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".85"/>`)
    bow(ctx, 'bat', at(.5)[0], at(.5)[1], 6, c[3] === '#ffe3f4' ? '#ff7fae' : c[3])
  },
  parasol(ctx) {
    const { B, c } = ctx
    const at = batAxis(B, 1.02)
    const [kx, ky] = at(0)
    ctx.add('bat', `<path d="M${r1(kx)} ${r1(ky - 6)}q0 12 -8 12t-6 -6" stroke="#8a5a3c" stroke-width="3.6" fill="none" stroke-linecap="round"/>`)
    ctx.add('bat', `<path d="${batShape(at, [[0, 4], [1.04, 3]])}" fill="#8a5a3c" stroke="${INK}" stroke-width="1"/>`)
    const canopy = batShape(at, [[.25, 5], [.55, 20], [.75, 22], [.98, 6]])
    ctx.cloth('bat', canopy, BAT_BOX(B))
    for (const t of [.4, .55, .7, .85]) {
      const [x, y] = at(t)
      ctx.add('bat', `<path d="M${r1(x - 9)} ${r1(y + 2)}q4 4 8 0t8 0" stroke="#fff" stroke-width="1.6" fill="none"/>`)
    }
    bow(ctx, 'bat', at(.3)[0], at(.3)[1], 5, c[3] === '#ffffff' ? '#e85d8e' : c[3])
  },
  wand(ctx) {
    const { B, c } = ctx
    const at = batAxis(B, .98)
    ctx.cloth('bat', batShape(at, [[0, 9], [.05, 6], [.75, 7], [.8, 9]]), BAT_BOX(B), { fill: lighter(c[0], .2) })
    for (let i = 0; i < 6; i++) {
      const [x, y] = at(.1 + i * .11)
      ctx.add('bat', `<path d="M${r1(x - 3.6)} ${r1(y + 2)}l7.2 -4" stroke="${c[3]}" stroke-width="1.6"/>`)
    }
    const [x, y] = at(.92)
    for (const s of [-1, 1]) ctx.cloth('bat', smooth([[x, y + 4], [x + s * 18, y - 6], [x + s * 26, y + 4], [x + s * 14, y + 10]]), [x - 28, y - 20, x + 28, y + 20], { fill: '#fff', track: false })
    ctx.cloth('bat', star(x, y, 17), [x - 18, y - 18, x + 18, y + 18])
    ctx.gem('bat', heart(x, y + 1, 5), c[3] === '#ffffff' ? '#ff5f9e' : c[3])
  },
  heart(ctx) {
    const { B, c } = ctx
    const at = batAxis(B, .96)
    ctx.cloth('bat', batShape(at, [[0, 10], [.05, 6], [.72, 7], [.76, 10]]), BAT_BOX(B), { fill: '#e6c46a' })
    const [x, y] = at(.9)
    for (const s of [-1, 1]) ctx.cloth('bat', smooth([[x + s * 10, y], [x + s * 26, y - 14], [x + s * 30, y - 2], [x + s * 22, y + 2], [x + s * 26, y + 8], [x + s * 14, y + 8]]), [x - 30, y - 16, x + 30, y + 12], { fill: '#fff', track: false })
    ctx.cloth('bat', heart(x, y + 2, 18), [x - 20, y - 18, x + 20, y + 20])
    ctx.gem('bat', heart(x, y + 2, 7), '#fff')
  },
}

export const DRAW = { ...CLOTHES, hat: hats, acc: { ...face, ...neck, ...back, ...wrist }, gloves, bat: bats }
