import {changeCoins} from './economy.mjs?v=sport41'

// Same-origin visitor saves on the three GitHub Pages sites. Only public
// milestone identifiers are kept. Never scan accounts, drafts or test slots.
export const ISLAND_KEY='formosa_save_v1'
export const HERO_KEYS=Array.from({length:4},(_,i)=>'sgqxz_save_'+i)
export const partnerKeys=[ISLAND_KEY,...HERO_KEYS]
export const eventPage='https://cs1086.github.io/sport/baseball/?play=events'
export const partnerURLs={
  island:'https://cs1086.github.io/formosa-monsters/',
  heroes:'https://cs1086.github.io/sanguo-rpg-play/'
}
export const gyms=['基隆','宜蘭','花蓮','台東','高雄','台南','台中','台北']
const elite=['ice','fighting','psychic','dark']
// Stable recruit IDs from the released roster. The protagonist, guests and
// unknown strings in a damaged file cannot turn into repeatable rewards.
export const recruits=[
  'zhaoyun huatuo diaochan zhuge huangzhong ganning sunss xuchu machao lvbu',
  'huangyy zuoci luzhishen linchong wusong wuyong gongsunsheng songjiang likui huarong',
  'yanqing yangzhi husanniang shiqian panjinlian shijin huyanzhuo xuning guansheng qinming',
  'zhangqing lujunyi guanyu zhangfei xushu caiwenji guojia zhangliao yujin zhanghe',
  'xuhuang jiangziya nezha lijing yangjian leizhenzi huangtianhua yangren longji daji',
  'huangfeihu dengjiugong dengchanyu tuxingsun yinjiao suhu liubang zhangliang fankuai hanxin',
  'chenping jixin pengyue yumeiren jibu yingbu zhonglimo xiangbo fanzeng guojing',
  'huangrong yangguo xiaolongnv zhangwuji xiaozhao linghuchong xiaofeng duanyu xuzhu hufei',
  'chenglingsu weixiaobao zhoubotong xiexun lixunhuan afei chuliuxiang hutiehua luxiaofeng huamanlou',
  'ximenchuixue xiaoyuer huawuque fuhongxue xiaoshiyilang fengsiniang sunxiaohong yegucheng lianxing'
].join(' ').split(' ')
const allowed=new Set(recruits)
export const awards={gym:5000,elite:20000,hero:1000}
export const campaignMaximum=gyms.length*awards.gym+awards.elite+recruits.length*awards.hero
export function claimsOf(v){
  const listed=Array.isArray(v?.allies)?new Set(v.allies):new Set()
  return {
    gyms:gyms.map((_,i)=>v?.gyms?.[i]===true),
    elite:v?.elite===true,
    allies:recruits.filter(id=>listed.has(id))
  }
}
export function earnedFromPartners(claims){
  return claims.gyms.filter(Boolean).length*awards.gym+(claims.elite?awards.elite:0)+claims.allies.length*awards.hero
}

function mergeSlot(out,key,raw){
  if(!raw)return
  const data=typeof raw==='string'?JSON.parse(raw):raw
  if(key===ISLAND_KEY){
    const s=data?.state||data
    if(!s||![1,2].includes(s.version??1)||!Array.isArray(s.player?.badges)||!s.flags||typeof s.flags!=='object')return
    for(let i=0;i<gyms.length;i++){
      if(s.player.badges[i]===true||s.flags['badge'+(i+1)]===true)out.gyms[i]=true
    }
    // The four flags are cleared on a new run. The champion flag is permanent.
    if(s.flags.champion===true||elite.every(k=>s.flags['beat_elite_'+k]===true))out.elite=true
  }else if(HERO_KEYS.includes(key)){
    if(!data||data.v!==1||!Array.isArray(data.party)||!Array.isArray(data.reserve)||!data.chars)return
    for(const id of [...data.party,...data.reserve]){
      if(allowed.has(id)&&data.chars[id]?.id===id&&!out.allies.includes(id))out.allies.push(id)
    }
  }
}
// Optional, explicit file selection for a different browser or a cloud
// account. Parse the export in memory and keep only its milestone flags.
export function islandExport(raw){
  const data=JSON.parse(raw),s=data?.state
  if(!Number.isFinite(data?.savedAt)||![1,2].includes(s?.version)||
    !Array.isArray(s.player?.badges)||s.player.badges.length!==8||
    !s.player.badges.every(ok=>typeof ok==='boolean')||
    !s.flags||typeof s.flags!=='object'||Array.isArray(s.flags)||
    !Array.isArray(s.party)||typeof s.location?.map!=='string'||!s.location.map||
    !Array.isArray(s.pc?.boxes)||!s.pc.boxes.length)throw Error('無法辨識貓哥夢備份')
  const out=claimsOf()
  mergeSlot(out,ISLAND_KEY,data)
  return out
}
export function partnerProgress(storage,change){
  const out=claimsOf()
  for(const key of partnerKeys){
    try{
      const raw=key===change?.key?change.newValue:storage?.getItem(key)
      mergeSlot(out,key,raw)
    }catch{/* Each independent save is optional. */}
  }
  return out
}

// The receipt and wallet change are serialized in the same career update.
export function creditPartners(c,found){
  const before=claimsOf(c.linked)
  const after=claimsOf({
    gyms:before.gyms.map((ok,i)=>ok||found.gyms[i]),
    elite:before.elite||found.elite,
    allies:[...before.allies,...found.allies]
  })
  const amount=earnedFromPartners(after)-earnedFromPartners(before)
  if(amount<=0)return null
  c.linked=after
  changeCoins(c,amount)
  return amount
}
