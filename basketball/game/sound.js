// Short, gesture-unlocked effects. All voices share a compressor and one
// reusable noise sample, with no timers or audio files to load at match start.
let audio, output, noise
let enabled = true
const played = new Map()

export function unlock() {
  if (!enabled) return
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext
  if (!Context) return
  try {
    if (!audio || audio.state === 'closed') {
      const context = new Context({ latencyHint: 'interactive' })
      const limiter = context.createDynamicsCompressor()
      limiter.threshold.value = -10
      limiter.knee.value = 8
      limiter.ratio.value = 6
      limiter.attack.value = .003
      limiter.release.value = .09
      output = context.createGain()
      output.gain.value = .65
      output.connect(limiter)
      limiter.connect(context.destination)
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
      const samples = noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      played.clear()
      audio = context
    }
    if (audio.state !== 'running') audio.resume().catch(() => {})
  } catch {
    // Devices with audio disabled can still play the game.
  }
}

export function setSound(on) {
  enabled = Boolean(on)
  if (enabled) unlock()
  if (audio) output.gain.setTargetAtTime(enabled ? .65 : 0, audio.currentTime, .008)
}

function envelope(source, start, duration, peak, rise) {
  const amp = audio.createGain()
  amp.gain.setValueAtTime(0, start)
  amp.gain.linearRampToValueAtTime(peak, start + rise)
  amp.gain.exponentialRampToValueAtTime(.0001, start + duration)
  source.connect(amp)
  amp.connect(output)
}

function tone(t, from, to, duration, peak, type = 'sine', rise = .003) {
  const note = audio.createOscillator()
  note.type = type
  note.frequency.setValueAtTime(from, t)
  note.frequency.exponentialRampToValueAtTime(to, t + duration)
  envelope(note, t, duration, peak, rise)
  note.start(t)
  note.stop(t + duration)
}

function wash(t, from, to, duration, peak, rise = .003, q = 1) {
  const sample = audio.createBufferSource()
  sample.buffer = noise
  const filter = audio.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + duration)
  sample.connect(filter)
  envelope(filter, t, duration, peak, rise)
  sample.start(t, Math.random() * (1 - duration), duration)
}

function impact(t, strength, pitch = 1) {
  // A hollow shell follows a short leather slap.
  wash(t, 1280, 220, .094, .44 * strength)
  tone(t, 162 * pitch, 67 * pitch, .185, .44 * strength)
  tone(t, 302 * pitch, 215 * pitch, .116, .165 * strength, 'triangle')
  wash(t + .017, 3040, 960, .061, .095 * strength)
}

function chime(t, hz, duration = .26, peak = .17) {
  tone(t, hz, hz, duration, peak, 'triangle', .005)
  tone(t, hz * 2.01, hz * 2, duration * .53, peak * .26)
}

const effects = {
  tap(t) {
    tone(t, 645, 290, .062, .135, 'triangle')
    wash(t, 3100, 1500, .036, .11)
  },
  select(t) {
    chime(t, 523, .115, .15)
    chime(t + .035, 784, .145, .12)
  },
  confirm(t) {
    impact(t, .44)
    chime(t, 523)
    chime(t + .058, 784)
    chime(t + .119, 1046, .33)
  },
  error(t) {
    tone(t, 253, 125, .16, .16, 'triangle')
    tone(t + .09, 207, 98, .182, .17, 'triangle')
  },
  bounce(t) {
    impact(t, .56, .94 + Math.random() * .12)
  },
  steal(t) {
    wash(t, 1400, 5600, .11, .43)
    impact(t + .036, .8, 1.48)
    tone(t + .075, 430, 1080, .18, .12, 'triangle')
  },
  block(t) {
    impact(t, 1.2, .8)
    wash(t + .009, 2600, 520, .19, .75)
    tone(t, 182, 38, .285, .52, 'triangle')
  },
  dash(t) {
    wash(t, 410, 3300, .235, .53, .045)
    // Short, uneven rubber squeaks.
    wash(t, 1060, 1980, .099, .8, .014, 10)
    tone(t + .027, 850, 1340, .069, .08)
    tone(t + .106, 1110, 693, .074, .062)
  },
  miss(t) {
    impact(t, .79, 1.22)
    for (const hz of [411, 633, 1126, 1791]) tone(t, hz, hz * .988, .36, 46 / hz)
  },
  shot(t) {
    wash(t, 900, 4400, .205, .36, .038)
    wash(t + .038, 1600, 220, .27, .29, .016)
  },
  pass(t) {
    impact(t, .31, 1.38)
    wash(t, 2300, 340, .224, .49, .029)
  },
  rebound(t) {
    impact(t, .87, 1.07)
    wash(t + .026, 1640, 180, .115, .51)
  },
  score(t) {
    wash(t, 2200, 5600, .21, .47, .06)
    wash(t + .067, 4300, 470, .29, .44, .04)
    chime(t + .105, 784, .31)
    chime(t + .177, 1175, .415)
  },
  turnover(t) {
    for (const delay of [0, .124]) {
      wash(t + delay, 2920, 2860, .158, .49, .016, 13)
      tone(t + delay, 1780, 1660, .151, .089, 'sine', .012)
    }
  },
  tick(t) {
    chime(t, 587, .154)
  },
  start(t) {
    impact(t, .87)
    chime(t, 1175, .49, .192)
    chime(t, 784, .45, .12)
  },
  win(t) {
    impact(t, .94)
    for (const [i, hz] of [523, 659, 784, 1046].entries()) chime(t + .078 * i, hz, .5)
    chime(t + .245, 523, .67)
  },
  lose(t) {
    wash(t, 1320, 241, .47, .32)
    tone(t, 297, 210, .325, .21, 'triangle')
    tone(t + .158, 220, 146, .54, .26, 'triangle')
  }
}

export function play(name) {
  if (!enabled || !audio || audio.state === 'closed' || !Object.hasOwn(effects, name)) return
  const t = audio.currentTime
  // Avoid doubled transients from input and an authoritative snapshot.
  if (t - (played.get(name) ?? -1) < (name === 'bounce' ? .115 : .042)) return
  played.set(name, t)
  effects[name](t)
}
