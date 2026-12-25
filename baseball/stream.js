// Send a complete frame at play boundaries. Every update refers directly
// to that frame. Dropping a busy tick never accumulates position errors.
// A room with different protocol versions falls back to full snapshots.
export const streamVersion=2
// Everybody in a room has to play by the same rules. Raise this whenever the
// controls, or the numbers behind them, change.
export const roomVersion=48

// Snapshot data is detached JSON. Most values are constant for a whole
// play, including trajectories, signs, stats, and sometimes all 18 gloves.
function same(a,b,depth=0){
  if(a===b)return true
  if(depth>3||a==null||b==null||typeof a!=='object'||typeof b!=='object')return false
  if(Array.isArray(a)){
    if(!Array.isArray(b)||a.length!==b.length)return false
    for(let i=0;i<a.length;i++)if(!same(a[i],b[i],depth+1))return false
    return true
  }
  if(Array.isArray(b))return false
  let count=0
  for(const k in a){
    if(!Object.hasOwn(b,k)||!same(a[k],b[k],depth+1))return false
    count++
  }
  for(const k in b)count--
  return count===0
}
export function sendFrames(){
  let base,stamp=0
  return s=>{
    if(!base||s.matchId!==base.matchId||s.phase!==base.phase||s.phase==='over'||s.sequence!==base.sequence||
      s.time-base.time>1.5||s.elapsed<base.elapsed||s.outs!==base.outs||s.balls!==base.balls||s.strikes!==base.strikes||
      s.score[0]!==base.score[0]||s.score[1]!==base.score[1]||s.errors[0]!==base.errors[0]||s.errors[1]!==base.errors[1]||
      s.players.length!==base.players.length||s.players.some((p,i)=>{
        const q=base.players[i]
        return p.id!==q.id||p.bot!==q.bot||p.name!==q.name||p.pos!==q.pos||p.team!==q.team
      })){
      base=s
      return {type:'frame',stamp:++stamp,s}
    }
    const moving=[],v={},clear=[]
    for(const key in s){
      if(key!=='players'&&s[key]!==undefined&&!same(s[key],base[key]))v[key]=s[key]
    }
    for(const key in base)if(base[key]!==undefined&&s[key]===undefined)clear.push(key)
    for(let i=0;i<s.players.length;i++){
      const p=s.players[i],q=base.players[i]
      if(p.x!==q.x||p.y!==q.y||p.glove!==q.glove||p.jump!==q.jump||p.sink!==q.sink||p.lunge||q.lunge){
        moving.push([i,p.x,p.y,p.glove,p.jump,p.lunge,p.sink])
      }
    }
    const packet={type:'motion',stamp,v,moving}
    if(clear.length)packet.clear=clear
    return packet
  }
}
export function receiveFrames(){
  let base,stamp
  return packet=>{
    if(!packet)return null
    if(packet.type==='frame'){
      if(!packet.s||!Array.isArray(packet.s.players))return null
      stamp=packet.stamp
      base=packet.s
      return packet
    }
    if(packet.type!=='motion')return packet
    if(!stamp||stamp!==packet.stamp||!Array.isArray(packet.moving)||packet.moving.length>18||!packet.v)return null
    const players=base.players.slice()
    for(const move of packet.moving){
      if(!Array.isArray(move))return null
      const [i,x,y,glove,jump,lunge,sink]=move
      if(!Number.isInteger(i)||!players[i]||!Number.isFinite(x)||!Number.isFinite(y))return null
      const player=players[i]={...players[i],x,y,glove,jump,lunge}
      if(sink)player.sink=sink
      else delete player.sink
    }
    const s={...base,...packet.v,players}
    if(packet.clear){
      if(!Array.isArray(packet.clear))return null
      for(const k of packet.clear)if(typeof k==='string'&&k!=='players')delete s[k]
    }
    return {type:'frame',s}
  }
}
