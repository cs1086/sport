import { arena } from './arena.js?v=sport11'
import { controls } from './input.js?v=sport11'
import { highlights, sample } from './replay.js?v=sport11'
import { square, icon, $, escape } from './ui.js?v=sport11'
import { roster } from './game/roster.js?v=sport11'
import { step, shotChance, canDunk, blockable, receiver, DASH_COOLDOWN, STEAL_COOLDOWN } from './game/sim.js?v=sport11'
import { play } from './game/sound.js?v=sport11'

const two = n => String(n).padStart(2, '0')
const teamClass = i => i % 2 ? 'blue' : 'gold'
const percent = value => Math.max(0, Math.min(100, value * 100)) + '%'
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text }

const ball = '<circle cx="12" cy="12" r="9.3"/><path d="M3 10q10 0 11 11M10 3q0 10 11 11M5.5 18.5l13-13M3 15q5 0 6 6M15 3q0 5 6 6"/>'
const glyphs = {
  guard:'<circle cx="12" cy="5" r="2.5"/><path d="M1 7l5 3h12l5-3M9 10l1 6h4l1-6M10 16l-4 2-2 4m10-6 4 2 2 4"/>',
  dunk:'<circle cx="14" cy="6" r="4.4"/><path d="M2 5h4l4 4m4 1v5m-3-3 3 3 3-3M7 16h15M9 16l2 6m9-6-2 6m-5-6 2 6 2-6"/>',
  dash:'<path d="M1 7h9M4 12h5M1 17h5M14 4l-4 6h5l-5 10L23 9h-7l3-5Z" fill="currentColor"/>',
  pass:'<g transform="translate(0 4) scale(.66)">' + ball + '</g><path d="M14 7h8m-3-3 3 3-3 3M15.5 16h6m-2-2 2 2-2 2"/>',
  shoot:'<circle cx="10" cy="7" r="5"/><path d="M5 8q4-2 6-6m-2 10q2-4 6-6M2 14h18l2-1M5 14l2 8m10-8-2 8m-6-8 5 7m-1-7-5 7"/>',
  block:'<path d="M7 20l-5-8q-.4-2 2-2l3 3V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v8l-3 6H8Z"/>',
  rebound:'<g transform="translate(3 -2) scale(.73)">' + ball + '</g><path d="M3 21v-8l-2 2m2-2 2 2m16 6v-8l-2 2m2-2 2 2M12 22v-5l-2 2m2-2 2 2"/>',
  steal:'<g transform="translate(7 -1) scale(.73)">' + ball + '</g><path d="M2 16h5l4 1 6-1 4-2q2 0 1 2l-9 5H2"/>',
  call:'<path d="M6 15V9a1.5 1.5 0 0 1 3 0v3-6a1.5 1.5 0 0 1 3 0v6-7a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v10l-3 4H9l-7-9q0-2 2-1ZM1 7l2-3 3-2m14 0 2 3 1 3"/>'
}
const glyph = content => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + content + '</svg>'

// A player with a paper doll appears as that doll in the match, so the
// score graphics show the same face.
const portrait = (p, faces) => p.look && faces ? `<i class="avatar doll">${faces(p.look)}</i>` : `<i class="avatar ${roster[p.character].id}"></i>`
function hud(team, index, faces) {
  const me = team[index], p = roster[me.character]
  const side = (i, name) => `<div class="score ${teamClass(i)}">
    <span>${glyph(ball)}${name}</span><strong>0</strong></div>`
  return `<div id="overlay" class="${teamClass(index)}">
    <div class="matchName">
      ${portrait(me, faces)}
      <div><strong>${escape(me.name)}</strong>
        <span><em>${p.pos}</em> ${p.role} <b>#${p.num}</b></span>
        <div class="energy" role="meter" aria-label="衝刺體力" aria-valuemin="0" aria-valuemax="100">${icon('bolt')}<i><b></b></i></div>
      </div>
    </div>
    <div class="scoreboard">
      ${side(0,'金隊')}
      <div class="period"><span>第 1 節</span><b id="elapsed" aria-label="比賽時間">00:00</b></div>
      <div class="shot-clock"><span>進攻</span><b id="timer">14</b></div>
      ${side(1,'藍隊')}
    </div>
    ${square('pause','比賽選單')}
    <div class="nameplates">${team.map((t,i)=>`<div class="tag ${teamClass(i)} ${i===index?'local':''}"><span>${i===index?'YOU':escape(t.name)}</span></div>`).join('')}</div>
    <div id="count" hidden></div>
    <div class="readout">
      <div id="feedback" role="status" hidden></div>
      <div id="hint"><em></em><span></span></div>
    </div>
    <div class="buttons">
      <div id="stick"><b></b></div>
      <div class="move"><kbd></kbd>移動</div>
      ${['dash','pass','shoot','guard','dunk'].map(k=>`<button data-control="${k}" type="button"><b></b><span></span><kbd></kbd><i></i></button>`).join('')}
    </div>
    <div class="replay-label">${glyph('<path d="M11 5 2 12l9 7Zm11 0-9 7 9 7Z" fill="currentColor"/>')}精彩重播</div>
    <div class="score-call" role="status">
      <i class="avatar"></i><div><span></span><strong></strong></div><b></b>
    </div>
  </div>`
}

function overlay(root, team, index, faces) {
  const ui = $('#overlay'), hint = $('#hint'), feedback = $('#feedback'), count = $('#count')
  const stamina = root.querySelector('.energy')
  const elapsed = $('#elapsed'), timer = $('#timer'), call = root.querySelector('.score-call')
  const plates = root.querySelectorAll('.tag'), scores = root.querySelectorAll('.score strong')
  const buttons = root.querySelectorAll('[data-control]'), caps = root.querySelectorAll('.buttons kbd')
  let eventId = 0, lastCount, lastBounce = 0, lastMode, lastEnergy, lastTarget = -1

  function announce(s) {
    const ev = s.event
    if (!ev) return
    if (s.t - ev.time > .88) feedback.hidden = true
    if (ev.id === eventId) return
    eventId = ev.id
    play(ev.type === 'score' && s.ball.dunk ? 'dunk' : ev.type)
    feedback.hidden = true
    const color = teamClass(ev.player)
    if (ev.type === 'score') {
      const scorer = team[ev.player]
      call.className = 'score-call ' + color
      call.firstElementChild.outerHTML = portrait(scorer, faces)
      call.querySelector('span').textContent = scorer.name
      call.querySelector('strong').textContent = ev.text
      call.querySelector('b').textContent = '+' + ev.points
      scores[ev.player % 2].animate([
        { transform:'translateY(25%)', opacity:.2 },
        { transform:'translateY(-8%)', color:'#ffc53d', offset:.52 },
        { transform:'translateY(0)' }
      ], { duration:360, easing:'ease-out' })
    } else if (['turnover','block','steal','miss','loose'].includes(ev.type) ||
               ev.player === index && ['shot','fake','rebound','clear','call','pass','range','recover'].includes(ev.type)) {
      feedback.className = color
      feedback.textContent = ev.text.split(' · ')[0]
      feedback.hidden = false
      feedback.animate([{ opacity:0, transform:'translateY(8px)' }, { opacity:1, transform:'none' }], 150)
    }
  }

  function actions(s, pad, onBall, offense, shooting, target) {
    const rebound = s.ball.kind === 'loose' || (s.ball.kind === 'shot' && (offense || !blockable(s.ball)))
    const clear = s.clear && offense
    const pct = onBall && !clear ? Math.round(100 * shotChance(s, index)) : 0
    const dunk = onBall && canDunk(s, index)
    const guarding = s.players[index].action === 'guard'
    const mode = [s.phase,onBall,offense,clear,rebound,shooting,pad[0],target===index,pct,dunk,guarding].join()
    if (mode === lastMode) return
    lastMode = mode
    caps.forEach((el, i) => setText(el, pad[i]))
    const items = [
      ['dash', onBall ? '突破' : '衝刺'],
      !offense ? ['steal','抄球'] : onBall ? ['pass','傳球'] : ['call','要球'],
      rebound ? ['rebound','籃板'] : onBall ? ['shoot','投籃'] : ['block','火鍋'],
      ['guard','張手'], ['dunk','灌籃']
    ]
    const visible = [true, !offense || team.length > 2, !offense || onBall || rebound,
      !offense && !rebound, onBall && !clear]
    buttons.forEach((el, i) => {
      const [icon, label] = items[i]
      if (el.dataset.icon !== icon) {
        el.dataset.icon = icon
        el.firstChild.innerHTML = glyph(glyphs[icon])
      }
      setText(el.querySelector('span'), label)
      el.hidden = !visible[i]
    })
    buttons[4].classList.toggle('in-range', dunk)
    hint.classList.toggle('alert', clear)
    hint.firstChild.textContent = s.phase === 'check' ? '換邊' : rebound ? '籃板' : offense ? '進攻' : '防守'
    hint.lastChild.textContent = s.phase === 'check' ? '交換球權' : clear ? '先將球帶出三分線' :
      rebound ? '靠近落點起跳' : onBall ? (shooting ? '起手中 · ' : dunk ? '可灌籃 · 投籃 ' : '按住投籃，輕點假動作 · ') + pct + '%' :
      target === index ? '準備接球' : offense ? '跑出空檔要球' : guarding ? '張手防守中' : '張手卡位，貼身抄球'
  }

  function draw(s, pad, input, replay) {
    ui.classList.toggle('replaying', !!replay)
    if (replay) ui.style.setProperty('--progress', replay.progress)
    const p = s.players[index], b = s.ball
    const offense = s.offense === index % 2, onBall = b.owner === index
    const shooting = p.action === 'aim' || p.action === 'shoot'
    const seconds = Math.floor((s.elapsed ?? Math.max(0,s.t-3)) + 1e-6)
    setText(elapsed, two(Math.floor(seconds / 60)) + ':' + two(seconds % 60))
    setText(timer, two(Math.ceil(s.clock)))
    timer.parentNode.classList.toggle('urgent', s.clock <= 4)
    scores.forEach((el, i) => {
      setText(el, String(s.scores[i]))
      el.parentNode.classList.toggle('attack', i === s.offense)
    })
    const countdown = s.phase === 'countdown' ? String(Math.max(1,Math.ceil(s.timer))) : s.elapsed < .46 ? 'GO!' : ''
    if (lastCount !== countdown) {
      count.hidden = !countdown
      count.textContent = countdown
      if (countdown) {
        count.animate([{ scale:1.3, opacity:0 },{ scale:1, opacity:1 }], 195)
        play(countdown === 'GO!' ? 'start' : 'tick')
      }
      lastCount = countdown
    }
    if (s.phase === 'play' && b.kind === 'held' && !['aim','fake'].includes(s.players[b.owner].action) && s.t >= lastBounce) {
      const owner = s.players[b.owner]
      lastBounce = s.t + 1 / (1.98 + Math.min(1, Math.hypot(owner.vx,owner.vz) / 4.2) * .63)
      play('bounce')
    }
    announce(s)
    if (replay) return

    const length = Math.max(1, Math.hypot(input.x, input.z))
    const target = onBall && !shooting && b.kind === 'held' && team.length > 2
      ? receiver(s, index, {x:input.x / length, z:input.z / length})
      : offense ? b.target : -1
    if (lastTarget !== target) {
      plates[lastTarget]?.classList.remove('target')
      plates[target]?.classList.add('target')
      lastTarget = target
    }
    actions(s, pad, onBall, offense, shooting, target)
    const energy = Math.floor(100 * Math.max(0, 1 - p.dashCD / DASH_COOLDOWN[p.character]))
    if (energy !== lastEnergy) {
      stamina.setAttribute('aria-valuenow', energy)
      stamina.style.setProperty('--energy', energy + '%')
      lastEnergy = energy
    }
    for (const [i, remaining, duration] of [[0,p.dashCD,DASH_COOLDOWN[p.character]], [1,offense?0:p.stealCD,STEAL_COOLDOWN]]) {
      const el = buttons[i]
      el.classList.toggle('cooldown', remaining > 0)
      if (remaining > 0) el.style.setProperty('--ready', percent(1 - remaining / duration))
      setText(el.lastChild, remaining > 0 ? (Math.ceil(remaining * 10) / 10).toFixed(1) : '')
    }
  }
  return { draw, rename: i => { plates[i].querySelector('span').textContent = team[i].name } }
}

export function playMatch({team,index,state,network,pause,end,keys,wardrobe,opening}) {
  const root = $('#match')
  const faces = wardrobe?.face
  root.innerHTML = hud(team,index,faces)
  const view = arena(root,team,index,wardrobe)
  const ui = overlay(root,team,index,faces)
  const tape = highlights()
  const queue = []
  let previous, received = 0, latest = { x:0, z:0 }, paused = false, finished = false
  let animation, last = performance.now(), accumulator = 0, finalTime = 0
  let lastSent = 0, dirty = false
  // The walk-in runs before the countdown. Practice holds the clock here;
  // a room holds it on the host, so everyone watches together.
  let show = wardrobe && (network ? state.opening > 0 : opening) ? view.introduce({ brief:!network && opening === 'brief', still:matchMedia('(prefers-reduced-motion: reduce)').matches }) : null
  let shown = 0
  const plate = show && wardrobe.createStage(() => { shown = Infinity })
  function introduce(dt) {
    shown = network ? Math.max(shown, show.length - state.opening + Math.min(.2, (performance.now() - received) / 1000)) : shown + dt
    const act = network && state.opening <= 0 ? view.stage(Infinity, state, dt) : view.stage(shown, state, dt)
    root.classList.toggle('on-stage', !!act)
    if (!act) { plate.hide(); show = null; return }
    const side = act.side ? '藍隊' : '金隊', { members } = act, me = members.find(m => m.index === index)
    plate.show(members.length > 1
      ? { key:'team' + act.side, title:side + '上場', tone:act.side ? '#5d9bff' : '#ffc53d', people:members }
      : { key:'one' + act.side, title:side + '上場　' + roster[team[members[0].index].character].role, name:members[0].name, look:members[0].look, watching:!me && !network, without:['bat','gloves'], brief:opening === 'brief' && !network })
  }
  const inputDevice = controls(root,keys,v => {
    const edge = ['dash','pass','shoot','guard','dunk'].some(key => !!v[key] !== !!latest[key])
    const moved = latest.x !== v.x || latest.z !== v.z
    latest = v
    if (network && (edge || moved)) {
      if (edge || !v.x && !v.z || performance.now() - lastSent > 18) {
        network(v)
        lastSent = performance.now()
        dirty = false
      } else dirty = true
    } else if (!network && edge) queue.push(v)
  },pause)

  function render(now) {
    const dt = Math.min(.12, Math.max(0, (now - last) / 1000))
    last = now
    if (show) {
      if (!paused) introduce(dt)
      animation = requestAnimationFrame(render)
      return
    }
    if (!paused) {
      if (!network) {
        accumulator += dt
        while (accumulator >= 1 / 60) {
          step(state, [queue.shift() ?? latest])
          tape.record(state)
          accumulator -= 1 / 60
        }
      } else if (dirty && now - lastSent > 18) {
        network(latest)
        dirty = false
        lastSent = now
      }
      const lag = network ? Math.max(0, (now - received) / 1000) : 0
      const over = state.phase === 'over'
      const replay = tape.frame(state, over ? finalTime : lag)
      ui.draw(state, keys(), latest, replay)
      if (replay) view.draw(replay.state, dt, { replay:true, progress:replay.progress })
      else view.draw(network && previous ? sample(previous, state, lag / .05) : state, dt)
      if (over) {
        finalTime += dt
        if (!replay && !finished) {
          finished = true
          end(state.winner === index % 2, state.scores, state.stats, team, index)
          return
        }
      }
    }
    animation = requestAnimationFrame(render)
  }
  animation = requestAnimationFrame(render)
  // Development only (?qa=1): lets review scripts reach the result screen.
  if (/[?&]qa=1(?:&|$)/.test(location.search)) {
    (globalThis.__bbqa ??= {}).match = { get state() { return state }, set state(value) { state = value } }
  }
  return {
    update(next) {
      previous = state
      state = next
      received = performance.now()
      tape.record(state)
    },
    replace(i) {
      team[i].name = roster[team[i].character].id.toUpperCase()
      team[i].bot = true
      ui.rename(i)
    },
    setPaused(flag) {
      paused = flag && !network
      plate?.pause(flag)
      inputDevice.reset()
      queue.length = 0
    },
    destroy() {
      cancelAnimationFrame(animation)
      plate?.remove()
      root.classList.remove('on-stage')
      inputDevice.dispose()
      view.dispose()
    }
  }
}
