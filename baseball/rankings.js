import {CLUBS,SAVE_KEY} from './career.mjs?v=sport38'
import {CATEGORIES,rankField,boardLink,publicScore,restoreOffset,validScore,placeScores,printValue,minAtBats,isRate} from './leaderboard.mjs?v=sport38'
import {safe,crest} from './career-ui.js?v=sport38'

import {BETA,ACTIVE_SEASON} from './economy.mjs?v=sport38'

const PREF='sunport.rank.'+ACTIVE_SEASON
const OFFSET=PREF+'.offset'
const cacheLife=120000
const cloudFile='./ranking-cloud.js?v=sport38'
let tries=0
const online=async()=>{
  // Browsers may cache a failed module load after the first offline game.
  const suffix=tries?(cloudFile.includes('?')?'&':'?')+'retry='+tries:''
  try{return await import(cloudFile+suffix)}catch(e){tries++;throw e}
}
const money=x=>x.toLocaleString('en-US')
const hint=key=>({
  avg:'安打 ÷ 打數，零打數不排名',hr:'本期全壘打總數',rbi:'本期打點總數',h:'本期安打總數',
  coins:'本期新獲得且未花用的球幣，含連動獎勵',games:'本期完成的比賽，含勝、和、敗'
})[key]
async function within(promise,ms){
  let timer
  try{return await Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error('ranking-timeout')),ms)
  })])}finally{clearTimeout(timer)}
}
const readKey=()=>new URLSearchParams(location.search).get('sort')
const eligible=(s,pref)=>validScore(s)&&(s.games>0||s.coins>0||!!pref.last)
const pending=(s,pref)=>eligible(s,pref)&&pref.last!==JSON.stringify(s)
const rateDetail=(s,key)=>isRate(key)?money(s.h)+' 安 / '+money(s.ab)+' 打數':key==='games'?money(s.ab)+' 打數':money(s.games)+' 場'
const timeOf=ts=>new Date(ts).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',hour12:false})
function errorText(err){
  if(err?.message==='ranking-login')return '找不到原本的上榜憑證，請使用同一個瀏覽器繼續比賽。'
  if(BETA&&err?.code==='permission-denied'&&err.message!=='ranking-older')return '封測成績已保存在本機，封測榜恢復連線後會自動同步。'
  if(err?.code==='permission-denied')return '無法更新。較舊的存檔不能覆蓋已上榜的累計成績。'
  if(err?.message==='ranking-storage')return '無法保留上榜憑證，請確認瀏覽器可使用本機儲存空間。'
  return '進度已保留在本機，連線恢復後會自動補傳。'
}

function list(rows,key){
  return `<table class="rank-table"><thead><tr>
    <th scope="col">排名</th><th scope="col">球員</th><th scope="col">打數</th><th scope="col">${key==='h'?'打擊率':'安打'}</th>
    <th scope="col">${key==='games'?'打點':'場次'}</th><th scope="col">${CATEGORIES[key][0]}</th>
  </tr></thead><tbody>${rows.map(r=>`<tr data-place="${r.rank}" class="${r.mine?'mine':''}">
    <td><b>${r.rank}</b></td><th scope="row">${crest(r.club)}
      <span><strong>${safe(r.name)}${r.mine?'<em>你</em>':''}</strong><small>${CLUBS[r.club].name}　LV. ${r.level}</small></span></th>
    <td>${money(r.ab)}</td><td>${key==='h'?printValue(r,'avg'):money(r.h)}</td><td>${money(key==='games'?r.rbi:r.games)}</td>
    <td><b>${printValue(r,key)}</b><small>${rateDetail(r,key)}</small></td></tr>`).join('')}</tbody></table>`
}

export function leaderboard({store,storage}){
  const cache=new Map()
  let root=null,category=rankField(readKey()),qualified=category==='avg'&&new URLSearchParams(location.search).get('min')==='10'
  let feedback='',retries=0,archiveUntil=0
  let writing=false,reading=false,failure='',readSequence=0,scheduled
  const field=()=>rankField(category,qualified)
  const visible=()=>root?.isConnected&&root.closest('dialog')?.open
  const settings=()=>{
    try{
      const saved=JSON.parse(storage.getItem(PREF))
      if(typeof saved?.uid==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(saved.uid))
        return {uid:saved.uid,last:typeof saved.last==='string'&&saved.last!=='pending'?saved.last:''}
    }catch{}
    return {uid:'',last:''}
  }
  function remember(value){
    try{
      const json=JSON.stringify(value)
      storage.setItem(PREF,json)
      if(storage.getItem(PREF)!==json)throw Error()
    }catch{throw Error('ranking-storage')}
  }
  function currentScore(c=store.current){
    let offset
    try{offset=JSON.parse(storage.getItem(OFFSET))}catch{}
    return publicScore(c,offset)
  }
  function continueStandings(previous){
    const next=publicScore(store.current)
    let known
    try{known=JSON.parse(settings().last)}catch{}
    // Include offline games played before the import, but do not fall below
    // the last successful upload. Keep this local and outside the backup.
    const prior=previous?currentScore(previous):currentScore()
    const reference=(restoreOffset(known,prior)||!validScore(prior))?known:prior
    const gap=restoreOffset(reference,next)
    if(gap)storage.setItem(OFFSET,JSON.stringify(gap))
    else if(storage.getItem(OFFSET))storage.removeItem(OFFSET)
  }
  function panel(){
    return '<section id="rankings" aria-label="全服排行榜"></section>'
  }
  function posted(board,pref,current){
    if(board?.archive||!pref.uid||failure||pref.last!==JSON.stringify(current))return null
    return board?.rows.find(r=>r.mine)||board?.own
  }
  function status(){
    const label=document.querySelector('#rankSync')
    if(!label||label.dataset.legacy)return
    const current=currentScore(),pref=settings()
    label.textContent=store.temporary?'暫時無法同步排行，請確認瀏覽器可儲存進度。':
      !eligible(current,pref)?'':!pending(current,pref)?'已自動更新全服排行':
      writing?'正在同步全服排行…':feedback||'成績待同步，連線後自動上榜。'
  }
  function render(){
    status()
    if(!root?.isConnected)return
    const oldFocus=root.contains(document.activeElement)?document.activeElement.dataset.rankDo:null
    const pref=settings(),current=currentScore(),f=field()
    const board=cache.get(f),own=board?.rows.find(r=>r.mine)||board?.own
    const personal=posted(board,pref,current)
    const archive=board?.archive
    const notice=archive?'目前顯示標準賽季紀錄。封測成績保存在本機，封測榜開放後會自動上榜。':''
    const needed=Math.max(0,minAtBats(f)-current.ab)
    const state=needed?'還差 '+needed+' 打數':!eligible(current,pref)?'尚無成績':
      writing?'同步中':pending(current,pref)?'待同步':own?'第 '+money(own.rank)+' 名':reading?'查詢中':'待更新'
    const detail=money(current.h)+' 安 / '+money(current.ab)+' 打數'
    root.innerHTML=`<header class="rank-head">
      <div><small>${archive?'標準賽季 · 歷史榜':BETA?'封測賽季 · BETA':'LEAGUE LEADERS'}</small><h2>全服排行榜</h2></div>
      <div>${board?'<span>'+timeOf(board.time)+' 更新</span>':''}
        <div class="rank-tools"><button data-rank-do="card" aria-label="${personal?'名次':'邀請'}圖卡" id="rankPoster" ${reading||writing?'disabled':''}>
          <span>${personal?'名次':'邀請'}</span>圖卡</button>
        <button aria-label="更新排行" data-rank-do="refresh" ${reading||writing?'disabled':''}>${reading?'查詢中':'更新'}</button></div>
      </div>
    </header>
    <div class="rank-tabs" role="group" aria-label="排名項目">${Object.entries(CATEGORIES).map(([k,[title,abbr]])=>
      `<button data-rank-do="${k}" aria-pressed="${category===k}"><small>${abbr}</small>${title}</button>`).join('')}</div>
    <section class="my-rank">
      <div>${crest(current.club)}<span><small>${archive?'我的封測成績':'我的排名'}</small><strong data-my-place>${state}</strong></span></div>
      <div><span><b>${printValue(current,category)}</b><small>${isRate(f)?detail:CATEGORIES[category][0]}</small></span></div>
    </section>
    <div id="rankStatus" role="status" data-error="${!!failure}">${failure||notice||feedback||(writing?'正在同步全服成績…':eligible(current,pref)?'成績自動同步至全服。':'完賽或取得球幣後會自動上榜。')}</div>
    <div class="rank-rule"><span>${hint(category)}</span>
      ${isRate(f)?`<button data-rank-do="filter" aria-pressed="${qualified}">${qualified?'✓ ':''}滿 10 打數</button>`:''}
    </div>
    <div class="rank-results" aria-busy="${reading}">
      ${board?.rows.length?list(board.rows,category):
        `<div class="rank-empty"><b>${reading?'正在讀取排行…':failure?'暫時無法取得排行':'還沒有人上榜'}</b>
         <span>${reading?'':failure?'請檢查網路，稍後再更新。':isRate(f)?'累積 '+minAtBats(f)+' 個打數後自動列入排行。':'打完一場比賽，爭取第一名。'}</span></div>`}
    </div>
    <p class="rank-foot">${archive?'下表列出標準賽季前 20 位，封測成績獨立計算。':(BETA?'封測榜只計封測期間開打的賽事與新獲得的球幣，與標準榜分開。':'本期只計改版後開打的標準賽事與新獲得的球幣。')+'列出全服前 20 位與你的名次。'}同分並列。${isRate(f)?'打擊率顯示三位小數，排名比較到小數第六位。':''}球員暱稱、球團、等級、完賽場次、打數、安打、全壘打、打點與本期球幣餘額會自動公開。練習與挑戰不計入完賽。</p>`
    if(oldFocus)root.querySelector('[data-rank-do="'+oldFocus+'"]')?.focus({preventScroll:true})
  }
  async function invite(button){
    button.disabled=true
    const board=cache.get(field()),pref=settings()
    const own=posted(board,pref,currentScore())
    const [title,abbr]=CATEGORIES[category]
    const url=boardLink(category,qualified)
    const minimum=minAtBats(field())
    const label=title+'榜'+(minimum===10?'（滿 10 打數）':'')
    // Build a snapshot from the last successful query. Don't pass a row,
    // nickname, ID, wallet history or local save to the sharing component.
    const data={kind:'ranks',title,abbr,minimum}
    let message='貓哥野球，來挑戰全服'+label+'！'
    if(own){
      data.place=money(own.rank)
      data.value=printValue(own,category)
      data.time=board.time
      message='我在貓哥野球'+label+'拿到第 '+data.place+' 名，換你上場！'
    }
    try{
      const {openCard}=await import('./challenge-card.js?v=sport38')
      await openCard(data,url,message+' '+url,button)
    }catch{
      feedback='無法製作圖卡，請稍後重試。'
      render()
    }finally{button.disabled=false}
  }
  async function load(force=false){
    const id=++readSequence,f=field(),before=cache.get(f)
    failure=''
    if(!force&&before&&Date.now()-before.time<cacheLife){reading=false;render();return}
    reading=true;render()
    try{
      const api=await online()
      if(id!==readSequence)return
      let reply,archive=false
      // During the rules rollout keep the previous standings readable, with
      // no identity, placement or write path for the archived season.
      if(force||Date.now()>=archiveUntil){
        try{
          reply=await within(api.leadersFor(f,settings().uid),14000)
          if(id!==readSequence)return
          if(archiveUntil)cache.clear()
          archiveUntil=0
        }catch(e){
          if(id!==readSequence)return
          if(!BETA||e?.code!=='permission-denied'||!api.standardArchive)throw e
          archiveUntil=Date.now()+cacheLife
        }
      }
      if(!reply){
        reply=await within(api.standardArchive(f),14000)
        archive=true
      }
      if(id!==readSequence)return
      const rows=placeScores(reply.rows,f)
      if(archive)for(const row of rows)row.mine=false
      const own=!archive&&validScore(reply.own)&&Number.isSafeInteger(reply.own.rank)&&reply.own.rank>0?reply.own:null
      cache.set(f,{time:Date.now(),rows,own,archive})
    }catch(e){
      if(id===readSequence)failure=BETA&&e?.code==='permission-denied'?'封測榜暫時無法連線，遊戲與生涯進度不受影響。':before?'網路暫時無法更新，顯示上次查詢的紀錄。':'無法連上全服排行榜。'
    }finally{
      if(id===readSequence){reading=false;render()}
    }
  }
  function schedule(delay=0){
    clearTimeout(scheduled)
    const current=currentScore()
    if(store.temporary||!pending(current,settings()))return
    if(navigator.onLine===false){feedback=errorText();render();return}
    scheduled=setTimeout(sync,delay)
  }
  async function transmit(){
    // Recheck the saved career under the same lock across all tabs. A
    // completed match must never be replaced by an older tab's snapshot.
    store.refresh()
    const previous=settings(),score=currentScore()
    if(!pending(score,previous))return false
    if(!storage||store.temporary)throw Error('ranking-storage')
    const serial=JSON.stringify(score)
    if(previous.last){
      let old
      try{old=JSON.parse(previous.last)}catch{}
      if(validScore(old)&&['games','ab','h','hr','rbi'].some(k=>score[k]<old[k]))
        throw Object.assign(Error('ranking-older'),{code:'permission-denied'})
    }
    const api=await online()
    const uid=await api.owner(!previous.uid)
    if(!uid||previous.uid&&uid!==previous.uid)throw Error('ranking-login')
    store.refresh()
    if(serial!==JSON.stringify(currentScore())||store.temporary)return false
    const now=settings()
    if(now.uid!==previous.uid||now.last!==previous.last)return false
    // Keep the identity through lost responses. Retrying the initial write
    // reuses the existing row instead of adding a second player.
    if(!previous.uid)remember({uid,last:''})
    await api.publish(uid,score,!previous.last)
    if(settings().uid!==uid)return false
    remember({uid,last:serial})
    return true
  }
  async function sync(){
    if(writing)return
    writing=true;feedback='';render()
    let retry=0
    try{
      const sent=await (navigator.locks?.request?navigator.locks.request(PREF,transmit):transmit())
      retries=0
      if(sent){
        feedback='已自動更新全服排行。'
        archiveUntil=0
        cache.clear()
        if(visible())void load(true)
      }
    }catch(e){
      feedback=errorText(e)
      retry=BETA&&e?.code==='permission-denied'&&e.message!=='ranking-older'?300000:
        e?.code==='permission-denied'||['ranking-login','ranking-storage'].includes(e?.message)?
        -1:Math.min(300000,3000*2**Math.min(7,retries++))
    }finally{
      writing=false
      store.refresh()
      if(retry>=0)schedule(retry)
      render()
    }
  }
  function mount(body){
    root=body.querySelector('#rankings')
    if(visible())schedule()
    root.onclick=e=>{
      const b=e.target.closest('[data-rank-do]')
      if(!b||b.disabled)return
      const action=b.dataset.rankDo
      e.stopPropagation()
      if(action==='card')return void invite(b)
      feedback=''
      if(action==='filter')qualified=!qualified
      else if(Object.hasOwn(CATEGORIES,action))category=action
      else if(action==='refresh')schedule()
      void load(action==='refresh')
    }
    void load()
  }
  store.subscribe((reason,previous)=>{
    retries=0;feedback=''
    if(reason==='restore'){
      cache.clear()
      try{continueStandings(previous)}catch{feedback=errorText(Error('ranking-storage'))}
    }
    schedule()
    if(visible())render()
  })
  window.addEventListener('online',()=>{retries=0;schedule();if(visible())void load(true)})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return
    schedule()
    if(visible()&&!writing&&!reading)void load()
  })
  window.addEventListener('storage',event=>{
    if(event.key===SAVE_KEY){store.refresh();schedule(300);return}
    if(event.key!==PREF&&event.key!==null)return
    feedback='';cache.clear()
    if(visible())void load(true)
  })
  // Recover browsers that imported a smaller backup in an older client.
  if(!store.temporary)try{continueStandings()}catch{feedback=errorText(Error('ranking-storage'))}
  schedule()
  return {panel,mount,status}
}
