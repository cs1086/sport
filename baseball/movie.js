import {captureGameAudio} from './audio.js?v=sport13'

// Re-render the selected play into a clean video frame. No browser UI,
// scoreboard controls, chat, player list or private signs enter the movie.
function compositor(source){
  const canvas=document.createElement('canvas')
  const ratio=Math.min(1440/Math.max(source.width,source.height),Math.max(1,720/Math.min(source.width,source.height)))
  const w=canvas.width=2*Math.floor(source.width*ratio/2)
  const h=canvas.height=2*Math.floor(source.height*ratio/2)
  const ink=canvas.getContext('2d',{alpha:false})
  const size=Math.max(15,Math.round(Math.min(w,h)*.035))
  const pad=Math.max(12,Math.round(size*.86))
  const band=Math.round(size*1.85)
  const label=(text,x,y,width,color,fill)=>{
    ink.fillStyle=fill
    ink.fillRect(x,y,width,band)
    ink.fillStyle=color
    ink.textAlign='center'
    ink.textBaseline='middle'
    ink.font='900 '+size+'px "Noto Sans TC","PingFang TC",sans-serif'
    ink.fillText(text,x+width*.5,y+band*.49,width-size*.75)
  }
  return {canvas,draw(g){
    // Called synchronously after WebGL renders, before its buffer clears.
    ink.drawImage(source,0,0,w,h)
    const brand=size*5, gold='#ffcd55',dark='#07192bea'
    label('貓哥野球',pad,pad,brand,'#0d2038',gold)
    const training=g.practice?.kind==='grand'?null:g.practice
    const context=training?'十球挑戰　'+training.score+' 分':
      g.inning+' 局'+(g.batting?'下':'上')+'　'+g.score[0]+' – '+g.score[1]
    label(context,pad+brand,pad,size*8.5,'#fff9f0',dark)
    const hit=g.contactReport
    if(g.phase==='result'){
      const width=Math.min(w-pad*2,Math.max(8,Array.from(g.message).length+1.5)*size)
      label(g.message,(w-width)*.5,h-pad-band,width,'#111e30',gold)
    }else if(hit?.exitSpeed){
      label('初速 '+hit.exitSpeed+' km/h　'+hit.launchAngle+'°　'+hit.distance+' m',pad,h-pad-band,size*13.5,'#fff',dark)
    }else if(g.pitch)label(g.pitch.speed+' km/h',pad,h-pad-band,size*6,'#fff',dark)
  }}
}

export function canRecord(){
  return typeof MediaRecorder==='function'&&typeof HTMLCanvasElement.prototype.captureStream==='function'
}
export function still(source,g,ready){
  const frame=compositor(source)
  frame.draw(g)
  frame.canvas.toBlob(ready,'image/png')
}
export function movie(source,ready){
  const frame=compositor(source)
  const stream=frame.canvas.captureStream(30)
  const audio=captureGameAudio()
  const data=[]
  let recorder,before,closed=false,ended=false,timer
  function cleanup(){
    clearTimeout(timer)
    if(closed)return
    closed=true
    for(const track of stream.getTracks())track.stop()
    audio?.close()
  }
  function fail(){
    if(closed)return
    cleanup()
    ready(null)
  }
  try{
    if(audio)for(const track of audio.stream.getAudioTracks())stream.addTrack(track)
    const types=audio?['video/mp4;codecs=avc1.42E028,mp4a.40.2','video/webm;codecs=vp8,opus']:
      ['video/mp4;codecs=avc1.42E028','video/webm;codecs=vp8']
    const mimeType=[...types,'video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported?.(t))
    recorder=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:5200000})
    recorder.ondataavailable=e=>{if(e.data.size&&!closed)data.push(e.data)}
    recorder.onerror=fail
    recorder.onstop=()=>{
      if(closed)return
      cleanup()
      if(!ended||!data.length)return ready(null)
      const type=recorder.mimeType||data[0].type
      ready(new Blob(data,{type}),type.includes('mp4')?'mp4':'webm')
    }
    recorder.start()
  }catch(err){
    cleanup()
    throw err
  }
  return {
    capture(g){
      if(closed||ended)return
      frame.draw(g)
      if(audio&&before)audio.advance(before,g)
      before=g
    },
    finish(){
      if(closed||ended)return
      ended=true
      timer=setTimeout(()=>{
        if(recorder.state!=='inactive')recorder.stop()
        timer=setTimeout(fail,5000)
      },360)
    },
    cancel(){
      if(closed)return
      if(recorder.state!=='inactive')recorder.stop()
      cleanup()
    }
  }
}
