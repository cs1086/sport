import { createBooth } from './booth.js?v=sport52'
import { surfaceOf } from './venues.mjs?v=sport52'

// The game mixer is unlocked from a user gesture. Incoming network frames
// never start or resume a device on their own.
let context, output, limiter, noise, score, loading, previous, booth, musicBus
let sound = true, music = true, commentary = true, fans = true, plateVoice = true, announcer = 'hai'
const audible = () => context && sound && !document.hidden
const playing = () => previous && previous.phase !== 'over'

export function unlockAudio() {
  if (!window.AudioContext) return
  if (!context) {
    try {
      context = new AudioContext({latencyHint:'interactive'})
    } catch { return }
    output = context.createGain()
    output.gain.value = sound ? 1 : 0
    musicBus = context.createGain()
    musicBus.connect(output)
    const compressor = context.createDynamicsCompressor()
    compressor.threshold.value = -9
    compressor.ratio.value = 5
    compressor.attack.value = .003
    compressor.release.value = .13
    output.connect(compressor)
    // A bat crack can peak faster than the compressor attack. Allow up to
    // twice full scale into the curve and keep normal voices at unity.
    const headroom = context.createGain()
    headroom.gain.value = .5
    limiter = context.createWaveShaper()
    limiter.curve = Float32Array.from({length:4097}, (_, i) => {
      const x = i / 1024 - 2
      return Math.abs(x) <= .71 ? x : Math.sign(x) * (.71 + .21 * Math.tanh((Math.abs(x) - .71) / .21))
    })
    compressor.connect(headroom)
    headroom.connect(limiter)
    limiter.connect(context.destination)
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i=0; i<samples.length; i++) samples[i] = Math.random()*2-1
    document.addEventListener('visibilitychange', mix)
    mix()
  }
  if (audible() && context.state !== 'running') context.resume().catch(()=>{})
}

export function setSound(enabled) {
  sound = enabled
  mix()
}
export function setMusic(enabled) {
  music = enabled
  mix()
}
export function setStadium(voice, crowd, umpire = voice) {
  plateVoice = umpire
  commentary = voice
  fans = crowd
  mix()
}
// Who calls the game. The track loads with the first sound, not with the page.
export function setAnnouncer(id) {
  announcer = id
  booth?.choose(id)
}
// Resolves with the length of the greeting in seconds, or 0 while muted.
export async function meetAnnouncer(id) {
  unlockAudio()
  setAnnouncer(id)
  if (!context || !sound) return 0
  mix()
  return booth?.hello() ?? 0
}
export function resetAudio() {
  previous = null
  mix()
}

function mix() {
  if (!context) return
  const now = context.currentTime
  output.gain.setTargetAtTime(audible() ? 1 : 0, now, .006)
  if (!booth && audible()) {
    booth = createBooth(context, output, musicBus)
    booth.choose(announcer)
  }
  booth?.sync(audible(), previous, commentary, fans, plateVoice)
  if (playing() && music && audible() && !score && !loading) {
    loading=import('./score.js?v=sport52').then(({matchScore})=>{
      score=matchScore(context,musicBus,'baseball')
      mix()
    }).catch(()=>{loading=null})
  }
  score?.allow(music)
  score?.sync(!!playing(),music && sound)
  if (playing()) {
    const live = ['play','throw','pickoff','held','foul'].includes(previous.phase)
    const pressure = previous.strikes === 2 || previous.runners.some(r => r.progress >= 2 || r.stealing)
    score?.accent(live ? 1 : pressure ? .86 : .52, previous.phase === 'pitch')
  }
}

function envelope(node, bus, t, attack, duration, volume) {
  const gain = context.createGain()
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(volume,t+attack)
  gain.gain.exponentialRampToValueAtTime(.00001,t+duration)
  node.connect(gain)
  gain.connect(bus)
}

function tone(t, start, end, length, volume, bus=output, type='sine', attack=.001) {
  const osc = context.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(start,t)
  if (start!==end) osc.frequency.exponentialRampToValueAtTime(end,t+length*.48)
  envelope(osc,bus,t,attack,length,volume)
  osc.start(t)
  osc.stop(t+length)
}

function air(t, start, end, length, volume, attack=.001, bus=output) {
  const source = context.createBufferSource(), filter = context.createBiquadFilter()
  source.buffer = noise
  filter.type = 'bandpass'
  filter.Q.value = .8
  filter.frequency.setValueAtTime(start,t)
  filter.frequency.exponentialRampToValueAtTime(end,t+length*.7)
  source.connect(filter)
  envelope(filter,bus,t,attack,length,volume)
  source.start(t,Math.random()*(1-length),length)
}

const hz = midi => 440 * 2**((midi-69)/12)

export function playSound(kind, delay=0, quality=.65) {
  if (!audible()) return
  const t = context.currentTime + delay
  // Different impact materials have distinct transients, resonances and tails.
  const pitch = .97 + .06*Math.random()
  if (['score','hit','crush','out','end'].includes(kind)) score?.accent(kind==='out'?.34:1,true)
  switch (kind) {
    case 'wall':
      tone(t,138*pitch,53,.21,.32*quality)
      air(t,2030,230,.18,.22*quality)
      break
    case 'grass':
    case 'clay':
      tone(t,kind==='grass'?106:174,62,.094,.16*quality)
      air(t,kind==='grass'?1080:2800,540,.093,.23*quality)
      break
    case 'slide':
      air(t,2200,300,.45,.33,.027)
      for(let i=0;i<8;i++)air(t+.02+i*.027,4700,1900,.045,.14/(1+i*.22))
      break
    case 'dive':
      tone(t,143,63,.25,.28)
      air(t,750,220,.23,.45,.017)
      air(t+.048,4300,870,.41,.21,.056)
      break
    case 'wild':
      air(t,940,173,.145,.27)
      tone(t+.38,197,88,.095,.135)
      air(t+.38,2500,340,.18,.22)
      break
    case 'capsule':
      for(let i=0;i<6;i++){
        tone(t+i*.047,680-i*48,310-i*16,.046,.07)
        air(t+i*.047,3200,980,.04,.055)
      }
      tone(t+.34,222,92,.16,.13)
      for(const [i,key] of (quality===1?[72,76,79,84,88]:[72,76,79]).entries())
        tone(t+.48+.075*i,hz(key),hz(key),.24,.055)
      break
    case 'tap':
      tone(t,670,870,.075,.045)
      break
    case 'pitch':
    case 'throw':
    case 'swing':
      air(t,kind==='swing'?840:1380,290,.25,kind==='throw'?.17:.24,.054)
      if (kind!=='swing') air(t,3400,1530,.061,.098)
      break
    case 'crush':
    case 'hit':
    case 'bunt':
    case 'foul': {
      if (kind === 'crush') {
        if (booth?.crush(t, quality)) break
        // Without the recording the barrel at least rings on.
        for (const [note, length, level] of [[1490,.34,.15],[2235,.36,.13],[3010,.26,.08]]) tone(t+.002, note*pitch, note*pitch*.997, length, level)
      }
      const power = kind==='hit'||kind==='crush'?.42 + quality*.68:kind==='bunt'?.34:.56
      const speed = pitch*(kind==='bunt'?1.26:1)
      if (kind !== 'bunt' && booth?.crack(t, quality)) {
        // A clean barrel strike carries more low end and a longer response
        // from the stands; weak contact keeps the short wood transient.
        const solid = quality > .72
        tone(t+.005, 198*speed, 93, solid ? .24 : .12, (solid ? .37 : .19)*power)
        air(t+.004, 5350, 1830, .041, .37*power)
        air(t+.021, 1480, 470, solid ? .37 : .19, (solid ? .22 : .1)*power, .018)
        if (solid) {
          tone(t+.09, 420*speed, 303, .22, .072)
          air(t+.16, 3200, 920, .36, .13, .021)
        }
        break
      }
      air(t,4700,1300,.052,.52*power)
      tone(t,1010*speed,837*speed,.078,.21*power)
      tone(t,428*speed,380*speed,.14,.23*power)
      tone(t+.003,181*speed,114,.17,.29*power)
      if (kind!=='bunt') {
        // Distant reflections off the stands arrive after the crack.
        for (const d of [.087,.156,.243]) {
          tone(t+d,926*speed,746*speed,.084,.075*Math.exp(-d*8))
          air(t+d,2560,1330,.13,.25*Math.exp(-d*8))
        }
        air(t+.052,2100,750,.22,.094*power)
        air(t+.106,1760,610,.33,.058*power)
      }
      break
    }
    case 'body':
      // A padded thump with little high end, distinct from the catcher's mitt.
      tone(t,157*pitch,61,.18,.31)
      air(t,1030,480,.115,.29)
      air(t+.04,710,320,.14,.12)
      break
    case 'mitt':
    case 'catch': {
      const mitt = kind === 'mitt'
      const power = mitt ? 1 : .73
      if (booth?.glove(t, mitt, quality === 1)) {
        tone(t + .01, (mitt ? 186 : 159)*pitch, 60, .11, .19*power)
        break
      }
      tone(t,224*pitch,79,.19,.4*power)
      tone(t+.001,506*pitch,244,.089,.16*power)
      air(t,2630,740,.102,.45*power)
      air(t+.014,956,436,.135,.27*power)
      break
    }
    case 'out':
      // For a tag or an unassisted putout the ball is already in the glove.
      // Give the contact some weight without repeating the catch.
      if (quality) {
        tone(t,138*pitch,54,.12,.19)
        air(t,1480,365,.135,.18)
        air(t+.022,680,245,.14,.12)
      }
      break
    case 'score':
    case 'end': {
      const notes = kind==='score'?[65,69,72]:[65,69,72,74,77]
      notes.forEach((note,i)=>{
        const at = t+i*.105
        tone(at,hz(note),hz(note),.43,.094,output,'triangle',.008)
        tone(at,hz(note+12),hz(note+12),.30,.024,output,'sine',.005)
      })
      break
    }
  }
}

export function updateAudio(state) {
  const before = previous
  previous = state
  if (before?.phase!==state.phase) mix()
  if (before && audible()) playTransition(before, state, playSound)
  if (audible()) booth?.update(before, state)
}

// A power swing that met the ball squarely, as the feedback line puts it.
export const crushed = report => !report?.bunt && report?.power >= 90 && report.quality > 72

// A missed throw returns to 'play' without a second bat contact. An out
// can also happen while the same fielder carries the ball to a base.
export function playTransition(before, state, play) {
  if (state.impact && state.impact.at !== before.impact?.at) play(surfaceOf(state.impact),0,state.impact.strength)
  if (state.phase==='pitch' && !before.swung && state.swung && !state.bunted) play('swing')
  if (state.score.some((runs,i)=>runs>before.score[i])) play('score',.14)
  else if (state.outs>before.outs) play('out',0,before.phase==='held')
  for(const runner of state.runners||[]){
    if(!runner.diving&&!runner.sliding)continue
    const last=before.runners?.find(r=>r.id===runner.id)
    if(!last?.diving&&!last?.sliding)play(runner.diving?'dive':'slide')
  }
  for (const player of state.players || []) {
    if (player.lunge && !before.players?.find(p => p.id === player.id)?.lunge) play('dive')
  }
  if (state.phase==='throw' || state.phase==='pickoff') {
    const windup = state.ballPath?.windup ?? 0
    if ((state.elapsed ?? 0) >= windup && (before.phase !== state.phase || before.elapsed < windup)) play('throw')
  }
  if (before.phase===state.phase) return
  // Past the catcher it runs on to the padding, or thuds into the chest pad.
  const passed = before.phase==='pitch' && (state.loose ? state.ballPath : state.pitch?.loose)
  if (passed) return play(passed.to.y < -5 ? 'wild' : 'body')
  if (state.ballPath?.kind==='wild') play('wild')
  if (state.phase==='pitch') play('pitch')
  if (state.phase==='over') play('end')
  if (before.phase==='pitch') {
    const bunt = state.bunted || state.contactReport?.bunt
    if (state.phase==='play' || state.phase==='foul') {
      const quality = Math.max(0,Math.min(1,(state.contactReport?.quality??65)/100))
      play(bunt?'bunt':crushed(state.contactReport)?'crush':state.phase==='foul'?'foul':'hit',0,quality)
    }
    if (state.phase==='held' && state.stealPlay) return play('mitt')
    if (state.phase==='result') {
      if (state.pitch?.bodyHit) play('body')
      else if (state.message.includes('界外')) play(bunt?'bunt':'foul')
      else play('mitt')
    }
  }
  const pulledBack=before.phase==='throw' && before.elapsed < before.ballPath?.windup
  if ((state.phase==='held' && !pulledBack) || (state.phase==='result' &&
      (before.phase==='throw' || before.phase==='play' && state.outs>before.outs))) {
    play('catch',0,before.phase==='play' && state.outs>before.outs ? 1 : 0)
  }
}

// Link the game's existing mix to the local clip. Never request a device.
export function captureGameAudio() {
  if(!audible()||!context.createMediaStreamDestination)return null
  try {
    const clip=context.createMediaStreamDestination()
    limiter.connect(clip)
    // Stop the live call before re-scoring the recording. The paused
    // game keeps its own prior frame so a replay cannot trigger it again.
    booth?.sync(false,previous,commentary,fans,plateVoice)
    booth?.sync(true,previous,commentary,fans,plateVoice)
    return {
      stream:clip.stream,
      advance(before,g){
        playTransition(before,g,playSound)
        // Only announce plays with room for the complete line. A recording
        // of a short ruling still gets the glove, bat and umpire effects.
        if(before.phase!==g.phase&&(g.phase==='play'&&g.ballPath?.range>85||
          g.phase==='result'&&g.ballPath?.homeRun))booth?.update(before,g)
        else if (before.phase !== g.phase || g.outs > before.outs) booth?.update(before,g,true)
      },
      close(){
        limiter.disconnect(clip)
        for(const track of clip.stream.getTracks())track.stop()
        booth?.sync(false,previous,commentary,fans,plateVoice)
        mix()
      }
    }
  } catch { return null }
}
