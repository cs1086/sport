// Short, gesture-unlocked effects. All voices share a compressor and one
// reusable noise sample, with no timers or audio files to load at match start.
let audio, output, noise
let enabled = true
const played = new Map()
let sport='basketball', inMatch=false, score, loading
function mix() {
  if (!audio)return
  const on=enabled&&!document.hidden
  output.gain.setTargetAtTime(on?.72:0,audio.currentTime,.009)
  if(inMatch&&on&&!score&&!loading) {
    loading=import('./score.js?v=sport12').then(({matchScore})=>{
      score=matchScore(audio,output,sport)
      score.sync(inMatch,enabled)
    }).catch(()=>{loading=null})
  }
  score?.sync(inMatch,enabled)
}
export function setMatchMusic(id,playing) {
  sport=id
  inMatch=playing
  mix()
}
const accents=new Set(['super','superHit','ko','goal','point','spike','score','dunk','block','post','save'])
const pace=new Set(['dash','punch','kick','special','shot','serve','launch','tackle'])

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
      document.addEventListener('visibilitychange',mix)
      mix()
    }
    if (audio.state !== 'running') audio.resume().catch(() => {})
  } catch {
    // Devices with audio disabled can still play the game.
  }
}

export function setSound(on) {
  enabled = Boolean(on)
  if (enabled) unlock()
  mix()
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

// Keep related partials in tune while varying repeated contacts.
const variation = (spread = .05) => 1 + (2 * Math.random() - 1) * spread

function impact(t, strength, pitch = 1) {
  // The floor and the ball ring at different frequencies.
  pitch *= variation()
  strength *= variation(.08)
  wash(t, 1510, 220, .092, .42 * strength)
  tone(t, 146 * pitch, 72 * pitch, .21, .38 * strength)
  tone(t, 271 * pitch, 219 * pitch, .139, .15 * strength, 'triangle')
  wash(t + .017, 3040, 960, .061, .095 * strength)
  wash(t + .046, 720, 280, .164, .15 * strength)
}

function chime(t, hz, duration = .26, peak = .17) {
  tone(t, hz, hz, duration, peak, 'triangle', .005)
  tone(t, hz * 2.01, hz * 2, duration * .53, peak * .26)
}

// Two beating whistle chambers, with air across the mouthpiece.
function whistle(t, duration, hz = 2440) {
  const f = hz * variation(.024)
  wash(t, f * 1.3, f, duration, .32, .014, 9)
  tone(t, f, f * .93, duration, .074, 'sine', .017)
  tone(t + .008, f + 38, f * .95, duration * .88, .053, 'sine', .014)
}

// Overlap short bands of distant voices and scattered claps. The shared
// noise buffer is one second long, including each band's attack.
function crowd(t, level) {
  for (const [delay, f, gain] of [[0, 520, .36], [.04, 950, .31], [.24, 1630, .21], [.46, 780, .19]]) {
    wash(t + delay, f * variation(.15), f * 1.29, .94, gain * level, .19, 1.9)
  }
  for (const delay of [.17, .259, .41, .463, .653]) {
    wash(t + delay * variation(), 2700, 1100, .096, .12 * level)
  }
}

function rim(t, level) {
  const pitch = variation(.025)
  for (const hz of [411, 633, 1126, 1791]) {
    tone(t, hz * pitch, hz * pitch * .988, .46, level * 44 / hz)
  }
}

function swish(t) {
  wash(t, 2150, 5600, .21, .47, .06)
  wash(t + .067, 4350, 450, .29, .44, .04)
  wash(t + .118, 1750, 2900, .14, .14, .023)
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
    impact(t, .63)
  },
  fake(t) {
    wash(t, 2600, 750, .123, .23)
    tone(t + .034, 773, 1072, .077, .064)
  },
  recover(t) {
    impact(t, .56, 1.27)
    wash(t + .016, 1600, 350, .12, .24)
  },
  loose(t) {
    wash(t, 710, 178, .157, .58)
    impact(t + .047, .77)
    impact(t + .217, .34)
  },
  clear(t) {
    chime(t, 659, .124, .098)
  },
  call(t) {
    for (const d of [0, .083]) wash(t + d, 1920, 1030, .12, .36)
  },
  range(t) {
    tone(t, 355, 219, .098, .098, 'triangle')
  },
  steal(t) {
    wash(t, 1400, 5600, .11, .43)
    impact(t + .036, .8, 1.48)
    tone(t + .075, 430, 1080, .18, .12, 'triangle')
  },
  block(t) {
    impact(t, .92, .8)
    wash(t + .009, 2600, 520, .19, .57)
    tone(t, 182, 43, .285, .26, 'triangle')
    crowd(t + .035, .57)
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
    rim(t, 1)
    wash(t + .075, 1600, 635, .123, .17)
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
    swish(t)
    crowd(t + .063, .84)
    chime(t + .105, 784, .31)
    chime(t + .177, 1175, .415)
  },
  dunk(t) {
    impact(t, .88, .72)
    rim(t + .009, 1.28)
    swish(t + .018)
    rim(t + .117, .45)
    crowd(t + .036, 1.16)
  },
  turnover(t) {
    for (const delay of [0, .124]) whistle(t + delay, .158, 2080)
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
    crowd(t + .035, 1.15)
    for (const [i, hz] of [523, 659, 784, 1046].entries()) chime(t + .078 * i, hz, .5)
    chime(t + .245, 523, .67)
  },
  lose(t) {
    wash(t, 1320, 241, .47, .32)
    tone(t, 297, 210, .325, .21, 'triangle')
    tone(t + .158, 220, 146, .54, .26, 'triangle')
  }
}

// Soccer: a broad, low boot impact followed by leather and turf.
function boot(t, power) {
  const f = variation(.07)
  wash(t, 1480, 310, .104, .47 * power)
  wash(t + .012, 3320, 870, .136, .18 * power)
  tone(t, 118 * f, 69 * f, .19, .4 * power)
  tone(t, 238 * f, 153 * f, .108, .14 * power, 'triangle')
}

function stadiumHorn(t, hz, strength) {
  tone(t, hz * .96, hz, .68, .113 * strength, 'sawtooth', .069)
  tone(t + .054, hz * 1.49, hz * 1.51, .62, .085 * strength, 'triangle', .061)
}

// Volleyball: a hand slap and the higher, more resonant thin shell.
function volley(t, power, pitch) {
  const f = pitch * variation()
  wash(t, 3660, 1400, .056, .48 * power)
  tone(t, 308 * f, 209 * f, .16, .27 * power)
  tone(t, 442 * f, 315 * f, .097, .108 * power, 'triangle')
  wash(t + .012, 955, 537, .172, .26 * power)
  // Early reflection off the indoor court.
  wash(t + .052, 2170, 700, .181, .125 * power)
}

// Fighting: separate the wind-up, the point of contact and the low tail.
function strike(t, pitch, strength) {
  const f = pitch * variation(.075)
  wash(t, 3150 * f, 585, .085, .47 * strength)
  wash(t + .014, 980, 160, .205, .44 * strength)
  tone(t, 199 * f, 49 * f, .2, .32 * strength, 'triangle')
  tone(t + .016, 93 * f, 43 * f, .24, .24 * strength)
}

function gong(t, hz) {
  for (const partial of [1, 1.51, 2.43, 3.97]) {
    const f = hz * partial
    tone(t, f * 1.008, f, 1.1 / Math.sqrt(partial), .16 / partial)
  }
}

const sportEffects = {
  soccer: {
    ready(t) {
      wash(t, 450, 900, .62, .25, .14)
    },
    start(t) {
      whistle(t, .375)
      boot(t + .065, .59)
    },
    pass(t) {
      boot(t, .65)
      wash(t + .043, 627, 1720, .147, .18, .039)
    },
    kick(t) {
      boot(t, 1.18)
      wash(t + .018, 2160, 330, .314, .35, .07)
    },
    call(t) {
      // Two quick claps to signal for a pass.
      for (const d of [0, .112]) {
        wash(t + d, 1780, 1090, .098, .41)
        wash(t + d + .011, 2720, 1390, .077, .16)
      }
    },
    save(t) {
      wash(t, 2560, 930, .088, .49)
      tone(t + .009, 130, 72, .22, .32)
      wash(t + .089, 760, 310, .31, .35, .042)
      crowd(t + .142, .68)
    },
    tackle(t) {
      wash(t, 3140, 455, .295, .41, .018)
      boot(t + .042, .9)
      wash(t + .088, 1680, 610, .24, .21, .063)
    },
    post(t) {
      boot(t, .74)
      for (const f of [367, 921, 1647]) tone(t + .007, f, f * .98, .72, 58 / f)
      crowd(t + .078, .6)
    },
    out(t) {
      whistle(t, .18)
    },
    goal(t) {
      wash(t, 3120, 640, .28, .45, .024)
      crowd(t + .04, 1.35)
      stadiumHorn(t + .109, 196, 1)
      stadiumHorn(t + .416, 294, .82)
    },
    extra(t) {
      whistle(t, .155)
      whistle(t + .165, .27)
      stadiumHorn(t + .26, 147, .78)
    },
    over(t) {
      for (const d of [0, .133, .29]) whistle(t + d, d === .29 ? .52 : .122)
    },
    win(t) {
      crowd(t, 1.07)
      stadiumHorn(t + .12, 262, 1.1)
    },
    lose(t) {
      stadiumHorn(t, 147, .68)
      wash(t + .13, 1090, 265, .72, .24, .1)
    }
  },
  volleyball: {
    ready(t) {
      whistle(t, .2, 2770)
    },
    start(t) {
      whistle(t, .322, 2770)
    },
    serve(t) {
      volley(t, .94, 1.04)
      wash(t + .02, 1960, 740, .24, .27, .053)
    },
    pass(t) {
      volley(t, .76, .89)
    },
    set(t) {
      // A fingertip set has a soft double tap.
      volley(t, .35, 1.23)
      wash(t + .026, 2970, 810, .091, .23)
    },
    spike(t) {
      volley(t, 1.19, .91)
      tone(t + .005, 124, 78, .198, .21)
      wash(t + .034, 3310, 495, .214, .32)
    },
    block(t) {
      volley(t, 1.06, 1.17)
      wash(t + .017, 4900, 1360, .11, .42)
      wash(t + .052, 1670, 480, .222, .28)
    },
    dive(t) {
      volley(t, .86, .82)
      wash(t + .045, 1860, 580, .39, .48, .084)
      tone(t + .075, 1210, 669, .152, .063)
    },
    point(t) {
      volley(t, .89, .8)
      whistle(t + .111, .28, 2770)
      crowd(t + .075, .96)
    },
    win(t) {
      for (const [i, hz] of [587, 880, 1175].entries()) chime(t + i * .095, hz, .47)
      crowd(t + .107, 1.08)
    },
    lose(t) {
      chime(t, 440, .21)
      chime(t + .123, 294, .58)
    }
  },
  fight: {
    start(t) {
      gong(t, 490)
      gong(t + .148, 490)
    },
    jump(t) {
      wash(t, 308, 1540, .178, .31, .026)
      tone(t, 147, 305, .13, .108, 'triangle')
    },
    dash(t) {
      wash(t, 481, 3280, .17, .38, .038)
      wash(t + .022, 1330, 270, .215, .39)
    },
    swing(t) {
      wash(t, 2250 * variation(.19), 347, .162, .39, .029)
    },
    punch(t) {
      strike(t, 1.31, .93)
    },
    kick(t) {
      strike(t, .92, 1.12)
      wash(t + .03, 2130, 630, .243, .28)
    },
    hit(t) {
      strike(t, 1, .98)
    },
    block(t) {
      wash(t, 4400, 890, .148, .39)
      for (const hz of [395, 903, 2202]) tone(t, hz, hz * .88, .22, 68 / hz, 'triangle')
    },
    launch(t) {
      wash(t, 1020, 5600, .206, .38, .017)
      tone(t, 679, 134, .325, .164, 'sawtooth')
      tone(t + .024, 196, 802, .185, .161)
    },
    clash(t) {
      strike(t, 1.55, .73)
      gong(t + .002, 710)
      wash(t + .047, 4200, 263, .429, .34)
    },
    special(t) {
      strike(t, .98, 1)
      tone(t, 1120, 176, .305, .14, 'triangle')
      wash(t + .068, 3650, 370, .34, .35)
    },
    super(t) {
      // A rising charge before the projectile is released.
      for (const f of [82, 123, 165]) tone(t, f, f * 8, .49, .084, 'sawtooth', .31)
      wash(t, 370, 4120, .57, .36, .33)
    },
    superHit(t) {
      strike(t, .79, 1.13)
      strike(t + .074, 1.48, .69)
      wash(t + .027, 2860, 239, .72, .65, .071)
      tone(t + .059, 84, 43, .64, .31)
      crowd(t + .125, .87)
    },
    hope(t) {
      // 最後希望: heroic wind-up, toy squeak on impact.
      const f = 860 * variation(.13)
      tone(t, f, f * 1.58, .078, .175, 'triangle')
      tone(t + .047, f * 1.58, f * .31, .214, .154, 'triangle')
      tone(t + .139, 420, 111, .24, .102)
      wash(t, 1890, 800, .125, .19)
    },
    ko(t) {
      gong(t, 196)
      wash(t, 920, 110, .81, .53, .122)
      tone(t + .063, 129, 47, .86, .255, 'triangle')
    },
    win(t) {
      crowd(t, 1.08)
      for (const [i, f] of [294, 440, 587].entries()) gong(t + .117 * i, f)
    }
  }
}

export function play(name) {
  if (!enabled || !audio || audio.state === 'closed' || document.hidden) return
  const bank=sportEffects[sport]
  const cue=bank && Object.hasOwn(bank,name)?bank[name]:Object.hasOwn(effects,name)?effects[name]:null
  if(!cue)return
  const t = audio.currentTime
  // Avoid doubled transients from input and an authoritative snapshot.
  if (t - (played.get(name) ?? -1) < (name === 'bounce' ? .115 : .042)) return
  played.set(name, t)
  if(inMatch) {
    if(accents.has(name))score?.accent(1,true)
    else if(pace.has(name))score?.accent(.76)
    else if(['start','turnover','pass','set','bounce','swing'].includes(name))score?.accent(.32)
  }
  cue(t)
}
