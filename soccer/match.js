import {createArena} from './arena.js?v=10'
import {config as c} from './config.js?v=10'
import {controls} from './input.js?v=10'
import {play} from './sound.js?v=10'
import {icon,escape,$} from './ui.js?v=10'
import * as engine from './sim.js?v=10'

const soccer=c.id==='soccer'
let arena
const pad=n=>String(n).padStart(2,'0')
const time=n=>pad(Math.floor(n/60))+':'+pad(n%60)
function button(id,key){
  return `<button data-control="${id}"><kbd>${key}</kbd><b></b></button>`
}
function text(el,value){if(el.textContent!==value)el.textContent=value}

// Smooth incoming 20 Hz network frames with a one-snapshot presentation delay.
function tween(before,after,f){
  if(f>=1||before.phase!==after.phase)return after
  function move(a,b){
    if(Math.abs(a.x-b.x)>3||Math.abs(a.z-b.z)>3)return b
    const q={...b}
    for(const key of ['x','y','z'])q[key]=a[key]+(b[key]-a[key])*f
    return q
  }
  return {...after,players:after.players.map((p,i)=>move(before.players[i],p)),ball:move(before.ball,after.ball)}
}

export function startMatch({g,team,index,network,send,bindings,pause,finish,wardrobe,opening}){
  const root=$('#match')
  const side=index%2
  const [move,a,s,d]=bindings()
  root.innerHTML=`
    <div id="board"><div class="side">${c.teams[0]}<b id="score0"></b></div>
    <div id="clock"></div><div class="side"><b id="score1"></b>${c.teams[1]}</div></div>
    <button id="pause" aria-label="暫停選單">${icon('pause')}</button>
    <div id="tip"></div><div id="event" role="status"></div>
    <div id="you"><span>${escape(team[index].name)}</span><progress id="power" max="1" hidden></progress></div>
    <div id="stick"><b></b></div>
    <div id="player"><em>${c.teams[side]}</em><div>${escape(team[index].name)}<small>${c.roles[team[index].character][0]}　·　${move}移動</small></div></div>
    <div id="actions">${button('dash',a)}${button('pass',s)}${button('shoot',d)}</div>
    <div id="banner"></div>`
  root.style.setProperty('--team',c.colors[side])
  arena??=createArena()
  arena.dress(team,index,wardrobe)
  arena.reset()
  root.prepend(arena.canvas)
  const name=$('#you'),power=$('#power'),banner=$('#banner'),tip=$('#tip'),event=$('#event')
  const score=[$('#score0'),$('#score1')],clock=$('#clock')
  const dash=$('[data-control=dash]'),pass=$('[data-control=pass] b'),shoot=$('[data-control=shoot] b')
  const touch=matchMedia('(pointer:coarse)').matches
  dash.querySelector('b').textContent=soccer?'衝刺':'撲救'
  $('#pause').onclick=pause
  const qa=new URLSearchParams(location.search).get('qa')==='1'
  let last=0,raf,t=0,prev=g,frameAt=0,acc=0,paused=false,frozen=qa,done=false,input={},events=[],lastId=0,hideAt=0
  const handler=controls(root,bindings,values=>{
    if(done)return
    if(network)send('input',values)
    else if(events.length<5)events.push(values)
    else events[4]=values
    if(network)input=values
  },pause)
  // The walk-on runs before the first whistle. A solo match holds its clock
  // here; a room holds it on the host, so everyone watches together.
  let show=wardrobe&&!qa&&(network?g.opening>0:opening)?arena.introduce(wardrobe,{brief:!network&&opening==='brief',still:matchMedia('(prefers-reduced-motion: reduce)').matches}):null
  let shown=0
  const plate=show&&wardrobe.createStage(()=>{shown=Infinity})
  function introduce(dt){
    shown=network?Math.max(shown,show.length-g.opening+Math.min(.2,(performance.now()-frameAt)/1000)):shown+dt
    const act=arena.stage(network&&!(g.opening>0)?Infinity:shown,g,dt)
    root.classList.toggle('on-stage',!!act)
    if(!act){plate.hide();show=null;last=0;return}
    const {members,side:away}=act,title=c.teams[away]+'上場'
    plate.show(members.length>1?{key:'team'+away,title,tone:c.colors[away],people:members}:
      {key:'one'+away,title:title+'　'+c.roles[team[members[0].index].character][0],name:members[0].name,look:members[0].look,
        watching:!network&&members[0].index!==index,without:['bat','gloves'],brief:!network&&opening==='brief'})
  }
  const blur=()=>{if(document.hidden&&!done&&!network&&!$('dialog').open)pause()}
  document.addEventListener('visibilitychange',blur)
  function hud(game,dt){
    const p=game.players[index],ball=game.ball,phase=game.phase
    const owns=ball.owner===index,serve=phase==='serve'&&game.server===index
    const active=game.receiver===index
    const target=soccer&&owns&&phase==='play'?game.players[engine.receiver(game,index,input)]:null
    const {px,py,coversBall}=arena.draw(game,index,dt,t,target)
    name.hidden=coversBall&&!p.charge
    name.style.left=px+'px'
    name.style.top=py+'px'
    const charge=p.charge||0
    power.hidden=charge===0
    power.value=charge
    const ready=phase==='ready'
    if(root.dataset.phase!==phase)root.dataset.phase=phase
    const scores=game.score.join('-')
    if(root.dataset.score!==scores)root.dataset.score=scores
    score.forEach((el,i)=>text(el,String(game.score[i])))
    text(clock,soccer?(game.time>=120?'延長':time(Math.ceil(120-game.time))):'搶 7')
    const playing=phase==='play'
    const blocking=playing&&(game.blocker===index||game.blockPreview===index)
    const attack=soccer?(owns?'射門':'搶斷'):serve||ready&&game.server===index?'發球':blocking?'攔網':'扣球'
    const locked=!soccer&&(blocking||active&&game.touches===2?p.attackTime>0:active&&p.inputTime>0)
    shoot.parentElement.classList.toggle('queued',locked&&(blocking||game.touches===2))
    pass.parentElement.classList.toggle('queued',locked&&!blocking&&game.touches!==2)
    text(shoot,attack)
    text(pass,soccer?(owns?'傳球':'要球'):(game.touches===1?'舉球':'接球'))
    dash.classList.toggle('cooling',p.cooldown>0)
    dash.style.setProperty('--cd',100*p.cooldown+'%')
    let hint=''
    if(ready)hint=soccer?(side?'← 往左進攻':'往右進攻 →'):(game.server===index?'準備發球':'準備接球')
    else if(soccer&&playing)hint=owns?(charge?'放開射門　·　上下瞄準':touch?'按住射門蓄力':'按住 D 蓄力射門'.replace('D',d)):
      ball.owner>=0&&ball.owner%2===side?(touch?'點按要球':'按 '+s+' 要球'):(touch?'靠近對手搶斷':'靠近對手按 '+d+' 搶斷')
    else if(phase==='serve')hint=serve?(touch?'點按發球':'按 '+d+' 發球')+'　'+Math.ceil(game.timer):c.teams[game.server%2]+' 發球'
    else if(playing){
      if(blocking||active){
        const attacking=blocking||game.touches===2
        const key=attacking?d:s
        hint=(locked?'已準備':touch?'點按':'按 '+key+' ')+(attacking?attack:game.touches===1?'舉球':'接球')
      }
      else hint=c.teams[game.attackTeam]+'　'+['一傳','舉球','進攻'][Math.min(2,game.touches)]
    }
    text(tip,hint)
    tip.hidden=!hint
    tip.classList.toggle('urgent',!!(serve||active||owns||blocking))
    const e=game.event
    if(e.id!==lastId){
      lastId=e.id
      play(e.kind)
      text(event,e.text)
      hideAt=t+.88
    }
    event.hidden=!playing||t>=hideAt
    banner.hidden=!ready&&phase!=='point'
    if(ready)text(banner,String(Math.ceil(game.timer)))
    else if(phase==='point')text(banner,soccer?'GOAL !':c.teams[game.server%2]+' 得分')
  }
  function loop(now){
    if(done)return
    const dt=last?Math.min(.1,(now-last)/1000):0
    last=now
    if(show){
      if(!paused)introduce(dt)
      raf=requestAnimationFrame(loop)
      return
    }
    if(!paused&&!frozen){
      t+=dt
      if(!network){
        acc+=dt
        const inputs=[]
        while(acc>=1/60){
          input=events.shift()??input
          inputs[index]=input
          engine.step(g,inputs)
          acc-=1/60
        }
      }
      hud(network?tween(prev,g,Math.min(1,(now-frameAt)/50)):g,dt)
      if(g.phase==='over'){
        done=true
        handler.dispose()
        finish(g,index)
        return
      }
    }
    raf=requestAnimationFrame(loop)
  }
  raf=requestAnimationFrame(loop)
  // Dev-only visual QA hook (?qa=1): freeze the loop, then step or pose the
  // match frame by frame at a fixed 60 Hz so captures are reproducible.
  if(qa)window.__SCENE_QA__={
    get g(){return g},index,
    freeze(value=true){frozen=value;last=0},
    restart(seed){
      g=prev=engine.createGame({characters:g.players.map(p=>p.character),bots:g.bots,seed})
      arena.reset()
    },
    step(frames=1,values={}){
      for(let n=0;n<frames&&g.phase!=='over';n++){
        const inputs=[]
        inputs[index]=input=values
        engine.step(g,inputs)
        t+=1/60
        hud(g,1/60)
      }
    },
    render(frames=1,dt=1/60){for(let n=0;n<frames;n++){t+=dt;hud(g,dt)}},
    view:next=>arena.view(next),
    info:()=>arena.info()
  }
  return {
    update(next){prev=g;g=next;frameAt=performance.now()},
    setPaused(value){
      paused=value&&!network
      plate?.pause(value)
      if(value){handler.reset();events=[];input={}}
      last=0
    },
    dispose(){
      done=true
      cancelAnimationFrame(raf)
      plate?.remove()
      root.classList.remove('on-stage')
      handler.dispose()
      document.removeEventListener('visibilitychange',blur)
      root.replaceChildren()
    }
  }
}
