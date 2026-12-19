// The game mixer is unlocked from a user gesture. Incoming network frames
// never start or resume a device on their own.
let context, output, noise, band, timer, previous
let sound = true, music = true, barStep = 0, nextBeat = 0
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
    output.connect(context.destination)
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
export function resetAudio() {
  previous = null
  barStep = 0
  mix()
}

function mix() {
  if (!context) return
  const now = context.currentTime
  output.gain.setTargetAtTime(audible() ? 1 : 0, now, .006)
  if (audible() && playing() && music) {
    if (!band) {
      band = context.createGain()
      band.gain.value = 0
      band.connect(output)
      nextBeat = now + .025
      schedule()
      timer = setInterval(schedule, 120)
    }
    // Leave space for the pitcher, bat and glove during live play.
    const quiet = previous.phase !== 'ready' && previous.phase !== 'result'
    band.gain.setTargetAtTime(quiet ? .23 : .42, now, quiet ? .035 : .24)
  } else if (band) {
    clearInterval(timer)
    band.gain.setTargetAtTime(0, now, .012)
    band = null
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

// Original 16-bar ballpark tune. Each row is a bass root, organ voicing
// and an optional eight-note answer. Zeroes leave the melody breathing room.
const changes = [
  [41,[57,60,62], [0,0,0,0,69,72,74,0]],
  [40,[55,60,64], [72,0,67,0,0,0,0,0]],
  [38,[53,57,60], [0,0,0,0,65,69,72,0]],
  [36,[52,55,58], [67,0,64,0,0,0,0,0]],
  [34,[53,57,62], [0,0,0,0,65,0,69,70]],
  [38,[53,57,60], [69,0,72,0,0,0,0,0]],
  [31,[53,58,62], [0,0,62,65,67,0,0,0]],
  [36,[52,55,58], [64,0,67,0,0,0,0,0]]
]
const hz = midi => 440 * 2**((midi-69)/12)
const eighth = 30/108

function schedule() {
  const now = context.currentTime
  if (nextBeat < now) nextBeat = now+.015
  while (nextBeat < now+.42) {
    const n = barStep%8, bar = Math.floor(barStep/8)
    const [bass,chord,melody] = changes[bar%8]
    const t = nextBeat + (n%2 ? .032 : 0)
    if (n===0 || n===4) tone(t,134,48,.23,.114,band)
    if (n===2 || n===6) air(t,2400,1150,.17,.10,.002,band)
    if (n%2) air(t,8400,4900,.096,.061,.003,band)
    if (n===0 || n===3 || n===5) {
      const pitch = hz(bass+(n===0 ? 0 : n===3 ? 7 : 12))
      tone(t,pitch,pitch,.65,.115,band,'triangle',.012)
    }
    if (n===2 || n===6 || (bar>=8 && n===1)) {
      for (const note of chord) tone(t,hz(note),hz(note),.41,.034,band,'triangle',.012)
    }
    if (melody[n] && (bar<8 || bar%2)) {
      const pitch = hz(melody[n])
      tone(t,pitch,pitch,.66,.056,band,'sine',.021)
      tone(t,pitch*2,pitch*2,.28,.014,band,'sine',.015)
    }
    nextBeat += eighth
    barStep = (barStep+1)%128
  }
}

export function playSound(kind, delay=0) {
  if (!audible()) return
  const t = context.currentTime + delay
  // Different impact materials have distinct transients, resonances and tails.
  const pitch = .97 + .06*Math.random()
  switch (kind) {
    case 'tap':
      tone(t,670,870,.075,.045)
      break
    case 'pitch':
    case 'throw':
    case 'swing':
      air(t,kind==='swing'?840:1380,290,.25,kind==='throw'?.17:.24,.054)
      if (kind!=='swing') air(t,3400,1530,.061,.098)
      break
    case 'hit':
    case 'bunt':
    case 'foul': {
      const power = kind==='hit'?1:kind==='bunt'?.42:.62
      const speed = pitch*(kind==='bunt'?1.26:1)
      air(t,4700,1300,.052,.52*power)
      tone(t,1010*speed,837*speed,.078,.21*power)
      tone(t,428*speed,380*speed,.14,.23*power)
      tone(t+.003,181*speed,114,.17,.29*power)
      if (kind!=='bunt') {
        air(t+.052,2100,750,.22,.094*power)
        air(t+.106,1760,610,.33,.058*power)
      }
      break
    }
    case 'mitt':
    case 'catch': {
      const power = kind==='mitt'?1:.68
      tone(t,224*pitch,79,.19,.4*power)
      tone(t+.001,506*pitch,244,.089,.16*power)
      air(t,2630,740,.102,.45*power)
      air(t+.014,956,436,.135,.27*power)
      break
    }
    case 'out':
    case 'score':
    case 'end': {
      const notes = kind==='out'?[60,55]:kind==='score'?[65,69,72]:[65,69,72,74,77]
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
}

// A missed throw returns to 'play' without a second bat contact. An out
// can also happen while the same fielder carries the ball to a base.
export function playTransition(before, state, play) {
  if (state.phase==='pitch' && !before.swung && state.swung && !state.bunted) play('swing')
  if (state.score.some((runs,i)=>runs>before.score[i])) play('score',.14)
  else if (state.outs>before.outs) play('out',.14)
  if (before.phase===state.phase) return
  if (state.phase==='pitch') play('pitch')
  if (state.phase==='throw'||state.phase==='pickoff') play('throw')
  if (state.phase==='over') play('end')
  if (before.phase==='pitch') {
    const bunt = state.bunted || state.contactReport?.bunt
    if (state.phase==='play') play(bunt?'bunt':'hit')
    if (state.phase==='result') {
      if (state.message.includes('界外')) play(bunt?'bunt':'foul')
      else play('mitt')
    }
  }
  if (state.phase==='held' || (state.phase==='result' &&
      (before.phase==='throw' || before.phase==='play' && state.outs>before.outs))) {
    play('catch')
  }
}
