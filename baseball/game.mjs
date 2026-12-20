// The simulation uses seconds and metres. +y points from the plate to centre.
import { WALL, BASE_OFFSET, GRAVITY, PHYSICS_STEP, deadenBall, glanceBall, strikeBall, trajectory } from './physics.mjs?v=sport9'
export { fieldHeight } from './physics.mjs?v=sport9'

export const POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']
export const START = {
  P: [0, 18.44], C: [0, -2], '1B': [17, 22], '2B': [10, 32],
  '3B': [-17, 22], SS: [-10, 32], LF: [-40, 60], CF: [0, 74], RF: [40, 60],
}

const BAGS = [[0, 0], [BASE_OFFSET, BASE_OFFSET], [0, 2 * BASE_OFFSET], [-BASE_OFFSET, BASE_OFFSET], [0, 0]]
const BASE_NAMES = ['', '一壘', '二壘', '三壘', '本壘']
// Release velocity (km/h), horizontal break, gravity fraction and when the
// break develops. Aim always identifies the centre of the ball at the plate.
export const PITCHES = Object.freeze({
  fast:   { name: '直球', low: 135, high: 162, bend: -.10, drop: .60, late: .02 },
  curve:  { name: '曲球', low: 108, high: 132, bend: .64, drop: 1.22, late: .06 },
  change: { name: '變速球', low: 116, high: 140, bend: -.39, drop: .94, late: .17 },
  slider: { name: '滑球', low: 123, high: 148, bend: .57, drop: .86, late: .37 },
})
const pitchTypes = Object.keys(PITCHES)
export function pitchSpeed(type, power, quick = false) {
  const { low, high } = PITCHES[type]
  return Math.round(low + (high - low) * power) - (quick ? 5 : 0)
}
const BOT_NAMES = [
  ['阿澤', '安安', '青禾', '阿翰', '小熊', '凱文', '阿宇', '東東', '小鹿'],
  ['小林', '阿倫', '阿拓', '小海', '阿旭', '子維', '小光', '阿翔', '小晴'],
]
const BASE_LENGTH = Math.hypot(...BAGS[1])
const WINDUP = .7
const SLIDE_STEP = .51
const DIVE_TIME = .86
// Shared display / simulation parameters. Both teams use the same rules.
const traits = Object.freeze({run:7.7,field:9.4,reach:3.5})
const RUN_SPEED = traits.run / BASE_LENGTH
export const FIELD_SPEED = 8.4
const BAG_REACH = .32
const BASE_FOR = { '1B': 1, '2B': 2, '3B': 3, C: 4 }
const OUTFIELD = new Set(['LF', 'CF', 'RF'])
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const at = ([x, y], z = 0) => ({ x, y, z })
export const bag = n => at(BAGS[n])
const mix = (a, b, t) => a + (b - a) * t
// Count time already spent securing the ball. A late button press still
// needs a short arm action, but never repeats the entire crow hop.
function throwTiming(fielder, range, held = 0, transfer = 0) {
  if (transfer) {
    // A catcher has to come out of the crouch and transfer to the throwing hand.
    const windup = Math.max(.1, transfer - held)
    return { duration: windup + .1 + range / 34, windup, drag: .055 }
  }
  if (!OUTFIELD.has(fielder.pos)) {
    // Reserve a tenth of a second for the wrist and forearm, even on a flip.
    return { duration: .1 + Math.max(.055, range / 39), windup: .1, drag: Math.min(.065, range * .0018) }
  }
  const windup = Math.max(.18, .72 - held)
  const flight = Math.max(.1, range / 28)
  // Progress t + drag*t*(1-t) slows smoothly through the mean of 28 m/s.
  return { duration: windup + flight, windup, drag: Math.min(.12, range * .002) }
}
// 18.44 m from rubber to plate, less the pitcher's extension. Approximate
// drag by losing 10% of the release speed over the flight.
export const RELEASE_DISTANCE = 18.44 - 1.84
export const SWING_POINT = .9
const SWING_WINDOW = .28
const TAKE_LIMIT = 1.18
export function pitchFlight(pitch, elapsed) {
  const progress = clamp(elapsed / pitch.duration, 0, 1)
  const travel = (progress - .05 * progress ** 2) / .95
  const { bend, drop, late } = PITCHES[pitch.type]
  const arch = 4 * progress * (1 - progress)
  const spin = arch * (1 + late * (2 * progress - 1))
  const x = pitch.aim[0] * travel + bend * spin
  const y = 1.85 * (1 - travel) + pitch.aim[1] * travel +
    (arch + (drop - 1) * spin) * GRAVITY * pitch.duration ** 2 / (8 * .42)
  const past = Math.min(1.65, Math.max(0, elapsed - pitch.duration) * pitch.speed / 3.6 * .9)
  return {
    progress, where: [x, y],
    ball: {x: x * .3, y: RELEASE_DISTANCE * (1 - travel) - past, z: .95 + y * .42 - past * .09},
  }
}
// Both the rules and the renderer sample the same path, in phase-local time.
// Continue at the instantaneous rolling speed when crossing the fielding mark.
export function liveBallAt(path, elapsed, orient) {
  if (path.launch) return trajectory(path.from, path.launch).at(elapsed, orient)
  const { kind, from, to, duration: total, range, windup = 0, drag = 0 } = path
  const time = Math.max(0, elapsed - windup)
  const duration = total - windup
  const t = Math.min(1, time / duration)
  const beyond = Math.max(0, time - duration)
  let travel = t
  let z
  if (kind === 'throw') {
    travel += drag * t * (1 - t)
    z = mix(from.z, 1.15, t) + .5 * GRAVITY * t * (1 - t) * duration ** 2
  } else if (kind === 'fly' || kind === 'ground') {
    const fly = kind === 'fly'
    const friction = fly ? 1.4 : 1.1
    const exitSpeed = (fly ? .6 : .9) / duration
    if (!fly) travel += .1 * t * (1 - t)
    travel += exitSpeed * -Math.expm1(-friction * beyond) / friction
    travel = Math.min(travel, WALL / range)
    if (fly) {
      z = .09 + (1 - t) * (from.z - .09 + .5 * GRAVITY * t * duration ** 2)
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

// Prefer the decisive out on a fielder's choice or double play, even if a
// different runner touches another bag just before the play settles.
export function fieldRuling(state) {
  if (state.phase !== 'result') return null
  const calls = state.umpireCalls || []
  return calls.findLast(c => c.kind === 'catch' || (c.runner && c.kind === 'out')) ??
    calls.findLast(c => c.runner) ?? null
}

const emptyBases = () => [null, null, null]
const runner = (id, start, credit = id) => ({
  id, credit, start, progress: start, target: start, lead: 0, returnAt: null,
  armed: false, stealing: false, direction: 0, turnedAt: 0,
  sliding: false, diving: false, ...bag(start),
})

function placeRunner(r, progress = r.progress) {
  const i = Math.min(3, Math.floor(progress))
  r.x = mix(BAGS[i][0], BAGS[i+1][0], progress - i)
  r.y = mix(BAGS[i][1], BAGS[i+1][1], progress - i)
}

const runnerSpeed = r => RUN_SPEED * (r.diving ? 1.3 : r.sliding ? 1.23 : 1)
const advancing = r => r.target > r.progress
const movingTo = r => advancing(r) ? Math.floor(r.progress) + 1 : Math.ceil(r.progress) - 1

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
    this.lastPitch = [null, null]
    this.pitchReview = null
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
      p.id, { ab: 0, h: 0, r: 0, rbi: 0, k: 0, sb: 0, cs: 0, outs: 0, assists: 0, putouts: 0 },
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
    if (this.phase === 'ready' && p === this.catcher && !this.pitchCall?.manual) {
      this.pitchCall = this.suggestPitch()
    }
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
    this.catcher = this.defense.find(p => p.pos === 'C')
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
      p.lunge = null
      p.diveAt = -2
      p.control.gloveUntil = p.control.reachUntil = p.control.movingUntil = 0
    }
    this.pitch = this.landing = this.throwBase = this.play = this.foul = this.ballPath = null
    this.delivery = null
    this.windup = WINDUP
    this.umpireCalls = []
    this.stealReport = this.pickup = this.impact = null
    this.pitchCall = this.catcher.bot ? this.suggestPitch() : null
    this.checkedLead = false
    this.contactReport = null
    this.fieldOut = null
    this.swung = false
    this.buntAim = null
    this.bunted = false
    this.holder = this.pitcher.id
    this.ball = at(START.P, 1.7)
    this.message = '準備投球'
    const warmup = this.startedBatting.has(this.batter.id) ? 2.8 : 4
    const fastPlay = this.batter.bot && !this.runners.length
    this.phaseFor('ready', !this.pitcher.bot ? 10 : !this.catcher.bot ? 7 : fastPlay ? 1.1 : warmup)
  }

  input(id, msg, sinceFrame = 0) {
    const p = this.byId.get(id)
    if (!p || p.bot || !msg || this.phase === 'over' || this.phase === 'result' || this.phase === 'foul') return
    const c = p.control
    if (Array.isArray(msg.aim) && msg.aim.length === 2 && msg.aim.every(Number.isFinite)) {
      c.aim = msg.aim.map(n => clamp(n, -1.5, 1.5))
    }
    if (Number.isFinite(msg.power)) c.power = clamp(msg.power, 0, 1)
    if (pitchTypes.includes(msg.pitchType)) c.pitchType = msg.pitchType
    if (Array.isArray(msg.move) && msg.move.length === 2 && msg.move.every(Number.isFinite)) {
      const length = Math.max(1, Math.hypot(...msg.move))
      c.vx = msg.move[0] / length
      c.vy = msg.move[1] / length
      c.movingUntil = this.time + 0.35
    }
    if (typeof msg.glove === 'boolean') c.gloveUntil = msg.glove ? this.time + 0.35 : 0
    if (msg.act === 'catch') c.reachUntil = this.time + 0.45
    if (this.phase === 'throw' && this.play.thrower === id && this.elapsed < this.ballPath.windup) return
    if ((msg.act === 'jump' || msg.act === 'dive') && p.team !== this.batting &&
      p.id !== this.holder && this.time - p.jumpAt >= .9 && this.time - p.diveAt >= 1.12 &&
      (this.play || (p !== this.pitcher && p !== this.catcher))) {
      const target = this.play && this.ballPath && this.phase !== 'held'
        ? liveBallAt(this.ballPath, this.elapsed + .32) : this.ball
      const moving = c.movingUntil > this.time && (c.vx || c.vy)
      this.reach(p, msg.act, moving ? c.vx : target.x - p.x, moving ? c.vy : target.y - p.y)
      return
    }
    if (p.team === this.batting && ['steal', 'retreat', 'advance', 'dive', 'slide'].includes(msg.act)) {
      return this.runInput(id, msg)
    }
    const ready = this.phase === 'ready' && !this.delivery && this.duration - this.elapsed > this.windup
    if (msg.act === 'pickoff' && p === this.pitcher && ready) return this.pickoff(msg.base)
    if (msg.act === 'call' && p === this.catcher && ready) {
      if (!pitchTypes.includes(msg.pitchType) || !Array.isArray(msg.aim) ||
          msg.aim.length !== 2 || !msg.aim.every(Number.isFinite)) return
      this.pitchCall = { type: c.pitchType, aim: [...c.aim], power: c.power, manual: true }
      if (this.pitcher.bot) {
        // Preserve some preparation time for a human hitter on a very early sign.
        const earliest = this.batter.bot ? 0 : 1.5
        this.duration = Math.max(earliest, this.elapsed) + WINDUP
      }
      return
    }
    if (msg.act === 'pitch' && p === this.pitcher && ready) {
      // Commit at the start of the windup. Both peers see the same lead-in
      // and the batter cannot read the selected pitch before release.
      const quick = !!this.runners.length && msg.quick === true
      this.delivery = { type: c.pitchType, aim: [...c.aim], power: c.power, quick }
      this.windup = quick ? SLIDE_STEP : WINDUP
      this.duration = this.elapsed + this.windup
    } else if (msg.act === 'bunt' && p === this.batter && !this.swung && typeof msg.held === 'boolean' &&
      (this.phase === 'ready' || (this.phase === 'pitch' && this.elapsed < this.pitch.duration))) {
      this.buntAim = msg.held ? [...c.aim] : null
    } else if (msg.act === 'swing' && p === this.batter && this.phase === 'pitch' && !this.swung && !this.buntAim) {
      // The authority stamps the input between two 30 Hz ticks. Never
      // trust a timestamp or contact judgement sent by a remote batter.
      const subframe = Number.isFinite(sinceFrame) ? clamp(sinceFrame, 0, 1 / 30) : 0
      this.swing(c.aim, c.power, (this.elapsed + subframe) / this.duration)
    } else if (msg.act === 'relay' && this.phase === 'held' && this.holder === id) {
      this.relay()
    } else if (msg.act === 'throw' && this.phase === 'held' && this.holder === id &&
      Number.isInteger(msg.base) && msg.base >= 1 && msg.base <= 4) {
      this.throwTo(msg.base)
    }
  }

  // Pinch runners stay under the original player's control when their slot
  // comes up again. A packet cannot select another human's runner.
  controlledRunner(id) {
    const own = this.runners.find(r => r.id === id)
    if (own) return own
    return this.runners.filter(r => r.credit === id && this.byId.get(r.id).bot)
      .sort((a, b) => Number(b.stealing || b.armed) - Number(a.stealing || a.armed) ||
        Number(this.canSteal(b)) - Number(this.canSteal(a)) || a.start - b.start)[0]
  }

  canSteal(r) {
    return r.start > 0 && r.start < 4 && !this.runners.some(other => other.start === r.start + 1)
  }

  runInput(id, { act }) {
    const r = this.controlledRunner(id)
    if (!r) return
    if (this.phase === 'ready' || this.phase === 'pitch' || this.phase === 'pickoff') {
      if ((act === 'steal' || act === 'advance') && this.phase !== 'pickoff' && this.canSteal(r)) {
        r.returnAt = null
        r.diving = false
        if (r.stealing) r.target = r.start + 1
        else r.armed = true
      }
      if (act === 'retreat' || act === 'dive') {
        r.armed = false
        r.returnAt = this.time
        r.target = r.start
        if (act === 'dive' && (r.lead > 0 || r.progress > r.start)) r.diving = true
      }
      return
    }
    if (!this.play || this.play.time >= 19) return
    if (act === 'advance') r.target = Math.min(4, r.target + 1)
    if (act === 'retreat') {
      r.target = Math.max(this.forced(r) ? r.start + 1 : r.start, Math.floor(r.progress))
      if (r.target < r.progress) r.sliding = r.diving = false
    }
    if ((act === 'slide' || act === 'dive') && !r.diving && !r.sliding &&
      Math.abs(movingTo(r) - r.progress) < 7 / BASE_LENGTH && r.target !== r.progress && !Number.isInteger(r.progress)) {
      r.diving = act === 'dive'
      r.sliding = act === 'slide'
    }
  }

  step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return
    // Substeps keep even the fastest throws within the fielders' catch radius.
    while (dt > 1e-9 && this.phase !== 'over') {
      // Split the host tick at release, the plate and the receiving glove.
      // A 5 ms lead at the bag is still a lead inside the same broadcast tick.
      let boundary = Infinity
      if (this.phase === 'ready' || this.phase === 'throw' || this.phase === 'pickoff' || this.phase === 'foul') boundary = this.duration
      if (this.phase === 'pitch') boundary = this.duration * (this.elapsed < this.duration ? 1 : TAKE_LIMIT)
      const tick = this.phase === 'play' && this.ballPath.launch ? PHYSICS_STEP : 1 / 30
      const delta = Math.min(dt, tick, Math.max(1e-9, boundary - this.elapsed))
      dt -= delta
      this.time += delta
      this.elapsed += delta
      for (const f of this.defense) {
        const t = (this.time - f.jumpAt) / .72
        f.jump = t < 1 ? .85 * 4 * t * (1 - t) : 0
        // Landing and recovery continue through the catch close-up, even
        // when the out has already brought the live play to an end.
        if (f.lunge) {
          const age = this.time - f.diveAt
          if (age >= DIVE_TIME) f.lunge = null
          else f.lunge.progress = Math.min(1, age / .27, (DIVE_TIME - age) / .34)
        }
      }
      if (this.phase === 'result') {
        if (this.foul) this.sampleContact(this.foul, this.ballPath.duration + this.elapsed)
        if (this.elapsed >= this.duration) this.nextPlay()
        continue
      }
      if (this.phase === 'foul') {
        this.sampleContact(this.foul, this.elapsed)
        for (const r of this.runners) this.moveRunner(r, r.start, delta)
        if (this.elapsed >= this.duration) {
          if (this.bunted) this.strike('短打界外')
          else {
            this.strikes = Math.min(2, this.strikes + 1)
            this.finishPitch('界外球', false, true)
          }
        }
        continue
      }
      if (this.play) this.play.time += delta
      this.moveDefense(delta)
      if (this.phase === 'ready') {
        this.takeLeads(delta)
        if (this.phase !== 'ready') continue
        if (this.elapsed >= this.duration) {
          const pending = this.delivery
          if (pending) this.startPitch(pending.type, pending.aim, pending.power, pending.quick)
          else this.autoPitch()
        }
      } else if (this.phase === 'pitch') {
        this.takeLeads(delta)
        this.updatePitch()
        if (this.phase !== 'pitch') {
          const { type, speed, aim } = this.pitch
          this.pitchReview = { type, speed, aim: [...aim], atPlate: this.phase === 'result' }
        }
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
    const winding = this.phase === 'pitch' || this.duration - this.elapsed <= this.windup + 1e-9
    if (!this.checkedLead && this.runners.length && this.phase === 'ready' && this.duration - this.elapsed <= 1.2) {
      this.checkedLead = true
      // Only react to a visible long lead, before the pitcher commits.
      const long = this.runners.find(r => r.lead > 3.55)
      if (long && !winding && this.pitcher.bot) {
        const reaction = this.random()
        if (reaction < .24) return this.pickoff(long.start)
        // Shorten only the delivery. Preserve the same start of the motion
        // and leave the exact speed of a human catcher's sign untouched.
        if (reaction < .64 && this.catcher.bot && !this.pitchCall?.manual) {
          this.duration -= WINDUP - SLIDE_STEP
          this.windup = SLIDE_STEP
        }
      }
      if (this.batter.bot) {
        const candidate = this.runners.find(r => this.byId.get(r.credit).bot && r.start === 1 && this.canSteal(r))
        if (candidate && this.balls < 3 && this.random() < (this.strikes < 2 ? .23 : .1)) candidate.armed = true
      }
    }
    for (const r of this.runners) {
      let runningTime = dt
      if (r.armed && winding) {
        r.armed = false
        r.stealing = true
        const sinceWindup = this.phase === 'pitch' ? this.windup + this.elapsed : this.windup - (this.duration - this.elapsed)
        runningTime = clamp(sinceWindup, 0, dt)
        r.pushAt = this.time - runningTime
        this.stealReport = { from: r.start, lead: Math.round(r.lead * 10) / 10,
          delay: Math.round(Math.max(0, sinceWindup - dt) * 1000) }
        r.progress = r.start + r.lead / BASE_LENGTH
        r.lead = 0
        r.target = r.start + 1
      }
      if (r.stealing) {
        this.moveRunner(r, r.target, runningTime)
      } else {
        const returning = r.returnAt !== null || winding
        const step = returning ? -runnerSpeed(r) * BASE_LENGTH : r.armed ? 2.65 : 1.9
        r.lead = clamp(r.lead + step * dt, 0, r.armed || returning ? 4.35 : 3.3)
        if (!r.lead) r.diving = false
        placeRunner(r, r.start + r.lead / BASE_LENGTH)
      }
    }
  }

  pickoff(base) {
    if (!this.runners.some(r => r.start === base)) return
    // As on a batted ball, resolve the lead runner before the trailing ones.
    this.runners.sort((a, b) => b.start - a.start)
    for (const r of this.runners) {
      r.armed = false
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

  suggestPitch() {
    const last = this.lastPitch[this.pitcher.team]
    const side = last?.aim[0] > 0 ? -1 : 1
    const running = this.runners.some(r => r.start === 1 && this.canSteal(r))
    if (this.balls >= 3 || this.balls - this.strikes >= 2) {
      return { type: 'fast', aim: [side * .48, -.28], power: .7, reason: '搶好球' }
    }
    if (running && last?.type !== 'fast') {
      return { type: 'fast', aim: [side * .54, .72], power: .94, reason: '防盜壘' }
    }
    if (this.strikes === 2) {
      if (last?.type === 'change') return { type: 'slider', aim: [side * 1.08, -.73], power: .73, reason: '滑出外角' }
      return last?.type === 'curve'
        ? { type: 'fast', aim: [side * .67, 1.08], power: .95, reason: '高球引誘' }
        : { type: 'curve', aim: [side * .77, -1.06], power: .56, reason: '低球引誘' }
    }
    return last?.type === 'fast'
      ? { type: 'change', aim: [side * .74, -.76], power: .38, reason: '破壞節奏' }
      : { type: 'fast', aim: [side * .68, -.55], power: .8, reason: '攻邊角' }
  }

  autoPitch() {
    const call = this.pitchCall ?? this.suggestPitch()
    if (call.manual || !this.pitcher.bot) return this.startPitch(call.type, call.aim, call.power)
    const quick = this.windup === SLIDE_STEP
    if (quick && call.type === 'fast') {
      // A high strike shortens the catcher's exchange at the risk of
      // giving the batter a hittable fastball.
      const aim = [call.aim[0] + (this.random() - .5) * .42, .54 + this.random() * .36]
      return this.startPitch('fast', aim, call.power, true)
    }
    const beginner = !this.batter.bot && !this.startedBatting.has(this.batter.id)
    if (beginner) return this.startPitch('fast', [this.random() * .76 - .38, this.random() * .76 - .38], .36, quick)
    // Vary the sequence and command. Three-ball counts favour the zone.
    const power = clamp(call.power + (this.random() - .5) * .38, .2, 1)
    const mixup = this.random()
    const type = mixup < .7 ? call.type : pitchTypes[Math.min(3, Math.floor((mixup - .7) * 4 / .3))]
    const chase = this.strikes === 2 && this.balls < 3
    const spread = this.balls === 3 ? .68 : chase ? .56 : 1.02
    const aim = call.aim.map(n => clamp(n * (chase ? .88 : .3) + (this.random() * 2 - 1) * spread, -1.4, 1.4))
    this.startPitch(type, aim, power, quick)
  }

  startPitch(type, aim, power, quick = false) {
    this.delivery = null
    this.pitchReview = null
    const speed = pitchSpeed(type, power, quick)
    const duration = RELEASE_DISTANCE * 3.6 / (speed * .95)
    this.phaseFor('pitch', duration)
    this.startedBatting.add(this.batter.id)
    this.holder = null
    this.pitch = { type, quick, aim: [...aim], where: [0, 1.85], power, speed, duration, progress: 0 }
    this.lastPitch[this.pitcher.team] = { type, aim: [...aim] }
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
    // Give a solo fielder chances in their sector. The CPU can try to pull
    // or go the other way, but gets no control of a ball once it is hit.
    const live = this.defense.filter(p => !p.bot && p !== this.pitcher && p !== this.catcher)
    if (!live.length || this.random() >= .54) return
    const {pos} = live[Math.floor(this.random() * live.length)]
    const [x,y] = START[pos]
    const deep = OUTFIELD.has(pos)
    const plan = this.aiSwing
    plan.power = mix(plan.power, deep ? .75 : .33, .55)
    const angle = Math.atan2(x,y) - aim[0] * .24 + (1 - plan.power) * .27
    plan.at = mix(plan.at, SWING_POINT + angle * SWING_WINDOW, .82)
    plan.aim[1] = mix(plan.aim[1], clamp(aim[1] + (deep ? -.09 : .215), -1, 1), .69)
  }

  swing(aim, power, at = this.elapsed / this.duration) {
    this.swung = true
    this.batter.control.swing = { at, aim: [...aim], power }
  }

  updatePitch() {
    const pitch = this.pitch
    const t = this.elapsed / pitch.duration
    const {progress, where, ball} = pitchFlight(pitch, this.elapsed)
    pitch.progress = progress
    pitch.where = where
    this.ball = ball
    if (this.aiSwing && !this.swung && t >= this.aiSwing.at) this.swing(this.aiSwing.aim, this.aiSwing.power, this.aiSwing.at)
    if (this.buntAim && t >= 1) return this.resolveBunt()
    if (t < 1 || ((!this.batter.bot || this.aiSwing) && !this.swung && t < TAKE_LIMIT)) return
    const swing = this.batter.control.swing
    if (swing) {
      const miss = Math.hypot(swing.aim[0] - pitch.aim[0], swing.aim[1] - pitch.aim[1])
      const timing = (swing.at - SWING_POINT) / SWING_WINDOW
      const quality = 1 - Math.hypot(miss / (1.28 - swing.power * 0.6), timing)
      // Publish the judgement only once the pitch has actually been resolved.
      this.contactReport = {offset:Math.round((swing.at - SWING_POINT)*pitch.duration*1000), quality:Math.round(quality*100)}
      if (quality > 0.1) return this.contact(quality, swing.power, timing)
      if (quality > -0.14) return this.batted(glanceBall(pitch, swing.aim, swing.power, timing))
    }
    if (swing || pitch.aim.every(v => Math.abs(v) <= 1)) return this.strike(swing ? '揮棒落空' : '好球')
    if (++this.balls === 4) return this.walk()
    this.signal(4, 'ball')
    this.finishPitch('壞球')
  }

  strike(message) {
    const foul = message === '短打界外'
    if (!foul || this.strikes === 2) this.signal(4, this.strikes === 2 ? 'out' : 'strike')
    if (++this.strikes < 3) return this.finishPitch(message, false, foul)
    this.stats[this.batter.id].k++
    this.recordOut(this.catcher)
    this.finishPitch(this.bunted ? message + '・三振出局' : '三振出局', true, foul)
  }

  finishPitch(message, endAtBat = false, dead = false, atBat = true) {
    if (dead && !endAtBat) this.signal(4, 'foul')
    // A foul, a third out or an awarded base ends the attempted steal. An
    // ordinary called pitch leaves the ball live and preserves the count.
    if (dead || this.outs >= 3 || !this.runners.some(r => r.stealing && r.progress !== r.target)) {
      this.runners = this.runners.map(r => runner(r.id, r.start, r.credit))
      return this.result(message, endAtBat, atBat)
    }
    this.runners.sort((a, b) => b.start - a.start)
    const { aim, type } = this.pitch
    // High fastballs make the exchange easier than digging out a low curve.
    const transfer = .64 + Math.abs(aim[0]) * .085 - aim[1] * .12 + (type === 'fast' ? 0 : .06)
    this.play = {
      time: 0, air: false, dropped: false, outCount: 0, pending: [], assists: new Set(),
      caughtAt: this.time - (this.elapsed - this.duration),
      steal: { message, endAtBat, atBat }, transfer: transfer - Math.max(0, this.elapsed - this.duration),
    }
    this.possess(this.catcher)
    this.message = message + '・跑者盜壘！'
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
    if (quality <= -14) return this.strike('短打落空')
    if (quality <= 10) return this.batted(glanceBall(this.pitch, [x, y], 0, 0, true))
    this.batted(deadenBall(this.pitch, [x, y], quality / 100))
  }

  walk() {
    this.signal(4, 'ball')
    // Only runners forced off their bag advance on a walk.
    let moving = runner(this.batter.id, 1)
    for (let n = 1; n <= 3; n++) {
      const i = this.runners.findIndex(r => r.start === n)
      if (i === -1) {
        this.runners.push(moving)
        return this.finishPitch('四壞保送', true, false, false)
      }
      const prior = this.runners[i]
      this.runners[i] = moving
      moving = runner(prior.id, n + 1, prior.credit)
    }
    this.scoreRun(moving)
    this.result('滿壘保送・得 1 分', true, false)
  }

  contact(quality, power, timing) {
    const launch = strikeBall(this.pitch, this.batter.control.swing.aim, power, timing, quality)
    this.batted(launch)
  }

  startFoul(from, launch, path) {
    // Keep the original flight all the way through the call. Wait for a
    // clear hop outside the line, the ruling at the bag, or the stands.
    // Short rollers needn't come to a complete stop to show the deflection.
    let seen = path.seats?.t ?? path.fairPoint.t
    if (path.ground && !path.seats) {
      for (let t = path.ground.t; t < seen; t += 1 / 60) {
        const b = path.at(t)
        if (Math.abs(b.x) - b.y > .85) { seen = t; break }
      }
    }
    const duration = Math.max(.82, seen + .12)
    const to = path.at(seen)
    this.ball = from
    this.ballPath = { kind: 'foul', from, launch, to, duration, range: Math.hypot(to.x, to.y),
      wallAt: path.wall?.t ?? null, seatsAt: path.seats?.t ?? null }
    this.foul = { impacts: path.impacts, nextImpact: 0 }
    this.phaseFor('foul', duration)
    this.message = to.x < 0 ? '三壘側' : '一壘側'
    // No fielding, advances or stolen bases on this dead ball. Let a
    // runner who broke for the next bag turn back instead of teleporting.
    for (const r of this.runners) {
      r.progress = Math.max(r.progress, r.start + r.lead / BASE_LENGTH)
      r.lead = 0
      r.target = r.start
      r.stealing = r.armed = r.diving = r.sliding = false
      r.returnAt = null
    }
  }

  batted(launch) {
    const from = pitchFlight(this.pitch, this.pitch.duration).ball
    const path = trajectory(from, launch)
    const check = path.fairPoint
    Object.assign(this.contactReport, {
      exitSpeed: Math.round(launch.speed * 3.6), launchAngle: Math.round(launch.loft), distance: 0,
    })
    if (Math.abs(check.x) > check.y + 1e-9) return this.startFoul(from, launch, path)
    const first = path.wall && (!path.ground || path.wall.t < path.ground.t) ? path.wall : path.ground
    const fly = launch.loft >= 10 && !this.bunted
    const low = fly && launch.loft < 25
    // Fielders play the first reachable hop, including angles off the wall.
    // Backups attack the moving ball if the primary glove misses the play.
    let mark = first
    if (this.bunted) mark = path.end
    else if (!fly || first === path.wall && !path.homer) {
      mark = path.end
      for (let t = first.t; t < path.end.t; t += 1 / 30) {
        const b = path.at(t)
        if (b.z < 1.76 && this.defense.some(p => distance(p, b) <= Math.max(0, t - .21) * 6.7 + .9)) {
          mark = { ...b, t }
          break
        }
      }
    }
    const range = Math.hypot(mark.x, mark.y)
    this.startPlay({ range, flight: mark.t, fly, low, mark, launch })
    this.play.air = !this.bunted
    this.play.airUntil = first.t
    this.play.impacts = path.impacts
    this.play.nextImpact = this.play.readAt = 0
    this.play.homer = path.homer
    // A liner over a corner infielder needs an outfielder behind it.
    // The middle infielder stays free to cover the vacated bag.
    if (range > 35 && !OUTFIELD.has(this.play.fielder.pos) && !path.homer) {
      const behind = path.at(mark.t + .66)
      const support = this.defense.filter(p => p.bot && OUTFIELD.has(p.pos))
        .sort((a,b) => distance(a,behind) - distance(b,behind))[0]
      if (support) {
        this.play.backup = support
        this.play.support = behind
      }
    }
  }

  startPlay({ angle, range, flight, fly, low, mark, launch }) {
    this.landing = mark ? { x: mark.x, y: mark.y } : { x: Math.sin(angle) * range, y: Math.cos(angle) * range }
    const nearest = this.defense.slice().sort((a, b) =>
      distance(a, this.landing) - distance(b, this.landing))
    this.play = {
      time: 0, flight, range, dropped: false, air: fly, carryBase: null,
      fielder: nearest[0],
      backup: nearest.find(p => p.bot && p !== nearest[0]),
      outCount: 0, batterOut: false, pending: [], assists: new Set(),
    }
    this.holder = null
    // A simulation step can cross the plate by over a metre. Start the
    // batted ball at the actual contact point, never behind the batter.
    this.ball = pitchFlight(this.pitch, this.pitch.duration).ball
    const kind = this.bunted ? 'bunt' : fly ? 'fly' : 'ground'
    this.ballPath = { kind, from: this.ball, to: this.landing, duration: flight, range }
    if (launch) this.ballPath.launch = launch
    this.phaseFor('play', flight)
    this.message = this.bunted ? '短打滾地球' : low ? '平飛球' : fly ? '高飛球' : '滾地球'
    this.stealReport = null
    this.runners.push(runner(this.batter.id, 0))
    this.runners.sort((a, b) => b.start - a.start)
    for (const r of this.runners) {
      // A hit-and-run keeps its head start, without awarding a second advance.
      r.returnAt = null
      r.stealing = r.armed = false
      if (this.bunted || this.forced(r) || range >= 42) r.target = r.start + 1
    }
  }

  forced(r) {
    if (r.progress >= r.start + 1) return false
    for (let i = 0; i < r.start; i++) {
      if (!this.runners.some(other => other.start === i)) return false
    }
    return true
  }

  moveRunner(r, seek, dt) {
    const prev = r.progress
    const intended = Math.sign(seek - prev)
    // Brake over about a metre before planting and pushing off. Carrying
    // speed around a bag is fine; reversing a sprint takes a real step.
    if (intended && r.direction && intended !== r.direction) {
      r.pivotAt ??= this.time
      const brake = 1 - (this.time - r.pivotAt) / .26
      if (brake > 0) {
        const step = runnerSpeed(r) * brake * dt
        const limit = r.direction > 0 ? Math.ceil(prev) : Math.floor(prev)
        r.progress += clamp(limit - prev, -step, step)
        placeRunner(r)
        return
      }
      r.pushAt = this.time
    }
    r.pivotAt = null
    const speed = runnerSpeed(r) * (r.pushAt != null
      ? Math.min(1, (r.stealing ? .46 : .25) + (this.time - r.pushAt) * 3) : 1)
    if (r.returnAt === null || this.time >= r.returnAt) {
      r.progress += clamp(seek - r.progress, -speed * dt, speed * dt)
    }
    if (Math.abs(r.progress - r.target) < 1e-6) r.progress = r.target
    const direction = Math.sign(r.progress - prev)
    if (direction !== r.direction) {
      r.direction = direction
      r.turnedAt = this.time
    }
    if (Math.floor(r.progress) !== Math.floor(prev) || r.progress === r.target) r.sliding = r.diving = false
    placeRunner(r)
  }

  updateRunners(dt) {
    let ceiling = 4
    for (const r of this.runners) {
      // Runners take a lead on potential fly outs, then return on a catch.
      if (!this.play.air && !this.play.steal && this.phase === 'play' && r.target < 4 &&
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
      const seek = this.play.air && r.start && this.outs < 2
        ? Math.min(r.target, r.start + 0.45) : r.target
      const before = r.progress, sliding = r.sliding, diving = r.diving
      this.moveRunner(r, seek, dt)
      // Rounding first on a long fly is not a safe call. A catch or a
      // home run is still possible until the ball lands or hits the wall.
      if (!this.play.air && r.progress !== before && r.progress === r.target && r.target > 0 &&
          (!this.play.pickoff || r.start === this.play.pickoff)) {
        this.signal(r.target, 'safe', { ...r, sliding, diving })
      }
      if (this.play.pickoff) {
        r.lead = r.target === r.start && !this.play.dropped ? Math.max(0, r.progress - r.start) * BASE_LENGTH : 0
      }
      if (r.progress >= 4) this.play.pending.push(r)
    }
    this.runners = this.runners.filter(r => r.progress < 4)
  }

  reach(p, action, dx, dy) {
    if (action === 'jump') {
      p.jumpAt = this.time
      p.control.reachUntil = this.time + .72
    } else {
      const length = Math.hypot(dx, dy)
      p.diveAt = this.time
      p.lunge = { dx: length ? dx / length : 0, dy: length ? dy / length : -1, progress: 0 }
    }
  }

  readHop() {
    const play = this.play, p = play.fielder
    if (play.time < .22 || play.time < play.readAt || this.bunted ||
        !p.bot || p.pos === 'P' || p.pos === 'C' || this.time - p.jumpAt < .9 || this.time - p.diveAt < 1.12) return
    play.readAt = play.time + .065
    if (distance(p, this.ball) > 24) return
    // Don't leave the feet for a ball the normal running route can field.
    // Commit only on a passing hop or a liner with a short window above
    // the glove. A missed dive costs the same recovery time as a human's.
    const path = trajectory(this.ballPath.from, this.ballPath.launch)
    let option = null
    for (let i = 1; i <= 12; i++) {
      const t = i * .05
      const b = path.at(this.elapsed + t)
      const gap = distance(p, b)
      const reach = (play.time > play.flight ? FIELD_SPEED : 6.7) * t
      if (b.z < 2.05 && gap <= reach + 1.55) return
      if (option || t < .25 || t > .4) continue
      if (b.z > 2.12 && b.z < 3.22 && gap < reach + 1.85) option = { b, action: 'jump' }
      if (b.z < .73 && gap > reach + 1.68 && gap < traits.field * t + 2.55) option = { b, action: 'dive' }
    }
    if (option) this.reach(p, option.action, option.b.x - p.x, option.b.y - p.y)
  }

  reassignPursuit() {
    const play = this.play
    if (play.time < (play.reviewAt ?? 0)) return
    play.reviewAt = play.time + .12
    const ahead = liveBallAt(this.ballPath, this.elapsed + .32)
    const options = this.defense.filter(p => p.bot && !p.lunge)
      .sort((a,b) => distance(a,ahead) - distance(b,ahead))
    // Let a closer glove take over once a hop passes the first defender.
    // A margin keeps neighbours from exchanging roles on every tick.
    if (!options.length) return
    const gap = distance(play.fielder,ahead) - distance(options[0],ahead)
    if (gap > (play.fielder.bot ? 2.3 : 5)) play.fielder = options[0]
    const deep = Math.hypot(ahead.x,ahead.y) > 40
    play.backup = options.find(p => p !== play.fielder && (!deep || OUTFIELD.has(p.pos)))
  }

  moveDefense(dt) {
    const play = this.play
    const chasing = this.phase === 'play'
    const pursuit = chasing && (play.dropped || play.time > play.flight)
    if (pursuit && this.ballPath.launch && !this.bunted) this.reassignPursuit()
    const chaser = chasing ? play.fielder : null
    const away = chaser || (this.phase === 'held' ? this.byId.get(this.holder) : null)
    const target = pursuit ? this.ball : this.landing
    if (chasing && this.ballPath.launch) this.readHop()
    for (const p of this.defense) {
      const c = p.control
      p.glove = !!p.lunge || p.jump > 0 || Math.max(c.gloveUntil, c.reachUntil) > this.time
      if (p.lunge) {
        const t = this.time - p.diveAt
        if (this.holder !== p.id && !(this.phase === 'throw' && play.thrower === p.id && this.elapsed < this.ballPath.windup)) {
          // Slide to a stop without steering in midair or gaining a second
          // movement step from the stick. The last third is the get-up.
          const step = traits.field * dt * clamp((.59 - t) / .26, 0, 1)
          p.x = clamp(p.x + p.lunge.dx * step, -94, 94)
          p.y = clamp(p.y + p.lunge.dy * step, -8, 102)
        }
        continue
      }
      if (play?.chaseId && this.holder === p.id && p.bot) {
        const runner = this.runners.find(r => r.id === play.chaseId)
        if (runner && runner.progress !== runner.target) {
          moveTo(p, runner, FIELD_SPEED * dt)
          continue
        }
        play.chaseId = null
      }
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
        if (c.movingUntil > this.time && (play || (p !== this.pitcher && p !== this.catcher))) {
          p.x = clamp(p.x + c.vx * traits.field * dt, -94, 94)
          p.y = clamp(p.y + c.vy * traits.field * dt, -8, 102)
        }
        continue
      }
      if (!play) {
        const n = BASE_FOR[p.pos]
        if (n && this.runners.some(r => r.stealing ? r.target === n : this.phase === 'ready' && r.start === n)) {
          moveTo(p, bag(n), FIELD_SPEED * dt)
        }
        continue
      }
      if (this.holder === p.id) continue
      if (this.phase === 'throw' && p.id === play.thrower) {
        if (play.rundownId) {
          const trapped = this.runners.find(r => r.id === play.rundownId)
          if (trapped && distance(p, trapped) > 3.5) moveTo(p, trapped, FIELD_SPEED * dt)
        }
        continue
      }
      if (this.phase === 'held' && play.rundownId) {
        // The trailing glove stays on the line. The other fielder creeps
        // inward until the throw, instead of retreating to the bag.
        if (p.id === play.closeId) {
          const trapped = this.runners.find(r => r.id === play.rundownId)
          if (trapped) moveTo(p, trapped, 4 * dt)
          continue
        }
        if (p.id === play.thrower) continue
      }
      let goal = null
      if (p === chaser || (pursuit && p === play.backup)) {
        goal = target
      } else if (chasing && p === play.backup && play.support) {
        goal = play.support
      } else if (p === play.receiver && (this.phase === 'throw' || this.phase === 'pickoff')) {
        goal = this.ballPath.to
      } else if ((p.pos === 'SS' && (away?.pos === '2B' || away?.pos === '3B')) ||
                 (p.pos === 'P' && (away?.pos === '1B' || away?.pos === 'C'))) {
        const base = bag(BASE_FOR[away.pos])
        if (distance(away,base) > 1.6) goal = base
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

  sampleContact(play, elapsed) {
    this.ball = liveBallAt(this.ballPath, elapsed)
    const impact = play.impacts[play.nextImpact]
    if (impact && impact.t <= elapsed) {
      this.impact = { ...impact, at: this.time - (elapsed - impact.t) }
      play.nextImpact++
    }
    this.contactReport.distance = Math.max(this.contactReport.distance, Math.round(Math.hypot(this.ball.x, this.ball.y)))
  }

  trackBall() {
    const play = this.play
    const path = this.ballPath
    if (path.launch) {
      this.sampleContact(play, this.elapsed)
      if (play.homer && this.elapsed >= play.airUntil) return this.homer()
    } else {
      this.ball = liveBallAt(path, this.elapsed)
      if (play.air && path.range >= WALL && this.elapsed * path.range >= WALL * path.duration) return this.homer()
    }
    if (this.elapsed >= (play.airUntil ?? path.duration)) play.air = false
    if (play.dropped || (path.kind !== 'bunt' && this.elapsed >= path.duration)) {
      this.landing = { x: this.ball.x, y: this.ball.y }
    }
    if (this.elapsed < .28 || this.ball.z > 3.35) return
    const fielders = this.defense.filter(p => {
      if (play.dropped && p.id === play.thrower && this.elapsed < .6) return false
      if (p.lunge) {
        const { dx, dy, progress } = p.lunge
        const reach = { x: p.x + dx * progress, y: p.y + dy * progress }
        return this.ball.z < 2 - 1.15 * progress && distance(reach, this.ball) <= 2 + progress
      }
      const radius = p.glove ? traits.reach : p.bot ? 1.55 : 1.95
      return this.ball.z + .18 >= p.jump && this.ball.z < (p.glove ? 2.5 : 2.05) + p.jump &&
        distance(p, this.ball) <= radius
    })
    if (!fielders.length) return
    const f = fielders.sort((a, b) => distance(a, this.ball) - distance(b, this.ball))[0]
    if (play.air) {
      const official = [1, 2, 3, 4].sort((a, b) => distance(f, bag(a)) - distance(f, bag(b)))[0]
      this.signal(official, 'catch', null, f)
      this.recordOut(f)
      this.runners = this.runners.filter(r => r.start !== 0).map(r => runner(r.id, r.start, r.credit))
      return this.result(f.name + ' 接殺出局', true)
    }
    this.possess(f)
  }

  possess(f) {
    this.play.carryBase = null
    this.play.chaseId = null
    const readyAt = Math.max(this.time, f.diveAt + DIVE_TIME, f.jumpAt + .72)
    this.pickup = { ...this.ball, at: this.time, readyAt, id: f.id, from: this.phase }
    this.holder = f.id
    this.ball = { x: f.x, y: f.y, z: 1.15 }
    this.landing = null
    this.throwBase = null
    const exchange = this.play.rundownId ? .1 : this.bunted && this.phase === 'play' ? .45 : .2
    const recovery = readyAt - this.time
    this.phaseFor('held', f.bot ? Math.max(exchange, recovery) : this.play.transfer ? .9 : 1.45)
    this.message = f.name + ' 持球'
    this.checkPossession()
  }

  receiverAt(end, from) {
    return this.defense.filter(p => p !== from)
      .sort((a, b) => distance(a, end) - distance(b, end))[0]
  }

  relay(runner = null) {
    const from = this.byId.get(this.holder)
    // The manual cutoff goes to the nearest free middle infielder. For
    // autonomous returns also prefer a glove closer to the live runner.
    const cost = p => runner ? distance(p,runner) + .25 * distance(p,from) : distance(p,from)
    const receiver = this.defense.filter(p => p !== from &&
      (!runner || (p.bot && p.id !== this.play.thrower && distance(p,runner) + 5 < distance(from,runner))) &&
      (p.pos === '2B' || p.pos === 'SS' || runner && p.pos === 'P') &&
      ![1, 2, 3, 4].some(n => distance(p, bag(n)) <= BAG_REACH))
      .sort((a, b) => cost(a) - cost(b))[0]
    if (!receiver) {
      if (!runner) this.message = '沒有空檔的二游可中繼'
      return false
    }
    this.throwTo(null, receiver)
    return true
  }

  throwTo(base, relay = null, phase = 'throw', intercept = null) {
    const end = intercept || (relay ? { x: relay.x, y: relay.y } : bag(base))
    const from = this.byId.get(this.holder)
    const range = distance(from, end)
    const timing = throwTiming(from, range, this.elapsed, this.play.transfer)
    const recovery = Math.max(from.diveAt + DIVE_TIME, from.jumpAt + .72) - this.time
    if (recovery > 0) {
      timing.recovery = recovery
      timing.windup += recovery
      timing.duration += recovery
    }
    this.play.transfer = 0
    this.play.carryBase = null
    this.play.chaseId = null
    this.play.thrower = from.id
    this.play.watchRunner = null
    this.play.receiver = relay || this.receiverAt(end, from)
    this.ballPath = { kind: 'throw', from: this.ball, to: end, range, ...timing }
    this.holder = null
    this.throwBase = base
    this.phaseFor(phase, timing.duration)
    this.message = relay ? '傳給' + relay.name + (base ? ' 夾殺' : ' 中繼') :
      (phase === 'pickoff' ? '牽制' : '傳向') + BASE_NAMES[base]
  }

  trackThrow() {
    const { to, from, range, windup, drag } = this.ballPath
    const play = this.play
    // The catcher or outfielder can still pull the ball down during the
    // transfer. React to a visible turn, never just a queued keypress. Once
    // the arm comes forward the throw is irrevocable, including its target.
    const r = play.watchRunner
    if (r && this.elapsed < windup - .09 && (r.progress === r.target ||
        (r.direction === Math.sign(r.target - r.progress) && movingTo(r) !== this.throwBase))) {
      play.watchRunner = null
      return this.possess(this.byId.get(play.thrower))
    }
    this.ball = liveBallAt(this.ballPath, this.elapsed)
    if (this.elapsed < this.duration) return
    const f = this.throwBase ? this.receiverAt(to, this.byId.get(play.thrower)) : play.receiver
    if (distance(f, to) <= (f.glove ? 2 : 1.5)) {
      play.assists.add(play.thrower)
      if (play.steal && this.stealReport && play.thrower === this.catcher.id && this.throwBase === this.stealReport.from + 1) {
        this.stealReport.popTime = Math.round(100 * (this.time - play.caughtAt)) / 100
      }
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

  // Read the current base path, never the runner's queued destination. A
  // fielding decision can change until the ball leaves the glove.
  defensiveOption(f, r) {
    const force = this.forced(r)
    const n = force ? r.start + 1 : movingTo(r)
    if (n < 1 || n > 4) return null
    const end = bag(n)
    const d = distance(f, end)
    const remaining = Math.abs(n - r.progress)
    const eta = remaining / runnerSpeed(r)
    const { duration } = throwTiming(f, d, this.elapsed, this.play.transfer)
    const cover = this.receiverAt(end, f)
    const gap = distance(cover, end) - (cover.bot ? FIELD_SPEED * duration : 0)
    const covered = gap <= (cover.glove ? 2 : 1.45)
    const footwork = Math.max(0, gap - BAG_REACH) / FIELD_SPEED
    const carry = Math.max(0, d - BAG_REACH) / FIELD_SPEED
    let kind = 'throw', cost = duration + footwork, partner = null, intercept = null
    if (carry < cost || !covered || (BASE_FOR[f.pos] === n && d < 12 && carry < eta - .18)) {
      kind = 'carry'
      cost = carry
    }

    if (!force && f.bot) {
      const toRunner = distance(f, r)
      // A player guarding the lane can close for a real tag. If the runner
      // reverses, run them toward the other glove and throw only once they
      // commit. An immediate throw on every turn makes a rundown endless.
      const closing = d <= remaining * BASE_LENGTH + .25
      const onPath = Math.abs((end.x - r.x) * (f.y - r.y) - (end.y - r.y) * (f.x - r.x)) /
        Math.max(.001, remaining * BASE_LENGTH) < 2.4
      const stable = this.time - r.turnedAt > .16
      if (closing && onPath && d + toRunner <= remaining * BASE_LENGTH + 2.5) {
        kind = 'tag'
        cost = toRunner / (FIELD_SPEED + runnerSpeed(r) * BASE_LENGTH)
      } else if (!this.play.transfer && onPath && !closing && toRunner < BASE_LENGTH && !OUTFIELD.has(f.pos)) {
        const ahead = distance(r, end)
        partner = this.defense.filter(p => p.bot && p !== f && distance(p, end) < ahead &&
          distance(p, r) + distance(p, end) <= ahead + .22)
          .sort((a, b) => distance(a, r) - distance(b, r))[0]
        if (partner) {
          // Both fielders work down the line. Each exchange shortens the
          // next one, even if the runner turns the instant the ball leaves.
          const flight = throwTiming(f, distance(f, partner)).duration
          const room = distance(r, partner) / (runnerSpeed(r) * BASE_LENGTH) - flight
          if (room > .46 || !stable && room > .15) kind = 'tag'
          else if (room >= -.04) {
            kind = 'toss'
            cost = eta - room
            // Lead the receiving glove into the runner's path, with enough
            // time for the partner to get there even on a short flip.
            const step = Math.min(flight * FIELD_SPEED * .77, Math.max(0, room - .04) * traits.run)
            const t = step / Math.max(.001, distance(r, partner))
            intercept = { x: mix(partner.x, r.x, t), y: mix(partner.y, r.y, t) }
          } else partner = null
        } else if (!covered || !stable) kind = 'tag'
      } else if (!stable && eta - cost > .24) {
        return null
      }
    }

    const margin = eta - cost
    // A close steal is worth contesting. A long, clearly late return to
    // first only vacates the better play on the lead runner.
    if (margin < (this.play.transfer ? -.39 : -.04) && kind !== 'tag') return null
    const safe = margin >= .22
    let priority = (safe ? 5 : 0) + Math.min(1, margin) + n * .25
    if (this.outs === 2) priority += force ? 8 - cost : -cost
    else if (force) priority += 5
    else if (n === 4) priority += eta < 1 || (this.batting && this.inning === this.innings) ? 6 : 3.5
    if (kind === 'tag' && cost < .35) priority += 4
    return { kind, n, margin, priority, r, partner, intercept }
  }

  checkPossession() {
    const f = this.byId.get(this.holder)
    const play = this.play
    this.ball = { x: f.x, y: f.y, z: 1.15 }
    for (const r of this.runners.slice()) {
      const force = this.forced(r)
      const onBag = force && !f.jump && distance(f, bag(r.start + 1)) <= BAG_REACH
      const tag = !f.jump && r.progress % 1 !== 0 && distance(f, r) <= .85
      if (tag || onBag) {
        const base = onBag ? r.start + 1 : play.pickoff || Math.max(1, Math.round(r.progress))
        this.signal(base, 'out', r, f)
        this.runners.splice(this.runners.indexOf(r), 1)
        this.recordOut(f)
        if (play.steal && r.stealing) this.stats[r.credit].cs++
        if (r.start === 0) play.batterOut = true
        play.outCount++
        this.message = play.lastOut = onBag ? '封殺出局' : '觸殺出局'
        if (this.outs >= 3) {
          if (force) play.pending = []
          return this.finishPlay()
        }
      }
    }
    const active = this.runners.filter(r => r.progress !== r.target)
    if (!active.length) {
      play.chaseId = play.carryBase = play.rundownId = play.closeId = null
      // Allow a human to round the bag even if the defense has held the
      // ball for a while. Do not end the play on the very tick they arrive.
      play.settledAt ??= this.time
      const canRound = !play.pickoff && !play.steal && this.runners.some(r => !this.byId.get(r.id).bot)
      if (this.elapsed >= .32 && (!canRound || this.time - play.settledAt >= .6)) this.finishPlay()
      return
    }
    play.settledAt = null
    if (this.elapsed < this.duration) return
    if (!f.bot && f.control.movingUntil > this.time && (f.control.vx || f.control.vy)) return
    play.chaseId = play.carryBase = play.rundownId = play.closeId = null
    const viable = active.map(r => this.defensiveOption(f, r)).filter(Boolean)
      .sort((a, b) => b.priority - a.priority)
    if (!viable.length) {
      // If neither end of a distant rundown can be reached in time, get
      // the ball back to a free infielder. Keep both bags covered and avoid
      // needless relays for a routine single or a runner already sliding in.
      if (f.bot && !play.steal && !play.pickoff && this.elapsed >= .34) {
        const stranded = active.find(r => r.progress > 1 && Math.abs(movingTo(r) - r.progress) > .25)
        if (stranded) {
          if (distance(f,stranded) > BASE_LENGTH && this.relay(stranded)) return
          // When both ends are uncovered, close the distance rather than
          // waiting indefinitely for a teammate or another reversal.
          if (this.elapsed > .72) {
            play.chaseId = stranded.id
            this.message = f.name + ' 持球追觸'
          }
        }
      }
      return
    }
    // On a close play after a bunt, take the more certain out at first.
    const lead = viable[0]
    const first = this.bunted && lead.margin < .4 && viable.find(c => c.n === 1 && c.margin > lead.margin)
    const choice = first || lead
    if (choice.partner) play.rundownId = choice.r.id
    if (choice.kind === 'tag') {
      play.chaseId = choice.r.id
      play.closeId = choice.partner?.id
      this.message = f.name + ' 持球追觸'
    } else if (choice.kind === 'toss') {
      this.throwTo(choice.n, choice.partner, 'throw', choice.intercept)
    } else if (choice.kind === 'carry') {
      play.carryBase = choice.n
      this.message = f.name + ' 持球跑向' + BASE_NAMES[choice.n]
    } else {
      this.throwTo(choice.n)
      if (f.bot && this.ballPath.windup > 0) play.watchRunner = choice.r
    }
  }

  // Officials belong to the field, outside the batting order and roster.
  // Keep the latest decision at EACH bag so a double play shows both calls.
  signal(base, kind, r, f) {
    const call = { base, kind, at: this.time }
    if (f) Object.assign(call, { fielder: f.id, x: f.x, y: f.y })
    if (r) Object.assign(call, { runner: r.id, progress: r.progress, rx: r.x, ry: r.y,
      approach: r.direction, diving: r.diving, sliding: r.sliding })
    this.umpireCalls = this.umpireCalls.filter(c => c.base !== base)
    this.umpireCalls.push(call)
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
    this.signal(4, 'homer')
    const scoring = [...this.play.pending, ...this.runners]
    for (const r of scoring) this.scoreRun(r)
    this.runners = []
    this.stats[this.batter.id].h++
    this.result('全壘打！得 ' + scoring.length + ' 分', true)
  }

  finishPlay() {
    const { pending, batterOut, outCount, pickoff, dropped, steal } = this.play
    if (pickoff || steal) {
      for (const r of pending) {
        this.score[this.batting]++
        this.stats[r.credit].r++
      }
      const stolen = steal ? [...this.runners, ...pending].filter(r => r.stealing && r.target > r.start) : []
      if (!dropped) for (const r of stolen) this.stats[r.credit].sb++
      this.runners = this.runners.filter(r => r.target > 0 && r.target < 4)
        .map(r => runner(r.id, r.target, r.credit))
      if (steal) {
        const label = outCount ? '盜壘失敗' : dropped ? '暴傳' : stolen.length ? '盜壘成功' : '安全回壘'
        const text = steal.message + '・' + label + (pending.length ? '・得 ' + pending.length + ' 分' : '')
        return this.result(text, steal.endAtBat, steal.atBat)
      }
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
    this.fieldOut = this.play?.lastOut ?? null
    if (endAtBat && atBat) this.stats[this.batter.id].ab++
    this.endAtBat = endAtBat
    this.message = message
    this.log.unshift(this.inning + (this.batting ? '下' : '上') + '　' + this.batter.name + '　' + message)
    this.log.length = Math.min(this.log.length, 12)
    this.holder = this.throwBase = this.landing = this.play = null
    this.phaseFor('result', endAtBat || message.includes('盜壘') ? 1.85 : 0.95)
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
      this.pitchReview = null
      this.runners = []
      this.outs = 0
      if (this.batting === 1) this.inning++
      this.batting = 1 - this.batting
    }
    this.prepare()
  }

  // Public frames can be built once per tick. Add the sign and steal order
  // only for their recipients; neither belongs in an opponent's packet.
  viewFor(frame, id) {
    if (!id || this.phase === 'over' || this.phase === 'result' || this.phase === 'foul') return frame
    if (this.phase === 'ready' && this.pitchCall && (id === this.catcher.id || id === this.pitcher.id)) {
      return { ...frame, pitchCall: { ...this.pitchCall, aim: [...this.pitchCall.aim] } }
    }
    const r = this.controlledRunner(id)
    if (!r) return frame
    return { ...frame, runControl: { id: r.id, base: r.start, canSteal: this.canSteal(r), armed: r.armed } }
  }

  state(id) {
    const path = ['play', 'throw', 'pickoff', 'foul'].includes(this.phase) ||
      (this.foul && this.phase === 'result') ? this.ballPath : null
    const bases = emptyBases()
    for (const r of this.runners) {
      if (['ready', 'pitch', 'pickoff', 'foul'].includes(this.phase)) bases[r.start - 1] = r.id
      else if (Number.isInteger(r.progress) && r.progress > 0 && r.progress < 4) bases[r.progress - 1] = r.id
    }
    return this.viewFor({
      traits, contactReport: this.contactReport && {...this.contactReport},
      phase: this.phase, time: this.time, elapsed: this.elapsed, duration: this.duration,
      umpireCalls: this.umpireCalls.filter(c => this.time - c.at <= 1.5 +
        (this.phase === 'result' && (c.runner || c.kind === 'catch') ? this.elapsed : 0)).map(c => ({ ...c })),
      stealReport: this.stealReport && { ...this.stealReport },
      impact: this.impact && this.time - this.impact.at < .2 ? { ...this.impact } : null,
      pickup: this.pickup && this.time - this.pickup.readyAt < .38 ? { ...this.pickup } : null,
      receiver: this.phase === 'throw' || this.phase === 'pickoff' ? this.play.receiver?.id ?? null : null,
      windup: this.windup,
      winding: this.phase === 'ready' && this.duration - this.elapsed <= this.windup + 1e-9,
      inning: this.inning, innings: this.innings, batting: this.batting, score: [...this.score],
      outs: this.outs, balls: this.balls, strikes: this.strikes, bases,
      players: this.players.map(({ id, name, pos, team, bot, x, y, glove, jump, lunge }) =>
        ({ id, name, pos, team, bot, x, y, glove, jump, lunge: lunge && { ...lunge } })),
      batter: this.batter.id, pitcher: this.pitcher.id, catcher: this.catcher.id,
      stealPlay: !!this.play?.steal, fieldOut: this.fieldOut,
      bunting: !!this.buntAim, buntAim: this.buntAim && [...this.buntAim], bunted: this.bunted,
      runners: this.runners.map(({ id, x, y, progress, target, sliding, diving, lead, stealing }) =>
        ({ id, x, y, progress, target, sliding, diving, lead, stealing })),
      ball: { ...this.ball }, holder: this.holder,
      swingAim: this.swung && this.batter.control.swing ? [...this.batter.control.swing.aim] : null,
      ballPath: path && { ...path, from: { ...path.from }, to: { ...path.to }, ...(path.launch && { launch: { ...path.launch } }) },
      thrower: this.phase === 'throw' ? this.play.thrower : this.phase === 'pickoff' ? this.pitcher.id : null,
      carryBase: this.play?.carryBase ?? null,
      pitch: this.pitch && { ...this.pitch, aim: [...this.pitch.aim], where: [...this.pitch.where] },
      pitchReview: this.pitchReview && { ...this.pitchReview, aim: [...this.pitchReview.aim] },
      landing: this.landing && { x: this.landing.x, y: this.landing.y },
      throwBase: this.throwBase, swung: this.swung, message: this.message,
      log: [...this.log], stats: Object.fromEntries(this.players.map(p => [p.id, { ...this.stats[p.id] }])),
    }, id)
  }
}
