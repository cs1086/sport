import { VENUES } from './venues.mjs?v=sport50'
import { ANNOUNCERS } from './announcers.js?v=sport50'

const $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)]

// Fetched behind everything the lobby shows, so the sheet opens with its
// pictures in place.
export function preloadPictures() {
  for (const name of [...Object.keys(VENUES).map(id => 'park-'+id), ...Object.keys(ANNOUNCERS).map(id => 'voice-'+id)])
    Object.assign(new Image(), { fetchPriority:'low', src:'./venue/'+name+'.webp' })
}

// The parks and the people in the booth, on one sheet. Both pictures of the
// parks are taken in the game itself.
export function venueSheet({ locked }) {
  const parks = Object.entries(VENUES).map(([id, v]) =>
    `<button data-park="${id}" aria-label="${v.name}，${v.note}"${locked?' disabled':''}>
      <img src="./venue/park-${id}.webp" alt="" width="640" height="360">
      <span><b>${v.name}</b><small>${v.english}</small><em>${v.note}</em></span></button>`).join('')
  const voices = Object.entries(ANNOUNCERS).map(([id, a]) =>
    `<button data-announcer="${id}" aria-label="主播${a.name}，${a.style}">
      <img src="./venue/voice-${id}.webp" alt="" width="360" height="360">
      <span><b>${a.name}</b><em>${a.style}</em></span><i class="wave" aria-hidden="true"><s></s><s></s><s></s><s></s></i></button>`).join('')
  return `<h3>球場</h3><div class="parks" role="group" aria-label="選擇球場">${parks}</div>
    <p>${locked||'兩座球場大小相同，球路和全壘打距離一樣，成績一起排名。'}</p>
    <h3>主播</h3><div class="voices" role="group" aria-label="選擇主播">${voices}</div>
    <p id="voiceNote" role="status"></p>`
}

// Marks the choices in force. The sheet can be open while a host changes park.
export function markVenue(park, announcer) {
  for (const [name, value] of [['park', park], ['announcer', announcer]])
    for (const el of all('[data-'+name+']')) {
      const on = el.dataset[name] === value
      el.classList.toggle('on', on)
      el.setAttribute('aria-pressed', String(on))
    }
}

// Raising a stadium keeps the page busy for a moment, so the picked card shows
// that it was heard first.
const painted = () => new Promise(done => requestAnimationFrame(() => setTimeout(done, 30)))
export function bindVenue({ pickPark, pickVoice, note }) {
  let busy = false, ticket = 0
  for (const el of all('[data-park]')) el.onclick = async () => {
    if (busy || el.classList.contains('on')) return
    busy = true
    el.classList.add('working')
    await painted()
    try { pickPark(el.dataset.park) } finally { el.classList.remove('working'); busy = false }
  }
  const say = text => { if ($('#voiceNote')) $('#voiceNote').textContent = text }
  for (const el of all('[data-announcer]')) el.onclick = async () => {
    const mine = ++ticket
    for (const other of all('[data-announcer]')) other.classList.remove('speaking', 'working')
    el.classList.add('working')
    const seconds = await pickVoice(el.dataset.announcer)
    el.classList.remove('working')
    if (mine !== ticket) return
    say(note(el.dataset.announcer, seconds))
    if (!seconds) return
    el.classList.add('speaking')
    setTimeout(() => { if (mine === ticket) el.classList.remove('speaking') }, seconds*1000)
  }
  say(note())
}
