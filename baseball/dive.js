// Laying out for the ball, in seconds since the fielder left their feet. Two
// driving steps, a flat stretch through the air, chest and belly down, a slide
// on the dirt with the legs kicking up behind, then a push off the bare hand
// and a knee to get back up. By UP they can go again. How long that really
// takes is up to the rules: see downClock().
//
// Metres in the skeleton's frame, for a glove on the left hand: y up, z the
// way the player dives. The root stays on the ground and does the travelling.
import {spline} from './stride.js?v=sport49'

export const LAND=.31,GETUP=.55,UPRIGHT=1.02
const UP=.86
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
// With the out made nobody hurries. They stay down, hold the mitt up with the
// ball in it for everyone to see, and come up on one knee with it. The first
// two columns are those of the dive above.
export const SHOWN=2.25
const DONE=[.4,.52,.7,.9,1.1,1.3,1.5,1.75,2,SHOWN]
const SHOW={
  y:    [.158,.156,.158,.16, .165,.31, .485,.5,  .72, .9],
  z:    [-.36,-.38,-.38,-.38,-.38,-.35,-.25,-.22,-.12,-.03],
  tilt: [1.54,1.5, 1.5, 1.48,1.42,1.02,.3,  .1,  .16, .05],
  chest:[1.39,1.35,1.21,1.08,1.05,.8,  .3,  .1,  .22, .07],
  twist:[.1,  .08, .12, .2,  .22, .24, .3,  .34, .2,  .05],
  look: [0,   0,   .1,  .42, .5,  .45, .55, .6,  .4,  .1],
  nod:  [.38, .36, .12, -.08,-.1, .02, -.02,-.1, .05, .06],
  gloveX:[.18,.19, .25, .31, .32, .31, .3,  .29, .27, .1],
  gloveY:[.15,.155,.46, .9,  .95, 1.13,1.41,1.49,1.52,1.26],
  gloveZ:[.755,.72,.62, .38, .32, .3,  .17, .1,  .2,  .27],
  handX:[-.37,-.36,-.35,-.36,-.36,-.32,-.3, -.29,-.3, -.13],
  handY:[.075,.075,.075,.075,.075,.08, .4,  .6,  .7,  1.17],
  handZ:[.33, .2,  .17, .18, .2,  .22, .3,  .2,  .16, .27],
  pushX:[-.15,-.15,-.16,-.16,-.16,-.16,-.15,-.15,-.18,-.2],
  pushY:[.5,  .19, .13, .125,.125,.13, .12, .12, .12, .083],
  pushZ:[-.98,-1.17,-1.2,-1.21,-1.17,-.84,-.67,-.64,-.38,-.05],
  pushToe:[1.9,1.4,1.5, 1.52,1.5, 1.38,1.35,1.35,.8,  0],
  leadX:[.15, .16, .17, .18, .22, .29, .21, .19, .19, .19],
  leadY:[.4,  .17, .13, .125,.13, .19, .09, .083,.083,.083],
  leadZ:[-1.03,-1.17,-1.2,-1.21,-1.1,-.46,.14,.17,.12, .04],
  leadToe:[1.75,1.4,1.5,1.52,1.4, .75, .04, 0,   0,   0],
  prone:[1,   1,   1,   1,   .95, .5,  .05, 0,   0,   0],
}
const curved=(at,tracks)=>Object.entries(tracks).map(([name,values])=>[name,spline(at,values)])
const curves=curved(AT,TRACKS),shown=curved(DONE,SHOW)
export function diveAt(age,out={},proud=false) {
  const late=proud&&age>DONE[0],t=Math.max(0,Math.min(late?SHOWN:UPRIGHT,age))
  out.look=0
  for(const [name,at] of late?shown:curves)out[name]=at(t)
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
// Somebody who is down for longer lies flat for the better part of it, and
// takes the rest to get to a knee. Off the knee they are as quick as ever.
// Films from before that was so do not say how long; everybody was up at UP.
const FLAT=.51,STIR=.53
export function downClock(age,down=UP) {
  const extra=down-UP
  if(age<=FLAT||!(extra>0))return age
  if(age>=down)return UP+age-down
  const rest=STIR+.6*extra,slow=(STIR-FLAT)/(rest-FLAT)
  if(age<rest)return FLAT+slow*(age-FLAT)
  const h=down-rest,u=(age-rest)/h,v=u*u*(3-2*u)
  return STIR+(UP-STIR)*v+h*(slow*u*(1-u)**2-u*u*(1-u))
}
// Older recordings only know how far the player is stretched out.
export const diveAge=(progress,rising)=>rising?UP-.34*progress:.27*progress
