// 紙娃娃的身體、臉和髮型。男生肩膀較寬，女生腰線較高、睫毛較長。
import { INK, r1, smooth, ribbon, mirror, ellipse, circle, darker, lighter, mix } from './paint.js?v=7'

export const BODY = {
  m: {
    neck: { x: 9.5, top: 132, bottom: 164 },
    sh: { y: 167, x: 34 }, pit: { y: 190, x: 30.5 }, waist: { y: 222, x: 27.5 }, hip: { y: 240, x: 30 },
    crotch: 258, foot: 343,
    leg: [[106.5, 234], [106, 290], [105.6, 314], [105.2, 340]], legW: [27, 19.5, 20, 15],
    arm: [[88.5, 175], [80.5, 208], [75.5, 240]], armW: [17, 14, 12],
    hand: [74.5, 250, 7.8],
  },
  f: {
    neck: { x: 8.5, top: 132, bottom: 164 },
    sh: { y: 168, x: 29 }, pit: { y: 189, x: 27 }, waist: { y: 212, x: 21.5 }, hip: { y: 236, x: 29.5 },
    crotch: 254, foot: 343,
    leg: [[108, 232], [107.6, 290], [107.2, 314], [106.8, 340]], legW: [24, 17, 17.5, 13],
    arm: [[93.5, 175], [86.8, 207], [82, 238]], armW: [14.5, 12, 10.5],
    hand: [80.8, 247.5, 6.9],
  },
}

export const flip = points => points.map(([x, y]) => [240 - x, y])
export const outline = (d, extra = '') => `<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"${extra}/>`

// 皮膚：兩條腿、軀幹與兩隻手臂。
export function legs(B, skin) {
  let out = ''
  for (const side of [B.leg, flip(B.leg)]) {
    const d = ribbon(side, B.legW)
    out += outline(d) + `<path d="${d}" fill="${skin}"/>`
    out += `<path d="${ribbon(side.slice(0, 2), [B.legW[0] * .4, B.legW[1] * .3])}" fill="${darker(skin, .08)}" opacity=".5" transform="translate(${side[0][0] < 120 ? 4 : -4} 0)"/>`
  }
  // 腳掌
  for (const x of [B.leg[3][0], 240 - B.leg[3][0]]) {
    const d = smooth([[x - 8, B.foot - 6], [x + 8, B.foot - 6], [x + 10, B.foot + 2], [x, B.foot + 6], [x - 10, B.foot + 2]])
    out += outline(d) + `<path d="${d}" fill="${skin}"/>`
  }
  return out
}

export function torso(B, skin) {
  const { neck, sh, pit, waist, hip } = B
  const right = [[120 + neck.x, neck.bottom - 6], [120 + sh.x - 6, sh.y - 3], [120 + sh.x, sh.y + 4], [120 + pit.x, pit.y], [120 + waist.x, waist.y], [120 + hip.x, hip.y, 1]]
  const pts = [...mirror(right).reverse(), ...right]
  const d = smooth(pts)
  return outline(d) + `<path d="${d}" fill="${skin}"/>`
}

export function neck(B, skin) {
  const { x, top, bottom } = B.neck
  const d = smooth([[120 - x, top, 1], [120 + x, top, 1], [120 + x + 1, bottom - 4], [120 + x + 7, bottom + 2], [120 - x - 7, bottom + 2], [120 - x - 1, bottom - 4]])
  return outline(d) + `<path d="${d}" fill="${skin}"/><path d="M${120 - x} ${top + 8}Q120 ${top + 20} ${120 + x} ${top + 8}V${top}H${120 - x}Z" fill="${darker(skin, .16)}" opacity=".55"/>`
}

export function arm(B, skin, side) {
  const pts = side < 0 ? B.arm : flip(B.arm)
  const d = ribbon(pts, B.armW)
  return outline(d) + `<path d="${d}" fill="${skin}"/>`
}

// 右手握棒，左手自然垂下。
export function hand(B, skin, side, grip) {
  const [hx, hy, r] = B.hand
  const x = side < 0 ? hx : 240 - hx
  const palm = smooth([[x - r, hy - r * .7], [x - r * .2, hy - r * 1.05], [x + r * .9, hy - r * .6], [x + r, hy + r * .5], [x, hy + r * 1.05], [x - r * .95, hy + r * .45]])
  let out = outline(palm) + `<path d="${palm}" fill="${skin}"/>`
  if (grip) {
    for (let i = 0; i < 3; i++) out += `<path d="M${r1(x - r * .55)} ${r1(hy - r * .25 + i * r * .42)}h${r1(r * 1.1)}" stroke="${darker(skin, .32)}" stroke-width="1.1" stroke-linecap="round"/>`
  } else {
    const t = side < 0 ? 1 : -1
    out += `<path d="M${r1(x + t * r * .2)} ${r1(hy - r * .5)}q${r1(t * r * .5)} ${r1(r * .5)} ${r1(t * r * .2)} ${r1(r * 1.1)}" stroke="${darker(skin, .3)}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`
  }
  return out
}

export function head(g, skin, eye, P) {
  const jaw = g === 'f' ? [[163, 98], [158, 124], [139, 145], [120, 150], [101, 145], [82, 124], [77, 98]] : [[164, 98], [159, 126], [141, 146], [120, 151], [99, 146], [81, 126], [76, 98]]
  const face = smooth([[120, 60], [158, 68], ...jaw, [82, 68]])
  const cheek = P.radial([[0, lighter(skin, .25)], [.7, skin], [1, darker(skin, .1)]], [112, 104, 60])
  let out = ''
  for (const s of [-1, 1]) {
    const ex = 120 + s * 44
    const ear = ellipse(ex, 107, 7, 10)
    out += outline(ear) + `<path d="${ear}" fill="${skin}"/><path d="${ellipse(ex + s * .5, 108, 3.2, 5.5)}" fill="${darker(skin, .18)}"/>`
  }
  out += outline(face) + `<path d="${face}" fill="${cheek}"/>`
  // 眼睛
  const lashes = g === 'f'
  for (const s of [-1, 1]) {
    const x = 120 + s * 19, y = 109
    const iris = P.once('iris' + eye, () => P.linear([[0, darker(eye, .45)], [.55, eye], [1, lighter(eye, .45)]], [0, y - 10, 0, y + 10]))
    out += `<path d="${ellipse(x, y, 9.6, 11.6)}" fill="#fff"/>`
    out += `<path d="${ellipse(x + s * .4, y + 1, 7.4, 9.8)}" fill="${iris}"/>`
    out += `<path d="${ellipse(x + s * .4, y + 1.6, 3.5, 5)}" fill="${darker(eye, .7)}"/>`
    out += `<circle cx="${r1(x - 2.6)}" cy="${y - 3.6}" r="2.9" fill="#fff"/><circle cx="${r1(x + 3.2)}" cy="${y + 4.6}" r="1.4" fill="#fff" opacity=".9"/>`
    // 上眼皮
    out += `<path d="M${r1(x - 10.5 * s)} ${y - 1}Q${r1(x - 2 * s)} ${y - 15} ${r1(x + 11 * s)} ${y - 4}" stroke="${INK}" stroke-width="${lashes ? 3.4 : 3}" fill="none" stroke-linecap="round"/>`
    if (lashes) out += `<path d="M${r1(x + 10.4 * s)} ${y - 4.4}l${r1(4 * s)} -3.2M${r1(x + 8.2 * s)} ${y - 7.6}l${r1(3 * s)} -3.6" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`
    out += `<path d="M${r1(x - 6 * s)} ${y + 11.4}Q${r1(x)} ${y + 13} ${r1(x + 6 * s)} ${y + 11}" stroke="${darker(skin, .3)}" stroke-width="1" fill="none" opacity=".7"/>`
    // 眉毛
    out += `<path d="M${r1(x - 7 * s)} ${y - 19}Q${r1(x)} ${y - 23} ${r1(x + 8 * s)} ${y - 19.5}" stroke="${darker(INK, 0)}" stroke-width="${g === 'f' ? 1.8 : 2.6}" fill="none" stroke-linecap="round" opacity=".85"/>`
  }
  out += `<path d="M118 126q2 2 4 0" stroke="${darker(skin, .35)}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`
  out += g === 'f'
    ? `<path d="M113 134q7 6 14 0q-7 2.4-14 0Z" fill="#d9536a" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`
    : `<path d="M113 133.5q7 5 14 0" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
  out += `<path d="${ellipse(96, 126, 7.5, 4)}" fill="#ff7f8f" opacity=".32"/><path d="${ellipse(144, 126, 7.5, 4)}" fill="#ff7f8f" opacity=".32"/>`
  return out
}

// 每種髮型回傳 [後髮, 前髮]。戴帽子時會收起高過帽頂的髮束。
function hairPaint(P, color) {
  return P.once('hair' + color, () => P.linear([[0, lighter(color, .12)], [.5, color], [1, darker(color, .28)]], [0, 40, 0, 160]))
}
function shine(color) {
  return `<path d="M88 66Q120 54 152 66" stroke="${lighter(color, .5)}" stroke-width="4.5" fill="none" stroke-linecap="round" opacity=".55"/>`
}
const fill = (d, paint) => outline(d) + `<path d="${d}" fill="${paint}"/>`
const strand = (d, color) => `<path d="${d}" stroke="${darker(color, .35)}" stroke-width="1.3" fill="none" stroke-linecap="round" opacity=".6"/>`

export function hair(g, style, color, P, hatted) {
  const paint = hairPaint(P, color)
  let back = '', front = ''
  // 頭頂的髮量
  const crown = [[72, 112], [68, 84], [78, 56], [100, 42], [120, 39], [142, 42], [163, 56], [172, 84], [168, 112]]
  if (g === 'm') {
    if (style === 0) {
      front = fill(smooth([...crown, [162, 100], [158, 84, 1], [150, 88], [144, 74, 1], [134, 86], [124, 72, 1], [112, 86], [102, 74, 1], [94, 88], [84, 80, 1], [78, 96]]), paint)
      front += strand('M106 52Q116 62 112 80M132 50Q138 62 136 76', color)
    } else if (style === 1) {
      const spikes = hatted ? crown : [[72, 112], [66, 80], [62, 58, 1], [82, 56], [84, 30, 1], [102, 44], [114, 18, 1], [126, 42], [146, 24, 1], [148, 48], [172, 40, 1], [166, 64], [180, 76, 1], [170, 88], [168, 112]]
      front = fill(smooth([...spikes, [162, 100], [156, 84, 1], [146, 94], [138, 78, 1], [128, 92], [118, 76, 1], [108, 92], [98, 78, 1], [90, 94], [80, 84, 1], [77, 98]]), paint)
    } else if (style === 2) {
      front = fill(smooth([...crown, [164, 112], [162, 96], [150, 80], [134, 72], [122, 66, 1], [118, 66, 1], [106, 72], [90, 80], [78, 96], [76, 112]]), paint)
      front += strand('M120 42Q120 56 120 66M104 50Q96 64 90 80M136 50Q144 64 150 80', color)
    } else if (style === 3) {
      front = fill(smooth([[76, 100], [74, 78], [86, 56], [104, 46], [120, 44], [136, 46], [154, 56], [166, 78], [164, 100], [158, 82], [140, 74], [120, 72], [100, 74], [82, 82]]), paint)
      front += `<path d="${smooth([[80, 96], [80, 80], [96, 64], [120, 60], [144, 64], [160, 80], [160, 96], [150, 80], [120, 76], [90, 80]])}" fill="${darker(color, .1)}" opacity=".35"/>`
    } else if (style === 4) {
      back = fill(smooth([[70, 100], [66, 140], [74, 164], [88, 152, 1], [94, 168], [106, 150, 1], [134, 150, 1], [146, 168], [152, 152, 1], [166, 164], [174, 140], [170, 100]]), paint)
      front = fill(smooth([...crown, [164, 116], [158, 98], [154, 82, 1], [142, 92], [136, 76, 1], [124, 90], [114, 74, 1], [104, 90], [96, 76, 1], [88, 94], [80, 84, 1], [76, 116]]), paint)
    } else {
      const curls = []
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI * (1.04 + i * .92 / 12)
        const r = i % 2 ? 54 : 60
        curls.push([120 + Math.cos(a) * r * 1.02, 104 + Math.sin(a) * r * 1.08])
      }
      front = fill(smooth(hatted ? crown : [[70, 112], ...curls, [170, 112], [164, 98], [156, 82, 1], [148, 92], [138, 78, 1], [128, 90], [118, 78, 1], [106, 90], [96, 78, 1], [86, 92], [78, 98]]), paint)
      for (let i = 0; i < 6; i++) front += `<path d="${circle(86 + i * 13.6, 60 + (i % 2) * 6, 5)}" fill="none" stroke="${darker(color, .3)}" stroke-width="1.2" opacity=".5"/>`
    }
  } else {
    // 女生瀏海與兩側髮束
    const bangs = [[164, 118], [160, 96], [154, 80, 1], [146, 90], [140, 74, 1], [130, 88], [122, 72, 1], [112, 88], [104, 74, 1], [96, 90], [86, 80, 1], [80, 96], [76, 118]]
    const side = (s, len) => smooth([[120 + s * 46, 92], [120 + s * 52, 120], [120 + s * 50, len - 12], [120 + s * 44, len, 1], [120 + s * 40, len - 14], [120 + s * 40, 120], [120 + s * 38, 96]])
    const top = fill(smooth([...crown, ...bangs]), paint)
    if (style === 0) {
      const tail = hatted ? smooth([[136, 70], [164, 74], [178, 108], [176, 156], [168, 190], [160, 156], [156, 110], [140, 86]]) : smooth([[132, 50], [160, 36], [184, 60], [186, 110], [178, 160], [166, 196, 1], [164, 150], [168, 100], [160, 66], [140, 58]])
      back = fill(tail, paint) + strand('M170 70Q182 110 170 170', color)
      front = top + fill(side(-1, 150), paint) + fill(side(1, 150), paint)
      if (!hatted) front += `<path d="${ellipse(147, 48, 7, 5)}" fill="#ff6f91" stroke="${INK}" stroke-width="1.5"/>`
    } else if (style === 1) {
      for (const s of [-1, 1]) {
        const x = 120 + s * 52
        back += fill(smooth([[x - s * 6, 70], [x + s * 22, 80], [x + s * 30, 130], [x + s * 22, 196], [x + s * 12, 226, 1], [x + s * 6, 190], [x + s * 10, 130], [x - s * 2, 92]]), paint)
        if (!hatted) back += `<path d="${circle(x + s * 2, 72, 6)}" fill="#ffcf3f" stroke="${INK}" stroke-width="1.5"/>`
      }
      front = top + fill(side(-1, 140), paint) + fill(side(1, 140), paint)
    } else if (style === 2) {
      back = fill(smooth([[68, 90], [62, 140], [72, 162, 1], [168, 162, 1], [178, 140], [172, 90]]), paint)
      front = fill(smooth([...crown, [170, 150], [164, 162, 1], [156, 150], [158, 112], [152, 86], [140, 80, 1], [128, 84], [112, 78, 1], [98, 86], [88, 88], [82, 112], [84, 150], [76, 162, 1], [70, 150]]), paint)
    } else if (style === 3) {
      back = fill(smooth([[70, 86], [60, 160], [62, 232], [76, 258, 1], [164, 258, 1], [178, 232], [180, 160], [170, 86]]), paint)
      back += strand('M78 160Q74 210 82 250M162 160Q166 210 158 250', color)
      front = fill(smooth([...crown, [166, 118], [162, 92], [158, 82, 1], [82, 82, 1], [78, 92], [74, 118]]), paint)
      front += fill(side(-1, 176), paint) + fill(side(1, 176), paint)
    } else if (style === 4) {
      if (!hatted) back = fill(smooth([[96, 46], [100, 20], [120, 10], [140, 20], [144, 46]]), paint) + `<path d="M98 44Q120 52 142 44" stroke="#ff6f91" stroke-width="5" fill="none" stroke-linecap="round"/>`
      front = top + fill(side(-1, 132), paint) + fill(side(1, 132), paint)
    } else {
      const wave = s => smooth([[120 + s * 42, 84], [120 + s * 58, 110], [120 + s * 50, 140], [120 + s * 62, 170], [120 + s * 52, 200], [120 + s * 62, 232], [120 + s * 46, 252, 1], [120 + s * 38, 226], [120 + s * 42, 196], [120 + s * 34, 166], [120 + s * 40, 136], [120 + s * 34, 110]])
      back = fill(smooth([[72, 90], [64, 150], [76, 210], [92, 236, 1], [148, 236, 1], [164, 210], [176, 150], [168, 90]]), paint)
      back += fill(wave(-1), paint) + fill(wave(1), paint)
      front = top + fill(side(-1, 156), paint) + fill(side(1, 156), paint)
    }
  }
  front += shine(color)
  return [back, front]
}

export const HAIR_LINE = { m: 84, f: 84 }
export { mix }
