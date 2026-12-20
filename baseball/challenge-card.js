// Loaded only when someone requests a card. The barcode is drawn locally.
import {qrcode} from './qrcode.mjs?v=sport13'
import {download} from './career-ui.js?v=sport13'
import {awards,campaignMaximum} from './campaigns.mjs?v=sport13'

const gold='#ffd15f', cream='#fff9ef', mist='#bed6ef', ink='#091c33'
const han='"Noto Sans TC","PingFang TC",sans-serif', latin='"Barlow",sans-serif'
const $=id=>document.getElementById(id)

function barcode(ctx,url){
  const qr=qrcode(0,'M')
  qr.addData(url)
  qr.make()
  const n=qr.getModuleCount()
  // Integer pixels per module and a quiet zone at least four modules wide.
  const border=4, side=338, x=680, y=946
  const step=Math.floor(side/(n+border*2)),pad=Math.floor((side-step*n)/2)
  ctx.fillStyle='#fff'
  ctx.fillRect(x,y,side,side)
  ctx.fillStyle='#071626'
  for(let row=0;row<n;row++)for(let col=0;col<n;col++){
    if(qr.isDark(row,col))ctx.fillRect(x+pad+col*step,y+pad+row*step,step,step)
  }
}

async function drawEvents(ctx,text,rect){
  const amount=x=>x.toLocaleString('en-US')
  const arts=['./island.png','./heroes.webp'].map(src=>{
    const image=new Image()
    image.src=src
    return image
  })
  await Promise.all([
    ...arts.map(image=>image.decode()),
    document.fonts.load('900 56px '+han,'貓哥夢群俠傳每座道館四天王通關新隊友含出戰與待命跨遊戲連動最高球幣使用同一瀏覽器存檔掃碼看活動各項限領次'),
    document.fonts.load('800 138px '+latin,'0123456789,+')
  ])
  // Keep each title attached to its original artwork. The upper edge
  // follows the diagonal under the stadium masthead.
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0,573);ctx.lineTo(1080,531);ctx.lineTo(1080,887);ctx.lineTo(0,887)
  ctx.closePath();ctx.clip()
  for(const [n,img] of arts.entries()){
    const width=548,height=368
    const scale=Math.max(width/img.naturalWidth,height/img.naturalHeight)
    const w=scale*img.naturalWidth,h=scale*img.naturalHeight
    ctx.save()
    ctx.beginPath();ctx.rect(n*540,520,540,380);ctx.clip()
    ctx.drawImage(img,n*540+(width-w)*(n?.76:.43),527+(height-h)*.42,w,h)
    ctx.restore()
  }
  const fade=ctx.createLinearGradient(0,567,0,887)
  fade.addColorStop(0,'#05122500')
  fade.addColorStop(.24,'#0613223b')
  fade.addColorStop(.52,'#061322d7')
  fade.addColorStop(.91,'#061322fa')
  rect(0,527,1080,361,fade)
  rect(538,532,4,354,'#a6d0dd90')
  ctx.restore()
  rect(0,886,1080,3,'#5f88a5')
  for(const [x,title] of [[48,'貓哥夢'],[588,'貓哥群俠傳']]){
    rect(x,679,9,48,'#58dfcb')
    text(title,x+24,698,47)
  }
  function reward(x,y,name,coins){
    text(name,x,y,34,cream,han,false)
    text('+'+amount(coins),x+438,y+4,55,gold,latin,true,'right')
  }
  reward(48,773,'每座道館',awards.gym)
  reward(48,838,'四天王通關',awards.elite)
  reward(588,773,'每名新隊友',awards.hero)
  text('含出戰與待命隊友',588,837,30,mist,han,false)
  text('跨遊戲連動最高',60,960,44)
  const n=text(amount(campaignMaximum),58,1075,145,gold,latin)
  text('球幣',90+n,1100,52)
  text('使用同一瀏覽器存檔',65,1187,36,mist,han,false)
  rect(64,1235,12,53,gold)
  text('掃碼看活動',99,1258,42,gold)
  text('各項限領一次',359,1260,31,mist,han,false)
}

async function drawRanks(ctx,text,rect,d){
  const category=d.title+'榜'
  const subtitle=d.minimum?'至少 '+d.minimum+' 打數':d.abbr==='G'?'現有球幣餘額':'累積生涯成績'
  await Promise.all([
    document.fonts.load('900 64px '+han,category+subtitle+'全服排行榜第名等你來戰這次換你上場誰能搶下榜首掃碼看手機電腦都玩邀請朋友完賽後公開成績挑戰記錄我的'),
    document.fonts.load('800 110px '+latin,'LEAGUE LEADERS '+d.abbr+'0123456789.,:/')
  ])
  function fit(value,x,y,px,limit,color,align='left'){
    ctx.font='800 '+px+'px '+latin
    const size=Math.min(px,limit*px/ctx.measureText(value).width)
    return text(value,x,y,size,color,latin,true,align)
  }
  text('LEAGUE   /   '+d.abbr,65,642,46,'#8df5dc',latin)
  text('全服排行榜',1011,638,42,mist,han,false,'right')
  text(category,54,784,110,cream)
  if(d.place){
    fit(d.value,1008,787,142,460,gold,'right')
  }else{
    text(subtitle,1008,786,41,gold,han,false,'right')
  }
  rect(64,893,954,2,'#89adc370')
  if(d.place){
    text('第',63,1026,59)
    const w=fit(d.place,151,1016,158,365,gold)
    text('名',w+184,1026,59)
    const stamp=new Date(d.time)
    const two=v=>String(v).padStart(2,'0')
    const day=[stamp.getFullYear(),two(stamp.getMonth()+1),two(stamp.getDate())].join('.')
    text(subtitle,68,1133,34,mist,han,false)
    text(day+'   '+two(stamp.getHours())+':'+two(stamp.getMinutes()),644,1136,33,mist,latin,false,'right')
  }else{
    text('誰能搶下榜首？',59,1016,70,gold)
    text('完賽後公開成績，邀朋友來戰。',64,1120,36,mist,han,false)
  }
  rect(64,1219,12,58,gold)
  text('掃碼看榜',99,1246,43,gold)
  text('這次換你上場',310,1249,34,cream,han,false)
}

async function poster(d,url){
  const card=document.createElement('canvas')
  card.width=1080
  card.height=1350
  const ctx=card.getContext('2d',{alpha:false})
  const grand=d.kind==='grand',hit=d.last,won=grand&&hit?.hr
  const cover=new Image()
  cover.src=grand?'./grand-cover.jpg':'./cover.jpg'
  await Promise.all([
    cover.decode(),
    document.fonts.load('900 56px '+han,'挑戰今日十球再見滿貫公尺分九局下兩出局落後三一棒逆轉全壘打擊初速掃碼比遠最免安裝朋友'),
    document.fonts.load('800 160px '+latin,'MAO GE BASEBALL WALK OFF DAILY 0123456789')
  ])
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function text(value,x,y,px,color=cream,font=han,lean=true,align='left'){
    ctx.save()
    ctx.translate(x,y)
    if(lean)ctx.transform(1,0,-.1,1,0,0)
    ctx.fillStyle=color
    ctx.font=(font===latin?'800 ':'900 ')+px+'px '+font
    ctx.textAlign=align
    ctx.textBaseline='middle'
    ctx.fillText(value,0,0)
    const width=ctx.measureText(value).width
    ctx.restore()
    return width
  }
  const grad=ctx.createLinearGradient(0,500,880,1290)
  grad.addColorStop(0,grand?'#1a4070':'#115264')
  grad.addColorStop(.68,'#0a203e')
  grad.addColorStop(1,'#051225')
  rect(0,0,1080,1350,grad)
  ctx.save()
  ctx.transform(1,0,-.29,1,0,0)
  for(let x=60;x<1820;x+=72)rect(x,400,2,1000,'#d4f5ff0c')
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0,0);ctx.lineTo(1080,0);ctx.lineTo(1080,525);ctx.lineTo(0,567)
  ctx.closePath();ctx.clip()
  ctx.drawImage(cover,0,0,1080,567)
  ctx.restore()
  ctx.save()
  ctx.transform(1,-42/1080,0,1,0,567)
  rect(0,0,1080,6,gold)
  ctx.restore()
  if(d.kind==='ranks'){
    await drawRanks(ctx,text,rect,d)
    barcode(ctx,url)
    card.setAttribute('role','img')
    card.setAttribute('aria-label','貓哥野球全服'+d.title+'榜'+(d.place?'第 '+d.place+' 名，成績 '+d.value:'邀請圖')+'，掃碼看榜')
    return card
  }
  if(d.kind==='events'){
    await drawEvents(ctx,text,rect)
    barcode(ctx,url)
    card.setAttribute('role','img')
    card.setAttribute('aria-label','貓哥野球連動邀請圖，貓哥夢、貓哥群俠傳，掃碼看活動')
    return card
  }
  text(grand?'再見滿貫':'今日十球',64,655,70)
  text(grand?'9 局下   /   2 出局   /   滿壘':d.day.replaceAll('-','  /  '),1010,646,grand?36:46,gold,grand?han:latin,true,'right')
  const headline=grand?(won?hit.distance:'一棒逆轉'):d.score
  const w=text(headline,61,804,grand&&!won?121:196,gold,grand&&!won?han:latin)
  if(!grand||won)text(grand?'公尺':'分',91+w,835,49)
  if(grand){
    const legend=won?'擊球初速':'落後三分'
    text(legend,1007,762,36,mist,han,false,'right')
    text(won?hit.exitSpeed+' km/h':'3 – 0',1007,836,69,cream,latin,true,'right')
  }else{
    text('全壘打    '+d.homers+' 支',1007,762,38,mist,han,false,'right')
    text('最遠    '+d.longest+' m',1007,835,42,cream,han,false,'right')
  }
  rect(63,899,954,2,'#89adc370')
  if(grand){
    text(won?'你能打得更遠嗎？':'你能打出滿貫嗎？',61,1011,59)
    text('第一球 145 km/h 直球',65,1106,38,mist,han,false)
  }else{
    const bars=d.attempts
    const peak=Math.max(1,...bars.map(row=>row.points))
    for(let i=0;i<bars.length;i++){
      const x=68+56*i,top=1050-Math.round(bars[i].points/peak*98)
      rect(x,top,39,Math.max(4,1054-top),bars[i].hr?gold:'#70ead4')
      text(i+1,x+19,1083,29,mist,latin,false,'center')
    }
    text('同樣十球，換你拚高分。',65,1154,41)
  }
  rect(64,1221,12,58,gold)
  text('掃碼挑戰',101,1245,43,gold)
  text('手機、電腦都能玩',304,1247,32,mist,han,false)
  barcode(ctx,url)
  card.setAttribute('role','img')
  card.setAttribute('aria-label',(grand?'再見滿貫 '+(won?hit.distance+' 公尺':'挑戰'):'今日十球 '+d.score+' 分')+'，掃碼開打')
  return card
}

export async function openCard(d,url,message,source){
  const canvas=await poster(d,url)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!blob)throw Error('PNG unavailable')
  const dialog=$('challengeCard'),status=$('cardStatus')
  // Someone may already have chosen a rematch or left the results.
  if(!source.isConnected||!source.closest('dialog')?.open||dialog.open)return
  const name='MaoGe-'+d.kind+(d.day?'-'+d.day:'')+'.png'
  const save=$('cardSave'),share=$('cardShare')
  let files
  try{
    const candidate=[new File([blob],name,{type:'image/png'})]
    if(navigator.share&&navigator.canShare?.({files:candidate}))files=candidate
  }catch{/* File sharing is optional. The PNG is always downloadable. */}
  share.hidden=!files
  status.textContent=''
  $('cardPreview').replaceChildren(canvas)
  $('cardClose').textContent=d.kind==='events'?'返回商城':d.kind==='ranks'?'返回排行':d.last?'返回成績':'返回挑戰'
  $('cardClose').onclick=()=>dialog.close()
  save.onclick=()=>download(blob,name)
  share.disabled=false
  share.onclick=async()=>{
    share.disabled=true
    try{
      await navigator.share({files,title:'貓哥野球',text:message})
    }catch(err){
      if(err.name!=='AbortError'&&canvas.isConnected)status.textContent='未能分享，可先下載圖片。'
    }finally{if(canvas.isConnected)share.disabled=false}
  }
  dialog.addEventListener('close',()=>{
    canvas.remove()
    share.onclick=save.onclick=null
    if(source.isConnected)source.focus()
  },{once:true})
  dialog.showModal()
}
