// A career owns the wallet. A game receives only its starting abilities.
import {newInventory,readInventory} from './capsule.mjs?v=sport46'
import {claimsOf} from './campaigns.mjs?v=sport46'
import {ACTIVE_SEASON,activeRanks,BETA_SEASON,GAME_LEVEL,KING_COINS,changeCoins,emptyRanks,LEVEL_CAP,SKILL_CAP,MAX_BOUGHT,progress,validAmount,validRepertoire,repertoire,matchPay,completionCoins} from './economy.mjs?v=sport46'
export {LEVEL_CAP,SKILL_CAP,progress,xpNeeded,completionXP,completionCoins,bonusFor} from './economy.mjs?v=sport46'
export const LENGTHS = [1, 3, 6, 9]
export const lengthOf = (n, fallback=3) => LENGTHS.includes(n) ? n : fallback
export const POSITIONS = ['P','C','1B','2B','3B','SS','LF','CF','RF']
const ORDER=['CF','SS','RF','1B','3B','LF','C','2B','P']
export const validOrder=order=>Array.isArray(order)&&order.length===9&&POSITIONS.every(pos=>order.includes(pos))
export function battingOrder(position,custom){
  if(!position)return [...ORDER]
  if(validOrder(custom))return [...custom]
  return [position,...ORDER.filter(v=>v!==position)]
}
export function moveBatter(c,from,to){
  if(![from,to].every(v=>Number.isInteger(v)&&v>=0&&v<9)||from===to)return false
  const order=battingOrder(c.position,c.lineup)
  order.splice(to,0,...order.splice(from,1))
  c.lineup=order
  return true
}
export function choosePosition(c,pos){
  if(!POSITIONS.includes(pos))return false
  if(c.lineup)c.lineup=c.lineup.map(p=>p===pos?c.position:p===c.position?pos:p)
  c.position=pos
  return true
}
export function jerseyFor(pos,hero,number){
  const initial=POSITIONS.indexOf(pos)+1
  return pos===hero&&number?number:initial===number&&hero?POSITIONS.indexOf(hero)+1:initial
}
export const teamTraits={
  P:'break',C:'arm','1B':'power','2B':'glove','3B':'power',SS:'vision',LF:'vision',CF:'speed',RF:'arm'
}
export const STANCES={classic:'標準式',compact:'短跨步',open:'開放式',kick:'高抬腿'}
export const stanceOf=value=>Object.hasOwn(STANCES,value)?value:'classic'
export const SKILLS = {
  velocity: ['球威', '投球', '出手球速', 1, ' km/h'],
  break: ['變化幅度', '投球', '變化球位移', 1.25, '%'],
  stamina: ['續航力', '投球', '投手耐力', 2, '%'],
  control: ['控球', '投球', '控球區間寬度', 5, '%'],
  power: ['打擊力道', '打擊', '擊球初速', .625, '%'],
  vision: ['打擊框', '打擊', '瞄準容許範圍', 1.25, '%'],
  speed: ['腳程', '跑壘', '跑壘及追球速度', .6, '%'],
  glove: ['守備範圍', '守備', '接球半徑', 2, ' cm'],
  arm: ['臂力', '守備', '傳球速度', .9, '%'],
}
export const CLUBS = [
  { name:'烈日橘隊', short:'烈日', mark:'S', town:'南方', color:'#e85625', style:'長打', boost:'power',
    players:['克魯茲','沃克','班克斯','凱恩','里德','羅培茲','波特','瑞斯','金'] },
  { name:'港灣藍隊', short:'港灣', mark:'H', town:'北港', color:'#3576ef', style:'強投', boost:'velocity',
    players:['海斯','布魯克斯','加爾薩','史東','戴維斯','弗林','佐藤','韋斯特','葛蘭特'] },
  { name:'青嶼飛隼', short:'青嶼', mark:'F', town:'東岸', color:'#008573', style:'快腿', boost:'speed',
    players:['邁爾斯','羅斯','布雷克','柯爾','拉莫斯','普萊斯','奎恩','李維拉','狄恩'] },
  { name:'山城雷霆', short:'山城', mark:'T', town:'山城', color:'#8440c7', style:'巧打', boost:'vision',
    players:['維加','康提','金恩','艾利斯','霍特','弗洛雷斯','塔拉','凱利','福特'] },
]
export const FACILITIES = {
  cage: ['室內打擊場','全隊打擊框','vision'],
  lab: ['投手研究室','全隊球威','velocity'],
  track: ['跑壘訓練場','全隊腳程','speed'],
  defense: ['守備訓練場','全隊臂力','arm'],
}
export const upgradeCost = level => [120,250,450][level] ?? Infinity
export const statKeys = ['ab','h','doubles','triples','hr','r','rbi','bb','ibb','hbp','k','sf','sb','cs','outs','so','pitches','bbAllowed','ibbAllowed','assists','putouts']
export const emptyStats = () => Object.fromEntries(statKeys.map(k=>[k,0]))
export const cleanName = value => typeof value === 'string' ?
  Array.from(value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,10).join('') : ''
const int = (v,max=1e8) => Number.isSafeInteger(v) && v>=0 && v<=max ? v : 0
const counters = (v,keys,max) => Object.fromEntries(keys.map(k=>[k,int(v?.[k],max)]))
export const skillsOf = s => counters(s,Object.keys(SKILLS),SKILL_CAP)
export const statLine = s => counters(s,statKeys)
export const battingAverage = s => s.ab ? (s.h/s.ab).toFixed(3).replace(/^0/,'') : '—'
export function onBasePercentage(s){
  const hbp=s.hbp||0
  const attempts=s.ab+s.bb+hbp+(s.sf||0)
  return attempts?((s.h+s.bb+hbp)/attempts).toFixed(3).replace(/^0/,''):'—'
}
// Both fielding skills widen the good part of the throwing bar, in percent.
export const STEADY = { glove: 2.8, arm: 1 }
export const skillEffect = (k,n) => '+' + +(SKILLS[k][3] * n).toFixed(3) + SKILLS[k][4]
export function traitsFor(s) {
  const effect=k=>s[k]*SKILLS[k][3]
  const ratio=k=>1+effect(k)/100
  return {run:+(7.7*ratio('speed')).toFixed(3),field:+(9.4*ratio('speed')).toFixed(3),
    reach:+(3.5+effect('glove')/100).toFixed(2),velocity:effect('velocity'),spin:ratio('break'),ride:s.break/SKILL_CAP,
    endurance:ratio('stamina'),control:ratio('control'),power:ratio('power'),vision:ratio('vision'),arm:ratio('arm'),
    // How much room there is for the second press on a throw.
    steady:+(1+(STEADY.glove*s.glove+STEADY.arm*s.arm)/100).toFixed(4)}
}
// The last km/h requires the player's own final training point, even
// in a club with a fully upgraded pitching lab.
export function velocityBonus(level,velocity) {
  const earned=Math.min(LEVEL_CAP,Math.max(1,level))-1
  return Math.floor(20*earned/(LEVEL_CAP-1))+Math.min(earned,velocity,SKILL_CAP)
}
export function uniformSkills(skills,club,facilities,level=1) {
  const ranks=skillsOf(skills)
  const add=k=>{ranks[k]=Math.min(SKILL_CAP,ranks[k]+1)}
  if(CLUBS[club]){
    if(level>=5)add(CLUBS[club].boost)
    for(const [id,def] of Object.entries(FACILITIES)){
      for(let i=0;i<int(facilities?.[id],3);i++)add(def[2])
    }
  }
  return ranks
}

// Local builds are self-reported, so validate every value at the host.
// Neither a player's wallet nor their career history leaves their browser.
export function cleanBuild(v){
  const level=int(v?.level,LEVEL_CAP)||1
  const boughtPoints=int(v?.boughtPoints,MAX_BOUGHT)
  const skills=skillsOf(v?.skills)
  if(Object.values(skills).reduce((a,b)=>a+b,0)>level-1+boughtPoints){
    return {level:1,boughtPoints:0,skills:skillsOf(),pitches:repertoire()}
  }
  return {level,boughtPoints,skills,pitches:repertoire(v?.pitches)}
}
export const playerBuild=c=>cleanBuild({level:progress(c).lv,boughtPoints:c.boughtPoints,skills:c.skills,pitches:c.pitches})
export const achievements = [
  ['debut','初登場','games',1,'完賽',20], ['hit','首支安打','h',1,'安打',30],
  ['rbi','第一分打點','rbi',1,'打點',35], ['run','踏上本壘','r',1,'得分',25],
  ['two','長打開張','doubles',1,'二壘安打',40], ['triple','全速繞壘','triples',1,'三壘安打',75],
  ['homer','首轟','hr',1,'全壘打',60], ['steal','快腿出擊','sb',1,'盜壘成功',40],
  ['walk','選球眼','bb',1,'四壞保送',25], ['sac','高飛犧牲','sf',1,'犧牲飛球',40],
  ['win','初嚐勝利','wins',1,'勝場',35], ['nine','九局到底','full',1,'九局完賽',90],
  ['out','守備第一步','putouts',1,'刺殺',25], ['assist','雷射肩','assists',1,'助殺',30],
  ['punch','首度奪三振','so',1,'奪三振',35], ['mound','奪三振好手','so',30,'奪三振',120],
  ['ace','王牌投手','so',100,'奪三振',300], ['hits10','十安里程碑','h',10,'安打',60],
  ['hits50','安打製造機','h',50,'安打',160], ['hits100','百安俱樂部','h',100,'安打',350],
  ['rbi25','得點圈專家','rbi',25,'打點',125], ['rbi100','百打點','rbi',100,'打點',360],
  ['bombs','重砲手','hr',20,'全壘打',260], ['wheels','壘間閃電','sb',20,'盜壘成功',180],
  ['gold','金手套','assists',30,'助殺',130], ['grind','百場老將','games',100,'完賽',500],
  ['series','完成球季','seasons',1,'完整球季',150], ['cup','冠軍戒指','titles',1,'奪冠',250],
  ['dynasty','三座金盃','titles',3,'奪冠',600], ['daily','每日之星','challenges',7,'完成挑戰',150],
].map(([id,name,key,goal,label,xp])=>({id,name,key,goal,label,xp}))
const tallyKeys = [...statKeys,'games','wins','draws','full','titles','seasons','challenges']
export function train(c,key,n=1) {
  if(!Object.hasOwn(SKILLS,key)||![1,-1].includes(n)||c.skills[key]+n<0||c.skills[key]+n>SKILL_CAP)return false
  if(n>0&&progress(c).points<=0)return false
  c.skills[key]+=n
  return true
}
export const BUILDS={
  hitter:['強打者',['power','vision','power','speed','vision']],
  pitcher:['王牌投手',['velocity','control','break','stamina','velocity','control']],
  defender:['快腿守備',['speed','glove','arm','speed','vision']],
}
export function trainBuild(c,selection){
  if(!Object.hasOwn(BUILDS,selection))return false
  const primary=BUILDS[selection][1]
  let left=progress(c).points,spent=0
  while(left>0){
    const preferred=primary.some(k=>c.skills[k]<SKILL_CAP)?primary:Object.keys(SKILLS)
    const before=left
    for(const k of preferred){
      if(!left)break
      if(train(c,k)){left--;spent++}
    }
    if(left===before)break
  }
  return spent
}
export function improve(c,id) {
  const cost=upgradeCost(c.facilities[id])
  if(!Object.hasOwn(FACILITIES,id)||c.funds<cost)return false
  c.funds-=cost
  c.facilities[id]++
  return true
}

export const datestring = (date=new Date()) => date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0')
const challenges = [
  ['h','擊出一支安打'],['rbi','打回一分'],['wins','拿下一勝'],['r','跑回本壘'],
  ['on','安打或保送上壘'],['base','累積兩個壘打數'],['field','完成一次刺殺或助殺'],
]
export function daily(c,day=datestring()) {
  const [key,label]=challenges[Math.abs(Math.floor(Date.parse(day)/86400000))%challenges.length]||challenges[0]
  const same=c.daily?.day===day
  return { day,key,label,first:same,done:same&&c.daily.done }
}

// Four clubs, each opponent at home and away. The top two play a title game.
// Pairings list away then home. Each round commits the other fixture once.
const rounds=[[[0,1],[2,3]],[[3,0],[1,2]],[[0,2],[1,3]]]
export const schedule=[...rounds,...rounds.map(pairs=>pairs.map(([a,b])=>[b,a]))]
export function newSeason(year=1) {
  return { year, results:[], champion:null, stats:{} }
}
export function standings(c) {
  const rows=CLUBS.map((_,id)=>({id,w:0,l:0,t:0,rf:0,ra:0}))
  for(const {clubs,score} of c.season.results.slice(0,12))for(let t=0;t<2;t++) {
    const r=rows[clubs[t]], diff=score[t]-score[1-t]
    r[diff>0?'w':diff<0?'l':'t']++
    r.rf+=score[t];r.ra+=score[1-t]
  }
  return rows.sort((a,b)=>2*(b.w-a.w)+b.t-a.t||(b.rf-b.ra)-(a.rf-a.ra)||b.rf-a.rf||a.id-b.id)
}
export function fixture(c) {
  if(c.season.champion!==null)return null
  const n=c.season.results.length/2
  if(n<6)return schedule[n].find(pair=>pair.includes(c.club))
  return standings(c).slice(0,2).reverse().map(r=>r.id)
}
export const fixtureKey=c=>[c.season.year,c.club,c.season.results.length].join('-')
export function signClub(c,id) {
  if(!Number.isInteger(id)||!CLUBS[id]||c.season.results.length&&c.season.champion===null)return false
  if(c.season.champion!==null)c.season=newSeason(c.season.year+1)
  c.club=id
  return true
}
function simulatePair(clubs,random,final=false) {
  const score=clubs.map(()=>Math.floor(random()*5)+Math.floor(random()*4))
  if(final&&score[0]===score[1])score[1]++
  return {clubs,score}
}
function seasonGame(c,score,random) {
  const s=c.season, pair=fixture(c), round=s.results.length/2
  const record={clubs:[...pair],score:[...score]}
  if(round===6&&score[0]===score[1])return '冠軍戰和局，擇日重賽'
  s.results.push(record)
  if(round<6)s.results.push(simulatePair(schedule[round].find(p=>!p.includes(c.club)),random))
  if(s.results.length===12&&!fixture(c).includes(c.club))s.results.push(simulatePair(fixture(c),random,true))
  if(s.results.length<13)return s.results.length===12?'晉級冠軍戰':'例行賽第 '+(round+1)+' 戰完成'
  const final=s.results.at(-1)
  s.champion=final.clubs[Number(final.score[1]>final.score[0])]
  c.totals.seasons++
  if(s.champion===c.club)c.totals.titles++
  c.honours.unshift({year:s.year,champion:s.champion,club:c.club,rank:standings(c).findIndex(r=>r.id===c.club)+1})
  c.honours.length=Math.min(c.honours.length,24)
  return CLUBS[s.champion].short+'奪冠'
}

export const SAVE_KEY='sunport.career.1'
export const CHECKPOINT='sunport.game.1'
export function createCareer(name='小海') {
  return {version:2,name:cleanName(name)||'小海',number:6,position:'SS',stance:'classic',lineup:null,xp:0,skills:skillsOf(),
    coins:0,inventory:newInventory(),ranked:emptyRanks(),betaRanked:emptyRanks(BETA_SEASON),boughtPoints:0,pitches:repertoire(),linked:claimsOf(),
    totals:counters(null,tallyKeys),badges:{},club:1,facilities:counters(null,Object.keys(FACILITIES)),
    funds:0,daily:null,season:newSeason(),honours:[],history:[],settled:[],difficulty:GAME_LEVEL}
}
function validScore(v) {
  return Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=0&&n<10000)
}
const validClub=id=>Number.isInteger(id)&&!!CLUBS[id]
const validDay=day=>typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))
const validKey=key=>typeof key==='string'&&/^[a-zA-Z0-9_-]{1,72}$/.test(key)
const samePair=(a,b)=>Array.isArray(a)&&a.length===2&&a.every((n,i)=>n===b[i])
// Rebuild from a whitelist even for a local save. Never pass imported markup,
// future versions, illegal lineups or half-written schedules to the UI.
export function readCareer(raw) {
  const v=typeof raw==='string'?JSON.parse(raw):raw
  const invalid=()=>{throw Error('無法讀取這份球員存檔，請選擇完整的生涯備份。')}
  if(!v||![1,2].includes(v.version)||!v.totals||!v.skills||!validClub(v.club)||!Array.isArray(v.history)||
    !Array.isArray(v.season?.results)||!int(v.season.year)||!Array.isArray(v.settled))invalid()
  const c=createCareer(v.name)
  c.number=int(v.number,99)||1
  c.stance=stanceOf(v.stance)
  c.position=POSITIONS.includes(v.position)?v.position:'SS'
  if(v.lineup!=null&&!validOrder(v.lineup))invalid()
  c.lineup=v.lineup?[...v.lineup]:null
  c.xp=int(v.xp,1e9);c.club=v.club
  if(v.version===1){
    // Keep existing XP. Preserve allocations up to earned points, removing
    // the old starting grant and refunding no unearned points on conversion.
    let available=progress(c).points
    for(const [k,n] of Object.entries(skillsOf(v.skills))){
      c.skills[k]=Math.min(available,n)
      available-=c.skills[k]
    }
  }else{
    const requiredSkills=Object.keys(SKILLS).filter(k=>k!=='control')
    if(!validAmount(v.coins)||!validAmount(v.boughtPoints,MAX_BOUGHT)||!validRepertoire(v.pitches)||
      requiredSkills.some(k=>!validAmount(v.skills[k],SKILL_CAP))||
      (v.skills.control!==undefined&&!validAmount(v.skills.control,SKILL_CAP)))invalid()
    c.inventory=readInventory(v.inventory)
    c.linked=claimsOf(v.linked)
    c.coins=v.coins;c.boughtPoints=v.boughtPoints;c.pitches=repertoire(v.pitches)
    if(validAmount(v.gift,KING_COINS))c.gift=v.gift
    c.skills=skillsOf(v.skills)
  }
  c.totals=counters(v.totals,tallyKeys)
  // Pre-reset careers and backups retain every personal accomplishment.
  // Only results earned under this set of rules can populate the new boards.
  for(const field of ['ranked','betaRanked']){
    const r=v[field]
    if(v.version!==2||r?.season!==c[field].season)continue
    for(const key of ['games','ab','h','hr','rbi','coins']){
      if(!validAmount(r[key],key==='coins'?c.coins:c.totals[key]))invalid()
      c[field][key]=r[key]
    }
    if(r.h>r.ab||r.hr>r.h||r.rbi<r.hr||r.ab>256*r.games||r.rbi>1024*r.games)invalid()
  }
  if(progress(c).points<0||v.xp!==c.xp||c.totals.h>c.totals.ab||c.totals.wins+c.totals.draws>c.totals.games)invalid()
  for(const a of achievements)if(c.totals[a.key]>=a.goal&&validDay(v.badges?.[a.id]))c.badges[a.id]=v.badges[a.id]
  c.facilities=counters(v.facilities,Object.keys(FACILITIES),3)
  c.funds=int(v.funds)
  if(validDay(v.daily?.day))c.daily={day:v.daily.day,done:!!v.daily.done}
  const season=c.season=newSeason(v.season.year)
  for(const pos of ['me',...POSITIONS]){
    const st=v.season.stats?.[pos]
    if(st){
      if(int(st.h)>int(st.ab))invalid()
      season.stats[pos]=statLine(st)
    }
  }
  const list=v.season.results
  if(list.length>13||list.length%2&&list.length!==13)invalid()
  for(const [i,r] of list.entries()){
    const pair=i===12?fixture(c):schedule[Math.floor(i/2)].find(clubs=>clubs.includes(c.club)===(i%2===0))
    if(!samePair(r?.clubs,pair)||!validScore(r.score))invalid()
    season.results.push({clubs:[...pair],score:[...r.score]})
    if(i===12){
      if(r.score[0]===r.score[1])invalid()
      season.champion=pair[Number(r.score[1]>r.score[0])]
    }
  }
  if(season.champion!==v.season.champion||list.length===12&&!fixture(c).includes(c.club))invalid()
  if(Array.isArray(v.honours))for(const r of v.honours.slice(0,24)){
    if(validClub(r?.club)&&validClub(r.champion)&&int(r.year)&&int(r.rank,4))c.honours.push({year:r.year,club:r.club,champion:r.champion,rank:r.rank})
  }
  for(const r of v.history.slice(0,24)) {
    if(!validScore(r?.score)||!validDay(r.day)||![1,0].includes(r.team))continue
    c.history.push({day:r.day,score:[...r.score],team:r.team,innings:lengthOf(r.innings),played:int(r.played)||lengthOf(r.innings),
      clubs:Array.isArray(r.clubs)&&r.clubs.length===2&&r.clubs.every(validClub)?[...r.clubs]:[0,1],
      season:int(r.season),xp:int(r.xp),coins:v.version===1?completionCoins[lengthOf(r.innings)]:int(r.coins),
      opponents:int(r.opponents,18),boost:int(r.boost,112),stats:statLine(r.stats),position:POSITIONS.includes(r.position)?r.position:'SS'})
  }
  if(v.version===1){
    // Credit the original games once. The older record only held the latest
    // 24 results plus career counts for completed and regulation games.
    const recent=c.history.slice(0,c.totals.games)
    const older=Math.max(0,c.totals.games-recent.length)
    const full=Math.min(older,Math.max(0,c.totals.full-recent.filter(r=>r.innings===9).length))
    c.coins=Math.min(1e9,recent.reduce((sum,g)=>sum+g.coins,0)+full*completionCoins[9]+(older-full)*completionCoins[1])
  }
  c.settled=v.settled.filter(validKey).slice(0,512)
  return c
}

// The sole award path. Match and season results are one transaction, keyed by
// a fresh match id even on a rematch with the same players and score.
export function completeGame(c,g,id,{key,day=datestring(),seasonKey=null,random=Math.random}={}) {
  if(g?.phase!=='over'||g.practice||!LENGTHS.includes(g.innings)||!Number.isInteger(g.inning)||
      g.inning<g.innings||g.inning>(g.innings===9?12:g.innings)||!validScore(g.score)||
      g.innings===9&&g.inning<12&&g.score[0]===g.score[1]||
      ![0,1].includes(g.batting)||![0,1,2,3].includes(g.outs)||!Array.isArray(g.players)||
      g.matchId!=null&&key!==g.matchId||
      !validKey(key)||!validDay(day)||c.settled.includes(key)||!g.stats?.[id])return null
  const p=g.players.find(v=>v.id===id)
  if(!p||p.bot||![0,1].includes(p.team))return null
  const homeAhead=g.score[1]>g.score[0]
  if(!(g.batting===1&&homeAhead)&&!(g.outs===3&&(g.batting===1||homeAhead)))return null
  const team=p.team,stats=statLine(g.stats[id]),diff=g.score[team]-g.score[1-team]
  const counted=seasonKey&&seasonKey===fixtureKey(c)&&fixture(c)?.[team]===c.club&&samePair(g.clubs,fixture(c))
  const before=progress(c)
  const t=c.totals
  t.games++
  if(diff>0)t.wins++
  if(!diff)t.draws++
  if(g.innings===9)t.full++
  for(const k of statKeys)t[k]+=stats[k]
  const challenge=daily(c,day)
  const dailyValue={...stats,field:stats.assists+stats.putouts,wins:Number(diff>0),on:stats.h+stats.bb+stats.hbp,base:stats.h+stats.doubles+2*stats.triples+3*stats.hr}
  const completed=!challenge.done&&dailyValue[challenge.key]>=(challenge.key==='base'?2:1)
  if(completed)t.challenges++
  c.daily={day,done:completed||challenge.done}
  const season=counted?c.season.year:0
  if(counted)for(const player of g.players){
    if(player.team!==team||!POSITIONS.includes(player.pos))continue
    const slot=player.id===id?'me':player.pos
    const line=c.season.stats[slot]??=emptyStats()
    const today=statLine(g.stats[player.id])
    for(const key of statKeys)line[key]+=today[key]
  }
  const league=counted?seasonGame(c,g.score,random):''
  const titles=!!(counted&&c.season.champion===c.club)
  const credits=(counted?65:20)+g.innings*8+(diff>0?20:0)+(titles?200:0)
  c.funds+=credits
  const earned=achievements.filter(a=>!c.badges[a.id]&&t[a.key]>=a.goal)
  for(const a of earned)c.badges[a.id]=day
  const pay=matchPay(g,p,stats,diff)
  const {base,bonus,coins,opponents}=pay
  const ranked=g.rankingSeason===ACTIVE_SEASON&&g.difficulty===GAME_LEVEL
  const board=activeRanks(c)
  if(ranked){
    board.games++
    for(const k of ['ab','h','hr','rbi'])board[k]+=stats[k]
  }
  changeCoins(c,coins,ranked)
  const rewards=earned.reduce((sum,a)=>sum+a.xp,0)+(!challenge.first?30:0)+(completed?70:0)
  const xp=base+bonus+rewards
  c.xp=Math.min(1e9,c.xp+xp)
  const after=progress(c)
  c.history.unshift({day,team,clubs:season?[...g.clubs]:[0,1],score:[...g.score],season,
    stats,innings:g.innings,played:g.inning,position:p.pos,xp,coins,opponents:opponents.people,boost:opponents.percent})
  c.history.length=Math.min(24,c.history.length)
  c.settled.unshift(key)
  c.settled.length=Math.min(512,c.settled.length)
  return {key,xp,...pay,rewards,credits,earned,league,completed,first:!challenge.first,before,after}
}

// Read the latest committed copy before each write so another tab's completed
// match is not overwritten by a stale skill screen. Failed writes keep a
// recoverable, exportable copy in memory, with an explicit warning in the UI.
export function careerStore(storage,initialName) {
  let blocked=false,dirty=false,record,serial
  const listeners=new Set()
  try {
    serial=storage.getItem(SAVE_KEY)
    record=serial?readCareer(serial):createCareer(initialName)
    if(serial&&JSON.parse(serial).version===1){
      // Leave an untouched copy on upgrade. Low storage may be enough to
      // replace the existing record but insufficient for a second copy.
      try{
        if(!storage.getItem(SAVE_KEY+'.v1'))storage.setItem(SAVE_KEY+'.v1',serial)
      }catch{}
      write()
    }
  } catch { blocked=true;record=createCareer(initialName) }
  function refresh(){
    if(blocked||dirty)return
    try{
      const s=storage.getItem(SAVE_KEY)
      if(s&&s!==serial){record=readCareer(s);serial=s}
    }catch{blocked=true}
  }
  function write(){
    if(blocked)return
    try{
      serial=JSON.stringify(record)
      storage.setItem(SAVE_KEY,serial)
      dirty=false
    }catch{dirty=true}
  }
  return {
    get current(){return record},
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
    get temporary(){return blocked||dirty},
    refresh,
    update(fn){
      refresh()
      const changed=fn(record)
      if(changed!==null&&changed!==false){
        write()
        if(!blocked&&!dirty)for(const fn of listeners)fn('update')
      }
      return changed
    },
    restore(raw){
      refresh()
      const recovered=readCareer(raw)
      const previous=record
      // Keep the previous copy locally when replacing a player.
      if(storage&&serial)storage.setItem(SAVE_KEY+'.previous',serial)
      record=recovered;blocked=false
      write()
      for(const fn of listeners)fn('restore',previous)
    },
  }
}
