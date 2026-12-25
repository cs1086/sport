// Shop prices are in earned game coins. The machine and the displayed
// odds use the same integer tickets. There is no paid currency or cash-out.
import {LEVEL_CAP,MAX_BOUGHT,PITCH_KEYS,PITCH_PRICE,POINTS_FOR_SALE,POINT_PRICE,changeCoins,priceForPitch,progress,
  spendable,validAmount,validRepertoire,xpForLevel,xpNeeded} from './economy.mjs?v=sport49'

export const DRAW_PRICE=1000
export const DRINK_PRICE=500
export const TICKETS=1000
export const prizes=Object.freeze([
  {key:'coins',tickets:250,value:100},
  {key:'purse',tickets:300,value:250},
  {key:'drink',tickets:307,drinks:1,value:DRINK_PRICE},
  {key:'trio',tickets:130,drinks:3,value:3*DRINK_PRICE},
  {key:'case',tickets:10,drinks:10,value:10*DRINK_PRICE},
  // While points cannot be had for coins, their ticket goes to the pitches. The
  // two are worth the same.
  {key:'pitch',tickets:POINTS_FOR_SALE?2:3,value:PITCH_PRICE},
  {key:'point',tickets:POINTS_FOR_SALE?1:0,value:POINT_PRICE}
].map(Object.freeze))
export const expectedValue=prizes.reduce((n,p)=>n+p.tickets*p.value,0)/TICKETS
const lookup=new Map(prizes.map(p=>[p.key,p]))
export const missingPitches=c=>PITCH_KEYS.filter(k=>!c.pitches[k])
// The pitch draw is uniform within the player's remaining repertoire.
export function prizeEstimate(c){
  const values=missingPitches(c).map(k=>priceForPitch(0,k))
  if(!values.length)values.push(PITCH_PRICE)
  const mean=values.reduce((sum,n)=>sum+n,0)/values.length
  const average=expectedValue+(mean-PITCH_PRICE)*lookup.get('pitch').tickets/TICKETS
  return {low:Math.min(...values),high:Math.max(...values),average:Math.round(average*100)/100}
}
export const newInventory=()=>({drinks:0,hundredths:0,draws:0,recent:[]})

export function readInventory(raw){
  if(raw===undefined)return newInventory()
  if(!raw||!validAmount(raw.drinks,10000000)||!validAmount(raw.hundredths,99)||
    !validAmount(raw.draws)||!Array.isArray(raw.recent))throw Error('轉蛋紀錄不完整')
  // History is for display only. Never apply any reward when loading it.
  const recent=[]
  for(const r of raw.recent.slice(0,Math.min(8,raw.draws))){
    if(!lookup.has(r?.key))continue
    const pitch=r.key==='pitch'&&PITCH_KEYS.slice(1).includes(r.pitch)?r.pitch:null
    if(r.key==='pitch'&&!pitch&&!r.exchange)continue
    recent.push({key:r.key,pitch,exchange:r.exchange===true})
  }
  return {drinks:raw.drinks,hundredths:raw.hundredths,draws:raw.draws,recent}
}

export function ticketPrize(ticket){
  if(!validAmount(ticket,TICKETS-1))throw RangeError('無效的轉蛋序號')
  for(const p of prizes){
    if(ticket<p.tickets)return p
    ticket-=p.tickets
  }
  throw RangeError('獎池機率不完整')
}

function drawIndex(n){
  // Reject the partial tail of the range so every ticket is equally likely.
  const bound=2**32-(2**32%n),r=new Uint32Array(1)
  do{crypto.getRandomValues(r)}while(r[0]>=bound)
  return r[0]%n
}

export function orderFor(c,action){
  const {draws,drinks,hundredths}=c.inventory
  const price=action==='draw'?DRAW_PRICE:action==='buy'?DRINK_PRICE:0
  const state=[spendable(c),draws,drinks,hundredths,c.xp,c.boughtPoints,...PITCH_KEYS.map(k=>c.pitches[k])].join('/')
  return {action,price,state}
}

// The order is valid once only, including across two tabs that opened
// the same machine. The career store persists the debit and prize together.
export function fulfill(c,order,random=drawIndex){
  if(!order||!validAmount(c.coins)||!validRepertoire(c.pitches)||!validAmount(c.boughtPoints,MAX_BOUGHT))return false
  const {action,price,state}=orderFor(c,order.action)
  if(price!==order.price||state!==order.state||price>spendable(c))return false
  const inv=c.inventory,p=progress(c)
  if(action==='buy'){
    if(!p.need||inv.drinks>=1e7)return false
    changeCoins(c,-price)
    inv.drinks++
    return {action}
  }
  if(action==='use'||action==='use10'){
    if(!p.need||!inv.drinks)return false
    const before=c.xp*100+inv.hundredths
    let used=0,lv=p.lv
    while(used<(action==='use'?1:10)&&inv.drinks&&lv<LEVEL_CAP){
      // One bottle is exactly 1% of this level, even when XP is fractional.
      const hundredths=inv.hundredths+xpNeeded(lv)
      c.xp+=Math.floor(hundredths/100)
      inv.hundredths=hundredths%100
      inv.drinks--;used++
      if(c.xp>=xpForLevel(lv+1))lv++
      if(lv===LEVEL_CAP){c.xp=xpForLevel(lv);inv.hundredths=0}
    }
    return {action,used,xp:(c.xp*100+inv.hundredths-before)/100,level:lv,levels:lv-p.lv}
  }
  if(action==='exchange'){
    if(p.need||!inv.drinks||c.coins+DRINK_PRICE>1e9)return false
    inv.drinks--
    changeCoins(c,DRINK_PRICE,false)
    return {action}
  }
  if(action!=='draw'||inv.draws>=1e9)return false
  const reward=ticketPrize(random(TICKETS))
  const unowned=missingPitches(c)
  const pitch=reward.key==='pitch'&&unowned.length?unowned[random(unowned.length)]:null
  const exchange=reward.key==='pitch'?!pitch:reward.key==='point'?c.boughtPoints===MAX_BOUGHT:
    !!reward.drinks&&(!p.need||inv.drinks+reward.drinks>1e7)
  const coins=exchange||reward.key==='coins'||reward.key==='purse'?reward.value:0
  if(c.coins-price+coins>1e9)return false
  // Only net spend reduces this period's standings. A full inventory
  // exchange can never boost a competitive balance above gameplay earnings.
  changeCoins(c,Math.min(0,coins-price))
  if(coins>price)changeCoins(c,coins-price,false)
  if(!exchange){
    if(pitch)c.pitches[pitch]=1
    else if(reward.key==='point')c.boughtPoints++
    else if(reward.drinks)inv.drinks+=reward.drinks
  }
  const result={key:reward.key,pitch,exchange}
  inv.draws++
  inv.recent.unshift(result)
  inv.recent.length=Math.min(8,inv.recent.length)
  return {action,...result}
}
