// Solve in a right-handed mound frame, then reflect for a southpaw. Phase .72 is the first
// instant of free flight in live games, slow motion and stored replays.
export const PITCH_RELEASE=.72

// Cubic Hermite curves with shape-preserving tangents. At an actual reversal
// use a zero derivative. Else carry speed through the sample, in particular
// through release. Build tangents only once and reuse the per-player buffers.
function curve(rows){
  const count=rows[0].length-1
  const slopes=rows.map((r,i)=>r.map((value,j)=>{
    if(!i||i===rows.length-1||!j)return 0
    const a=rows[i-1],b=rows[i+1]
    const left=(value-a[j])/(r[0]-a[0]),right=(b[j]-value)/(b[0]-r[0])
    return left*right>0?2*left*right/(left+right):0
  }))
  return (out,t)=>{
    let i=0
    while(i<rows.length-2&&t>rows[i+1][0])i++
    const a=rows[i],b=rows[i+1],h=b[0]-a[0]
    const u=Math.min(1,Math.max(0,(t-a[0])/h)),v=1-u
    const mix=u*u*(3-2*u),l=h*u*v*v,r=-h*u*u*v
    for(let j=1;j<=count;j++){
      out[j-1]=a[j]+(b[j]-a[j])*mix+l*slopes[i][j]+r*slopes[i+1][j]
    }
  }
}

// Centre of pelvis, pelvis turn, chest turn, forward bend, side tilt.
// The belt leads the jersey. Brace on the front leg, then roll forward.
const trunk=curve([
  // p     x      y     z      hips  chest   lean   roll
  [0,    .004,  .916, .036,  -.59,  -.46,  .058,  .000],
  [.08, -.053,  .899, .018,  -.74,  -.60,  .049,  .014],
  [.21, -.122,  .919, .008, -1.19, -1.03, -.018,  .026],
  [.29, -.124,  .924, .052, -1.34, -1.28, -.042,  .045],
  [.38, -.117,  .868, .150, -1.31, -1.47, -.059,  .067],
  [.48, -.072,  .765, .345, -1.03, -1.51, -.045,  .112],
  [.57, -.009,  .665, .616,  -.51, -1.21,  .051,  .140],
  [.615, .013,  .655, .719,  -.11,  -.91,  .127,  .075],
  [.666, .032,  .696, .849,   .24,  -.39,  .267, -.081],
  [.72,  .068,  .766, .962,   .51,   .26,  .496, -.287],
  [.769, .104,  .773,1.026,   .72,   .81,  .757, -.305],
  [.84,  .119,  .756,1.076,   .94,  1.22,  .935, -.181],
  [.922, .105,  .785,1.096,  1.07,  1.36,  .965, -.050],
  [1,    .048,  .841,1.124,   .55,   .68,  .49,   .037]
])

// Shoulder-to-elbow and elbow-to-grip directions. The hand comes down
// out of the glove, trails a leading elbow and travels over the shoulder.
// Solving each segment by direction avoids an IK pole flip during layback.
const arm=curve([
  [0,   -.32,-.79, .51,   .71, .44, .56],
  [.14, -.42,-.74, .53,   .56, .62, .55],
  [.26, -.56,-.69, .45,   .34, .69, .64],
  [.319,-.58,-.72, .38,   .22, .51, .83],
  [.393,-.55,-.82,-.11,  -.14,-.27, .95],
  [.448,-.39,-.68,-.61,  -.47,-.82, .19],
  [.498,-.33,-.31,-.91,  -.56,-.34,-.75],
  [.542,-.38, .01,-.91,  -.47, .60,-.66],
  [.582,-.53, .16,-.83,  -.36, .90,-.22],
  [.623,-.75, .24,-.61,  -.40, .729,-.55],
  [.662,-.90, .37,-.22,  -.29, .39,-.87],
  [.681,-.89, .43, .14,  -.23, .54,-.81],
  [.695,-.79, .48, .38,  -.20, .88,-.43],
  [.709,-.64, .49, .59,  -.17, .93, .33],
  [.72, -.49, .42, .76,  -.14, .56, .82],
  [.74, -.20, .19, .96,   .19,-.25, .94],
  [.77,  .23,-.27, .921,  .51,-.80, .31],
  [.817, .48,-.69, .58,   .15,-.96,-.24],
  [.88,  .55,-.809,.19,  -.39,-.704,-.58],
  [.94,  .56,-.82, .01,  -.48,-.49,-.71],
  [1,    .46,-.87, .19,  -.51,-.61,-.59]
])

// Absolute mitt target, wrist yaw and roll. The hand tucks alongside the
// ribs as the trunk comes through, instead of swinging behind the back.
const mitt=curve([
  [0,   -.08,1.311,.343,  -.55, -.38],
  [.275,-.17,1.388,.342,  -.21,  .07],
  [.363,-.125,1.28,.511,  -.24,  .14],
  [.456,-.038,1.233,.963, -.79,  .43],
  [.555, .160,1.356,1.365,-1.14, .54],
  [.602, .235,1.34,1.373,-1.37,  .31],
  [.662, .312,1.24,1.24, -1.73, -.42],
  [.72,  .424,1.133,1.19,-2.04,-1.23],
  [.808, .558,1.021,1.03,-2.49,-1.81],
  [.909, .491,1.055,.945,-2.57,-1.66],
  [1,    .443,1.086,1.03,-2.34,-1.27]
])

// Ankle x, lift above sole, z, toe pitch, shoe heading and knee direction.
const stride=curve([
  [0,    .178, 0,   .201, 0,    -.29, -.36],
  [.078, .178, 0,   .201, 0,    -.29, -.36],
  [.154, .127,.111, .198,.353,  -.75, -.51],
  [.246, .026,.421, .166,.523, -1.08, -.76],
  [.294, .012,.465, .151,.554, -1.19, -.88],
  [.361, .044,.368, .271,.52,  -1.01, -.78],
  [.449, .157,.136, .649,.375,  -.68, -.54],
  [.521, .179,.049,1.074,.064,  -.34, -.26],
  [.573, .118, 0,  1.29, 0,    -.092,-.12],
  [.707, .118, 0,  1.29, 0,    -.092, .067],
  [1,    .118, 0,  1.29, 0,    -.092, .204]
])

// The pivot leg stays connected to the rubber during the drive. Flexing
// the knee and rotating around the lead hip carry it across after release.
const trail=curve([
  [0,    -.129,0,    -.082,0,    -1.17,-.85],
  [.392, -.129,0,    -.082,0,    -1.17,-.95],
  [.492, -.118,0,    -.061,.19,   -.98,-.85],
  [.566, -.086,0,    -.012,.641,  -.63,-.63],
  [.621, -.068,.006,  .063,1.034, -.35,-.29],
  [.668, -.059,.022,  .168,1.252, -.12,-.13],
  [.72,  -.068,.094,  .286,1.363,  .04, .01],
  [.779, -.102,.298,  .349,1.28,   .25, .15],
  [.854, -.238,.565,  .433, .88,   .63, .37],
  [.912, -.328,.527,  .684, .673,  .96, .46],
  [1,    -.367,0,    1.121, 0,    -.09,-.16]
])

export const ARM_SLOTS=Object.freeze({
  overhand:'上肩', threeQuarter:'四分之三', sidearm:'低肩側投', submarine:'下勾'
})
export const PITCHER_SHOULDER=.2113
export const handSign=hand=>hand==='L'?-1:1
export const isHand=hand=>hand==='L'||hand==='R'

// Changes in torso tilt, throwing plane, hip height and stride-side shift.
// A submariner lowers the centre of mass before arm acceleration and lifts
// out of the bend as the arm sweeps across the front knee.
const slots={
  threeQuarter:[.218,.49,.014,.014,.024],
  sidearm:[.527,1.137,.052,.044,.049],
  submarine:[1.014,2.063,.148,.080,.183]
}
const slotWeight=curve([
  // phase, chest, arm path, lower half, glove
  [0,0,0,0,0],[.272,0,0,0,0],[.405,.092,0,.08,.062],
  [.479,.166,.053,.253,.14],[.558,.326,.55,.46,.38],
  [.627,.677,.765,.724,.74],[.69,.981,.972,.97,.963],
  [.72,1,1,1,1],[.763,.868,.939,.92,.94],
  [.834,.458,.533,.574,.627],[.927,.107,.173,.14,.22],[1,0,0,0,0]
])
function varySlot(pose,t,profile){
  const {torso,arm,glove,weights}=pose
  const [tilt,plane,sink,shift,bend]=profile
  slotWeight(weights,t)
  torso[0]-=shift*weights[2]
  torso[1]-=sink*weights[2]
  torso[5]+=bend*weights[0]
  torso[6]+=tilt*weights[0]
  const r=plane*weights[1],c=Math.cos(r),s=Math.sin(r)
  pose.plane=r
  for(const i of [0,3]){
    const x=arm[i],y=arm[i+1]
    arm[i]=x*c-y*s
    arm[i+1]=x*s+y*c
  }
  glove[0]-=.208*tilt*weights[3]
  glove[1]+=(.036*tilt-sink)*weights[3]
  glove[2]-=.046*tilt*weights[3]
  glove[4]+=tilt*weights[3]
}

export function createDelivery(){
  const pose={
    weights:new Float64Array(4),torso:new Float64Array(7),arm:new Float64Array(6),glove:new Float64Array(5),
    front:new Float64Array(6),back:new Float64Array(6)
  }
  return (phase,quick,slot='overhand')=>{
    // Compress the set and lift on a slide step. The final arm action
    // and release stay at the same physical speed as a full windup.
    const u=Math.min(1,phase/.37)
    const t=phase+(quick?Math.max(0,PITCH_RELEASE-phase)*(.19/.7)*u*u*(3-2*u):0)
    trunk(pose.torso,t)
    arm(pose.arm,t)
    mitt(pose.glove,t)
    stride(pose.front,t)
    trail(pose.back,t)
    if(quick){
      pose.front[1]*=.32
      pose.front[3]*=.56
      pose.front[2]+=.09*Math.sin(Math.min(1,t/.573)*Math.PI)**2
    }
    pose.plane=0
    if(Object.hasOwn(slots,slot))varySlot(pose,t,slots[slot])
    pose.phase=t
    return pose
  }
}

// The host has no rendering library. Evaluate the release pose once per
// slot with the same YXZ rotation and two fixed-length links as the rig.
function releaseAtSlot(slot){
  const {arm,torso}=createDelivery()(PITCH_RELEASE,false,slot)
  const [x,y,z,,yaw,lean,roll]=torso
  const side=-PITCHER_SHOULDER*Math.cos(roll)-.49*Math.sin(roll)
  const up=-PITCHER_SHOULDER*Math.sin(roll)+.49*Math.cos(roll)
  const forward=up*Math.sin(lean)
  const elbow=.326/Math.hypot(arm[0],arm[1],arm[2])
  const wrist=.326/Math.hypot(arm[3],arm[4],arm[5])
  return Object.freeze({
    x:x+side*Math.cos(yaw)+forward*Math.sin(yaw)+arm[0]*elbow+arm[3]*wrist,
    height:y+up*Math.cos(lean)+arm[1]*elbow+arm[4]*wrist,
    extension:z+forward*Math.cos(yaw)-side*Math.sin(yaw)+arm[2]*elbow+arm[5]*wrist
  })
}
const releases=Object.fromEntries(Object.keys(ARM_SLOTS).map(slot=>[slot,releaseAtSlot(slot)]))
export function releaseFor(slot){
  return Object.hasOwn(releases,slot)?releases[slot]:releases.overhand
}
