import {prizes,prizeEstimate,DRAW_PRICE,DRINK_PRICE,TICKETS,missingPitches} from './capsule.mjs?v=sport49'
import {MAX_BOUGHT,POINTS_FOR_SALE,progress,spendable} from './economy.mjs?v=sport49'
import {PITCHES} from './game.mjs?v=sport49'
import {wallet,shopTabs,money} from './training.js?v=sport49'

const colors=['#55d8d6','#ffb63d','#ed6653','#368cde']
const balls=[[73,100,1,-20],[104,104,0,31],[137,104,2,-14],[170,104,1,21],[201,100,3,-33],
  [91,77,3,43],[123,78,1,-5],[156,77,0,-45],[187,75,2,17],[111,55,2,45],[144,53,3,-28],[168,46,1,20]]
const machine=`<svg class="capsule-machine" viewBox="0 0 274 236" aria-hidden="true">
  <defs>
    <linearGradient id="casePaint"><stop stop-color="#a44118"/><stop offset=".13" stop-color="#e65927"/>
      <stop offset=".29" stop-color="#ff8650"/><stop offset=".47" stop-color="#f76531"/><stop offset=".83" stop-color="#d84a28"/><stop offset="1" stop-color="#862c23"/></linearGradient>
    <linearGradient id="caseGold"><stop stop-color="#eca030"/><stop offset=".27" stop-color="#ffefb6"/><stop offset=".42" stop-color="#ffe480"/><stop offset=".87" stop-color="#fbb638"/><stop offset="1" stop-color="#ee8233"/></linearGradient>
    <radialGradient id="caseGlass" cx=".39" cy=".22" r=".85"><stop stop-color="#269dc0"/><stop offset=".9" stop-color="#12385a"/><stop offset="1" stop-color="#031934"/></radialGradient>
    <radialGradient id="caseLight" cx=".28" cy=".19" r=".89"><stop stop-color="#fff" stop-opacity=".51"/><stop offset=".44" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#081e42" stop-opacity=".66"/></radialGradient>
    <clipPath id="caseWindow"><path d="M69 31Q39 71 63 122H211Q235 71 205 31Z"/></clipPath>
    <g id="caseBall">
      <circle r="16.9" fill="#091c32" opacity=".76" cy="2"/>
      <circle r="16" fill="#fff7e4"/>
      <path d="M-16 0A16 16 0 0 0 16 0Z" fill="currentColor"/>
      <path d="M-16 0H16" stroke="#0a203d" stroke-width="1.9"/>
      <path d="M-13-9Q-6-7-7 0M13-9Q6-7 7 0" fill="none" stroke="#df5040" stroke-width="1.7" stroke-dasharray="1 1"/>
      <circle r="16" fill="url(#caseLight)"/>
      <ellipse cx="-5" cy="-10" rx="6" ry="2" fill="white" opacity=".9"/>
    </g>
  </defs>
  <ellipse cx="137" cy="218" rx="111" ry="13" fill="#031326" opacity=".75"/>
  <path d="M63 122Q39 71 69 31H205Q235 71 211 122Z" fill="url(#caseGlass)" stroke="#9fe9f2" stroke-width="4"/>
  <g clip-path="url(#caseWindow)">
    ${balls.map(([x,y,c,r],i)=>`<g transform="translate(${x} ${y}) rotate(${r})" color="${colors[c]}"><use href="#caseBall" style="--delay:${i%4*32}ms"/></g>`).join('')}
    <path d="M74 35Q52 68 65 100M88 34Q76 54 75 62" stroke="#fff" stroke-linecap="round" opacity=".38" fill="none" stroke-width="6"/>
  </g>
  <path d="M62 29L76 16Q81 11 91 11H183Q193 11 198 16L212 29Z" fill="url(#casePaint)"/>
  <rect x="58" y="26" width="158" height="9" rx="4.5" fill="url(#caseGold)"/>
  <rect x="55" y="114" width="164" height="14" rx="7" fill="url(#caseGold)"/>
  <path d="M60 127H214L222 200Q222 214 206 214H68Q52 214 52 200Z" fill="url(#casePaint)"/>
  <path d="M60 128H214L216 142H58Z" fill="#952f21" opacity=".6"/>
  <path d="M55 183L219 155V167L54 195Z" fill="#ffc94a" opacity=".8"/>
  <rect x="131" y="132" width="72" height="21" rx="4" fill="#103151" stroke="#ffd476" stroke-width="2"/>
  <path d="M135 146H145L143 137H137Z" fill="#fff3dc"/>
  <path d="M137 138L140 135L143 138M136 141H144" stroke="#ff945c" stroke-width="2"/>
  <text x="148" y="147" fill="#ffe79b" font-family="sans-serif" font-style="italic" font-weight="900" font-size="10">SUNPORT</text>
  <rect x="136" y="160" width="63" height="38" rx="11" fill="#761e29" stroke="#ffaf5c" stroke-width="3"/>
  <rect x="140" y="163" width="55" height="30" rx="9" fill="#041832"/>
  <use class="dispensed" href="#caseBall" x="168" y="178" color="#ffc44c"/>
  <circle cx="96" cy="167" r="27" fill="#953228"/>
  <circle cx="96" cy="165" r="24" fill="#122843" stroke="url(#caseGold)" stroke-width="5"/>
  <g class="turn-key"><rect x="76" y="159" width="40" height="12" rx="6" fill="url(#caseGold)"/>
    <rect x="80" y="161" width="31" height="2.5" rx="1" fill="white" opacity=".65"/></g>
  <rect x="48" y="207" width="178" height="11" rx="5" fill="#0b233d" stroke="#ffbe56" stroke-width="2"/>
  <g fill="#ffe18b"><path d="M28 61L31 72L42 75L31 78L28 89L25 78L14 75L25 72Z"/><path d="M238 110L241 119L250 122L241 125L238 134L235 125L226 122L235 119Z"/></g>
</svg>`
const bottle=`<svg viewBox="0 0 40 53" aria-hidden="true" width="34" height="47"><path fill="#28557b" stroke="#a5f4f5" stroke-width="2" d="M13 9H27V15Q36 19 36 24V45Q36 50 31 50H9Q4 50 4 45V24Q4 19 13 15Z"/>
<rect x="10" y="2" width="20" height="9" rx="2" fill="#ffdb72"/><path fill="#51dcb3" d="M7 27Q15 21 23 25T33 24V44Q33 47 30 47H10Q7 47 7 44Z"/><path stroke="white" stroke-width="3" d="M12 21L10 27M10 29V39" opacity=".54"/>
<path fill="#13304a" d="M18 28H23V33H28V38H23V43H18V38H13V33H18Z"/></svg>`

function title(item){
  const p=prizes.find(v=>v.key===item.key)
  if(item.exchange)return '折換 '+money(p.value)+' 球幣'
  if(p.key==='pitch')return item.pitch?PITCHES[item.pitch].name+' Lv. 1':'未學會的球種'
  if(p.key==='point')return '技能點 × 1'
  return p.drinks?'小經驗水 × '+p.drinks:money(p.value)+' 球幣'
}
const tier=item=>item.key==='pitch'||item.key==='point'?'rare':item.key==='coins'||item.key==='purse'?'coins':'supply'
const token=item=>{
  if(item.exchange||tier(item)==='coins')return '<span class="prize-coin" aria-hidden="true">G</span>'
  if(tier(item)==='supply')return bottle
  return '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#ffdc77" stroke="#ffefbd" d="M16 2L20 11L30 12L23 19L25 29L16 24L7 29L9 19L2 12L12 11Z"/></svg>'
}
const disabled=when=>when?' disabled':''
const button=(key,label,off,style='')=>`<button data-capsule="${key}" class="${style}"${disabled(off)}>${label}</button>`
function confirm(order){
  return `<div class="capsule-confirm"><span>花 ${money(order.price)} 球幣${order.action==='draw'?'抽一次':'買一瓶'}？</span>
    <div><button id="cancelCapsule">取消</button><button id="confirmCapsule" class="gold">確認花費 ${money(order.price)}</button></div></div>`
}

export function capsuleShop(c,ctx){
  const p=progress(c),inv=c.inventory,missing=missingPitches(c),have=spendable(c)
  const {average,low,high}=prizeEstimate(c)
  const pitchValue=low===high?money(low):money(low)+'–'+money(high)
  const order=ctx.pending?.key==='capsule'?ctx.pending:null
  const result=ctx.reward,draw=result?.action==='draw'
  const rare=draw&&['point','pitch'].includes(result.key)
  const label=draw?title(result):'球場轉蛋'
  const sub=!draw?'用球幣抽球種'+(POINTS_FOR_SALE?'、技能點':'')+'與補給。':
    result.exchange?'已依獎品價值換成球幣。':result.pitch?'新球種已學會，下一場可使用。':
    result.key==='point'?'已加入可用技能點，到「升級」分配。':result.key==='coins'||result.key==='purse'?'已加入球幣餘額。':'已放進背包，可以直接使用。'
  return `<header class="shop-head">${shopTabs('capsule')}${wallet(c)}</header>
  <div class="capsule-layout">
    <div class="capsule-main">
      <section class="capsule-stage${draw?' dispense':''}${rare?' rare':''}">
        ${draw?'<strong class="prize-label">'+(rare?'稀有獎':'本次獲得')+'</strong>':''}
        <div class="capsule-sign"><b> SUNPORT </b><span>${draw?'第 '+money(inv.draws)+' 抽':'球場限定'}</span></div>
        ${machine}
        <div class="capsule-result" role="status"><h2>${draw?token(result):''}${label}</h2><p>${sub}</p></div>
        ${order?.action==='draw'?confirm(order):button('draw','抽一次 <b>'+money(DRAW_PRICE)+' 球幣</b>',have<DRAW_PRICE,'gold capsule-draw')}
        ${!order&&have<DRAW_PRICE?`<small>還差 ${money(DRAW_PRICE-have)} 球幣</small>`:''}
      </section>
      <section class="capsule-bag">
        <header>${bottle}<div><h3>小經驗水 <b>× ${money(inv.drinks)}</b></h3>
          <small>${p.need?'每瓶增加本級 1% 經驗值，現在是 '+p.need/100+' XP。':'已滿級，每瓶可換回 '+DRINK_PRICE+' 球幣。'}</small></div></header>
        <div class="capsule-progress"><b>Lv. ${p.lv}</b><i><em style="width:${p.need?100*p.left/p.need:100}%"></em></i><small>${p.need?p.left+' / '+p.need+' XP':'MAX'}</small></div>
        ${order?.action==='buy'?confirm(order):`<div class="capsule-buttons">${p.need?button('buy','買 1 瓶 · '+DRINK_PRICE,have<DRINK_PRICE)+button('use','用 1 瓶',!inv.drinks)+
          (inv.drinks>=10?button('use10','用 10 瓶',false):''):button('exchange','兌換 1 瓶',!inv.drinks)}</div>`}
        <div class="capsule-note" role="status">${ctx.notice||''}</div>
      </section>
    </div>
    <div class="capsule-info">
      <section class="capsule-odds"><header><h3>獎池機率</h3><span>每抽平均價值 <b>${average}</b> 球幣</span></header>
        <table><thead><tr><th>獎品</th><th>球幣價值</th><th>機率</th></tr></thead>
        <tbody>${prizes.filter(r=>r.tickets).reverse().map(r=>`<tr data-prize="${r.key}"><th scope="row">${title(r)}</th><td>${r.key==='pitch'?pitchValue:money(r.value)}</td><td>${(r.tickets*100/TICKETS).toFixed(1)}%</td></tr>`).join('')}</tbody></table>
        <p>${missing.length?'抽到球種時，從尚未學會的 '+missing.length+' 種等機率選出。':'球種已全數學會。'}球種全滿${POINTS_FOR_SALE?'、額外技能點滿 '+MAX_BOUGHT+' 點':''}或球員滿級時，對應獎品改發等值球幣。</p>
        <small>每次獨立抽出，平均價值不代表單次所得。球幣榜只扣淨支出，折換溢額不加分。</small>
      </section>
      <section class="capsule-history"><header><h3>最近獲獎</h3><small>累計 ${money(inv.draws)} 抽</small></header>
        ${inv.recent.length?`<ol>${inv.recent.map((item,i)=>`<li data-tier="${tier(item)}"><small>#${money(inv.draws-i)}</small> ${title(item)}</li>`).join('')}</ol>`:'<p>抽出後，這裡會保留最近八次紀錄。</p>'}
      </section>
    </div>
  </div>`
}
