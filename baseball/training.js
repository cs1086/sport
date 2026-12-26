import {PITCHES, RELEASE_DISTANCE, figuresFor, pitchSpeed, pitchFlight, pitchCondition, pitchSpin} from './game.mjs?v=sport51'
import {ABILITIES, PITCH_KEYS, TOP, capAt, opensAt, ratingsFor, spinFor} from './abilities.mjs?v=sport51'
import {MAX_BOUGHT, POINT_PRICE, POINTS_FOR_SALE, priceForPitch, completionCoins, progress, spendable} from './economy.mjs?v=sport51'
import {BUILDS, FACILITY_LEVEL, SKILLS, levelOf, playerBuild, skillName} from './career.mjs?v=sport51'

export const money=n=>n.toLocaleString('en-US')
const guide={
  fast:['四縫線','靠球速壓縮揮棒時間。等級越高尾勁越強，球像往上飄，打者容易揮到球的下緣。'],
  curve:['大幅下墜','先往上拱再墜入低角度，適合接在高直球後。'],
  change:['減速偏移','模仿直球出手，以速差讓打者提早出棒。'],
  slider:['橫向滑移','末段向側邊滑開。兩好球後試著瞄準外角邊緣。'],
  sinker:['內縮下沉','貼近打者手邊下沉。壘上有人時，試著製造滾地雙殺。'],
  split:['末段急墜','在本壘前明顯下墜，適合引誘打者追打低球。']
}
const freshArm=c=>pitchCondition(0,ratingsFor(playerBuild(c).skills))
export const wallet=c=>`<span class="wallet"><i aria-hidden="true">G</i><b>${money(spendable(c))}</b> 球幣</span>`

// Plot a fixed-power pitch to the centre. Horizontal position follows flight
// progress. The second axis follows the signed displacement along the break
// direction, relative to a gravity-only ball with the same endpoints.
export function movement(type,rank,condition=pitchCondition(0,ratingsFor())){
  const speed=pitchSpeed(type,.5,false,condition)
  const pitch={type,speed,aim:[0,0],duration:RELEASE_DISTANCE*3.6/(speed*.95),spin:pitchSpin(spinFor(type,rank),condition)}
  const pts=Array.from({length:81},(_,n)=>{
    const t=pitch.duration*n/80
    const a=pitchFlight(pitch,t).ball,b=pitchFlight({...pitch,spin:0},t).ball
    return {x:100*(a.x-b.x),z:100*(a.z-b.z)}
  })
  const len=p=>Math.hypot(p.x,p.z)
  const peak=pts.reduce((a,b)=>len(a)>len(b)?a:b)
  return {cm:len(peak).toFixed(1),dx:peak.x,dz:peak.z,values:pts.map(len)}
}
function paths(type,rank,condition){
  const current=movement(type,rank||1,condition),next=movement(type,Math.min(TOP,Math.max(1,rank+1)),condition)
  const scale=Math.min(32,99/Math.max(1,...next.values))
  const path=values=>values.map((n,i)=>(i?'L':'M')+(21+i*4.45).toFixed(1)+' '+(115-scale*n).toFixed(1)).join(' ')
  const d=path(next.values)
  const level=rank?rank===TOP?'已滿級':'下一級':'學會後'
  return `<div class="pitch-plot">
    <svg viewBox="0 0 398 144" role="img" aria-label="${PITCHES[type].name}旋轉位移，${level} ${next.cm} 公分">
      <defs><linearGradient id="trail" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#57ebd1" stop-opacity=".24"/><stop offset="1" stop-color="#57ebd1" stop-opacity=".025"/></linearGradient></defs>
      <path d="M21 15H377M21 40H377M21 65H377M21 90H377M110 10V115M199 10V115M288 10V115" fill="none" stroke="#5786b4" stroke-opacity=".27" stroke-dasharray="3 4"/>
      <path d="M21 115H377" stroke="#dcecff" opacity=".48"/>
      <path d="${d}Z" fill="url(#trail)"/>
      ${rank&&rank<TOP?`<path d="${path(current.values)}" fill="none" stroke="#febf56" stroke-width="2.5" stroke-dasharray="6 4"/>`:''}
      <path d="${d}" stroke="#80f8dc" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <circle r="4" cx="21" cy="115" fill="#b9cde5"/><circle r="4" cx="377" cy="115" fill="#fff"/>
      <circle class="trace-dot" r="5" fill="white" stroke="#50debc" stroke-width="2" cx="199" cy="${115-scale*next.values[40]}"/>
      <g fill="#bed1e1" font-size="12"><text x="8" y="136">出手</text><text x="390" y="136" text-anchor="end">本壘</text></g>
    </svg>
    <div><span>最大位移</span>${rank&&rank<TOP?`<span class="prior">${current.cm}</span> → `:''}<b>${next.cm} cm</b><small>${level}</small></div>
  </div>`
}
export function quote(c,key){
  const point=key==='point',rank=point?c.boughtPoints:c.pitches[key]
  const price=point?(rank<MAX_BOUGHT?POINT_PRICE:Infinity):priceForPitch(rank,key)
  const label=point?'購買 1 點技能點':'學習'+PITCHES[key].name
  return {key,rank,price,label,coins:spendable(c)}
}
function offer(c,key,{pending,notice}){
  const {price,label}=quote(c,key)
  const have=spendable(c),short=price-have
  const action=key==='point'?'購買 1 點技能點':'永久學習'
  const message=notice?`<div class="shop-message" role="status">${notice}</div>`:''
  if(price===Infinity)return message+(key==='point'?'<div class="shop-max">額外技能點已滿</div>':
    c.pitches[key]===TOP?'<div class="shop-max">已達最高等級</div>':'<button class="gold shop-train" data-tab="training">用技能點升級</button>')
  if(pending?.key===key)return `<section class="confirm-buy">
    <b>${label}</b>
    <p>花費 ${money(price)} 球幣，剩餘 ${money(Math.max(0,have-price))}。購買後無法退幣。</p>
    <div><button id="cancelPurchase">取消</button><button id="confirmPurchase" class="gold">確認花費 ${money(price)}</button></div>
  </section>`
  return message+`<button class="gold shop-buy" data-buy="${key}" ${short>0?'disabled':''}>
      ${action}<strong>${money(price)} 球幣</strong></button>
    ${short>0?`<div class="shop-distance"><span>還差 ${money(short)} 球幣</span><small>九局完賽約 ${Math.ceil(short/completionCoins[9])} 場</small></div>
    <div class="shop-progress"><i style="width:${100*have/price}%"></i></div>`:''}`
}
export function pointsOffer(c,ctx){
  if(!POINTS_FOR_SALE)return ''
  return `<section class="point-shop"><div>${wallet(c)}<p>每次可買 1 點。最高 99 級，額外技能點已取得 ${c.boughtPoints} / ${MAX_BOUGHT}。</p></div>
    <div>${offer(c,'point',ctx)}</div></section>`
}
export function arsenal(c,ctx){
  const type=ctx.pitch,rank=c.pitches[type],pitch=PITCHES[type]
  const condition=freshArm(c),speed=power=>pitchSpeed(type,power,false,condition)
  return `<header class="shop-head">${shopTabs('shop')}${wallet(c)}</header>
    <div class="arsenal">
      <div class="arsenal-list">${PITCH_KEYS.map((code,i)=>{
        const n=c.pitches[code]
        return `<button data-shop="${code}" aria-pressed="${code===type}">
          <span class="pitch-num">0${i+1}</span><div><strong>${PITCHES[code].name}</strong><small>${guide[code][0]}</small></div>
          <b class="${n?'owned':'unowned'}">${n?'Lv. '+n:money(priceForPitch(0,code))+' 幣'}</b>
        </button>`
      }).join('')}</div>
      <section class="pitch-focus">
        <header><h3>${pitch.name}</h3><b>${rank?'LV. '+rank+' / '+TOP:'封測借用 Lv. 1'}</b><span>${speed(0)} – ${speed(1)} km/h</span></header>
        <div class="pitch-levels">${Array.from({length:TOP},(_,i)=>`<i class="${i<rank?'on':i===rank?'next':''}"></i>`).join('')}</div>
        <p>${guide[type][1]}</p>
        ${paths(type,rank,condition)}
        ${offer(c,type,ctx)}
      </section>
    </div>
    <p class="shop-note">封測全開，未購買的球種可免費使用 1 級。學會後永久保留，並能用技能點升級。圖中以 50% 力道投向正中，顯示球路偏離自然下墜的距離。等級越高位移越大，下一場生效。</p>
    <details class="pay-note"><summary>如何賺球幣？</summary>
      <p>完賽及商城連動活動都能賺球幣。1、3、6、9 局完賽分別保底 120、240、340、420。真人對戰依參與人數和對手平均等級額外加給，敗方也能領。1、3、6、9 局賽中，自己和至少一位對手分別須有 1、1、2、3 局實際操作。個人表現和勝場另計。預估場數只算九局保底。</p>
    </details>`
}

// ---------- Training ----------

// What every ability comes to on the field: a name, the figure in the rules,
// its decimals and its unit.
const worth={
  power:[['直球最快','fastball',0,'km/h'],['強振最遠','carry',0,'公尺'],['傳球','throwing',0,'km/h']],
  speed:[['跑一壘','first',1,'秒'],['追球','chase',1,'公尺/秒'],['跳起','leap',0,'公分']],
  flex:[['瞄準範圍','reach',1,'公分'],['傳球綠區','onTarget',0,'%'],['撲球起身','getUp',1,'秒']],
  stamina:[['全力約可投','pitches',0,'球']],
  control:[['投球綠區','green',0,'%']]
}
// The figures at this level, and at the next one if it can be reached.
function gains(key,level,next,condition){
  const line=(name,now,then,unit)=>`<span>${name} <b>${now}${then==null||then===now?'':`<em> → ${then}</em>`}</b> ${unit}</span>`
  if(PITCH_KEYS.includes(key))
    return line('位移',movement(key,level,condition).cm,next?movement(key,next,condition).cm:null,'公分')+
      line('最快',pitchSpeed(key,1,false,condition),null,'km/h')
  const [now,then]=[level,next].map(n=>n&&figuresFor(ratingsFor({[key]:n})))
  return worth[key].map(([name,id,digits,unit])=>line(name,now[id].toFixed(digits),then&&then[id].toFixed(digits),unit)).join('')
}
function trainee(c,key,{lv,points,condition}){
  const pitch=PITCH_KEYS.includes(key),level=levelOf(c,key),cap=capAt(lv),open=level>0&&level<cap,name=pitch?PITCHES[key].name:skillName(key)
  const note=pitch?guide[key][0]:SKILLS[key][1]
  const control=!level?`<button class="learn" data-shop="${key}">學會後可升級　<b>${money(priceForPitch(0,key))} 球幣</b></button>`:
    `<button data-minus="${key}" aria-label="減少${name}"${level<2?' disabled':''}>−</button>
      <div class="rank-pips"><b>Lv. ${level} <small>/ ${TOP}${level===cap&&cap<TOP?'　球員 Lv. '+opensAt(cap+1)+' 開放下一級':''}</small></b>
        <div>${Array.from({length:TOP},(_,i)=>`<i class="${i<level?'on':i<cap?'':'shut'}"></i>`).join('')}</div></div>
      <button data-plus="${key}" aria-label="提升${name}"${open&&points?'':' disabled'}>+</button>`
  return `<section data-ability="${key}"><div><strong>${name}</strong><small>${note}</small></div>
    <p class="gains">${gains(key,level||1,open?level+1:null,condition)}</p>
    <div>${control}</div></section>`
}
export function training(c,ctx,meter){
  const p=progress(c),cap=capAt(p.lv),condition=freshArm(c),state={...p,condition}
  const cards=keys=>`<div class="attributes">${keys.map(key=>trainee(c,key,state)).join('')}</div>`
  return `<div class="rank-strip">${meter(p)}<strong>可用技能點　<b>${p.points}</b></strong></div>
    ${c.refund==null?'':`<section class="refund-note" role="status"><strong>能力改版，技能點已全數退回</strong>
      <p>原本的九項能力改成五項能力加六種球路，每項從 1 級練到 10 級，請重新分配。${c.refund?'買技能點和升級球種花掉的 '+money(c.refund)+' 球幣也退回錢包。':''}</p></section>`}
    <p>球員每升一級得 1 點，按 ＋ 分配，按 − 取回，下一場生效。${cap<TOP?'目前單項最高 '+cap+' 級，球員 Lv. '+opensAt(cap+1)+' 開放 '+(cap+1)+' 級，Lv. '+opensAt(TOP)+' 全部開放。':'已開放到最高 '+TOP+' 級。'}</p>
    ${pointsOffer(c,ctx)}
    <div class="builds"><small>自動分配剩餘點數</small>${Object.entries(BUILDS).map(([id,[name]])=>`<button data-build="${id}"${p.points?'':' disabled'}>${name}</button>`).join('')}
      <button data-refund="yes"${p.points===p.total?' disabled':''}>全部取回</button>
    </div>
    <div class="cap"><h3>五項能力</h3><small>全壘打牆在 100 公尺</small></div>${cards(ABILITIES)}
    <div class="cap"><h3>六種球路</h3><small>位移以 50% 力道計算</small></div>${cards(PITCH_KEYS)}
    <p>強振會用上全部力量，一般揮棒只用上四成。電腦球員的總點數跟著你的等級走，兩隊相同。球團賽另有加成：球員 Lv. 5 起球團專長加 1 級，每級設施再加 ${FACILITY_LEVEL} 級，單項最高 ${TOP} 級。</p>`
}

import {partnerURLs,gyms,recruits,earnedFromPartners,awards} from './campaigns.mjs?v=sport51'

export const shopTabs=active=>`<div role="group" class="shop-tabs" aria-label="商城">
  <button data-tab="shop" aria-pressed="${active==='shop'}">球種商店</button>
  <button data-tab="capsule" aria-pressed="${active==='capsule'}">球場轉蛋</button>
  <button data-tab="events" aria-pressed="${active==='events'}">連動活動 <b>送球幣</b></button>
</div>`
export function events(c,ctx){
  const claims=c.linked,n=claims.gyms.filter(Boolean).length,m=claims.allies.length
  const total=earnedFromPartners(claims)
  const origin=typeof location==='undefined'||location.origin===new URL(partnerURLs.island).origin
  return `<header class="shop-head">${shopTabs('events')}${wallet(c)}</header>
    <div class="event-ledger"><div><strong>跨遊戲連動</strong>　已入帳 <b>${money(total)}</b> 球幣</div>
      <div class="event-actions"><button id="eventInvite">邀請圖卡</button><button id="syncEvents">重新核對</button></div></div>
    <div id="collabStatus" role="status">${ctx.notice||''}</div>
    <div class="event-grid">
      <article class="event-card">
        <div class="event-art island"><span>環島挑戰</span><h3>貓哥夢<span>環島物語</span></h3></div>
        <div class="event-body">
          <div class="event-row">道館首勝　${n} / 8 <b>每座 +${money(awards.gym)}</b></div>
          <div class="gym-stamps">${gyms.map((city,i)=>`<span class="${claims.gyms[i]?'done':''}">${claims.gyms[i]?'✓ ':''}${city}</span>`).join('')}</div>
          <div class="event-row">擊敗四天王<b>+${money(awards.elite)}</b></div>
          <p>${claims.elite?'✓ 通關獎勵已入帳':'在玉山聯盟打贏四位天王，領取一次通關獎勵。'}</p>
          <a href="${partnerURLs.island}" target="_blank" rel="noopener noreferrer">挑戰道館 <span aria-hidden="true">↗</span></a>
        </div>
      </article>
      <article class="event-card">
        <div class="event-art heroes"><span>九星連珠</span><h3>貓哥群俠傳</h3></div>
        <div class="event-body">
          <div class="event-row">招募新隊友<b>每人 +${money(awards.hero)}</b></div>
          <div class="allies-count"><b>${m}</b> / ${recruits.length} 人</div>
          <div class="shop-progress"><i style="width:${100*m/recruits.length}%"></i></div>
          <p>出戰與待命隊友都算。主角、重複入隊、不同存檔中的相同隊友不重複計算。</p>
          <a href="${partnerURLs.heroes}" target="_blank" rel="noopener noreferrer">踏入江湖 <span aria-hidden="true">↗</span></a>
        </div>
      </article>
    </div>
    <p class="shop-note">${origin?'同一瀏覽器的訪客存檔會自動入帳。':'本機版無法讀取正式站存檔。<a href="https://cs1086.github.io/sport/baseball/?play=events" target="_blank" rel="noopener noreferrer">到正式站領取</a>。'}每項獎勵只領一次，包含活動前已達成的進度。遊戲進度只在本機核對。</p>
    <details class="pay-note island-help">
      <summary>用其他裝置或雲端帳號玩貓哥夢？</summary>
      <p>在貓哥夢選「匯出存檔」，再選取下載的 JSON 檔核對道館與四天王。只保留已領獎項目，不會上傳或覆蓋遊戲存檔。</p>
      <input type="file" id="islandFile" accept=".json,application/json" hidden>
      <button id="checkIsland">選擇貓哥夢備份</button>
    </details>`
}
