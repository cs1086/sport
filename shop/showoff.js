// 炫耀卡：把目前的穿搭、稱號與身價畫成一張 1080 × 1350 的圖片，可以下載或分享。
import { TIERS } from '../closet/wardrobe.js?v=7'

const W = 1080, H = 1350
const HEAVY = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'
const NUM = 'Barlow,Impact,sans-serif'
const fmt = n => n.toLocaleString('en-US')

function svgImage(svg, w, h) {
  const src = svg.replace('<svg ', `<svg width="${w}" height="${h}" `)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src)
  })
}

function round(g, x, y, w, h, r) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

function fit(g, text, max) {
  if (g.measureText(text).width <= max) return text
  let s = text
  while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1)
  return s + '…'
}

function coin(g, x, y, r) {
  g.save()
  g.fillStyle = '#ffce23'
  g.strokeStyle = '#593d00'
  g.lineWidth = r * .14
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke()
  g.fillStyle = '#ffb400'
  g.beginPath(); g.arc(x, y, r * .72, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#593d00'
  g.beginPath(); g.ellipse(x, y + r * .22, r * .36, r * .27, 0, 0, Math.PI * 2); g.fill()
  for (const [dx, dy] of [[-.36, -.2], [-.13, -.4], [.13, -.4], [.36, -.2]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, r * .12, 0, Math.PI * 2); g.fill() }
  g.restore()
}

// photo 是真人模型的定格照（透明背景），沒有就畫紙娃娃。
export async function makeCard({ svg, photo, name, rank, worth, top, have, total, gender }) {
  const texts = [name, rank.name, '貓哥體育炫耀卡身價最貴單品收藏一起來打扮你的球員', ...top.map(item => item.name)].join('')
  try {
    await Promise.all([document.fonts.load(`900 40px ${HEAVY}`, texts), document.fonts.load(`italic 900 60px ${NUM}`, '0123456789,')])
  } catch {}
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')

  const bg = g.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#2c1755')
  bg.addColorStop(.55, '#140f24')
  bg.addColorStop(1, '#3d0f35')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  // 放射光
  g.save()
  g.translate(380, 640)
  for (let i = 0; i < 18; i++) {
    g.rotate(Math.PI / 9)
    g.fillStyle = '#ffffff0b'
    g.beginPath(); g.moveTo(0, 0); g.lineTo(1500, -130); g.lineTo(1500, 130); g.closePath(); g.fill()
  }
  g.restore()
  const glow = g.createRadialGradient(380, 600, 40, 380, 600, 600)
  glow.addColorStop(0, rank.color + 'aa')
  glow.addColorStop(1, rank.color + '00')
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)
  // 舞台。真人照自己有影子。
  if (!photo) { g.fillStyle = '#00000066'; g.beginPath(); g.ellipse(380, 1185, 260, 40, 0, 0, Math.PI * 2); g.fill() }

  g.drawImage(photo ?? await svgImage(svg, 700, 1055), 30, 130, 700, 1055)

  // 標題
  g.fillStyle = '#ffce23'
  g.font = `italic 900 34px ${NUM}`
  g.fillText('MAO GE SPORTS', 56, 78)
  g.fillStyle = '#ffffffcc'
  g.font = `900 30px ${HEAVY}`
  g.fillText('貓哥體育・炫耀卡', 330, 78)

  // 右欄
  const x = 700, w = 340
  g.fillStyle = '#ffffff14'
  round(g, x - 20, 150, w + 20, 930, 36)
  g.fill()
  g.fillStyle = '#fff'
  g.font = `900 52px ${HEAVY}`
  g.fillText(fit(g, name, w - 30), x + 6, 230)
  g.font = `900 36px ${HEAVY}`
  const rw = Math.min(w - 20, g.measureText(rank.name).width + 50)
  if (rank.rainbow) {
    const rb = g.createLinearGradient(x, 0, x + rw, 0)
    ;['#ff6b9a', '#ffd166', '#7dffb0', '#5ec8ff', '#b07bff'].forEach((c, i) => rb.addColorStop(i / 4, c))
    g.fillStyle = rb
  } else g.fillStyle = rank.color
  round(g, x + 6, 262, rw, 62, 31)
  g.fill()
  g.fillStyle = '#150f1f'
  g.fillText(fit(g, rank.name, rw - 40), x + 31, 306)

  g.fillStyle = '#ffffffaa'
  g.font = `900 28px ${HEAVY}`
  g.fillText(gender === 'f' ? '女神身價' : '球星身價', x + 6, 392)
  coin(g, x + 30, 446, 24)
  g.fillStyle = '#ffce23'
  g.font = `italic 900 64px ${NUM}`
  g.fillText(fit(g, fmt(worth), w - 70), x + 64, 470)

  g.fillStyle = '#ffffffaa'
  g.font = `900 28px ${HEAVY}`
  g.fillText('最貴單品', x + 6, 552)
  top.slice(0, 5).forEach((item, i) => {
    const y = 580 + i * 92
    const tier = TIERS[item.tier]
    g.fillStyle = '#00000055'
    round(g, x + 6, y, w - 26, 78, 18)
    g.fill()
    g.fillStyle = tier.color
    round(g, x + 6, y, 10, 78, 5)
    g.fill()
    g.fillStyle = '#fff'
    g.font = `900 27px ${HEAVY}`
    g.fillText(fit(g, item.name, w - 60), x + 30, y + 34)
    g.fillStyle = tier.color
    g.font = `900 20px ${HEAVY}`
    g.fillText(tier.name, x + 30, y + 64)
    g.fillStyle = '#ffce23'
    g.font = `italic 900 26px ${NUM}`
    const price = fmt(item.price)
    g.fillText(price, x + w - 32 - g.measureText(price).width, y + 64)
  })
  g.fillStyle = '#ffffffaa'
  g.font = `900 26px ${HEAVY}`
  g.fillText(`收藏 ${have} / ${total} 件`, x + 6, 1050)

  g.fillStyle = '#ffffff99'
  g.font = `900 30px ${HEAVY}`
  g.fillText('一起來貓哥體育打扮你的球員！', 56, 1290)
  return canvas
}
