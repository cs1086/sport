import {sendFrames,receiveFrames,streamVersion} from './stream.js?v=sport52'

export const highlightLimit=12
const firstPlays={hit:'h',rbi:'rbi',homer:'hr',steal:'sb',punch:'so'}
const databaseName='sunport.highlights.1'
const tables=['info','frames','drafts']
const full='珍藏區已滿。可在生涯紀錄刪除舊片段，或直接下載影片。'

// The replay can open on the very first result frame. Finish the home run,
// walk or umpire call on the presentation clock without changing the game.
export function clipDuration(clip){
  const last=clip.frames.at(-1)
  const result=last.phase==='result'
  const path=result&&last.ballPath?.homeRun
  const tail=!result?0:path?Math.max(2.32,path.seats-path.wall+1.68):
    last.walkFrom?2.44:last.strikes===3?1.65:
      last.pitch?.withdraw?(last.pitch.bodyHit?1.58:.91):
        // The glove comes away and the ball is shown. Getting up takes longer.
        /接殺|觸殺/.test(last.fieldOut||last.message)?
          clip.frames.find(g=>g.phase==='result').players.some(p=>p.lunge)?2.3:1.6:0
  const after=Math.max(0,tail-last.elapsed)
  return last.time-clip.frames[0].time+after
}
export function clipId(clip){
  const frame=clip.frames[0]
  return frame.matchId+'_'+frame.sequence+'_'+Math.round(clip.at*1000)
}
export function encodeClip(clip,actor,day,stars=[]){
  const key=clipId(clip),pack=sendFrames()
  const frames=clip.frames.map(frame=>{
    // Exclude all private controls and stats even for a locally saved play.
    const {pitchCall,walkToken,runControl,stats,log,traits,recent,practice,...s}=frame
    if(practice)s.practice={score:practice.score,kind:practice.kind}
    return pack(s)
  })
  const last=clip.frames.at(-1)
  const info={key,day,actor,at:clip.at,swingAt:clip.swingAt,label:clip.label,player:clip.player,stars,
    savedAt:Date.now(),duration:clipDuration(clip),clubs:last.clubs,batting:last.batting,
    distance:last.contactReport?.distance||0}
  return {info,data:JSON.stringify({version:streamVersion,frames})}
}
export function decodeClip({info,data}){
  const raw=JSON.parse(data)
  const error=()=>{throw Error('無法讀取這段重播。')}
  if(raw?.version!==streamVersion||!Array.isArray(raw.frames)||raw.frames.length<2||raw.frames.length>720)error()
  const read=receiveFrames()
  let time=-Infinity
  const frames=raw.frames.map(item=>{
    const frame=read(item)?.s
    if(!Number.isFinite(frame?.time)||frame.time<=time||frame.players?.length!==18||
      !frame.players.some(p=>p.id===info.actor)||!frame.ball)error()
    time=frame.time
    return frame
  })
  return {...info,description:frames.at(-1).message,frames}
}

// Store metadata separately: the career screen never loads a full animation
// until a play is chosen. An interrupted write cannot leave an orphaned row.
let connection
function open(){
  if(!connection)connection=new Promise((resolve,reject)=>{
    const request=indexedDB.open(databaseName,1)
    request.onupgradeneeded=()=>{
      for(const table of tables)request.result.createObjectStore(table)
    }
    request.onblocked=request.onerror=()=>reject(Error('這個瀏覽器無法開啟本機珍藏。'))
    request.onsuccess=()=>{
      const db=request.result
      db.onversionchange=()=>{db.close();connection=null}
      resolve(db)
    }
  })
  return connection
}
async function run(names,mode,action){
  const db=await open()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(names,mode)
    const stores=Object.fromEntries(names.map(n=>[n,tx.objectStore(n)]))
    let read
    tx.onabort=()=>reject(Error('無法儲存珍藏，請檢查瀏覽器儲存空間。'))
    tx.oncomplete=()=>resolve(read?.())
    read=action(stores)
  })
}
async function list(){
  const rows=await run(['info'],'readonly',({info})=>{
    const query=info.getAll()
    return ()=>query.result
  })
  return rows.sort((a,b)=>b.savedAt-a.savedAt)
}
async function write(entries){
  return run(['info','frames'],'readwrite',({info,frames})=>{
    const query=info.getAll()
    const added=[]
    query.onsuccess=()=>{
      const rows=new Map(query.result.map(x=>[x.key,x]))
      for(const entry of entries){
        const meta=entry.info,key=meta.key
        const prev=rows.get(key)
        if(!prev&&rows.size>=highlightLimit)continue
        const next={...meta,stars:[...new Set([...(prev?.stars||[]),...meta.stars])]}
        rows.set(key,next)
        info.put(next,key)
        frames.put(entry.data,key)
        added.push(next)
      }
    }
    return ()=>added
  })
}

export function createHighlights(today){
  let drafts=Promise.resolve()
  let matchId,first,prior,pending
  function stage({slot,match,ids,clip,actor,day}){
    const draft={match,ids,entry:encodeClip(clip,actor,day)}
    drafts=drafts.then(()=>run(['drafts'],'readwrite',stores=>{
      for(const id of ids)stores.drafts.put(draft,slot+'-'+id)
    })).catch(()=>{})
  }
  async function discard(g){
    const slot=g.league?'league':'quick'
    if(pending?.match===g.matchId)pending=null
    await drafts
    return run(['drafts'],'readwrite',stores=>{
      for(const id of Object.keys(firstPlays)){
        const key=slot+'-'+id
        const req=stores.drafts.get(key)
        req.onsuccess=()=>{if(req.result?.match===g.matchId)stores.drafts.delete(key)}
      }
    }).catch(()=>{})
  }
  function observe(g,actor,badges,clip){
    if(!g.solo||g.practice)return
    const line=g.stats[actor]
    if(g.matchId!==matchId){
      matchId=g.matchId
      first=new Set(Object.keys(firstPlays).filter(id=>!badges[id]&&!line[firstPlays[id]]))
      prior=pending=null
    }
    if(prior==='result'&&g.phase!=='result'&&pending){
      // Refresh the first-frame draft with the celebration and the ball
      // in the seats. Leaving early still keeps the original live play.
      stage(pending)
      pending=null
    }
    if(g.phase==='result'&&prior!=='result'&&clip?.frames.at(-1)?.time===g.time&&first.size){
      const ids=[...first].filter(id=>line[firstPlays[id]]>0)
      if(ids.length){
        ids.forEach(id=>first.delete(id))
        const slot=g.league?'league':'quick'
        // Save a draft for a paused game, separately from the 12 keepsakes.
        // A later plate appearance can never stand in for an earlier hit.
        pending={slot,match:matchId,ids,clip,actor,day:today()}
        stage(pending)
      }
    }
    prior=g.phase
  }
  async function settle(g,award){
    if(!g.solo||!award)return []
    const slot=g.league?'league':'quick'
    const earned=award.earned.filter(a=>firstPlays[a.id])
    if(!earned.length)return []
    await drafts
    const entries=await run(['drafts'],'readonly',stores=>{
      const queries=earned.map(a=>stores.drafts.get(slot+'-'+a.id))
      return ()=>{
        const found=new Map()
        for(const q of queries){
          const row=q.result
          if(row?.match!==g.matchId)continue
          const entry=row.entry
          entry.info.stars=earned.filter(a=>row.ids.includes(a.id)).map(a=>a.name)
          found.set(entry.info.key,entry)
        }
        return [...found.values()]
      }
    })
    if(!entries.length)return []
    const added=await write(entries)
    await discard(g)
    if(added.length<entries.length)throw Error(full)
    return added
  }
  return {observe,settle,discard,list,
    async save(clip,actor){
      const rows=await write([encodeClip(clip,actor,today())])
      if(!rows.length)throw Error(full)
      return rows[0]
    },
    async load(key){
      const row=await run(['info','frames'],'readonly',stores=>{
        const info=stores.info.get(key),data=stores.frames.get(key)
        return ()=>({info:info.result,data:data.result})
      })
      return decodeClip(row)
    },
    async remove(key){
      return run(['info','frames'],'readwrite',stores=>{
        stores.info.delete(key)
        stores.frames.delete(key)
      })
    }}
}
