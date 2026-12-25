// 布料皺褶。scripts/human/drape.mjs 在離線用布料模擬把衣服垂在真人身上，
// 皺褶的明暗存成一張共用的法線圖，起伏高度存成小表格，執行時不必再模擬。
// 四種版型：男合身、男寬鬆、女合身、女寬鬆。
import { unpack } from './unpack.js?v=7'

const TAU = Math.PI * 2
export const SHEET = { w: 2048, h: 1024 }
// 每一塊在圖上的位置（像素）和涵蓋的範圍：a 是繞身體的角度，v 是高度或四肢長度。
const spot = (kind, i) => ({
  torso: { x: [0, 600, 1200, 904][i], y: i < 3 ? 0 : 288, w: 448, h: 280, over: .116, v0: .64, v1: -.06, end: -.042 },
  arm: { x: [448, 1048, 1648, 1352][i], y: i < 3 ? 0 : 288, w: 152, h: 280, over: .174, v0: -.38, v1: 2.2 },
  leg: { x: 224 * i, y: 288, w: 224, h: 408, over: .116, v0: -.2, v1: 2.1 },
  hips: { x: 904 + 448 * (i % 2), y: 576 + 152 * (i >> 1), w: 448, h: 144, over: .116, v0: .16, v1: -.2 },
})[kind]
export const region = (kind, g, loose) => spot(kind, (g === 'f' ? 2 : 0) + (loose ? 1 : 0))
// 圖上的座標：[u, v, 強度, 繞一圈的寬度]。
export function foldAt(r, a, v, k) {
  const span = TAU + r.over * 2, u = Math.min(1, Math.max(0, (a + Math.PI + r.over) / span)), t = Math.min(.996, Math.max(.004, (Math.max(v, r.end ?? -9) - r.v0) / (r.v1 - r.v0)))
  return [(r.x + u * r.w) / SHEET.w, (r.y + t * r.h) / SHEET.h, k, r.w * TAU / span / SHEET.w]
}

let tables = null
// 起伏高度（公尺），格子和 fit.js 量身體的格子相同。
export const loadFolds = read => read('folds.json').then(raw => { tables ??= Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Float32Array.from(unpack(v), x => x * .00013)])); return tables })
export const relief = (kind, g, loose) => tables?.[kind + g + (loose ? 1 : 0)] ?? null
