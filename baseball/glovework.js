// Where a fielder's leather and the ball come together. The rules hand the
// ball over as soon as it is within reach, which can be a step or two away.
// The picture sees that moment coming: the glove goes there first, and the
// ball flies the rest of the way on the path it was already on.
//
// Field metres, z up. `at(t)` is the ball at a time on its path's own clock.
const {min,max,hypot,ceil}=Math
const GRID=.02,HIGH=2.3
export const HAND=.72                    // from the player to a waiting glove

// The first moment within `horizon` seconds when this ball can be taken: a hop
// in front of the chest, a fly above the eyes. `spot(t)` is where the player
// will be. Samples sit on a fixed grid of the path, so the answer holds still.
export function meeting(at,elapsed,spot,{horizon=.75,reach=1.7,hand=HAND}={}) {
  // A ball that was overhead a moment ago is still coming down.
  let best=null,falling=elapsed>.12&&at(elapsed-.12).z>HIGH,last=null
  for(let i=ceil(max(0,elapsed)/GRID);i*GRID<=elapsed+horizon;i++) {
    const ball=at(i*GRID),t=i*GRID-elapsed
    if(ball.z>HIGH){falling=true;last=null;continue}
    const {x,y}=spot(t),gap=hypot(ball.x-x,ball.y-y)
    if(gap<=hand||falling&&gap<reach&&ball.z<1.85) {
      // Between two samples, where it crosses into reach of the hand.
      const u=last&&last.gap>hand&&gap<=hand?(last.gap-hand)/(last.gap-gap):1
      best=last&&u<1?{in:t-GRID*(1-u),gap:hand,x:last.x+(ball.x-last.x)*u,y:last.y+(ball.y-last.y)*u,z:last.z+(ball.z-last.z)*u}:
        {in:t,gap,x:ball.x,y:ball.y,z:ball.z}
      break
    }
    if(gap<reach&&(!best||gap<best.gap))best={in:t,gap,x:ball.x,y:ball.y,z:ball.z}
    else if(best&&gap>best.gap+.12)break
    last={gap,x:ball.x,y:ball.y,z:ball.z}
  }
  if(best){best.in=max(0,best.in);best.fly=falling}
  return best
}

// Seconds from the pickup until the ball is nearest the glove. `glove(t)`
// carries on with the body.
export function arrival(at,elapsed,glove,limit=.2) {
  let best=0,near=Infinity
  for(let t=0;t<=limit+1e-9;t+=.01) {
    const ball=at(elapsed+t),{x,y,z}=glove(t),gap=hypot(ball.x-x,ball.y-y,.7*(ball.z-z))
    if(gap<near){near=gap;best=t}
  }
  // A long way off to the side still takes a moment to close.
  return min(limit,max(best,.03+near*.045))
}
