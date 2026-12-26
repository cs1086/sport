import { ARM_SLOTS, isHand } from './delivery.mjs?v=sport52'
import { INSIDE_LIMIT } from './drills.mjs?v=sport52'
import { GAME_LEVEL } from './economy.mjs?v=sport52'
import { Game, PITCHES, POS } from './game.mjs?v=sport52'
import { CHECKPOINT, CLUBS, LENGTHS, cleanName, cleanBuild, statLine, validOrder, stanceOf } from './career.mjs?v=sport52'

// A save point always starts at a dead ball. No timer, uncommitted throw,
// private input, or object reference from a live play is serialized.
export function saveGame(game,profile,options) {
  if(game.practice||game.phase!=='ready'&&game.phase!=='result')return null
  const {matchId,inning,innings,batting,outs,score,strikes,balls,cursors,sequence,line,errors,
    workload,stats,pitchHistory,pitchReview,lastPitch,log,scouting}=game
  return JSON.stringify({version:2,rankingSeason:game.rankingSeason,matchId,profile,options,inning,innings,batting,outs,score,strikes,balls,
    cursors,sequence,line,errors,workload,stats,pitchHistory,pitchReview,lastPitch,log,scouting,
    sides:game.players.filter(p=>!p.bot).map(({id,batHand,throwHand,armSlot})=>({id,batHand,throwHand,armSlot})),
    started:[...game.startedBatting],runners:game.runners.map(({id,start,credit})=>({id,start,credit})),
    next:game.phase==='result',endAtBat:!!game.endAtBat})
}

// The first saves knew other abilities. Their match goes on with the ones the
// player has now.
export function renewSave(raw,build) {
  const s=JSON.parse(raw)
  return s.version===1?JSON.stringify({...s,version:2,options:{...s.options,...build}}):raw
}

const pair=(v,check)=>Array.isArray(v)&&v.length===2&&v.every(check)
const uint=(v,n=10000)=>Number.isInteger(v)&&v>=0&&v<=n
const isPitch=p=>p&&Object.hasOwn(PITCHES,p.type)&&pair(p.aim,Number.isFinite)&&
  Math.abs(p.aim[0])<=-INSIDE_LIMIT&&Math.abs(p.aim[1])<=1.5
export function loadGame(raw) {
  const s=JSON.parse(raw)
  const {profile:p,options:o,innings,batting,inning}=s
  if(![1,2].includes(s.version)||!LENGTHS.includes(innings)||p?.id!=='local-player'||!POS.includes(p.pos)||
    !uint(p.team,1)||!uint(batting,1)||!uint(inning,innings===9?12:innings)||!inning||
    !uint(s.outs,s.next?3:2)||!uint(s.balls,s.next?4:3)||!uint(s.strikes,s.next?3:2)||
    !pair(s.score,uintValue)||!uint(s.sequence,1000000)||
    typeof s.matchId!=='string'||!/^[a-z0-9_-]{1,72}$/i.test(s.matchId)||
    !pair(s.workload,n=>Number.isFinite(n)&&n>=0)||!pair(s.errors,uintValue)||
    !pair(s.line,(row,t)=>Array.isArray(row)&&row.length<=inning&&row.every(n=>n===null||uint(n))&&
      row.reduce((sum,n)=>sum+(n||0),0)===s.score[t]))throw Error('比賽存檔不完整')
  function uintValue(n){return uint(n)}
  const profile={id:p.id,team:p.team,pos:p.pos,name:cleanName(p.name)||'小海'}
  const options={...cleanBuild(s.version===1?{level:o.level}:o),stance:stanceOf(o.stance),number:uint(o.number,99)?o.number:0,
    difficulty:GAME_LEVEL}
  if(o.clubs){
    if(!pair(o.clubs,n=>uint(n,CLUBS.length-1))||o.clubs[0]===o.clubs[1])throw Error('球團資料錯誤')
    if(o.lineup!=null&&!validOrder(o.lineup))throw Error('打序錯誤')
    if(o.lineup)options.lineup=[...o.lineup]
    options.clubs=o.clubs
    options.facilities=o.facilities
    options.seasonKey=o.seasonKey
  }
  const game=new Game([profile],innings,Math.random,options)
  const teamMate=game.byId.get(profile.id)
  const choice=Array.isArray(s.sides)&&s.sides.find(row=>row?.id===profile.id)
  if(choice){
    if(isHand(choice.batHand))teamMate.batHand=choice.batHand
    if(isHand(choice.throwHand))teamMate.throwHand=choice.throwHand
    if(typeof choice.armSlot==='string'&&Object.hasOwn(ARM_SLOTS,choice.armSlot))teamMate.armSlot=choice.armSlot
  }
  // Preserve old checkpoints for personal play but keep pre-reset innings
  // out of the new competition, including after a second save.
  if(s.rankingSeason!==game.rankingSeason)game.rankingSeason=null
  if(!pair(s.cursors,(n,t)=>uint(n,game.order[t].length-1))||s.runners.length>3||
    new Set(s.runners.map(r=>r.start)).size!==s.runners.length||
    new Set(s.runners.map(r=>r.id)).size!==s.runners.length||
    s.runners.some(r=>!uint(r.start,3)||!r.start||game.byId.get(r.id)?.team!==batting||
      game.byId.get(r.credit)?.team!==batting))throw Error('打序或壘包資料錯誤')
  for(const key of ['matchId','inning','batting','outs','score','strikes','balls','cursors','sequence','line','errors','workload'])game[key]=s[key]
  for(const player of game.players)game.stats[player.id]=statLine(s.stats[player.id])
  game.runners=s.runners.map(({id,start,credit})=>({id,start,credit}))
  game.startedBatting=new Set(s.started.filter(id=>game.byId.has(id)))
  game.lastPitch=pair(s.lastPitch,p=>!p||isPitch(p))?s.lastPitch:[null,null]
  game.scouting=pair(s.scouting,Array.isArray)?s.scouting.map(row=>row.filter(isPitch).slice(-12)):[[],[]]
  game.pitchReview=isPitch(s.pitchReview)?s.pitchReview:null
  game.pitchHistory=s.pitchHistory.filter(isPitch).slice(-12)
  game.log=s.log.filter(x=>typeof x==='string').slice(0,12)
  if(s.next){game.endAtBat=!!s.endAtBat;game.nextPlay()}
  else game.prepare()
  return {game,profile,options}
}

export function gameSlots(storage,notice) {
  const key=league=>CHECKPOINT+(league?'.league':'.quick')
  let warned=false
  const warn=()=>{if(!warned)notice('未能儲存比賽，請確認瀏覽器可使用本機儲存空間。');warned=true}
  return {
    read(league){
      try{
        const data=storage?.getItem(key(league))
        if(!data)return null
        const {game,profile,options}=loadGame(data)
        if(!!game.league!==!!league)return null
        return {data,game,profile,options}
      }catch{return null}
    },
    save(league,data){
      try{storage.setItem(key(league),data)}catch{warn()}
    },
    clear(league,id){
      try{
        const raw=storage?.getItem(key(league))
        if(raw&&JSON.parse(raw).matchId===id)storage.removeItem(key(league))
      }catch{warn()}
    }
  }
}
