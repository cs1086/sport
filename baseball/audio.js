// The game mixer is unlocked from a user gesture. Incoming network frames
// never start or resume a device on their own.
let context, output, noise, score, loading, previous
let sound = true, music = true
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
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -9
    limiter.ratio.value = 5
    limiter.attack.value = .003
    limiter.release.value = .13
    output.connect(limiter)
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
export function resetAudio() {
  previous = null
  mix()
}

function mix() {
  if (!context) return
  const now = context.currentTime
  output.gain.setTargetAtTime(audible() ? 1 : 0, now, .006)
  if (playing() && music && audible() && !score && !loading) {
    loading=import('./score.js?v=sport6').then(({matchScore})=>{
      score=matchScore(context,output,'baseball')
      mix()
    }).catch(()=>{loading=null})
  }
  score?.allow(music)
  score?.sync(!!playing(),music && sound)
  if (playing()) score?.accent(previous.phase==='play'?.8:.28,previous.phase==='pitch')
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

export function playSound(kind, delay=0) {
  if (!audible()) return
  const t = context.currentTime + delay
  // Different impact materials have distinct transients, resonances and tails.
  const pitch = .97 + .06*Math.random()
  if (['score','hit','out','end'].includes(kind)) score?.accent(kind==='out'?.34:1,true)
  switch (kind) {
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
      if(kind!=='out'){
        // Crowd swells are staggered so that the initial bat strike stays distinct.
        for(let i=0;i<7;i++){
          const at=t+.02+i*.16
          air(at,720+Math.random()*240,460,.93,.34,.24)
          air(at,1700,1080,.86,.21,.27)
          if(i%2===0)tone(at+.23,1350+Math.random()*250,1710,.42,.024,output,'sine',.11)
        }
      }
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
  for(const runner of state.runners||[]){
    if(!runner.diving&&!runner.sliding)continue
    const last=before.runners?.find(r=>r.id===runner.id)
    if(!last?.diving&&!last?.sliding)play(runner.diving?'dive':'slide')
  }
  if (state.phase==='throw' || state.phase==='pickoff') {
    const windup = state.ballPath?.windup ?? 0
    if ((state.elapsed ?? 0) >= windup && (before.phase !== state.phase || before.elapsed < windup)) play('throw')
  }
  if (before.phase===state.phase) return
  if (state.ballPath?.kind==='wild') play('wild')
  if (state.phase==='pitch') play('pitch')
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
