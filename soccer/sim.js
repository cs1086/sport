// Fixed 60 Hz simulation. X is the direction of attack, Z points toward the camera.
export const FIELD = { width: 30, depth: 18, radius: .17, goalWidth: 5.6, goalHeight: 2.25 }
const X = FIELD.width / 2, Z = FIELD.depth / 2, G = FIELD.goalWidth / 2, R = FIELD.radius
const dt = 1 / 60, gravity = 13
const clamp = (v, low, high) => Math.max(low, Math.min(high, v))
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const inCorner = p => Math.abs(p.x) > X-1.5 && Math.abs(p.z) > Z-1.5
const dir = team => team === 0 ? 1 : -1
const heading = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
const axis = x => Number.isFinite(x) ? clamp(x, -1, 1) : 0
function random(g) {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0
  return g.seed / 4294967296
}

function event(g, kind, text, player) {
  g.event = {id: g.event.id + 1, kind, text, player}
}
function act(p, action, seconds) {
  p.action = action
  p.duration = seconds
  p.left = seconds
  p.anim = p.charge = 0
}
function player(i, role) {
  const team = i % 2, sign = dir(team), slot = i >> 1
  return {
    character: role, keeper: i >= 6, team,
    x: -sign * [3, 5, 8.7, 14.12][slot], z: sign * [0, -4.7, 2.1, 0][slot],
    y: 0, vx: 0, vz: 0, angle: sign * Math.PI / 2,
    action: 'idle', anim: 0, left: 0, duration: 0, charge: 0, cooldown: 0,
    tackleCD: 0, keys: 0, call: 0, own: 0, shield: .25, trapped: false
  }
}
function possession(g, i, shield = .45) {
  const p = g.players[i], b = g.ball
  b.assist = b.kind === 'pass' && b.last % 2 === p.team ? b.last : -1
  b.owner = b.last = i
  b.target = -1
  b.kind = 'held'
  b.kickoff = false
  b.age = 0
  p.own = p.call = p.charge = 0
  p.shield = shield
  g.plan = {until: .24 + random(g) * .42, aim: random(g) < .5 ? 1 : -1, power: .3 + random(g) * .5}
}
function setup(g, team) {
  g.players.forEach((p,i) => Object.assign(p, player(i, p.character)))
  const kicker = [team,team+2,team+4].find(i=>!g.bots[i]) ?? team
  const p = g.players[kicker]
  if (kicker !== team) {
    g.players[team].x = p.x
    g.players[team].z = p.z
  }
  p.x = -dir(team) * .55
  p.z = 0
  g.ball = {x:0, y:R, z:0, vx:0, vy:0, vz:0}
  possession(g, kicker, g.bots[kicker] ? .95 : 1.65)
  g.ball.kickoff = true
  g.phase = 'ready'
  g.timer = g.time === 0 ? 2.5 : 1.25
}
export function createGame({characters = [], bots = [], seed} = {}) {
  const players = Array.from({length:8}, (_,i) =>
    player(i, i >= 6 ? 2 : [0,1,2].includes(characters[i]) ? characters[i] : i >> 1))
  const g = {
    players, bots: players.map((p,i) => p.keeper || (bots[i] ?? i !== 0)),
    stats: players.map(() => ({goals:0, assists:0, shots:0, tackles:0, saves:0, passes:0})),
    score:[0,0], time:0, winner:-1, event:{id:0, kind:'ready', text:'準備開球', player:0},
    seed:(seed ?? Math.random()*4294967296) >>> 0
  }
  const human = g.bots.findIndex(bot=>!bot)
  setup(g,human<0 ? 0 : human%2)
  g.event.player = g.ball.owner
  return g
}

// Choose by heading, with a small bias toward a forward pass. Calling overrides
// the target for an AI teammate but never takes over another player's controls.
export function receiver(g, i, input = {}) {
  const p = g.players[i]
  let best = -Infinity, result = -1
  const ax = axis(input.x), az = axis(input.z), len = Math.hypot(ax, az)
  for (let j = p.team; j < 6; j += 2) {
    if (j === i) continue
    const q = g.players[j], d = Math.max(.1, dist(p,q))
    const dot = (ax*(q.x-p.x) + az*(q.z-p.z)) / (d * Math.max(.001, len))
    // After a turnover in the corner, find another outlet until that player
    // moves again. A human passer can always choose either teammate.
    const request = q.trapped ? -64 : q.call * 12
    const score = (g.bots[i] ? request : 0) + (len > .1 ? dot * 12 : 0)
      + dir(p.team)*(q.x-p.x)*.24 - .18*d - Number(q.action === 'stun')*10
    if (score > best) {best = score; result = j}
  }
  return result
}

function launch(g, i, x, z, speed, up, target) {
  const p = g.players[i], b = g.ball
  p.angle = Math.atan2(x - p.x, z - p.z)
  const dx = Math.sin(p.angle), dz = Math.cos(p.angle)
  Object.assign(b, {
    kind:target === -1 ? 'shot' : 'pass', age:0, owner:-1, target, last:i,
    x:p.x + dx*.43, y:R, z:p.z + dz*.43, vx:speed*dx, vy:up, vz:speed*dz
  })
  act(p,'kick',.36)
}
function pass(g, i, target) {
  const p = g.players[i], q = g.players[target]
  const speed = p.character === 1 ? 16.8 : 15.3
  const travel = dist(p,q)/speed
  const x = clamp(q.x + q.vx*travel*.68, -X+.8, X-.8)
  const z = clamp(q.z + q.vz*travel*.68, -Z+.8, Z-.8)
  launch(g, i, x, z, speed, Math.min(3.5, travel*4.3), target)
  g.stats[i].passes++
  event(g,'pass','傳球',i)
}
function shoot(g, i, input) {
  const p = g.players[i], sign = dir(p.team), keeper = g.players[7-p.team]
  const power = p.charge
  const auto = keeper.z >= 0 ? -1 : 1
  const aim = Math.abs(input.z) > .2 ? axis(input.z) : .84*auto
  const z = 2.28 * aim + (random(g)-.5)*(.32 + Math.max(0,power-.8)*6)
  const speed = 15 + 10*power + (p.character === 0 ? 1.6 : 0)
  const lift = 1.15 + 4.1*power + Math.max(0,power-.8)*13
  launch(g, i, sign*X, z, speed, lift, -1)
  g.stats[i].shots++
  event(g,'kick',power > .55 ? '強力射門' : '射門',i)
}

function intent(x, z, p, stop = .06) {
  const d = Math.hypot(x-p.x,z-p.z)
  if (d < stop) return {x:0,z:0}
  return {x:(x-p.x)/d,z:(z-p.z)/d}
}
function keeperInput(g, i) {
  const b = g.ball, p = g.players[i], sign = dir(p.team)
  if (b.owner === i) return {x:0,z:0,pass:p.own > .78}
  const d = X + sign*b.x
  let z = b.z * (.42 + .24 * clamp(1-d/12,0,1))
  const shot = b.kind === 'shot' && sign*b.vx < 0
  const charging = b.owner !== -1 && d < 3.1 && Math.abs(b.z) < G
  // The goalie tracks the ball, then commits to the shot after reacting.
  if (shot && b.age > .26) z = b.z + b.vz*clamp((p.x-b.x)/b.vx,0,.4)
  return intent(sign * (-X + (charging ? 1.52 : .68)),clamp(z,-G+.25,G-.25),p)
}
function botInput(g, i) {
  const b = g.ball, p = g.players[i], sign = dir(p.team)
  if (p.keeper) return keeperInput(g,i)
  const slot = i>>1
  if (b.owner === i) {
    const r = g.plan, goal = {x:sign*X,z:0}, d = dist(p,goal)
    const target = receiver(g,i)
    const q = g.players[target]
    let pressure = Infinity
    for (let j = 1-p.team; j < 6; j += 2) pressure = Math.min(pressure,dist(p,g.players[j]))
    const toward = intent(sign*(X-1), clamp(p.z*.32 + 1.5*r.aim, -3,3),p)
    if (p.charge > 0) return {x:0, z:r.aim, shoot:p.charge < r.power}
    if (p.own > .22 && q.call > 0) return {...toward,pass:true}
    if (p.own > r.until && (d < 8.5 || (d < 12 && pressure < 2))) {
      r.aim = Math.abs(p.z) > 2 ? -Math.sign(p.z) : r.aim
      return {x:0,z:r.aim,shoot:true}
    }
    const forward = (q.x-p.x)*sign
    if (p.own > .58 && ((pressure < 2.8 && forward > -2) || forward > 4.7))
      return {x:0,z:0,pass:true}
    if (pressure < 3.4 && p.cooldown <= 0) return {...toward,dash:true}
    return toward
  }

  let nearest = -1, best = Infinity
  for (let j = p.team; j < 6; j += 2) {
    const q = g.players[j]
    if (!g.bots[j]) continue
    const d = dist(q,b) + (q.action === 'stun' ? 2.2 : 0)
    if (d < best) { nearest = j; best = d }
  }
  const teamBall = b.last%2 === p.team
  if (b.target === i || ((!teamBall || b.kind === 'shot') && i === nearest)) {
    const gap = dist(p,b)
    const v = intent(b.x+b.vx*.11,b.z+b.vz*.11,p)
    // Give a human dribbler room to turn or wind up before the next challenge.
    if (b.owner >= 0 && !g.bots[b.owner]) { v.x*=.78; v.z*=.78 }
    if (!teamBall && b.owner !== -1 && gap < 1.46 && p.tackleCD <= 0 && g.players[b.owner].shield <= .025)
      return {...v,shoot:true}
    return {...v,dash:gap > 5 && gap < 9 && p.cooldown <= 0}
  }
  if (teamBall) {
    const x = slot === 2 ? b.x*sign*.7-4 : b.x*sign+3.65
    const flank = slot === 1 ? -1 : slot === 0 ? 1 : -Math.sign(b.z*sign || 1)
    return intent(sign*clamp(x,-10,11.2),sign*flank*(slot===2 ? 2.5 : 4.5),p,.35)
  }
  const mark = g.players[i^1]
  const x = Math.max(-X+2.7, Math.min(b.x*sign-3.5, mark.x*sign-1.9))
  return intent(x*sign,mark.z*.64+b.z*.24,p,.3)
}
function control(g, i, input) {
  const p = g.players[i], b = g.ball
  for (const key of ['shield','tackleCD','call']) p[key] = Math.max(0,p[key]-dt)
  p.cooldown = Math.max(0, p.cooldown-dt/1.95)
  p.left = Math.max(0,p.left-dt)
  p.anim = p.left ? 1 - p.left/p.duration : 0
  if (p.keeper) p.y = p.action === 'save' ? .43 * Math.sin(p.anim*Math.PI) : 0
  const shootDown = !!input.shoot, tap = shootDown && !(p.keys & 1)
  const passDown = input.pass && !(p.keys & 2), dashDown = input.dash && !(p.keys & 4)
  p.keys = +shootDown | (!!input.pass << 1) | (!!input.dash << 2)
  const owns = b.owner === i
  if (owns) p.own += dt
  if (!p.left) p.action = p.charge > 0 ? 'charge' : 'idle'

  let x = axis(input.x), z = axis(input.z), speed = p.keeper ? 4 : [6.05,6.2,5.86][p.character]
  const amount = Math.hypot(x,z)
  if (p.trapped && ((!p.left && amount > .05) || !inCorner(p))) p.trapped = false
  if (amount > 1) { x/=amount; z/=amount }
  const canAct = !p.left || p.action === 'dash'
  if (canAct) {
    if (owns && passDown) pass(g,i,receiver(g,i,input))
    else if (owns && !p.keeper && (shootDown || p.charge)) {
      if (!shootDown) shoot(g,i,input)
      else {
        p.left = 0
        p.action = 'charge'
        p.anim = p.charge = Math.min(1, p.charge+dt/.85)
        p.angle = Math.atan2(dir(p.team)*X-p.x, z*2.28-p.z)
      }
    } else if (!owns && tap && !p.tackleCD && b.last%2 !== p.team && !p.keeper) {
      act(p,'tackle',.38)
      p.angle = heading(p,b)
      p.tackleCD = .95
    } else if (dashDown && !p.cooldown && !p.keeper) {
      if (amount > .05) p.angle = Math.atan2(x,z)
      act(p,'dash',.34)
      p.cooldown = 1
      if (owns) p.shield = Math.max(p.shield,.21)
    }
    if (!owns && passDown && b.last%2 === p.team && !p.keeper) {
      p.call = 1.4
      event(g,'call',p.trapped ? '跑出角落再要球' : '舉手要球',i)
    }
  }
  if (owns && g.bots[i]) speed *= .91
  if (p.action === 'dash' || p.action === 'tackle') {
    speed = p.action === 'dash' ? 10.2 : p.anim < .49 ? 7.5 : 1
    x = Math.sin(p.angle)
    z = Math.cos(p.angle)
  } else if (p.action === 'charge') {
    speed *= g.bots[i] ? .33 : .65
  } else if (p.left) speed = 0
  else {
    if (!owns && (p.keeper || amount < .05)) p.angle = heading(p,b)
    else if (amount > .05) p.angle = Math.atan2(x,z)
    if (amount > .05) p.action = 'run'
  }
  const friction = p.keeper ? .46 : .32
  p.vx += (x*speed-p.vx)*friction
  p.vz += (z*speed-p.vz)*friction
  p.x += p.vx*dt
  p.z += p.vz*dt
}
function separate(g) {
  g.players.forEach((p,i) => {
    for (let j=0;j<i;j++) {
      const q = g.players[j], d = dist(p,q)
      if (d >= .72 || d < 1e-6) continue
      // A sprint carries the ball past a defender's shoulder instead of
      // pushing both athletes back along the running line.
      const runner = p.action === 'dash' ? p : q.action === 'dash' ? q : null
      if (runner && p.team !== q.team && g.ball.owner === g.players.indexOf(runner)) {
        const other = runner === p ? q : p
        const side = Math.sign((other.x-runner.x)*Math.cos(runner.angle)-(other.z-runner.z)*Math.sin(runner.angle)) || 1
        other.x += side*Math.cos(runner.angle)*(.72-d)
        other.z -= side*Math.sin(runner.angle)*(.72-d)
        continue
      }
      const k = (.72-d)*.5/d, x = (p.x-q.x)*k, z = (p.z-q.z)*k
      p.x+=x; p.z+=z; q.x-=x; q.z-=z
    }
  })
  for (const p of g.players) {
    p.x = clamp(p.x, -X+.3, X-.3)
    p.z = clamp(p.z, -Z+.24, Z-.24)
  }
}
function turnover(g, i, keeper = false) {
  const b = g.ball, p = g.players[i]
  if (b.owner !== -1) {
    const lost = g.players[b.owner]
    lost.trapped = !g.bots[b.owner] && inCorner(lost)
    act(lost,'stun',.45)
  }
  possession(g,i,g.bots[i] ? .94 : 1.12)
  if (keeper) {
    g.stats[i].saves++
    act(p,'save',.56)
    event(g,'save','門將撲救',i)
  } else {
    g.stats[i].tackles++
    act(p,'idle',0)
    event(g,'tackle','搶斷成功',i)
  }
}
function dribble(g) {
  const b = g.ball, p = g.players[b.owner]
  const reach = p.keeper ? .3 : .54+.085*Math.sin(p.own*17)
  b.x = clamp(p.x+reach*Math.sin(p.angle),-X+.05,X-.05)
  b.z = clamp(p.z+reach*Math.cos(p.angle),-Z+.05,Z-.05)
  b.y = p.keeper ? 1.06 + p.y : R
  b.vx=p.vx; b.vz=p.vz; b.vy=0
  if (p.keeper) return
  // A timed human challenge may break kickoff protection after 750 ms.
  // Leave the longer window intact for bots and passive collisions.
  if (p.shield > 0 && (!b.kickoff || p.own < .75 || p.action === 'dash')) return
  for (let i=1-p.team;i<8;i+=2) {
    const q = g.players[i]
    const tackle = q.action==='tackle' && q.anim < .7
    if (p.shield > 0 && (!tackle || g.bots[i])) continue
    if (q.left && !tackle) continue
    const reach = q.keeper ? 1.06 : tackle ? (q.character===2 ? 1.62 : 1.4) : .47
    if (dist(q,b) < reach) return turnover(g,i,q.keeper)
  }
}
function restart(g) {
  const b = g.ball, team = 1 - b.last%2
  const side = Math.abs(b.z) > Z
  const corner = !side && Math.sign(b.x) === dir(team)
  let i = team + 6
  if (side || corner) {
    i = team
    for (let j=team+2;j<6;j+=2) if (dist(g.players[j],b) < dist(g.players[i],b)) i = j
    const p = g.players[i]
    p.x = clamp(b.x, -X+.5, X-.5)
    p.z = Math.sign(b.z)*(Z-.3)
    p.angle = Math.atan2(dir(team)*.5,-Math.sign(b.z))
    p.vx = p.vz = 0
    act(p,'idle',0)
  }
  possession(g,i,.92)
  dribble(g)
  event(g,'out',side ? '界外球' : corner ? '角球' : '球門球',i)
}
function goal(g) {
  const b = g.ball, team = b.x > 0 ? 0 : 1
  g.score[team]++
  if (b.last%2 === team) {
    g.stats[b.last].goals++
    if (b.assist >= 0) g.stats[b.assist].assists++
  }
  for (const p of g.players) {
    act(p, p.team === team ? 'celebrate' : 'idle', 2)
    p.vx = p.vz = p.y = 0
  }
  g.phase = 'point'
  g.timer = 2
  g.kickoff = 1-team
  event(g,'goal','進球！',b.last)
}
function looseBall(g) {
  const b = g.ball
  b.age+=dt
  b.x+=b.vx*dt; b.z+=b.vz*dt
  b.vy-=gravity*dt
  b.y+=b.vy*dt
  if (b.y<R) {
    b.y = R
    b.vy = b.vy<-.7 ? -b.vy*.43 : 0
    b.vx*=.992; b.vz*=.992
  }
  if (g.phase==='point') {
    if (Math.abs(b.x) > X+1.05 || Math.abs(b.z)>G-.1) {
      b.x=clamp(b.x,-X-1.05,X+1.05); b.z=clamp(b.z,-G+.1,G-.1)
      b.vx*=.12; b.vz*=.12; b.vy=Math.min(b.vy,0)
    }
    return
  }
  if (Math.abs(b.x) >= X) {
    const gap = Math.abs(b.z)-G, high = b.y-FIELD.goalHeight
    if ((Math.abs(gap)<R && high < R) || (gap<0 && Math.abs(high)<R)) {
      b.x = Math.sign(b.x)*(X-.08)
      b.vx *= -.66
      b.kind='rebound'
      event(g,'post','擊中門框',b.last)
    } else if (gap < 0 && high < 0) return goal(g)
    else return restart(g)
  }
  if (Math.abs(b.z)>Z) return restart(g)
  let pick = -1, nearest = Infinity
  g.players.forEach((p,i)=>{
    if ((i===b.last && b.age < .32) || p.action==='stun') return
    const d = dist(p,b)
    if (p.keeper) {
      if (b.y > 2.14 || d > (b.y>1.51 ? .83 : 1.1)) return
    } else {
      if (b.y > 1.47) return
      const r = b.kind==='shot' ? .48 : b.target===i ? 1.33 : .76
      if (d>r) return
    }
    if (d<nearest) { nearest=d; pick=i }
  })
  if (pick !== -1) {
    if (b.last%2 !== pick%2) turnover(g,pick,g.players[pick].keeper)
    else possession(g,pick,g.bots[pick] ? .66 : 1.07)
  } else if (b.age > 3.5 && b.kind==='pass') {
    // A receiver can run away from a pass. Make the loose ball fair game.
    b.target=-1
    b.kind='shot'
  }
}

function finish(g) {
  g.phase = 'over'
  g.winner = g.score[0] > g.score[1] ? 0 : 1
  event(g,'over','比賽結束',g.winner)
}
export function step(g, inputs = []) {
  if (g.phase === 'over') return
  if (g.phase === 'ready') {
    g.timer = Math.max(0,g.timer-dt)
    if (!g.timer) {
      g.phase = 'play'
      event(g,'start','開球',g.ball.owner)
    }
    return
  }
  if (g.phase === 'point') {
    g.timer = Math.max(0,g.timer-dt)
    looseBall(g)
    for (const p of g.players) p.anim = 1 - g.timer/2
    if (!g.timer) {
      if (Math.max(...g.score)>=3 || g.time >= 120) finish(g)
      else setup(g,g.kickoff)
    }
    return
  }
  g.time += dt
  for (let i=0;i<8;i++) {
    control(g,i, g.bots[i] || i>=6 ? botInput(g,i) : inputs[i] || {})
  }
  separate(g)
  if (g.ball.owner === -1) looseBall(g)
  else dribble(g)
  if (g.time >= 120 && g.phase === 'play') {
    if (g.score[0] !== g.score[1]) finish(g)
    else if (g.time-dt < 120) event(g,'extra','黃金進球制',g.ball.last)
  }
}
