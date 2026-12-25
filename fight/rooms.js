import { createGame, step } from './sim.js?v=11'

import { roster, isFighter } from './roster.js?v=11'

// 商城造型只檢查格式；有哪些商品、能不能穿，由各玩家的瀏覽器再判斷。
const LOOK_ID = /^[mf]-[a-z]{2,8}-[a-z]{2,14}-[a-z]{2,12}$/
const small = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : 0
export function cleanLook(look) {
  if (!look || typeof look !== 'object' || !Array.isArray(look.o)) return undefined
  const o = [...new Set(look.o.filter(id => typeof id === 'string' && LOOK_ID.test(id)))].slice(0, 14)
  return { g: look.g === 'f' ? 'f' : 'm', s: small(look.s, 16), h: small(look.h, 16), c: small(look.c, 16), e: small(look.e, 16), o }
}
// 房間裡每個人都看得到的造型和訪客標籤。之後的更新沒帶到就沿用原本的。
function dress(profile, m, was) {
  const look = cleanLook(m.look) ?? was?.look
  return { ...profile, ...(look && { look }), ...((m.guest === true || was?.guest) && { guest: true }) }
}
const buttons = ['up', 'down', 'dash', 'punch', 'kick', 'special', 'super']

function input(message) {
  const x = Number.isFinite(message.x) ? Math.max(-1, Math.min(1, message.x)) : 0
  const state = { x }
  for (const key of buttons) state[key] = message[key] === true
  return state
}

function enqueue(control, message) {
  const next = input(message)
  const previous = control.pending.at(-1) ?? control.held
  if (next.x === previous.x && buttons.every(key => next[key] === previous[key])) return
  // Sample quick press/release pairs on separate ticks, even when they arrive
  // together. Bound the backlog while keeping the latest release.
  if (control.pending.length < 6) control.pending.push(next)
  else control.pending[5] = next
}

// Both the WebSocket server and the browser hosting a peer match run this loop.
export function createRooms(generateCode) {
  const rooms = new Map()

  function send(ws, payload) {
    if (ws.readyState === 1) ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload))
  }
  const error = (ws, message) => send(ws, { type: 'error', message })

  function notify(room) {
    const slots = room.slots.map(ws => ws?.profile ?? null)
    room.slots.forEach((ws, index) => {
      if (ws) send(ws, { type: 'room', code: room.code, index, host: 0, slots })
    })
  }

  function snapshot(room, type) {
    const state = room.game
    const payload = JSON.stringify({ type, state })
    for (const ws of room.slots) {
      if (type === 'state' && state.phase !== 'over' && ws.bufferedAmount >= 65536) continue
      send(ws, payload)
    }
  }

  function start(room) {
    const characters = room.slots.map(ws => ws.profile.character)
    room.game = createGame({ characters, bots: [false, false] })
    room.controls = room.slots.map(() => ({ held: input({}), pending: [] }))
    room.last = performance.now()
    room.accumulated = room.ticks = 0
    snapshot(room, 'start')
  }

  function reset(room) {
    room.game = room.controls = null
    for (const ws of room.slots) if (ws) ws.profile.ready = false
    notify(room)
  }

  function leave(ws) {
    const room = ws.room
    if (!room) return
    ws.room = ws.profile = null
    if (ws === room.slots[0]) {
      rooms.delete(room.code)
      const guest = room.slots[1]
      if (guest) {
        guest.room = guest.profile = null
        send(guest, { type: 'left' })
      }
    } else {
      room.slots[1] = null
      reset(room)
    }
  }

  function enter(ws, message) {
    let character = message.character
    if (!isFighter(character)) return error(ws, '請選擇角色')
    if (message.type === 'create') {
      let code = generateCode()
      for (let retry = 0; rooms.has(code) && retry < 8; retry++) code = generateCode()
      if (rooms.has(code)) return error(ws, '房號已被使用，請重新開房')
      ws.room = { code, slots: [ws, null] }
      rooms.set(code, ws.room)
    } else {
      const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : ''
      const room = rooms.get(code)
      if (!room) return error(ws, '找不到房間，請確認房號')
      if (room.slots[1]) return error(ws, '房間已滿')
      // Only the creator can own slot 0 and run the peer simulation.
      const taken = room.slots[0].profile.character
      if (character === taken) character = roster.findIndex((_, id) => id !== taken)
      ws.room = room
      room.slots[1] = ws
    }
    ws.profile = dress({ character, ready: false }, message)
    notify(ws.room)
  }

  function handle(ws, message) {
    if (!message || typeof message.type !== 'string') return
    const { type, character, ready } = message
    if (type === 'ping') return send(ws, { type: 'pong', at: Number.isFinite(message.at) ? message.at : undefined })
    if (type === 'leave') {
      leave(ws)
      return send(ws, { type: 'left' })
    }
    const room = ws.room
    if (!room) {
      if (type === 'create' || type === 'join') enter(ws, message)
      return
    }
    const index = room.slots.indexOf(ws)
    if (room.game) {
      if (type === 'input') enqueue(room.controls[index], message)
      return
    }
    if (type !== 'profile') return
    if (!isFighter(character) || typeof ready !== 'boolean') return error(ws, '請確認角色與準備狀態')
    if (character === room.slots[1 - index]?.profile.character) return error(ws, '對手已選擇這個角色')
    ws.profile = dress({ character, ready }, message, ws.profile)
    notify(room)
    if (room.slots.every(player => player?.profile.ready)) start(room)
  }

  function advance(now = performance.now()) {
    for (const room of rooms.values()) {
      if (!room.game) continue
      // Cap catch-up after a background tab resumes. Keep ticking through
      // hitstop, when the simulation's animation frame counter is frozen.
      room.accumulated += Math.max(0, Math.min(150, now - room.last)) * 60
      room.last = now
      while (room.accumulated >= 1000) {
        room.accumulated -= 1000
        const game = room.game
        const serial = game.serial
        step(game, room.controls.map(control => {
          if (control.pending.length) control.held = control.pending.shift()
          return control.held
        }))
        const done = game.phase === 'over'
        if (++room.ticks % 2 === 0 || serial !== game.serial || done) snapshot(room, 'state')
        if (done) {
          reset(room)
          break
        }
      }
    }
  }

  return { handle, leave, advance, send }
}
