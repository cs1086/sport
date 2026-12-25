import {
  completionCoins, playerBuild, SKILL_CAP, LEVEL_CAP, achievements, STANCES, battingOrder, BUILDS, choosePosition, CLUBS, completionXP, daily, emptyStats, jerseyFor, moveBatter, teamTraits, trainBuild, datestring, FACILITIES,
  fixture, fixtureKey, improve, LENGTHS, POSITIONS, progress, readCareer, schedule,
  signClub, skillEffect, STEADY, velocityBonus, SKILLS, standings, train, upgradeCost, battingAverage, onBasePercentage
} from './career.mjs?v=sport46'
import {fulfill,orderFor} from './capsule.mjs?v=sport46'
import {capsuleShop} from './capsule-shop.js?v=sport46'
import {playSound} from './audio.js?v=sport46'
import {BETA,buyPitch,buyPoint,spendable} from './economy.mjs?v=sport46'
import {partnerKeys,partnerProgress,creditPartners,islandExport,eventPage,campaignMaximum} from './campaigns.mjs?v=sport46'
import {arsenal,events,money,wallet,pointsOffer,quote} from './training.js?v=sport46'
import {dailyTrack} from './drills.mjs?v=sport46'
import {highlightLimit} from './highlights.js?v=sport46'

const $=s=>document.querySelector(s)
export const safe=text=>String(text).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const disabled=when=>when?' disabled':''
const titles={home:'生涯',training:'升級',shop:'商城',league:'球團',ranks:'排行',badges:'成就',records:'紀錄'}
const paths={
  star:'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z',
  shield:'M3 4l9-2 9 2v8q0 5-9 10-9-5-9-10z M7 10l5 5 5-5 M12 6v9',
  trophy:'M6 3h12v5q0 7-6 7T6 8z M6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-5 1h10',
  flash:'M14 1L3 14h8l-1 9 11-14h-8z',
  trend:'M3 18l7-7 4 4 7-10m-7 0h7v7',
  ball:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0 M3 7q8 1 8 14 M13 3q0 11 8 14 M5 12l3-2m8 5l3-2',
  next:'M8 4l8 8-8 8', back:'M16 4l-8 8 8 8',close:'M5 5l14 14M19 5L5 19',
  play:'M6 3l14 9-14 9z',check:'M4 12l5 5 11-11',user:'M6 20v-2q0-4 6-4t6 4v2M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8'
}
export const symbol=k=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="${paths[k]}"/></svg>`
export function crest(id) {
  const club=CLUBS[id]
  return `<svg viewBox="0 0 72 80" aria-hidden="true" class="crest">
    <path fill="${club.color}" stroke="#fff7d8" stroke-width="3" d="M36 3L68 12 64 50Q59 65 36 77Q13 65 8 50L4 12Z"/>
    <path fill="#040f2859" d="M36 7L64 15 60 46Q55 61 36 72Z"/>
    <path fill="none" stroke="#fff8dd" stroke-width="2" d="M11 19L36 11 61 19M19 54L36 65 53 54"/>
    <text x="36" y="54" text-anchor="middle" fill="white" font-family="Barlow,sans-serif" font-weight="800" font-style="italic" font-size="49">${club.mark}</text>
    </svg>`
}
const meter=(value,total)=>`<span class="rail"><i style="width:${total?Math.min(100,100*value/total):100}%"></i></span>`
export const xpMeter=p=>`<div class="xp"><b>LV. ${p.lv}</b>${meter(p.left,p.need)}<span>${p.need?p.left+' / '+p.need+' XP':'MAX'}</span></div>`
const figures=c=>`<div class="figures">${[[c.games,'完賽'],[c.wins,'勝場'],[battingAverage(c),'打擊率'],[c.h,'安打'],[c.hr,'全壘打'],[c.rbi,'打點'],[c.sb,'盜壘'],[c.so,'奪三振']].map(([n,label])=>`<div><b>${n}</b><small>${label}</small></div>`).join('')}</div>`
const tabButton=(k,label)=>`<button data-tab="${k}">${label}${symbol('next')}</button>`
const selection=(v,current)=>` aria-pressed="${v===current}"`
function badge(c,a) {
  const current=c.totals[a.key],day=c.badges[a.id],active=!!day
  return `<li class="medal${active?' won':''}"><div>${symbol(active?'trophy':a.goal===1?'star':'shield')}</div>
    <section><strong>${a.name}</strong><small>${a.label}　${day||Math.min(current,a.goal)+' / '+a.goal}</small>
    ${meter(current,a.goal)}</section><b>${active?symbol('check'):'+'+a.xp+' XP'}</b></li>`
}
const section=(title,action='')=>`<div class="cap"><h3>${title}</h3>${action}</div>`
function nextGame(c,slot,innings) {
  const pair=fixture(c)
  const n=c.season.results.length/2, next=n===6?'冠軍戰':'例行賽第 '+(n+1)+' 戰'
  if(!pair)return `<div class="season-winner">${crest(c.season.champion)}<div>第 ${c.season.year} 季冠軍<strong>${CLUBS[c.season.champion].name}</strong></div>
    <button data-tab="league">開新球季 ${symbol('next')}</button></div>`
  return `<div class="fixture">
    <header><span>SEASON　${String(c.season.year).padStart(2,'0')}</span>${next}</header>
    <div class="vs">${pair.map((id,i)=>`<div>${crest(id)}<b>${CLUBS[id].short}</b><small>${i?'主場':'客場'}${c.club===id?' · 你':''}</small></div>`).join('<em>VS</em>')}</div>
    <button class="gold" id="leaguePlay">${symbol('play')}${slot?'續打 '+slot.game.inning+' 局'+(slot.game.batting?'下':'上')+'　'+slot.game.score.join(' – '):'球季開打　'+innings+' 局'}</button></div>`
}

function overview(c,ctx) {
  const p=progress(c),club=CLUBS[c.club],today=daily(c), target=achievements.filter(a=>!c.badges[a.id]).sort((a,b)=>c.totals[b.key]/b.goal-c.totals[a.key]/a.goal)[0]
  return `<div class="columns">
    <div>
      <section class="hero" style="--club:${club.color}">
        <div class="club-flag">${crest(c.club)}<span>${club.name}　/　${ctx.roles[c.position][0]}</span></div>
        <canvas id="clubPortrait" aria-hidden="true" width="440" height="424"></canvas>
        <b class="shirt-no" aria-hidden="true">${String(c.number).padStart(2,'0')}</b>
        <h2>${safe(c.name)}</h2>
        <button id="openProfile">編輯球員 ${symbol('next')}</button>
        ${xpMeter(p)}
      </section>
      <button class="grow" data-tab="training">${symbol('flash')} 技能點 <b>${p.points}</b><span>分配能力 ${symbol('next')}</span></button>
      <div class="store-jump"><button data-tab="shop">${wallet(c)} 球種商店 ${symbol('next')}</button>
        <button data-tab="events">連動送球幣 ${symbol('next')}</button></div>
      ${section('生涯成績',tabButton('ranks','全服排行榜'))}
      ${figures(c.totals)}
      ${target?section('下一座獎章',tabButton('badges','全部成就'))+'<ul>'+badge(c,target)+'</ul>':''}
    </div>
    <div>
      ${nextGame(c,ctx.leagueSlot,ctx.innings)}
      <div class="selectors">
        ${section('單人局數','<small>完賽 +'+completionXP[ctx.innings]+' XP · '+completionCoins[ctx.innings]+' 球幣</small>')}
        <div>${LENGTHS.map(n=>`<button data-length="${n}"${selection(n,ctx.innings)}>${n} 局</button>`).join('')}</div>
      </div>
      <div class="mission">
        ${section('每日挑戰','<small>'+datestring().slice(5).replace('-',' / ')+'</small>')}
        <div>${symbol(today.first?'check':'ball')} 完成一場比賽 <b>${today.first?'已達成':'+30 XP'}</b></div>
        <div>${symbol(today.done?'check':'star')} ${today.label}<b>${today.done?'已達成':'+70 XP'}</b></div>
      </div>
      ${ctx.quickSlot?'<button id="continueQuick" class="line-action">繼續未完的單人賽 '+symbol('next')+'</button>':''}
    </div>
  </div>`
}

function training(c,ctx) {
  const p=progress(c)
  return `<div class="rank-strip">${xpMeter(p)}<strong>可用技能點　<b>${p.points}</b></strong></div>
    <p>每級獲得 1 點，可按 − 取回。下一場生效。滿體力直球上限 <strong data-fastball-max>${BETA?170:130+velocityBonus(p.lv,c.skills.velocity)} km/h</strong>。${BETA?'封測全員可全力投出 170 km/h，球威仍會提升一般出力時的球速。':'練到 99 級、球威 20 點可達 170 km/h。'}</p>
    ${pointsOffer(c,ctx)}
    <div class="builds"><small>分配剩餘點數</small>${Object.entries(BUILDS).map(([id,[name]])=>`<button data-build="${id}"${disabled(!p.points)}>${name}</button>`).join('')}
      <button data-refund="yes"${disabled(p.points===p.total)}>全部取回</button>
    </div>
    <div class="attributes">${Object.entries(SKILLS).map(([k,[label,category,unit]])=>{
      const n=c.skills[k]
      return `<section><div><small>${category}</small><strong>${label}</strong><span>${unit}　${skillEffect(k,k==='velocity'?Math.min(p.lv-1,n):n)}${STEADY[k]?'・傳球容錯　+'+ +(STEADY[k]*n).toFixed(1)+'%':''}</span></div>
      <div><button data-minus="${k}" aria-label="減少${label}"${disabled(n<1)}>−</button>
        <div class="rank-pips"><b>${n} <small>/ ${SKILL_CAP}</small></b><div>${Array.from({length:SKILL_CAP},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('')}</div></div>
        <button data-plus="${k}" aria-label="提升${label}"${disabled(p.points===0||n>=SKILL_CAP)}>+</button></div></section>`
    }).join('')}</div>
    <p>每升一級可發揮 1 點球威，每點增加 1 km/h。變化幅度也會增強直球尾勁。球團賽 5 級開啟球團專長，設施另計，單項最高 ${SKILL_CAP} 點。</p>`
}

function league(c,ctx) {
  const s=c.season,locked=(!!s.results.length&&s.champion===null)||!!ctx.leagueSlot
  const table=standings(c)
  const result=(pair,i)=>{
    const game=s.results[i*2]
    const opponent=pair.find(n=>n!==c.club)
    const side=pair.indexOf(c.club)
    const mine=game?.score[side],theirs=game?.score[1-side]
    return `<li class="${!game&&i===s.results.length/2?'next':''}"><span>${i===6?'冠軍戰':'第 '+(i+1)+' 戰'}</span>
      ${crest(opponent)}<b>${CLUBS[opponent].name}</b> <span>${side?'主':'客'}</span>
      <em>${game?(mine>theirs?'勝':mine===theirs?'和':'敗')+'　'+mine+' – '+theirs:i===s.results.length/2?'下一戰':'待賽'}</em></li>`
  }
  return `<div class="columns">
    <div>
      ${section(s.champion!==null?'新球季簽約':'選擇球團',locked?'<small>季末開放轉隊</small>':'<small>Lv. 5 解鎖專長</small>')}
      <div class="clubs">${CLUBS.map((club,id)=>`<button data-club="${id}"${disabled(locked)}${selection(c.club,id)} style="--club:${club.color}">${crest(id)}<span>${club.name}<small>${SKILLS[club.boost][0]} ${progress(c).lv>=5?'+1':'Lv. 5'}</small></span></button>`).join('')}</div>
      ${s.champion!==null?'<p>點選球團簽下新合約，開始第 '+(s.year+1)+' 季。設施等級與教練團一同保留。</p>':nextGame(c,ctx.leagueSlot,ctx.innings)}
      <button class="line-action order-btn" id="manageOrder" data-tab="roster">${symbol('user')} 先發打序與本季成績 ${symbol('next')}</button>
      ${section('球團設施','<b>經費 '+c.funds+'</b>')}
      <ul class="facilities">${Object.entries(FACILITIES).map(([id,[label,desc]])=>{
        const n=c.facilities[id],cost=upgradeCost(n)
        return `<li><span>${label}　LV. ${n}<small>${desc} +${n}</small></span>
          <button data-upgrade="${id}"${disabled(c.funds<cost)}>${n===3?'已滿級':'升級　'+cost}</button></li>`
      }).join('')}</ul>
    </div>
    <div>
      ${section('第 '+s.year+' 季排名','<small>前兩名晉級</small>')}
      <table><thead><tr><th>球團</th><th>勝</th><th>敗</th><th>和</th><th>得失分差</th></tr></thead>
      <tbody>${table.map((r,i)=>`<tr class="${r.id===c.club?'ours':''}"><td>${i+1}　${CLUBS[r.id].short}</td><td>${r.w}</td><td>${r.l}</td><td>${r.t}</td><td>${r.rf-r.ra}</td></tr>`).join('')}</tbody></table>
      ${section('賽程','<small>主客各一戰</small>')}
      <ol class="schedule">${schedule.map((pairs,i)=>result(pairs.find(p=>p.includes(c.club)),i)).join('')}
      ${s.results.length>=12&&table.slice(0,2).some(r=>r.id===c.club)?result(table.slice(0,2).reverse().map(r=>r.id),6):''}</ol>
      <p>勝 2 分、和 1 分。同分依序比較得失分差、得分與球團編號。冠軍戰和局將重賽。球季採九人打序，你可在「先發打序」調整棒次。</p>
      ${s.champion!==null?'<strong>本季冠軍　'+CLUBS[s.champion].name+'</strong>':''}
    </div></div>`
}

function roster(c,ctx){
  const club=CLUBS[c.club],order=battingOrder(c.position,c.lineup)
  return `${section(club.name+'　先發打序',tabButton('league','回到球團'))}
    <p>變更棒次會依序移動其他棒次，下一場球季賽生效。${ctx.leagueSlot?'續打保留開賽時的陣容。':''}成績計入本季已打完的球團賽。</p>
    <div class="order-options"><b>你是第 ${order.indexOf(c.position)+1} 棒</b>
      <button data-reset-order="yes" ${disabled(!c.lineup)}>恢復預設</button></div>
    <ol id="clubOrder">${order.map((pos,i)=>{
      const n=POSITIONS.indexOf(pos),mine=pos===c.position
      const name=mine?c.name:club.players[n]
      const st=c.season.stats[mine?'me':pos]||emptyStats()
      const no=jerseyFor(pos,c.position,c.number)
      return `<li class="${mine?'my-slot':''}">
        <select data-slot="${i}" aria-label="${safe(name)} ${pos} 棒次">${order.map((_,j)=>`<option value="${j}" ${j===i?'selected':''}>${j+1} 棒</option>`).join('')}</select>
        <div class="order-name"><i>${pos}</i><strong>${safe(name)}</strong><small>#${no}　${mine?'你':SKILLS[teamTraits[pos]][0]+(progress(c).lv>=10?' +2':' Lv. 10')}</small></div>
        <div class="order-figures">${[[battingAverage(st),'打擊率'],[st.h+'/'+st.ab,'安打 / 打數'],[st.hr,'全壘打'],[st.rbi,'打點'],[pos==='P'?st.so:st.sb,pos==='P'?'奪三振':'盜壘']].map(([v,k])=>`<span>${v}<small>${k}</small></span>`).join('')}</div>
      </li>`
    }).join('')}</ol>
    <p>達到 10 級後，球季 AI 隊友依守位獲得專長加成。換守位仍會保留你的個人紀錄。</p>`
}


function medals(c){
  const achieved=Object.keys(c.badges).length
  return `<div class="rank-strip"><strong>里程碑　<b>${achieved} / ${achievements.length}</b></strong>${meter(achieved,achievements.length)}</div>
    <p>完賽時自動領取達成獎勵，每座獎章只計一次。已解鎖的獎章會保留首次達成日期。</p>
    <ul class="medals">${achievements.map(a=>badge(c,a)).join('')}</ul>`
}
function records(c){
  const t=c.totals
  return `<section class="keepsakes">
    ${section('精采珍藏','<small id="highlightCount">本機保留 '+highlightLimit+' 段</small>')}
    <p>單人完賽自動珍藏首安、第一分打點、首轟、首盜與首次奪三振。在重播按 ☆ 也能收藏。僅存於這個瀏覽器，片段請另存影片。</p>
    <ul id="highlightList"></ul><p id="highlightStatus" role="status"></p>
  </section>${figures(t)}<div class="columns">
    <div>${section('最近比賽','<small>近 24 場</small>')}
      <ul class="games">${c.history.map(g=>{
        const a=g.score[g.team],b=g.score[1-g.team],st=g.stats
        return `<li><span class="${a>b?'win':a===b?'tie':'loss'}">${a>b?'勝':a===b?'和':'敗'}</span>
          <div>${CLUBS[g.clubs[g.team]].short}　${a} – ${b}　${CLUBS[g.clubs[1-g.team]].short}
          <small>${g.day}　${g.played} 局　${g.position}　${st.h} 安 ${st.rbi} 打點${g.boost?'　真人 +'+g.boost+'%':''}</small></div><b>+${g.xp} XP<small>+${money(g.coins)} 球幣</small></b></li>`
      }).join('')||'<p>打完第一場，這裡會留下比分和你的表現。</p>'}</ul>
    </div>
    <div>${section('通算紀錄','<small>累積 '+c.xp+' XP</small>')}
      <dl>${[['勝敗和',[t.wins,t.games-t.wins-t.draws,t.draws].join(' / ')],['二安 / 三安',t.doubles+' / '+t.triples],['得分 / 打點',t.r+' / '+t.rbi],
        ['上壘率',onBasePercentage(t)],['觸身球',t.hbp],['四壞 / 被三振',t.bb+' / '+t.k],['獲敬遠',t.ibb],['投出保送 / 敬遠',t.bbAllowed+' / '+t.ibbAllowed],['投球局數',Math.floor(t.outs/3)+'.'+t.outs%3],['助殺 / 刺殺',t.assists+' / '+t.putouts],
        ['九局完賽',t.full],['球季冠軍',t.titles]].map(([n,v])=>`<div><dt>${n}</dt><dd>${v}</dd></div>`).join('')}</dl>
      ${c.honours.length?section('歷年戰績')+c.honours.map(h=>`<p>第 ${h.year} 季　${CLUBS[h.club].short} 第 ${h.rank} 名　冠軍 ${CLUBS[h.champion].short}</p>`).join(''):''}
      ${section('本機存檔')}
      <p>換裝置前請先匯出備份。排行以瀏覽器識別，換裝置可能產生新名次。備份包含球員、球季、球幣、球種、轉蛋、經驗水和連動紀錄，不含未完賽事、上榜憑證與珍藏。</p>
      <div class="backup"><button id="exportCareer">匯出備份</button><button id="importCareer">匯入備份</button></div>
      <input type="file" id="readFile" accept=".json,application/json" hidden>
      <div id="restorePrompt"></div>
    </div></div>`
}

function profile(c,ctx){
  return `<form id="profileForm">
    ${section('球員資料')}
    <div class="profile-inputs">
      <label>球員姓名<input id="proName" maxlength="10" aria-label="生涯球員姓名" required value="${safe(c.name)}"></label>
      <label>背號<input id="jerseyNumber" type="number" aria-label="球衣背號" required min="1" max="99" value="${c.number}"></label>
      <label>守備位置<select id="proRole">${POSITIONS.map(k=>`<option value="${k}"${k===c.position?' selected':''}>${k}　${ctx.roles[k][0]}</option>`).join('')}</select></label>
    </div>
    <fieldset class="stances"><legend>打擊姿勢</legend>
    ${Object.entries(STANCES).map(([key,label])=>`<label>
      <canvas data-stance="${key}" width="256" height="316" aria-hidden="true"></canvas>
      <span><input type="radio" name="stance" value="${key}"${key===c.stance?' checked':''}>${label}</span></label>`).join('')}
    </fieldset>
    <p>姿勢只影響動作，揮棒時機與打擊範圍相同。新設定從下一場單人賽生效，開賽前可另外選守位。</p>
    <button class="gold">儲存變更</button>
    </form>`
}

export function download(blob,name){
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.download=name;a.href=url;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export function careerPanel({store,ranks,slots,storage,library,showClip,inform,roles,getLength,setLength,enter,profileChanged,portrait}){
  const panel=$('#clubHouse'),body=$('#clubBody')
  const tabs={home:overview,training,shop:arsenal,capsule:capsuleShop,events,league,ranks:ranks.panel,roster,badges:medals,records,profile}
  let active='home',pitch='fast',pending=null,notice='',reward=null,processing=false
  const drawDock=()=>{
    const c=store.current,p=progress(c)
    const quick=slots.read(false),league=slots.read(true)
    const saved=league||quick
    const best=dailyTrack(storage).current
    $('#todayNote').textContent=best?'最佳 '+best.total:'今日十球'
    $('#careerLevel').textContent=p.lv
    $('#careerProgress').style.width=(p.need?100*p.left/p.need:100)+'%'
    $('#skillCount').textContent=p.points?p.points+' 點可用':'商城與連動'
    $('#clubLabel').textContent=c.season.champion===null?'球團賽季':'新球季'
    $('#resumeSlot').hidden=!saved
    if(saved)$('#resumeSlot span').textContent='續打 '+saved.game.inning+' 局'+(saved.game.batting?'下':'上')
    $('#storageFlag').hidden=!store.temporary
    $('#careerDock').classList.toggle('has-save',!!saved)
  }
  async function displayLibrary(){
    const list=$('#highlightList'),status=$('#highlightStatus')
    try{
      const rows=await library.list()
      if(!list.isConnected)return
      $('#highlightCount').textContent=rows.length+' / '+highlightLimit+' 段'
      list.innerHTML=rows.map((row,i)=>`<li>
        <button data-watch="${i}" aria-label="播放 ${safe(row.label)}">${symbol('play')}<span>
          <strong>${safe(row.stars.join(' · ')||row.label)}</strong>
          <small>${safe(row.day)}　${safe(row.player)}　${row.duration.toFixed(1)} 秒</small></span></button>
        <button data-remove="${i}">刪除</button></li>`).join('')
      status.textContent=rows.length?'':'還沒有珍藏，打出第一支安打後記得完賽。'
      list.onclick=async e=>{
        const button=e.target.closest('button')
        if(!button)return
        const index=button.dataset.watch??button.dataset.remove
        const row=rows[+index]
        if(!row)return
        if(button.dataset.watch!=null){
          try{
            const clip=await library.load(row.key)
            if(panel.open&&list.isConnected)showClip(clip)
          }catch{status.textContent='無法播放這段珍藏，請檢查本機空間。'}
        }else if(button.dataset.confirm==='yes'){
          try{await library.remove(row.key);if(list.isConnected)await displayLibrary()}
          catch{status.textContent='刪除失敗，請稍後再試。'}
        }else{
          button.textContent='確認刪除'
          button.dataset.confirm='yes'
          setTimeout(()=>{button.textContent='刪除';delete button.dataset.confirm},4500)
        }
      }
    }catch{status.textContent='無法開啟本機珍藏，仍可從比賽重播另存影片。'}
  }
  const context=()=>({roles,pitch,pending,notice,reward,innings:getLength(),quickSlot:slots.read(false),leagueSlot:slots.read(true)})
  function redraw(page=active,keep=false){
    if(page!==active){pending=null;notice='';reward=null}
    active=page
    const y=body.scrollTop
    const focus=panel.contains(document.activeElement)?document.activeElement:null
    const key=focus&&[...focus.attributes].find(a=>a.name.startsWith('data-'))
    const c=store.current
    panel.style.setProperty('--club',CLUBS[c.club].color)
    $('#careerTabs').innerHTML=Object.entries(titles).map(([k,title])=>
      `<button data-tab="${k}"${selection(k,page==='profile'?'home':page==='roster'?'league':['capsule','events'].includes(page)?'shop':page)}>${title}${k==='training'&&progress(c).points?'<i></i>':''}</button>`).join('')
    body.innerHTML=tabs[page](c,context())
    if(pending)requestAnimationFrame(()=>$('#confirmPurchase,#confirmCapsule')?.scrollIntoView({block:'nearest'}))
    if(page==='home')portrait($('#clubPortrait'),c.club,c.position,c.number,c.name)
    $('#careerNotice').textContent=store.temporary?'目前僅在本頁保存，離開前請匯出備份。':''
    body.scrollTop=keep?y:0
    if(key&&panel.open)panel.querySelector('['+key.name+'="'+key.value+'"]')?.focus({preventScroll:true})
    if(page==='roster')for(const select of body.querySelectorAll('select[data-slot]'))select.onchange=()=>{
      const to=+select.value
      store.update(c=>moveBatter(c,+select.dataset.slot,to))
      redraw('roster',true)
      body.querySelector('[data-slot="'+to+'"]')?.focus()
    }
    if(page==='profile'){
      const preview=()=>{
        for(const target of body.querySelectorAll('canvas[data-stance]'))
          portrait(target,c.club,$('#proRole').value,c.number,c.name,target.dataset.stance)
      }
      preview()
      $('#proRole').onchange=preview
      $('#profileForm').onsubmit=e=>{
        e.preventDefault()
        const name=$('#proName').value.trim()
        if(!name)return
        store.update(value=>{
          value.stance=e.target.elements.stance.value
          value.name=name;value.number=+$('#jerseyNumber').value;choosePosition(value,$('#proRole').value)
        })
        profileChanged(store.current)
        redraw('home')
      }
    }
    if(page==='events')$('#islandFile').onchange=async e=>{
      const input=e.target,file=input.files?.[0]
      if(!file)return
      try{
        if(file.size>5*1024*1024)throw Error()
        const found=islandExport(await file.text())
        if(!input.isConnected||!panel.open)return
        const amount=store.update(c=>creditPartners(c,found))
        notice=amount?'貓哥夢備份核對成功，已入帳 '+money(amount)+' 球幣。':'備份已核對，目前沒有新的獎勵。'
      }catch{
        if(!input.isConnected||!panel.open)return
        notice='無法核對。請選擇從貓哥夢匯出的 JSON 備份檔。'
      }
      redraw('events',true)
      $('#collabStatus').scrollIntoView({block:'nearest'})
    }
    if(page==='ranks')ranks.mount(body)
    if(page==='records')displayLibrary()
    if(page==='records')$('#readFile').onchange=async e=>{
      const file=e.target.files?.[0]
      if(!file)return
      const prompt=$('#restorePrompt')
      try{
        if(file.size>512000)throw Error()
        const next=readCareer(await file.text())
        if(!prompt.isConnected)return
        prompt.innerHTML=`<p>將以 ${safe(next.name)}（LV. ${progress(next).lv}，${next.totals.games} 場）取代現有生涯和未完賽事。請確認已匯出原存檔。匯入後會自動同步排行。若匯入更早的備份，這台瀏覽器已上榜的場次與打擊成績會保留，下一場接著累計。</p><button id="restoreNow">確定匯入</button>`
        $('#restoreNow').onclick=()=>{
          try{
            store.restore(next)
            syncEvents()
            for(const league of [true,false]){
              const slot=slots.read(league)
              if(slot)slots.clear(league,slot.game.matchId)
            }
            profileChanged(store.current)
            redraw('home')
          }catch{prompt.textContent='無法匯入，原始存檔仍保留。'}
        }
        prompt.scrollIntoView({block:'nearest'})
      }catch{prompt.textContent='無法讀取，請選擇貓哥野球的完整生涯備份。'}
      e.target.value=''
    }
    drawDock()
  }
  async function confirmCapsule(order){
    if(!order||processing)return
    processing=true;pending=null;reward=null
    const confirm=$('#confirmCapsule')
    if(confirm)confirm.disabled=true
    const spend=()=>store.update(c=>fulfill(c,order))
    try{
      const item=await (navigator.locks?.request?navigator.locks.request('sunport.capsule',spend):spend())
      if(!item)notice='餘額或道具已變更，未扣款。請再確認。'
      else if(item.action==='draw'){
        reward=item
        playSound('capsule',0,item.key==='pitch'||item.key==='point'?1:.5)
      }else if(item.action==='buy')notice='小經驗水已放入背包。'
      else if(item.action==='exchange')notice='小經驗水已換成 500 球幣。'
      else{
        notice='使用 '+item.used+' 瓶，獲得 '+item.xp+' XP。'+(item.levels?'升至 Lv. '+item.level+'，獲得 '+item.levels+' 技能點！':'')
        playSound(item.levels?'score':'tap')
      }
    }catch{notice='無法完成操作，請確認餘額和最近獲獎紀錄。'}
    finally{
      processing=false
      if(active==='capsule'&&panel.open)redraw('capsule',true)
      else drawDock()
    }
  }
  async function inviteEvents(button){
    button.disabled=true
    const status=$('#collabStatus')
    try{
      const {openCard}=await import('./challenge-card.js?v=sport46')
      const text='貓哥野球跨遊戲連動！挑戰道館、打贏四天王、招募新隊友，最高可領 '+money(campaignMaximum)+' 球幣。 '+eventPage
      await openCard({kind:'events'},eventPage,text,button)
    }catch{
      status.textContent='無法製作圖卡，可以直接分享活動連結 '+eventPage
    }finally{button.disabled=false}
  }
  function syncEvents(change){
    const found=partnerProgress(storage,change)
    return store.update(c=>creditPartners(c,found))||0
  }
  function reconcile(change,manual=false){
    const amount=syncEvents(change)
    if(!amount&&!manual)return
    if(panel.open&&['home','shop','capsule','training','events','ranks'].includes(active)){
      pending=null
      notice=amount?'連動獎勵 +'+money(amount)+' 球幣，已自動入帳。':'已核對存檔，目前沒有新的獎勵。'
      redraw(active,true)
    }else if(amount){
      drawDock()
      inform('連動獎勵　+'+money(amount)+' 球幣')
    }
  }
  window.addEventListener('storage',e=>{if(partnerKeys.includes(e.key))reconcile(e)})
  window.addEventListener('pageshow',()=>reconcile())
  window.addEventListener('focus',()=>reconcile())
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)reconcile()})
  function open(page='home',fromResult=false){
    panel.classList.toggle('view-from-result',fromResult)
    $('#closeCareer').setAttribute('aria-label',fromResult?'回到賽後結果':'關閉生涯')
    pending=null;notice='';reward=null
    store.refresh();syncEvents();redraw(page)
    if(!panel.open){
      panel.showModal()
      $(fromResult?'#closeCareer':'#careerTabs [aria-pressed=true]')?.focus({preventScroll:true})
    }
    body.scrollTop=0
  }
  function launch(league,slot) {
    const c=store.current
    const clubs=league?fixture(c):null
    if(league&&!clubs)return
    const selected=slot?.profile
    const options=slot?.options||{...playerBuild(c),number:c.number,stance:c.stance,difficulty:c.difficulty,
      ...(league?{clubs,lineup:c.lineup,facilities:c.facilities,seasonKey:fixtureKey(c)}:{})}
    panel.close()
    enter({name:selected?.name||c.name,team:selected?.team??clubs?.indexOf(c.club),pos:selected?.pos||c.position,
      innings:slot?.game.innings||getLength(),options,resume:slot?.data})
  }
  panel.onclick=e=>{
    if(e.target===panel)return panel.close()
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    const d=b.dataset
    if(b.id==='closeCareer')return panel.close()
    if(panel.classList.contains('view-from-result'))return
    if(b.id==='openProfile')return redraw('profile')
    if(b.id==='leaguePlay')return launch(true,slots.read(true))
    if(b.id==='continueQuick')return launch(false,slots.read(false))
    if(b.id==='exportCareer')return download(new Blob([JSON.stringify(store.current,null,2)],{type:'application/json'}),'Sunport-'+datestring()+'.json')
    if(b.id==='importCareer')return $('#readFile').click()
    if(b.id==='eventInvite')return inviteEvents(b)
    if(b.id==='syncEvents')return reconcile(null,true)
    if(b.id==='checkIsland')return $('#islandFile').click()
    if(d.tab){pending=null;notice='';reward=null;return redraw(d.tab)}
    if(active==='capsule'){
      if(processing)return
      if(b.id==='cancelCapsule'){pending=null;return redraw('capsule',true)}
      if(b.id==='confirmCapsule'&&pending?.key==='capsule')return void confirmCapsule(pending)
      if(d.capsule){
        const order=orderFor(store.current,d.capsule)
        reward=null;notice=''
        if(!order.price)return void confirmCapsule(order)
        pending={key:'capsule',...order}
        return redraw('capsule',true)
      }
    }
    if(d.shop){pitch=d.shop;pending=null;notice='';return redraw('shop',true)}
    if(d.buy){
      store.refresh()
      pending=quote(store.current,d.buy)
      notice=''
      if(pending.price>pending.coins){pending=null;notice='餘額已變更，請重新確認。'}
      return redraw(active,true)
    }
    if(b.id==='cancelPurchase'){pending=null;return redraw(active,true)}
    if(b.id==='confirmPurchase'&&pending){
      const order=pending
      pending=null
      const ok=store.update(c=>{
        if(spendable(c)!==order.coins)return false
        return order.key==='point'?buyPoint(c,order.rank):buyPitch(c,order.key,order.rank)
      })
      notice=ok?order.label+'成功，剩餘 '+money(spendable(store.current))+' 球幣。':'進度已更新，未扣款。請重新確認。'
      redraw(active,true)
      return
    }
    pending=null;notice=''
    if(d.resetOrder)store.update(c=>{c.lineup=null})
    else if(d.build)store.update(c=>trainBuild(c,d.build))
    else if(d.refund)store.update(c=>{for(const k of Object.keys(SKILLS))c.skills[k]=0})
    else if(d.plus||d.minus)store.update(c=>train(c,d.plus||d.minus,d.plus?1:-1))
    else if(d.upgrade)store.update(c=>improve(c,d.upgrade))
    else if(d.club)store.update(c=>signClub(c,+d.club))
    else if(d.length)setLength(+d.length)
    else return
    redraw(active,true)
  }
  $('#career').onclick=()=>open()
  $('#goLeague').onclick=()=>open('league')
  $('#resumeSlot').onclick=()=>{const saved=slots.read(true)||slots.read(false);if(saved)launch(!!saved.game.league,saved)}
  panel.addEventListener('close',drawDock)
  const initial=syncEvents()
  drawDock()
  return {open,drawDock,launch,initial,closeResult(){
    if(panel.open&&panel.classList.contains('view-from-result')){
      if($('#challengeCard').open)$('#challengeCard').close()
      panel.close()
    }
  },externalUpdate(){
    if(!panel.open||!['shop','capsule','training','events','ranks','home'].includes(active))return
    if(pending)notice='另一個分頁已更新進度，請重新確認購買。'
    pending=null
    redraw(active,true)
  }}
}
