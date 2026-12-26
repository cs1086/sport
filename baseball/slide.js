// Feet first into a bag. The hips drop out of the last step, one leg shoots out
// low over the dirt and the other folds under it, the shin and the seat take
// the ground, and the body leans back over a trailing hand with the eyes on the
// bag. The shoe finds the edge, the knee gives, and whoever is safe rides what
// is left of the pace straight up onto their feet.
//
// Metres in the skeleton's frame for somebody who leads with the left leg: y up,
// z towards the bag, x to the side of that leg. The root goes along with the
// rules and ends on the middle of the bag. The body falls behind it on the way.
import {spline} from './stride.js?v=sport51'

const smooth=(v,a,b)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
const table=(at,tracks)=>Object.entries(tracks).map(([name,values])=>[name,spline(at,values)])

// The bag: how far its edge is from the middle, and its top from the ground.
export const EDGE=.268,TOP=.11
// Where the ankle is with the sole flat against that edge.
const SOLE=.085

// By the beat of the slide: 0 on the run, 1 the push off, 2 the landing, and
// from 3 on full length on the dirt. f and b are the leading shoe and the
// folded one, l and r the hands on their sides, all but y from the hips.
const BEAT=[0,.5,1,1.5,2,2.4,3]
const going=table(BEAT,{
  y:    [.87, .77, .625,.42, .19, .087,.092],
  lean: [.14, .02, -.1, -.36,-.64,-.93,-.87],
  yaw:  [0,   -.02,-.06,-.12,-.18,-.22,-.2],
  hip:  [0,   .02, .06, 0,   -.08,-.12,-.1],
  roll: [0,   .01, .02, .07, .14, .18, .16],
  nod:  [.04, .03, .02, .05, .1,  .2,  .13],
  lx:   [.4,  .48, .52, .56, .58, .59, .58],
  ly:   [.34, .56, .67, .66, .56, .45, .43],
  lz:   [.2,  .14, .06, 0,   -.03,-.06,-.03],
  rx:   [-.4, -.48,-.52,-.57,-.58,-.52,-.47],
  ry:   [.34, .54, .64, .6,  .42, .04, -.04],
  rz:   [.1,  .08, .02, -.16,-.45,-.78,-.84],
  fx:   [.11, .11, .12, .13, .135,.14, .14],
  fy:   [.25, .22, .2,  .2,  .165,.125,.122],
  fz:   [.3,  .42, .55, .72, .8,  .83, .82],
  fp:   [-.1, -.3, -.55,-.85,-1.05,-1.2,-1.2],
  bx:   [-.1, -.11,-.12,-.13,-.06,.03, .05],
  by:   [.083,.1,  .16, .24, .17, .127,.123],
  bz:   [-.25,-.42,-.55,-.28,.12, .3,  .32],
  bp:   [.1,  .4,  .85, 1.1, .75, .3,  .25],
  by_:  [-.1, -.1, 0,   .3,  .9,  1.35,1.45],
  // The folded shoe lies on its outside.
  br:   [0,   0,   0,   .2,  .8,  1.2, 1.2],
  // 1 lays the folded knee out to the side
  out:  [0,   0,   0,   .35, .85, 1,   1],
})
// Up again, in seconds: the pace tips them over the shoe on the bag, a push of
// the hand and the shin does the rest. By .45 they are on their feet.
const WHEN=[0,.1,.22,.34,.45,.62,.8]
const rising=table(WHEN,{
  y:    [.092,.18, .34, .48, .57, .74, .85],
  z:    [-1.02,-.9,-.68,-.48,-.36,-.23,-.14],
  lean: [-.53,-.18,.24, .46, .5,  .32, .12],
  yaw:  [-.2, -.18,-.1, -.04,0,   0,   0],
  hip:  [-.1, -.1, -.06,-.03,0,   0,   0],
  roll: [.16, .13, .07, .03, .01, 0,   0],
  nod:  [.13, .1,  .16, .2,  .18, .08, .03],
  lx:   [.58, .56, .49, .4,  .36, .31, .29],
  ly:   [.522,.64, .8,  .8,  .72, .76, .82],
  lz:   [-1.05,-.78,-.34,-.06,.08,.07, .02],
  rx:   [-.47,-.45,-.41,-.37,-.34,-.31,-.29],
  ry:   [.075,.08, .2,  .44, .56, .7,  .78],
  rz:   [-1.86,-1.58,-1.1,-.6,-.24,-.06,.02],
  fx:   [.14, .14, .155,.17, .175,.175,.175],
  fy:   [.122,.13, .12, .083,.083,.083,.083],
  fz:   [-.353,-.34,-.25,-.165,-.155,-.15,-.15],
  fp:   [-1.2,-.85,-.3, 0,   0,   0,   0],
  bx:   [.05, .02, -.07,-.13,-.16,-.18,-.19],
  bz:   [-.7, -.76,-.82,-.8, -.76,-.66,-.46],
  bp:   [.25, .75, 1.1, 1,   .8,  .4,  0],
  br:   [1.2, .7,  .1,  0,   0,   0,   0],
  by_:  [1.45,1.1, .5,  .1,  -.05,-.1, -.12],
  out:  [1,   .85, .4,  .1,  0,   0,   0],
})
// Clear of the ground on tiptoe, or on the side of the shoe.
const toe=(p,r=0)=>.083*Math.cos(p)+.127*Math.sin(p)+.06*Math.max(0,p-.6)+.052*Math.sin(r)
const was={}

// s: the beat. left: metres to the middle of the bag. far: how many there were
// at the start. bag: there is an edge to stop them. pop: 0 to 1, back up.
export function slideAt({s=3,left=0,far=4.5,bag=true,pop=0},out={}) {
  for(const [name,at] of going)out[name]=at(Math.max(0,Math.min(3,s)))
  // The hips fall behind the rules bit by bit, so the body only ever slows
  // down. Called late they end up closer, with the knee folded further.
  const gone=Math.max(0,Math.min(1,1-left/Math.max(.3,far))),back=Math.max(.8,Math.min(1.02,.7+.11*far))
  const z=out.z=-back*gone**1.4
  out.give=0
  if(s>=2&&left>.04) {
    // The dirt is not a carpet.
    const rough=smooth(s,2,2.5)*smooth(left,.04,.6),a=Math.sin(31*left),b=Math.sin(47*left+1)
    out.y+=.006*a*rough;out.nod+=.035*b*rough;out.lean+=.018*b*rough
    out.ly+=.016*b*rough;out.lz+=.012*a*rough
  }
  // The shoe against the bag: the leg folds and the chest comes on over it.
  let shoe=z+out.fz
  const edge=left-EDGE-SOLE,over=shoe-edge
  if(bag&&over>0) {
    const give=out.give=smooth(over,0,.17)
    shoe=edge
    out.lean+=.34*give;out.lz+=.13*give;out.nod-=.02*give
  }
  out.fz=shoe
  for(const name of ['bz','lz','rz'])out[name]+=z
  for(const name of ['ly','ry'])out[name]+=out.y
  if(pop>0) {
    const t=.8*Math.min(1,pop),keep=1-smooth(t,0,.2)
    for(const [name] of rising)was[name]=out[name]
    was.by=out.by
    for(const [name,at] of rising)out[name]=at(t)+(was[name]-at(0))*keep
    // It comes along in a last short step.
    out.by=Math.max(.083,toe(Math.max(0,out.bp),out.br))+.05*Math.sin(Math.PI*smooth(t,.62,.8))
    out.by+=(was.by-out.by)*(1-smooth(t,0,.08))
  }
  return out
}
