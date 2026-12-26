// The simulation uses seconds and metres. +y points from the plate to centre.
import { WALL, BASE_OFFSET, GRAVITY, PHYSICS_STEP, fieldHeight, deadenBall, glanceBall, strikeBall, trajectory, stayInside } from './physics.mjs?v=sport52'
export { fieldHeight }
import {ARM_SLOTS, handSign, isHand, releaseFor} from './delivery.mjs?v=sport52'
import {OUTFIELD, MARK, PEAK, STEPS, CHEST, CARRY, GETAWAY, QUICKEST, TURNING, barTime, pressBar, forceOf, coast, drift, hopped, footwork, aimZone, strainOf, judge, hurried, luckOf, landing, catchable} from './throwing.mjs?v=sport52'

import {computerBuild, effortOf, ratingsFor, spinFor} from './abilities.mjs?v=sport52'
import {BETA, ACTIVE_SEASON, GAME_LEVEL} from './economy.mjs?v=sport52'
import { cleanBuild, CLUBS, stanceOf, POSITIONS, battingOrder, teamTraits, emptyStats, lengthOf, inUniform } from './career.mjs?v=sport52'
import {INSIDE_LIMIT,METER_WINDUP,METER_QUICK,sweepOf,meterZone,createDrill,drillState,releaseAt,recordDrill} from './drills.mjs?v=sport52'
export const POS = POSITIONS
export const START = {
  P: [0, 18.44], C: [0, -2], '1B': [17, 22], '2B': [10, 32],
  '3B': [-17, 22], SS: [-10, 32], LF: [-40, 60], CF: [0, 74], RF: [40, 60],
}

const BAGS = [[0, 0], [BASE_OFFSET, BASE_OFFSET], [0, 2 * BASE_OFFSET], [-BASE_OFFSET, BASE_OFFSET], [0, 0]]
const BASE_NAMES = ['', '一壘', '二壘', '三壘', '本壘']
// Speed (km/h) of a full bar with an untrained arm, and the slowest one from the
// pitching machine. Break towards the pitcher's glove side, gravity fraction and
// when the break develops. Aim always identifies the centre of the ball at the
// plate.
export const PITCHES = Object.freeze({
  fast:   { name: '直球', low: 110, high: 130, bend: -.10, drop: .60, late: .02 },
  curve:  { name: '曲球', low: 88, high: 106, bend: .64, drop: 1.22, late: .06 },
  change: { name: '變速球', low: 90, high: 112, bend: -.39, drop: .94, late: .17 },
  slider: { name: '滑球', low: 99, high: 119, bend: .57, drop: .86, late: .37 },
  sinker: { name: '伸卡球', low: 105, high: 125, bend: -.57, drop: .87, late: .23 },
  split:  { name: '指叉球', low: 95, high: 115, bend: -.18, drop: 1.28, late: .58 },
})
const pitchTypes = Object.keys(PITCHES)
// What a pitch takes out of the arm.
const effortFor = (power, quick = false) => .55 + .78 * power ** 2 + (quick ? .09 : 0)
// An empty bar is four fifths of what the arm can do, a full one all of it.
export function pitchSpeed(type, power, quick = false, { heat = 1, tired = 0 } = {}) {
  return Math.round(PITCHES[type].high * heat * (.8 + .2 * clamp(power, 0, 1)) * (1 - .12 * tired)) - (quick ? 5 : 0)
}
// The machine of the batting drills knows no abilities. Every day's ten pitches
// are the same for everybody.
export function machineSpeed(type, power) {
  const { low, high } = PITCHES[type]
  return Math.round(low + (high - low) * clamp(power, 0, 1))
}
export function batRadius(power, vision=1) {
  return (1.28 - power * .6) * vision
}
// Auto-aim helps a batter who has found the pitch. It reaches a set distance
// at the plate: 12 cm on the usual swing, 8 cm on a full one, and a little
// further with a trained eye. Beyond that the bat goes where it was pointed.
export const lockRadius = (power, vision=1) => batRadius(power, vision) * .099
export const offTarget = (aim, goal) => Math.hypot((aim[0]-goal[0])*.30, (aim[1]-goal[1])*.42)
// What is left in the arm. Below three fifths it begins to tell: up to 12 % off
// the speed and a quarter off the movement.
export function pitchCondition(workload, { tank, heat }) {
  const left = Math.max(0, 1 - workload / tank)
  return { energy: Math.round(left * 100), tired: Math.round(1000 * Math.max(0, (.6 - left) / .6)) / 1000, heat }
}
export const pitchSpin = (spin, { tired = 0 } = {}) => spin * (1 - .25 * tired)
// The most a pitch leaves the path of one without spin, in metres.
export function strays({ type, spin, duration }) {
  const { bend, drop, late } = PITCHES[type]
  return Math.abs(spin) * (1 + .22 * late * late) * Math.hypot(.3 * bend, (drop - 1) * GRAVITY * duration ** 2 / 8)
}
// What that does to a hitter. Even on the right spot the bat meets it less
// squarely, and goes under a fastball that seems to rise.
const DULL = .25
const LIFT = .3
// The computer's hitters see less of a fast pitch, and of one that moves.
const RUSHED = .18
const FOOLED = .13
const BASE_LENGTH = Math.hypot(...BAGS[1])
const WINDUP = .7
const SLIDE_STEP = .51
// Leaving the feet has a price: seconds from the take-off of a dive until they
// stand again, and in the knees after a jump. A supple body is over it sooner.
const DIVE_TIME = 1.4
const LEAP = .72
const LANDING = .35
const downFor = f => DIVE_TIME * (f.ratings?.stiff ?? 1)
const landFor = f => (f.land ?? LANDING) * (f.ratings?.stiff ?? 1)
const upAt = f => Math.max(f.diveAt + downFor(f), f.jumpAt + LEAP + landFor(f))
// What a jump keeps of the run. Nobody steers in mid-air.
const ADRIFT = .35
// The catcher's mitt, in metres at the plate: how far from its middle a pitch
// still sticks, and how far off one can at least be knocked down. The ball is
// in it a moment after the plate. Online the last move needs longer than that.
export const MITT = .22
const SMOTHER = .45
const POP = .03
const STRAGGLER = .1
// A hitter who has just struck out has to see that the ball is loose.
const NOTICE = .36
// The catcher has lost sight of it: out of the squat, right round, and look
// for it. The computer's runs in shin guards from there, and not at full speed.
// At the padding they have to stop, dig it out and turn back to the diamond,
// which takes longer still for somebody who means to run with it.
const TURN = .75
const GEAR = .74
const DIG = .5
const REVERSE = .7
// Whoever threw it has to finish the delivery before covering the plate.
const FOLLOW = .5
const COVERING = 5.8
// An average player. What somebody can do is in their ratings.
const traits = Object.freeze({run:7.7,field:9.4,reach:3.5})
export const FIELD_SPEED = 8.4
// The same for a computer's fielder with legs of their own.
const legs = p => FIELD_SPEED * (p.ratings?.pace ?? 1)
// Abandoned plays still time out at 19 seconds. A putout late in a
// multi-runner play leaves the next runner time to go one base and back.
// Changing direction or exchanging throws cannot refresh this window.
const liveAfterOut = 2 * BASE_LENGTH / traits.run
const playExpired = play => play.time >= 19 && play.time - (play.lastOutAt ?? 0) >= liveAfterOut
const BAG_REACH = .32
// How long the computer looks up before it knows where to throw.
const EXCHANGE = .1
// From the crack of the bat to the hitter's first stride.
const TAKE_OFF = .28
const INFIELD_THROW_SPEED = 38.8
const THROW_DRAG_COEFF = .012
const THROW_ACCEL = .52
const BASE_FOR = { '1B': 1, '2B': 2, '3B': 3, C: 4 }
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const at = ([x, y], z = 0) => ({ x, y, z })
export const bag = n => at(BAGS[n])
const mix = (a, b, t) => a + (b - a) * t
const infieldThrowSpeed = (range, arm = 1) => (29 + 9.8 * clamp((range - 6) / 22, 0, 1)) * arm
// Everything about one throw except how true it is. `run` is the speed left
// from the catch, `held` how long ago that was.
function throwPlan(fielder, end, { held = 0, transfer = 0, plant = 0, quick = false, pivot = false, run = null } = {}) {
  const range = distance(fielder, end), dx = range ? (end.x - fielder.x) / range : 0, dy = range ? (end.y - fielder.y) / range : 1
  const speed = run ? Math.hypot(run.x, run.y) : 0, out = Math.hypot(fielder.x, fielder.y) || 1
  // Whoever has stopped looks where the ball came from.
  const facing = speed > 3 ? { x: run.x / speed, y: run.y / speed } : { x: -fielder.x / out, y: -fielder.y / out }
  const work = footwork({ pos: fielder.pos, range, dx, dy, vx: run?.x, vy: run?.y, held, transfer, plant, quick, pivot, air: fielder.jump,
    facing: transfer ? null : facing, left: fielder.throwHand === 'L' })
  // A supple body has its weight behind the ball sooner.
  if (!quick) for (const part of ['set', 'setup']) work[part] *= fielder.ratings?.hands ?? 1
  return { ...work, dx, dy, range, ...(work.brace && speed > 1e-4 && { momentumYaw: Math.atan2(run.x, -run.y) }) }
}
// A real arm action builds the speed and the air takes some of it back.
function throwFlight(fielder, range, { style, transfer = false }, force = 1) {
  const arm = (fielder.ratings?.arm || 1) * force, snap = style === 'snap'
  const speed = snap ? 38 * arm : transfer ? 34 * arm : style === 'toss' ? 21 * arm
    : OUTFIELD.has(fielder.pos) ? 28 * arm : infieldThrowSpeed(range, arm)
  const flight = Math.max(snap ? .07 : .09, (transfer ? .1 : 0) + range / speed), dragRate = THROW_DRAG_COEFF * speed
  return { flight, drag: Math.min(.26, dragRate * flight * .5), dragRate, accel: snap ? .42 : THROW_ACCEL,
    accelTau: clamp(flight * .018, .009, .02) }
}
// From taking the ball in hand to the bag, as a runner or a teammate sees it.
function throwTiming(fielder, end, given = {}) {
  const plan = throwPlan(fielder, end, given), windup = plan.set + plan.arm
  return windup + throwFlight(fielder, plan.range, { style: plan.style, transfer: given.transfer }).flight
}

function throwArrivalSpeed(path) {
  const { range, duration: total, windup = 0, drag = 0, dragRate = 0, accel = 0, accelTau = 0 } = path
  const flight = Math.max(.001, total - windup)
  if (!dragRate) return range / flight * (1 - drag)
  const k = dragRate
  if (!accel || !accelTau) {
    const alpha = k * flight
    return range * k * Math.exp(-alpha) / -Math.expm1(-alpha)
  }
  const m = k + 1 / accelTau
  const area = -Math.expm1(-k * flight) / k - accel * -Math.expm1(-m * flight) / m
  return (range / area) * (1 - accel * Math.exp(-flight / accelTau)) * Math.exp(-k * flight)
}
// What the abilities come to on the field, in the units people know. The page
// for training them shows these, so they come from the rules themselves.
const MIDDLE = { type: 'fast', speed: 140, aim: [0, 0], batHand: 'R' }
function longest(power) {
  const launch = strikeBall(MIDDLE, [0, 0], 1, 0, 1)
  launch.speed *= power
  // The fence stops some of them. Hit from further back, those come down in
  // front of it.
  return Math.max(...[0, -12].map(y => {
    const path = trajectory({ x: 0, y, z: .9 }, launch), end = path.homer ? path.end : path.ground ?? path.wall
    return end.y - y
  }))
}
export function figuresFor(ratings) {
  const set = STEPS + .1
  return {
    fastball: pitchSpeed('fast', 1, false, ratings),                    // km/h, a full bar
    carry: longest(ratings.power),                                      // m, a full swing
    throwing: 3.6 * INFIELD_THROW_SPEED * ratings.arm,                  // km/h, a full bar
    first: TAKE_OFF + BASE_LENGTH / ratings.run,                        // s from the bat to first
    chase: ratings.field,                                               // m/s
    leap: 100 * ratings.jump,                                           // cm
    reach: 100 * lockRadius(.45, ratings.vision),                       // cm, the usual swing
    onTarget: 200 * MARK * aimZone({ steady: ratings.steady, set, power: .75 }).good / (Math.max(QUICKEST, set) * (1 - PEAK)), // % of the bar
    getUp: DIVE_TIME * ratings.stiff,                                   // s after a dive
    pitches: ratings.tank / effortFor(1),                               // with everything they have
    green: 200 * meterZone({ control: ratings.control, power: .5 }).good, // % of the bar
  }
}
// 18.44 m from rubber to plate, less the pitcher's extension. Approximate
// drag by losing 10% of the release speed over the flight.
const mound=fieldHeight(...START.P)
const distanceFrom=slot=>START.P[1]-releaseFor(slot).extension
export const RELEASE_DISTANCE = distanceFrom('overhand')
export const SWING_POINT = .9
const SWING_WINDOW = .28
const TAKE_LIMIT = 1.18
export function pitchFlight(pitch, elapsed) {
  const progress = clamp(elapsed / pitch.duration, 0, 1)
  const travel = (progress - .05 * progress ** 2) / .95
  const { bend, drop, late } = PITCHES[pitch.type]
  const arch = 4 * progress * (1 - progress)
  const spin = arch * (1 + late * (2 * progress - 1)) * (pitch.spin ?? (pitch.type==='fast'?0:1))
  const direction=handSign(pitch.throwHand)
  // Older highlight frames did not record a throwing slot. Their pitch
  // starts at the historical centre and still reaches the same plate mark.
  const source=pitch.armSlot?releaseFor(pitch.armSlot):null
  // Out to the other side first, to arrive on the way to the glove side.
  const x = pitch.aim[0] * travel - direction * bend * spin
  const y = 1.85 * (1 - travel) + pitch.aim[1] * travel +
    (arch + (drop - 1) * spin) * GRAVITY * pitch.duration ** 2 / (8 * .42)
  const past = Math.min(1.65, Math.max(0, elapsed - pitch.duration) * pitch.speed / 3.6 * .9)
  return {
    progress, where: [x, y],
    ball: {
      x:x*.3+(source?source.x*direction*(1-travel):0),
      y:(source?START.P[1]-source.extension:RELEASE_DISTANCE)*(1-travel)-past,
      z:.95+y*.42+(source?source.height+mound-1.727:0)*(1-travel)-past*.09
    },
  }
}
// Where a pitch looks like coming over the plate, to whoever sees it now: on
// from here without any more movement. It settles on the real spot on the way,
// and never seems further out than a hitter would look.
const LOOKS = 1.7
export function seeming(pitch, elapsed) {
  const { bend, drop, late } = PITCHES[pitch.type], u = clamp(elapsed / pitch.duration, 0, 1)
  const arch = 4 * u * (1 - u), lean = 1 + late * (2 * u - 1)
  const to = (arch * lean + (1 - u) * (4 * (1 - 2 * u) * lean + 2 * late * arch)) * (pitch.spin ?? (pitch.type === 'fast' ? 0 : 1))
  return [-handSign(pitch.throwHand) * bend * to, (drop - 1) * to * GRAVITY * pitch.duration ** 2 / (8 * .42)]
    .map((off, i) => clamp(pitch.aim[i] + off, Math.min(-LOOKS, pitch.aim[i]), Math.max(LOOKS, pitch.aim[i])))
}
// Plate coordinates use half a strike zone as one unit (30 cm laterally).
// Inside is negative in batter coordinates. Only the battery may aim
// beyond the ordinary outer edge, and only on the occupied side.
export const BRUSH_LIMIT=-1.85
export const insidePitch=(x,batHand)=>x*handSign(batHand)<=BRUSH_LIMIT
export const limitAim=(x,batHand,outer=1.5)=>{
  const sign=handSign(batHand)
  return clamp(x*sign,INSIDE_LIMIT,outer)*sign
}
// Front edge of the protective pose in metres, sampled on the player mesh
// at the shin, knee, thigh, belt, tucked elbow, upper arm and helmet.
const bodyEdge=[[.31,.55],[.45,.53],[.55,.57],[.65,.67],[.75,.74],[.83,.69],
  [.95,.61],[1.10,.585],[1.25,.60],[1.38,.63],[1.50,.69],[1.59,.76]]
function touchesBatter(pitch,offered){
  const height=.95+.42*pitch.aim[1]
  const i=bodyEdge.findIndex(([z])=>z>=height)
  if(i<=0)return false
  const [z0,a]=bodyEdge[i-1],[z1,b]=bodyEdge[i]
  // A committed swing cannot also take a full evasive step. A pitch that
  // touches the hitter on an offer is dead, but still counts as a strike.
  const edge=offered?.68:mix(a,b,(height-z0)/(z1-z0))+pitch.withdraw
  return -.30*pitch.aim[0]*handSign(pitch.batHand)+.037>=edge
}

// A dead ball still has momentum. Share the deflection and its damped
// bounces between the simulation, the live renderer and direct replay seeks.
export function deflectedPitch(pitch,elapsed){
  const t=Math.max(0,elapsed),floor=.044
  const height=.95+.42*pitch.aim[1]-floor
  const down=.85,impact=Math.sqrt(down*down+2*GRAVITY*height)
  const fall=(impact-down)/GRAVITY
  let z=height-down*t-GRAVITY*t*t/2
  if(t>=fall){
    let dt=t-fall,up=impact*.34
    while(up>.12&&dt>=2*up/GRAVITY){dt-=2*up/GRAVITY;up*=.34}
    z=up>.12?up*dt-GRAVITY*dt*dt/2:0
  }
  const drift=-Math.expm1(-2.15*t)*(pitch.speed/130)
  return {x:pitch.aim[0]*.3+drift*.78*handSign(pitch.batHand),y:-drift*.57,z:floor+Math.max(0,z)}
}
// Height of a ball thrown to arrive at b after `total` seconds, against the air.
const arc = (a, b, k, total, t) => {
  const part = Math.expm1(-k * t) / Math.expm1(-k * total)
  return mix(a, b, part) + GRAVITY * total / k * (part - t / total)
}
// Both the rules and the renderer sample the same path, in phase-local time.
// Continue at the instantaneous rolling speed when crossing the fielding mark.
export function liveBallAt(path, elapsed, orient) {
  if (path.launch) return trajectory(path.from, path.launch).at(elapsed, orient)
  const { kind, from, to, duration: total, range, windup = 0, drag = 0, dragRate = 0, accel = 0, accelTau = 0, height = CHEST, skip = 0 } = path
  const time = Math.max(0, elapsed - windup)
  const duration = total - windup
  const t = Math.min(1, time / duration)
  const beyond = Math.max(0, time - duration)
  let travel = t
  let z
  if (kind === 'throw') {
    const flightTime = Math.min(duration, time)
    if (dragRate > 0) {
      const k = dragRate
      const expTotal = -Math.expm1(-k * duration)
      const expNow = -Math.expm1(-k * flightTime)
      const dragProgress = expTotal > 1e-9 ? expNow / expTotal : t
      if (accel > 0 && accelTau > 0) {
        const m = k + 1 / accelTau
        const areaTotal = expTotal / k - accel * -Math.expm1(-m * duration) / m
        const areaNow = expNow / k - accel * -Math.expm1(-m * flightTime) / m
        travel = areaTotal > 1e-9 ? areaNow / areaTotal : t
      } else {
        travel = dragProgress
      }
      z = arc(from.z, height, k, duration, flightTime)
    } else {
      travel += drag * t * (1 - t)
      z = mix(from.z, height, t) + .5 * GRAVITY * t * (1 - t) * duration ** 2
    }
    // Short of the glove it comes up off the dirt.
    if (skip && dragRate > 0) {
      const down = skip * duration, up = clamp((flightTime - down) / (duration - down), 0, 1)
      z = flightTime < down ? arc(from.z, .04, dragRate, down, flightTime) : mix(.04, height, up) + .3 * up * (1 - up)
    }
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
    const fall = kind === 'wild' ? .38 * Math.sqrt(Math.max(1, from.z / CHEST)) : .26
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
  if (state.message?.includes('高飛犧牲打')) return calls.findLast(c=>c.runner&&c.base===4)??null
  return calls.findLast(c => c.kind === 'catch' || (c.runner && c.kind === 'out')) ??
    calls.findLast(c => c.runner) ?? null
}

// Walk-ups for the players at the controls: seconds from the on-deck circle
// to the box (first and later trips) and from the dugout to a position.
export const ENTRANCE = { bat: 5.2, again: 2.5, field: 4.1 }
export const activeEntrance = g => g?.phase === 'ready' && g.entrance?.find(e => g.elapsed < e.to) || null

const emptyBases = () => [null, null, null]
const runner = (id, start, credit = id) => ({
  id, credit, start, progress: start, target: start, lead: 0, returnAt: null,
  armed: false, stealing: false, direction: 0, turnedAt: 0,
  sliding: false, diving: false, downAt: null, ...bag(start),
})

function placeRunner(r, progress = r.progress) {
  const i = Math.min(3, Math.floor(progress))
  r.x = mix(BAGS[i][0], BAGS[i+1][0], progress - i)
  r.y = mix(BAGS[i][1], BAGS[i+1][1], progress - i)
}
// Nothing came of the pitch. Whoever is off the bag trots back to it.
const TROT = 3.7
function atRest(r) {
  const next = { ...runner(r.id, r.start, r.credit), lead: r.lead }
  placeRunner(next, r.start + r.lead / BASE_LENGTH)
  return next
}

// Off the ground at a bag before they can run on. Back or off the field they
// may go at once.
const GET_UP = .45
const advancing = r => r.target > r.progress
const movingTo = r => advancing(r) ? Math.floor(r.progress) + 1 : Math.ceil(r.progress) - 1
// The defense sees the runner braking, not the key that was pressed.
// Stay on the original lane until the runner has actually turned.
const visibleBase = r => r.pivotAt == null || !r.direction ? movingTo(r)
  : r.direction > 0 ? Math.floor(r.progress) + 1 : Math.ceil(r.progress) - 1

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
  constructor(players = [], innings = 3, random = Math.random, options = {}) {
    this.random = random
    this.time = 0
    this.inning = 1
    this.innings = lengthOf(innings)
    this.matchId = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
    this.line = [[0],[null]]
    this.errors = [0,0]
    this.workload = [0,0]
    this.sequence = 0
    // A no-pitch award can change hitters without changing the pitch count.
    this.readyNumber = 0
    this.pitchHistory = []
    this.scouting = [[],[]]
    this.difficulty = GAME_LEVEL
    this.rankingSeason=ACTIVE_SEASON
    const clubs = options.clubs
    this.league = players.length === 1 && Array.isArray(clubs) && clubs.length===2 &&
      clubs[0]!==clubs[1] && clubs.every(n=>Number.isInteger(n) && CLUBS[n])
    this.clubs = this.league ? [...clubs] : [0,1]
    this.jersey = players.length===1 && Number.isInteger(options.number) && options.number>=1 && options.number<=99 ? options.number : 0
    this.solo = players.length === 1&&!options.multiplayer
    this.stance = this.solo ? stanceOf(options.stance) : null
    const build=this.solo?cleanBuild(options.pitches||options.skills||options.level?options:players[0].build):null
    const builds=new Map(players.map(p=>[p.id,build||cleanBuild(p.build)]))
    // The computer's players are as good as the people they play with, on
    // average, and the same on both sides.
    const people=[...builds.values()]
    const standard=people.length?Math.round(people.reduce((sum,b)=>sum+b.level,0)/people.length):cleanBuild(options).level
    const pitches=!BETA&&options.practice?.kind==='pitch'&&build?pitchTypes.filter(k=>build.pitches[k]):pitchTypes
    this.practice = this.solo&&!this.league ? createDrill(options.practice,players[0],pitches,random) : null
    if(this.practice){
      this.difficulty='standard'
      this.rankingSeason=null
    }
    this.autoAim=BETA&&!this.practice
    this.batting = 0
    this.score = [0, 0]
    this.outs = this.balls = this.strikes = 0
    this.runners = []
    this.log = []
    this.cursors = [0, 0]
    this.startedBatting = new Set()
    this.introduced = new Set()
    this.freshTurn = true
    this.entrance = null
    // Opt in, so a host without the avatar show keeps its original clock.
    this.setEntrances(options.entrances)
    this.lastPitch = [null, null]
    this.pitchReview = null
    this.players = [0, 1].flatMap(team => POS.map((pos, i) => {
      const human = players.find(p => p.team === team && p.pos === pos)
      const own=human?builds.get(human.id):computerBuild(pos,standard)
      const {level,skills,pitches}=!this.league?own:inUniform(own,this.clubs[team],team===players[0].team?options.facilities:null,
        !human&&own.level>=10?teamTraits[pos]:null)
      const ratings=ratingsFor(skills)
      // Auto-aim carries the bat the last bit of the way.
      if(!human||!this.autoAim)ratings.vision/=1.2
      // The computer swings for a hit, and strength changes less for it.
      if(!human)ratings.power**=ratings.power<1?.5:.2
      if(this.practice?.kind==='daily')ratings.power=ratings.vision=1
      // Loans only affect this match. A player's own levels stay untouched.
      const ranks={...own.pitches},spins={}
      for(const key of pitchTypes){
        if(BETA)ranks[key]||=1
        spins[key]=spinFor(key,pitches[key]||1)
      }
      return {
        ratings, team, pos, level, pitches:ranks, spins, activity:new Set(), bot: !human, id: human?.id ?? ('cpu-' + team + '-' + pos),
        name: human?.name ?? CLUBS[this.clubs[team]].players[i], glove: false, jump: 0, vx: 0, vy: 0,
        throwHand:'R',armSlot:'overhand',batHand:'R',
        control: controls(), ...at(START[pos]),
      }
    }))
    this.byId = new Map(this.players.map(p => [p.id, p]))
    this.stats = Object.fromEntries(this.players.map(p => [
      p.id, emptyStats(),
    ]))
    // Keep each batting slot intact on disconnect. The substitute inherits it.
    this.order = [0, 1].map(team => {
      const lineup = players.filter(p => p.team === team && this.byId.has(p.id))
      if (this.league) {
        const order=battingOrder(lineup[0]?.pos,options.lineup)
        return order.map(pos=>this.players.find(p=>p.team===team&&p.pos===pos).id)
      }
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
    if (activeEntrance(this)?.ids.includes(id)) this.skipEntrance()
    if (this.phase === 'pitch' && p === this.batter && !this.swung) this.planSwing()
    if (this.phase === 'held' && this.holder === id) this.duration = this.elapsed + 0.2
  }

  phaseFor(phase, duration) {
    this.phase = phase
    this.elapsed = 0
    this.duration = duration
  }

  // Show each player at the controls as they come on: a defender the first
  // time they take the field, the hitter on every new plate appearance.
  planEntrance() {
    const fresh = this.freshTurn
    this.freshTurn = false
    this.entrance = null
    if (!this.entrances || !fresh) return 0
    const acts = []
    let end = 0
    const add = (kind, ids, length) => {
      const again = ids.every(id => this.introduced.has(kind + id))
      ids.forEach(id => this.introduced.add(kind + id))
      acts.push({ kind, ids, again, from: end, to: end += length })
    }
    const defenders = this.defense.filter(p => !p.bot && !this.introduced.has('field' + p.id)).map(p => p.id)
    if (defenders.length) add('field', defenders, ENTRANCE.field)
    if (!this.batter.bot) {
      const again = this.introduced.has('bat' + this.batter.id)
      if (!again || this.entrances === 'all') add('bat', [this.batter.id], again ? ENTRANCE.again : ENTRANCE.bat)
    }
    if (acts.length) this.entrance = acts
    return end
  }

  skipEntrance() {
    const act = activeEntrance(this)
    if (!act) return false
    const cut = act.to - this.elapsed
    act.to = this.elapsed
    for (const next of this.entrance) if (next.from > act.from) { next.from -= cut; next.to -= cut }
    this.duration -= cut
    return true
  }

  // The setting can change during a solo match. Turning it off also ends an
  // introduction that is already running.
  setEntrances(mode) {
    this.entrances = !this.practice && ['all', 'first'].includes(mode) ? mode : null
    if (!this.entrances) while (this.skipEntrance());
  }

  // A saved match resumes between plays. Open with the same walk-up.
  resumeEntrance(mode) {
    this.setEntrances(mode)
    if (!this.entrances || this.phase !== 'ready' || this.balls || this.strikes) return
    this.freshTurn = true
    this.prepare()
  }

  prepare() {
    this.walkToken=this.matchId+'.'+(++this.readyNumber)
    this.walkFrom=null
    this.defense = this.players.filter(p => p.team !== this.batting)
    this.pitcher = this.defense.find(p => p.pos === 'P')
    this.catcher = this.defense.find(p => p.pos === 'C')
    this.availablePitches=pitchTypes.filter(type=>this.pitcher.pitches[type])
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
      p.jump = p.sink = 0
      p.jumpAt = p.diveAt = -9
      p.land = LANDING
      p.lunge = null
      p.vx = 0
      p.vy = 0
      p.momentum = null
      p.control.gloveUntil = p.control.reachUntil = p.control.movingUntil = 0
    }
    this.pitch = this.landing = this.throwBase = this.play = this.foul = this.ballPath = null
    this.delivery = this.releaseReport = this.homerTrot = null
    this.windup = WINDUP
    this.umpireCalls = []
    this.stealReport = this.pickup = this.impact = this.scorers = this.throwReport = null
    this.taken = this.missed = null
    this.condition = pitchCondition(this.workload[this.pitcher.team],this.pitcher.ratings)
    this.pitchCall = this.practice?.kind==='pitch'?this.practice.pattern[this.practice.attempts.length]:
      this.catcher.bot ? this.suggestPitch() : null
    this.checkedLead = false
    this.contactReport = null
    this.fieldOut = null
    this.swung = false
    this.swingStart = null
    this.buntAim = this.buntContact = null
    this.bunted = false
    this.holder = this.pitcher.id
    this.ball = at(START.P, 1.7)
    this.message = '準備投球'
    const opening = this.planEntrance()
    const warmup = this.startedBatting.has(this.batter.id) || opening ? 2.8 : 4
    const fastPlay = this.batter.bot && !this.runners.length
    if(this.practice)return this.phaseFor('ready',this.practice.kind==='pitch'?12:this.sequence?1.8:3.7)
    this.phaseFor('ready', opening + (!this.pitcher.bot ? 10 : !this.catcher.bot ? 7 : fastPlay ? 1.1 : warmup))
  }

  canIntentionallyWalk(p) {
    return !this.practice && !p.bot && this.phase==='ready' && !this.delivery && !activeEntrance(this) &&
      this.duration-this.elapsed>this.windup+1e-9 &&
      (p===this.pitcher || this.pitcher.bot && p===this.catcher)
  }

  input(id, msg, sinceFrame = 0) {
    const p = this.byId.get(id)
    if (!p || p.bot || !msg || this.phase === 'over' || this.phase === 'result' || this.phase === 'foul') return
    const act = activeEntrance(this)
    if (act) {
      // Nobody pitches, leads off or signals during the introduction. The
      // player on stage can cut it short.
      return msg.act === 'skip' && act.ids.includes(id) && this.skipEntrance()
    }
    // A choice belongs to this player and this setup only. Reject stale
    // network taps and never let a change retarget an in-flight pitch.
    if(msg.act==='switch'){
      if(this.phase!=='ready'||this.delivery||this.duration-this.elapsed<=this.windup+1e-9||
        msg.turn!==this.readyNumber)return
      const {throwHand,armSlot,batHand}=p
      if(p===this.pitcher){
        if(isHand(msg.throwHand))p.throwHand=msg.throwHand
        if(typeof msg.armSlot==='string'&&Object.hasOwn(ARM_SLOTS,msg.armSlot))p.armSlot=msg.armSlot
      }else if(p===this.batter&&isHand(msg.batHand)){
        p.batHand=msg.batHand
        // Preserve the chosen target unless it is now outside the
        // permitted range. The new box can be on either side of home.
        if(this.pitchCall?.manual)this.pitchCall.aim[0]=limitAim(this.pitchCall.aim[0],p.batHand)
        for(const {control} of [this.pitcher,this.catcher])control.aim[0]=limitAim(control.aim[0],p.batHand)
      }
      // A solo game can persist a new preference before the next pitch.
      return p.throwHand!==throwHand||p.armSlot!==armSlot||p.batHand!==batHand
    }
    if(msg.act==='intentionalWalk'){
      // Recheck on the authority. A delayed confirmation must never apply
      // to a new pitch, even with a one-player batting order.
      if(msg.walkToken!==this.walkToken||!this.canIntentionallyWalk(p))return
      this.buntAim=this.pitchReview=this.pitchCall=null
      return this.walk('ibb')
    }
    // The authority stamps presses between two ticks of its clock.
    const subframe = Number.isFinite(sinceFrame) ? clamp(sinceFrame, 0, 1 / 30) : 0
    const c = p.control
    const battery=p===this.pitcher||p===this.catcher
    if(battery&&(msg.act==='call'||msg.act==='pitch')&&msg.pitchType!=null&&!this.availablePitches.includes(msg.pitchType))return
    if (Array.isArray(msg.aim) && msg.aim.length === 2 && msg.aim.every(Number.isFinite)) {
      c.aim = msg.aim.map((n,i) => battery&&!this.practice&&i===0?
        limitAim(n,this.batter.batHand):clamp(n,-1.5,1.5))
    }
    if (Number.isFinite(msg.power)) c.power = clamp(msg.power, 0, 1)
    if (battery&&this.availablePitches.includes(msg.pitchType)) c.pitchType = msg.pitchType
    if (Array.isArray(msg.move) && msg.move.length === 2 && msg.move.every(Number.isFinite)) {
      const length = Math.max(1, Math.hypot(...msg.move))
      c.vx = msg.move[0] / length
      c.vy = msg.move[1] / length
      c.movingUntil = this.time + 0.35
      if(this.play&&p.team!==this.batting&&(c.vx||c.vy))p.activity.add(this.inning)
    }
    if (typeof msg.glove === 'boolean') c.gloveUntil = msg.glove ? this.time + 0.35 : 0
    if (msg.act === 'catch') {
      c.reachUntil = this.time + 0.45
      if(this.play&&p.team!==this.batting)p.activity.add(this.inning)
    }
    if (this.phase === 'throw' && this.play.thrower === id && this.elapsed < this.ballPath.windup) {
      const path = this.ballPath
      if (!path.meter || path.pressed != null) return
      if (msg.act === 'hold') return this.keepBall()
      // The same bag again is a press on the bar. Another one is a change of mind.
      if (msg.act === 'throw' && msg.base !== this.throwBase) {
        if (Number.isInteger(msg.base) && msg.base >= 1 && msg.base <= 4) this.keepBall(msg.base)
        return
      }
      if (msg.act !== 'throw' && msg.act !== 'release') return
      // They can wind up for it while getting to their feet, but not throw yet.
      if (pressBar(path, barTime(this.elapsed + subframe, msg.t), (path.recovery || 0) + .07) === 'release') this.letGo()
      return
    }
    if ((msg.act === 'jump' || msg.act === 'dive') && p.team !== this.batting &&
      p.id !== this.holder && this.time >= upAt(p) + .1 &&
      (this.play || (p !== this.pitcher && p !== this.catcher))) {
      const target = this.play && this.ballPath && this.phase !== 'held'
        ? liveBallAt(this.ballPath, this.elapsed + .32) : this.ball
      const moving = c.movingUntil > this.time && (c.vx || c.vy)
      if(this.play)p.activity.add(this.inning)
      this.reach(p, msg.act, moving ? c.vx : target.x - p.x, moving ? c.vy : target.y - p.y)
      return
    }
    if (p.team === this.batting && ['steal', 'retreat', 'advance', 'dive', 'slide'].includes(msg.act)) {
      if(this.controlledRunner(id))p.activity.add(this.inning)
      return this.runInput(id, msg)
    }
    if(this.phase==='ready'&&p===this.pitcher&&msg.act==='release'&&this.delivery?.meter){
      pressBar(this.delivery,barTime(this.elapsed+subframe-this.delivery.from,msg.t))
      return
    }
    const ready = this.phase === 'ready' && !this.delivery && this.duration - this.elapsed > this.windup
    if (msg.act === 'pickoff' && p === this.pitcher && ready) return this.pickoff(msg.base)
    if (msg.act === 'call' && p === this.catcher && ready) {
      if (!pitchTypes.includes(msg.pitchType) || !Array.isArray(msg.aim) ||
          msg.aim.length !== 2 || !msg.aim.every(Number.isFinite)) return
      p.activity.add(this.inning)
      // Which pitch, and where. How hard is up to the pitcher.
      this.pitchCall = { type: c.pitchType, aim: [...c.aim], manual: true }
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
      p.activity.add(this.inning)
      this.delivery = { type: c.pitchType, aim: [...c.aim], power: c.power, quick }
      if(this.practice?.kind==='pitch'||msg.meter===true){
        // The bar starts with this press. How hard it will be is the next one.
        Object.assign(this.delivery,{meter:true,from:this.elapsed+subframe,sweep:sweepOf(quick,this.condition.energy),power:null,pressed:null})
      }
      this.windup = this.delivery.meter ? (quick ? METER_QUICK : METER_WINDUP) : (quick ? SLIDE_STEP : WINDUP)
      this.duration = this.elapsed + this.windup
    } else if (msg.act === 'bunt' && p === this.batter && !this.swung && typeof msg.held === 'boolean' &&
      (this.phase === 'ready' || (this.phase === 'pitch' && this.elapsed < this.pitch.duration))) {
      if(msg.held)p.activity.add(this.inning)
      this.buntAim = msg.held ? [...c.aim] : null
    } else if (msg.act === 'swing' && p === this.batter && this.phase === 'pitch' && !this.swung && !this.buntAim && !this.taken) {
      // Never trust a timestamp or contact judgement sent by a remote batter.
      p.activity.add(this.inning)
      const now = this.elapsed + subframe, helped = this.autoAim && !p.bot && !this.pitch.withdraw
      // A batter in a room sees the mark a little later than it is here. Whether
      // their ring had caught it goes by their own picture, the timing does not.
      const found = helped && offTarget(c.aim, seeming(this.pitch, barTime(now, msg.t))) <= lockRadius(c.power, p.ratings.vision)
      this.swing(found ? seeming(this.pitch, now) : c.aim, c.power, now / this.duration, helped && !found)
    } else if (msg.act === 'relay' && this.phase === 'held' && this.holder === id) {
      p.activity.add(this.inning)
      this.relay()
    } else if (msg.act === 'throw' && this.phase === 'held' && this.holder === id &&
      Number.isInteger(msg.base) && msg.base >= 1 && msg.base <= 4) {
      p.activity.add(this.inning)
      const end = bag(msg.base), gap = distance(p, end), cover = Math.max(0, distance(this.receiverAt(end, p), end) - BAG_REACH)
      // Close to a bag that nobody can cover in time: go and tread on it.
      if (gap > BAG_REACH && cover && gap < Math.min(11, Math.max(cover, legs(p) * throwTiming(p, end, this.readyToThrow(p))))) {
        this.play.carryBase = msg.base
        p.momentum = null
        this.message = p.name + ' 踩' + BASE_NAMES[msg.base]
        return
      }
      this.throwTo(msg.base, null, 'throw', null, msg.meter === true)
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

  runnerSpeed(r) {
    const rating=this.byId.get(r.credit??r.id)?.ratings.run ?? traits.run
    // The first segment includes getting out of the box. A runner who
    // carries momentum around the bag reaches full stride on the next leg.
    const stride=this.play?.launched&&r.progress>=r.start+1&&r.direction!==-1&&r.target>r.start?1.078:1
    return rating * stride / BASE_LENGTH * (r.diving ? 1.3 : r.sliding ? 1.23 : 1)
  }

  // Seconds until somebody who slid in is on their feet for the next bag.
  risingFor(r) {
    return r.downAt == null || !advancing(r) ? 0 : Math.max(0, r.downAt + GET_UP - this.time)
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
    if (!this.play || playExpired(this.play)) return
    // On the ground there is no going any further than the bag ahead.
    if (act === 'advance' && (r.sliding || r.diving)) return
    if(this.play.air && r.start>0 && this.outs<2 && (act==='advance'||act==='retreat')) {
      // An early advance queues the break after the catch, not two bases.
      r.tagOrder = act === 'advance'
      // The tag-up order decides whether to break on a catch. Keep the
      // forced destination reserved on a drop, or a runner holding first
      // sends the batter back to home when we space out the runners.
      r.target = r.tagOrder || this.forced(r) ? r.start + 1 : r.start
      return
    }
    if (act === 'advance') {
      r.target = Math.min(4, r.target + 1)
      // Told to go while still reading a ball that got by the catcher.
      if (this.play.loose && r.start) r.returnAt = null
    }
    if (act === 'retreat') {
      r.target = Math.max(this.forced(r) ? r.start + 1 : r.start, Math.floor(r.progress))
      if (r.target < r.progress) r.sliding = r.diving = false
    }
    if ((act === 'slide' || act === 'dive') && !r.diving && !r.sliding &&
      Math.abs(movingTo(r) - r.progress) < 7 / BASE_LENGTH && r.target !== r.progress && !Number.isInteger(r.progress)) {
      r.diving = act === 'dive'
      r.sliding = act === 'slide'
      if (advancing(r)) r.target = movingTo(r)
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
      if (this.phase === 'pitch') boundary = this.elapsed < this.duration ? this.duration : Math.max(this.duration * TAKE_LIMIT, this.duration + STRAGGLER)
      const tick = this.phase === 'play' && this.ballPath.launch ? PHYSICS_STEP : 1 / 30
      const delta = Math.min(dt, tick, Math.max(1e-9, boundary - this.elapsed))
      dt -= delta
      this.time += delta
      this.elapsed += delta
      // A 30 Hz frame landing exactly on release can be a few ulps
      // short of the boundary. Do not make the next frame pitch twice.
      if(this.elapsed<boundary&&boundary-this.elapsed<1e-9)this.elapsed=boundary
      for (const f of this.defense) {
        const t = (this.time - f.jumpAt) / LEAP
        f.jump = t < 1 ? f.ratings.jump * 4 * t * (1 - t) : 0
        f.sink = t < 1 ? 0 : Math.max(0, 1 - (t - 1) * LEAP / landFor(f))
        // Landing and recovery continue through the catch close-up, even
        // when the out has already brought the live play to an end.
        if (f.lunge) {
          const age = this.time - f.diveAt, down = f.lunge.down
          if (age >= down) f.lunge = null
          else {
            f.lunge.progress = Math.min(1, age / .27, (down - age) / .34)
            // The picture needs to tell the way down from the way up.
            f.lunge.age = Math.round(age * 1e4) / 1e4
            if (this.phase === 'result') this.slideOut(f, delta)
          }
        }
      }
      if (this.phase === 'result') {
        if (this.pitch?.bodyHit) this.ball=deflectedPitch(this.pitch,this.elapsed)
        if (this.pitch?.loose) this.ball = liveBallAt(this.pitch.loose, this.elapsed)
        for (const r of this.runners) if (r.lead) {
          r.lead = Math.max(0, r.lead - TROT * delta)
          placeRunner(r, r.start + r.lead / BASE_LENGTH)
        }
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
      if (activeEntrance(this)) continue
      if (this.play) this.play.time += delta
      if(this.practice&&this.phase==='play'){
        this.sampleContact(this.play,this.elapsed)
        if(this.elapsed>=this.duration){
          this.contactReport.distance=this.play.carry
          if(this.play.homer)this.homer()
          else this.result(this.play.carry+' 公尺',true)
        }
        continue
      }
      this.moveDefense(delta)
      if (this.phase === 'ready') {
        this.takeLeads(delta)
        if (this.phase !== 'ready') continue
        if (this.elapsed >= this.duration) {
          const pending = this.delivery
          if(pending?.meter){
            const leftBox=this.batter.batHand==='L'
            const {aim,...report}=releaseAt(pending,this.command(),
              this.practice||leftBox?-1.5:INSIDE_LIMIT,!this.practice&&leftBox?-INSIDE_LIMIT:1.5)
            if(!this.solo)report.boost=Math.min(0,report.boost)
            this.releaseReport=report
            this.startPitch(pending.type,aim,report.power,pending.quick,pending.aim)
          }else if (pending) this.startPitch(pending.type, pending.aim, pending.power, pending.quick)
          else this.autoPitch()
        }
      } else if (this.phase === 'pitch') {
        this.takeLeads(delta)
        this.updatePitch()
        if (this.phase !== 'pitch') {
          const { type, speed, aim } = this.pitch
          this.pitchReview = { type, speed, ...(this.pitch.rank>1?{rank:this.pitch.rank}:{}), aim: [...aim], atPlate: this.phase === 'result' }
        }
      } else {
        this.updateRunners(delta)
        if (this.phase === 'play') this.trackBall()
        else if (this.phase === 'throw' || this.phase === 'pickoff') this.trackThrow()
        else if (this.phase === 'held') this.checkPossession()
        // If everyone abandons a loose ball, allow runners to complete
        // their current advances before committing the play.
        if (this.play && playExpired(this.play) && this.runners.every(r => r.progress === r.target)) this.finishPlay()
      }
    }
  }

  // A runner can judge the score, their own lead and the catcher's arm.
  // The hidden pitch selection and intended release are not available here.
  stealChance(r) {
    if(!this.batter.bot||!this.byId.get(r.credit)?.bot||!this.canSteal(r)||
      r.start===3||this.balls===3||r.returnAt!==null||r.lead<1.9)return 0
    const margin=this.score[this.batting]-this.score[1-this.batting]
    const late=this.inning>=this.innings-1
    if(Math.abs(margin)>=4||late&&(margin<=-2||margin>=3))return 0
    // At third, a single out gives the offence a sacrifice-fly opportunity.
    // Never gamble away the last out just to move from second to third.
    if(r.start===2&&(this.outs!==1||margin< -1||this.strikes===2))return 0
    const stride=this.runnerSpeed(r)*BASE_LENGTH/traits.run
    const arm=this.catcher.ratings.arm
    const opportunity=r.start===2?.05:this.strikes===2?.065:.142
    const urgency=late&&Math.abs(margin)<=1?1.26:Math.abs(margin)>1?.68:1
    return clamp(opportunity*urgency*(r.lead/3.3)*(stride/arm)**3,0,.38)
  }

  takeLeads(dt) {
    // Runners go when the front leg does. A pitcher with a bar to run takes
    // longer over it all, and that is no head start for anybody.
    const lift = Math.min(this.windup, (this.delivery ?? this.pitch)?.quick ? SLIDE_STEP : WINDUP)
    const winding = this.phase === 'pitch' || this.duration - this.elapsed <= lift + 1e-9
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
        for(const r of this.runners){
          const chance=this.stealChance(r)
          if(chance&&this.random()<chance){r.armed=true;break}
        }
      }
    }
    for (const r of this.runners) {
      let runningTime = dt
      if (r.armed && winding) {
        r.armed = false
        r.stealing = true
        const sinceLift = this.phase === 'pitch' ? lift + this.elapsed : lift - (this.duration - this.elapsed)
        runningTime = clamp(sinceLift, 0, dt)
        r.pushAt = this.time - runningTime
        this.stealReport = { from: r.start, lead: Math.round(r.lead * 10) / 10,
          delay: Math.round(Math.max(0, sinceLift - dt) * 1000) }
        r.progress = r.start + r.lead / BASE_LENGTH
        r.lead = 0
        r.target = r.start + 1
      }
      if (r.stealing) {
        this.moveRunner(r, r.target, runningTime)
      } else {
        // On third they stay off the bag with the pitch. Home is a long way when
        // the ball gets by the catcher, and nobody throws behind them.
        const returning = r.returnAt !== null || winding && r.start !== 3
        const step = returning ? -this.runnerSpeed(r) * BASE_LENGTH : r.armed ? 2.65 : 1.9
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

  // What the pitcher brings to the bar of this pitch.
  command() {
    return {control:this.pitcher.ratings.control}
  }

  // How hard the computer throws a pitch somebody else has called.
  effortFor(type) {
    return clamp((type==='fast'?.8:.64)+(this.strikes===2?.1:0)-(this.balls===3?.12:0)+(this.random()-.5)*.3,.25,1)
  }

  suggestPitch() {
    const call=this.planPitch()
    if(this.availablePitches.includes(call.type))return call
    const breaking=this.availablePitches.slice(1)
    if(breaking.length){
      const other=breaking.filter(type=>type!==this.lastPitch[this.pitcher.team]?.type)
      const options=other.length?other:breaking
      const type=options[this.sequence%options.length]
      return {...call,type,reason:this.strikes===2?'邊角誘打':'改變球路'}
    }
    // A new battery can still disrupt timing and change eye level.
    const high=(this.sequence+this.outs)%3===1
    return {type:'fast',aim:[call.aim[0],high?.79:call.aim[1]],power:high?.94:.35,reason:high?'高球壓制':'直球變速'}
  }

  planPitch() {
    const last = this.lastPitch[this.pitcher.team]
    const side = last?.aim[0] > 0 ? -1 : 1
    const seen=this.scouting[this.pitcher.team]
    const recent=seen.slice(-5)
    if (this.balls<3 && recent.length>=3) {
      const chasing = recent.filter(p=>p.swung && p.aim[1]<-.62).length
      const pulled = recent.filter(p=>p.type==='fast'&&p.quality>46).length
      if (this.strikes===2 && chasing>=2 && last.type!=='split') {
        return {type:'split',aim:[side*.38,-1.08],power:.72,reason:'低球誘打'}
      }
      if ((pulled>=2||this.runners.some(r=>r.start===1)&&this.outs<2&&this.strikes===1) && last.type!=='sinker') {
        return {type:'sinker',aim:[side*.69,-.78],power:.69,reason:pulled>=2?'避開直球':'製造滾地球'}
      }
      if(this.strikes===2&&recent.filter(p=>p.type==='curve').length>=2) {
        return {type:'split',aim:[side*.52,-.97],power:.84,reason:'變速搶三振'}
      }
    }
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
    if(this.practice){
      const call=this.practice.pattern[this.sequence%this.practice.pattern.length]
      if(this.practice.kind==='pitch')this.releaseReport={offset:null,perfect:false,boost:0}
      return this.startPitch(call.type,call.aim,call.power)
    }
    const call = this.pitchCall ?? this.suggestPitch()
    if (call.manual || !this.pitcher.bot) return this.startPitch(call.type, call.aim, call.power ?? this.effortFor(call.type))
    const quick = this.windup === SLIDE_STEP
    if(!quick&&this.autoAim&&!this.batter.bot&&!this.startedBatting.has(this.batter.id))
      return this.startPitch('fast',[this.random()*.76-.38,this.random()*.76-.38],.36,quick)
    if (quick && call.type === 'fast') {
      // A high strike shortens the catcher's exchange at the risk of
      // giving the batter a hittable fastball.
      const aim = [call.aim[0] + (this.random() - .5) * .42, .54 + this.random() * .36]
      return this.startPitch('fast', aim, call.power, true)
    }
    // Vary the sequence and command. Three-ball counts favour the zone.
    const power = clamp(call.power + (this.random() - .5) * .38, .2, 1)
    const mixup = this.random()
    const type = mixup < .7 ? call.type : this.availablePitches[Math.min(this.availablePitches.length-1, Math.floor((mixup - .7) * this.availablePitches.length / .3))]
    const chase = this.strikes === 2 && this.balls < 3
    const spread = (this.balls === 3 ? 1.21 : chase ? 1.03 : 1.38) * this.pitcher.ratings.spread
    const aim = call.aim.map(n => clamp(n * (chase ? .84 : .37) + (this.random() * 2 - 1) * spread, -1.43, 1.43))
    // Allow a 1.2% missed spot, never on a signed pitch, a slide step,
    // a three-ball count, or immediately following another brushback.
    if(!quick&&this.balls<3&&mixup>=.061&&mixup<.073&&
       !insidePitch(this.lastPitch[this.pitcher.team]?.aim[0]??0,this.batter.batHand)){
      return this.startPitch(type,[(-2.06-this.random()*.78)*handSign(this.batter.batHand),aim[1]*.78],power)
    }
    if(this.autoAim&&!this.batter.bot)return this.startPitch(type,aim.map(n=>n*.75),power*.7,quick)
    this.startPitch(type, aim, power, quick)
  }

  // A computer's pitcher does not hit the mitt every time either. Now and then
  // one gets away from them altogether.
  scattered(aim) {
    const wild = this.random() > .97 ? 2.6 : 1, bell = () => (this.random() + this.random() + this.random() - 1.5) * 2
    const far = this.pitcher.ratings.scatter * wild
    return [limitAim(aim[0] + far * bell() / .30, this.batter.batHand), clamp(aim[1] + far * bell() / .42, -1.5, 1.5)]
  }

  // `spot` is where the pitcher meant it to go.
  startPitch(type, aim, power, quick = false, spot = aim) {
    this.delivery = null
    this.pitchReview = null
    this.taken = this.missed = null
    this.spot = [...spot]
    if (!this.catcher.bot && !this.practice) {
      if (this.pitcher.bot) aim = this.scattered(aim)
      // Without a sign of their own the catcher sets up where it is meant to go.
      if (!this.pitchCall?.manual) this.catcher.control.aim = [limitAim(spot[0], this.batter.batHand), clamp(spot[1], -1.5, 1.5)]
    }
    const machine=this.practice&&this.practice.kind!=='pitch'
    const [base,ceiling]=[power,1].map(p=>machine?machineSpeed(type,p):pitchSpeed(type,p,quick,this.condition))
    let speed=Math.min(ceiling,base+(this.releaseReport?.boost||0))
    if(this.releaseReport)this.releaseReport.boost=speed-base
    if(this.practice?.slow)speed=Math.round(speed*.79)
    const effort = effortFor(power, quick)
    this.workload[this.pitcher.team] += effort
    if(this.releaseReport)this.releaseReport.cost=Math.round(1000*effort/this.pitcher.ratings.tank)/10
    this.stats[this.pitcher.id].pitches++
    this.sequence++
    const {throwHand,armSlot}=this.pitcher, {batHand}=this.batter
    const duration = distanceFrom(armSlot) * 3.6 / (speed * .95)
    this.phaseFor('pitch', duration)
    this.startedBatting.add(this.batter.id)
    this.holder = null
    const rank=machine?1:this.pitcher.pitches[type]||1
    const spin=machine?Number(type!=='fast'):pitchSpin(this.pitcher.spins[type],this.condition)
    this.pitch = { type, quick, rank, spin, throwHand, armSlot, batHand, aim: [...aim], where: [0, 1.85], power, speed, duration, progress: 0 }
    if(!this.practice&&insidePitch(aim[0],batHand)){
      // Resolve the batter's reaction once on the authority. Slower pitches
      // leave more time for a step. The actual collision waits for the plate.
      this.pitch.withdraw=clamp(.025+.32*this.random()+.44*(duration-.49),.018,.38)
    }
    this.lastPitch[this.pitcher.team] = { type, aim: [...aim] }
    this.ball = pitchFlight(this.pitch, 0).ball
    this.message = '投球中'
    this.batter.control.swing = null
    this.aiSwing = null
    if (this.batter.bot&&!this.practice&&!this.pitch.withdraw) this.planSwing()
  }

  planSwing() {
    const { aim, power, type } = this.pitch
    const edge = Math.max(...aim.map(Math.abs))
    const history = this.scouting[this.pitcher.team].slice(-5)
    const repeats = history.filter(s=>s.type===type && Math.hypot(s.aim[0]-aim[0],s.aim[1]-aim[1])<.48).length
    const anticipation = Math.max(0,repeats-1)*.058
    // React to the actual pitch as delivered. A fresh fastball is still a
    // challenge even when it is the only pitch in the starter's repertoire.
    // How little time there is and how much it moves both spoil the CPU's read.
    const pace=RUSHED*clamp((.51-this.pitch.duration)/.12,-.6,1.4)
    const movement=FOOLED*(strays(this.pitch)-.15)/.15
    const challenge = .23*edge + power*.15 + (type==='fast'?.11:.13) + pace + movement
    const level = BETA&&!this.practice ? -.13 : 0
    const chase = edge<=1 ? [.55,.66,.9][this.strikes] - challenge*.29 + anticipation*.25 + level*.32 :
      clamp(.245 - level + (this.strikes===2?.12:0) - Math.max(0,edge-1.14)*.56,.04,.7)
    if (this.random() > chase) return
    // Good recognition narrows the distribution of misses in both axes.
    // Misreads produce check swings, weak rollovers and late fouls instead.
    const read=this.random() < .59 - challenge*.35 + anticipation + level
    const scatter=read ? .205 + challenge*.42 : .68 + challenge
    const error = () => (this.random() * 2 - 1) * Math.max(.17,scatter - anticipation*.55 - level*.57) / this.batter.ratings.eye
    this.aiSwing = {
      at: SWING_POINT + error() * 0.33, aim: aim.map(v => clamp(v + error(), -1, 1)),
      power: .49 + this.random() * .5,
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
    const angle = (Math.atan2(x,y) - aim[0] * .24)*handSign(this.pitch.batHand) + (1 - plan.power) * .27
    plan.at = mix(plan.at, SWING_POINT + angle * SWING_WINDOW, .82)
    plan.aim[1] = mix(plan.aim[1], clamp(aim[1] + (deep ? -.09 : .215), -1, 1), .69)
  }

  // `wide`: auto-aim would have helped, but was not reached.
  swing(aim, power, at = this.elapsed / this.duration, wide = false) {
    this.swung = true
    // Authoritative input time between broadcasts. The replay renderer must
    // not confuse the first packet containing a swing with the instant of input.
    this.swingStart = this.time - this.elapsed + at * this.pitch.duration
    this.batter.control.swing = { at, aim: [...aim], power, ...(wide && { wide }) }
  }

  updatePitch() {
    const pitch = this.pitch
    const t = this.elapsed / pitch.duration
    const {progress, where, ball} = pitchFlight(pitch, this.elapsed)
    pitch.progress = progress
    pitch.where = where
    this.ball = ball
    if (this.taken) return this.receive()
    if (this.aiSwing && !this.swung && t >= this.aiSwing.at) this.swing(this.aiSwing.aim, this.aiSwing.power, this.aiSwing.at)
    if (t>=1 && pitch.withdraw){
      const offered=this.swung||!!this.buntAim
      if(touchesBatter(pitch,offered)){
        pitch.bodyHit=true
        this.ball=deflectedPitch(pitch,0)
        this.stealReport=null
        this.runners=this.runners.map(r=>runner(r.id,r.start,r.credit))
        if(!offered)return this.walk('hbp')
      }
      // The batter cannot make contact from the protective pose. In
      // particular beta auto-aim must not turn a body pitch into a line drive.
      if(offered){
        this.bunted=!!this.buntAim
        this.buntAim=null
        const offset=this.bunted?0:Math.round((this.batter.control.swing.at-SWING_POINT)*pitch.duration*1000)
        this.contactReport={bunt:this.bunted,offset,quality:-100}
        return this.receive(this.bunted?'短打落空':'揮棒落空')
      }
      return this.receive('閃過近身球・壞球',false)
    }
    if (this.buntAim && t >= 1) return this.resolveBunt()
    if (t < 1 || ((!this.batter.bot || this.aiSwing) && !this.swung && this.elapsed < pitch.duration * TAKE_LIMIT)) return
    const swing = this.batter.control.swing
    if (swing) {
      const move = this.practice ? 0 : strays(pitch)
      const bat = [swing.aim[0], swing.aim[1] - (pitch.type === 'fast' ? LIFT * move / .42 : 0)]
      const miss = Math.hypot(bat[0] - pitch.aim[0], bat[1] - pitch.aim[1])
      const timing = (swing.at - SWING_POINT) / SWING_WINDOW
      const clean = 1 - Math.hypot(miss / batRadius(swing.power,this.batter.ratings.vision), timing)
      const quality = clean > 0 ? clean * (1 - DULL * Math.min(1, move / .45)) : clean
      // Publish the judgement only once the pitch has actually been resolved.
      this.contactReport = {offset:Math.round((swing.at - SWING_POINT)*pitch.duration*1000), quality:Math.round(quality*100), power:Math.round(swing.power*100), ...(swing.wide && {wide:true})}
      if (quality > 0.1) return this.contact(quality, swing.power, timing, bat)
      if (quality > -0.14) return this.batted(glanceBall(pitch, bat, swing.power, timing))
    }
    if (swing || pitch.aim.every(v => Math.abs(v) <= 1)) return this.receive(swing ? '揮棒落空' : '好球')
    this.receive('壞球', false)
  }

  // The bat has not touched it, so it is the catcher's. The call is made once
  // the ball is in the mitt, or past it. Whoever plays the catcher has until
  // then to be there.
  receive(message, strike = true) {
    this.taken ??= { message, strike }
    if (!this.catcher.bot && !this.practice && this.elapsed < this.pitch.duration + (this.solo ? POP : STRAGGLER) - 1e-9) return
    const call = this.taken
    this.missed = this.beaten()
    if (call.strike) return this.strike(call.message)
    if (++this.balls === 4) return this.walk()
    this.signal(4, 'ball')
    this.finishPitch(call.message)
  }

  // How the pitch got away from the catcher, or null if it is in the mitt.
  beaten() {
    const { pitch: { aim }, catcher, spot } = this
    if (this.practice) return null
    if (!catcher.bot) {
      const mitt = [...catcher.control.aim], off = offTarget(mitt, aim)
      return off > MITT ? { past: off > SMOTHER, mitt } : null
    }
    // Hardly anything gets by a computer's catcher. What does has missed its
    // spot by a lot, or was nowhere near the plate.
    const wide = Math.hypot(Math.max(0, Math.abs(aim[0]) - 1) * .30, Math.max(0, Math.abs(aim[1]) - 1) * .42)
    const stray = offTarget(aim, spot) + wide, reach = MITT / (.058 + .11 * stray)
    if (this.random() <= 1 - Math.exp(-reach * reach / 2)) return null
    // Short of it, on the side they came from.
    const past = this.random() < .35 + stray, off = past ? .5 : .32
    const dx = (spot[0] - aim[0]) * .30 || -aim[0], dy = (spot[1] - aim[1]) * .42 || -aim[1], far = Math.hypot(dx, dy) || 1
    return { past, mitt: [aim[0] + off * dx / far / .30, aim[1] + off * dy / far / .42] }
  }

  // Off the chest protector and down in front of them, or on to the padding
  // behind the plate.
  deflected() {
    const { past, mitt } = this.missed, from = { ...this.ball }, roll = this.random()
    // It glances off on the side of the mitt it went by.
    const side = Math.sign(this.pitch.aim[0] - mitt[0]) || (roll < .5 ? -1 : 1)
    const to = past ? { x: clamp(from.x + side * (1 + 6.5 * roll), -8, 8), y: -10.6 - 1.7 * this.random() }
      : { x: from.x + side * (.7 + 1.3 * roll), y: -.9 + 1.6 * this.random() }
    const range = distance(from, to)
    return { kind: 'wild', from, to, range, duration: past ? 2 * range / 17 : .9 }
  }

  // It got away from the catcher with somebody on base, or with a hitter who
  // may still run: strike three has to be caught. The ball is live.
  looseBall(message, endAtBat, atBat = true, alive = false) {
    this.walkFrom = null
    const path = this.deflected(), { catcher } = this
    this.play = {
      time: 0, air: false, dropped: false, outCount: 0, batterOut: false, pending: [], assists: new Set(), carryBase: null,
      loose: { message, endAtBat, atBat, alive, past: this.missed.past }, fielder: catcher, backup: null, thrower: catcher.id,
    }
    this.holder = null
    this.ballPath = path
    this.landing = { x: path.to.x, y: path.to.y }
    // The knees have to come up from the squat, as after a landing.
    catcher.jumpAt = this.time - LEAP
    catcher.land = this.missed.past ? TURN : LANDING
    catcher.sink = 1
    for (const r of this.runners) {
      if (!r.stealing) r.progress = r.start + r.lead / BASE_LENGTH
      // Off the bag already? Wait there until it is clear where it went.
      r.returnAt = r.lead ? this.time + (this.missed.past ? .8 : .4) : null
      r.lead = 0
      r.armed = false
    }
    if (alive) {
      const off = this.time + NOTICE
      this.runners.push({ ...runner(this.batter.id, 0), returnAt: off, pushAt: off })
    }
    this.runners.sort((a, b) => b.start - a.start)
    for (const r of this.runners) if (this.forced(r)) r.target = r.start + 1
    this.phaseFor('play', path.duration)
    this.message = (alive ? '不死三振' : message) + (this.missed.past ? '・漏接！球滾到後面' : '・漏接！球掉在身前')
  }

  strike(message) {
    const foul = message === '短打界外'
    // Not out yet: first base is open, or there are two out already.
    const alive = this.strikes === 2 && !foul && !!this.missed && (this.outs === 2 || !this.runners.some(r => r.start === 1))
    if (!foul || this.strikes === 2) this.signal(4, this.strikes === 2 && !alive ? 'out' : 'strike')
    if (++this.strikes < 3) return this.finishPitch(message, false, foul)
    this.stats[this.batter.id].k++
    this.stats[this.pitcher.id].so++
    if (alive) return this.looseBall('三振', true, true, true)
    this.recordOut(this.catcher)
    this.finishPitch(this.bunted ? message + '・三振出局' : '三振出局', true, foul)
  }

  finishPitch(message, endAtBat = false, dead = false, atBat = true) {
    if (dead && !endAtBat) this.signal(4, 'foul')
    if (this.missed && !dead && this.outs < 3) {
      if (this.runners.length) return this.looseBall(message, endAtBat, atBat)
      this.pitch.loose = this.deflected()
      message += '・漏接'
    }
    // A foul, a third out or an awarded base ends the attempted steal. An
    // ordinary called pitch leaves the ball live and preserves the count.
    if (dead || this.outs >= 3 || !this.runners.some(r => r.stealing && r.progress !== r.target)) {
      this.runners = this.runners.map(r => atRest(r))
      return this.result(message, endAtBat, atBat)
    }
    // An unforced runner can still steal third on ball four. Keep the
    // camera on the live play and its ruling instead of cutting back home.
    this.walkFrom=null
    this.runners.sort((a, b) => b.start - a.start)
    const { aim, type } = this.pitch
    // High fastballs make the exchange easier than digging out a low curve, and
    // a computer's hands do not find the seams at once every time.
    const transfer = .64 + Math.abs(aim[0]) * .085 - aim[1] * .12 + (type === 'fast' ? 0 : .06) +
      (this.catcher.bot ? (this.random() - .5) * .3 : 0)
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
    this.buntContact=[x,y]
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

  walk(kind='ball') {
    // Everybody moves up as it is.
    this.missed = null
    const hitter=this.stats[this.batter.id],arm=this.stats[this.pitcher.id]
    const hitByPitch=kind==='hbp', intentional=kind==='ibb'
    if(hitByPitch)hitter.hbp++
    else{
      // Resolve all forced advances now, but retain the original bags for
      // the cutaway. A pitched walk keeps its pitch, review and replay.
      this.walkFrom=emptyBases()
      for(const r of this.runners)this.walkFrom[r.start-1]=r.id
      hitter.bb++
      arm.bbAllowed++
      if(intentional){hitter.ibb++;arm.ibbAllowed++}
    }
    this.signal(4,kind)
    const label=intentional?'敬遠保送':hitByPitch?'觸身球保送':this.pitch?.withdraw?'閃過近身球・四壞保送':'四壞保送'
    // Only runners forced off their bag advance on a walk.
    let moving = runner(this.batter.id, 1)
    for (let n = 1; n <= 3; n++) {
      const i = this.runners.findIndex(r => r.start === n)
      if (i === -1) {
        this.runners.push(moving)
        return this.finishPitch(label, true, hitByPitch||intentional, false)
      }
      const prior = this.runners[i]
      this.runners[i] = moving
      moving = runner(prior.id, n + 1, prior.credit)
    }
    this.scoreRun(moving)
    this.result(intentional?'滿壘敬遠・得 1 分':hitByPitch?'滿壘觸身球・得 1 分':'滿壘保送・得 1 分', true, false)
  }

  // A full swing is all strength. The usual one is there to meet the ball.
  contact(quality, power, timing, bat = this.batter.control.swing.aim) {
    const launch = strikeBall(this.pitch, bat, power, timing, quality)
    launch.speed *= this.batter.ratings.power ** effortOf(power)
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
    // A low liner can hit the padding within a few frames of the call.
    // Keep the camera on the rebound before the count takes over.
    if(path.wall&&!path.seats&&path.wall.t<=seen+.3)seen=Math.max(seen,path.wall.t+.12)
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
    if(this.practice){
      // Batting practice measures the first landing or fence, ignoring
      // roll-out. Keep the short hop visible before calling the distance.
      const marker=path.homer?path.end:first
      const carry=Math.round(Math.hypot(marker.x,marker.y))
      const flight=path.homer?first.t:Math.max(.56,first.t+.52)
      this.startPlay({range:carry,flight,fly,low,mark:first,launch})
      this.runners=[]
      this.landing=null
      Object.assign(this.play,{homer:path.homer,carry,impacts:path.impacts,nextImpact:0})
      return
    }
    // Fielders play the first reachable hop, including angles off the wall.
    // Backups attack the moving ball if the primary glove misses the play.
    let mark = first
    if (this.bunted) mark = path.end
    else if (!fly || first === path.wall && !path.homer) {
      mark = path.end
      for (let t = first.t; t < path.end.t; t += 1 / 30) {
        const b = path.at(t)
        if (b.z < 1.76 && this.defense.some(p => distance(p, b) <= Math.max(0, t - .21) * 6.7 * p.ratings.pace + .9)) {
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
    // Start the neighbouring outfielder on contact. Waiting for the first
    // bounce costs three to five seconds when a human misses a deep fly.
    // Cover the hop from behind so the first glove can still make the catch.
    if (range > 35 && !path.homer) {
      const behind = {...path.at(mark.t + .66)}
      if (OUTFIELD.has(this.play.fielder.pos)) {
        behind.x += mark.x * 3.8 / range
        behind.y += mark.y * 3.8 / range
        stayInside(behind,1.2)
      }
      const support = this.defense.filter(p => p.bot && p !== this.play.fielder && OUTFIELD.has(p.pos))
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
      time: 0, flight, range, dropped: false, air: fly, carryBase: null, launched:!!launch,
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
    // The swing has to finish and the bat has to go before the legs do. A
    // bunter is on the way already.
    const off = launch && !this.bunted ? this.time + TAKE_OFF : null
    this.runners.push({ ...runner(this.batter.id, 0), returnAt: off, pushAt: off })
    this.runners.sort((a, b) => b.start - a.start)
    for (const r of this.runners) {
      // A hit-and-run keeps its head start, without awarding a second advance.
      if (r.start) r.returnAt = null
      r.stealing = r.armed = false
      if (this.bunted || this.forced(r) || range >= 42) {
        r.target = r.start + 1
        r.diving = false
      }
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
        const step = this.runnerSpeed(r) * brake * dt
        const limit = r.direction > 0 ? Math.ceil(prev) : Math.floor(prev)
        r.progress += clamp(limit - prev, -step, step)
        placeRunner(r)
        return
      }
      r.pushAt = this.time
    }
    r.pivotAt = null
    if (intended && r.downAt != null) {
      if (this.risingFor(r)) return
      if (intended > 0) r.pushAt = this.time
      r.downAt = null
    }
    const speed = this.runnerSpeed(r) * (r.pushAt != null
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
    if (Math.floor(r.progress) !== Math.floor(prev) || r.progress === r.target) {
      if ((r.sliding || r.diving) && r.progress > prev && Number.isInteger(r.progress)) r.downAt = this.time
      r.sliding = r.diving = false
    }
    placeRunner(r)
  }

  plantTime(f) {
    if(this.play?.loose?.past&&f===this.catcher&&this.phase==='play')return DIG
    if(!this.play?.launched||this.phase!=='play'||!OUTFIELD.has(f.pos))return 0
    // Picking up a carom while running toward the padding requires a
    // braking step and a turn before the crow hop back toward the diamond.
    const depth=Math.hypot(this.ball.x,this.ball.y)
    const wall=this.play.impacts?.some(a=>a.surface==='wall'&&a.t<=this.elapsed)
    return clamp((depth-78)/18,0,1)*(wall?.91:.45)
  }

  // A computer's runner takes the next bag on a ball that got away, if it can
  // hardly be there in time. Somebody at the controls behind the plate has to
  // find it first, and get the arm going.
  breakFor(next) {
    const { to } = this.ballPath, end = bag(next)
    let fetch = Infinity, cover = Infinity, by = null
    for (const p of this.defense) {
      const run = Math.max(0, upAt(p) - this.time) + distance(p, to) / this.chaseSpeed(p) + (p.bot ? 0 : 1.1)
      if (run < fetch) { fetch = run; by = p }
    }
    for (const p of this.defense) if (p !== by)
      cover = Math.min(cover, (p === this.pitcher ? Math.max(0, FOLLOW - this.play.time) : 0) + distance(p, end) / this.chaseSpeed(p))
    const plant = by === this.catcher && this.play.loose.past ? DIG : 0
    return Math.max(cover, fetch + throwTiming({ pos: by.pos, ratings: by.ratings, x: to.x, y: to.y }, end, { plant }))
  }

  // Seconds until the catcher has turned round with a ball from the backstop.
  reversing(p) {
    const { play, pickup } = this
    return play?.loose?.past && p === this.catcher && pickup?.id === p.id && pickup.from === 'play' ? Math.max(0, pickup.at + REVERSE - this.time) : 0
  }

  // On a pitch that got away. Everybody else runs as they always do.
  chaseSpeed(p) {
    if (!p.bot || !this.play?.loose) return legs(p)
    return p === this.catcher ? legs(p) * GEAR : p === this.pitcher ? COVERING : legs(p)
  }

  updateRunners(dt) {
    let ceiling = 4
    // They can see at once that it is on its way to the backstop.
    if (this.play.loose && this.phase === 'play' && this.play.time >= (this.play.loose.past ? .15 : .3)) {
      const { past } = this.play.loose
      this.runners.forEach((r, i) => {
        const next = r.start + 1, ahead = this.runners[i - 1]
        if (r.target > r.start || !this.byId.get(r.id).bot || ahead && ahead.target === next && next < 4) return
        const sprint = (next - r.progress) / this.runnerSpeed(r) + .2
        if (this.breakFor(next) > sprint + (past ? next === 4 && this.outs < 2 ? .2 : .05 : .4)) {
          r.target = next
          r.pushAt = this.time
          r.returnAt = null
        }
      })
    }
    for (const r of this.runners) {
      // Runners take a lead on potential fly outs, then return on a catch.
      // Read the outfield again at every bag. A deep drive can buy three
      // bases, but a ball already relayed to the infield closes that window.
      if (!this.play.air && !this.play.steal && this.phase === 'play' &&
        !r.sliding && !r.diving && r.downAt==null && r.target>r.start && r.target<ceiling && r.progress>r.target-(r.target>r.start+1?.64:.17) && this.byId.get(r.id).bot) {
        const next=r.target+1
        let pickup=Infinity, relay=Infinity
        for(const p of this.defense){
          const eta=distance(p,this.ball)/legs(p)
          if(eta<pickup){
            pickup=eta
            relay=throwTiming({pos:p.pos,ratings:p.ratings,x:this.ball.x,y:this.ball.y},bag(next),{plant:this.plantTime(p)})
          }
        }
        const sprint=(next-r.progress)/this.runnerSpeed(r)
        // Two outs reward an aggressive break for home. Protect a tying
        // runner already in scoring position when the throw is close.
        const cushion=next===2?.69:next===4&&this.outs===2?-.12:next===3&&this.outs!==1?.19:.025
        if(pickup+relay>sprint+cushion)r.target=next
      }
      r.target = Math.min(r.target, ceiling)
      // Sent back by whoever is ahead of them, on their feet.
      if (r.direction > 0 && r.target < r.progress) r.sliding = r.diving = false
      ceiling = r.target < 4 ? r.target - 1 : 4
      if (this.phase === 'pickoff' && r.start === this.play.pickoff && r.lead > 0 &&
        this.time >= r.returnAt && this.byId.get(r.id).bot) r.diving = true
      const camp = r.tagOrder!=null || (r.start===3&&this.play.range>54) || (r.start===2&&this.play.range>76)
      const seek = this.play.air && r.start && this.outs < 2
        ? Math.min(r.target, r.start + (camp ? 0 : .45)) : r.target
      const before = r.progress, sliding = r.sliding, diving = r.diving
      this.moveRunner(r, seek, dt)
      // Rounding first on a long fly is not a safe call. A catch or a
      // home run is still possible until the ball lands or hits the wall.
      if (!this.play.air && r.progress !== before && r.progress === r.target && r.target > 0 &&
          (!this.play.pickoff || r.start === this.play.pickoff) && !(this.play.loose && r.target === r.start)) {
        this.signal(r.target, 'safe', { ...r, sliding, diving })
        if (r.start === 0 && r.target === 1 && this.play.pulled && !this.play.errorAtFirst) {
          this.play.errorAtFirst = true
          this.errors[1 - this.batting]++
        }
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
      p.land = LANDING
      p.leap = { x: p.vx * ADRIFT, y: p.vy * ADRIFT }
      p.control.reachUntil = this.time + LEAP
    } else {
      const length = Math.hypot(dx, dy)
      p.diveAt = this.time
      p.lunge = { dx: length ? dx / length : 0, dy: length ? dy / length : -1, progress: 0, age: 0, down: downFor(p) }
    }
  }

  readHop() {
    const play = this.play, p = play.fielder
    if (play.time < .22 || play.time < play.readAt || this.bunted ||
        !p.bot || p.pos === 'P' || p.pos === 'C' || this.time < upAt(p) + .1) return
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
      // Run down a ball that is rolling away. Nobody lays out behind it.
      const later = path.at(this.elapsed + t + .05)
      const leaving = !play.air && distance(p, later) - gap > .75 * distance(b, later)
      const reach = (play.time > play.flight ? FIELD_SPEED : 6.7) * p.ratings.pace * t
      if (b.z < 2.05 && gap <= reach + 1.55) return
      if (option || t < .25 || t > .4) continue
      // The feet are off the ground by then, so it has to pass close by.
      const under = { x: p.x + p.vx * ADRIFT * t, y: p.y + p.vy * ADRIFT * t }
      if (b.z > 2.12 && b.z < 2.5 + .85 * p.ratings.jump && distance(under, b) < 1.85) option = { b, action: 'jump' }
      if (b.z < .73 && !leaving && gap > reach + 1.68 && gap < traits.field * p.ratings.pace * t + 2.55) option = { b, action: 'dive' }
    }
    if (option) this.reach(p, option.action, option.b.x - p.x, option.b.y - p.y)
  }

  reassignPursuit() {
    const play = this.play
    if (play.time < (play.reviewAt ?? 0)) return
    play.reviewAt = play.time + .12
    const ahead = liveBallAt(this.ballPath, this.elapsed + .32)
    // Whoever is still on the ground has to get up first.
    const far = p => distance(p, ahead) + legs(p) * Math.max(0, upAt(p) - this.time)
    const options = this.defense.filter(p => p.bot && !p.lunge).sort((a,b) => far(a) - far(b))
    // Let a closer glove take over once a hop passes the first defender.
    // A margin keeps neighbours from exchanging roles on every tick.
    if (!options.length) return
    const gap = far(play.fielder) - far(options[0])
    if (gap > (play.fielder.bot ? 2.3 : 5)) play.fielder = options[0]
    const deep = Math.hypot(ahead.x,ahead.y) > 40
    play.backup = options.find(p => p !== play.fielder && (!deep || OUTFIELD.has(p.pos)))
  }

  moveDefense(dt) {
    const play = this.play
    const chasing = this.phase === 'play'
    const pursuit = chasing && (play.dropped || !!play.loose || play.time > play.flight)
    // Nobody at the controls behind the plate? The pitcher goes for it.
    if (pursuit && play.loose && !play.fielder.bot && play.time > 3.5 && this.pitcher.bot) play.backup = this.pitcher
    if (pursuit && this.ballPath.launch && !this.bunted) this.reassignPursuit()
    const chaser = chasing ? play.fielder : null
    const away = chaser || (this.phase === 'held' ? this.byId.get(this.holder) : null)
    const target = pursuit ? this.ball : this.landing
    if (chasing && this.ballPath.launch) this.readHop()
    for (const p of this.defense) {
      const prevX = p.x, prevY = p.y
      this.stepDefender(p, dt, play, chasing, pursuit, chaser, away, target)
      const ivx = (p.x - prevX) / dt, ivy = (p.y - prevY) / dt
      if (Math.abs(ivx) > .01 || Math.abs(ivy) > .01) {
        const alpha = Math.min(1, dt / .06)
        p.vx += (ivx - p.vx) * alpha
        p.vy += (ivy - p.vy) * alpha
      } else {
        const decay = Math.exp(-dt / .18)
        p.vx *= decay
        p.vy *= decay
        if (Math.hypot(p.vx, p.vy) < .05) p.vx = p.vy = 0
      }
    }
  }

  // Slide to a stop without steering in midair or gaining a second movement
  // step from the stick. The last third is the get-up. A ball in the glove
  // does not stop the slide, it comes along.
  slideOut(p, dt) {
    const step = p.ratings.field * dt * clamp((.59 - this.time + p.diveAt) / .26, 0, 1)
    if (!step) return
    p.x = clamp(p.x + p.lunge.dx * step, -94, 94)
    p.y = clamp(p.y + p.lunge.dy * step, -13, 102)
    stayInside(p, 1.12)
  }

  // A ball on the ground comes to the fielder. Whoever has the time gets in
  // front of it, takes something off over the last steps and scoops it up
  // under control. A slow roller is charged, and one that is getting past is
  // still run down flat out.
  gather(p) {
    const { ballPath: path, elapsed, play } = this
    if (play.air || !path.launch || this.bunted || this.ball.z > 1.2) return null
    let t = 0, b = this.ball
    const top = legs(p)
    while (distance(p, b) - 1.5 > top * t) {
      if ((t += .035) > .7) return null
      b = liveBallAt(path, elapsed + t)
    }
    const next = liveBallAt(path, elapsed + t + .05), vx = (next.x - b.x) / .05, vy = (next.y - b.y) / .05, v = Math.hypot(vx, vy)
    if (v < 1.5) return null
    const x = p.x - b.x, y = p.y - b.y
    if (x * vx + y * vy < .25 * v * Math.hypot(x, y)) return null
    const across = Math.abs(x * vy - y * vx) / v, set = mix(5.8, 3.1, clamp((v - 5) / 7, 0, 1))
    const pace = mix(set, top, clamp((t - .06) / .4, 0, 1)), needed = 1.15 * (across - .35) / Math.max(.05, t)
    return { x: b.x + .9 * vx / v, y: b.y + .9 * vy / v, speed: clamp(needed, pace, top) }
  }

  stepDefender(p, dt, play, chasing, pursuit, chaser, away, target) {
      const c = p.control
      p.glove = !!p.lunge || p.jump > 0 || Math.max(c.gloveUntil, c.reachUntil) > this.time
      if (p.lunge) {
        this.slideOut(p, dt)
        // A throw called for on the ground leaves from where they get up.
        if (this.phase === 'throw' && play.thrower === p.id && this.elapsed < this.ballPath.windup)
          this.ballPath.from = { x: p.x, y: p.y, z: 1.15 }
        return
      }
      const throwing = this.phase === 'throw' && p.id === play.thrower
      if (p.jump > 0 || p.sink) {
        if (p.jump > 0) {
          p.x = clamp(p.x + p.leap.x * dt, -94, 94)
          p.y = clamp(p.y + p.leap.y * dt, -13, 102)
          stayInside(p)
        }
        if (throwing && this.elapsed < this.ballPath.windup) this.ballPath.from = { x: p.x, y: p.y, z: 1.15 }
        return
      }
      const steering = !p.bot && c.movingUntil > this.time && (c.vx || c.vy)
      // The weight goes through behind a full throw: another step towards it.
      if (throwing && !play.carried && this.elapsed >= this.ballPath.windup && this.ballPath.style === 'full' && this.phase === 'throw') {
        play.carried = true
        const { dx, dy } = this.ballPath, m = p.momentum ??= { x: p.x, y: p.y, vx: 0, vy: 0 }
        const more = Math.max(0, CARRY - m.vx * dx - m.vy * dy)
        m.vx += dx * more
        m.vy += dy * more
      }
      // Off somewhere else straight after it? The feet have to come back under
      // the body first, so the stick takes over within a few steps.
      if (throwing && steering && this.elapsed >= this.ballPath.windup && !play.away) {
        const m = p.momentum ??= { x: p.x, y: p.y, vx: 0, vy: 0 }
        const vx = c.vx * p.ratings.field - m.vx, vy = c.vy * p.ratings.field - m.vy, gap = Math.hypot(vx, vy)
        if (gap <= GETAWAY * dt) play.away = true
        else {
          m.vx += vx / gap * GETAWAY * dt
          m.vy += vy / gap * GETAWAY * dt
          m.x = p.x = clamp(p.x + m.vx * dt, -94, 94)
          m.y = p.y = clamp(p.y + m.vy * dt, -13, 102)
          stayInside(p)
          return
        }
      }
      if (p.momentum || throwing && this.ballPath.hop && this.elapsed <= this.ballPath.set + dt) {
        const mine = throwing || this.phase === 'held' && this.holder === p.id && !play.chaseId && !play.carryBase
        if (!mine || steering && !(throwing && this.elapsed < this.ballPath.windup)) p.momentum = null
        else {
          p.momentum ??= { x: p.x, y: p.y, vx: 0, vy: 0 }
          this.coastOn(p, dt)
          if (throwing) return
        }
      }
      if (play?.chaseId && this.holder === p.id && p.bot) {
        const runner = this.runners.find(r => r.id === play.chaseId)
        if (runner && runner.progress !== runner.target) {
          moveTo(p, runner, legs(p) * dt)
          return
        }
        play.chaseId = null
      }
      if (play?.carryBase && this.holder === p.id) {
        if (p.bot || c.movingUntil <= this.time || !(c.vx || c.vy)) {
          if (!this.reversing(p)) moveTo(p, bag(play.carryBase), this.chaseSpeed(p) * dt)
          return
        }
        play.carryBase = null
      }
      if (!p.bot) {
        // The stick has no say until the ball has left the hand.
        if (throwing && this.elapsed < this.ballPath.windup) return
        if (c.movingUntil > this.time && (play || (p !== this.pitcher && p !== this.catcher))) {
          p.x = clamp(p.x + c.vx * p.ratings.field * dt, -94, 94)
          p.y = clamp(p.y + c.vy * p.ratings.field * dt, -13, 102)
          stayInside(p)
        }
        return
      }
      if (!play) {
        const n = BASE_FOR[p.pos]
        if (n && this.runners.some(r => r.stealing ? r.target === n : this.phase === 'ready' && r.start === n)) {
          moveTo(p, bag(n), legs(p) * dt)
        }
        return
      }
      if (this.holder === p.id) return
      if (this.phase === 'throw' && p.id === play.thrower) {
        if (play.rundownId) {
          const trapped = this.runners.find(r => r.id === play.rundownId)
          if (trapped && distance(p, trapped) > 2.4) moveTo(p, trapped, legs(p) * dt)
        }
        return
      }
      if (this.phase === 'held' && play.rundownId) {
        // The trailing glove stays on the line. The other fielder creeps
        // inward until the throw, instead of retreating to the bag.
        if (p.id === play.closeId) {
          const trapped = this.runners.find(r => r.id === play.rundownId)
          if (trapped) moveTo(p, trapped, 4 * dt)
          return
        }
        if (p.id === play.thrower) return
      }
      let goal = null, pace = null
      if (p === chaser || (pursuit && p === play.backup)) {
        goal = target
        const line = pursuit && p === chaser ? this.gather(p) : null
        if (line) { goal = line; pace = line.speed }
      } else if (chasing && p === play.backup && play.support) {
        goal = play.support
      } else if (p === play.receiver && (this.phase === 'throw' || this.phase === 'pickoff')) {
        goal = this.stretch(p, dt)
      } else if ((p.pos === 'SS' && (away?.pos === '2B' || away?.pos === '3B')) ||
                 (p.pos === 'P' && (away?.pos === '1B' || away?.pos === 'C'))) {
        const base = bag(BASE_FOR[away.pos])
        if (distance(away,base) > 1.6) goal = base
      } else {
        const base = BASE_FOR[p.pos]
        if (base) goal = bag(base)
      }
      if (goal && (play.time > (play.loose && p === this.pitcher ? FOLLOW : .21) || this.phase === 'pickoff')) {
        // Approach a soft bunt under control to scoop it up near the ground.
        const speed = Math.min(pace ?? (!chasing || pursuit ? legs(p) : (this.bunted && p === chaser ? 4.5 : 6.7) * p.ratings.pace), this.chaseSpeed(p))
        // The launch model includes reaction and acceleration. Legacy scripted
        // routes already specify travel from the first moving frame.
        const reading=chasing && this.ballPath.launch && !this.bunted && !pursuit
        const firstStep=reading?clamp(.16+(play.time-.21)*1.28,.16,OUTFIELD.has(p.pos)?.88:1):1
        moveTo(p, goal, speed * dt * firstStep)
        stayInside(p)
      }
  }

  // Whoever covers the bag waits on it, sees where the throw is going, and
  // comes off for a bad one. Past a step and a half there is no reaching it.
  stretch(p, dt) {
    const { to, windup, wide, height = CHEST } = this.ballPath, { aim } = this.play
    if (!aim || !this.throwBase || this.elapsed < windup + .12) return this.throwBase && aim ? aim.end : to
    if (height > 2.1 && !wide && this.duration - this.elapsed <= .3 && this.duration - this.elapsed + dt > .3) this.reach(p, 'jump')
    const gap = distance(to, aim.end), part = Math.min(1, (wide ? 1.2 : 9) / Math.max(.01, gap))
    return { x: mix(aim.end.x, to.x, part), y: mix(aim.end.y, to.y, part) }
  }

  sampleContact(play, elapsed) {
    this.ball = liveBallAt(this.ballPath, elapsed)
    // A short hop and a padded-wall deflection can share the same frame.
    while (play.impacts[play.nextImpact]?.t <= elapsed+1e-9) {
      const impact=play.impacts[play.nextImpact++]
      this.impact = { ...impact, at: this.time - Math.max(0,elapsed-impact.t) }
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
    if (play.dropped || play.loose || (path.kind !== 'bunt' && this.elapsed >= path.duration)) {
      this.landing = { x: this.ball.x, y: this.ball.y }
    }
    if (this.elapsed < .28 || this.ball.z > 3.35) return
    const fielders = this.defense.filter(p => {
      if ((play.dropped || play.loose) && p.id === play.thrower && this.elapsed < .6) return false
      if (p.lunge) {
        // Flying they cover a lot of ground. Once the slide is over the ball has
        // to come to the glove.
        const { dx, dy, progress, age } = p.lunge, spent = clamp((age - .55) / .12, 0, 1)
        const reach = { x: p.x + dx * progress, y: p.y + dy * progress }
        return this.ball.z < 2 - 1.15 * progress && distance(reach, this.ball) <= mix(2 + progress, 1.1, spent)
      }
      const radius = p.glove ? p.ratings.reach : (p.bot ? 1.55 : 1.95) + (p.ratings.reach-traits.reach)*.5
      return this.ball.z + .18 >= p.jump && this.ball.z < (p.glove ? 2.5 : 2.05) + p.jump &&
        distance(p, this.ball) <= radius
    })
    if (!fielders.length) return
    const f = fielders.sort((a, b) => distance(a, this.ball) - distance(b, this.ball))[0]
    if (play.air) {
      const official = [1, 2, 3, 4].sort((a, b) => distance(f, bag(a)) - distance(f, bag(b)))[0]
      this.signal(official, 'catch', null, f)
      this.recordOut(f)
      const onBase = this.runners.filter(r=>r.start!==0)
      const depth = Math.hypot(f.x,f.y)
      const challenge = this.outs<3 && onBase.some(r=>r.tagOrder || depth>=54&&r.start>=2)
      this.runners = onBase.map(r => {
        const retouched=runner(r.id,r.start,r.credit)
        const next=r.start+1
        const open=next===4 || !onBase.some(o=>o.start===next)
        const throwTime=throwTiming(f,bag(next))
        const sprint=1/this.runnerSpeed(retouched)
        const go=challenge && open && (r.tagOrder??(r.start>1 && throwTime+.18>sprint-.15))
        if(go) {
          retouched.target=next
          retouched.pushAt=this.time
        }
        return retouched
      })
      if(!challenge)return this.result(f.name + ' 接殺出局', true)
      play.air=false
      play.tagUp=true
      play.outCount=1
      play.batterOut=true
      play.lastOut='接殺出局'
      play.catchName=f.name
      play.tagDeadline=this.time+.98
      this.possess(f)
      this.message=f.name+' 接殺・注意回傳'
      return
    }
    this.possess(f)
  }

  possess(f) {
    this.play.carryBase = null
    // A glove receiving a short flip can keep closing on the runner.
    // The exchange delay still applies before the next throw.
    const trapped = f.bot && this.play.rundownId && this.runners.find(r => r.id === this.play.rundownId)
    this.play.chaseId = trapped && distance(f, trapped) < 3 ? trapped.id : null
    const readyAt = Math.max(this.time, upAt(f))
    this.pickup = { ...this.ball, at: this.time, readyAt, id: f.id, from: this.phase }
    this.holder = f.id
    this.play.plant=this.plantTime(f)
    this.play.catchVel = { x: f.vx || 0, y: f.vy || 0 }
    // The legs are still running when the ball is in the glove.
    f.momentum = f.bot && this.phase === 'play' && !this.play.chaseId && readyAt <= this.time ? { x: f.x, y: f.y, vx: f.vx || 0, vy: f.vy || 0 } : null
    this.ball = { x: f.x, y: f.y, z: 1.15 }
    this.landing = null
    this.throwBase = null
    this.phaseFor('held', f.bot ? Math.max(EXCHANGE, readyAt - this.time) : this.play.transfer ? .9 : 1.45)
    this.message = f.name + ' 持球'
    this.checkPossession()
    // Whoever turns two had made up their mind before the ball was there.
    if (f.bot && this.phase === 'held' && this.pivoting(f)) this.duration = Math.min(this.duration, .03)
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
      // Against two runners the second baseman can cut a deep return
      // without leaving the bag, especially with a human shortstop away.
      (runner && OUTFIELD.has(from.pos) && p.pos === '2B' && runner.progress < 3 ||
       ![1, 2, 3, 4].some(n => distance(p, bag(n)) <= BAG_REACH)))
      .sort((a, b) => cost(a) - cost(b))[0]
    if (!receiver) {
      if (!runner) this.message = '沒有空檔的二游可中繼'
      return false
    }
    this.throwTo(null, receiver)
    return true
  }

  // A force made with a throw, and another runner still to be had.
  pivoting(f) {
    return this.pickup?.from === 'throw' && this.play.outCount > 0 && this.pickup.id === f.id && !this.play.rundownId
  }

  // What a throw has to reckon with right now. A human may still be on the
  // move; everybody else has been slowing down since the catch.
  readyToThrow(f) {
    const { play } = this, down = this.time < upAt(f)
    let run = null
    if (!down && f.momentum) run = { x: f.momentum.vx, y: f.momentum.vy }
    else if (!down && !f.bot) {
      const left = play.catchVel ? Math.exp(-this.elapsed / .38) : 0
      const x = (play.catchVel?.x || 0) * left, y = (play.catchVel?.y || 0) * left
      run = Math.hypot(f.vx || 0, f.vy || 0) >= Math.hypot(x, y) ? { x: f.vx || 0, y: f.vy || 0 } : { x, y }
    }
    return { held: this.elapsed, transfer: play.transfer || 0, plant: play.plant || 0, pivot: this.pivoting(f), run }
  }

  // With `meter` the player sets the strength and lets go of the ball on a bar.
  // Until then nobody knows when it leaves the hand, only when it has to.
  throwTo(base, relay = null, phase = 'throw', intercept = null, meter = false) {
    const play = this.play, end = intercept || (relay ? { x: relay.x, y: relay.y } : bag(base))
    const from = this.byId.get(this.holder)
    const quick = phase === 'pickoff' || Boolean(relay && base)
    const recovery = Math.max(0, upAt(from) - this.time)
    const given = { ...this.readyToThrow(from), quick }, plan = throwPlan(from, end, given)
    const { style, arm, brace, hop, turn, setup, footwork: steps, dx, dy, momentumYaw } = plan
    const timed = meter && !from.bot && phase === 'throw' && style === 'full'
    // The bar runs while they get up and set their feet.
    const set = Math.max(recovery + plan.set, timed ? given.transfer || given.pivot ? TURNING : QUICKEST : 0), sweep = set / MARK
    const strain = strainOf(plan, plan.range), { steady = 1 } = from.ratings
    play.receiver = relay || this.receiverAt(end, from)
    from.momentum = given.run && !quick ? { x: from.x, y: from.y, vx: given.run.x, vy: given.run.y } : null
    const path = { kind: 'throw', from: this.ball, to: end, style, set, arm, brace, hop, turn, setup, footwork: steps, dx, dy,
      ...(momentumYaw != null && { momentumYaw }), ...(recovery && { recovery }), ...(timed && { meter: true, sweep, power: null, pressed: null }) }
    play.aim = { end, transfer: !!given.transfer, skill: { steady, strain, set: set - recovery } }
    // Seasoned hands miss now and then as well. Short flips never do.
    const fallible = !timed && !quick && !relay && style === 'full'
    this.sendOff(path, from, (timed ? sweep : set) + arm, fallible ? luckOf({ steady, strain, luck: this.random() }) : null)
    play.transfer = 0
    play.catchVel = null
    play.carryBase = null
    play.chaseId = null
    play.thrower = from.id
    play.carried = play.away = false
    play.watchRunner = null
    this.ballPath = path
    this.holder = null
    this.throwBase = base
    this.throwReport = null
    this.phaseFor(phase, path.duration)
    const prep = steps === 'both' ? '穩住重心墊步' : steps === 'brace' ? '穩住重心' : steps === 'hop' ? '墊步' : ''
    this.message = relay ? (prep ? prep + '・' : '') + '傳給' + relay.name + (base ? ' 夾殺' : ' 中繼') :
      (phase === 'pickoff' ? '牽制' : prep ? prep + '傳向' : '傳向') + BASE_NAMES[base]
  }

  // Work out the flight for a ball that leaves the hand at `windup`.
  sendOff(path, from, windup, miss) {
    const { end, transfer } = this.play.aim, { dx, dy } = path
    // They let go of it where the run and the crow hop take them by then.
    const m = from.momentum, now = this.phase === 'throw' && this.ballPath === path ? this.elapsed : 0
    const more = m ? drift(m.vx, m.vy, dx, dy, windup - now) : { along: 0, across: 0 }
    const along = more.along + hopped(path, windup) - hopped(path, now)
    const start = { x: from.x + dx * along - dy * more.across, y: from.y + dy * along + dx * more.across }
    const range = distance(start, end), { flight, ...air } = throwFlight(from, range, { style: path.style, transfer }, forceOf(path.power) * (1 + (miss?.boost || 0)))
    Object.assign(path, air, { range, windup, duration: windup + flight })
    if (!miss?.side && !miss?.up) return
    const side = miss.side * (from.throwHand === 'L' ? -1 : 1)
    const { to, height, skip } = landing(end, { side, up: miss.up }, dx, dy, range, flight)
    Object.assign(path, { to, height, off: Math.round(100 * distance(to, end)) / 100 }, skip && { skip },
      !catchable({ side, up: miss.up }, flight, this.play.receiver?.ratings.reach) && { wide: true })
  }

  // The bar has been pressed for the second time, or has come to its end.
  letGo() {
    const path = this.ballPath, { play } = this, { skill } = play.aim, thrower = this.byId.get(play.thrower), late = path.pressed == null
    const power = path.power ??= 1, { good, perfect } = aimZone({ ...skill, power })
    const press = path.pressed ??= path.sweep, offset = press - path.set
    // Not letting go is never worse than being a little late.
    const miss = judge({ offset: late ? Math.min(offset, good + .085) : offset, good, perfect, range: path.range, sweep: path.sweep, steady: skill.steady, roll: this.random() })
    path.arm = hurried(press, path.set, path.arm)
    this.sendOff(path, thrower, press + path.arm, miss)
    this.duration = path.duration
    this.throwReport = { id: thrower.id, base: this.throwBase, power, verdict: late ? 'none' : miss.verdict, offset: Math.round(1000 * offset),
      up: miss.up, side: miss.side, off: path.off || 0, wide: !!path.wide, at: this.time }
  }

  // Think better of it before the arm comes over: hold on, or throw elsewhere.
  keepBall(base = null) {
    const { play } = this, thrower = this.byId.get(play.thrower), since = this.elapsed
    this.holder = thrower.id
    this.throwBase = this.ballPath = null
    this.phaseFor('held', 1.45)
    this.ball = { x: thrower.x, y: thrower.y, z: 1.15 }
    this.message = thrower.name + ' 持球'
    if (!base) { thrower.momentum = null; return }
    this.elapsed = Math.min(.3, since)
    this.throwTo(base, null, 'throw', null, true)
  }

  // Bring the run to a halt, or take it along into the throw.
  coastOn(p, dt) {
    const path = this.phase === 'throw' && this.play.thrower === p.id ? this.ballPath : null, m = p.momentum
    Object.assign(m, { x: p.x, y: p.y })
    coast(m, path ?? undefined, dt)
    const by = path ? hopped(path, this.elapsed) - hopped(path, this.elapsed - dt) : 0
    p.x = clamp(m.x + by * (path?.dx ?? 0), -94, 94)
    p.y = clamp(m.y + by * (path?.dy ?? 0), -13, 102)
    stayInside(p)
    if (path && this.elapsed < path.windup) path.from = { x: p.x, y: p.y, z: 1.15 }
    if (!m.vx && !m.vy && (!path || this.elapsed > path.set)) p.momentum = null
  }

  trackThrow() {
    // The arm needs longer than this to come over, so a press that was made in
    // time still counts when the network holds it up.
    if (this.ballPath.meter && this.ballPath.pressed == null && this.elapsed >= this.ballPath.sweep + .08) this.letGo()
    const { to, from, range, windup, skip } = this.ballPath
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
    const { wide = false, height = CHEST } = this.ballPath
    // One that gets past the computer can still be run down by a human.
    if ((!wide || !f.bot && height < 2.75) && distance(f, to) <= (f.glove ? 2 : 1.5)) {
      play.assists.add(play.thrower)
      // Off the bag for it. If that lets the hitter in, the thrower is charged.
      const pulled = this.ballPath.off > BAG_REACH && this.throwBase && distance(f, bag(this.throwBase)) > BAG_REACH
      if (pulled && this.throwBase === 1 && this.runners.some(r => r.start === 0 && r.progress < 1)) play.pulled = true
      if (play.steal && this.stealReport && play.thrower === this.catcher.id && this.throwBase === this.stealReport.from + 1) {
        this.stealReport.popTime = Math.round(100 * (this.time - play.caughtAt)) / 100
        // A late throw still goes into the covering glove. Keep the time of
        // the catch separate from the earlier safe call, also in replays.
        const safe = this.umpireCalls.find(c => c.base === this.throwBase && c.kind === 'safe')
        if (safe && distance(f, bag(safe.base)) <= .85) {
          safe.fielder = f.id
          safe.receivedAt = this.time
        }
      }
      this.possess(f)
      if (pulled && this.phase === 'held') this.message = f.name + ' 離壘接球'
      return
    }
    // Nobody covered the throw. Keep its direction and momentum past the
    // bag, then let the defense chase the loose ball like any other roller.
    const dx = range > .01 ? (to.x - from.x) / range : 0
    const dy = range > .01 ? (to.y - from.y) / range : (to.y > 0 ? 1 : -1)
    const speed = Math.max(12, throwArrivalSpeed(this.ballPath))
    const runout = Math.min(14, speed * .6, dy < 0 ? Math.max(1, to.y + 8) / -dy : Infinity)
    const end = { x: to.x + dx * runout, y: to.y + dy * runout }
    stayInside(end, .3)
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
    if(!play.dropped)this.errors[1-this.batting]++
    play.dropped = true
    play.assists.clear()
    const nearest = this.defense.filter(p => p.id !== play.thrower)
      .sort((a, b) => distance(a, end) - distance(b, end))
    play.fielder = nearest[0]
    play.backup = nearest.find(p => p.bot && p !== play.fielder)
    this.message = !wide ? '暴傳！無人接球' : height > 2.75 ? '暴傳！傳得太高' : skip ? '暴傳！球彈過手套' : '暴傳！球從旁邊飛過'
    this.phaseFor('play', duration)
  }

  // Read the current base path, never the runner's queued destination. A
  // fielding decision can change until the ball leaves the glove.
  defensiveOption(f, r) {
    const force = this.forced(r)
    const n = force ? r.start + 1 : visibleBase(r)
    if (n < 1 || n > 4) return null
    const end = bag(n)
    const d = distance(f, end)
    const remaining = Math.abs(n - r.progress)
    const eta = remaining / this.runnerSpeed(r) + this.risingFor(r)
    const duration = throwTiming(f, end, this.readyToThrow(f))
    const cover = this.receiverAt(end, f)
    const pace = this.chaseSpeed(cover)
    const gap = distance(cover, end) - (cover.bot ? pace * duration : 0)
    const covered = gap <= (cover.glove ? 2 : 1.45)
    const footwork = Math.max(0, gap - BAG_REACH) / pace
    const carry = this.reversing(f) + Math.max(0, d - BAG_REACH) / this.chaseSpeed(f)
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
      // A runner braking or pushing off is within reach for a few steps.
      // Stay on them instead of flipping past a tag to the opposite bag.
      const canReach = toRunner <= 2.5 && (r.pivotAt != null || !stable)
      if (onPath && (canReach || (closing && d + toRunner <= remaining * BASE_LENGTH + 2.5))) {
        kind = 'tag'
        cost = toRunner / (legs(f) + this.runnerSpeed(r) * BASE_LENGTH)
      } else if (!this.play.transfer && onPath && !closing && toRunner < BASE_LENGTH && !OUTFIELD.has(f.pos)) {
        const ahead = distance(r, end)
        partner = this.defense.filter(p => p.bot && p !== f && distance(p, end) < ahead &&
          distance(p, r) + distance(p, end) <= ahead + .22)
          .sort((a, b) => distance(a, r) - distance(b, r))[0]
        if (partner) {
          // Both fielders work down the line. Each exchange shortens the
          // next one, even if the runner turns the instant the ball leaves.
          const flight = throwTiming(f, partner, { quick: true })
          const room = distance(r, partner) / (this.runnerSpeed(r) * BASE_LENGTH) - flight
          // With another runner in play, leave a full turn and exchange
          // for the next throw. Against a lone runner, shorten the flip.
          const cushion = this.runners.length > 1 ? .46 : .22
          if (room > cushion || (!stable && room > .15)) {
            kind = 'tag'
            // The second glove has already left the bag to close the gap.
            // Time the flip to that glove, not a footrace back to the bag.
            cost = eta - room
          } else if (room >= -.04) {
            kind = 'toss'
            cost = eta - room
            // Lead the receiving glove into the runner's path, with enough
            // time for the partner to get there even on a short flip.
            const step = Math.min(flight * legs(partner) * .77, Math.max(0, room - .04) * traits.run)
            const t = step / Math.max(.001, distance(r, partner))
            intercept = { x: mix(partner.x, r.x, t), y: mix(partner.y, r.y, t) }
          } else {
            // The runner can pass the receiving glove before a stationary
            // catch. Lead that glove *back* toward the bag if it can still
            // get there on foot and make a tag when the throw arrives.
            const speed = this.runnerSpeed(r) * BASE_LENGTH
            const throwSpeed = 38 * (f.ratings?.arm || 1)
            const lead = Math.min(distance(partner, end), flight * legs(partner) * .83,
              (.04 - room) * speed / (1 - speed / throwSpeed))
            const t = lead / Math.max(.001, distance(partner, end))
            const point = { x: mix(partner.x, end.x, t), y: mix(partner.y, end.y, t) }
            const arrival = throwTiming(f, point, { quick: true })
            if (lead > 0 && distance(r, point) >= (arrival - .025) * speed) {
              kind = 'toss'
              intercept = point
              cost = Math.max(arrival, eta - .06)
            } else partner = null
          }
        } else if (!covered || !stable) kind = 'tag'
      } else if (!stable && eta - cost > .24) {
        return null
      }
    }

    if (f.bot && !force && r.pivotAt != null && kind === 'throw' && eta > cost + .12) return null
    const margin = eta - cost
    // A close steal is worth contesting. A long, clearly late return to
    // first only vacates the better play on the lead runner.
    if (margin < (this.play.transfer ? -.39 : -.04) && kind !== 'tag') return null
    // With a glove on each side, a short flip can tag in the lane. It
    // need not beat the runner all the way back to a stationary base.
    const boxed = partner && distance(f, partner) < 10 && (kind === 'toss' || kind === 'tag')
    const safe = margin >= (boxed ? .02 : .22)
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
      if(play.tagUp&&this.time<play.tagDeadline)return
      const canRound = !play.pickoff && !play.steal && this.runners.some(r => !this.byId.get(r.id).bot)
      if (this.elapsed >= .32 && (!canRound || this.time - play.settledAt >= .6)) this.finishPlay()
      return
    }
    play.settledAt = null
    if (this.elapsed < this.duration) return
    if (!f.bot && f.control.movingUntil > this.time && (f.control.vx || f.control.vy)) return
    const trapped = play.rundownId || play.chaseId
    play.chaseId = play.carryBase = play.rundownId = play.closeId = null
    const viable = active.map(r => this.defensiveOption(f, r)).filter(Boolean)
    // Keep closing a live rundown. A force for the third out or a play
    // at home can still take priority over the runner already boxed in.
    for (const option of viable) {
      if (trapped && option.r.id === trapped && (option.kind === 'tag' || option.kind === 'toss')) option.priority += 2
    }
    viable.sort((a, b) => b.priority - a.priority)
    if (!viable.length) {
      // If neither end of a distant rundown can be reached in time, get
      // the ball back to a free infielder. Keep both bags covered and avoid
      // needless relays for a routine single or a runner already sliding in.
      if (f.bot && !play.steal && !play.pickoff && this.elapsed >= .34) {
        // Somebody who keeps on dancing there is run at, whichever way they turn.
        const long = this.elapsed > 1.2
        const stranded = active.find(r => r.progress > 1 && Math.abs(visibleBase(r) - r.progress) > (long ? .12 : .25) &&
          (long || OUTFIELD.has(f.pos) || (r.pivotAt == null && this.time - r.turnedAt > .16)))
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
      const transfer = play.transfer
      this.throwTo(choice.n)
      if (f.bot && (OUTFIELD.has(f.pos) || transfer > 0)) play.watchRunner = choice.r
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
      this.play.lastOutAt = this.play.time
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
    if(this.ballPath?.launch&&this.contactReport){
      const arc=trajectory(this.ballPath.from,this.ballPath.launch)
      this.contactReport.distance=Math.round(Math.hypot(arc.end.x,arc.end.y))
      this.contactReport.projected=true
      this.ballPath.homeRun={wall:arc.wall.t,seats:arc.seats?.t??arc.end.t}
    }
    this.signal(4, 'homer')
    const scoring = [...this.play.pending, ...this.runners]
    this.homerTrot = !this.practice ? scoring.map(r => ({
      id: r.id,
      from: clamp(r.progress, r.start, 3.92),
      start: r.start,
    })) : null
    for (const r of scoring) this.scoreRun(r)
    this.runners = []
    this.stats[this.batter.id].h++
    this.stats[this.batter.id].hr++
    this.result(this.practice?'全壘打！ '+this.play.carry+' 公尺':'全壘打！得 ' + scoring.length + ' 分', true)
  }

  finishPlay() {
    const { pending, batterOut, outCount, pickoff, dropped, steal, loose } = this.play
    // The teammates who come out to meet them want to know who scored.
    this.scorers = pending.map(r => r.id)
    if (pickoff || steal || loose) {
      for (const r of pending) {
        this.score[this.batting]++
        this.stats[r.credit].r++
      }
      if (loose) return this.settleLoose(loose)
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
    const flyRun = this.play.tagUp && pending.length>0
    if(flyRun)this.stats[this.batter.id].sf++
    const sacrifice = this.bunted && batterOut && outCount === 1 && this.outs < 3 &&
      (pending.length > 0 || this.runners.some(r => r.target > r.start))
    const safely = this.runners.find(r => r.start === 0)
    const hit = !batterOut && !outCount && !this.play.errorAtFirst
    if (hit) {
      const st=this.stats[this.batter.id]
      st.h++
      if (safely?.target===2) st.doubles++
      else if (safely?.target===3) st.triples++
      else if (!safely) st.hr++
    }
    const label = outCount >= 3 ? '三殺！' : outCount === 2 ? '雙殺！' :
      flyRun ? '高飛犧牲打' : this.play.tagUp ? this.play.catchName+' 接殺出局' :
      sacrifice ? '犧牲短打' : batterOut ? '擊球出局' : outCount ? '野手選擇' : this.play.errorAtFirst ? '失誤上壘' :
      ['安打', '一壘安打', '二壘安打', '三壘安打', '場內全壘打'][safely?.target ?? 4]
    // Each play commits only once. A third force out voids any earlier runs.
    this.runners = this.runners.filter(r => r.target > 0 && r.target < 4)
      .map(r => runner(r.id, r.target, r.credit))
    this.result((dropped ? '暴傳・' : '') + label + (pending.length ? '・得 ' + pending.length + ' 分' : ''), true, !sacrifice && !flyRun)
  }

  // What came of a ball that got away from the catcher.
  settleLoose({ message, endAtBat, atBat, alive }) {
    const { pending, batterOut, outCount, dropped } = this.play
    const moved = [...this.runners, ...pending].filter(r => r.target > r.start && r.start > 0)
    for (const r of moved) if (r.stealing) this.stats[r.credit].sb++
    const label = [
      alive ? batterOut ? '三振・一壘刺殺' : '不死三振上壘' : message + '・漏接',
      dropped && '暴傳', outCount > (batterOut ? 1 : 0) ? '跑者出局' : !alive && moved.length && '跑者進壘',
      pending.length && '得 ' + pending.length + ' 分',
    ].filter(Boolean).join('・')
    this.runners = this.runners.filter(r => r.target > 0 && r.target < 4).map(r => runner(r.id, r.target, r.credit))
    this.result(label, endAtBat, atBat)
  }

  result(message, endAtBat, atBat = true) {
    if(this.practice){
      const turn=recordDrill(this.practice,this.pitch,message,this.contactReport,this.releaseReport)
      if(this.practice.kind==='pitch')message=(turn.perfect?'完美出手':'本球')+'　'+turn.points+' 分'
    }
    const runs = this.line[this.batting]
    runs[this.inning-1] = this.score[this.batting] - runs.slice(0,this.inning-1).reduce((a,b)=>a+(b||0),0)
    if (this.pitch && this.loggedPitch!==this.sequence) {
      this.loggedPitch=this.sequence
      const {aim,speed,type}=this.pitch
      this.pitchHistory.push({type,speed,aim:[...aim],message,swung:this.swung||this.bunted})
      if (this.pitchHistory.length>12)this.pitchHistory.shift()
      const reads=this.scouting[this.pitcher.team]
      reads.push({type,aim:[...aim],swung:this.swung,quality:this.contactReport?.quality??0})
      if(reads.length>12)reads.shift()
    }
    this.fieldOut = this.play?.lastOut ?? null
    if (endAtBat && atBat) this.stats[this.batter.id].ab++
    this.endAtBat = endAtBat
    this.message = message
    this.log.unshift(this.inning + (this.batting ? '下' : '上') + '　' + this.batter.name + '　' + message)
    this.log.length = Math.min(this.log.length, 12)
    this.holder = this.throwBase = this.landing = this.play = null
    const hr=this.ballPath?.homeRun
    const hrTime=this.homerTrot?Math.max(6.6,(hr?hr.seats-hr.wall:0)+5.9):hr?Math.max(1.85,hr.seats-hr.wall+1.15):0
    this.phaseFor('result', this.walkFrom?2.48:hrTime||(this.scorers?.length&&!this.practice?this.fieldOut?3.1:2.6:0)||(this.practice?1.38:endAtBat || this.fieldOut || message.includes('盜壘') ? 1.85 : 0.95))
  }

  nextPlay() {
    if(this.practice){
      if(this.practice.attempts.length>=this.practice.pattern.length){
        this.message='特訓完成'
        return this.phaseFor('over',0)
      }
      this.balls=this.strikes=this.outs=0
      this.runners=[]
      return this.prepare()
    }
    if (this.endAtBat) {
      this.balls = this.strikes = 0
      this.pitchHistory=[]
      const team = this.batting
      this.freshTurn = true
      this.cursors[team] = (this.cursors[team] + 1) % this.order[team].length
    }
    const homeAhead = this.score[1] > this.score[0]
    // Nine-inning games go to a placed runner in extras. Short games
    // keep their scheduled finish, and the twelfth is the last tiebreak.
    const extra = this.innings === 9 && this.inning < 12 && this.score[0]===this.score[1]
    const done = this.inning >= this.innings && !extra &&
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
      this.freshTurn = true
      this.batting = 1 - this.batting
      this.pitchHistory=[]
      this.line[this.batting][this.inning-1]=0
      if(this.inning>9) {
        const order=this.order[this.batting]
        const last=order[(this.cursors[this.batting]+order.length-1)%order.length]
        this.runners=[runner(last,2)]
      }
    }
    this.prepare()
  }

  // Public frames can be built once per tick. Add the sign and steal order
  // only for their recipients; neither belongs in an opponent's packet.
  viewFor(frame, id) {
    if (!id || this.phase === 'over') return frame
    const mine=this.byId.get(id)?.ratings
    if(!this.solo&&mine)frame={...frame,traits:{run:mine.run,field:mine.field,reach:mine.reach}}
    // The release bar and its verdict belong to whoever is throwing.
    const path=this.phase==='throw'&&this.play.thrower===id?this.ballPath:null
    if(path?.meter){
      const {recovery=0,set,sweep,power,pressed}=path
      frame={...frame,throwMeter:{base:this.throwBase,recovery,set,sweep,power,pressed,skill:this.play.aim.skill}}
    }
    if(this.throwReport?.id===id&&this.time-this.throwReport.at<1.5)frame={...frame,throwReport:{...this.throwReport}}
    if(id===this.catcher.id||id===this.pitcher.id){
      const view={...frame,pitchRanks:{...this.pitcher.pitches}}
      if(id===this.pitcher.id){
        view.pitcherControl=this.pitcher.ratings.control
        if(this.delivery?.meter){
          const {type,quick,from,sweep,power,pressed}=this.delivery
          view.pitchMeter={type,quick,from,sweep,power,pressed}
        }
        if(this.releaseReport)view.releaseReport={...this.releaseReport}
      }
      if(this.canIntentionallyWalk(this.byId.get(id)))view.walkToken=this.walkToken
      if(this.phase==='ready'&&this.pitchCall)view.pitchCall={...this.pitchCall,aim:[...this.pitchCall.aim]}
      return view
    }
    if(this.phase==='result'||this.phase==='foul')return frame
    const r = this.controlledRunner(id)
    if (!r) return frame
    return { ...frame, runControl: { id: r.id, base: r.start, canSteal: this.canSteal(r), armed: r.armed } }
  }

  state(id) {
    const path = ['play', 'throw', 'pickoff', 'foul'].includes(this.phase) ||
      ((this.foul||this.ballPath?.homeRun) && this.phase === 'result') ? this.ballPath : null
    const bases = emptyBases()
    for (const r of this.runners) {
      if (['ready', 'pitch', 'pickoff', 'foul'].includes(this.phase)) bases[r.start - 1] = r.id
      else if (Number.isInteger(r.progress) && r.progress > 0 && r.progress < 4) bases[r.progress - 1] = r.id
    }
    const ratings=this.solo?this.players.find(p=>!p.bot)?.ratings:null
    return this.viewFor({
      ...(this.league?{order:this.order.map(ids=>[...ids]),nextIndex:[...this.cursors]}:{}),
      matchId:this.matchId, sequence:this.sequence, difficulty:this.difficulty, autoAim:this.autoAim, rankingSeason:this.rankingSeason, clubs:[...this.clubs], league:this.league,
      ...(this.walkFrom && this.phase==='result'?{walkFrom:[...this.walkFrom]}:{}),
      ...(this.homerTrot && this.phase==='result'?{homerTrot:this.homerTrot.map(r=>({...r}))}:{}),
      ...(this.scorers?.length && this.phase==='result'?{scorers:[...this.scorers]}:{}),
      ...(this.practice?{practice:drillState(this.practice,this.phase==='over')}:{}),
      ...(this.solo?{solo:true}:{}),
      jersey:this.jersey, ...(this.stance?{stance:this.stance}:{}), condition:{...this.condition}, vision:this.batter.ratings.vision,
      line:this.line.map(row=>[...row]), errors:[...this.errors],
      traits:ratings ? {run:ratings.run,field:ratings.field,reach:ratings.reach} : traits,
      contactReport: this.contactReport && {...this.contactReport},
      phase: this.phase, time: this.time, elapsed: this.elapsed, duration: this.duration,
      umpireCalls: this.umpireCalls.filter(c => this.time - c.at <= (c.runner ? 1.8 : 1.5) +
        (this.phase === 'result' && (c.runner || c.kind === 'catch') ? this.elapsed : 0)).map(c => ({ ...c })),
      stealReport: this.stealReport && { ...this.stealReport },
      impact: this.impact && this.time - this.impact.at < .2 ? { ...this.impact } : null,
      pickup: this.pickup && this.time - this.pickup.readyAt < .38 ? { ...this.pickup } : null,
      receiver: this.phase === 'throw' || this.phase === 'pickoff' ? this.play.receiver?.id ?? null : null,
      turn:this.readyNumber,throwHand:this.pitcher.throwHand,armSlot:this.pitcher.armSlot,batHand:this.batter.batHand,
      windup: this.windup,
      ...(activeEntrance(this)?{entrance:this.entrance.map(e=>({...e,ids:[...e.ids]}))}:{}),
      winding: this.phase === 'ready' && this.duration - this.elapsed <= this.windup + 1e-9,
      inning: this.inning, innings: this.innings, batting: this.batting, score: [...this.score],
      outs: this.outs, balls: this.balls, strikes: this.strikes, bases,
      players: this.players.map(({ id, name, pos, team, bot, x, y, glove, jump, sink, lunge, level, activity, ratings }) =>
        ({ id, name, pos, team, bot, x, y, glove, jump, leap: ratings.jump, lunge: lunge && { ...lunge }, ...(sink && { sink }),
          ...(this.phase==='over'?{level,active:!bot&&activity.size>=Math.ceil(this.innings/3)}:{}) })),
      batter: this.batter.id, pitcher: this.pitcher.id, catcher: this.catcher.id,
      ...(this.play?.loose&&{loose:true}),
      ...(this.phase==='pitch'&&!this.catcher.bot&&!this.practice&&{mitt:this.catcher.control.aim.map(v=>Math.round(v*100)/100)}),
      ...(this.missed&&(this.phase==='result'||this.play?.loose)&&{mitt:[...this.missed.mitt]}),
      tagUp:!!this.play?.tagUp, flyHold:!!this.play?.air&&this.outs<2, stealPlay: !!this.play?.steal, fieldOut: this.fieldOut,
      bunting: !!this.buntAim, buntAim: this.buntAim?[...this.buntAim]:this.buntContact?[...this.buntContact]:null, bunted: this.bunted,
      runners: this.runners.map(({ id, x, y, progress, target, sliding, diving, lead, stealing }) =>
        ({ id, x, y, progress, target, sliding, diving, lead, stealing })),
      ball: { ...this.ball }, holder: this.holder,
      swingStart: this.swingStart,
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
