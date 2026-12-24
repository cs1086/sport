import { venue, VENUES } from './venues.mjs?v=sport41'
import { CLUBS, battingAverage } from './career.mjs?v=sport41'
import { PITCHES } from './game.mjs?v=sport41'
import { safe, symbol, xpMeter, crest, download } from './career-ui.js?v=sport41'
const names=g=>(g.clubs||[0,1]).map(id=>CLUBS[id])
const hits=(g,t)=>g.players.reduce((n,p)=>n+(p.team===t?g.stats[p.id]?.h||0:0),0)
export function boxscore(g) {
  const columns=Array.from({length:Math.max(g.inning,g.innings)},(_,i)=>i)
  const head=columns.map(i=>`<th class="${i===g.inning-1?'current':''}">${i+1}</th>`).join('')
  return `<div class="linescore"><table aria-label="逐局比分"><thead><tr><th>球團</th>${head}<th>R</th><th>H</th><th>E</th></tr></thead>
    <tbody>${names(g).map((club,t)=>`<tr><th style="--kit:${club.color}">${club.short}</th>${columns.map(i=>{
      const value=g.line?.[t]?.[i]
      const noBottom=g.phase==='over'&&g.batting===0&&t===1&&i===g.inning-1
      return `<td class="${i===g.inning-1?'current':''}">${value??(noBottom?'X':'·')}</td>`
    }).join('')}<td class="total">${g.score[t]}</td><td>${hits(g,t)}</td><td>${g.errors?.[t]||0}</td></tr>`).join('')}
    </tbody></table></div>`
}
export function pitchList(pitches) {
  if(!pitches.length)return '<p>本場尚未完成投球。</p>'
  return `<div class="chart"><div class="chartZone">${pitches.map((v,i)=>`<i class="${v.swung?'swing':''}" style="left:${(1+v.aim[0])*50}%;top:${(1-v.aim[1])*50}%">${i+1}</i>`).join('')}</div>
    <ol>${pitches.map((p,i)=>`<li><b class="${p.swung?'swing':''}">${i+1}</b>${PITCHES[p.type]?.name||''}　${Number(p.speed)||0} km/h <small>${safe(p.message)}</small></li>`).join('')}</ol></div>`
}
function payDetails(a,g,id){
  const us=g.players.find(p=>p.id===id).team
  const margin=g.score[us]-g.score[1-us],vs=a.opponents
  const labels={length:g.innings+' 局完賽',players:'真人對戰 +'+vs.percent+'%',performance:'個人表現',
    result:margin>0?'勝場':margin<0?'敗場':'和局'}
  const rows=[...a.rows,['milestone',a.rewards,0]]
  return `<details class="pay-breakdown">
    <summary>${vs.people?'真人 '+vs.people+' 人 · 對手平均 Lv. '+vs.level+' · 加成 +'+vs.percent+'%':'完賽獎勵'}　查看明細</summary>
    <table aria-label="賽後收入"><thead><tr><th>項目</th><th>經驗值</th><th>球幣</th></tr></thead><tbody>
      ${rows.filter(([key,xp,coins])=>xp||coins||key==='performance').map(([key,xp,coins])=>
        `<tr><td>${labels[key]||'成就與挑戰'}</td><td>+${xp}</td><td>${coins?'+'+coins:'—'}</td></tr>`).join('')}
    </tbody></table>
    <p>球團經費另計。${vs.people?'真人對戰加成雙方都能領取。':'對手與自己須在足夠局數中實際操作，才有真人加成。'}</p>
  </details>`
}

export function finalReport(g,id,award,temporary) {
  const st=g.stats[id]
  return `<div class="final-sides">${names(g).map((club,t)=>`<div>${crest(g.clubs[t])}<span>${club.name}</span><b>${g.score[t]}</b></div>`).join('<i>–</i>')}</div>
    ${boxscore(g)}
    <div class="myresult">${[[st.ab,'打數'],[st.h,'安打'],[st.hr,'全壘打'],[st.rbi,'打點'],[st.r,'得分'],[st.sb,'盜壘'],[st.so,'奪三振'],[st.assists+st.putouts,'助刺殺']].map(([v,k])=>`<div><b>${v||0}</b>${k}</div>`).join('')}</div>
    ${award?`<div class="earned">
      <div><strong>+${award.xp} XP</strong><em>+${award.coins.toLocaleString('en-US')} 球幣</em>
      ${award.after.lv>award.before.lv?`<b>升至 LV. ${award.after.lv}　+${award.after.total-award.before.total} 技能點</b>`:''}
      <span>球團經費 +${award.credits}</span></div>
      ${xpMeter(award.after)}
      <small>完賽 +${award.base}　表現與加成 +${award.bonus}　成就與挑戰 +${award.rewards}</small>
      ${payDetails(award,g,id)}
    </div>
    ${award.earned.length||award.completed||award.league?`<div class="new-badges">${[...award.earned.map(a=>a.name),award.completed?'每日挑戰達成':'',award.league].filter(Boolean).map(n=>`<span>${symbol('trophy')}${safe(n)}</span>`).join('')}</div>`:''}`:''}
    ${temporary?'<p>存檔空間不足，請回到生涯紀錄匯出備份。</p>':''}
    ${gameLineups(g,id)}`
}

// Render the actual box score to a shareable, locally downloaded card.
// User names stay on the device unless the player chooses to share it.
export function scoreCard(g,id,award){
  const c=document.createElement('canvas')
  c.width=1200;c.height=760
  const ctx=c.getContext('2d')
  const p=g.players.find(p=>p.id===id),st=g.stats[id],clubs=names(g)
  const grad=ctx.createLinearGradient(0,0,1000,760)
  grad.addColorStop(0,'#192f4d');grad.addColorStop(.7,'#081627');grad.addColorStop(1,clubs[p.team].color)
  ctx.fillStyle=grad;ctx.fillRect(0,0,c.width,c.height)
  const txt=(str,x,y,size,color='#fff8ec',align='left',limit=1000)=>{
    ctx.font='900 '+size+'px "PingFang TC","Noto Sans TC",sans-serif'
    ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(String(str),x,y,limit)
  }
  const gold='#ffcf54',soft='#b5c9de'
  txt('貓哥野球    /    '+VENUES[venue()].english,64,80,31,gold)
  txt('FINAL    '+g.inning+' 局',1136,80,30,'white','right')
  ctx.fillStyle='#fff3';ctx.fillRect(64,110,1072,2)
  for(const [t,club] of clubs.entries()){
    const x=t?904:296
    ctx.fillStyle=club.color;ctx.fillRect(x-210,162,420,78)
    txt(club.name,x,216,38,'#fff','center')
    txt(g.score[t],x,396,142,g.score[t]>g.score[1-t]?gold:'#fff','center')
    txt(hits(g,t)+' 安打     '+g.errors[t]+' 失誤',x,453,26,soft,'center')
  }
  txt('VS',600,319,43,soft,'center')
  ctx.fillStyle='#061527b0';ctx.fillRect(64,509,1072,147)
  txt(p.name,94,571,38,'#fff','left',370)
  txt(p.pos+'    '+(award?'+'+award.xp+' XP    +'+award.coins+' G':''),94,618,28,gold)
  const fields=p.pos==='P'?[[st.so,'奪三振'],[st.pitches,'投球'],[st.h,'安打'],[st.rbi,'打點']]:
    [[battingAverage(st),'打擊率'],[st.h,'安打'],[st.hr,'全壘打'],[st.rbi,'打點']]
  fields.forEach(([n,label],i)=>{txt(n,550+i*153,576,44,'#fff','center');txt(label,550+i*153,620,24,soft,'center')})
  txt('MAO GE   /   BASEBALL',64,717,23,soft)
  txt('cs1086.github.io/sport/baseball/',1136,717,23,'#fff','right')
  c.toBlob(blob=>{if(blob)download(blob,'Sunport-'+g.matchId+'.png')})
}

export function gameLineups(g,id) {
  if(!g.league||!g.order)return ''
  const ended=g.phase==='over'
  return `<details class="lineups"><summary>兩隊打序與本場成績</summary>
  ${names(g).map(({name,color},t)=>{
    const starter=g.players.find(p=>p.team===t&&p.pos==='P')
    const arm=g.stats[starter.id]
    return `<h3 style="--kit:${color}">${name}</h3>
      <div class="duel-stats"><table aria-label="${name}打擊成績">
      <thead><tr>${['棒','守位','球員','打數','安打','得分','打點','轟','盜','四壞','敬遠','觸身','三振'].map(s=>`<th>${s}</th>`).join('')}</tr></thead>
      <tbody>${g.order[t].map((key,i)=>{
        const p=g.players.find(v=>v.id===key),s=g.stats[key]
        const active=!ended&&t===g.batting&&g.batter===key
        return `<tr class="${key===id?'my-spot':''} ${active?'atbat':''}"><td>${active?'▶':i+1}</td><td>${p.pos}</td><th>${safe(p.name)}</th>
          ${['ab','h','r','rbi','hr','sb','bb','ibb','hbp','k'].map(k=>`<td>${+s[k]||0}</td>`).join('')}</tr>`
      }).join('')}</tbody></table></div>
      <p>${safe(starter.name)}　${Math.floor(arm.outs/3)}.${arm.outs%3} 局　${arm.pitches} 球　${arm.so} 次三振　${arm.bbAllowed||0} 次保送（含 ${arm.ibbAllowed||0} 次敬遠）</p>`
  }).join('')}</details>`
}
