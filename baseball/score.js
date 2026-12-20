// Independent music bus. Duck impacts without touching the user's preference.
import { createMusic } from './music.js?v=sport23'

export function matchScore(context, output, sport) {
  const level=context.createGain()
  const duck=context.createGain()
  duck.connect(level)
  level.connect(output)
  level.gain.value=0
  const band=createMusic(context,duck,sport)
  let running=false, started=false, active=false, allowed=true, enabled=true, timer
  let intensity=.3
  try { allowed=(localStorage.getItem('sport.music')??localStorage.getItem('baseball.music'))!=='off' } catch {}
  function apply(){
    const on=enabled && active && allowed && !document.hidden
    if (running===on)return
    running=on
    clearTimeout(timer)
    if (on) {
      if (!started) band.start()
      started=true
      band.intensity(intensity)
    } else {
      timer=setTimeout(()=>{band.stop();started=false},130)
    }
    level.gain.setTargetAtTime(on?.8:0,context.currentTime,on?.09:.016)
  }
  document.addEventListener('visibilitychange',apply)
  window.addEventListener('storage',e=>{
    if(e.key==='sport.music'){allowed=e.newValue!=='off';apply()}
  })
  return {
    sync(playing,unmuted) { active=playing;enabled=unmuted;apply() },
    allow(value) {allowed=value;apply()},
    accent(amount,impact=false) {
      if (Math.abs(intensity-amount)>.01) {
        intensity=amount
        if (running) band.intensity(amount)
      }
      if(!running||!impact)return
      const t=context.currentTime
      duck.gain.cancelScheduledValues(t)
      duck.gain.setTargetAtTime(.34,t,.009)
      duck.gain.setTargetAtTime(1,t+.12,.16)
    }
  }
}
