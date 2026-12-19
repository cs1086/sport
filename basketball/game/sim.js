// Fixed-step half court simulation shared by the server and solo client.
// All distances are metres. All time values, including animation timers, are seconds.
const RIM = { x: 0, y: 3.05, z: 1.575 }
const ARC = 6.75
const CLOCK = 14
const WIN = 11
const STEP = 1 / 60
const SPEED = [5.15, 4.9, 4.65]
const DUNK_RANGE = [1.8, 1.8, 2.2]
// PG, SF, C. Each row is close, midrange, then beyond the arc.
const SHOOTING = [[.70, .48, .33], [.73, .52, .38], [.82, .42, .20]]
export const DASH_COOLDOWN = [1.7, 2, 2.25]
export const STEAL_COOLDOWN = 1.25
export const SHOOT_HOLD = .18
export const FAKE_DURATION = .16

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const distance = (a, b = RIM) => Math.hypot(a.x - b.x, a.z - b.z)
const angle = (p, q) => Math.atan2(q.x - p.x, q.z - p.z)
const outside = p => Math.abs(p.x) >= 6.6 || distance(p) >= ARC - 1e-8
const ready = p => p.action === 'idle' || p.action === 'run' || p.action === 'guard'
const attack = (s, i) => i % 2 === s.offense

// Reproducible decisions for replays and tests, independent of render frame rate.
function random(s) {
  s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0
  return s.seed / 4294967296
}

function event(s, type, player, text, points = 0) {
  // Don't let a bot's footwork hide a made shot or a possession change.
  if ((type === 'dash' || type === 'pass' || type === 'call') && s.event && s.t - s.event.time < .55) return
  s.event = { id: (s.event?.id ?? 0) + 1, type, player, text, points, time: s.t }
}

function player(character) {
  return {
    character, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, action: 'idle',
    actionTime: 0, dashCD: 0, stealCD: 0, callTime: 0, keys: 0
  }
}

function hold(s, index) {
  const p = s.players[index]
  s.ball = {
    kind: 'held', owner: index, target: -1, shooter: -1,
    assist: s.ball?.kind === 'pass' && s.ball.target === index ? s.ball.passer : -1,
    x: p.x, y: 1 + p.y, z: p.z, age: 0
  }
  p.callTime = 0
  s.plan = null
}

function checkBall(s, team) {
  s.offense = team
  s.clear = false
  s.clock = CLOCK
  s.players.forEach((p, i) => {
    // A button still down from the last possession is not a new shot or block.
    Object.assign(p, player(p.character), { keys: p.keys & SHOOT })
    const onOffense = attack(s, i)
    const slot = i >> 1
    p.x = [0, -5.4, 3.7][slot] * (onOffense ? 1 : .84)
    p.z = (onOffense ? [9.1, 6.5, 3.8] : [6.85, 5.2, 3.2])[slot]
    if (onOffense) p.yaw = angle(p, RIM)
  })
  // The defender can come before their assignment in the array.
  for (let i = 1 - team; i < s.players.length; i += 2) {
    s.players[i].yaw = angle(s.players[i], s.players[i ^ 1])
  }
  hold(s, team)
}

export function createGame({ characters = [0, 1], bot = false, bots, seed } = {}) {
  if (characters.length !== 2 && characters.length !== 6) throw new RangeError('Expected a 1v1 or 3v3 lineup')
  const s = {
    t: 0, elapsed: 0, phase: 'countdown', timer: 3, scores: [0, 0], winner: -1, event: null,
    seed: (seed ?? Math.random() * 4294967296) >>> 0,
    bots: characters.map((_, i) => Boolean(bots?.[i] ?? (bot && i !== 0))),
    stats: characters.map(() => ({points:0, assists:0, rebounds:0, steals:0, blocks:0})),
    players: characters.map(id => player([0, 1, 2].includes(id) ? id : 0))
  }
  checkBall(s, 0)
  return s
}

// The HUD and shot resolver share the same shot chart, including both corners.
export function shotChance(s, i) {
  const p = s.players[i]
  return SHOOTING[p.character][outside(p) ? 2 : distance(p) < 3.2 ? 0 : 1]
}

export function canDunk(s, i) {
  const p = s.players[i]
  return s.phase === 'play' && !s.clear && s.ball.owner === i && s.ball.kind === 'held' &&
    ready(p) && distance(p) <= DUNK_RANGE[p.character] + 1e-8
}

function action(p, name, duration) {
  p.action = name
  p.actionTime = duration
}

function claim(s, i, steal = false) {
  const p = s.players[i]
  const fumble = s.ball.kind === 'loose' && s.ball.shooter === -1
  const turnover = !attack(s, i)
  if (steal || (fumble && turnover)) s.stats[i].steals++
  else if (!fumble) s.stats[i].rebounds++
  const old = s.ball.owner
  if (old >= 0) action(s.players[old], 'stun', .38)
  if (steal || p.action === 'guard') action(p, 'idle', 0)
  if (turnover) {
    s.offense = i % 2
    s.clear = !outside(p)
  }
  if (turnover || !fumble) s.clock = CLOCK
  hold(s, i)
  const message = fumble ? '搶回球權' : steal ? '抄截成功' : '搶下籃板'
  const type = fumble ? 'recover' : steal ? 'steal' : 'rebound'
  event(s, type, i, s.clear ? message + ' · 先出三分線' : message)
}

function attemptSteal(s, i) {
  const p = s.players[i]
  const q = s.players[s.ball.owner]
  if (q.action === 'dash' || q.y > .1) return
  const d = distance(p, q)
  if (d < 1.35 && (d <= 1.02 || random(s) < .6)) claim(s, i, true)
}

// Directional passes prefer the teammate in the input cone. A neutral pass
// prioritizes a call, then the receiver with the most space.
export function receiver(s, i, input) {
  const p = s.players[i]
  let best = -Infinity
  let index = -1
  for (let j = i % 2; j < s.players.length; j += 2) {
    const q = s.players[j]
    if (j === i || !ready(q)) continue
    const dot = (input.x * (q.x - p.x) + input.z * (q.z - p.z)) / Math.max(.1, distance(p, q))
    const score = 10 * dot + (q.callTime > 0 ? 5 : 0) + Math.min(4, space(s, j))
    if (score > best) {
      index = j
      best = score
    }
  }
  return index
}

function pass(s, i, input) {
  const j = receiver(s, i, input)
  if (j < 0) return
  const p = s.players[i], q = s.players[j]
  p.yaw = angle(p, q)
  Object.assign(s.ball, {
    kind: 'pass', passer: i, target: j, owner: -1, age: 0, duration: .12 + distance(p, q) / 20,
    x: p.x, y: 1.3, z: p.z, startX: p.x, startZ: p.z
  })
  event(s, 'pass', i, '傳球')
}

function flyPass(s) {
  const b = s.ball
  const q = s.players[b.target]
  const t = Math.min(1, b.age / b.duration)
  b.x = b.startX + (q.x - b.startX) * t
  b.z = b.startZ + (q.z - b.startZ) * t
  b.y = 1.3 + 1.85 * t * (1 - t)
  for (let j = 1 - s.offense; j < s.players.length; j += 2) {
    const d = s.players[j]
    if (d.action === 'steal' && distance(d, b) < 1.2) return claim(s, j, true)
  }
  if (t === 1) hold(s, b.target)
}

function beginShot(s, i, dunk = false) {
  const p = s.players[i]
  const three = outside(p)
  const text = dunk ? '灌籃' : three ? '三分出手' : distance(p) < 3.2 ? '上籃' : '跳投'
  Object.assign(s.ball, {
    kind: 'gather', shooter: i, age: 0, points: three ? 3 : 2,
    chance: dunk ? 1 : shotChance(s, i), dunk, text, startX: p.x, startZ: p.z
  })
  p.yaw = angle(p, RIM)
  p.vx = p.vz = 0
  action(p, dunk ? 'dunk' : 'shoot', dunk ? .70 : .56)
}

function loose(s, x, y, z, direction, speed, vy) {
  const b = s.ball
  s.ball = {
    kind: 'loose', owner: -1, target: -1, shooter: b.shooter, age: 0, x, y, z,
    vx: Math.sin(direction) * speed, vz: Math.cos(direction) * speed, vy
  }
}

// A defender has to meet the ball while it rises, from in front of the
// shooter. The jump's ascent and landing both limit the reachable height.
function swat(s) {
  const b = s.ball
  const p = s.players[b.shooter]
  const forwardX = Math.sin(p.yaw), forwardZ = Math.cos(p.yaw)
  for (let j = 1 - s.offense; j < s.players.length; j += 2) {
    const q = s.players[j]
    if (q.action !== 'block' || q.actionTime > .55 || q.actionTime < .10) continue
    if ((q.x - p.x) * forwardX + (q.z - p.z) * forwardZ <= 0) continue
    if (distance(q, b) > [.86, .94, 1.04][q.character]) continue
    if (b.y - .12 > q.y + [2.40, 2.55, 2.70][q.character]) continue
    s.stats[j].blocks++
    event(s, 'block', j, '火鍋封阻')
    loose(s, b.x, b.y, b.z, p.yaw + Math.PI + (random(s) - .5), 4.1, 1.2)
    return true
  }
  return false
}

function gather(s) {
  const b = s.ball
  const p = s.players[b.shooter]
  const t = clamp(((b.dunk ? .70 : .56) - p.actionTime) / (b.dunk ? .37 : .16), 0, 1)
  const reach = .42 + (b.dunk ? .13 : .07) * t
  b.x = p.x + reach * Math.sin(p.yaw)
  b.z = p.z + reach * Math.cos(p.yaw)
  b.y = p.y + 1.6 + (b.dunk ? .73 : .46) * t
  if (t >= .5 && swat(s)) return
  if (t < 1) return
  const make = b.dunk || random(s) < b.chance
  const targetAngle = (random(s) - .5) * Math.PI * 1.16
  const duration = b.dunk ? .10 : .50 + distance(p) * .077
  Object.assign(b, {
    kind: 'shot', owner: -1, age: 0, make, duration, targetAngle,
    x: b.dunk ? 0 : b.x, y: b.dunk ? 3.25 : b.y, z: b.dunk ? RIM.z : b.z,
    endX: make ? 0 : Math.sin(targetAngle) * .22,
    endZ: RIM.z + (make ? 0 : Math.cos(targetAngle) * .22)
  })
  b.startX = b.x
  b.startY = b.y
  b.startZ = b.z
  event(s, 'shot', b.shooter, b.text)
}

// Once the shot clears the defender, D becomes a rebound jump.
export function blockable(b) {
  return b.kind === 'shot' && !b.dunk && b.age <= .15 && distance(b) > .40
}

function flyShot(s) {
  const b = s.ball
  const t = Math.min(1, b.age / b.duration)
  b.x = b.startX + (b.endX - b.startX) * t
  b.z = b.startZ + (b.endZ - b.startZ) * t
  b.y = b.startY + (RIM.y - b.startY) * t + 5.9 * b.duration ** 2 * t * (1 - t)
  if (blockable(b) && swat(s)) return
  if (t < 1) return
  if (!b.make) {
    event(s, 'miss', b.shooter, '沒進 · 搶籃板')
    return loose(s, b.x, b.y, b.z, b.targetAngle, 2.4 + random(s) * 2.4, .8 + random(s))
  }
  b.kind = 'made'
  b.age = 0
  b.vy = -3
  s.scores[s.offense] += b.points
  s.stats[b.shooter].points += b.points
  if (b.assist >= 0) s.stats[b.assist].assists++
  event(s, 'score', b.shooter, b.dunk ? '灌籃得分' : b.points === 3 ? '三分命中' : '兩分命中', b.points)
  if (s.scores[s.offense] >= WIN) {
    s.winner = s.offense
    s.phase = 'over'
  } else {
    s.phase = 'check'
    s.timer = 1.5
  }
}

function bounce(b, dt) {
  b.vy -= 12 * dt
  b.y += b.vy * dt
  if (b.y <= .12) {
    b.y = .12
    b.vy = -b.vy * .57
  }
}

function rebound(s, dt) {
  const b = s.ball
  bounce(b, dt)
  b.x += b.vx * dt
  b.z += b.vz * dt
  if (Math.abs(b.x) > 7.1) b.vx = -Math.sign(b.x) * Math.abs(b.vx) * .61
  if (b.z < .42 || b.z > 13.1) b.vz = (b.z < .42 ? 1 : -1) * Math.abs(b.vz) * .61
  b.vx *= Math.exp(-.65 * dt)
  b.vz *= Math.exp(-.65 * dt)
  let best = Infinity, index = -1
  for (const [i, p] of s.players.entries()) {
    if (p.action === 'stun' || p.action === 'shoot' || p.action === 'dunk') continue
    const jumping = p.action === 'rebound' || p.action === 'block'
    const reach = (p.character === 2 ? 2.06 : 1.86) + (jumping ? p.y + .33 : 0)
    if (b.y > reach || b.age < (b.shooter === -1 ? .25 : .17)) continue
    const d = distance(b, p) - (jumping ? .32 : 0)
    if (d < best && (d < 1.05 || b.age > 4)) {
      index = i
      best = d
    }
  }
  if (index !== -1) claim(s, index)
}

function dash(s, i, x, z) {
  const p = s.players[i]
  if (Math.hypot(x, z) < .15) {
    // A neutral crossover cuts toward the rim through the open side.
    const yaw = angle(p, s.ball.owner === i ? RIM : s.ball) + (s.ball.owner === i ? (p.x >= 0 ? .48 : -.48) : 0)
    x = Math.sin(yaw)
    z = Math.cos(yaw)
  }
  const speed = (p.character === 0 ? 10.6 : 9.8) / Math.hypot(x, z)
  p.vx = x * speed
  p.vz = z * speed
  p.yaw = Math.atan2(x, z)
  p.dashCD = DASH_COOLDOWN[p.character]
  action(p, 'dash', .27)
  if (!s.bots[i]) event(s, 'dash', i, s.ball.owner === i ? '變向突破' : '衝刺')
}

const SHOOT = 1, DASH = 2, STEAL = 4, PASS = 8, DUNK = 16
function control(s, i, input, dt) {
  const p = s.players[i]
  const keys = (input.shoot ? SHOOT : 0) | (input.dash ? DASH : 0) | (input.steal ? STEAL : 0) |
    (input.pass ? PASS : 0) | (input.dunk ? DUNK : 0)
  const press = keys & ~p.keys
  p.keys = keys
  let x = Number.isFinite(input.x) ? clamp(input.x, -1, 1) : 0
  let z = Number.isFinite(input.z) ? clamp(input.z, -1, 1) : 0
  const length = Math.max(1, Math.hypot(x, z))
  x /= length
  z /= length
  const b = s.ball
  const onBall = b.owner === i
  const defending = !attack(s, i)
  // Resolve the release before reading new commands. A pass or crossover
  // can arrive on the very same tick as the end of a pump fake.
  if (p.action === 'aim' && !input.shoot) {
    action(p, 'fake', FAKE_DURATION)
    event(s, 'fake', i, '投籃假動作')
  }
  if (p.action === 'fake' && (Math.hypot(x, z) > .15 || (press & (PASS | DASH | DUNK | SHOOT)))) {
    action(p, 'idle', 0)
  }
  if (ready(p)) {
    if ((press & PASS) && onBall && s.players.length > 2) {
      pass(s, i, {x, z})
    } else if ((press & DASH) && p.dashCD <= 0) {
      dash(s, i, x, z)
    } else if (onBall && (press & (DUNK | SHOOT))) {
      if (s.clear) event(s, 'clear', i, '請先退到三分線外')
      else if (press & DUNK) {
        if (canDunk(s, i)) beginShot(s, i, true)
        else event(s, 'range', i, '太遠了 · 靠近籃框再灌籃')
      } else {
        action(p, 'aim', SHOOT_HOLD)
        p.vx = p.vz = 0
      }
    } else if ((press & SHOOT) && (b.kind === 'loose' || b.kind === 'shot')) {
      const early = defending && b.kind === 'shot' && blockable(b)
      action(p, early ? 'block' : 'rebound', .58)
    } else if (defending) {
      if (press & SHOOT) action(p, 'block', .58)
      else if ((press & (STEAL | PASS)) && p.stealCD <= 0 && (b.kind === 'held' || b.kind === 'pass')) {
        p.stealCD = STEAL_COOLDOWN
        p.yaw = angle(p, b)
        action(p, 'steal', .42)
      }
    } else if ((press & PASS) && s.players.length > 2 && !onBall) {
      p.callTime = 1.6
      event(s, 'call', i, '要球')
    }
  }
  // Count the first pressed tick too. Only a new press can start another shot.
  if (p.action === 'aim') {
    p.actionTime -= dt
    if (p.actionTime <= 1e-8) beginShot(s, i)
  }
  // Queue a fresh press through the end of a dash or an incoming pass.
  if ((press & SHOOT) && (p.action === 'dash' || s.ball.target === i)) p.keys &= ~SHOOT
  if (p.action === 'dash') return
  const mobile = ready(p)
  const guarding = mobile && defending && input.guard && b.kind !== 'loose' && b.kind !== 'shot'
  const jumping = p.action === 'block' || p.action === 'rebound'
  const speed = SPEED[p.character] * (onBall ? .94 : 1) * (guarding ? .58 : mobile ? 1 : jumping ? .35 : 0)
  // Friction and acceleration are continuous across variable frame times.
  const response = 1 - Math.exp(-dt * (mobile ? 17 : jumping ? 8 : 33))
  p.vx += (speed * x - p.vx) * response
  p.vz += (speed * z - p.vz) * response
  if (guarding) {
    p.action = 'guard'
    p.yaw = angle(p, b.owner >= 0 ? s.players[b.owner] : b)
  } else if (mobile) {
    const running = Math.hypot(p.vx, p.vz) > .25
    p.action = running ? 'run' : 'idle'
    const faceBall = !onBall && (s.ball.target === i || (!attack(s, i) && distance(p, s.ball) < 3.3))
    p.yaw = running && !faceBall ? Math.atan2(p.vx, p.vz) : angle(p, onBall ? RIM : s.ball)
  } else if (jumping) p.yaw = angle(p, s.ball)
  else if (p.action === 'aim') p.yaw = angle(p, RIM)
}

function animate(p, dt) {
  p.dashCD = Math.max(0, p.dashCD - dt)
  p.stealCD = Math.max(0, p.stealCD - dt)
  p.callTime = Math.max(0, p.callTime - dt)
  if (p.actionTime > 0 && p.action !== 'aim') {
    p.actionTime = Math.max(0, p.actionTime - dt)
    if (p.actionTime === 0) action(p, 'idle', 0)
  }
  p.y = 0
  if (p.action === 'dunk' || p.action === 'shoot' || p.action === 'block' || p.action === 'rebound') {
    const dunk = p.action === 'dunk', shoot = p.action === 'shoot'
    const t = p.actionTime / (dunk ? .70 : shoot ? .56 : .58)
    p.y = 4 * t * (1 - t) * (dunk ? .92 : shoot ? .50 : .79)
  }
}

// Resolve fresh steals after both teams have acted. A pass and an attempted
// interception on the same tick must behave identically for either team.
function defendDribble(s) {
  const p = s.players[s.ball.owner]
  for (let i = 1 - s.offense; i < s.players.length; i += 2) {
    const q = s.players[i]
    if (q.action === 'steal' && q.actionTime === .42) {
      attemptSteal(s, i)
      if (s.players[s.ball.owner] !== p) return
    }
    if (q.action !== 'guard' || (p.action !== 'run' && p.action !== 'dash')) continue
    const d = distance(p, q)
    if (d > 1.10 || d < .001) continue
    const x = (q.x - p.x) / d, z = (q.z - p.z) / d
    const approach = p.vx * x + p.vz * z
    // Only a driver moving into the defender can lose the ball. A defender
    // shuffling into a stationary player or chasing a retreat cannot strip it.
    if (approach < Math.max(.85, Math.hypot(p.vx, p.vz) * .35) ||
        approach <= q.vx * x + q.vz * z) continue
    const direction = Math.atan2(x, z) + (random(s) < .5 ? -1 : 1) * 1.78
    loose(s, p.x + x * .36, .87, p.z + z * .36, direction, 5.1, 1.9)
    p.vx = -1.5 * x
    p.vz = -1.5 * z
    action(p, 'stun', .38)
    event(s, 'loose', i, '防守擋下 · 搶球')
    return
  }
}

function movePlayers(s, dt) {
  for (const p of s.players) {
    if (p.action === 'dunk') {
      if (s.ball.kind === 'gather' && s.players[s.ball.shooter] === p) {
        const t = clamp((.7 - p.actionTime) / .37, 0, 1)
        p.x = s.ball.startX * (1 - t) - Math.sin(p.yaw) * .55 * t
        p.z = s.ball.startZ * (1 - t) + (RIM.z - Math.cos(p.yaw) * .55) * t
      }
      continue
    }
    p.x += p.vx * dt
    p.z += p.vz * dt
  }
  if (s.ball.kind === 'held') defendDribble(s)
  // Soft shoulder contact. A crossover reduces the effective width briefly.
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i]
    for (let j = i + 1; j < s.players.length; j++) {
      const q = s.players[j]
      if (p.action === 'dunk' || q.action === 'dunk') continue
      const d = distance(p, q)
      const width = p.action === 'dash' || q.action === 'dash' ? .47 : .84
      if (d >= width) continue
      const dx = (width - d) * (d < .001 ? 1 : (p.x - q.x) / d)
      const dz = (width - d) * (d < .001 ? 0 : (p.z - q.z) / d)
      // Keep the shooter's planted feet on the same side of the arc.
      const weight = p.action === 'aim' || p.action === 'shoot' ? 0 :
        q.action === 'aim' || q.action === 'shoot' ? 1 :
        s.ball.owner === i ? .72 : s.ball.owner === j ? .28 : .5
      p.x += dx * weight
      p.z += dz * weight
      q.x -= dx * (1 - weight)
      q.z -= dz * (1 - weight)
    }
  }
  for (const p of s.players) {
    p.x = clamp(p.x, -7.12, 7.12)
    p.z = clamp(p.z, .42, 13.1)
  }
}

function moveBall(s, dt) {
  const b = s.ball
  b.age += dt
  if (b.kind === 'gather') gather(s)
  else if (b.owner >= 0) {
    const p = s.players[b.owner]
    b.x = p.x
    b.z = p.z
    b.y = 1 + p.y
  } else if (b.kind === 'pass') flyPass(s)
  else if (b.kind === 'shot') flyShot(s)
  else if (b.kind === 'loose') rebound(s, dt)
  if (s.clear && s.ball.owner >= 0 && outside(s.players[s.ball.owner])) {
    s.clear = false
    s.players[s.ball.owner].keys &= ~SHOOT
    event(s, 'clear', s.ball.owner, '已出線 · 可以進攻')
  }
}

function space(s, i) {
  let gap = Infinity
  for (let j = 1 - i % 2; j < s.players.length; j += 2) {
    gap = Math.min(gap, distance(s.players[j], s.players[i]))
  }
  return gap
}

function seek(p, x, z, speed = 1) {
  const gain = speed / Math.max(.65, Math.hypot(x - p.x, z - p.z))
  return { x: (x - p.x) * gain, z: (z - p.z) * gain }
}

function botOffense(s, i) {
  const p = s.players[i], b = s.ball
  if (p.action === 'aim') return { shoot: true }
  if (!s.plan) {
    const side = p.x > 1 ? 1 : p.x < -1 ? -1 : random(s) < .5 ? -1 : 1
    const deep = random(s) < [.34, .60, .10][p.character]
    s.plan = {
      x: deep ? side * (3 + random(s) * 2.8) : side * (.5 + random(s) * 3),
      z: 2.1 + random(s) * 3.15, deep,
      delay: 1.2 + random(s) * 1.6,
      pass: random(s) < .52
    }
  }
  const plan = s.plan
  if (!ready(p)) return {}
  if (s.players.length > 2 && b.age > .24 && s.clock > 1.3) {
    const j = receiver(s, i, { x: 0, z: 0 })
    if (j >= 0) {
      const q = s.players[j]
      const open = space(s, j) > 2 || space(s, i) < 1.6
      if (q.callTime > 0 || (s.clear && outside(q)) ||
          (!s.clear && b.age > 1.15 && plan.pass && open && s.clock > 5)) return { pass: true }
    }
  }
  if (s.clear) {
    const dir = angle(RIM, p)
    return seek(p, Math.sin(dir) * 7.6, RIM.z + Math.max(1.5, Math.cos(dir) * 7.6))
  }
  if (plan.deep) plan.z = RIM.z + Math.sqrt(7.22 ** 2 - plan.x ** 2)
  const gap = space(s, i)
  if (canDunk(s, i)) return { dunk: true }
  if (s.clock < .98 ||
      (b.age > plan.delay && (gap > 1.52 || b.age > plan.delay + 1.2))) {
    return { shoot: true }
  }
  let goal = seek(p, plan.x, plan.z, .83)
  if (!plan.deep && (b.age > plan.delay || distance(p, plan) < .58)) goal = seek(p, RIM.x, RIM.z, .85)
  for (let j = 1 - s.offense; j < s.players.length; j += 2) {
    const q = s.players[j]
    if (q.action !== 'guard' || distance(q, p) > 2.15) continue
    // Cut across a planted defender before turning toward the basket.
    const dx = q.x - p.x, dz = q.z - p.z
    if (goal.x * dx + goal.z * dz < .15) continue
    const side = dz * goal.x > dx * goal.z ? 1 : -1
    goal = seek(p, p.x + dz * side, p.z - dx * side)
    break
  }
  if (gap < 1.85 && b.age > .5 && p.dashCD === 0 && Math.hypot(goal.x, goal.z) > .5) goal.dash = true
  return goal
}

function botInput(s, i, dt) {
  const p = s.players[i], b = s.ball
  if (b.kind === 'loose') {
    const input = seek(p, b.x + b.vx * .27, b.z + b.vz * .27, .94)
    input.shoot = b.age > .24 && b.y > 1.95 && b.vy < 0 && distance(p, b) < 1.9
    return input
  }
  if (b.kind === 'shot') {
    return seek(p, Math.sign(p.x || i - .5) * .9, RIM.z + 1.7, .72)
  }
  if (b.owner === i && b.kind === 'held') return botOffense(s, i)
  if (attack(s, i)) {
    if (b.target === i) return {}
    // Keep three passing lanes spaced, with the weak-side wing cutting in.
    const wave = Math.sin(s.t * 1.35 + i)
    switch (i >> 1) {
      case 0: return seek(p, -b.x * .46, 8.78 + .45 * wave, .75)
      case 1: return seek(p, -5.62 + wave, 5.8 + wave * 1.5, .72)
      default: return seek(p, b.x > 2 ? -1.5 : 2.05 + wave, 3.2 + wave, .65)
    }
  }
  const mark = s.players[i ^ 1]
  const onBall = b.owner === (i ^ 1)
  const cushion = onBall ? 1.35 : 1.86
  const d = Math.max(cushion, distance(mark))
  const input = seek(p, mark.x * (1 - cushion / d), mark.z + (RIM.z - mark.z) * cushion / d, onBall ? .78 : .68)
  if (ready(p)) {
    if (b.kind === 'pass' && b.age > .075 && distance(p, b) < 1.65 && !p.stealCD) {
      input.steal = random(s) < dt * 1.8
    } else if (b.kind === 'gather' && b.age > .065 && distance(p, b) < 1.65) {
      input.shoot = random(s) < dt * (b.dunk ? 2 : 3.4)
    } else if (onBall && distance(p, mark) < 1.95) {
      input.guard = !s.clear && Math.cos(s.t * 2.6 + i) > -.18
      if (mark.action === 'aim' || mark.action === 'fake') input.shoot = random(s) < dt * 1.2
      else if (b.age > .24 && distance(p, mark) < 1.32 && !p.stealCD) input.steal = random(s) < dt * .65
    }
  }
  return input
}

function tick(s, inputs, dt) {
  if (s.phase === 'over') return
  s.t += dt
  for (const p of s.players) animate(p, dt)
  if (s.phase !== 'play') {
    for (const [i, p] of s.players.entries()) {
      if (!inputs[i]?.shoot) p.keys &= ~SHOOT
      p.vx = p.vz = 0
      if (ready(p) || p.action === 'aim') action(p, 'idle', 0)
    }
    s.timer = Math.max(0, s.timer - dt)
    if (s.ball.kind === 'made') bounce(s.ball, dt)
    if (s.timer < 1e-8) {
      if (s.phase === 'check') checkBall(s, 1 - s.offense)
      s.phase = 'play'
      s.timer = 0
    }
    return
  }
  s.elapsed += dt
  const controls = s.players.map((_, i) => s.bots[i] ? botInput(s, i, dt) : inputs[i] ?? {})
  for (let i = 0; i < s.players.length; i++) control(s, i, controls[i], dt)
  movePlayers(s, dt)
  moveBall(s, dt)
  // A shot gathered before the buzzer still counts.
  if (s.ball.kind === 'held' || s.ball.kind === 'pass' || (s.ball.kind === 'loose' && s.ball.shooter === -1)) {
    s.clock = Math.max(0, s.clock - dt)
    if (s.clock < 1e-8) {
      s.clock = 0
      s.phase = 'check'
      s.timer = 1.3
      const responsible = s.ball.owner >= 0 ? s.ball.owner : s.ball.target >= 0 ? s.ball.target : s.offense
      event(s, 'turnover', responsible, '進攻超時 · 交換球權')
    }
  }
}

export function step(s, inputs = [], dt = STEP) {
  if (!Number.isFinite(dt) || dt <= 0 || s.phase === 'over') return
  // Retain edge-triggered controls even if a frame spans multiple ticks.
  while (dt > 1e-8) {
    const slice = Math.min(dt, STEP)
    tick(s, inputs, slice)
    dt -= slice
  }
}
