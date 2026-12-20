import { DRILLS, drillBest, dailyTrack, slamLine } from './drills.mjs?v=sport11'
import { datestring } from './career.mjs?v=sport11'
import { PITCHES } from './game.mjs?v=sport11'
import { symbol, safe } from './career-ui.js?v=sport11'
const $=s=>document.querySelector(s)
const name=type=>PITCHES[type]?.name||'直球'
const delta=v=>v==null?'—':(v>0?'+':'')+v+' ms'
const guide=kind=>kind==='pitch'?'採用捕手暗號，按一次投球。白圈縮進綠圈時再按一次出手。目標位置 65 分、出手 20 分、球種 15 分。':
  '把黃圈對準藍色菱形，球接近本壘時揮棒。界內飛行每公尺 1 分，全壘打按推估落地距離再加 50 分。'
function weekly(d){
  return `<div class="daily-week"><span>近 7 天打了 ${d.count} 天</span>
    <div aria-hidden="true">${d.week.map(active=>'<i class="'+(active?'hit-day':'')+'"></i>').join('')}</div>
    <span>今天 ${d.current?.rounds||0} 回</span></div>`
}
export function drillMenu(storage,goal=null){
  const day=datestring(),best=drillBest(storage,'daily',day).best
  const track=dailyTrack(storage,day)
  return `<section class="daily-cage">

    <div><i>DAILY 10</i><span>${day.slice(5).replace('-',' / ')}</span></div>
    <h3>今日十球</h3>
    <strong>${goal&&!goal.expired?'朋友的挑戰　'+goal.total+' 分':best||track.current?'今日最佳　'+best+' 分':'今天，換你挑戰全壘打'}</strong>
    ${goal?.expired?'<p>這份挑戰來自其他日期。換上今天的球路，打完可以再約朋友。</p>':goal?.points?'<p>和朋友打同樣十球，每球都能看見分差。</p>':''}
    ${weekly(track)}
    <p>每天同一組十球，所有人使用相同能力。${guide('daily')}</p>
    <button class="primary" id="drillDaily">${symbol('play')} 挑戰十球</button>
  </section>
  <button id="grandOpen" class="situation"><span><small>9 局下　2 出局　滿壘</small><b>再見滿貫</b></span><strong>挑戰一打席　›</strong></button>
  <h3>打擊練習</h3>
  <p>先練正中直球，再挑戰變化球。每次十球，套用生涯能力和較大的打擊框。</p>
  <div class="drill-select">
    <label>球種<select id="drillPitch">${Object.entries(PITCHES).map(([k,p])=>`<option value="${k}">${p.name}</option>`).join('')}<option value="any">混合</option></select></label>
    <label>位置<select id="drillLocation"><option value="center">正中</option><option value="varied">九宮格</option></select></label>
    <label>速度<select id="drillSpeed"><option value="slow">慢速</option><option value="regular">正常</option></select></label>
  </div>
  <button class="recap-button" id="drillBat">${symbol('ball')} 開始打擊</button>
  <h3>控球挑戰</h3><p>${guide('pitch')}</p><button class="recap-button" id="drillControl">${symbol('flash')} 挑戰十次出手</button>
  <p>練習獨立計分，不會覆蓋比賽進度。完成一場比賽即可累積生涯經驗。</p>`
}
export function bindDrills(begin,openGrand){
  $('#grandOpen').onclick=openGrand
  $('#drillDaily').onclick=()=>begin({kind:'daily',day:datestring()})
  $('#drillBat').onclick=()=>begin({kind:'bat',type:$('#drillPitch').value,center:$('#drillLocation').value==='center',slow:$('#drillSpeed').value==='slow'})
  $('#drillControl').onclick=()=>begin({kind:'pitch'})
}
export function trainingBook(d){
  if(d.kind==='grand')return '<p>九局下，兩出局，滿壘，落後三分。只有這一個打席。開局已選強振，球到本壘前按空白鍵或揮棒。界外可繼續纏鬥，短打界外會三振。</p>'
  return `<div class="figures training-totals">${[[d.score,'分數'],[d.done,'已投'],[d.limit-d.done,'剩餘']].map(([v,k])=>`<div><b>${v}</b>${k}</div>`).join('')}</div><p>${guide(d.kind)}</p>`
}
function coaching(d){
  const timed=d.attempts.filter(a=>a.offset!=null)
  const count=timed.length
  if(count<3)return d.kind==='pitch'?'先點捕手暗號，投球後記得再按一次出手。':'試試正中直球。對準好球帶中心，等球接近本壘時再按揮棒。'
  const early=timed.filter(a=>a.offset< -50).length
  const late=timed.filter(a=>a.offset>50).length
  if(early>count*.42)return '有 '+early+' 球提早超過 50 毫秒。下一輪稍微等一下再'+(d.kind==='pitch'?'出手。':'揮棒。')
  if(late>count*.42)return '有 '+late+' 球慢了超過 50 毫秒。下一輪可以更早'+(d.kind==='pitch'?'出手。':'啟動揮棒。')
  if(d.kind==='pitch')return d.score>=900?'準備好登板了。試試在單人賽開啟精準投球。':'先對準青色暗號。球種與目標也會影響每一球的分數。'
  if(d.attempts.filter(a=>a.distance).length<5)return '降低打擊力道可以放大打擊框。試著先把球留在界內。'
  return d.homers?'全壘打的仰角抓得好。試試混合球路，保持同樣的節奏。':'想挑戰全壘打，可以把打擊框中心放在來球稍下方，試著強振。'
}
export function drillReport(d,record,race){
  const goal=race?.total
  const pitch=d.kind==='pitch'
  const tally=pitch?[[d.attempts.filter(a=>a.perfect).length,'完美出手'],[Math.max(...d.attempts.map(a=>a.speed)),'最快 km/h']]:
    [[d.attempts.filter(a=>a.distance).length,'界內'],[d.homers,'全壘打'],[d.longest,'最遠 m']]
  const label=record.temporary?'本次成績':record.newBest?'個人新高！':(d.kind==='daily'?'今日':'個人')+'最佳　'+record.best
  return `<div class="drill-result"><b>${d.score} <small>分</small></b> <span>${label}</span></div>
    ${record.record?weekly(record.record):''}
    ${race?`<p>${race.label==='朋友'?'朋友的挑戰':'上回最佳'}　${goal} 分　·　${d.score===goal?'追平紀錄':d.score>goal?'超越 '+(d.score-goal)+' 分':'還差 '+(goal-d.score)+' 分'}</p>`:''}
    <div class="metrics drill-metrics" style="--columns:${tally.length}">${tally.map(([v,k])=>`<div><b>${v}</b>${k}</div>`).join('')}</div>
    <p class="coach">${coaching(d)}</p>
    <details class="drill-trace"><summary>十球紀錄　·　查看每次${pitch?'出手':'擊球'}</summary>
    <div class="linescore"><table><thead><tr><th>球種</th><th>球速</th><th>時差</th><th>${pitch?'暗號':'距離'}</th><th>得分</th></tr></thead><tbody>
    ${d.attempts.map((a,i)=>`<tr><th style="--kit:${a.hr||a.perfect?'#ffcb52':'#1b476d'}">${i+1}　${name(a.type)}</th><td>${a.speed}</td><td>${delta(a.offset)}</td><td>${pitch?name(a.targetType):a.distance+' m'}</td><td class="total">${a.points}</td></tr>`).join('')}
    </tbody></table></div><p>球速單位為 km/h。負值表示偏早，正值表示偏晚。</p></details>
    ${d.kind==='daily'?challengeActions():''}`
}
function challengeActions(){
  return `<div class="challenge-actions">
    <button id="makeChallenge" class="recap-button">${symbol('trophy')} 挑戰圖卡</button>
    <button id="sendChallenge" class="recap-button">複製挑戰連結</button>
  </div><div id="challengeLink" role="status"></div>`
}
function invitation(d){
  // A fresh path excludes any previous invitation, match code and URL fragment.
  const url=new URL(location.pathname,location.origin)
  const grand=d.kind==='grand'
  let message
  if(grand){
    url.searchParams.set('play','grand')
    if(d.last?.hr)url.searchParams.set('distance',d.last.distance)
    message=(d.last?.hr?'我的再見滿貫飛了 '+d.last.distance+' 公尺！你能打得更遠嗎？ ':'九局下，兩出局滿壘，落後三分。這一棒換你！ ')+url.href
  }else{
    url.searchParams.set('challenge',d.day)
    url.searchParams.set('target',d.score)
    url.searchParams.set('pace',d.attempts.map(row=>row.points).join('-'))
    message='我在貓哥野球「'+DRILLS[d.kind]+'」拿下 '+d.score+' 分，換你挑戰！ '+url.href
  }
  return {grand,message,url:url.href}
}
export function bindChallenge(d){
  const {grand,message,url}=invitation(d)
  const where=$('#challengeLink')
  const card=$('#makeChallenge')
  card.onclick=async()=>{
    card.disabled=true
    where.textContent='正在製作圖卡…'
    try{
      const {openCard}=await import('./challenge-card.js?v=sport11')
      await openCard(d,url,message,card)
      where.textContent=''
    }catch{
      where.textContent='無法製作圖卡，仍可複製挑戰連結。'
    }finally{card.disabled=false}
  }
  const copy=$('#sendChallenge')
  if(copy)copy.onclick=()=>copyInvite(where,message,grand)
}
async function copyInvite(where,message,grand){
  try{
    await navigator.clipboard.writeText(message)
    where.textContent=grand?'已複製滿貫挑戰連結。':'已複製今日挑戰和十球分數，可貼給朋友比賽。'
  }catch{
    where.innerHTML=`<textarea readonly aria-label="挑戰連結">${safe(message)}</textarea>`
    where.firstElementChild.select()
  }
}

export function grandIntro(storage,target){
  const line=slamLine(storage)
  return `<section class="slam-head">
    <span>9 局下　2 出局　滿球數</span>
    <strong>3 <small>烈日</small>　<em>0</em> <small>港灣</small></strong>
    <div><i></i><i></i><i></i></div>
  </section>
  ${target?`<p class="coach">朋友的滿貫飛了 <b>${target} 公尺</b>，打得更遠就贏了。</p>`:''}
  <p>滿壘，落後三分。把球打出牆，四個人就能一起回家。</p>
  <p>第一球是 145 km/h 直球。已開啟自動瞄準和強振，球快到本壘時按空白鍵或「揮棒」。界外可以繼續打。</p>
  <button id="grandStart" class="primary">${symbol('play')} 挑戰這一棒</button>
  <div class="slam-links">
    <button id="watchGrand" class="link">${symbol('play')} 看 17 秒實戰</button>
    <button id="makeChallenge" class="link">${symbol('trophy')} 邀請圖卡</button>
  </div>
  <div id="challengeLink" role="status"></div>
  <p class="slam-meta">${line.tries?'滿貫 '+line.slams+' / '+line.tries+'　·　最遠 '+(line.best?line.best+' m':'—'):'單一打席練習　·　獨立計分，不影響生涯'}</p>`
}
export function grandReport(g,line,target){
  const hit=g.practice.last
  const success=hit?.hr&&g.score[1]===4
  const race=target?success?target===hit.distance?'追平朋友的距離':target>hit.distance?'再多 '+(target-hit.distance)+' 公尺就追平':'超越朋友 '+(hit.distance-target)+' 公尺':'朋友的紀錄　'+target+' 公尺':''
  const tip=success?line.newBest?'刷新個人滿貫紀錄！':'再試一棒，挑戰更遠的落點。':
    hit?.offset==null?'球接近本壘前，按空白鍵或「揮棒」。':
    Math.abs(hit.offset)>22?'這次'+(hit.offset<0?'早':'晚')+'了 '+Math.abs(hit.offset)+' 毫秒，下次稍微'+(hit.offset<0?'等一下。':'提早揮棒。'):
    '把打擊力道推到 100%，挑戰一棒過牆。'
  const metrics=[[g.score[0]+' – '+g.score[1],'最後比分'],[hit?.exitSpeed||'—','初速 km/h'],[hit?.distance||'—','距離 m']]
  return `<div class="metrics drill-metrics" style="--columns:3">${metrics.map(([val,label])=>`<div><b>${val}</b>${label}</div>`).join('')}</div>
    <p class="coach">${race||tip}</p>
    <p class="slam-meta">${line.temporary?'暫存模式　·　':''}滿貫 ${line.slams} / ${line.tries}　·　連續 ${line.streak} 棒　·　最遠 ${line.best?line.best+' m':'—'}</p>
    ${challengeActions()}`
}
