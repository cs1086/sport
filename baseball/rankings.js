import {CLUBS} from './career.mjs?v=sport12'
import {CATEGORIES,rankField,boardLink,publicScore,validScore,placeScores,printValue,minAtBats,isRate} from './leaderboard.mjs?v=sport12'
import {safe,crest} from './career-ui.js?v=sport12'

const PREF='sunport.rank.1'
const cacheLife=120000
const online=()=>import('./ranking-cloud.js?v=sport12')
const money=x=>x.toLocaleString('en-US')
const hint=key=>({
  avg:'安打 ÷ 打數，零打數不排名',hr:'生涯全壘打總數',rbi:'生涯打點總數',h:'生涯安打總數',
  coins:'目前球幣餘額，包含連動獎勵',games:'已完成的比賽，含勝、和、敗'
})[key]
async function within(promise,ms){
  let timer
  try{return await Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error('ranking-timeout')),ms)
  })])}finally{clearTimeout(timer)}
}
const readKey=()=>new URLSearchParams(location.search).get('sort')
const canPublish=s=>validScore(s)&&(s.games>0||s.coins>0)
const rateDetail=(s,key)=>isRate(key)?money(s.h)+' 安 / '+money(s.ab)+' 打數':key==='games'?money(s.ab)+' 打數':money(s.games)+' 場'
const timeOf=ts=>new Date(ts).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',hour12:false})
function errorText(err){
  if(err?.message==='ranking-login')return '找不到這台裝置的上榜憑證，請使用最初公開成績的瀏覽器。'
  if(err?.code==='permission-denied')return '無法更新。請確認生涯紀錄完整，匯入較舊進度時請先撤下原本的成績。'
  if(err?.message==='ranking-storage')return '無法在瀏覽器保留上榜設定，請確認本機儲存空間可用。'
  return '這次沒有同步成功。生涯進度仍在本機，可稍後再試。'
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
  let confirm='',feedback=''
  let writing=false,reading=false,failure='',readSequence=0,scheduled
  const field=()=>rankField(category,qualified)
  const visible=()=>root?.isConnected&&root.closest('dialog')?.open
  const settings=()=>{
    try{
      const saved=JSON.parse(storage.getItem(PREF))
      if(typeof saved?.uid==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(saved.uid))
        return {uid:saved.uid,on:saved.on===true,last:typeof saved.last==='string'?saved.last:''}
    }catch{}
    return {uid:'',on:false,last:''}
  }
  function remember(value){
    try{
      if(value)storage.setItem(PREF,JSON.stringify(value))
      else storage.removeItem(PREF)
    }catch{throw Error('ranking-storage')}
  }
  function panel(){
    return '<section id="rankings" aria-label="全服排行榜"></section>'
  }
  function posted(board,pref,current){
    if(!pref.on||failure||pref.last!==JSON.stringify(current))return null
    return board?.rows.find(r=>r.mine)||board?.own
  }
  function render(){
    if(!root?.isConnected)return
    const oldFocus=root.contains(document.activeElement)?document.activeElement.dataset.rankDo:null
    const pref=settings(),current=publicScore(store.current),f=field()
    const board=cache.get(f),own=board?.rows.find(r=>r.mine)||board?.own
    const personal=posted(board,pref,current)
    const needed=Math.max(0,minAtBats(f)-current.ab)
    const state=needed?'還差 '+needed+' 打數':!pref.uid?'未公開':!pref.on?'暫停同步':writing?'更新中':own?'第 '+money(own.rank)+' 名':reading?'查詢中':'待更新'
    const explain=confirm==='remove'
      ?'撤下後會刪除這台裝置的公開榜單紀錄。本機生涯、球幣和成就都會保留。'
      :'同意公開球員暱稱、球團、等級、打數、安打、全壘打、打點、完賽場次和球幣餘額。之後自動更新，隨時可撤下。更新和撤榜需要這個瀏覽器的憑證，匯出備份不包含憑證。清除網站資料前請先撤下。'
    const disabled=writing?'disabled':''
    const detail=money(current.h)+' 安 / '+money(current.ab)+' 打數'
    root.innerHTML=`<header class="rank-head">
      <div><small>LEAGUE LEADERS</small><h2>全服排行榜</h2></div>
      <div>${board?'<span>'+timeOf(board.time)+' 更新</span>':''}
        <div class="rank-tools"><button data-rank-do="card" aria-label="${personal?'名次':'邀請'}圖卡" id="rankPoster" ${reading||writing?'disabled':''}>
          <span>${personal?'名次':'邀請'}</span>圖卡</button>
        <button aria-label="更新排行" data-rank-do="refresh" ${reading||writing?'disabled':''}>${reading?'查詢中':'更新'}</button></div>
      </div>
    </header>
    <div class="rank-tabs" role="group" aria-label="排名項目">${Object.entries(CATEGORIES).map(([k,[title,abbr]])=>
      `<button data-rank-do="${k}" aria-pressed="${category===k}"><small>${abbr}</small>${title}</button>`).join('')}</div>
    <section class="my-rank">
      <div>${crest(current.club)}<span><small>我的排名</small><strong data-my-place>${state}</strong></span></div>
      <div><span><b>${printValue(current,category)}</b><small>${isRate(f)?detail:CATEGORIES[category][0]}</small></span></div>
      <div class="rank-ops">
        ${!pref.on?`<button class="gold" data-rank-do="offer" ${disabled}>公開成績</button>`:''}
        ${pref.uid?`<button data-rank-do="remove" ${disabled}>撤下成績</button>`:''}
      </div>
    </section>
    ${confirm?`<section class="rank-confirm">
      <p>${explain}</p>
      <div><button data-rank-do="cancel">取消</button>
      <button class="gold" data-rank-do="confirm">${confirm==='remove'?'確認撤下':'同意並上榜'}</button></div>
    </section>`:''}
    <div id="rankStatus" role="status" data-error="${!!failure}">${failure||feedback||(!pref.on&&!canPublish(current)?'完成一場比賽或取得球幣，就可以選擇公開成績。':'')}</div>
    <div class="rank-rule"><span>${hint(category)}</span>
      ${isRate(f)?`<button data-rank-do="filter" aria-pressed="${qualified}">${qualified?'✓ ':''}滿 10 打數</button>`:''}
    </div>
    <div class="rank-results" aria-busy="${reading}">
      ${board?.rows.length?list(board.rows,category):
        `<div class="rank-empty"><b>${reading?'正在讀取排行…':failure?'暫時無法取得排行':'還沒有人上榜'}</b>
         <span>${reading?'':failure?'請檢查網路，稍後再更新。':isRate(f)?'累積 '+minAtBats(f)+' 個打數後，公開成績即可參加。':'從球員生涯公開成績，爭取第一名。'}</span></div>`}
    </div>
    <p class="rank-foot">列出全服前 20 位與你的名次。同分並列。${isRate(f)?'打擊率顯示三位小數，排名比較到小數第六位。':''}只統計玩家公開的生涯紀錄。練習與挑戰不計入完賽。${pref.on?'已開啟自動同步。':''}</p>`
    if(oldFocus)root.querySelector('[data-rank-do="'+oldFocus+'"]')?.focus({preventScroll:true})
  }
  async function invite(button){
    button.disabled=true
    const board=cache.get(field()),pref=settings()
    const own=posted(board,pref,publicScore(store.current))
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
      const {openCard}=await import('./challenge-card.js?v=sport12')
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
      const reply=await within(api.leadersFor(f,settings().uid),14000)
      if(id!==readSequence)return
      const rows=placeScores(reply.rows,f)
      const own=validScore(reply.own)&&Number.isSafeInteger(reply.own.rank)&&reply.own.rank>0?reply.own:null
      cache.set(f,{time:Date.now(),rows,own})
    }catch{
      if(id===readSequence)failure=before?'網路暫時無法更新，顯示上次查詢的紀錄。':'無法連上全服排行榜。'
    }finally{
      if(id===readSequence){reading=false;render()}
    }
  }
  function schedule(){
    clearTimeout(scheduled)
    const pref=settings()
    if(!pref.on||pref.last===JSON.stringify(publicScore(store.current)))return
    scheduled=setTimeout(()=>void sync('auto'),950)
  }
  async function sync(request){
    if(writing)return
    const before=settings()
    if(request==='auto'&&!before.on)return
    const intended=JSON.stringify(publicScore(store.current))
    writing=true;feedback='';failure='';render()
    async function transmit(){
      // Recheck under the lock. Another tab may have withdrawn, imported
      // a backup or already published this result while we were waiting.
      const original=settings()
      if(original.uid!==before.uid||original.on!==before.on)return false
      store.refresh()
      const score=publicScore(store.current)
      const serial=JSON.stringify(score)
      if(request==='auto'&&original.last===serial)return false
      if(request==='publish'&&serial!==intended){feedback='生涯有變更，請核對後重新公開。';return false}
      if(request!=='remove'&&!validScore(score)){feedback='請確認球員紀錄完整，再試一次。';return false}
      if(request==='publish'&&!canPublish(score)){feedback='請先完賽或取得球幣後再公開。';return false}
      if(!storage||request!=='remove'&&store.temporary)throw Error('ranking-storage')
      const api=await online()
      const uid=original.uid||await api.owner(request==='publish')
      if(!uid)throw Error('ranking-login')
      if(request==='remove'){
        await api.withdraw(uid)
        remember(null)
        feedback='已從全服榜撤下，本機進度不變。'
      }else{
        const now=settings()
        if(now.uid!==original.uid||now.on!==original.on)return false
        store.refresh()
        if(serial!==JSON.stringify(publicScore(store.current))){
          if(request==='auto')schedule()
          else feedback='生涯有變更，請核對後重新公開。'
          return false
        }
        // Save the reference before submitting, so a response lost in
        // transit cannot leave the player without a withdrawal button.
        // Only a successful commit enables future automatic updates.
        if(request==='publish')remember({uid,on:false,last:'pending'})
        await api.publish(uid,score,request==='publish')
        const latest=settings()
        if(latest.uid===uid&&(request==='publish'?latest.last==='pending':latest.on)){
          remember({uid,on:true,last:serial})
        }
        feedback='已更新全服排行。'
      }
      return true
    }
    try{
      const success=await (navigator.locks?.request
        ?navigator.locks.request(PREF,transmit):transmit())
      if(success){
        cache.clear()
        schedule()
        if(visible())void load(true)
      }
    }catch(e){
      const pref=settings()
      if(request==='publish'&&pref.last==='pending'&&!before.uid&&e?.code==='permission-denied'){
        try{remember(null)}catch{}
      }
      feedback=errorText(e)
    }finally{
      writing=false
      render()
    }
  }
  function mount(body){
    root=body.querySelector('#rankings')
    confirm='';feedback=''
    root.onclick=e=>{
      const b=e.target.closest('[data-rank-do]')
      if(!b||b.disabled)return
      const action=b.dataset.rankDo
      e.stopPropagation()
      if(action==='card')return void invite(b)
      feedback=''
      if(action==='offer'||action==='remove'){
        if(action==='offer'&&!canPublish(publicScore(store.current))){
          feedback='請先完賽或取得球幣後再公開。';render();return
        }
        confirm=action;render()
        root.querySelector('.rank-confirm')?.scrollIntoView({block:'nearest'})
        return
      }
      if(action==='confirm'&&confirm){
        const type=confirm;confirm=''
        void sync(type==='offer'?'publish':'remove')
        return
      }
      confirm=''
      if(action==='cancel')return render()
      if(action==='filter')qualified=!qualified
      else if(Object.hasOwn(CATEGORIES,action))category=action
      else if(action==='refresh'){
        const pref=settings()
        if(pref.on&&pref.last!==JSON.stringify(publicScore(store.current)))return void sync('auto')
      }
      void load(action==='refresh')
    }
    void load()
  }
  store.subscribe(reason=>{
    if(reason==='restore'){
      const pref=settings()
      if(pref.on||pref.last==='pending')try{remember({...pref,on:false,last:''})}catch{}
      clearTimeout(scheduled)
      cache.clear()
    }else schedule()
    if(visible())render()
  })
  window.addEventListener('online',()=>{schedule();if(visible())void load(true)})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return
    schedule()
    if(visible()&&!writing&&!reading)void load()
  })
  window.addEventListener('storage',event=>{
    if(event.key!==PREF&&event.key!==null)return
    cache.clear()
    if(visible())void load(true)
  })
  schedule()
  return {panel,mount}
}
