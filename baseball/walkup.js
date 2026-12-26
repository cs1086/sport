// The players at the controls wear their own avatar. This module puts the
// paper-doll outfit on the baseball skeleton and stages the walk to the
// plate or the run out to a position.
import * as T from 'three'
import {BATTER_DEPTH,makePlayer,clubKit} from './players.js?v=sport52'
import {handSign} from './delivery.mjs?v=sport52'
import {START} from './game.mjs?v=sport52'
import {uniform} from './kit.js?v=sport52'
import {rigOf} from './clubhouse.js?v=sport52'
import {gesture} from './celebrate.js?v=sport52'
import {restFor} from './twirl.js?v=sport52'

const LAST_STEPS=.3                // seconds it takes to set down both shoes
const ghost=new T.MeshBasicMaterial({visible:false})
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
const ease=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

// One rig per player and position. The outfit is rebuilt only when the look,
// club, number or name changes.
export function createCast(scene,arrived=()=>{}){
  const cast=new Map(),waiting=new Set()
  let tailor=null
  function dress(player,look,team,number,name){
    const tag=JSON.stringify([look,team,number,name])
    if(player.outfit===tag)return player
    player.avatar?.dispose()
    player.outfit=tag
    const avatar=player.avatar=tailor.createAvatar(look,{
      uniform:uniform(tailor.kit,clubKit(team),number,name,player.slot),print:{name,number},glow:.3})
    avatar.mount(rigOf(player,scene))
    // How the bat lies on the shoulder depends on its size and on the wings.
    player.rest=restFor({thick:avatar.rest,girth:avatar.girth,winged:/wings|butterfly|fairy/.test(avatar.bought.back?.tpl),low:avatar.g==='f'?.062:0})
    if(avatar.trail){const c=new T.Color(avatar.trail);player.streak=[c.r+.25,c.g+.25,c.b+.25]}
    else player.streak=[1,.9,.7]
    return player
  }
  return {
    use(module){tailor=module},
    get ready(){return !!tailor},
    // The body, face and hair download once. Until they arrive the club model
    // plays the part, then the avatar takes over between frames.
    fits(look){
      if(!tailor)return false
      if(tailor.isReady(look))return true
      const key=look.g+look.h
      if(!waiting.has(key)){
        waiting.add(key)
        tailor.prepare(look).then(()=>{waiting.delete(key);arrived()},()=>setTimeout(()=>waiting.delete(key),5000))
      }
      return false
    },
    find(id,index,look,team,number,name){
      const key=id+':'+index
      let player=cast.get(key)
      if(!player){
        player=makePlayer(team,index)
        player.slot=index
        player.hollow(ghost)
        player.root.visible=false
        scene.add(player.root)
        cast.set(key,player)
        // Browsing all nine positions must not leave nine dressed rigs behind.
        const mine=[...cast.keys()].filter(k=>k.startsWith(id+':'))
        for(const old of mine.slice(0,-2)){
          const {avatar,root}=cast.get(old)
          avatar?.dispose()
          root.removeFromParent()
          cast.delete(old)
        }
      }
      return dress(player,look,team,number,name)
    },
    // Capes and particles live in the scene, not under the player. Put them
    // away with whoever has left the shot.
    settle(){
      for(const player of cast.values())if(!player.root.visible)player.avatar?.update(0,0,{visible:false})
    },
    hide(){for(const player of cast.values())player.root.visible=false},
    reset(){for(const player of cast.values()){player.phase=player.lunge=player.took=player.dived=player.astray=null;player.planted=false;player.lane?.reset()}}
  }
}

const flairOf=(g,id)=>(g.turn+[...g.matchId+id].reduce((n,c)=>n+c.charCodeAt(0),0))%3

// Where a player is at a given moment of the introduction, in field metres.
// yaw follows the rig: 0 looks at the plate from the mound. early asks for
// that many seconds before now, also ahead of the first frame.
export function entrancePose(g,act,player,early=0){
  const t=g.elapsed-act.from-early,length=act.to-act.from
  if(act.kind==='bat'){
    // Long or short, the walk ends at the same point of a stride.
    const side=-handSign(g.batHand),walk=Math.min(length*.66,act.again?1.43:3.43)
    const speed=1.42,brake=.55,u=Math.min(t,walk)
    const remaining=u<walk-brake?speed*(walk-brake-u)+speed*brake/2:speed*(walk-u)**2/(2*brake)
    // Up the foul side of the box from the on-deck circle.
    const dx=-.87*side,dy=.493
    const x=side*.935-dx*remaining,y=-BATTER_DEPTH-dy*remaining
    return {x,y,yaw:Math.atan2(dx,-dy),pose:'walkup',walk,t,length,facing:Math.atan2(dx,-dy),
      motion:{goal:walk-t<LAST_STEPS?{x:side*.935,y:-BATTER_DEPTH}:null,show:clamp((t-walk+.12)/Math.max(.2,length-walk-.05)),
        cue:{t,walk,again:!!act.again,flair:flairOf(g,player.id)},glance:.32*side*-1*ease(t,.2,1)}}
  }
  const [hx,hy]=START[player.pos],side=hx<0?-1:hx>0?1:player.pos==='C'?-1:1
  const run=Math.min(length*.62,2.5),speed=4.3,brake=.6,u=Math.min(t,run)
  const remaining=u<run-brake?speed*(run-brake-u)+speed*brake/2:speed*(run-u)**2/(2*brake)
  const far=Math.hypot(side*17-hx,-6-hy),ux=(side*17-hx)/far,uy=(-6-hy)/far
  const going=Math.atan2(-ux,uy),home=Math.atan2(-hx,hy),turn=ease(t,run-.25,run+.3)
  const spin=Math.atan2(Math.sin(home-going),Math.cos(home-going))
  // Once they are there: a fist in the glove, a touch of the cap, or a hand up
  // to the stands. Then down for the first pitch.
  // The last of the steps that bring them round comes before that.
  const since=t-run-.36,rest=length-.12-run-.36
  return {x:hx+ux*remaining,y:hy+uy*remaining,yaw:going+spin*turn,facing:going+spin*turn,walk:run,t,length,
    pose:t<length-.12?'idle':'ready',motion:since>0?gesture(flairOf(g,player.id),since,rest):{}}
}
