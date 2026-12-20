// Loaded only when someone requests a card. The barcode is drawn locally.
import {qrcode} from './qrcode.mjs?v=sport11'
import {download} from './career-ui.js?v=sport11'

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
  const name='MaoGe-'+d.kind+'-'+d.day+'.png'
  const save=$('cardSave'),share=$('cardShare')
  let files
  try{
    const candidate=[new File([blob],name,{type:'image/png'})]
    if(navigator.share&&navigator.canShare?.({files:candidate}))files=candidate
  }catch{/* File sharing is optional. The PNG is always downloadable. */}
  share.hidden=!files
  status.textContent=''
  $('cardPreview').replaceChildren(canvas)
  $('cardClose').textContent=d.last?'返回成績':'返回挑戰'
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
