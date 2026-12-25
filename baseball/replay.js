import {canRecord,movie,still} from './movie.js?v=sport49'
import {clipId,clipDuration as duration} from './highlights.js?v=sport49'

// Preserve a short lead-in plus the actual play. The game owns all rulings.
// Neither playback nor scrubbing can submit input, fire audio or award XP.
const clipLimit=720, archiveLimit=1350
const quality=msg=>/全壘打/.test(msg)?8:/得 \d|安打|盜壘|雙殺/.test(msg)?6:
  /接殺|犧牲|刺殺|暴傳|撲|牽制|不死三振|跑者進壘/.test(msg)?4:/三振|界外/.test(msg)?2:1

export function replayArchive(){
  let clips=[],lead=[],live=null,match=null
  function clear(){
    clips=[];lead=[];live=null;match=null
  }
  function record(s){
    if(s.matchId!==match){clear();match=s.matchId}
    if(s.phase==='over'){live=null;lead=[];return}
    // Each simulation frame is detached. No need for the eighteen stat
    // lines, chat, private battery call or scorebook in every sample.
    // No ball was thrown. Drop the lead-in so the next replay cannot
    // splice the previous hitter into the next plate appearance.
    if(s.walkFrom&&!s.pitch){live=null;lead=[];return}
    const {stats,log,traits,pitchCall,walkToken,recent,...g}=s
    if(g.phase==='ready'&&!g.winding){
      live=null
      lead.push(g)
      while(lead[0].time<g.time-.32)lead.shift()
      return
    }
    if(!live){
      if(g.phase==='result')return
      live={frames:lead,at:g.time,swingAt:null,score:0}
      lead=[]
    }
    const frames=live.frames
    const last=frames.at(-1)
    if(last&&last.time>=g.time)return
    if(g.swung&&live.swingAt==null)live.swingAt=g.swingStart??g.time
    if(g.phase==='result'&&g.elapsed>(g.ballPath?.homeRun?2.54:.95))return
    frames.push(g)
    if(frames.length>clipLimit)frames.shift()
    if(g.phase!=='result'||live.score||frames.length<2)return
    live.score=quality(g.message)
    live.label=g.inning+' 局'+(g.batting?'下':'上')+'　'+g.message
    live.description=g.message
    const batter=g.players.find(p=>p.id===g.batter)
    live.player=batter?.name??''
    const old=clips.sort((a,b)=>b.score-a.score||b.at-a.at)
    // Keep the latest call plus at most three top plays. Leave headroom
    // for the tail of this result so a long rundown still fits the cap.
    clips=[live]
    let count=frames.length+80
    for(const clip of old){
      if(clips.length>=4)break
      if(count+clip.frames.length<=archiveLimit){
        count+=clip.frames.length
        clips.push(clip)
      }
    }
  }
  return {clear,record,get clips(){return clips}}
}

const mix=(a,b,u)=>a+(b-a)*u
const between=(a,b,u)=>({...a,x:mix(a.x,b.x,u),y:mix(a.y,b.y,u)})
export {duration}
// Cache the visual cue for a finished replay. Older highlights retained the
// contact offset but only recorded the first snapshot containing the swing.
const cues=new WeakMap()
function swingCue(clip){
  if(cues.has(clip))return cues.get(clip)
  const frames=clip.frames
  const swing=frames.find(g=>g.swung)
  const pitch=frames.find(g=>g.phase==='pitch')
  const report=frames.find(g=>g.contactReport)?.contactReport
  let at=swing?.swingStart??clip.swingAt
  // The older format measured the timing offset from 90% of flight.
  if(swing?.swingStart==null&&pitch?.pitch&&Number.isFinite(report?.offset))
    at=pitch.time-pitch.elapsed+pitch.pitch.duration*.9+report.offset/1000
  const cue=swing?{at,aim:swing.swingAim,touched:!!report?.exitSpeed}:null
  // Clips still being recorded may not yet have the first contact frame.
  if(frames.at(-1)?.phase==='result')cues.set(clip,cue)
  return cue
}

// Walk the original snapshot clock. Re-evaluate pitch and batted-ball
// trajectories in the renderer, never lerp across a glove or a ruling.
export function sample(clip,seconds){
  const g=sampleFrame(clip,seconds)
  if(g.phase!=='pitch')return g
  const cue=swingCue(clip)
  if(!cue||!Number.isFinite(cue.at))return g
  if(g.time<cue.at-1e-8)return g.swung?{...g,swung:false,swingStart:null,swingAim:null}:g
  return {...g,swung:true,swingStart:cue.at,swingAim:cue.aim,batContact:cue.touched}
}
// The state between two recorded ones, at a time on the match's own clock.
export const moment=(frames,time)=>sampleFrame({frames},time-frames[0].time)
function sampleFrame(clip,seconds){
  const f=clip.frames,time=f[0].time+Math.max(0,seconds)
  let low=0,high=f.length-1
  while(low+1<high){
    const mid=(low+high)>>1
    if(f[mid].time<=time)low=mid
    else high=mid
  }
  const a=f[low],b=f[high]
  if(time>=b.time-1e-7){
    if(b.phase!=='result')return b
    const ahead=Math.min(time,f[0].time+duration(clip))-b.time
    return ahead>1e-7?{...b,time:b.time+ahead,elapsed:b.elapsed+ahead}:b
  }
  if(time<=a.time+1e-7)return a
  const dt=time-a.time,u=dt/(b.time-a.time)
  const g={...a,time,elapsed:a.elapsed+dt}
  if(a.phase!==b.phase||b.elapsed<a.elapsed){
    // Release and contact often land between two simulation frames. The
    // second frame's elapsed clock starts at the actual boundary. Re-evaluate
    // that trajectory immediately, including the zero-age contact position.
    const age=time-(b.time-b.elapsed)
    if(age>=-1e-8&&((a.phase==='ready'&&b.phase==='pitch')||
        (a.phase==='pitch'&&(b.phase==='play'||b.phase==='foul'||b.phase==='result'&&b.pitch?.withdraw))))
      return {...b,time,elapsed:Math.max(0,age)}
    return g
  }
  g.players=a.players.map((p,i)=>{
    const next=b.players[i]
    if(next?.id!==p.id)return p
    const player=between(p,next,u)
    if(p.lunge&&next.lunge){
      player.lunge={...p.lunge,progress:mix(p.lunge.progress,next.lunge.progress,u)}
      // Films saved before dives had a clock leave it out.
      if(p.lunge.age!=null&&next.lunge.age!=null)player.lunge.age=mix(p.lunge.age,next.lunge.age,u)
    }
    if(p.jump&&next.jump)player.jump=mix(p.jump,next.jump,u)
    if(p.sink&&next.sink)player.sink=mix(p.sink,next.sink,u)
    return player
  })
  g.runners=a.runners.map(r=>{
    const next=b.runners.find(n=>n.id===r.id)
    if(!next)return r
    return {...between(r,next,u),progress:mix(r.progress,next.progress,u)}
  })
  if(!a.ballPath&&a.phase!=='pitch'&&a.holder===b.holder)g.ball={...between(a.ball,b.ball,u),z:mix(a.ball.z,b.ball.z,u)}
  return g
}

export function installReplay(field,hold,download,library,actor){
  const $=s=>document.getElementById(s)
  const dialog=$('film'),bar=$('filmPosition'),clips=$('filmList')
  const play=$('filmPlay'),clock=$('filmClock'),speed=$('filmSpeed'),angle=$('filmAngle')
  const archive=replayArchive()
  const keep=$('filmKeep')
  let deck=[],gallery=false
  function starred(value){
    keep.setAttribute('aria-pressed',String(value))
    keep.title=value?'已存入球員生涯的紀錄':'珍藏到生涯紀錄'
    keep.setAttribute('aria-label',value?'已珍藏這段重播':'珍藏這段重播')
    keep.textContent=value?'★':'☆'
  }
  keep.onclick=async()=>{
    if(!video||recording)return
    if(keep.getAttribute('aria-pressed')==='true')return notify('已珍藏，可在球員生涯的紀錄重看')
    const selected=video
    keep.disabled=true
    try{
      await library.save(selected,actor())
      if(video===selected){starred(true);notify('已珍藏到球員生涯的紀錄')}
    }catch(err){if(video===selected)notify(err.message||'無法珍藏，請改存影片')}
    finally{keep.disabled=false}
  }
  const save=$('filmSave'),status=$('filmStatus')
  let recording=null,restoreAt=0,encode=canRecord()
  function notify(message=''){
    status.textContent=message
    status.hidden=!message
  }
  function controls(busy){
    for(const node of [bar,clips,play,speed,angle])node.disabled=busy
    save.textContent=busy?'取消':encode?'存影片':'存圖'
    save.title=busy?'取消錄製':encode?'以所選機位和速度播放並儲存整段重播':'儲存目前畫格'
    dialog.classList.toggle('exporting',busy)
  }
  function stopCapture(text='',restore=true){
    recording?.cancel()
    recording=null
    controls(false)
    if(video&&restore)seek(restoreAt)
    notify(text)
  }
  save.onclick=()=>{
    if(!video)return
    if(recording)return stopCapture('已取消錄製')
    restoreAt=at
    setPlaying(false)
    const source=$('scene'), filename='Maoge-'+video.frames[0].inning+'-'+(Number(clips.value)+1)
    if(!encode){
      const frame=draw(true)
      return still(source,frame,blob=>{
        if(blob&&video){download(blob,filename+'.png');notify('已儲存重播畫面')}
      })
    }
    function done(blob,ext){
      if(!recording||!video)return
      if(!blob){
        encode=false
        return stopCapture('無法錄影，可改存目前畫面')
      }
      download(blob,filename+'.'+ext)
      stopCapture('已送出 '+ext.toUpperCase()+' 影片下載')
    }
    try{
      recording=movie(source,done)
      controls(true)
      at=0
      last=performance.now()
      draw(true)
      setPlaying(true)
    }catch{
      encode=false
      stopCapture('這個瀏覽器無法錄影，可改存目前畫面')
    }
  }
  controls(false)
  document.addEventListener('visibilitychange',()=>{
    if(recording&&document.hidden)stopCapture('離開畫面已中止錄製')
  })
  let video=null,run=0,at=0,last=0,playing=false,previousFocus=null
  function draw(seek=false){
    if(!video)return
    const g=sample(video,at)
    field.playback(g,angle.value,video.swingAt,seek,video.actor,back=>at>=back?sample(video,at-back):null,video.frames)
    if(recording){
      recording.capture(g)
      const progress=Math.floor(at*100/duration(video))
      const message=progress>=100?'正在準備影片':'錄製中　'+progress+'%'
      if(status.textContent!==message)notify(message)
    }
    bar.value=Math.round(at*1000)
    clock.textContent=at.toFixed(1)+' / '+duration(video).toFixed(1)+' s'
    if(dialog.dataset.phase!==g.phase)dialog.dataset.phase=g.phase
    return g
  }
  function setPlaying(next){
    playing=next
    play.textContent=playing?'暫停':at>=duration(video)?'再看':'播放'
    play.setAttribute('aria-pressed',String(playing))
  }
  function tick(now){
    if(!video)return
    if(playing&&!document.hidden){
      at=Math.min(duration(video),at+Math.min(.08,(now-last)*.001)*Number(speed.value))
      draw()
      if(at>=duration(video)){setPlaying(false);recording?.finish()}
    }
    last=now
    run=requestAnimationFrame(tick)
  }
  function select(){
    notify()
    video=deck[Number(clips.value)]
    keep.hidden=gallery
    if(!gallery){
      const selected=video
      starred(false)
      library.list().then(rows=>{
        if(selected===video)starred(rows.some(row=>row.key===clipId(selected)))
      }).catch(()=>{})
    }
    at=0;bar.max=Math.round(duration(video)*1000)
    $('filmBatter').textContent=video.player
    last=performance.now()
    draw(true)
    setPlaying(true)
  }
  function open(clip){
    if(dialog.open)return
    gallery=!!clip?.frames
    deck=gallery?[clip]:archive.clips
    if(!deck.length)return
    previousFocus=document.activeElement
    hold(true)
    document.body.classList.add('reviewing')
    clips.replaceChildren(...deck.map((clip,i)=>{
      const item=document.createElement('option')
      item.textContent=(gallery?'珍藏　':i?'':'上一球　')+clip.label
      item.value=String(i)
      return item
    }))
    dialog.showModal()
    select()
    run=requestAnimationFrame(tick)
  }
  function close(){
    if(!video)return
    cancelAnimationFrame(run)
    if(recording)stopCapture('',false)
    video=null
    deck=[]
    field.playback(null)
    document.body.classList.remove('reviewing')
    hold(false)
    if(dialog.open)dialog.close()
    previousFocus?.focus?.({preventScroll:true})
  }
  function clear(){close();archive.clear();$('instant').hidden=true}
  function seek(seconds){
    if(!video)return
    at=Math.min(duration(video),Math.max(0,seconds))
    setPlaying(false);draw(true)
  }
  function toggle(){
    if(!video)return
    if(!playing&&at>=duration(video)){at=0;draw(true)}
    setPlaying(!playing)
  }
  clips.onchange=select
  play.onclick=toggle
  angle.onchange=()=>draw(true)
  bar.oninput=()=>seek(bar.valueAsNumber/1000)
  $('filmExit').onclick=close
  $('instant').onclick=open
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()})
  dialog.onkeydown=e=>{
    if(recording||e.target.tagName==='SELECT'||e.ctrlKey||e.altKey||e.metaKey)return
    if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle()}
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault()
      seek(at+(e.key==='ArrowRight'?1:-1)/30)
    }
  }
  window.addEventListener('resize',()=>{if(recording)stopCapture('畫面大小改變，請重新錄製');else if(video)draw(true)})
  return {record:archive.record,clear,open,get latest(){return archive.clips[0]},get available(){return archive.clips.length>0},get active(){return !!video}}
}
