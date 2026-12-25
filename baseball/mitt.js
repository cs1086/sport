// The view over the plate leaves the catcher out of the picture. Whoever plays
// them sees only the mitt from behind, in the middle of the ring that says how
// far it reaches.
import * as T from 'three';
import {catchersMitt,forearm} from './leather.js?v=sport49';
import {leather} from './players.js?v=sport49';

const DEPTH=1.02;                // metres behind the front of the plate
const HAND=30;                   // how fast the hand goes after the ring
const STOCK=['#b96932','#743918','#d98b4f','#f8b867'];
const away=new T.Vector3(),spot=new T.Vector3();
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=x=>{const u=clamp(x);return u*u*(3-2*u)};

// What this player catches with. The club's mitt has the club's patch on the
// strap. Leather from the shop keeps its own colours and its print.
function gloveOf(model,club,themes){
  const {bought,uniform,groups}=model.avatar||{},own=bought?.gloves,worn=groups?.get('mitt');
  const theme=own?themes?.[own.theme]:uniform?.gloves?.theme,[hide,dark,light,lace,accent]=theme?.c||STOCK;
  // A cat's paw or a heart goes on as it is, with the pocket to the mound.
  if(own&&worn&&!['mitt','catcher','first'].includes(own.tpl)){
    const copy=worn.clone(true);
    copy.position.set(0,-.035,0);
    copy.rotation.set(0,Math.PI,0);
    copy.traverse(o=>{o.castShadow=false});
    return copy;
  }
  let print=null;
  if(own&&(theme?.pattern||theme?.finish))worn?.traverse(o=>{if(o.name.endsWith(':main'))print=o.material});
  // Oiled leather is brighter where it is worn, not greyer.
  const rubbed=own?light:'#'+new T.Color(hide).multiplyScalar(1.4).getHexString();
  return catchersMitt({colors:[hide,dark,rubbed,lace,own?accent===hide?lace:accent:club.main],leather,print});
}

export function createMitt(scene){
  const root=new T.Group(),hand=new T.Group();
  root.visible=false;
  root.add(hand);
  scene.add(root);
  let worn=null,shown=false,lean=0;
  function wear(model,club,themes){
    const wearing=model.avatar||model;
    if(wearing===worn)return;
    worn=wearing;
    for(const old of hand.userData.cut||[])old.geometry.dispose();
    hand.clear();
    const glove=gloveOf(model,club,themes),arm=forearm(club);
    hand.add(glove,arm);
    hand.userData.cut=[...glove.userData.cut||[],arm];
  }
  return {
    // Before every picture. It is out of sight unless somebody draws it.
    next(){shown=root.visible;root.visible=false},
    // `x`, `y`: where the ring is on the screen, from -1 to 1. `held`: the same
    // place in zone units. `since`: seconds since the ball went in, if it did.
    draw({model,club,themes},camera,x,y,held,since,dt){
      wear(model,club,themes);
      away.set(x,y,.5).unproject(camera).sub(camera.position);
      spot.copy(camera.position).addScaledVector(away,(DEPTH-camera.position.z)/away.z);
      const from=root.position.x;
      if(!shown)root.position.copy(spot);
      else root.position.lerp(spot,1-Math.exp(-dt*HAND));
      // A quick reach to one side leaves the arm a little behind.
      const pull=shown&&dt>0?clamp((root.position.x-from)/dt*.11,-.3,.3):0;
      lean=shown?lean+(pull-lean)*(1-Math.exp(-dt*12)):0;
      root.visible=true;
      // Fingers down for a low one, and the wrist turns with the arm.
      const across=-.30*held[0],low=Math.max(0,-.16-.42*held[1]);
      hand.rotation.set(.162-.27*low,-.133-across,-.356-across*.42-lean);
      // The ball takes it back a little way, and the pocket closes on it.
      const give=since==null?0:ease(since/.035)*(1-ease((since-.05)/.34));
      hand.position.set(0,-.018*give,.085*give);
      hand.scale.set(1-.07*give,1+.02*give,1+.12*give);
    },
  };
}
