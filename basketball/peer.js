import {createRooms} from './game/rooms.js?v=arena2'

// The captain runs the same room loop as the Node server. Only exchange
// messages once the data channel is open and wait for a seat acknowledgement.
const prefix='rr-cs1086-v1-'
const randomId=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v%32]).join('')
const clientTypes=new Set(['join','leave','profile','move','input','ping'])
const hostTypes=new Set(['room','state','start','replacement','error','left','pong'])
const iceServers=[
  {urls:'stun:stun.cloudflare.com:3478'},
  {urls:'stun:stun.l.google.com:19302'},
  {urls:'stun:stun1.l.google.com:19302'}
]
function parse(raw) {
  if(typeof raw!=='string')return null
  try {return JSON.parse(raw)} catch {return null}
}

export function pagesChannel(){
  let session, suspended
  const channel={
    readyState:1,
    send(raw){
      const msg=parse(raw)
      switch(msg?.type) {
        case 'create':case 'join':return open(msg)
        case 'leave':reset();emit({type:'left'});return
        case 'list':return
      }
      if(!session?.connected)return
      if(session.host)session.rooms.handle(session.local,msg)
      else if(session.conn?.open)session.conn.send(raw)
    },
    cancel(){if(!session?.connected)reset()}
  }
  function emit(data,owner=null){
    queueMicrotask(()=>{
      if(!owner || session===owner)channel.onmessage?.({data:typeof data==='string'?data:JSON.stringify(data)})
    })
  }
  function reset(){
    const old=session
    session=null
    if(!old)return
    clearTimeout(old.deadline)
    clearInterval(old.tick)
    clearTimeout(old.reconnect)
    old.peer?.destroy()
  }
  function fail(active,message){
    if(session!==active)return
    reset()
    if(active.connected)emit({type:'left'})
    emit({type:'error',message})
  }
  function attach(active,conn){
    const remote={
      get readyState(){return conn.open?1:3},
      get bufferedAmount(){return conn.dataChannel?.bufferedAmount??0},
      send(raw){if(conn.open)conn.send(raw)}
    }
    let tokens=160,prev=performance.now(),dropped=false
    // Time to negotiate ICE is independent of the deadline for a join message.
    let stale=setTimeout(()=>conn.close(),23000)
    conn.on('open',()=>{
      clearTimeout(stale)
      stale=setTimeout(()=>{if(!remote.room)conn.close()},8000)
    })
    const drop=()=>{
      if(dropped)return
      dropped=true
      clearTimeout(stale)
      active.rooms.leave(remote)
      active.visitors.delete(conn)
    }
    // An abandoned browser tab should not occupy the one guest seat forever.
    const visitor={seen:performance.now(),drop}
    active.visitors.set(conn,visitor)
    conn.on('error',drop)
    conn.on('close',drop)
    conn.on('data',raw=>{
      if(dropped || session!==active || typeof raw!=='string' || raw.length>2048)return
      const now=performance.now()
      visitor.seen=now
      tokens=Math.min(160,tokens+(now-prev)*.12)-1
      prev=now
      if(tokens<0)return
      const msg=parse(raw)
      if(!clientTypes.has(msg?.type))return
      if(msg.type==='join')msg.code=active.code
      active.rooms.handle(remote,msg)
      if(remote.room)clearTimeout(stale)
    })
  }
  function open(msg){
    reset()
    const host=msg.type==='create'
    const code=host?randomId(5):msg.code
    if(!/^[A-Z2-9]{5}$/.test(code))return emit({type:'error',message:'請確認 5 碼房號'})
    const active=session={host,code}
    const progress=message=>emit({type:'connecting',message},active)
    function deadline(ms,callback){
      clearTimeout(active.deadline)
      active.deadline=setTimeout(()=>{if(session===active)callback()},ms)
    }
    let attempt=0
    function connect(){
      attempt++
      const previous=active.peer
      active.peer=active.conn=null
      previous?.destroy()
      progress(attempt>1?'正在重新連線…':host?'正在建立房間…':'正在尋找房間…')
      let peer
      try {
        peer=active.peer=new Peer(prefix+(host?code:'guest-'+randomId(16)),{secure:true,config:{iceServers}})
      } catch {
        return fail(active,'瀏覽器不支援連線，請用 Chrome 或 Safari 開啟邀請')
      }
      const current=()=>session===active && peer===active.peer
      const retry=message=>{
        if(!current())return
        if(active.connected || attempt>=2)return fail(active,message)
        connect()
      }
      const closed=()=>retry('隊長已離開或連線中斷，請重新加入')
      const unavailable=()=>retry('無法連上配對服務，請檢查網路後再試')
      deadline(8000,unavailable)
      peer.on('error',error=>{
        if(!current())return
        if(error.type==='unavailable-id')return fail(active,'房號已被占用，請重新開房')
        if(active.connected && (host || active.conn?.open))return
        if(error.type==='peer-unavailable')return fail(active,'找不到房間，請確認房號並讓隊長保持遊戲開啟')
        if(error.type==='browser-incompatible')return fail(active,'請改用 Chrome 或 Safari 開啟')
        unavailable()
      })
      peer.on('close',closed)
      peer.on('disconnected',()=>{
        if(!current())return
        if(!active.connected)return unavailable()
        if(!host)return
        emit({type:'signal',online:false},active)
        clearTimeout(active.reconnect)
        active.reconnect=setTimeout(()=>{
          if(!current() || !peer.disconnected || peer.destroyed)return
          try{peer.reconnect()}catch{return closed()}
          deadline(9000,closed)
        },1200)
      })
      peer.on('connection',conn=>{
        if(current() && host && active.connected)attach(active,conn)
        else conn.close()
      })
      peer.on('open',()=>{
        if(!current())return
        if(host){
          clearTimeout(active.deadline)
          if(active.connected)return emit({type:'signal',online:true},active)
          active.connected=true
          active.rooms=createRooms(()=>code)
          active.visitors=new Map()
          active.local={readyState:1,bufferedAmount:0,send:raw=>emit(raw,active)}
          active.rooms.handle(active.local,{...msg,public:false})
          let check=0
          active.tick=setInterval(()=>{
            active.rooms.advance()
            const now=performance.now()
            if(now<check)return
            check=now+2500
            for(const [conn,visitor] of active.visitors){
              if(now-visitor.seen>30000){
                visitor.drop()
                conn.close()
              }
            }
          },8)
          return
        }
        if(active.conn)return
        progress(attempt===1?'正在連接隊長…':'第二次嘗試連接隊長…')
        const blocked=()=>retry('無法與隊長直連。請雙方以系統瀏覽器開啟，或切換 Wi-Fi 與行動網路後重試。')
        deadline(8500,blocked)
        let conn
        try{conn=active.conn=peer.connect(prefix+code,{serialization:'json',reliable:true})}
        catch{return blocked()}
        if(!conn)return blocked()
        conn.on('open',()=>{
          if(!current())return
          progress('正在確認球員席位…')
          deadline(6000,()=>fail(active,'隊長沒有回應，請讓隊長回到遊戲後重試'))
          conn.send(JSON.stringify(msg))
        })
        conn.on('close',closed)
        conn.on('error',closed)
        conn.on('data',raw=>{
          if(!current() || typeof raw!=='string' || raw.length>32768)return
          const m=parse(raw)
          if(!hostTypes.has(m?.type))return
          if(m.type==='room' && (m.code!==code || ![2,6].includes(m.slots?.length) || !m.slots[m.index]))return fail(active,'房間資料不符，請重新加入')
          if(!active.connected) {
            if(m.type==='error')return fail(active,m.message)
            if(m.type!=='room')return
            clearTimeout(active.deadline)
            active.connected=true
          }
          emit(raw,active)
        })
      })
    }
    connect()
  }
  window.addEventListener('pagehide',()=>{
    suspended=session ? {connected:!!session.connected} : null
    reset()
  })
  window.addEventListener('pageshow',()=>{
    if(!suspended)return
    if(suspended.connected)emit({type:'left'})
    emit({type:'error',message:'頁面已恢復，請重新建立或加入房間'})
    suspended=null
  })
  emit({type:'hello'})
  return channel
}
