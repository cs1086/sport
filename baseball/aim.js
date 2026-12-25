// Pointing at a pitch in a match. The ring follows the mouse, a finger or the
// arrow keys. A mark inside it pulls the ring along until the ball is there.
// Behind the plate the same hand moves the mitt, and nothing pulls that.
import {limitAim,lockRadius,MITT,offTarget} from './game.mjs?v=sport50';
const EDGE=1.43;
// A fingertip is coarser than a mouse on a zone two centimetres wide.
const FINGER=1.35;
// Once caught, the pitch stays caught while the hand trembles on the rim.
const HOLD=1.12;
// Zone halves a second under a held arrow key, about the same speed both
// ways on screen. A short press moves one step.
const SPEED=[3.7,2.65],STEP=.18,REPEAT=.1;
// A mouse parked further out than this is not aiming at the zone.
const AWAY=2;
const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1],KeyA:[-1,0],KeyD:[1,0],KeyW:[0,1],KeyS:[0,-1]};
const clamp=v=>Math.max(-EDGE,Math.min(EDGE,v));

export function createAim(zone,coarse){
  let hand=[0,0],mouse=null,moved=false,finger=null,locked=false,reach=coarse?FINGER:1;
  // Where the mitt was put up, and which side the hitter stands on. A pitch may
  // come a long way inside.
  let home=null,side='R';
  const keys=new Map();
  const edge=(v,i)=>home&&!i?limitAim(v,side,EDGE):clamp(v);
  const near=p=>p.every((v,i)=>Math.abs(v-edge(v,i))<=AWAY-EDGE);
  // Screen to plate, in halves of the strike zone.
  const at=(x,y)=>{
    const b=zone.getBoundingClientRect();
    return b.width?[(x-b.left)/b.width*2-1,1-(y-b.top)/b.height*2]:null;
  };
  const place=(x,y)=>{
    const p=at(x,y);
    if(p)hand=p.map(edge);
  };
  return {
    get locked(){return locked},
    get steering(){return keys.size>0},
    radius:(power,vision)=>lockRadius(power,vision)*reach,
    // The mouse rests where it is between pitches, wherever the camera goes.
    mouse(x,y){moved||=!home||mouse?.[0]!==x||mouse[1]!==y;mouse=[x,y];finger=null;reach=1},
    // On a button it presses, it does not aim. The arrow keys still may.
    leave(){if(mouse){mouse=null;if(!home)hand=[0,0]}},
    // Touch the mark to go straight there. A thumb that comes down beside the
    // zone drags the ring from where it is, and never covers the ball.
    touch(id,x,y){
      mouse=null;reach=FINGER;
      const p=at(x,y);
      if(!p)return;
      const direct=p.every(v=>Math.abs(v)<=1.35);
      if(direct)hand=p.map(edge);
      finger={id,x,y,direct};
    },
    drag(id,x,y){
      // A thumb that was resting on the screen before the zone came up.
      if(!finger){mouse=null;reach=FINGER;finger={id,x,y,direct:false}}
      if(finger.id!==id)return;
      if(finger.direct)place(x,y);
      else{
        const b=zone.getBoundingClientRect();
        if(b.width)hand=[hand[0]+(x-finger.x)/b.width*2.5,hand[1]-(y-finger.y)/b.height*2.5].map(edge);
      }
      finger.x=x;finger.y=y;
    },
    lift(id){if(finger?.id===id)finger=null},
    press(code){
      const way=arrows[code];
      if(!way||keys.has(code))return;
      mouse=null;
      keys.set(code,{way,age:0});
      hand=hand.map((v,i)=>edge(v+way[i]*STEP,i));
    },
    free(code){keys.delete(code)},
    glide(dt){
      for(const key of keys.values()){
        key.age+=dt;
        const run=Math.min(dt,key.age-REPEAT);
        // Slow down on the mark, or a held key would run straight past it.
        if(run>0)hand=hand.map((v,i)=>edge(v+key.way[i]*SPEED[i]*run*(locked?.3:1),i));
      }
    },
    // Every pitch starts from the middle, except under a resting mouse.
    centre(){hand=[0,0];home=null;moved=locked=false},
    // The mitt goes up where the sign was, and stays wherever it is left.
    raise(at,batHand){side=batHand;home=[...at];hand=[...at];moved=locked=false},
    // Without a sign nobody knew the spot before the pitcher let go. Whoever has
    // moved the mitt since keeps it there.
    settle(at){
      if(hand.every((v,i)=>v===home?.[i]))hand=[...at];
      home=[...at];
    },
    drop(){keys.clear();finger=null},
    forget(){hand=[0,0];mouse=finger=home=null;locked=false;keys.clear()},
    // `ball` is where the pitch looks like arriving, or null while there is
    // nothing to hit.
    update(ball,power,vision){
      const p=mouse&&at(...mouse);
      if(p)hand=moved||p.every(v=>Math.abs(v)<=AWAY)?p.map(clamp):[0,0];
      locked=!!ball&&offTarget(hand,ball)<=lockRadius(power,vision)*reach*(locked?HOLD:1);
      return locked?[...ball]:[...hand];
    },
    // A mouse a long way off is on its way to a button, not to the ball.
    cover(ball){
      const p=mouse&&moved&&at(...mouse);
      if(p&&near(p))hand=p.map(edge);
      locked=!!ball&&offTarget(hand,ball)<=MITT;
      return [...hand];
    },
  };
}
