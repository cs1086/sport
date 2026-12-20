import { datestring } from './career.mjs?v=sport10'
export const DRILLS=Object.freeze({daily:'今日十球',bat:'打擊練習',pitch:'控球挑戰',grand:'再見滿貫'})
export const DRILL_KEY='sunport.drills.1'
export const RELEASE_POINT=.76
export const RELEASE_WINDOW=.056
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))

// A repeatable line of ten competitive strikes. It is independent of crowd,
// physics and CPU randomness, device frame rate and previous attempts.
function seeded(day){
  let n=Number(day.replaceAll('-',''))%2147483647 || 97
  return ()=>((n=n*16807%2147483647)-1)/2147483646
}
export function createDrill(options,player,types,random=Math.random){
  if(!options||!Object.hasOwn(DRILLS,options.kind))return null
  const {kind}=options
  if(kind==='grand'){
    // A fixed, shareable plate appearance. A two-strike foul keeps the
    // runners, count and inning intact and advances to the next pitch.
    if(player.team!==1)return null
    const pattern=[
      {type:'fast',aim:[.08,.03],power:.37},
      {type:'slider',aim:[-.39,-.27],power:.54},
      {type:'fast',aim:[-.21,.41],power:.69},
      {type:'split',aim:[.14,-.54],power:.6}
    ]
    return {kind,day:datestring(),pattern,slow:false,attempts:[],score:0,longest:0,homers:0}
  }
  const pitch=kind==='pitch',daily=kind==='daily'
  if(pitch?(player.pos!=='P'||player.team!==1):player.team!==0)return null
  const day=/^\d{4}-\d\d-\d\d$/.test(options.day)?options.day:datestring()
  const rand=daily?seeded(day):random
  const slow=kind==='bat'&&options.slow===true
  const fixed=kind==='bat'&&types.includes(options.type)?options.type:null
  const pattern=Array.from({length:10},(_,i)=>{
    const pick=()=>types[Math.min(types.length-1,Math.floor(rand()*types.length))]
    const type=fixed||(i===0?'fast':i<6&&daily?types[i]:pick())
    const center=kind==='bat'&&options.center===true
    const aim=center||daily&&i===0?[0,0]:pitch?
      [[-.71,.68],[.72,-.77],[.68,.68],[-.68,-.71],[-.63,.02],[.68,0],[0,-.72],[0,.69],[-.77,-.79],[.77,.78]][i]:
      [(rand()*2-1)*.82,(rand()*2-1)*.82]
    const power=slow?.13:Math.round((.34+rand()*.56)*100)/100
    return {type,aim,power,reason:pitch?'採用暗號，白圈縮進綠圈時出手':''}
  })
  return {kind,day,pattern,slow,attempts:[],score:0,longest:0,homers:0}
}

// Timing is measured by the host within the committed windup. No client
// timestamp or user-provided accuracy/velocity bonus can be submitted.
export function releaseAt(delivery,windup){
  const released=Number.isFinite(delivery.press)
  const delta=released?delivery.press-windup*RELEASE_POINT:.3
  const perfect=released&&Math.abs(delta)<=RELEASE_WINDOW
  const drift=clamp((Math.abs(delta)-RELEASE_WINDOW)/.235,0,1)*Math.sign(delta)
  const amount=.61+.57*delivery.power
  const aim=[delivery.aim[0]+.64*drift*amount,delivery.aim[1]-.88*drift*amount].map(n=>clamp(n,-1.5,1.5))
  return {aim,boost:perfect?3:-Math.round(Math.abs(drift)*5),perfect,offset:released?Math.round(delta*1000):null}
}
export function recordDrill(drill,pitch,message,hit,release){
  const control=drill.kind==='pitch'
  const target=drill.pattern[drill.attempts.length%drill.pattern.length]
  if(!target||!pitch)return
  const fair=!!hit?.exitSpeed&&!message.includes('界外')
  const distance=fair?Math.max(0,Math.round(hit.distance)):0
  const hr=fair&&message.startsWith('全壘打')
  const gap=control?Math.hypot(pitch.aim[0]-target.aim[0],pitch.aim[1]-target.aim[1]):0
  const points=control?(release?.offset!=null?Math.max(0,Math.round(65-gap*63)+
    (release.perfect?20:0)+(pitch.type===target.type?15:0)):0):distance+(hr?50:0)
  const row={type:pitch.type,speed:pitch.speed,aim:[...pitch.aim],points,distance,hr,message,
    exitSpeed:hit?.exitSpeed||0,offset:control?release?.offset??null:hit?.offset??null,
    ...(control?{goal:[...target.aim],targetType:target.type,perfect:!!release?.perfect}:{})}
  drill.attempts.push(row)
  drill.score+=points
  drill.longest=Math.max(drill.longest,distance)
  if(hr)drill.homers++
  return row
}
export function drillState(drill,over){
  const {kind,day,score,longest,homers,attempts,slow}=drill
  return {kind,day,score,longest,homers,slow,done:attempts.length,limit:kind==='grand'?null:drill.pattern.length,
    last:attempts.length?{...attempts.at(-1)}:null,...(over?{attempts:attempts.map(row=>({...row}))}:{})}
}
export function drillBest(storage,kind,day,score){
  try{
    const key=DRILL_KEY+'.'+kind
    const prev=JSON.parse(storage.getItem(key)||'null')
    const best=(kind!=='daily'||prev?.day===day)&&Number.isInteger(prev?.score)&&prev.score>=0?prev.score:0
    if(Number.isInteger(score)&&score>best){
      storage.setItem(key,JSON.stringify({day,score}))
      return {best:score,newBest:true,previous:best}
    }
    return {best}
  }catch{return {best:0,temporary:true}}
}


// A challenge can carry the ten points, but no player name, career, room or
// executable data. This comparison is for local play only, never an XP source.
export function validPace(points,total){
  return Array.isArray(points)&&points.length===10&&
    points.every(n=>Number.isInteger(n)&&n>=0&&n<=350)&&points.reduce((a,b)=>a+b,0)===total
}
function dateIndex(text){
  if(typeof text!=='string'||!/^\d{4}-\d\d-\d\d$/.test(text))return NaN
  const n=Date.parse(text+'T00:00:00Z')
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===text?n/86400000:NaN
}
export function readChallenge(query,day=datestring()){
  const stamp=query.get('challenge')
  if(!stamp)return null
  if(stamp!==day)return {expired:true}
  const total=query.get('target')
  if(!/^\d{1,4}$/.test(total)||+total>3500)return null
  const parts=query.get('pace')||''
  const scores=/^\d{1,3}(?:-\d{1,3}){9}$/.test(parts)?parts.split('-').map(Number):null
  return {total:+total,points:validPace(scores,+total)?scores:null}
}
export function dailyTrack(storage,day=datestring(),result){
  const key=DRILL_KEY+'.ten'
  let days=[]
  try{
    const saved=JSON.parse(storage?.getItem(key)??'[]')
    if(Array.isArray(saved))days=saved.filter(row=>Number.isFinite(dateIndex(row?.day))&&
      validPace(row.points,row.total)&&Number.isInteger(row.rounds)&&row.rounds>0)
  }catch{}
  let current=days.find(row=>row.day===day)
  if(result?.kind==='daily'&&result.day===day&&Number.isFinite(dateIndex(day))){
    const points=result.attempts?.map(r=>r.points)
    if(validPace(points,result.score)){
      const best=current&&current.total>=result.score?current:{day,points,total:result.score}
      current={...best,rounds:(current?.rounds||0)+1}
      days=[current,...days.filter(r=>r.day!==day)].sort((a,b)=>b.day.localeCompare(a.day)).slice(0,31)
      try{storage.setItem(key,JSON.stringify(days))}catch{}
    }
  }
  const index=dateIndex(day), ids=new Set(days.map(r=>dateIndex(r.day)))
  const week=Array.from({length:7},(_,i)=>ids.has(index-6+i))
  return {current,week,count:week.filter(Boolean).length}
}
export function paceText(race,done,score){
  if(!race)return ''
  if(!race.points||!done)return race.label+' '+race.total
  const gap=score-race.points.slice(0,done).reduce((a,b)=>a+b,0)
  return gap===0?'平手':(gap>0?'領先 ':'落後 ')+Math.abs(gap)
}

// Only a completed, off-the-bat grand slam qualifies for the distance board.
// This uses its own storage slot, never the nine-inning career award path.
export function slamLine(storage,state){
  const key=DRILL_KEY+'.grand'
  const fresh={tries:0,slams:0,streak:0,best:0,last:null}
  let line=fresh,temporary=false
  try{
    const stored=JSON.parse(storage.getItem(key)||'null')
    if(stored&&['tries','slams','streak','best'].every(k=>Number.isSafeInteger(stored[k])&&stored[k]>=0)&&
      stored.streak<=stored.slams&&stored.slams<=stored.tries&&stored.best<=300&&typeof stored.last==='string')line=stored
  }catch{temporary=true}
  if(!state||state.phase!=='over'||state.practice?.kind!=='grand'||!state.matchId||line.last===state.matchId)
    return {...line,temporary}
  const result=state.practice.last
  const success=state.score[1]===4&&!!result?.hr
  const metres=success?result.distance:0
  const next={tries:line.tries+1,slams:line.slams+Number(success),streak:success?line.streak+1:0,
    best:Math.max(line.best,metres),last:state.matchId}
  try{storage.setItem(key,JSON.stringify(next))}catch{temporary=true}
  return {...next,temporary,newBest:metres>line.best}
}
export function slamTarget(query){
  const v=query.get('distance')
  return query.get('play')==='grand'&&/^\d{3}$/.test(v)&&+v>=100&&+v<=300?+v:null
}
