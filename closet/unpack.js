// scripts/human/pack.mjs 的反向：把烘焙好的真人模組還原成頂點陣列。
const raw = text => { const s = atob(text), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out }
export function unpack({ t, w, n, d, min, step }) {
  const b = raw(d)
  if (t === 'i') { const out = new Uint16Array(n); for (let i = 0, last = 0; i < n; i++) out[i] = last = last + (b[i] | b[i + n] << 8) & 0xffff; return out }
  const rows = n / w
  if (t === 'p') {
    const out = new Float32Array(n)
    for (let c = 0, at = 0; c < w; c++) for (let i = 0, last = 0; i < rows; i++, at++) { last = last + (b[at] | b[at + n] << 8) & 0xffff; out[i * w + c] = min[c] + last * step[c] }
    return out
  }
  const out = t === 's' ? new Int8Array(n) : new Uint8Array(n)
  for (let c = 0, at = 0; c < w; c++) for (let i = 0, last = 0; i < rows; i++, at++) out[i * w + c] = last = last + b[at] & 255
  return out
}
export function sparse({ at, move }, count) {
  const index = unpack(at), delta = unpack(move), out = new Float32Array(count * 3)
  index.forEach((k, i) => { out[k * 3] = delta[i * 3]; out[k * 3 + 1] = delta[i * 3 + 1]; out[k * 3 + 2] = delta[i * 3 + 2] })
  return out
}
