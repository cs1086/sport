import {makeUmpire} from './players.js?v=sport52'
import {createMover} from './stride.js?v=sport52'

// Strike three can also start a live steal, or get away from the catcher. Only
// leave the wide shot when the pitch ended the play here, including a
// two-strike foul bunt.
export function strikeoutAtPlate(g) {
  return g.phase==='result' && g.strikes===3 && !g.stealPlay &&
    !!(g.pitchReview?.atPlate || g.bunted && g.ballPath?.kind==='foul')
}
export function strikeoutCloseup(g) {
  return strikeoutAtPlate(g) && g.elapsed>=.29
}

function liveStrikeout(g){
  return g.strikes===3&&(g.stealPlay||g.loose)&&g.umpireCalls?.find(c=>c.base===4&&c.kind==='out'&&!c.runner)
}

// +y is centre field. Corner umpires set up outside the foul lines. With
// traffic near second, U2 comes inside, clear of the runner's path.
export function station(base, g) {
  const field = !!g.ballPath || g.phase==='held' || g.phase==='result' && !g.walkFrom && (!g.pitchReview?.atPlate || g.umpireCalls?.some(c=>c.runner))
  const steal = g.runners.some(r=>r.stealing)
  if (base===4) return field && !strikeoutAtPlate(g) && !liveStrikeout(g) ? {x:-2.52,y:-2.12} : {x:-.38,y:-2.92}
  if (base===2) {
    if (field || steal) return {x:3.1,y:42.1}
    return g.bases[0]||g.bases[1] ? {x:3.21,y:33.5} : {x:-4.87,y:47.6}
  }
  const side=base===1?1:-1
  if (field || steal) return {x:side*23.85,y:20.45}
  if (g.bases[base-1]) return {x:side*22.55,y:20.92}
  return {x:side*24.67,y:23.06}
}

// robe puts the realistic model on an umpire; size tells how tall a head is
// on screen, in pixels. Both come from the field and may be missing.
export function makeCrew(scene,bag,{robe,size=()=>99}={}) {
  const crew=[4,1,2,3].map(base=>{
    const model=makeUmpire(base)
    scene.add(model.root)
    model.root.visible=false
    // The mark they walk to, and the body that follows it.
    model.mover=createMover(model.root)
    model.spot={x:0,y:0}
    return model
  })
  // shot: a close-up that began before the call. They call what can be seen.
  // strays: says who would walk between that lens and the play.
  function draw(g,mode,dt,camera,shot=null,strays=null) {
    // Echo the plate call down the affected line. The corner umpire is
    // often the only official in the shot when the ball lands outside.
    const alongLine=g?.ballPath?.kind==='foul' ? (g.ballPath.to.x>0?1:3) : 0
    for (const official of crew) {
      const {root,base}=official
      if (!g) {root.visible=false; official.placed=false; continue}
      const plate=base===4
      const live=plate&&liveStrikeout(g)
      const punch=plate&&(strikeoutAtPlate(g)||live)
      const mark=station(base,g)
      const call=g.umpireCalls?.find(c=>c.base===base || base===alongLine&&c.kind==='foul')
      // If a play lingers while a runner rounds the bag, hold the signal
      // for the opening of the broadcast close-up without repeating it.
      const age=call ? g.time-(shot&&call.at===shot.call.at?shot.hit+.12:call.at) : 0
      const near=punch||g.throwBase===base || g.carryBase===base || call
      const target=near&&call?.kind!=='foul' ? bag(base) : g.ball
      const {spot,mover}=official
      // Nobody stands in a fielder's way.
      if(!plate&&(g.phase==='play'||g.phase==='held'||g.phase==='throw'||g.phase==='result'&&!g.walkFrom))for(const p of g.players) {
        if(p.team===g.batting)continue
        const ox=mark.x-p.x,oy=mark.y-p.y,gap=Math.hypot(ox,oy)
        if(gap>=2.6)continue
        const push=(2.6-gap)/Math.max(.01,gap)
        mark.x+=(gap>.01?ox:1)*push;mark.y+=oy*push
      }
      const dx=mark.x-spot.x,dy=mark.y-spot.y
      const d=Math.hypot(dx,dy)
      // A new half inning has an edit back to the starting positions.
      const cut=punch||!official.placed||g.phase==='ready'&&official.phase!=='ready'
      const step=cut?d:Math.min(d,dt*(near?5.3:3.8))
      if(cut){
        spot.x=mark.x;spot.y=mark.y
        root.position.set(mark.x,0,-mark.y)
      }else if(d>.0001){
        spot.x+=dx*step/d
        spot.y+=dy*step/d
      }
      const seen=call?.x!=null?call:target
      const watch=Math.atan2(seen.x-root.position.x,-root.position.z-seen.y)
      mover.move(dt,spot.x,-spot.y,watch,{reset:cut,rate:14,cap:9,square:!!call})
      const px=root.position.x,py=-root.position.z
      // The eyes stay on the play while the body runs to its mark.
      const turn=Math.atan2(Math.sin(watch-root.rotation.y),Math.cos(watch-root.rotation.y))
      official.turn=cut?0:(official.turn||0)+(Math.max(-1.1,Math.min(1.1,turn*.9))-(official.turn||0))*(1-Math.exp(-dt*12))
      official.placed=true
      official.phase=g.phase
      const crouching=near&&!g.walkFrom||g.winding||g.phase==='pitch'||plate&&g.phase==='ready'
      const set=crouching?1:.14
      official.set=cut?set:official.set+(set-official.set)*(1-Math.exp(-dt*11))
      // Looking through the catcher's slot should never put a mask in the
      // aiming grid. The plate umpire is visible from the mound and field.
      root.visible=!(plate && (mode==='plate'||mode==='homer')) &&
        Math.hypot(camera.position.x-px,camera.position.z+py,camera.position.y-1)>1.8 && !strays?.(official)
      const pause=mode==='call'&&!shot&&call?.runner&&age-g.elapsed<.91?Math.min(.67,g.elapsed):0
      if(!root.visible)continue
      const kind=punch?'strikeout':age<0?undefined:call?.kind,since=punch?live?g.time-live.at:g.elapsed:age-pause
      if(punch)official.update(g.time,kind,since,0,mover.steps)
      else official.update(g.time,kind,since,official.set,mover.steps,official.turn)
      robe?.(official)
      official.settle?.(g.time,dt,size(root),kind,since)
    }
  }
  return {crew,draw}
}
