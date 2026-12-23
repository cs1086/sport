// The players at the controls wear their own avatar. This module puts the
// paper-doll outfit on the baseball skeleton and stages the walk to the
// plate or the run out to a position.
import * as T from 'three'
import {BATTER_DEPTH,makePlayer,clubKit} from './players.js?v=sport34'
import {handSign} from './delivery.mjs?v=sport34'
import {START} from './game.mjs?v=sport34'

const STRIDE=1.2                    // metres covered by one full walking cycle
const ghost=new T.MeshBasicMaterial({visible:false})
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
const ease=(v,a=0,b=1)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

// Slots without a bought item wear the club kit: home colours, the player's
// own name and number, cap in the field and helmet at bat.
function uniform(kit,team,number,name){
  const {main,dark,light,name:club}=clubKit(team),cream='#fff4df',cloth='#f1eee4'
  return {
    top:{tpl:'jersey',theme:kit(main,light,dark),print:{team:club,name,number,fill:cream,line:dark}},
    bottom:{tpl:'baseball',theme:kit(cloth,main,main)},
    socks:{tpl:'team',theme:kit(dark,main,'#ffffff')},
    shoes:{tpl:'cleats',theme:kit('#252d3d','#e9edf3',main)},
    hat:{tpl:'cap',theme:kit(main,'#fff6d9',light)},
    helmet:{tpl:'helmet',theme:kit(main,'#fff6d9',light)},
    gloves:{tpl:'mitt',theme:kit('#a5652f','#f0d9a8','#7b4219')},
    bat:{tpl:'wood',theme:kit('#d8a45c','#7b4a22',dark)}
  }
}

// One rig per player and position. The outfit is rebuilt only when the look,
// club, number or name changes.
export function createCast(scene){
  const cast=new Map()
  let tailor=null
  function dress(player,look,team,number,name){
    const tag=JSON.stringify([look,team,number,name])
    if(player.outfit===tag)return player
    player.avatar?.dispose()
    player.outfit=tag
    const avatar=player.avatar=tailor.createAvatar(look,{
      uniform:uniform(tailor.kit,team,number,name),print:{name,number},glow:.3})
    const {natural}=player,undo=(scale,size=1)=>scale.map(v=>size/v)
    avatar.mount({
      root:player.root,world:scene,torso:player.body,hips:player.hips,head:player.face,bat:player.club,mitt:player.glove,
      sides:player.sides.map(p=>({s:p.side,upper:p.upper,fore:p.lower,thigh:p.thigh,shin:p.shin,foot:p.foot})),
      shoulder:player.shoulder,lengths:{upper:.326,fore:.326,thigh:.438,shin:.438},
      fit:{torso:undo(natural.torso),hips:undo(natural.hips),leg:[1/natural.leg[0],1/natural.leg[2]],
        head:undo(natural.head,1.07),headAt:[0,-.014/natural.head[1],-.016/natural.head[2]]},
      hold:s=>player.club.visible&&(s<0||!player.freeHand)?player.club.quaternion:null
    })
    if(avatar.trail){const c=new T.Color(avatar.trail);player.streak=[c.r+.25,c.g+.25,c.b+.25]}
    else player.streak=[1,.9,.7]
    return player
  }
  return {
    use(module){tailor=module},
    get ready(){return !!tailor},
    find(id,index,look,team,number,name){
      const key=id+':'+index
      let player=cast.get(key)
      if(!player){
        player=makePlayer(team,index)
        // The club rig has its own build. Note it before the first pose, so
        // the outfit fits whatever those proportions are.
        player.natural={torso:player.body,hips:player.hips,head:player.face,leg:player.sides[0].thigh}
        for(const part in player.natural)player.natural[part]=player.natural[part].scale.toArray()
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
    reset(){for(const player of cast.values())player.phase=null}
  }
}

const flairOf=(g,id)=>(g.turn+[...g.matchId+id].reduce((n,c)=>n+c.charCodeAt(0),0))%3

// Where a player is at a given moment of the introduction, in field metres.
// yaw follows the rig: 0 looks at the plate from the mound.
export function entrancePose(g,act,player){
  const t=g.elapsed-act.from,length=act.to-act.from
  if(act.kind==='bat'){
    const side=-handSign(g.batHand),walk=act.again?Math.min(length*.62,1.55):Math.min(length*.66,3.45)
    const speed=1.42,brake=.55,u=clamp(t,0,walk)
    const remaining=u<walk-brake?speed*(walk-brake-u)+speed*brake/2:speed*(walk-u)**2/(2*brake)
    // Up the foul side of the box from the on-deck circle.
    const dx=-.87*side,dy=.493
    const x=side*.935-dx*remaining,y=-BATTER_DEPTH-dy*remaining
    return {x,y,yaw:Math.atan2(dx,-dy),pose:'walkup',walk,t,length,facing:Math.atan2(dx,-dy),
      motion:{step:-remaining/STRIDE*2*Math.PI,walk:1-ease(u,walk-brake,walk),show:clamp((t-walk+.12)/Math.max(.2,length-walk-.05)),
        flair:flairOf(g,player.id),glance:.32*side*-1*ease(t,.2,1)}}
  }
  const [hx,hy]=START[player.pos],side=hx<0?-1:hx>0?1:player.pos==='C'?-1:1
  const run=Math.min(length*.62,2.5),speed=4.3,brake=.6,u=clamp(t,0,run)
  const remaining=u<run-brake?speed*(run-brake-u)+speed*brake/2:speed*(run-u)**2/(2*brake)
  const far=Math.hypot(side*17-hx,-6-hy),ux=(side*17-hx)/far,uy=(-6-hy)/far
  const going=Math.atan2(-ux,uy),home=Math.atan2(-hx,hy),turn=ease(t,run-.25,run+.3)
  const spin=Math.atan2(Math.sin(home-going),Math.cos(home-going))
  return {x:hx+ux*remaining,y:hy+uy*remaining,yaw:going+spin*turn,facing:going+spin*turn,walk:run,t,length,
    pose:t<run+.12?'idle':t<length-.22?'cheer':'ready',motion:{}}
}
