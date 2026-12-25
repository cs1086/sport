// The host and every camera reconstruct the same path from five off-bat
// measurements. Samples stay local, even on an 18-player connection.
export const WALL = 100
export const WALL_HEIGHT = 3.42
export const POLE = WALL / Math.SQRT2
export const SIDE_HEIGHT = 2.28
// Walk clockwise from the first-base pole, behind home, to the other pole.
// The ball and the stadium use the very same padded-wall segments.
export const SIDELINES = [[POLE, POLE], [POLE, 49], [12, -9.71], [6, -14],
  [-6, -14], [-12, -9.71], [-POLE, 49], [-POLE, POLE]]
const faces = SIDELINES.slice(1).map(([x,y], i) => {
  const [u,v] = SIDELINES[i]
  const len = Math.hypot(x-u,y-v)
  const nx = (v-y)/len, ny = (x-u)/len
  return { nx, ny, limit: nx*x + ny*y }
})
// Keep a player's centre a shoulder width inside the padded wall, while
// retaining tangential motion on a running catch or a sliding dive.
export function stayInside(f, clearance=.38) {
  const limit=WALL-clearance
  const length=Math.hypot(f.x,f.y)
  if(length>limit){f.x*=limit/length;f.y*=limit/length}
  if(Math.abs(f.x)<=f.y&&length<POLE-clearance)return
  for(const face of faces){
    const {nx,ny,limit}=face
    const past=nx*f.x+ny*f.y-limit+clearance
    if(past>0){f.x-=nx*past;f.y-=ny*past}
  }
}

export const PHYSICS_STEP = 1 / 120
export const GRAVITY = 9.81
export const BASE_OFFSET = 19.4
const RADIUS = .037
const RAD = Math.PI / 180
const RPM = 2 * Math.PI / 60
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const mix = (a, b, t) => a + (b - a) * t

export function fieldHeight(x, y) {
  return Math.max(.006, .188 * clamp((2.84 - Math.hypot(x, y - 18.44)) / 1.52, 0, 1))
}

// Match the apron, base cutouts, chalk lanes and warning track in venue.js.
export function onClay(x, y) {
  x = Math.abs(x)
  return x * x + y * y < 4.21 ** 2 || x * x + y * y >= 95 ** 2 ||
    x > POLE - 3.9 || x - y > 21.71 - 3.9 * Math.SQRT2 ||
    (y <= BASE_OFFSET && Math.abs(x - y) < 1.5) ||
    (x - BASE_OFFSET) ** 2 + (y - BASE_OFFSET) ** 2 < 3.87 ** 2 ||
    x * x + (y - 18.44) ** 2 < 2.87 ** 2 ||
    (x + y >= 36.83 && x * x + (y - 18.44) ** 2 <= 28.1 ** 2)
}

import {handSign} from './delivery.mjs?v=sport46'

// Aim is in strike-zone units. The height of the ball above the barrel
// raises the launch angle and adds backspin. Early contact pulls toward the hitter's side.
export function strikeBall(pitch, aim, power, timing, quality) {
  const [x, y] = pitch.aim
  const under = y - aim[1], across = x - aim[0]
  const attack = 2 + power * 26 - y * 3 - (pitch.type==='sinker'?5:pitch.type==='split'?3:0)
  const loft = clamp(attack + under * 60, -48, 72)
  const sign=handSign(pitch.batHand)
  const spray = (timing * 1.03 - .30 * (1 - power))*sign + x * .27 + across * .32
  const energy = .39 + .61 * clamp(quality, 0, 1) ** .53
  const speed = (24.5 + power * 22 + 19 * power * (1-power) + (pitch.speed - 140) * .043) * energy
  const spin = clamp((loft - 4) * 84 + under * 1750 + (pitch.type === 'curve' ? 300 : 0), -2600, 3900)
  const side = clamp(1400 * timing * sign + across * 1200, -1850, 1850)
  return { speed, loft, spray, spin, side }
}

export function deadenBall(pitch, aim, quality) {
  const speed = 8.5 + (1 - quality) * 2.6 + (pitch.speed - 145) * .014
  return { speed, loft: -10 + 6 * (pitch.aim[1] - aim[1]),
    spray: clamp(aim[0] * .83, -.75, .75), spin: -350, side: 0 }
}

// Just the edge of the barrel made contact. A glancing blow sheds speed
// and deflects to the pull side on an early swing, the other way when late.
// A square contact that hooks foul keeps its original launch unchanged.
export function glanceBall(pitch, aim, power, timing, bunt = false) {
  const across = pitch.aim[0] - aim[0], under = pitch.aim[1] - aim[1]
  const sign=handSign(pitch.batHand)
  const side = Math.sign(bunt ? aim[0] + across * .42 : timing*sign + across * .68 + pitch.aim[0] * .2) || -sign
  if (bunt) {
    return { speed: 6.1 + Math.abs(across) * 1.2, loft: clamp(-9 + under * 24, -32, 24),
      spray: side * (1.02 + Math.min(.42, Math.abs(across) * .33)), spin: -270, side: 0 }
  }
  const loft = clamp(12 + power * 19 + under * 39, -33, 53)
  const angle = 50 + Math.min(34, 17 * Math.abs(timing) + 14 * Math.abs(across) + 8 * power)
  return { speed: 12.6 + 12.5 * power + (pitch.speed - 140) * .045, loft, spray: side * angle * RAD,
    spin: clamp(loft * 68, -1600, 2450), side: side * (990 + power * 480) }
}

// Depth behind a side rail, in metres. Follow the two banks of seats
// and the front of the upper deck until the ball drops into the crowd.
function standsHeight(depth) {
  if (depth < 1) return SIDE_HEIGHT + .85
  if (depth < 10.88) return SIDE_HEIGHT + 1.37 + (depth - 1) * .405 / .815
  if (depth < 12.25) return 13.06
  return 14.42 + (depth - 12.25) * .46 / .782
}

const cache = new Map()
export function trajectory(from, launch) {
  const { speed, loft, spray, spin, side } = launch
  const key = [from.x, from.y, from.z, speed, loft, spray, spin, side].join(',')
  const path = cache.get(key)
  if (path) return path
  const result = integrate(from, launch)
  if (cache.size >= 6) cache.delete(cache.keys().next().value)
  cache.set(key, result)
  return result
}

function integrate({ x, y, z }, { speed, loft, spray, spin, side }) {
  let horizontal = speed * Math.cos(loft * RAD)
  let vx = horizontal * Math.sin(spray), vy = horizontal * Math.cos(spray)
  let vz = speed * Math.sin(loft * RAD)
  let t = 0, rolling = false, ground = null, wall = null, homer = false
  let overRail = false, seats = null
  const points = [{ t, x, y, z }], impacts = []
  const turns = []
  let bounces = 0, rolledAt = null, apex = z, fairPoint = null
  let remaining = PHYSICS_STEP

  // Split a step at each impact. Preserve the exact knot for slow-motion
  // sampling and for deciding whether the ball cleared the top of the wall.
  while (t < 15) {
    const dt = remaining
    horizontal = Math.hypot(vx, vy)
    const h = Math.max(horizontal, .001)
    let ax, ay, az
    if (rolling) {
      // Rolling resistance brings the ball fully to rest. The mound's
      // sloping shoulders affect a slow roller more than a hard grounder.
      const braking = (onClay(x, y) ? 1.72 : 2.55) + .009 * horizontal ** 2
      if (horizontal <= braking * dt) break
      ax = -braking * vx / h - GRAVITY * (fieldHeight(x + .05, y) - fieldHeight(x - .05, y)) * 10
      ay = -braking * vy / h - GRAVITY * (fieldHeight(x, y + .05) - fieldHeight(x, y - .05)) * 10
      az = 0
    } else {
      const v = Math.hypot(horizontal, vz)
      const drag = v * (.0058 + .0016 * clamp((32 - v) / 12, 0, 1))
      const lift = v * spin * 1.08e-6
      const curve = v * side * 1.03e-6
      // Lift and side force are perpendicular to the instantaneous velocity.
      ax = -drag * vx - lift * vz * vx / h + curve * vy
      ay = -drag * vy - lift * vz * vy / h - curve * vx
      az = -GRAVITY - drag * vz + lift * horizontal
    }
    const dx = (vx + ax * dt / 2) * dt, dy = (vy + ay * dt / 2) * dt
    const dz = (vz + az * dt / 2) * dt
    let fraction = 1, impact = ''
    const floor = fieldHeight(x + dx, y + dy) + RADIUS
    if (!overRail && !rolling && z + dz <= floor && dz < 0) {
      fraction = clamp((floor - z) / dz, .0001, 1)
      impact = 'ground'
    }
    if (!overRail && (x + dx) ** 2 + (y + dy) ** 2 >= WALL ** 2 && x * dx + y * dy > 0) {
      const a = dx * dx + dy * dy, b = x * dx + y * dy
      const edge = (Math.sqrt(b * b + a * (WALL * WALL - x * x - y * y)) - b) / a
      if (edge <= fraction) {
        fraction = Math.max(0, edge)
        impact = 'wall'
      }
    }
    let padding = null
    if (homer) {
      // A fair ball scores at the plane of the wall. Track the trip into
      // the stands separately from the projected field-level distance.
      const depth=Math.max(0,Math.hypot(x+dx,y+dy)-WALL)
      const eye=Math.abs(x+dx)<10&&depth<10
      const occupied=eye?9.05:WALL_HEIGHT+1.24+Math.max(0,depth-1)*.405/.815
      if(!seats&&z+dz<=occupied)seats={t:t+dt,x:x+dx,y:y+dy,z:z+dz}
      if(z+dz<=RADIUS&&dz<0){
        fraction=clamp((RADIUS-z)/dz,.0001,1)
        impact='carry'
      }
    } else if (overRail) {
      let depth = 0
      for (const { nx, ny, limit } of faces) depth = Math.max(depth, nx*(x+dx) + ny*(y+dy) - limit)
      if (z + dz <= standsHeight(depth)) impact = 'seats'
    } else if (Math.abs(x+dx) > y+dy) {
      for (const face of faces) {
        const { nx, ny, limit } = face
        const travel = nx*dx + ny*dy
        if (travel <= 0) continue
        const edge = (limit - nx*x - ny*y) / travel
        if (edge <= fraction) {
          fraction = Math.max(0, edge)
          impact = 'wall'
          padding = face
        }
      }
    }
    const elapsed = dt * fraction
    // World-space rotation vectors for the seams, in the renderer's
    // (x, height, -y) coordinates. In flight use spin in rpm, then roll
    // without slip on the actual path, including a reversal off the wall.
    const scale = rolling ? -1 / RADIUS : spin * RPM / h
    turns.push(dy * fraction * scale, rolling ? 0 : -side * RPM * elapsed, dx * fraction * scale)
    remaining = dt - elapsed
    if (remaining < 1e-9) remaining = PHYSICS_STEP
    t += elapsed
    x += dx * fraction
    y += dy * fraction
    z = rolling || impact === 'ground' ? fieldHeight(x, y) + RADIUS : z + dz * fraction
    apex = Math.max(z, apex)
    vx += ax * elapsed
    vy += ay * elapsed
    vz += az * elapsed
    const point = { t, x, y, z }
    // The line joining first to second (or third to second) lies on
    // |x| + y = 2 * BASE_OFFSET. A roller can spin across the foul line
    // before that plane. A fly beyond it is judged at first impact.
    if (!fairPoint && Math.abs(x) + y >= 2 * BASE_OFFSET) {
      if (ground) {
        const prev = points.at(-1)
        const side = Math.sign(x)
        const start = prev.y + side * prev.x
        const u = (2 * BASE_OFFSET - start) / (y + side * x - start)
        fairPoint = { x: mix(prev.x, x, u), y: mix(prev.y, y, u), t: mix(prev.t, t, u) }
      } else if (impact) fairPoint = point
    }
    points.push(point)
    if(impact==='carry')break
    if (impact === 'seats') {
      seats = point
      break
    } else if (impact === 'wall') {
      wall ??= point
      if (padding) {
        fairPoint ??= point
        if (z - RADIUS > SIDE_HEIGHT) {
          overRail = true
          continue
        }
      } else if (!ground && z - RADIUS > WALL_HEIGHT) {
        homer = overRail = true
        continue
      }
      // Reflect the normal component off the padding, preserving the
      // direction along the fence. A carom is no longer a catchable fly.
      const nx = padding ? padding.nx : x / WALL, ny = padding ? padding.ny : y / WALL
      const normal = vx * nx + vy * ny
      impacts.push({ ...point, surface: 'wall', strength: Math.min(1, normal / 24) })
      vx = .82 * vx - 1.30 * normal * nx
      vy = .82 * vy - 1.30 * normal * ny
      vz *= .74
      spin *= .36
      side *= -.4
    } else if (impact === 'ground') {
      ground ??= point
      bounces++
      const dirt = onClay(x, y)
      if (Math.abs(vz) > 2) impacts.push({ ...point, surface: dirt ? 'clay' : 'grass', strength: Math.min(1, Math.abs(vz) / 14) })
      const bounce = (dirt ? .52 : .39) * clamp(1 - Math.abs(vz) * .009, .65, 1)
      // A steep hit loses more forward speed. Backspin makes the first
      // hop check up, topspin lets a ground ball skip through the dirt.
      const loss = (dirt ? .09 : .155) + Math.min(.42, Math.abs(vz) * .02) + spin * .000027
      vx *= 1 - loss
      vy *= 1 - loss
      vz *= -bounce
      spin *= .28
      side *= .35
      if (vz < .82) {
        vz = 0
        rolledAt = t
        rolling = true
      }
    }
    if (!rolling) {
      spin *= 1 - elapsed * .047
      side *= 1 - elapsed * .047
    }
  }

  const end = points.at(-1)
  function at(time, orient) {
    let lo = 0, hi = points.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (points[mid].t <= time) lo = mid
      else hi = mid
    }
    const a = points[lo], b = points[hi]
    const f = clamp((time - a.t) / (b.t - a.t), 0, 1)
    if (orient) orient(turns, lo, f)
    if (f >= 1) return { x: b.x, y: b.y, z: b.z }
    return { x: mix(a.x, b.x, f), y: mix(a.y, b.y, f), z: mix(a.z, b.z, f) }
  }
  return { at, apex, ground, wall, seats, homer, rolledAt, bounces, impacts, end, fairPoint: fairPoint ?? end }
}
