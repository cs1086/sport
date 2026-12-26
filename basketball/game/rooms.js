import {createGame, step} from './sim.js?v=sport12'
import {cleanName, lineup} from './roster.js?v=sport12'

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

// The Node server and the Pages host use the same room rules, input queue,
// and snapshot format. A transport only needs readyState, bufferedAmount, send.
export function createRooms(nextCode, rules = {createGame, step}) {
  const rooms = new Map()
  const send = (ws, payload) => {
    if (ws.readyState === 1) ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload))
  }
  function error(ws,message) { send(ws,{type:'error',message}) }
  function broadcast(r,payload) {
    const data = JSON.stringify(payload)
    for(const ws of r.slots) if(ws) send(ws,data)
  }
  function notify(r) {
    const slots = r.slots.map(w => w?.profile ?? null)
    r.slots.forEach((ws,index) => {
      if(ws) send(ws,{type:'room',code:r.code,slots,index,host:r.slots.indexOf(r.host),public:r.public})
    })
  }
  function list(ws) {
    const open = []
    for (const r of rooms.values()) {
      if (r.public && !r.game && r.slots.includes(null)) open.push({code:r.code,name:r.host.profile.name,total:r.slots.length,count:r.slots.filter(Boolean).length})
      if (open.length>=50) break
    }
    send(ws,{type:'list',rooms:open})
  }
  function leave(ws) {
    const r = ws.room
    if (!r) return
    const i = r.slots.indexOf(ws)
    ws.room = null
    r.slots[i] = null
    if (ws===r.host) r.host = r.slots.find(Boolean)
    if (!r.host) rooms.delete(r.code)
    else {
      if (r.game) {
        r.game.bots[i] = true
        broadcast(r,{type:'replacement',index:i})
      }
      notify(r)
    }
  }
  const axis = v => Number.isFinite(v) ? Math.max(-1,Math.min(1,v)) : 0
  function handle(ws,m) {
    if(!m || typeof m.type !== 'string') return
    if (m.type==='ping') return send(ws,{type:'pong',at:m.at})
    if (m.type==='list') return list(ws)
    if (m.type==='leave') {leave(ws); return send(ws,{type:'left'})}
    const r = ws.room
    if(r?.game) {
      if(m.type!=='input') return
      const input = { x:axis(m.x), z:axis(m.z), shoot:!!m.shoot, dash:!!m.dash, pass:!!m.pass, steal:!!m.steal, guard:!!m.guard, dunk:!!m.dunk }
      if(ws.pending.length < 5) ws.pending.push(input)
      else ws.pending[4] = input
      return
    }
    if(['create','join','profile'].includes(m.type)){
      const name = cleanName(m.name)
      if(!name || ![0,1,2].includes(m.character)) return error(ws,'請輸入球員暱稱並選擇職業')
      if (r && m.type!=='profile') return
      ws.profile = dress({name, character:m.character}, m, ws.profile)
      if (r) return notify(r)
      if (m.type==='create'){
        let code
        do { code = nextCode() } while (rooms.has(code))
        const slots = Array(m.size===2 && !rules.FIELD ? 2 : 6).fill(null)
        slots[0] = ws
        ws.room = {code,slots,host:ws,public:m.public===true}
        rooms.set(code,ws.room)
        return notify(ws.room)
      }
      if (m.type==='join') {
        const target = rooms.get(m.code)
        if(!target) return error(ws,'找不到這個房間，請確認房號')
        if(target.game) return error(ws,'這個房間正在比賽中')
        const i = target.slots.indexOf(null)
        if(i<0) return error(ws,'房間已滿')
        ws.room = target
        target.slots[i] = ws
        return notify(target)
      }
    }
    if (!r) return
    if (m.type==='move' && Number.isInteger(m.index) && r.slots[m.index]===null) {
      r.slots[r.slots.indexOf(ws)] = null
      r.slots[m.index] = ws
      notify(r)
    }
    if (m.type==='start') {
      if (ws!==r.host) return error(ws,'只有隊長能開始比賽')
      const team = lineup(r.slots.map(w=>w?.profile))
      r.game = rules.createGame({characters:team.map(p=>p.character),bots:team.map(p=>!!p.bot)})
      // The walk-in: one act per side with a real player on it. The clock
      // waits here, so every screen opens the match at the same moment.
      if (m.entrance === true) r.game.opening = [0,1].reduce((sum,side)=>{
        const people = r.slots.filter((w,i)=>w && i%2===side).length
        return sum + (people > 1 ? 4.4 : people ? 5 : 0)
      },0)
      for(const w of r.slots) if(w) {w.input={};w.pending=[]}
      broadcast(r,{type:'start',team,state:r.game})
    }
  }

  // Keep simulation time independent of timer jitter. Never queue stale snapshots.
  let last=performance.now(),accumulated=0,frame=0
  function advance() {
    const now=performance.now()
    accumulated+=Math.min(150,now-last)
    last=now
    while(accumulated>=1000/60) {
      accumulated-=1000/60
      frame++
      for (const r of rooms.values()) {
        if (!r.game) continue
        if (r.game.opening > 0) {
          r.game.opening = Math.max(0, r.game.opening - 1/60)
          for (const ws of r.slots) if (ws) ws.pending.length = 0
        } else rules.step(r.game,r.slots.map(ws=>ws && (ws.input = ws.pending.shift() ?? ws.input)))
        const done = r.game.phase==='over'
        if(frame%3===0 || done || r.game.event?.id!==r.lastEvent) {
          const {plan,seed,...state}=r.game
          const payload=JSON.stringify({type:'state',state},(_,v)=>typeof v==='number' ? Math.round(v*1000)/1000 : v)
          for(const ws of r.slots) if(ws && (done || ws.bufferedAmount<65536)) send(ws,payload)
          r.lastEvent=r.game.event?.id
        }
        if(done) {r.game=null; notify(r)}
      }
    }
  }
  return {handle, leave, advance, send}
}
