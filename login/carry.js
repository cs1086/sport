// 在 LINE 裡玩過的進度，存在 LINE 自己的瀏覽器裡，手機的瀏覽器讀不到。改用瀏覽器開啟時，
// 把進度放在網址的 # 後面一起帶過去，登入後才存進帳號。這一段只留在手機上，不會送到放網頁的伺服器。
import { collect, played } from './saves.js?v=1'

const LIMIT = 60000 // 網址太長時，App 可能打不開。玩到滿的存檔大約 28,000 字。
const through = async (bytes, transform) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer())
const bytesOf = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))

export async function pack(storage) {
  const saved = collect(storage)
  if (!played(saved)) return ''
  const bytes = await through(new TextEncoder().encode(JSON.stringify(saved)), new CompressionStream('deflate-raw'))
  const text = btoa(Array.from(bytes, n => String.fromCharCode(n)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  return text.length > LIMIT ? '' : text
}
// 打開帶來的進度。id 是內容的指紋，同一份再帶來一次就認得出來。
export async function unpack(text) {
  const bytes = bytesOf(text), mark = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return { id: btoa(String.fromCharCode(...mark)).slice(0, 16), keys: JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw')))) }
}
