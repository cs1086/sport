import { plateCalls } from './calls.js?v=sport51'
import { ANNOUNCERS } from './announcers.js?v=sport51'
import { venue, VENUES } from './venues.mjs?v=sport51'

// One short field call per ruling. A steal may continue after that ruling.
// Do not call a foul at contact, or repeat a call when the steal ends.
export function plateCall(before, state) {
  if (!before || before.phase === state.phase) return null
  if (state.phase === 'result' && state.walkFrom && !state.pitch) return 'takeBase'
  const foul = before.phase === 'foul' && state.phase === 'result'
  const taken = before.phase === 'pitch' && (state.phase === 'result' || state.phase === 'held' && state.stealPlay || state.phase === 'play' && state.loose)
  if (!foul && !taken) return null
  const call = state.umpireCalls?.find(c => c.base === 4)?.kind
  const text = state.message || ''
  if (call === 'out' || text.includes('三振')) return state.outs === 3 ? 'strikeThreeAlt' : 'strikeThree'
  if (foul || call === 'foul' || text.includes('界外')) return 'foul'
  if (call === 'hbp' || call === 'ibb' || /觸身球|敬遠/.test(text)) return 'takeBase'
  if (text.includes('保送') || state.balls === 4) return 'ballFour'
  if (call === 'ball' || text.includes('壞球')) return 'ball'
  if (call === 'strike' || /好球|落空/.test(text)) return 'strike'
  return null
}

// An out may be recorded without a phase change, or midway through a steal.
// Use the change in the official count so a replayed signal cannot call it twice.
export function fieldCall(before, state) {
  const atPlate = plateCall(before, state)
  if (atPlate || !before || state.practice || !(state.outs > before.outs)) return atPlate
  if (state.fieldOut === '觸殺出局' || /觸殺|盜壘失敗|牽制出局/.test(state.message)) return 'tagOut'
  return state.outs === 2 ? 'outAlt' : 'out'
}

// Only react to public events. In particular, no voice can give away a sign,
// a queued steal, or the outcome of a fly ball before the umpire calls it.
export function commentary(before, state, variant = false) {
  const { phase, score, batting, message = '', pitch, runners } = state
  if (state.practice && phase === 'over') return null
  if (!before || before.phase === 'over') return phase === 'ready' ? (variant || state.duration < 2 ? 'playball' : 'open') : null
  if (runners?.some(r => r.stealing && !before.runners?.find(p => p.id === r.id)?.stealing)) return 'steal'
  if (phase === 'throw' && !state.stealPlay) {
    const windup = state.ballPath?.windup ?? 0
    if ((state.elapsed ?? 0) >= windup && (before.phase !== 'throw' || before.elapsed < windup)) {
      if (state.throwBase === 4) return 'home'
      if (state.throwBase === 1 && before.outs > 0 && variant) return 'first'
    }
  }
  if (phase === before.phase) return null
  if (phase === 'over') {
    if(score[0]===score[1])return 'draw'
    const winner=score[1]>score[0]?1:0
    return ['away','win','falcons','thunder'][state.clubs?.[winner]??winner]??null
  }
  if (phase === 'ready') {
    if (before.batting !== batting) return batting && state.inning === state.innings ? 'last' : 'change'
    if (state.balls === 3 && state.strikes === 2 && (before.balls !== 3 || before.strikes !== 2)) return 'full'
    if (state.bases?.every(Boolean) && !state.strikes && !state.balls) return 'loaded'
  }
  if (phase === 'pickoff') return 'pick'
  if (phase === 'play') {
    // One that got by the catcher is not a throw that went astray.
    if (state.loose && before.phase === 'pitch') return message.includes('不死三振') ? 'alive' : message.includes('身前') ? 'blocked' : 'passed'
    if (state.ballPath?.kind === 'wild') return 'wild'
    if (before.phase !== 'pitch') return null
    if (state.bunted) return 'bunt'
    if (message === '平飛球') return 'line'
    if (state.ballPath?.range > 85 && message === '高飛球') return 'deep'
    if (state.contactReport?.quality > 72) return 'solid'
    if (message === '滾地球' && state.ballPath?.range < 42) return 'ground'
    return message === '高飛球' ? 'fly' : 'contact'
  }
  if (phase !== 'result') return null
  if (state.walkFrom && !state.pitch) {
    if (score[batting] > before.score[batting]) {
      const walkoff = batting === 1 && state.inning >= state.innings && before.score[0] === before.score[1]
      return walkoff ? 'walkoffIbb' : 'loadedIbb'
    }
    return 'ibb'
  }
  if (message.includes('觸身球')) return 'hitByPitch'
  if (message.includes('閃過') && !message.includes('保送') && !state.stealReport) return 'dodge'
  if (message.includes('場內全壘打')) return 'inpark'
  const runs = score[batting] - before.score[batting]
  if (message.includes('全壘打')) return runs === 4 ? 'slam' : 'hr'
  if (message.includes('盜壘失敗')) return message.includes('三振') ? 'punch' : 'caught'
  if (message.includes('盜壘成功')) return 'stolen'
  if (message.includes('三殺')) return 'tp'
  if (message.includes('雙殺')) return 'dp'
  if (runs > 0) {
    if (score[batting] === score[1-batting]) return 'tie'
    if (before.score[batting] <= score[1-batting] && score[batting] > score[1-batting]) return 'ahead'
    return 'score'
  }
  if (message.includes('牽制出局')) return 'picked'
  if (message.includes('安全回壘') || message.includes('失誤上壘')) return 'safe'
  // The hitter ran for it on a third strike that got away.
  if (message.includes('不死三振')) return 'safe'
  if (message.includes('刺殺')) return state.outs === 3 ? 'changeover' : 'out'
  if (message.includes('三振')) return !state.swung && !state.bunted ? 'looking' : 'strikeout'
  if (message.includes('保送')) return 'walk'
  if (message.includes('犧牲')) return 'sac'
  if (message.includes('界外')) return 'foul'
  if (message.includes('接殺')) return 'catch'
  if (message.includes('二壘安打')) return 'double'
  if (message.includes('三壘安打')) return 'triple'
  if (message.includes('安打')) return 'single'
  if (message.includes('出局') || message.includes('野手選擇')) {
    if (state.outs === 3) return 'changeover'
    if (state.fieldOut === '觸殺出局') return 'tag'
    return state.fieldOut === '封殺出局' && variant ? 'force' : 'out'
  }
  // The count was called when the ball got away. A moment later it is old.
  if (before.loose) return null
  const called = message.replace('・漏接', '')
  if (called === '好球') {
    if (state.strikes === 2 && state.balls === 3) return 'full'
    if (pitch?.aim.every(n => Math.abs(n) > .67)) return 'corner'
    return 'strike'
  }
  if (called === '揮棒落空') return 'miss'
  if (called === '壞球') {
    if (state.balls === 3 && state.strikes === 2) return 'full'
    return pitch?.aim[1] > 1 ? 'high' : pitch?.aim[1] < -1 ? 'low' : 'ball'
  }
  return null
}

// The bat and the gloves go on when the talking is switched off.
const struck = key => key === 'bat' || key === 'crush'
const tracks = {
  plate: './sound/plate.mp3?v=sport51',
  stands: './sound/stands.mp3?v=sport51',
  bat: './sound/crack.wav?v=sport51',
  crush: './sound/crush.wav?v=sport51',
}

export function createBooth(context, output, musicBus) {
  const buffers = {}, active = new Set()
  const crowdBus = context.createGain()
  crowdBus.connect(output)
  let voice, umpire, bedUntil = 0, chantAt = 0, hush = 0, variant = false
  let person = null, hall = null, introduced = null
  const spoken = {}
  let enabled = false, speaking = true, calling = true, fans = true, latest = null

  // Start decoding once after a user gesture. The game never waits on audio.
  // Synthesised effects still work if a sample is unavailable.
  const load = path => fetch(new URL(path, import.meta.url))
    .then(response => response.ok ? response.arrayBuffer() : Promise.reject())
    .then(data => context.decodeAudioData(data))
  for (const [key, path] of Object.entries(tracks)) load(path).then(buffer => { buffers[key] = buffer }).catch(() => {})

  // A decoded track takes some thirty megabytes. Keep the one on duty.
  function choose(id) {
    if (id === person) return
    if (voice) stop(voice)
    voice = null
    delete buffers.booth
    person = id
    load(ANNOUNCERS[id].track).then(buffer => {
      if (id !== person) return
      buffers.booth = buffer
      const answer = introduced
      introduced = null
      if (answer) answer(hello())
      else if (latest?.phase === 'ready' && latest.time < 1.4 && enabled && speaking) announce(commentary(null, latest), 1)
    }).catch(() => {
      if (id !== person) return
      person = null
      introduced?.(0)
    })
  }

  // The announcer says hello in the lobby, as soon as the track is in. Gives
  // the seconds it takes, or 0 if nothing can be heard.
  function hello() {
    introduced?.(0)
    introduced = null
    if (!enabled) return 0
    if (person && !buffers.booth) return new Promise(done => { introduced = done })
    if (voice) stop(voice)
    voice = speak('hello', context.currentTime + .03)
    if (!voice) return 0
    voice.preview = true
    return voice.end - context.currentTime
  }

  // Take turns through the recordings of a line. It never follows itself.
  function takeOf(key) {
    const lines = ANNOUNCERS[person]?.lines[key]
    if (!lines) return null
    let i = Math.floor(Math.random()*lines.length)
    if (lines.length > 1 && i === spoken[key]) i = (i+1) % lines.length
    spoken[key] = i
    return lines[i]
  }
  function speak(key, start) {
    const line = buffers.booth && takeOf(key)
    return line ? clip('booth', start, line[0], line[1], 1.04) : null
  }

  // A roof holds the sound in. Under the dome the crowd, the bat and the
  // umpire ring on for two seconds. The announcer stays close to the microphone.
  function ring() {
    const indoors = !!VENUES[venue()].indoors
    if (indoors === !!hall || !context.createConvolver) return
    if (!indoors) {
      crowdBus.disconnect(hall)
      hall.disconnect()
      hall = null
      return
    }
    const rate = context.sampleRate, length = Math.floor(rate*2.2)
    const impulse = context.createBuffer(2, length, rate)
    for (let side=0; side<2; side++) {
      const data = impulse.getChannelData(side)
      let low = 0
      for (let i=0; i<length; i++) {
        // The far seats answer first, then a tail that darkens as it fades.
        const t = i/rate, soften = .62*Math.exp(-t*1.9)+.05
        low += soften*(Math.random()*2-1-low)
        data[i] = low*Math.exp(-t*3)*Math.min(1, t/.028)
      }
      for (const [at, level] of [[.061,.5],[.118,.36],[.187,.27]]) data[Math.floor(rate*(at+side*.004))] += level
    }
    hall = context.createConvolver()
    hall.buffer = impulse
    const wet = context.createGain()
    wet.gain.value = .3
    hall.connect(wet)
    wet.connect(output)
    crowdBus.connect(hall)
  }

  function clip(key, start, offset, duration, level, rate = 1, attack = .004, release = .035) {
    if (!buffers[key] || !enabled) return null
    const src = context.createBufferSource(), gain = context.createGain()
    src.buffer = buffers[key]
    src.playbackRate.value = rate
    const end = start + duration / rate
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(level, start + attack)
    gain.gain.setValueAtTime(level, end - release)
    gain.gain.linearRampToValueAtTime(0, end)
    src.connect(gain)
    gain.connect(key === 'stands' ? crowdBus : output)
    if (hall && (struck(key) || key === 'plate')) gain.connect(hall)
    const sound = { src, gain, end, key }
    active.add(sound)
    src.onended = () => {
      active.delete(sound)
      src.disconnect()
      gain.disconnect()
    }
    src.start(start, offset, duration)
    return sound
  }

  function stop(sound) {
    const t = context.currentTime
    sound.gain.gain.cancelScheduledValues(t)
    sound.gain.gain.setTargetAtTime(0, t, .008)
    sound.src.stop(t + .04)
  }

  function makeRoom(start, end) {
    // Duck the band slightly more during a quiet call. Avoid pumping the mix
    // back up between the umpire and the Chinese play-by-play.
    const now = context.currentTime
    for (const [bus, level, still] of [[musicBus, .36, .14], [crowdBus, .54, .3]]) {
      bus.gain.cancelScheduledValues(now)
      if (hush > now) bus.gain.setTargetAtTime(still, now, .006)
      bus.gain.setTargetAtTime(level, Math.max(now, start - .035), .035)
      bus.gain.setTargetAtTime(1, end, .18)
    }
  }

  function callPlate(key) {
    if (!key || !calling || !enabled || !buffers.plate) return
    const [offset, duration] = plateCalls[key]
    const now = context.currentTime
    let start = now + (['ball','strike','foul'].includes(key) ? .055 : .105)
    // A sharp ground ball can get to the bag just before the last word.
    // Finish a short syllable without queuing slow calls behind the play.
    if (voice && voice.end > start) {
      if (voice.end - start < .24) start = voice.end + .042
      else stop(voice)
    }
    voice = null
    if (umpire && umpire.end > start) stop(umpire)
    // Both recordings were matched at the same RMS before mixing.
    umpire = clip('plate', start, offset, duration, .46)
    umpire.fieldCall = true
    makeRoom(now, umpire.end)
  }

  function announce(key, priority) {
    if (!speaking || !buffers.booth || !enabled) return
    const now = context.currentTime
    let start = Math.max(now + .07, hush)
    const afterCall = umpire && umpire.end > start
    if (afterCall) start = umpire.end + .045
    if (voice?.preview) { stop(voice); voice = null }
    if (voice && voice.end > start) {
      if (priority < voice.priority || priority === 1) return
      if (priority === 4 || voice.end - start < .32) start = voice.end + .07
      else stop(voice)
    }
    voice = speak(key === 'open' ? VENUES[venue()].greeting : key, start)
    if (!voice) return
    voice.priority = priority
    makeRoom(afterCall ? now : start, voice.end)
  }

  function sync(on, state, commentaryOn, standsOn, umpireOn = commentaryOn) {
    enabled = on
    latest = state
    speaking = commentaryOn
    calling = umpireOn
    fans = standsOn
    ring()
    if (enabled && state && speaking && calling && fans) return
    for (const sound of active) {
      const silenced = sound.fieldCall ? !calling :
        sound.key === 'stands' ? !fans : !struck(sound.key) && !speaking
      if (!enabled || !sound.preview && (!state || silenced)) stop(sound)
    }
    if (!enabled || !voice?.preview && (!state || !speaking)) voice = null
    if (!enabled || !state || !calling) umpire = null
    if (!(voice?.end > context.currentTime || umpire?.end > context.currentTime)) {
      for (const bus of [musicBus, crowdBus]) {
        bus.gain.cancelScheduledValues(context.currentTime)
        bus.gain.setTargetAtTime(1, context.currentTime, .05)
      }
    }
    if (!enabled || !state || !fans) {
      bedUntil = chantAt = 0
    }
  }

  function update(before, state, callOnly = false) {
    latest = state
    if (!enabled) return
    const now = context.currentTime
    const switched = before?.phase !== state.phase
    const ruling = fieldCall(before, state)
    callPlate(ruling)
    if (callOnly) return
    const key = commentary(before, state, variant)
    // Let the field call stand alone for routine pitches. Chinese commentary
    // follows for context such as a corner, a walk, a full count or a strikeout.
    const duplicate = ruling && ['ball','strike','foul'].includes(key)
    if (key && !(duplicate && calling && buffers.plate)) {
      const priority = state.phase === 'over' ? 4 : state.phase === 'result' ? 3 : state.phase === 'ready' ? 1 : 2
      announce(key, priority)
      variant = !variant
    }
    if (!fans || !buffers.stands) return
    if (state.phase !== 'over' && now >= bedUntil) {
      // Vary the section under each play and crossfade between sections.
      const length = 7 + 3 * Math.random()
      clip('stands', now, .15 + Math.random() * 2.7, length, .105, 1, .45, .65)
      bedUntil = now + length - .55
    }
    if (!before || state.phase === 'over' && !switched) return
    const scored = state.score.some((value, team) => value > before.score[team])
    if (scored || state.phase === 'over' || key === 'dp' || key === 'tp') {
      clip('stands', now + .085, 17.9, 5.4, .65, .98 + Math.random() * .06, .13, 1.35)
    } else if (state.outs > before.outs || key === 'stolen' || key === 'double' || key === 'triple') {
      const sideRetired = state.outs === 3 && before.outs < 3
      clip('stands', now + .12, 13.3 + Math.random(), sideRetired ? 3.1 : 2.15, sideRetired ? .57 : .43, .97 + Math.random() * .06, .13, .85)
    } else if (before.phase === 'foul' && switched && state.ballPath?.seatsAt != null) {
      clip('stands', now, 13.4, 1.72, .37, 1.04, .06, .65)
    } else if (before.phase === 'pitch' && state.phase === 'play') {
      const strong = state.contactReport?.quality > 72 || state.ballPath?.range > 65, gasp = hush > now
      // After a hit like that it takes them a moment to find their voices.
      clip('stands', Math.max(now + .18, hush - .12), 13.32, strong ? 3.35 : 1.65, gasp ? .66 : strong ? .46 : .27, .98, .22, .7)
    } else if (switched && state.phase === 'ready' && now >= chantAt && state.duration >= 2.5 &&
      (state.runners.length || state.strikes === 2 || state.time > 12)) {
      clip('stands', now + .15, 23.6, 2.75, .43, 1, .1, .48)
      chantAt = now + 16
    }
  }

  function crack(t, quality) {
    const rate = 1.09 - quality * .17 + .04 * Math.random()
    return !!clip('bat', t, 0, .41, .55 + quality * .56, rate, .001, .025)
  }
  // A power swing that got all of it. The band and the stands hold their breath,
  // so that the crack rings out over the ballpark and comes back from the seats.
  function crush(t, quality) {
    if (!clip('crush', t, 0, 1.19, .72 + .73 * quality, .985 + .03 * Math.random(), .001, .05)) return false
    hush = t + .5
    makeRoom(hush, hush)
    return true
  }
  // The bat and the three leather impacts share a single sample buffer.
  // Keep a sharp pocket snap on pitches and a deeper sound on fly balls.
  function glove(t, mitt, fly) {
    const offset = mitt ? .46 : fly ? 1.02 : .74
    const rate = (mitt ? 1.035 : fly ? .94 : .99) + .055 * (Math.random() - .5)
    return !!clip('bat', t, offset, .245, mitt ? .99 : .89, rate, .001, .025)
  }
  return { sync, update, crack, crush, glove, choose, hello }
}
