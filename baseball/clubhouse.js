// The computer's players share one realistic model with their own faces,
// names and numbers. This module puts it on the stock rigs once the model
// and the portraits have arrived. Until then the stock athlete plays on.
import * as T from 'three'
import {clubKit,faceSheet,officialFace,officialSheet,rosterOf} from './players.js?v=sport51'
import {CATCHER,FIRST} from './kit.js?v=sport51'

const ghost=new T.MeshBasicMaterial({visible:false})
// The three cushions are set square to the base lines and stand 11 cm high.
const CUSHIONS=[[19.4,-19.4],[-19.4,-19.4],[0,-38.8]]
export function bagHeight(x,z){
  for(const [bx,bz] of CUSHIONS){
    const a=x-bx,b=z-bz
    if(Math.abs(a)>.6||Math.abs(b)>.6)continue
    const t=Math.min(1,Math.max(0,(.32-Math.max(Math.abs(a+b),Math.abs(a-b))*Math.SQRT1_2)/.08))
    return .11*t*t*(3-2*t)
  }
  return 0
}
// How the avatars and the club athletes read a baseball rig.
export const rigOf=(player,scene)=>({
  root:player.root,world:scene,torso:player.body,hips:player.hips,head:player.face,bat:player.club,mitt:player.glove,
  sides:player.sides.map(p=>({s:p.side,upper:p.upper,fore:p.lower,thigh:p.thigh,shin:p.shin,foot:p.foot})),
  lengths:{upper:.326,fore:.326,thigh:.438,shin:.438},ground:bagHeight,
  // How far to straighten the standing leg, and to turn the palms in to run.
  stand:()=>player.stand,inward:()=>player.inward,
  // Shorter arms than the rig was made for hold the bat a little closer. Shorter
  // legs carry the hips lower in a sprint, and a neck set further back than most
  // needs more lean to look as far forward.
  reach:(length,{leg,spine})=>{
    player.short=Math.max(0,1-length/.734)
    player.squat=Math.max(0,.889-leg);player.bow=Math.max(0,.033-spine)
  },
  // The way each hand lies on the handle. One that lets the bat roll through
  // its fingers goes its own way for a moment.
  hold:s=>!player.club.visible||s<0&&player.loose?null:s<0?player.clasp||player.club.quaternion:player.freeHand?player.pinch:player.club.quaternion
})
// Heights in the order P C 1B 2B 3B SS LF CF RF, as a share of 1.81 m.
const HEIGHT=[1.025,.985,1.035,.975,1.005,.985,1.01,.995,1.02]

// Clubs whose nine have a face of their own in closet/human/face.
const FACED=new Set(['SOLAR'])
export const portraitOf=(club,person)=>FACED.has(club)?(club+'-'+person).toLowerCase():undefined

export function createClubhouse(scene,arrived=()=>{}){
  let studio=null
  const sheets=new Map(),upright=new T.Quaternion()
  function portraits(team){
    if(!sheets.has(team)){
      sheets.set(team,null)
      ;(team==='crew'?officialSheet():faceSheet(team)).then(sheet=>{
        if(sheet){sheets.set(team,sheet);arrived()}
        else setTimeout(()=>sheets.delete(team),4000).unref?.()   // try again later
      })
    }
    return sheets.get(team)
  }
  // The match never depends on the costume. If dressing fails, everyone who
  // is left keeps the stock model.
  const fitting=dress=>{try{return dress()}catch(error){console.error('clubhouse',error);studio=null;return false}}
  return {
    open(module){return module.prepareSquad().then(()=>{studio=module;arrived()},()=>{})},
    get ready(){return !!studio},
    // Dress one stock player. Returns false while something is still loading.
    suit:(player,team,slot)=>fitting(()=>{
      if(player.avatar)return true
      const sheet=studio&&portraits(team)
      if(!sheet)return false
      const person=rosterOf(team)[(slot+8)%9],club=clubKit(team)
      const athlete=studio.createAthlete({
        club:team,style:{name:club.name,fill:'#fff4df',line:club.dark},number:slot,name:person.name,
        face:{...person,map:sheet.map,sheet:sheet.size},
        portrait:portraitOf(club.name,person.name),build:(player.build-1)*20,height:HEIGHT[(slot+8)%9],
        mitt:{[CATCHER]:'catcher',[FIRST]:'first'}[slot]
      })
      athlete.mount(rigOf(player,scene))
      player.hollow(ghost)
      player.avatar=athlete
      player.surname=person.name
      player.slot=slot
      return true
    }),
    // An umpire's rig is one stiff trunk. Give the avatar hips that lean half
    // as far, so the back bends when they crouch behind the plate.
    robe:umpire=>fitting(()=>{
      if(umpire.avatar)return true
      const sheet=studio&&portraits('crew')
      if(!sheet)return false
      const {root,body,face,base}=umpire,hips=new T.Object3D()
      const athlete=studio.createAthlete({kit:'crew',face:{...officialFace(base),map:sheet.map,sheet:sheet.size},build:base===4?.75:base%2?.25:-.25,height:base===4?1.01:1})
      const stock=[]
      root.traverse(o=>{if(o.isMesh&&!o.material.isMeshBasicMaterial)stock.push(o)})
      root.add(hips)
      const running=()=>umpire.mover?.steps.motion.weight||0
      athlete.mount({root,world:scene,torso:body,hips,head:face,lengths:{upper:.326,fore:.326,thigh:.44,shin:.44},ground:bagHeight,hold:()=>null,
        stand:()=>1-running(),inward:running,
        sides:umpire.sides.map(p=>({s:p.side,upper:p.upper,fore:p.lower,thigh:p.thigh,shin:p.shin,foot:p.foot}))})
      for(const mesh of stock)mesh.material=ghost
      athlete.guard(base===4)
      umpire.avatar=athlete
      umpire.settle=(time,dt,size,kind,age)=>{
        hips.position.copy(body.position)
        hips.quaternion.copy(body.quaternion).slerp(upright,.5)
        // A fist for strikes and outs, open palms for safe and time.
        const fist=['strike','strikeout','out'].includes(kind)&&age<1.3
        athlete.hands(kind&&age<1.3&&!fist?'open':'relaxed',fist?'fist':kind&&age<1.3?'open':'relaxed')
        athlete.detail(size)
        athlete.update(time,dt)
      }
      return true
    })
  }
}
