// Laying out for the ball, in seconds since the fielder left their feet. Two
// driving steps, a flat stretch through the air, chest and belly down, a slide
// on the dirt with the legs kicking up behind, then a push off the bare hand
// and a knee to get back up. The simulation lets go of the player at .86.
//
// Metres in the skeleton's frame, for a glove on the left hand: y up, z the
// way the player dives. The root stays on the ground and does the travelling.
import {spline} from './stride.js?v=sport40'

export const LAND=.31,GETUP=.55,UPRIGHT=1.02
const AT=[0,.08,.16,.24,LAND,.4,.52,.63,.74,.86,UPRIGHT]
const TRACKS={
  // hips, how far they and the chest tip forward, and the turn about the spine
  y:    [.88, .8,  .65, .43, .2,  .158,.156,.4,  .58, .73, .836],
  z:    [0,   .06, .02, -.14,-.3, -.36,-.38,-.36,-.22,-.1, -.055],
  tilt: [.2,  .58, 1.1, 1.43,1.55,1.54,1.5, .98, .5,  .26, .105],
  chest:[.42, .78, 1.18,1.39,1.46,1.39,1.35,1.06,.78, .54, .34],
  twist:[0,   .08, .24, .32, .2,  .1,  .08, .1,  .05, 0,   0],
  nod:  [.05, -.05,-.05,.08, .34, .38, .36, .26, .15, .05, -.03],
  gloveX:[.24,.22, .19, .17, .18, .18, .19, .2,  .2,  .17, .158],
  gloveY:[1,  .94, .72, .44, .17, .15, .155,.4,  .68, .87, .881],
  gloveZ:[.42,.7,  1.06,.95, .82, .755,.72, .48, .44, .46, .475],
  handX:[-.27,-.25,-.24,-.27,-.33,-.37,-.36,-.3, -.28,-.22,-.174],
  handY:[.86, .82, .64, .32, .09, .075,.075,.075,.42, .74, .896],
  handZ:[.12, .4,  .76, .7,  .5,  .33, .2,  .2,  .3,  .38, .385],
  // the shoe that pushes off, then the one that drives through
  pushX:[-.12,-.12,-.12,-.13,-.14,-.15,-.15,-.17,-.18,-.22,-.272],
  pushY:[.12, .19, .41, .44, .4,  .5,  .19, .14, .135,.1,  .083],
  pushZ:[-.28,-.47,-.78,-1,  -1.08,-.98,-1.17,-.74,-.56,-.3,0],
  pushToe:[.35,1,  1.25,1.45,1.5, 1.9, 1.4, .95, .75, .3,  0],
  leadX:[.12, .13, .14, .14, .14, .15, .16, .27, .22, .23, .272],
  leadY:[.083,.27, .44, .41, .33, .4,  .17, .17, .086,.083,.083],
  leadZ:[.24, -.08,-.68,-.98,-1.1,-1.03,-1.17,-.42,.06,.08,0],
  leadToe:[0, .6,  1.3, 1.4, 1.45,1.75,1.4, .55, .02, 0,   0],
  // 1 bends the knees towards the ground, 0 ahead of the player
  prone:[0,   .2,  .7,  1,   1,   1,   1,   .3,  .05, 0,   0],
}
const curves=Object.entries(TRACKS).map(([name,values])=>[name,spline(AT,values)])
export function diveAt(age,out={}) {
  const t=Math.max(0,Math.min(UPRIGHT,age))
  for(const [name,at] of curves)out[name]=at(t)
  return out
}
const smooth=(v,a,b)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
// Metres from the take-off. The rules move a fielder at an even pace and brake
// them in thirty steps a second. The picture leaps quicker than that, and runs
// out on the dirt to the same mark. Nothing slides back under the push-off.
const PACE=9.4,DOWN=.3,EXTRA=.6
const ruled=age=>{
  const left=Math.max(0,Math.min(1,(.59-age)/.26))
  return PACE*(age<.33?Math.max(0,age):.46-.13*left*left-(1-left)/60)
}
const FAR=ruled(1),SLIDE=FAR-PACE*DOWN-EXTRA,STOP=3*SLIDE/PACE
export const travelled=age=>age<DOWN?ruled(age)+EXTRA*smooth(age,0,DOWN):
  FAR-SLIDE*(1-Math.min(1,(age-DOWN)/STOP))**3
// How far the picture runs ahead of the rules.
export const diveLead=age=>travelled(age)-ruled(age)
// Older recordings only know how far the player is stretched out.
export const diveAge=(progress,rising)=>rising?.86-.34*progress:.27*progress
