// The simulation uses seconds and metres. +y points from the plate to centre.
export const POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']
export const START = {
  P: [0, 18.44], C: [0, -2], '1B': [17, 22], '2B': [10, 32],
  '3B': [-17, 22], SS: [-10, 32], LF: [-40, 60], CF: [0, 74], RF: [40, 60],
}

const BAGS = [[0, 0], [19.4, 19.4], [0, 38.8], [-19.4, 19.4], [0, 0]]
const BASE_NAMES = ['', '一壘', '二壘', '三壘', '本壘']
const PITCHES = ['fast', 'curve', 'change']
const BOT_NAMES = [
  ['阿澤', '安安', '青禾', '阿翰', '小熊', '凱文', '阿宇', '東東', '小鹿'],
  ['小林', '阿倫', '阿拓', '小海', '阿旭', '子維', '小光', '阿翔', '小晴'],
]
const BASE_LENGTH = Math.hypot(19.4, 19.4)
// Shared display / simulation parameters. Both teams use the same rules.
const traits = Object.freeze({run:7.7,field:9.4,reach:3.5})
const RUN_SPEED = traits.run / BASE_LENGTH
export const FIELD_SPEED = 8.4
const BAG_REACH = .32
const BASE_FOR = { '1B': 1, '2B': 2, '3B': 3, C: 4 }
const OUTFIELD = new Set(['LF', 'CF', 'RF'])
const WALL = 100
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const at = ([x, y], z = 0) => ({ x, y, z })
export const bag = n => at(BAGS[n])
const mix = (a, b, t) => a + (b - a) * t
// Count time already spent securing the ball. A late button press still
// needs a short arm action, but never repeats the entire crow hop.
function throwTiming(fielder, range, held = 0) {
  if (!OUTFIELD.has(fielder.pos)) return { duration: .1 + range / 39, windup: 0, drag: 0 }
  const windup = Math.max(.18, .72 - held)
  const flight = Math.max(.1, range / 28)
  // Progress t + drag*t*(1-t) slows smoothly through the mean of 28 m/s.
  return { duration: windup + flight, windup, drag: Math.min(.12, range * .002) }
}
// 18.44 m from rubber to plate, less the pitcher's extension. Approximate
// drag by losing 10% of the release speed over the flight.
export const RELEASE_DISTANCE = 18.44 - 1.84
const SPEEDS = { fast: [135, 162], curve: [108, 132], change: [116, 140] }
export const SWING_POINT = .9
export function pitchFlight(pitch, elapsed) {
  const progress = clamp(elapsed / pitch.duration, 0, 1)
  const travel = (progress - .05 * progress ** 2) / .95
  const bend = 4 * progress * (1 - progress)
  const x = pitch.aim[0] * travel + (pitch.type === 'curve' ? .82 : .1) * bend
  const lift = pitch.type === 'fast' ? .6 : pitch.type === 'curve' ? 1.18 : .9
  const y = 1.85 * (1 - travel) + pitch.aim[1] * travel +
    lift * 9.81 * pitch.duration ** 2 / (8 * .42) * bend
  const past = Math.min(1.65, Math.max(0, elapsed - pitch.duration) * pitch.speed / 3.6 * .9)
  return {
    progress, where: [x, y],
    ball: {x: x * .3, y: RELEASE_DISTANCE * (1 - travel) - past, z: .95 + y * .42 - past * .09},
  }
}
// Both the rules and the renderer sample the same path, in phase-local time.
// Continue at the instantaneous rolling speed when crossing the fielding mark.
export function liveBallAt({kind, from, to, duration: total, range, windup = 0, drag = 0}, elapsed) {
  const time = Math.max(0, elapsed - windup)
  const duration = total - windup
  const t = Math.min(1, time / duration)
  const beyond = Math.max(0, time - duration)
  let travel = t
  let z
  if (kind === 'throw') {
    travel += drag * t * (1 - t)
    z = mix(from.z, 1.15, t) + 3 * t * (1 - t) * duration ** 2
  } else if (kind === 'fly' || kind === 'ground') {
    const fly = kind === 'fly'
    const friction = fly ? 1.4 : 1.1
    const exitSpeed = (fly ? .6 : .9) / duration
    if (!fly) travel += .1 * t * (1 - t)
    travel += exitSpeed * -Math.expm1(-friction * beyond) / friction
    travel = Math.min(travel, WALL / range)
    if (fly) {
      z = .09 + (1 - t) * (from.z - .09 + 4.905 * t * duration ** 2)
        + .58 * Math.abs(Math.sin(9 * beyond)) * Math.exp(-1.9 * beyond)
    }
  } else {
    // A bunt or a loose throw decelerates all the way to a stop.
    travel = t * (2 - t)
  }
  if (z == null) {
    const fall = kind === 'wild' ? .38 : .26
    const bounce = Math.max(0, time - fall)
    z = .09 + (from.z - .09) * Math.max(0, 1 - time / fall)
      + (kind === 'bunt' ? .22 : .32) * Math.abs(Math.sin(12 * bounce)) * Math.exp(-3 * bounce)
  }
  return { x: mix(from.x, to.x, travel), y: mix(from.y, to.y, travel), z }
}

const emptyBases = () => [null, null, null]
const runner = (id, start, credit = id) => ({
  id, credit, start, progress: start, target: start, lead: 0, returnAt: null,
  sliding: false, diving: false, ...bag(start),
})

function moveTo(fielder, target, step) {
  const t = step / Math.max(step, distance(fielder, target))
  fielder.x = mix(fielder.x, target.x, t)
  fielder.y = mix(fielder.y, target.y, t)
}

function controls() {
  return {
    aim: [0, 0], power: 0.5, pitchType: 'fast', vx: 0, vy: 0,
    movingUntil: 0, gloveUntil: 0, reachUntil: 0, swing: null,
  }
}

export class Game {
  constructor(players = [], innings = 3, random = Math.random) {
    this.random = random
    this.time = 0
    this.inning = 1
    this.innings = Number.isInteger(innings) && innings > 0 ? innings : 3
    this.batting = 0
    this.score = [0, 0]
    this.outs = this.balls = this.strikes = 0
    this.runners = []
    this.log = []
    this.cursors = [0, 0]
    this.startedBatting = new Set()
    this.players = [0, 1].flatMap(team => POS.map((pos, i) => {
      const human = players.find(p => p.team === team && p.pos === pos)
      return {
        team, pos, bot: !human, id: human?.id ?? ('cpu-' + team + '-' + pos),
        name: human?.name ?? BOT_NAMES[team][i], glove: false, jump: 0,
        control: controls(), ...at(START[pos]),
      }
    }))
    this.byId = new Map(this.players.map(p => [p.id, p]))
    this.stats = Object.fromEntries(this.players.map(p => [
      p.id, { ab: 0, h: 0, r: 0, rbi: 0, k: 0, outs: 0, assists: 0, putouts: 0 },
    ]))
    // Keep each batting slot intact on disconnect. The substitute inherits it.
    this.order = [0, 1].map(team => {
      const lineup = players.filter(p => p.team === team && this.byId.has(p.id))
      return (lineup.length ? lineup : this.players.filter(p => p.team === team)).map(p => p.id)
    })
    this.prepare()
  }

  disconnect(id) {
    const p = this.byId.get(id)
    if (!p || p.bot) return
    p.bot = true
    p.control = controls()
    p.glove = false
    if (p === this.batter) this.buntAim = null
    if (this.phase === 'ready' && p === this.pitcher) {
      this.duration = this.elapsed + (this.batter.bot ? 1 : 2.5)
    }
    if (this.phase === 'pitch' && p === this.batter && !this.swung) this.planSwing()
    if (this.phase === 'held' && this.holder === id) this.duration = this.elapsed + 0.2
  }

  phaseFor(phase, duration) {
    this.phase = phase
    this.elapsed = 0
    this.duration = duration
  }

  prepare() {
    this.defense = this.players.filter(p => p.team !== this.batting)
    this.pitcher = this.defense.find(p => p.pos === 'P')
    this.batter = this.byId.get(this.order[this.batting][this.cursors[this.batting]])
    this.runners = this.runners.map(r => runner(r.id, r.start, r.credit))
    // With a short human lineup a batter may still be on base. A teammate
    // pinch-runs, preserving the run credit of the original batter.
    const onBase = this.runners.find(r => r.id === this.batter.id)
    if (onBase) {
      const bench = this.players.find(p => p.team === this.batting && p.bot &&
        p !== this.batter && !this.runners.some(r => r.id === p.id))
      if (bench) onBase.id = bench.id
    }
    for (const p of this.players) {
      Object.assign(p, at(START[p.pos]))
      p.glove = false
      p.jump = 0
      p.jumpAt = -1
      p.control.gloveUntil = p.control.reachUntil = p.control.movingUntil = 0
    }
    this.pitch = this.landing = this.throwBase = this.play = this.ballPath = null
    this.delivery = null
    this.contactReport = null
    this.swung = false
    this.buntAim = null
    this.bunted = false
    this.holder = this.pitcher.id
    this.ball = at(START.P, 1.7)
    this.message = '準備投球'
    const warmup = this.startedBatting.has(this.batter.id) ? 2.5 : 4
    this.phaseFor('ready', !this.pitcher.bot ? 10 : this.batter.bot ? 1.1 : warmup)
  }

  input(id, msg) {
    const p = this.byId.get(id)
    if (!p || p.bot || !msg || this.phase === 'over' || this.phase === 'result') return
    const c = p.control
    if (Array.isArray(msg.aim) && msg.aim.length === 2 && msg.aim.every(Number.isFinite)) {
      c.aim = msg.aim.map(n => clamp(n, -1.5, 1.5))
    }
    if (Number.isFinite(msg.power)) c.power = clamp(msg.power, 0, 1)
    if (PITCHES.includes(msg.pitchType)) c.pitchType = msg.pitchType
    if (Array.isArray(msg.move) && msg.move.length === 2 && msg.move.every(Number.isFinite)) {
      const length = Math.max(1, Math.hypot(...msg.move))
      c.vx = msg.move[0] / length
      c.vy = msg.move[1] / length
      c.movingUntil = this.time + 0.35
    }
    if (typeof msg.glove === 'boolean') c.gloveUntil = msg.glove ? this.time + 0.35 : 0
    if (msg.act === 'catch') c.reachUntil = this.time + 0.45
    if (this.phase === 'throw' && this.play.thrower === id && this.elapsed < this.ballPath.windup) return
    if (msg.act === 'jump' && p.team !== this.batting && p.id !== this.holder &&
      this.time - p.jumpAt >= .9 && (this.play || p !== this.pitcher)) {
      p.jumpAt = this.time
      c.reachUntil = this.time + .72
    }
    if (msg.act === 'pickoff' && p === this.pitcher && this.phase === 'ready' &&
      !this.delivery && this.duration - this.elapsed > .7) return this.pickoff(msg.base)
    if (p.team === this.batting && (this.phase === 'ready' || this.phase === 'pickoff') &&
      (msg.act === 'retreat' || msg.act === 'dive')) {
      const r = this.runners.find(r => r.id === id)
      if (r) {
        r.returnAt = this.time
        if (msg.act === 'dive' && r.lead > 0) r.diving = true
      }
      return
    }
    if (msg.act === 'pitch' && p === this.pitcher && this.phase === 'ready' && !this.delivery) {
      // Commit at the start of the windup. Both peers see the same lead-in
      // and the batter cannot read the selected pitch before release.
      this.delivery = { type: c.pitchType, aim: [...c.aim], power: c.power }
      this.duration = Math.min(this.duration, this.elapsed + 0.7)
    } else if (msg.act === 'bunt' && p === this.batter && !this.swung && typeof msg.held === 'boolean' &&
      (this.phase === 'ready' || (this.phase === 'pitch' && this.elapsed < this.pitch.duration))) {
      this.buntAim = msg.held ? [...c.aim] : null
    } else if (msg.act === 'swing' && p === this.batter && this.phase === 'pitch' && !this.swung && !this.buntAim) {
      this.swing(c.aim, c.power)
    } else if (msg.act === 'relay' && this.phase === 'held' && this.holder === id) {
      this.relay()
    } else if (msg.act === 'throw' && this.phase === 'held' && this.holder === id &&
      Number.isInteger(msg.base) && msg.base >= 1 && msg.base <= 4) {
      this.throwTo(msg.base)
    } else if (this.play && this.play.time < 19 && this.phase !== 'pickoff' && p.team === this.batting) {
      const r = this.runners.find(runner => runner.id === id)
      if (!r) return
      if (msg.act === 'advance') r.target = Math.min(4, r.target + 1)
      if (msg.act === 'retreat') {
        r.target = Math.max(this.forced(r) ? r.start + 1 : r.start, Math.floor(r.progress))
        if (r.target < r.progress) r.sliding = r.diving = false
      }
      if ((msg.act === 'slide' || msg.act === 'dive') && !r.diving && !r.sliding &&
        Math.ceil(r.progress) - r.progress < 7 / BASE_LENGTH && r.target > r.progress && r.progress % 1 !== 0) {
        r.diving = msg.act === 'dive'
        r.sliding = msg.act === 'slide'
      }
    }
  }

  step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return
    // Substeps keep even the fastest throws within the fielders' catch radius.
    while (dt > 1e-9 && this.phase !== 'over') {
      const delta = Math.min(dt, 1 / 30)
      dt -= delta
      this.time += delta
      this.elapsed += delta
      for (const f of this.defense) {
        const t = (this.time - f.jumpAt) / .72
        f.jump = t < 1 ? .85 * 4 * t * (1 - t) : 0
      }
      if (this.phase === 'result') {
        if (this.elapsed >= this.duration) this.nextPlay()
        continue
      }
      if (this.play) this.play.time += delta
      this.moveDefense(delta)
      if (this.phase === 'ready') {
        this.takeLeads(delta)
        if (this.elapsed >= this.duration) {
          const pending = this.delivery
          if (pending) this.startPitch(pending.type, pending.aim, pending.power)
          else this.autoPitch()
        }
      } else if (this.phase === 'pitch') {
        this.updatePitch()
      } else {
        this.updateRunners(delta)
        if (this.phase === 'play') this.trackBall()
        else if (this.phase === 'throw' || this.phase === 'pickoff') this.trackThrow()
        else if (this.phase === 'held') this.checkPossession()
        // If everyone abandons a loose ball, allow runners to complete
        // their current advances before committing the play.
        if (this.play && this.play.time >= 19 && this.runners.every(r => r.progress === r.target)) this.finishPlay()
      }
    }
  }

  takeLeads(dt) {
    for (const r of this.runners) {
      const returning = r.returnAt !== null || this.duration - this.elapsed <= .7
      const speed = r.diving ? traits.run * 1.3 : traits.run
      r.lead = clamp(r.lead + (returning ? -speed : 1.9) * dt, 0, 3.3)
      if (!r.lead) r.diving = false
      const start = bag(r.start), next = bag(r.start + 1)
      r.x = mix(start.x, next.x, r.lead / BASE_LENGTH)
      r.y = mix(start.y, next.y, r.lead / BASE_LENGTH)
    }
  }

  pickoff(base) {
    if (!this.runners.some(r => r.start === base)) return
    // As on a batted ball, resolve the lead runner before the trailing ones.
    this.runners.sort((a, b) => b.start - a.start)
    for (const r of this.runners) {
      r.progress = r.start + r.lead / BASE_LENGTH
      // A manual retreat or dive overrides the runner's reaction delay.
      const reaction = this.byId.get(r.id).bot ? .12 + this.random() * .24 : .42
      r.returnAt ??= this.time + (r.start === base ? reaction : 0)
    }
    this.play = {
      time: 0, pickoff: base, air: false, dropped: false,
      outCount: 0, pending: [], assists: new Set(),
    }
    this.throwTo(base, null, 'pickoff')
  }

  autoPitch() {
    const beginner = !this.batter.bot && !this.startedBatting.has(this.batter.id)
    const power = beginner ? 0.36 : 0.25 + this.random() * 0.72
    const type = beginner ? 'fast' : PITCHES[Math.floor(this.random() * 3)]
    const zone = beginner ? 0.38 : 1.21
    this.startPitch(type, [(this.random() * 2 - 1) * zone, (this.random() * 2 - 1) * zone], power)
  }

  startPitch(type, aim, power) {
    this.delivery = null
    const [low, high] = SPEEDS[type]
    const speed = Math.round(mix(low, high, power))
    const duration = RELEASE_DISTANCE * 3.6 / (speed * .95)
    this.phaseFor('pitch', duration)
    this.startedBatting.add(this.batter.id)
    this.holder = null
    this.pitch = { type, aim: [...aim], where: [0, 1.85], power, speed, duration, progress: 0 }
    this.ball = pitchFlight(this.pitch, 0).ball
    this.message = '投球中'
    this.batter.control.swing = null
    this.aiSwing = null
    if (this.batter.bot) this.planSwing()
  }

  planSwing() {
    const { aim, power, type } = this.pitch
    const edge = Math.max(...aim.map(Math.abs))
    const challenge = 0.23 * edge + power * 0.15 + (type === 'fast' ? 0 : 0.13)
    if (this.random() > (edge <= 1 ? 0.91 - challenge * 0.25 : 0.32)) return
    const error = () => (this.random() * 2 - 1) * (0.4 + challenge)
    this.aiSwing = {
      at: SWING_POINT + error() * 0.33, aim: aim.map(v => clamp(v + error(), -1, 1)),
      power: 0.24 + this.random() * 0.68,
    }
  }

  swing(aim, power) {
    this.swung = true
    this.batter.control.swing = { at: this.elapsed / this.duration, aim: [...aim], power }
  }

  updatePitch() {
    const pitch = this.pitch
    const t = this.elapsed / pitch.duration
    const {progress, where, ball} = pitchFlight(pitch, this.elapsed)
    pitch.progress = progress
    pitch.where = where
    this.ball = ball
    if (this.aiSwing && !this.swung && t >= this.aiSwing.at) this.swing(this.aiSwing.aim, this.aiSwing.power)
    if (this.buntAim && t >= 1) return this.resolveBunt()
    if (t < 1 || (!this.batter.bot && !this.swung && t < 1.18)) return
    const swing = this.batter.control.swing
    if (swing) {
      const miss = Math.hypot(swing.aim[0] - pitch.aim[0], swing.aim[1] - pitch.aim[1])
      const timing = (swing.at - SWING_POINT) / 0.28
      const quality = 1 - Math.hypot(miss / (1.28 - swing.power * 0.6), timing)
      // Publish the judgement only once the pitch has actually been resolved.
      this.contactReport = {offset:Math.round((swing.at - SWING_POINT)*pitch.duration*1000), quality:Math.round(quality*100)}
      if (quality > 0.1) return this.contact(quality, swing.power, timing)
      if (quality > -0.14) {
        this.strikes = Math.min(2, this.strikes + 1)
        return this.result('界外球', false)
      }
    }
    if (swing || pitch.aim.every(v => Math.abs(v) <= 1)) return this.strike(swing ? '揮棒落空' : '好球')
    if (++this.balls === 4) return this.walk()
    this.result('壞球', false)
  }

  strike(message) {
    if (++this.strikes < 3) return this.result(message, false)
    this.stats[this.batter.id].k++
    this.recordOut(this.defense.find(p => p.pos === 'C'))
    this.result(this.bunted ? message + '・三振出局' : '三振出局', true)
  }

  resolveBunt() {
    // Bunting makes contact at the plate. The bat can be pulled back until
    // that instant, and horizontal aim steers the roller down either line.
    const [x, y] = this.buntAim
    const [px, py] = this.pitch.aim
    const quality = Math.round(100 * (1 - Math.hypot((x - px) / 1.1, (y - py) / .9)))
    this.buntAim = null
    this.bunted = true
    this.contactReport = { bunt: true, offset: 0, quality }
    // A foul bunt, unlike an ordinary foul, can be strike three.
    if (quality <= 10) return this.strike(quality > -14 ? '短打界外' : '短打落空')
    const angle = clamp(x * .83 + (this.random() - .5) * .28, -.75, .75)
    const range = 8.25 + (100 - quality) * .05 + this.random() * 1.5
    this.startPlay({ angle, range, flight: 1.7 + range * .055, fly: false })
  }

  walk() {
    // Only runners forced off their bag advance on a walk.
    let moving = runner(this.batter.id, 1)
    for (let n = 1; n <= 3; n++) {
      const i = this.runners.findIndex(r => r.start === n)
      if (i === -1) {
        this.runners.push(moving)
        return this.result('四壞保送', true, false)
      }
      const prior = this.runners[i]
      this.runners[i] = moving
      moving = runner(prior.id, n + 1, prior.credit)
    }
    this.scoreRun(moving)
    this.result('滿壘保送・得 1 分', true, false)
  }

  contact(quality, power, timing) {
    const live = this.defense.filter(p => !p.bot)
    const featured = this.batter.bot && live.length && this.random() < 0.54
      ? live[Math.floor(this.random() * live.length)] : null
    let angle = clamp(-timing * 1.05 + this.pitch.aim[0] * 0.3 + (this.random() - 0.5) * 0.82,
      -0.76, 0.76)
    let fly = this.random() < 0.18 + 0.5 * power + 0.1 * quality
    const strength = Math.min(1, quality * 1.08 + 0.04) * (0.48 + 0.52 * power)
    let range = fly ? 24 + 96 * strength + this.random() * 12 : 17 + strength * 55
    const lineDrive = quality > 0.2 && this.random() < (this.batter.bot ? 0.38 : 0.6)
    if (lineDrive) {
      fly = true
      range = 42 + 25 * strength + this.random() * 9
    }
    if (strength > 0.78 && this.random() < 0.57) {
      fly = true
      range = 104 + strength * 12
    }
    // Give a small human defense chances in its own part of the field.
    // Both the route and the catch still depend on the actual players.
    if (featured) {
      const [x, y] = START[featured.pos]
      fly = y > 50 || (y >= 20 && this.random() < 0.3)
      const spread = y > 50 ? 12 : 4.5
      angle = clamp(Math.atan2(x + (this.random() - 0.5) * spread * 2, Math.max(y, 5)), -0.77, 0.77)
      range = Math.max(5, Math.hypot(x, y)) + (this.random() - 0.5) * spread
    }
    const low = lineDrive && !featured && range < WALL
    const flight = low ? 1.2 + range * 0.008 :
      fly ? 1.65 + range * 0.029 : 0.8 + range * 0.026
    this.startPlay({ angle, range, flight, fly, low, featured })
  }

  startPlay({ angle, range, flight, fly, low, featured }) {
    this.landing = { x: Math.sin(angle) * range, y: Math.cos(angle) * range }
    const nearest = this.defense.slice().sort((a, b) =>
      distance(a, this.landing) - distance(b, this.landing))
    this.play = {
      time: 0, flight, range, dropped: false, air: fly, carryBase: null,
      fielder: featured || nearest[0],
      backup: nearest.find(p => p.bot && p !== (featured || nearest[0])),
      outCount: 0, batterOut: false, pending: [], assists: new Set(),
    }
    this.holder = null
    // A simulation step can cross the plate by over a metre. Start the
    // batted ball at the actual contact point, never behind the batter.
    this.ball = pitchFlight(this.pitch, this.pitch.duration).ball
    const kind = this.bunted ? 'bunt' : fly ? 'fly' : 'ground'
    this.ballPath = { kind, from: this.ball, to: this.landing, duration: flight, range }
    this.phaseFor('play', flight)
    this.message = this.bunted ? '短打滾地球' : low ? '平飛球' : fly ? '高飛球' : '滾地球'
    this.runners.push(runner(this.batter.id, 0))
    this.runners.sort((a, b) => b.start - a.start)
    for (const r of this.runners) {
      if (this.bunted || this.forced(r) || range >= 42) r.target++
    }
  }

  forced(r) {
    if (r.progress >= r.start + 1) return false
    for (let i = 0; i < r.start; i++) {
      if (!this.runners.some(other => other.start === i)) return false
    }
    return true
  }

  updateRunners(dt) {
    let ceiling = 4
    for (const r of this.runners) {
      // Runners take a lead on potential fly outs, then return on a catch.
      if (!this.play.air && this.phase === 'play' && r.target < 4 &&
        r.progress > r.start + 0.85 && r.target === r.start + 1 && this.byId.get(r.id).bot) {
        const nearest = this.defense.reduce((best, p) => distance(p, this.ball) < distance(best, this.ball) ? p : best)
        const pursuit = distance(nearest, this.ball) / FIELD_SPEED
        const relay = throwTiming(nearest, distance(this.ball, bag(r.target + 1))).duration
        if (pursuit + relay > (r.target + 1 - r.progress) / RUN_SPEED) r.target++
      }
      r.target = Math.min(r.target, ceiling)
      ceiling = r.target < 4 ? r.target - 1 : 4
      if (this.phase === 'pickoff' && r.start === this.play.pickoff && r.lead > 0 &&
        this.time >= r.returnAt && this.byId.get(r.id).bot) r.diving = true
      const speed = RUN_SPEED * (r.diving ? 1.3 : r.sliding ? 1.23 : 1)
      const prev = r.progress
      const seek = this.play.air && r.start && this.outs < 2
        ? Math.min(r.target, r.start + 0.45) : r.target
      if (r.returnAt === null || this.time >= r.returnAt) {
        r.progress += clamp(seek - r.progress, -speed * dt, speed * dt)
      }
      if (Math.abs(r.progress - r.target) < 1e-6) r.progress = r.target
      if (this.play.pickoff) {
        r.lead = r.target === r.start && !this.play.dropped ? Math.max(0, r.progress - r.start) * BASE_LENGTH : 0
      }
      if (Math.floor(r.progress) !== Math.floor(prev) || r.progress === r.target) r.sliding = r.diving = false
      const index = Math.min(3, Math.floor(r.progress))
      r.x = mix(BAGS[index][0], BAGS[index+1][0], r.progress - index)
      r.y = mix(BAGS[index][1], BAGS[index+1][1], r.progress - index)
      if (r.progress >= 4) this.play.pending.push(r)
    }
    this.runners = this.runners.filter(r => r.progress < 4)
  }

  moveDefense(dt) {
    const play = this.play
    const chasing = this.phase === 'play'
    const pursuit = chasing && (play.dropped || play.time > play.flight)
    const chaser = chasing ? play.fielder : null
    const target = pursuit ? this.ball : this.landing
    for (const p of this.defense) {
      const c = p.control
      p.glove = p.jump > 0 || Math.max(c.gloveUntil, c.reachUntil) > this.time
      if (play?.carryBase && this.holder === p.id) {
        if (p.bot || c.movingUntil <= this.time || !(c.vx || c.vy)) {
          moveTo(p, bag(play.carryBase), FIELD_SPEED * dt)
          continue
        }
        play.carryBase = null
      }
      if (!p.bot) {
        // Plant the thrower's feet until the ball leaves the hand.
        if (this.phase === 'throw' && p.id === play.thrower && this.elapsed < this.ballPath.windup) continue
        if (c.movingUntil > this.time && (play || p.pos !== 'P')) {
          p.x = clamp(p.x + c.vx * traits.field * dt, -94, 94)
          p.y = clamp(p.y + c.vy * traits.field * dt, -8, 102)
        }
        continue
      }
      if (!play) {
        const n = BASE_FOR[p.pos]
        if (n && this.phase === 'ready' && this.runners.some(r => r.start === n)) {
          moveTo(p, bag(n), FIELD_SPEED * dt)
        }
        continue
      }
      if (this.holder === p.id || (this.phase === 'throw' && p.id === play.thrower)) continue
      let goal = null
      if (p === chaser || (pursuit && p === play.backup)) {
        goal = target
      } else if (p === play.receiver && (this.phase === 'throw' || this.phase === 'pickoff')) {
        goal = this.ballPath.to
      } else if (p.pos === 'P' && chaser?.pos === '1B') {
        goal = bag(1)
      } else if (p.pos === 'SS' && chaser?.pos === '2B') {
        goal = bag(2)
      } else if (p.pos === 'P' && chaser?.pos === 'C') {
        goal = bag(4)
      } else if (p.pos === 'SS' && chaser?.pos === '3B') {
        goal = bag(3)
      } else {
        const base = BASE_FOR[p.pos]
        if (base) goal = bag(base)
      }
      if (goal && (play.time > .21 || this.phase === 'pickoff')) {
        // Approach a soft bunt under control to scoop it up near the ground.
        const speed = !chasing || pursuit ? FIELD_SPEED : this.bunted && p === chaser ? 4.5 : 6.7
        moveTo(p, goal, speed * dt)
      }
    }
  }

  trackBall() {
    const play = this.play
    const path = this.ballPath
    this.ball = liveBallAt(path, this.elapsed)
    if (play.air && path.range >= WALL && this.elapsed * path.range >= WALL * path.duration) return this.homer()
    if (this.elapsed >= path.duration) play.air = false
    if (play.dropped || (path.kind !== 'bunt' && this.elapsed >= path.duration)) {
      this.landing = { x: this.ball.x, y: this.ball.y }
    }
    if (this.elapsed < .28 || this.ball.z > 3.35) return
    const fielders = this.defense.filter(p => {
      if (play.dropped && p.id === play.thrower && this.elapsed < .6) return false
      const radius = p.glove ? traits.reach : p.bot ? 1.55 : 1.95
      return this.ball.z + .18 >= p.jump && this.ball.z < (p.glove ? 2.5 : 2.05) + p.jump &&
        distance(p, this.ball) <= radius
    })
    if (!fielders.length) return
    const f = fielders.sort((a, b) => distance(a, this.ball) - distance(b, this.ball))[0]
    if (play.air) {
      this.recordOut(f)
      this.runners = this.runners.filter(r => r.start !== 0).map(r => runner(r.id, r.start, r.credit))
      return this.result(f.name + ' 接殺出局', true)
    }
    this.possess(f)
  }

  possess(f) {
    this.play.carryBase = null
    this.holder = f.id
    this.ball = { x: f.x, y: f.y, z: 1.15 }
    this.landing = null
    this.throwBase = null
    const exchange = this.bunted && this.phase === 'play' ? 0.45 : 0.2
    this.phaseFor('held', f.bot ? exchange : 1.45)
    this.message = f.name + ' 持球'
    this.checkPossession()
  }

  receiverAt(end, from) {
    return this.defense.filter(p => p !== from)
      .sort((a, b) => distance(a, end) - distance(b, end))[0]
  }

  relay() {
    const from = this.byId.get(this.holder)
    const receiver = this.defense.filter(p => p !== from && (p.pos === '2B' || p.pos === 'SS')
      && ![1, 2, 3, 4].some(n => distance(p, bag(n)) <= BAG_REACH))
      .sort((a, b) => distance(a, from) - distance(b, from))[0]
    if (!receiver) {
      this.message = '沒有空檔的二游可中繼'
      return
    }
    this.throwTo(null, receiver)
  }

  throwTo(base, relay = null, phase = 'throw') {
    const end = relay ? { x: relay.x, y: relay.y } : bag(base)
    const from = this.byId.get(this.holder)
    const range = distance(from, end)
    const timing = throwTiming(from, range, this.elapsed)
    this.play.carryBase = null
    this.play.thrower = from.id
    this.play.receiver = relay || this.receiverAt(end, from)
    this.ballPath = { kind: 'throw', from: this.ball, to: end, range, ...timing }
    this.holder = null
    this.throwBase = base
    this.phaseFor(phase, timing.duration)
    this.message = relay ? '傳給' + relay.name + ' 中繼' :
      (phase === 'pickoff' ? '牽制' : '傳向') + BASE_NAMES[base]
  }

  trackThrow() {
    const { to, from, range, windup, drag } = this.ballPath
    const play = this.play
    this.ball = liveBallAt(this.ballPath, this.elapsed)
    if (this.elapsed < this.duration) return
    const f = this.throwBase ? this.receiverAt(to, this.byId.get(play.thrower)) : play.receiver
    if (distance(f, to) <= (f.glove ? 2 : 1.5)) {
      play.assists.add(play.thrower)
      return this.possess(f)
    }
    // Nobody covered the throw. Keep its direction and momentum past the
    // bag, then let the defense chase the loose ball like any other roller.
    const dx = range > .01 ? (to.x - from.x) / range : 0
    const dy = range > .01 ? (to.y - from.y) / range : (to.y > 0 ? 1 : -1)
    const speed = Math.max(12, range / (this.duration - windup) * (1 - drag))
    const runout = Math.min(14, speed * .6, dy < 0 ? Math.max(1, to.y + 8) / -dy : Infinity)
    const end = { x: to.x + dx * runout, y: to.y + dy * runout }
    const duration = 2 * runout / speed
    this.ballPath = { kind: 'wild', from: this.ball, to: end, duration, range: runout }
    this.landing = { x: to.x, y: to.y }
    if (this.throwBase === 1 && this.runners.some(r => r.start === 0 && r.progress < 1)) {
      play.errorAtFirst = true
    }
    this.throwBase = null
    play.air = false
    if (this.phase === 'pickoff') {
      const r = this.runners.find(r => r.start === play.pickoff)
      if (r && !this.runners.some(other => other.start === r.start + 1)) {
        r.target++
        r.diving = r.sliding = false
        r.lead = 0
      }
    }
    play.dropped = true
    play.assists.clear()
    const nearest = this.defense.filter(p => p.id !== play.thrower)
      .sort((a, b) => distance(a, end) - distance(b, end))
    play.fielder = nearest[0]
    play.backup = nearest.find(p => p.bot && p !== play.fielder)
    this.message = '暴傳！無人接球'
    this.phaseFor('play', duration)
  }

  checkPossession() {
    const f = this.byId.get(this.holder)
    const play = this.play
    this.ball = { x: f.x, y: f.y, z: 1.15 }
    for (const r of this.runners.slice()) {
      const force = this.forced(r)
      const onBag = force && !f.jump && distance(f, bag(r.start + 1)) <= BAG_REACH
      const tag = r.progress % 1 !== 0 && distance(f, r) <= .85
      if (tag || onBag) {
        this.runners.splice(this.runners.indexOf(r), 1)
        this.recordOut(f)
        if (r.start === 0) play.batterOut = true
        play.outCount++
        this.message = onBag ? '封殺出局' : '觸殺出局'
        if (this.outs >= 3) {
          if (force) play.pending = []
          return this.finishPlay()
        }
      }
    }
    if (play.carryBase && distance(f, bag(play.carryBase)) <= BAG_REACH) play.carryBase = null
    const active = this.runners.filter(r => r.progress !== r.target)
    if (!active.length && this.elapsed >= 0.32) return this.finishPlay()
    if (!active.length || play.carryBase || this.elapsed < this.duration) return
    if (!f.bot && f.control.movingUntil > this.time && (f.control.vx || f.control.vy)) return
    // If the ball beats an unforced runner to a bag, wait there for a tag.
    const chances = active.map(r => {
      const force = this.forced(r)
      const n = force ? r.start + 1 : r.target
      const d = distance(f, bag(n))
      const flight = throwTiming(f, d, this.elapsed).duration
      const teammate = this.receiverAt(bag(n), f)
      const canCover = distance(teammate, bag(n)) <= (teammate.bot ? FIELD_SPEED * flight : 0) + 1.5
      const carry = d <= 2 || (BASE_FOR[f.pos] === n && d < 12) || !canCover
      const margin = Math.abs(n - r.progress) / RUN_SPEED - (carry ? d / FIELD_SPEED : flight)
      return { n, d, margin, force, carry }
    })
    if (chances.some(c => !c.force && c.d < 1.5 && c.margin < 0.45)) return
    const viable = chances.filter(c => c.d > BAG_REACH && (c.margin > -.05 || (c.carry && c.force && c.d < 12)))
    viable.sort((a, b) => Number(b.force) - Number(a.force) || b.n - a.n)
    if (!viable.length) return
    // On a close play after a bunt, take the more certain out at first.
    const lead = viable[0]
    const first = this.bunted && lead.margin < .4 && viable.find(c => c.n === 1 && c.margin > lead.margin)
    const choice = first || lead
    if (choice.carry) {
      play.carryBase = choice.n
      this.message = f.name + ' 持球跑向' + BASE_NAMES[choice.n]
    } else {
      this.throwTo(choice.n)
    }
  }

  recordOut(f) {
    this.outs++
    this.stats[this.pitcher.id].outs++
    this.stats[f.id].putouts++
    if (this.play) {
      for (const id of this.play.assists) {
        if (id !== f.id) this.stats[id].assists++
      }
      this.play.assists.clear()
    }
  }

  scoreRun(r) {
    this.score[this.batting]++
    this.stats[r.credit].r++
    this.stats[this.batter.id].rbi++
  }

  homer() {
    const scoring = [...this.play.pending, ...this.runners]
    for (const r of scoring) this.scoreRun(r)
    this.runners = []
    this.stats[this.batter.id].h++
    this.result('全壘打！得 ' + scoring.length + ' 分', true)
  }

  finishPlay() {
    const { pending, batterOut, outCount, pickoff, dropped } = this.play
    if (pickoff) {
      for (const r of pending) {
        this.score[this.batting]++
        this.stats[r.credit].r++
      }
      this.runners = this.runners.filter(r => r.target > 0 && r.target < 4)
        .map(r => runner(r.id, r.target, r.credit))
      const label = outCount ? '牽制出局' : dropped ? '牽制暴傳' : '牽制・安全回壘'
      return this.result(label, false)
    }
    for (const r of pending) this.scoreRun(r)
    const sacrifice = this.bunted && batterOut && outCount === 1 && this.outs < 3 &&
      (pending.length > 0 || this.runners.some(r => r.target > r.start))
    const safely = this.runners.find(r => r.start === 0)
    const hit = !batterOut && !outCount && !this.play.errorAtFirst
    if (hit) this.stats[this.batter.id].h++
    const label = outCount >= 3 ? '三殺！' : outCount === 2 ? '雙殺！' :
      sacrifice ? '犧牲短打' : batterOut ? '擊球出局' : outCount ? '野手選擇' : this.play.errorAtFirst ? '失誤上壘' :
      ['安打', '一壘安打', '二壘安打', '三壘安打', '場內全壘打'][safely?.target ?? 4]
    // Each play commits only once. A third force out voids any earlier runs.
    this.runners = this.runners.filter(r => r.target > 0 && r.target < 4)
      .map(r => runner(r.id, r.target, r.credit))
    this.result((dropped ? '暴傳・' : '') + label + (pending.length ? '・得 ' + pending.length + ' 分' : ''), true, !sacrifice)
  }

  result(message, endAtBat, atBat = true) {
    if (endAtBat && atBat) this.stats[this.batter.id].ab++
    this.endAtBat = endAtBat
    this.message = message
    this.log.unshift(this.inning + (this.batting ? '下' : '上') + '　' + this.batter.name + '　' + message)
    this.log.length = Math.min(this.log.length, 12)
    this.holder = this.throwBase = this.landing = this.play = null
    this.phaseFor('result', endAtBat ? 1.85 : 0.95)
  }

  nextPlay() {
    if (this.endAtBat) {
      this.balls = this.strikes = 0
      const team = this.batting
      this.cursors[team] = (this.cursors[team] + 1) % this.order[team].length
    }
    const homeAhead = this.score[1] > this.score[0]
    const done = this.inning === this.innings &&
      ((this.batting === 1 && homeAhead) || (this.outs >= 3 && (homeAhead || this.batting === 1)))
    if (done) {
      this.message = this.score[0] === this.score[1] ? '和局' : homeAhead ? '主隊獲勝' : '客隊獲勝'
      return this.phaseFor('over', 0)
    }
    if (this.outs >= 3) {
      this.balls = this.strikes = 0
      this.runners = []
      this.outs = 0
      if (this.batting === 1) this.inning++
      this.batting = 1 - this.batting
    }
    this.prepare()
  }

  state() {
    const path = ['play', 'throw', 'pickoff'].includes(this.phase) ? this.ballPath : null
    const bases = emptyBases()
    for (const r of this.runners) {
      if (this.phase === 'pickoff') bases[r.start - 1] = r.id
      else if (Number.isInteger(r.progress) && r.progress > 0 && r.progress < 4) bases[r.progress - 1] = r.id
    }
    return {
      traits, contactReport: this.contactReport && {...this.contactReport},
      phase: this.phase, time: this.time, elapsed: this.elapsed, duration: this.duration,
      winding: this.phase === 'ready' && this.duration - this.elapsed <= 0.7,
      inning: this.inning, innings: this.innings, batting: this.batting, score: [...this.score],
      outs: this.outs, balls: this.balls, strikes: this.strikes, bases,
      players: this.players.map(({ id, name, pos, team, bot, x, y, glove, jump }) =>
        ({ id, name, pos, team, bot, x, y, glove, jump })),
      batter: this.batter.id, pitcher: this.pitcher.id,
      bunting: !!this.buntAim, buntAim: this.buntAim && [...this.buntAim], bunted: this.bunted,
      runners: this.runners.map(({ id, x, y, progress, target, sliding, diving, lead }) =>
        ({ id, x, y, progress, target, sliding, diving, lead })),
      ball: { ...this.ball }, holder: this.holder,
      swingAim: this.swung && this.batter.control.swing ? [...this.batter.control.swing.aim] : null,
      ballPath: path && { ...path, from: { ...path.from }, to: { ...path.to } },
      thrower: this.phase === 'throw' ? this.play.thrower : this.phase === 'pickoff' ? this.pitcher.id : null,
      carryBase: this.play?.carryBase ?? null,
      pitch: this.pitch && { ...this.pitch, aim: [...this.pitch.aim], where: [...this.pitch.where] },
      landing: this.landing && { x: this.landing.x, y: this.landing.y },
      throwBase: this.throwBase, swung: this.swung, message: this.message,
      log: [...this.log], stats: Object.fromEntries(this.players.map(p => [p.id, { ...this.stats[p.id] }])),
    }
  }
}
