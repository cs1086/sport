import {ACTIVE_SEASON,activeRanks,emptyRanks} from './economy.mjs?v=sport26'
import {cleanName,progress,battingAverage} from './career.mjs?v=sport26'

export const CATEGORIES={
  avg:['打擊率','AVG'],hr:['全壘打','HR'],rbi:['打點','RBI'],
  h:['安打','H'],coins:['球幣','G'],games:['場次','GAMES']
}
export const BOARD_SIZE=20
export const rankField=(key,minimum=false)=>key==='avg'&&minimum?'avg10':Object.hasOwn(CATEGORIES,key)?key:'avg'
export function boardLink(key,qualified=false){
  const field=rankField(key,qualified)
  const params=field==='avg10'?'avg&min=10':field
  return 'https://cs1086.github.io/sport/baseball/?play=ranks&sort='+params
}
export const isRate=field=>field==='avg'||field==='avg10'
export const minAtBats=field=>field==='avg10'?10:isRate(field)?1:0
export const averageKey=(h,ab,min=1)=>ab<min?-1:Math.floor(h*1000000/ab)
const label=name=>cleanName(name).replaceAll('<','＜').replaceAll('>','＞')||'小海'
const count=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const counts=['games','ab','h','hr','rbi']
// When the player restores an earlier save, the browser still owns its
// current-season record. Keep just the difference for future games. Never
// merge the wallet, import pre-reset totals or add the same backup twice.
export function restoreOffset(previous,incoming){
  if(!validScore(previous)||!validScore(incoming)||!counts.some(k=>previous[k]>incoming[k]))return null
  return Object.fromEntries(counts.map(k=>[k,previous[k]-incoming[k]]))
}
// The only projection allowed to leave a career. Never spread a profile or
// its totals, backup, partner receipts, match IDs or pitch purchases.
export function publicScore(c,offset){
  const record=activeRanks(c)
  const season=record?.season===ACTIVE_SEASON?record:emptyRanks(ACTIVE_SEASON)
  const retained=offset&&counts.every(k=>Number.isSafeInteger(offset[k]))
  const [games,ab,h,hr,rbi]=counts.map(k=>season[k]+(retained?offset[k]:0))
  const coins=season.coins
  return {name:label(c.name),club:c.club,level:progress(c).lv,games,ab,h,hr,rbi,coins,
    avg:averageKey(h,ab),avg10:averageKey(h,ab,10)}
}
export function validScore(s){
  return !!s&&typeof s.name==='string'&&s.name.length<=20&&s.name===label(s.name)&&
    count(s.club,3)&&count(s.level,99)&&s.level>0&&count(s.games,1e7)&&
    count(s.ab,s.games*256)&&count(s.h,s.ab)&&count(s.hr,s.h)&&
    count(s.rbi,s.games*1024)&&s.rbi>=s.hr&&count(s.coins,159000+1100*s.games)&&
    s.avg===averageKey(s.h,s.ab)&&s.avg10===averageKey(s.h,s.ab,10)
}
export const printValue=(s,field)=>isRate(field)?battingAverage(s):s[field].toLocaleString('en-US')
// Quantize at six decimal places for sorting and ties. The scoreboard shows
// the usual three decimals and the hit/at-bat pair to explain close ranks.
export function placeScores(rows,field){
  const entries=rows.filter(s=>validScore(s)&&s[field]>=0)
    .sort((a,b)=>b[field]-a[field]).slice(0,BOARD_SIZE)
  let prev
  return entries.map((s,i)=>{
    if(!i||s[field]!==entries[i-1][field])prev=i+1
    return {...s,rank:prev}
  })
}
