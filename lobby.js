const cards = [...document.querySelectorAll('.sport')]
const sound = document.querySelector('#sound')
const help = document.querySelector('dialog')
const music = document.querySelector('#music')
let audio

function refreshSound() {
  let enabled = true
  try { enabled = (localStorage.getItem('sport.sound') ?? localStorage.getItem('rr.sound')) !== 'off' } catch {}
  let withMusic = true
  try {withMusic=(localStorage.getItem('sport.music')??localStorage.getItem('baseball.music'))!=='off'}catch{}
  music.classList.toggle('off',!withMusic)
  music.title=withMusic?'關閉比賽配樂':'開啟比賽配樂'
  music.setAttribute('aria-label',music.title)
  music.setAttribute('aria-pressed',String(withMusic))
  sound.classList.toggle('off', !enabled)
  sound.title = enabled ? '關閉音效' : '開啟音效'
  sound.setAttribute('aria-label', sound.title)
}
function tick() {
  if (sound.classList.contains('off') || !window.AudioContext) return
  audio ??= new AudioContext()
  const tone = audio.createOscillator()
  const volume = audio.createGain()
  const now = audio.currentTime
  tone.frequency.setValueAtTime(530, now)
  tone.frequency.exponentialRampToValueAtTime(880, now + .06)
  volume.gain.setValueAtTime(.08, now)
  volume.gain.exponentialRampToValueAtTime(.001, now + .09)
  tone.connect(volume).connect(audio.destination)
  tone.start(now)
  tone.stop(now + .1)
}
refreshSound()
window.addEventListener('pageshow', refreshSound)
window.addEventListener('storage', refreshSound)
music.addEventListener('click',()=>{
  const on=music.classList.contains('off')
  try {localStorage.setItem('sport.music',on?'on':'off')}catch{}
  refreshSound()
  tick()
})
sound.addEventListener('click', () => {
  const enabled = sound.classList.toggle('off') === false
  try { localStorage.setItem('sport.sound', enabled ? 'on' : 'off') } catch {}
  sound.title = enabled ? '關閉音效' : '開啟音效'
  sound.setAttribute('aria-label', sound.title)
  tick()
})
document.querySelector('#help').addEventListener('click', () => {
  help.showModal()
  tick()
})
for (const card of cards) card.addEventListener('click', tick)
document.addEventListener('keydown', event => {
  if (help.open || event.ctrlKey || event.metaKey || event.altKey) return
  const row = cards[2]?.offsetTop > cards[0].offsetTop ? 2 : 1
  const step = {ArrowRight:1, ArrowDown:row, ArrowLeft:-1, ArrowUp:-row}[event.key]
  if (!step) return
  event.preventDefault()
  const current = cards.indexOf(document.activeElement)
  const next = current < 0 ? (step > 0 ? 0 : cards.length - 1) : (current + step + cards.length) % cards.length
  cards[next].focus()
  tick()
})
