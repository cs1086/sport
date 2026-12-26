// The Pages host and the local WebSocket service speak the same room protocol.
import { isFighter } from './roster.js?v=12'
let pages
export const roomCode = /^[A-Z2-9]{5}$/

function validRoom(r, request, previous) {
  const side = request.type === 'create' ? 0 : 1
  if (r.host !== 0 || r.index !== side || typeof r.code !== 'string' || !roomCode.test(r.code) ||
      request.code && request.code !== r.code || previous && previous.code !== r.code ||
      !Array.isArray(r.slots) || r.slots.length !== 2 || !r.slots[0] || !r.slots[side]) return false
  return r.slots.every(p => p === null || isFighter(p?.character) && typeof p.ready === 'boolean') &&
    r.slots[0].character !== r.slots[1]?.character
}

function validMatch(g, room) {
  return ['ready','play','point','over'].includes(g?.phase) &&
    Array.isArray(g.events) && Array.isArray(g.projectiles) &&
    [g.characters,g.players,g.score].every(pair => Array.isArray(pair) && pair.length === 2) &&
    room.slots.every((p,i) => p && p.character === g.characters[i] && p.character === g.players[i]?.id &&
      Number.isInteger(g.score[i]) && g.score[i] >= 0 && g.score[i] <= 2) &&
    (g.phase !== 'over' || [0,1].includes(g.winner))
}

export function connectRoom(request, receive, disconnected) {
  let socket, room, heartbeat, lastSeen
  let active = true
  const deadline = setTimeout(() => fail('連線逾時，請檢查網路後再試'), 35000)
  function close() {
    if (!active) return
    active = false
    clearTimeout(deadline)
    clearInterval(heartbeat)
    if (!socket) return
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null
    if (socket.readyState === 1) {
      try { socket.send(JSON.stringify({ type:'leave' })) } catch {}
    }
    socket.close?.()
  }
  function fail(reason) {
    if (!active) return
    close()
    disconnected(reason)
  }
  const dropped = () => fail('連線中斷，請重新建立或加入房間')
  function send(packet) {
    if (!active) return
    if (socket?.readyState !== 1) return dropped()
    try { socket.send(JSON.stringify(packet)) } catch { dropped() }
  }
  function message({ data }) {
    if (!active) return
    let m
    try { m = JSON.parse(data) } catch { return }
    if (!m) return
    lastSeen = performance.now()
    if (m.type === 'left') return fail('房主已離開或連線中斷，請重新加入')
    if (m.type === 'error' && !room) return fail(String(m.message || '無法連線'))
    if (m.type === 'room') {
      if (!validRoom(m, request, room)) return fail('房間資料不符，請重新加入')
      if (!room) {
        clearTimeout(deadline)
        heartbeat = setInterval(() => {
          if (performance.now() - lastSeen > 30000) return dropped()
          send({ type:'ping' })
        }, 5000)
      }
      room = m
    }
    if ((m.type === 'start' || m.type === 'state') && (!room || !validMatch(m.state, room))) {
      return fail('對戰資料不符，請重新加入')
    }
    receive(m)
  }

  // Defer the transport until the player actually opens or joins a room.
  // A cancelled attempt must never take a seat after the module loads.
  async function open() {
    if (document.documentElement.hasAttribute('data-pages')) {
      const { pagesChannel } = await import('./peer.js?v=12')
      if (!active) return
      socket = pages ??= pagesChannel('fight-cs1086-v1-')
    } else {
      socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/fight/live')
    }
    socket.onmessage = message
    socket.onclose = socket.onerror = dropped
    if (socket.readyState === 1) send(request)
    else socket.onopen = () => send(request)
  }
  open().catch(dropped)
  return { send, close }
}
