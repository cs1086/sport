import { datestring } from './career.mjs?v=sport45'
import { MARK, PEAK } from './throwing.mjs?v=sport45'
export const DRILLS=Object.freeze({daily:'今日十球',bat:'打擊練習',pitch:'控球挑戰'})
export const DRILL_KEY='sunport.drills.1'
export const INSIDE_LIMIT=-3
export const METER_WINDUP=1.28
export const METER_QUICK=.94
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const PITCH_CONTROL_EASE=Object.freeze({fast:1.08,change:1,sinker:.96,slider:.92,curve:.88,split:.84})

// Seconds the bar of a pitch takes there and back. A tired arm hurries, up to
// 1.6 times as fast. The windup itself takes as long as ever, for the runners.
export const sweepOf=(quick,energy=100)=>
  (quick?METER_QUICK:METER_WINDUP)/(1+.6*(1-clamp(energy/100,0,1))**1.5)

// Half the width of the green and of the gold part on the bar, whose length is
// 1. Control, an easy pitch and a well-trained one make them wider; more effort
// and a quick delivery make them narrower. Being tired does not.
export function meterZone({control=1,type='fast',rank=1,power=1,quick=false}={}){
  const good=clamp(.068*(.65+.55*clamp(control,.5,2.5))*(PITCH_CONTROL_EASE[type]??1)*
    (1+.025*(clamp(rank,1,10)-1))*(1.18-.36*clamp(power??1,0,1))*(quick?.86:1),.045,.17)
  return {good,perfect:.44*good}
}

// A repeatable line of ten competitive strikes. It is independent of crowd,
// physics and CPU randomness, device frame rate and previous attempts.
function seeded(day){
  let n=Number(day.replaceAll('-',''))%2147483647 || 97
  return ()=>((n=n*16807%2147483647)-1)/2147483646
}
export function createDrill(options,player,types,random=Math.random){
  if(!options||!Object.hasOwn(DRILLS,options.kind))return null
  const {kind}=options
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
    return {type,aim,power,reason:pitch?'照暗號投，折返進綠區時出手':''}
  })
  return {kind,day,pattern,slow,attempts:[],score:0,longest:0,homers:0}
}

// Where a pitch really goes, and how hard, after both presses on its bar. Let
// go too soon and it stays up, too late and it ends up low. Not letting go at
// all is as bad as it gets. The rules judge it; nobody sends in a result.
export function releaseAt(delivery,{control=1,rank=1}={},minX=-1.5,maxX=1.5){
  const {type,quick,sweep,pressed}=delivery,power=delivery.power??1
  const zone=meterZone({control,type,rank,power,quick})
  const released=Number.isFinite(pressed)
  const delta=released?pressed-MARK*sweep:.36*sweep
  const off=Math.abs(delta)/(sweep*(1-PEAK))
  const perfect=released&&off<=zone.perfect,inZone=released&&off<=zone.good
  let miss=1,accuracy=0
  if(perfect){
    miss=0
    accuracy=100
  }else if(inZone){
    const t=(off-zone.perfect)/(zone.good-zone.perfect)
    miss=.14*t*t
    accuracy=Math.round(99-17*t)
  }else if(released){
    const over=clamp((off-zone.good)/.56,0,1)
    miss=.14+.86*over
    accuracy=Math.round(80*(1-over))
  }
  const drift=miss*Math.sign(delta||1)*(1.08-.16*clamp(control,1,2)),amount=.61+.57*power
  const aim=[clamp(delivery.aim[0]+.64*drift*amount,minX,maxX),
    clamp(delivery.aim[1]-.88*drift*amount,-1.5,1.5)]
  const boost=perfect?3:inZone?1:-Math.round(miss*5)
  return {aim,power,boost,perfect,inZone,accuracy,offset:released?Math.round(delta*1000):null}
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
    (release.perfect?20:release.inZone?10:0)+(pitch.type===target.type?15:0)):0):distance+(hr?50:0)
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
  return {kind,day,score,longest,homers,slow,done:attempts.length,limit:drill.pattern.length,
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
