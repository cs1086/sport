import {ALL_POINTS,PITCH_KEYS,TOP,pointsIn} from './abilities.mjs?v=sport50'
import {BETA,BETA_SEASON,RANK_SEASON} from './season.mjs?v=sport50'
export {PITCH_KEYS} from './abilities.mjs?v=sport50'
export {BETA,BETA_SEASON,RANK_SEASON} from './season.mjs?v=sport50'
// Currency is earned in the game, apart from the one gift below. Team
// facilities have a separate budget.
export const LEVEL_CAP=99
export const PITCH_PRICE=500, BREAKING_PRICE=100, POINT_PRICE=500
// Points come with player levels only. Setting this puts them in the shop, and
// back in the capsule machine.
export const POINTS_FOR_SALE=false
export const MAX_BOUGHT=ALL_POINTS-1
export const GAME_LEVEL=BETA?'rookie':'standard'
export const ACTIVE_SEASON=BETA?BETA_SEASON:RANK_SEASON
export const activeRanks=c=>BETA?c.betaRanked:c.ranked
export const emptyRanks=(season=RANK_SEASON)=>({season,games:0,ab:0,h:0,hr:0,rbi:0,coins:0})
// A player called 人馬王 has a trillion coins on top of their own. `gift` is
// what is left of it, all of it until the first purchase. It stays out of
// `coins`, which older versions of the game and the standings cap far lower,
// and it is out of reach under any other name.
export const KING='人馬王', KING_COINS=1e12
export const giftOf=c=>c.name===KING?c.gift??KING_COINS:0
export const spendable=c=>c.coins+giftOf(c)
// Keep a separate wallet total for standings. A reset must never erase
// the player's money, or republish a pre-reset balance on the next purchase.
export function changeCoins(c,amount,ranked=true){
  const paid=Math.min(giftOf(c),Math.max(0,-amount))
  if(paid){c.gift=giftOf(c)-paid;amount+=paid}
  const before=c.coins
  c.coins=Math.max(0,Math.min(1e9,before+amount))
  for(const [board,active] of [[c.ranked,!BETA],[c.betaRanked,BETA]]){
    if(!board)continue
    const earned=ranked&&active?c.coins-before:0
    board.coins=Math.max(0,Math.min(c.coins,board.coins+earned))
  }
}
export const completionXP={1:55,3:150,6:300,9:480}
export const completionCoins={1:120,3:240,6:340,9:420}
// Every level takes 4.25 % more than the last one, from 180 XP on. The way to
// the top is as long as it was when they went up by 48 each.
const GROWTH=1.0425, ALL_XP=245784
export const xpForLevel=lv=>Math.round(ALL_XP*(GROWTH**(lv-1)-1)/(GROWTH**(LEVEL_CAP-1)-1))
export const xpNeeded=lv=>lv>=LEVEL_CAP?0:xpForLevel(lv+1)-xpForLevel(lv)
export const validAmount=(n,cap=1e9)=>Number.isSafeInteger(n)&&n>=0&&n<=cap

// One point comes with every player level, the first one included.
export function progress(c){
  let lv=1
  while(lv<LEVEL_CAP&&c.xp>=xpForLevel(lv+1))lv++
  const total=lv+(c.boughtPoints||0)
  return {lv,left:lv===LEVEL_CAP?0:c.xp-xpForLevel(lv)+(c.inventory?.hundredths||0)/100,need:xpNeeded(lv),
    points:total-pointsIn(c.skills,c.pitches),total}
}
export function repertoire(raw){
  return Object.fromEntries(PITCH_KEYS.map(k=>[k,validAmount(raw?.[k],TOP)&&raw[k]?raw[k]:k==='fast'?1:0]))
}
export function validRepertoire(r){
  return !!r&&r.fast>=1&&PITCH_KEYS.every(k=>validAmount(r[k],TOP))
}
// Coins teach a pitch. Points make it better.
export const priceForPitch=(rank,type)=>rank!==0?Infinity:type==='curve'||type==='slider'?BREAKING_PRICE:PITCH_PRICE
// Check the exact rank that was displayed when the player confirmed. Another
// open tab may already have made the purchase or spent the same coins.
export function buyPitch(c,type,expected=c.pitches?.[type]){
  if(!PITCH_KEYS.includes(type)||!validRepertoire(c.pitches)||c.pitches[type]!==expected)return false
  const price=priceForPitch(expected,type)
  if(!Number.isFinite(price)||!validAmount(c.coins)||spendable(c)<price)return false
  changeCoins(c,-price)
  c.pitches[type]++
  return true
}
export function buyPoint(c,expected=c.boughtPoints){
  if(!POINTS_FOR_SALE||!validAmount(c.boughtPoints,MAX_BOUGHT-1)||c.boughtPoints!==expected||
    !validAmount(c.coins)||spendable(c)<POINT_PRICE)return false
  changeCoins(c,-POINT_PRICE)
  c.boughtPoints++
  return true
}
export function bonusFor(st){
  return 12*st.h+5*st.doubles+10*st.triples+20*st.hr+10*st.rbi+6*st.r+4*(st.bb+(st.hbp||0))+
    12*st.sb+4*st.assists+3*st.putouts+7*st.so+2*st.outs+8*st.sf
}

// Activity is stamped by the match simulation on meaningful controls. A full
// lobby of idle guests, bots, or a second player on your own side earns no boost.
export function opposition(g,player){
  const empty={people:0,rivals:0,level:0,percent:0}
  if(g.solo||g.practice||!player||player.bot)return empty
  const seen=new Set(),active=[]
  for(const p of g.players){
    if(!p||p.bot||!p.active||![0,1].includes(p.team)||seen.has(p.id)||active.length>=18)continue
    active.push(p)
    seen.add(p.id)
  }
  const rivals=active.filter(p=>p.team!==player.team)
  if(!seen.has(player.id)||!rivals.length)return empty
  const level=Math.round(rivals.reduce((sum,p)=>sum+(validAmount(p.level,LEVEL_CAP)&&p.level||1),0)/rivals.length)
  const percent=35+Math.round(45*(level-1)/(LEVEL_CAP-1))+2*(active.length-2)
  return {people:active.length,rivals:rivals.length,level,percent}
}

// Both sides receive the full length and opposition components. A victory
// is worth 8% of base pay. Batting and fielding bonuses are bounded by length.
export function matchPay(g,player,stats,diff){
  const n=g.innings,base=completionXP[n],baseCoins=completionCoins[n]
  const opponents=opposition(g,player)
  const outcome=diff>0?.08:diff===0?.04:0
  const skill=Math.min(15+14*n,bonusFor(stats))
  const rows=[
    ['length',base,baseCoins],
    ['players',Math.round(base*opponents.percent/100),Math.round(baseCoins*opponents.percent/100)],
    ['performance',skill,Math.round(skill/2)],
    ['result',Math.round(base*outcome),Math.round(baseCoins*outcome)]
  ]
  const bonus=rows.slice(1).reduce((sum,row)=>sum+row[1],0)
  const coins=rows.reduce((sum,row)=>sum+row[2],0)
  return {base,baseCoins,coins,bonus,opponents,rows}
}
