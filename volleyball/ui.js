const icons = {
  help:'<path d="M6 6h12c3 0 5 12 3.5 13.5-2 2-4.5-3.5-6-3.5h-7c-1.5 0-4 5.5-6 3.5C1 18 3 6 6 6Z"/><path d="M6 11h4M8 9v4M15 12h.1M18 10h.1"/>',
  full:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6"/>',
  small:'<path d="M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6"/>',
  sound:'<path d="M3 9H7l5-5v16l-5-5H3z" fill="currentColor"/><path d="M16 8q4 4 0 8m3-11q6 7 0 14"/>',
  mute:'<path d="M3 9H7l5-5v16l-5-5H3z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  person:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2Z"/>',
  dice:'<g transform="rotate(-20 12 12)"><rect x="4" y="4" width="16" height="16" rx="3"/><path stroke-width="3.4" d="M8.2 8.2h.01m3.8 3.8h.01m3.8 3.8h.01"/></g>',
  arrow:'<path d="M2 12h19m-7-7 7 7-7 7" stroke-width="3"/>',
  back:'<path d="M22 12H3m7 7-7-7 7-7"/>',
  check:'<path d="m4 12 5 5L20 6" stroke-width="3.6"/>',
  close:'<path d="M5 5l14 14M5 19 19 5" stroke-width="3"/>',
  edit:'<path d="m15 5 4 4M4 20l5-1L21 7l-4-4L5 15Z"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16H3V3h13v1"/>',
  join:'<path d="M12 3h9v18h-9M2 12h14m-5-5 5 5-5 5"/>',
  plus:'<path d="M12 3v18M3 12h18" stroke-width="3"/>',
  cpu:'<path d="M12 2v4M2 12v3m20-3v3M9 12v2m6-2v2"/><rect x="5" y="6" width="14" height="14" rx="3"/>',
  crown:'<path d="m2 6 6 5 4-8 4 8 6-5-3 12H5z" fill="currentColor"/><path d="M6 21h12"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="5"/>',
  signal:'<path d="M4 19v-3m5 3v-7m5 7V8m5 11V4" stroke-width="3"/>',
  rotate:'<path d="M3 12a9 9 0 1 1 3 7M3 4v8h8"/>',
  bolt:'<path d="M13 2 3 14h8l-1 8 11-13h-9z" fill="currentColor"/>'
}
export const icon = id => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg>`
export const escape = s => String(s).replace(/[&<>"']/g, c=>'&#'+c.charCodeAt(0)+';')
export const $ = selector => document.querySelector(selector)
export const square = (action,label,glyph=action) => `<button type="button" class="square" data-action="${action}" aria-label="${label}" title="${label}">${icon(glyph)}</button>`
export const title = (en,zh) => `<div class="kicker"><em></em>${en}</div><h1>${zh}</h1>`
export function toast(message) {
  const el=$('#toast')
  const parent=$('dialog[open]') ?? document.body
  if (el.parentNode!==parent) parent.append(el)
  el.hidden=false
  el.textContent=message
  clearTimeout(toast.timer)
  toast.timer=setTimeout(()=>el.hidden=true,2700)
}
