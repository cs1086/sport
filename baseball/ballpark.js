import * as T from 'three';
import {PITCH_RELEASE,handSign} from './delivery.mjs?v=sport52';
import {makeCrew,strikeoutCloseup} from './officials.js?v=sport52';
import {CLUBS,jerseyFor} from './career.mjs?v=sport52';
import {drawBar,shiftBar} from './meter.js?v=sport52';
import {isVenue,onClay,setCurrentVenue,VENUE_KEY} from './venues.mjs?v=sport52';
import {stayInside} from './physics.mjs?v=sport52';
import {matchBall,seamMotion,celebration,fieldParticles,frameFoul} from './baseball.js?v=sport52';
import {createBroadcast} from './broadcast.js?v=sport52';
import {createInset} from './inset.js?v=sport52';
import {createBudget,createChase,createRunnerView,touches,VIEW_KEY} from './runner-view.js?v=sport52';
import {createLights} from './lighting.js?v=sport52';
import {createGrounds} from './grounds.js?v=sport52';
import {BATTER_DEPTH,battingLoad,clubKit,evasivePose,stealPlant,makePlayer,dropAt,SETTLED,loadPlayerMaps,playerLook,setAnisotropy,swingBeaten,swingContact,swingFinish,swingPhase,swingSettle,THROW_RELEASE} from './players.js?v=sport52';
import {OUT,progressAt,throwClock,throwStage} from './footwork.js?v=sport52';
import {createCast,entrancePose} from './walkup.js?v=sport52';
import {createClubhouse} from './clubhouse.js?v=sport52';
import {createMover} from './stride.js?v=sport52';
import {diveAge,diveAt,diveLead,downClock,GETUP,LAND,SHOWN,travelled,UPRIGHT} from './dive.js?v=sport52';
import {arrival,meeting} from './glovework.js?v=sport52';
import {createMitt} from './mitt.js?v=sport52';
import {AWAY,LOW,lowered} from './scoop.js?v=sport52';
import {createLane} from './basepath.js?v=sport52';
import {newLead,takeLead} from './leadoff.js?v=sport52';
import {FINALE, finale, homerScene, inFinale, inHomer, inRun, runScene, waiting} from './celebrate.js?v=sport52';
import {strollAt,tumble,walkOff} from './swagger.js?v=sport52';
import {createCutin,inTheWay,markOf,runOut,shotOf,turnWith} from './cutin.js?v=sport52';
import {AIR,airborne,catchAt,dodgeAt,leapAt,tagAt} from './outs.js?v=sport52';
import {activeEntrance, bag, FIELD_SPEED, fieldHeight, fieldRuling, liveBallAt, MITT, offTarget, pitchFlight, deflectedPitch, RELEASE_DISTANCE, seeming, SWING_POINT} from './game.mjs?v=sport52';

const $=s=>document.querySelector(s);
const vec=(...args)=>new T.Vector3(...args);
const white=0xfffef0;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const dom=document.getElementById('scene');
const camera=new T.PerspectiveCamera(45,1,.08,900);
const scene=new T.Scene();
const portrait=new T.Scene();
const faceCam=new T.OrthographicCamera(-1,1,1,-1,.1,10);
const look=vec(),goal=vec(),center=vec(),spot=vec(),heading=vec();
// Fielders' eyes follow the ball; between plays they watch the plate.
const gaze=vec(0,1,0),plate=vec(0,1,0),eyes=vec();
let width,height,renderer,cardRenderer,park,defaultPositions,portraitModel;
const portraits=new Map();
let game,localId,selected='SS',side=1,lastPaint=0,prevSwing=0,lastMode='',view=0;
let fieldYaw=0,fieldPitch=0,fieldSpin=0,about=false;
const models=new Map(),dots=[];
// The avatar outfit of everyone at the controls. Teammates and opponents run
// by the computer keep the club models.
const arrived=()=>{refreshCard();rehearse()};
const cast=createCast(scene,arrived),studio=createCast(portrait);
let wardrobe=null,mine=null,others=new Map(),stageCue=null;
// Drawing the lobby card takes most of a second on a phone the first time.
// Skip it while a match is about to start, and catch up back in the lobby.
let leaving=false,cardDue=false;
const refreshCard=()=>{if(renderer&&!game&&!leaving)updateCard();else cardDue=true};
export function leaveLobby(value){
  leaving=value;
  if(!value&&cardDue)refreshCard();
}
const order=pos=>Object.keys(defaultPositions).indexOf(pos)+1;
const OUTER=new Set(['LF','CF','RF']);
const lookOf=id=>id===localId||localId===undefined?mine:others.get(id);
export function dressPlayers({module,me,guests}){
  if(module&&!wardrobe){
    wardrobe=module;cast.use(module);studio.use(module);
    // The cloth shares the rim light the lighting rig sets for the clubs.
    module.stage.rim.value=playerLook.rimColor.value;
  }
  if(me!==undefined)mine=me;
  if(guests)others=guests;
  refreshCard();
  if(module)setTimeout(rehearse,900);
}
// The computer's players and the umpires, once their shared model has loaded.
export const dressClubs=kit=>clubhouse.open(kit);
// Draw the backstop and the avatar once behind the lobby. The first walk-up
// then starts without stalling on shaders and crowd textures.
let rehearsed=false,dressed=null;
function rehearse(){
  if(rehearsed||game||reel||!renderer||!width||!mine?.look||!cast.fits(mine.look))return;
  rehearsed=true;
  const star=cast.find('me',order(selected),mine.look,side,mine.number||order(selected),mine.name);
  camera.clearViewOffset();
  for(const [x,z,tx,tz] of [[-2.1,-1.3,-4.6,2.4],[-3.4,1.2,-6,.4]]){
    camera.position.set(x,1.1,z);look.set(tx,1,tz);camera.fov=42;
    camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    star.root.visible=true;star.root.scale.setScalar(1);star.root.position.set(tx,0,tz);
    star.phase=null;
    star.avatar.update(performance.now()/1000,1/60,{height:height*renderer.getPixelRatio()});
    lights.follow(camera,'entrance',look);
    broadcast(scene,camera,'entrance',quality==='high');
  }
  lastMode='';placeLobby();
  draw(performance.now(),true);
}
function starFor(p,team,number){
  const wear=wardrobe&&!p.bot&&lookOf(p.id);
  if(!wear?.look||!cast.fits(wear.look))return null;
  const star=cast.find(p.id===localId?'me':p.id,order(p.pos),wear.look,team,number||order(p.pos),p.name);
  // What the player bought and has on, for screen tests.
  if(p.id===localId&&dressed!==star.outfit){dressed=star.outfit;dom.dataset.wearing=star.avatar.items.map(i=>i.id).join(' ')||'uniform'}
  return star;
}
let umpires;
let batMode=false;
const angle=new T.Vector3();
const release=vec(0,1.727,-RELEASE_DISTANCE),heldPoint=vec();
const throwOffset=vec(),receivePoint=vec(),glovePoint=vec(),pickupPoint=vec();
let covering=false;
function ease(x){
  const u=clamp(x,0,1);
  return u*u*(3-2*u);
}
let phaseStart=0, shownTime=0, pendingSwing=false;
const target=$('#target');
// Where the pitch looks like coming over the plate just now. In practice nothing
// is hidden, and whoever catches it has called it.
export const pitchMark=g=>g.autoAim&&!ring?seeming(g.pitch,shownTime):g.pitch.aim;
// How far into the phase the picture is.
export const pictureTime=()=>shownTime;
let tracked=null;
// `fn` runs with every picture of a pitch, once its mark has moved.
export function trackPitch(fn){tracked=fn}

// Sample the umpire's trajectory at display refresh rate, up to two ticks
// ahead during network stalls. Never rewind within the same play.
// `filmed` states come from a recording, with a clock of their own.
function presentBall(now,game,filmed=!!reel){
  const path=game.ballPath;
  const elapsed=filmed?game.elapsed:shownTime=Math.max(shownTime,game.elapsed,Math.min(game.elapsed+.067,(now-phaseStart)/1000));
  const time=game.time+elapsed-game.elapsed;
  if(!filmed)drawBar(game,elapsed,now);
  if(game.phase==='result'&&game.pitch?.bodyHit)
    return {...game,elapsed,time,ball:deflectedPitch(game.pitch,elapsed)};
  if(game.phase==='result'&&game.pitch?.loose)
    return {...game,elapsed,time,ball:liveBallAt(game.pitch.loose,elapsed)};
  if(!path&&!game.carryBase&&game.phase!=='pitch')return {...game,elapsed,time};
  if(path){
    // The ruling starts a fresh HUD clock, not a second flight from home.
    const ballTime=path.homeRun?Math.min(path.homeRun.seats,path.homeRun.wall+elapsed):path.kind!=='foul'?elapsed:game.phase==='result'?
      path.duration+elapsed:Math.min(elapsed,path.duration);
    const ball=liveBallAt(path,ballTime,orientSeams);
    const rolling=path.kind==='wild'||elapsed>=path.duration&&(path.kind==='ground'||path.kind==='fly');
    return {...game,time,elapsed,ballTime,ball,landing:rolling?ball:game.landing};
  }
  if(game.carryBase){
    // Predict only a committed run to a bag. Manual movement stays with
    // the server, which also decides when the foot records the out.
    const b=game.ball,end=bag(game.carryBase);
    const dx=end.x-b.x,dy=end.y-b.y;
    const lead=clamp(elapsed-game.elapsed,0,.067)*FIELD_SPEED;
    const u=Math.min(1,lead/Math.max(.001,Math.hypot(dx,dy)));
    return {...game,elapsed,time,ball:{...b,x:b.x+dx*u,y:b.y+dy*u}};
  }
  const pending=filmed?null:pendingSwing;
  const contact=game.swung||pending||game.bunting||game.pitch.withdraw;
  const {where,progress,ball}=pitchFlight(game.pitch,contact?Math.min(elapsed,game.duration):elapsed);
  // Only the physical ball travels. The hollow mark shows where to aim.
  if(!filmed){
    const [x,y]=pitchMark(game);
    target.style.left=(1+x)*50+'%';
    target.style.top=(1-y)*50+'%';
    // Auto-aim has to be reached in a match, so the mark is there from the
    // release. Practice keeps its later cue.
    target.style.opacity=clamp(game.autoAim?.4+progress*12:(progress-.36)*6,0,1)*clamp((1-progress)*5,0,1);
    tracked?.();
  }
  return {...game,time,elapsed,ball,swung:game.swung||!!pending,swingAim:game.swingAim||pending,pitch:{...game.pitch,where,progress}};
}
// Where the catcher holds the mitt, in the units of the zone. It closes on a
// ball that comes within its reach. A computer's is on its way to the ball.
let ring=null,box=null;
export function holdMitt(aim){ring=aim}
function mittOf(g,held=g.mitt){
  const {aim,progress}=g.pitch;
  if(!held)return aim;
  const near=g.phase!=='pitch'?!g.mitt:offTarget(held,aim)<=MITT&&ease((progress-.7)/.28);
  return held.map((v,i)=>v+(aim[i]-v)*near);
}
function showMitt(g,model,club,dt){
  const live=g.winding||g.phase==='pitch',since=g.phase==='result'&&g.pitch&&g.pitchReview?.atPlate?g.elapsed:null;
  if(!ring||!box||lastMode!=='plate'||!live&&(since==null||since>.62))return;
  const held=g.pitch?mittOf(g,ring):ring;
  mitt.draw({model,club:clubKit(club),themes:wardrobe?.themes},camera,(box.x+held[0]*box.half)/width*2-1,1-(box.y-held[1]*box.half*1.4)/height*2,held,g.mitt||g.pitch?.bodyHit?null:since,dt);
}
// Animate a local swing on input. The host still judges contact and timing.
export function beginSwing(aim){
  if(game?.phase!=='pitch'||game.swung||pendingSwing)return false;
  prevSwing=performance.now();
  pendingSwing=aim;
  return true;
}
function pitchPosition(position,b){
  // Simulation and rig share the release pose. The ball and every trail
  // sample follow exactly the same world-space path from the fingertips.
  position.set(b.x,b.z,-b.y);
}
function fieldPosition(position,b,path,elapsed){
  position.set(b.x,b.z,-b.y);
  if(!path?.windup)return;
  // Blend the last wrist offset out over the flight, even for the trail.
  // The ball reaches the same point and at the same instant as the umpire.
  const remaining=clamp((path.duration-elapsed)/(path.duration-path.windup),0,1);
  position.addScaledVector(throwOffset,remaining*remaining);
  if(covering){
    const catchTime=Math.min(.092,(path.duration-path.windup)*.2);
    position.lerp(receivePoint,1-ease((path.duration-elapsed)/catchTime));
  }
}

const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const directions={right:[1,0],up:[0,1]};

const effects=celebration(scene),particles=fieldParticles(scene),mitt=createMitt(scene);
const storage=(key,fallback)=>{try{return localStorage.getItem(key)||fallback}catch{return fallback}};
const storedVenue=storage(VENUE_KEY,'harbor');
// The player's own choice. A friend's room may put up the other park.
export let stadium=isVenue(storedVenue)?storedVenue:'harbor';
setCurrentVenue(stadium);
export let timeOfDay=['day','sunset','night'].find(x=>x===storage('maogeTime','day'))||'day';
const defaultQuality=matchMedia('(pointer:coarse)').matches?'lite':'high';
export let quality=storage('maogeQuality',defaultQuality)==='lite'?'lite':'high';
let lights,broadcast,inset;
const coarse=matchMedia('(pointer:coarse)').matches;
// Pixel budget for high quality. Desktop starts Retina-sharp; if play keeps
// missing 60 Hz frames on this GPU it steps down, never below the old budget.
const floorBudget=2.45e6;
let budget=coarse?2.2e6:4.2e6,paced=0,late=0;
function applyRatio(){
  // Lite keeps the old phone budget.
  const ratio=quality==='high'
    ?Math.min(devicePixelRatio,coarse?1.85:2,Math.sqrt(budget/(width*height)))
    :Math.min(devicePixelRatio,1.25,1280/width,Math.sqrt(1152000/(width*height)));
  if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);
}
function pace(ms){
  // The runner's window gives way first. The sharpness of the main picture is
  // not judged by frames that had to draw both.
  spare.frame(ms,!!shownRunner);
  if(shownRunner){paced=late=0;return}
  // Tab switches and stalls longer than a quarter second are not GPU load.
  if(quality!=='high'||budget<=floorBudget||ms>250)return;
  paced++;if(ms>20)late++;
  if(paced<120)return;
  if(late>15){budget=Math.max(floorBudget,budget*.75);resize();}
  paced=late=0;
}
export function setVisuals(time,level){
  const refresh=quality!==level;
  quality=level;timeOfDay=time;
  try{
    localStorage.setItem('maogeTime',time);
    localStorage.setItem('maogeQuality',level);
  }catch{}
  if(!lights)return;
  lights.setTime(park.indoors?'dome':time);
  if(refresh){
    lights.setQuality(level==='high');
    resize();
  }
  draw(performance.now(),true);
}
// Put up a park. Raising one keeps the page busy for a moment. A guest sees
// the host's park without losing the park they picked themselves.
export function setVenue(id,guest=false){
  const next=isVenue(id)?id:'harbor';
  if(!guest){
    stadium=next;
    try{localStorage.setItem(VENUE_KEY,next)}catch{}
  }
  if(!park?.show(next))return false;
  lights.setTime(park.indoors?'dome':timeOfDay);
  if(!game)placeLobby();
  draw(performance.now(),true);
  return true;
}
function hoop(color,inner,outer){
  const mesh=new T.Mesh(new T.RingGeometry(inner,outer,56),new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  mesh.rotation.x=-Math.PI/2;scene.add(mesh);return mesh;
}
const RING=0xffca53,meRing=hoop(RING,.67,.715),drop=hoop(0xff7629,1.43,1.60),edge=hoop(white,1.60,1.65);
const ball=matchBall();
const orientSeams=seamMotion(ball.quaternion);
const shadow=new T.Mesh(new T.CircleGeometry(.27,20),new T.MeshBasicMaterial({color:0x102d13,transparent:true,opacity:.5}));
shadow.rotation.x=-Math.PI/2;
scene.add(ball,shadow);
for(let i=0;i<5;i++){
  const m=new T.Mesh(new T.SphereGeometry(.046,8,6),new T.MeshBasicMaterial({color:0xffecb9,transparent:true,depthWrite:false,opacity:.35-i*.062}));
  scene.add(m);dots.push(m);
}
const clubhouse=createClubhouse(scene);
let fittings=0;
function teamPerson(team,pos) {
  const key=team+pos;
  if(!models.has(key)){
    const n=Object.keys(defaultPositions).indexOf(pos)+1;
    const player=makePlayer(team,n);
    player.root.visible=false;
    models.set(key,player);
    scene.add(player.root);
  }
  const model=models.get(key);
  // Two fittings a frame at most, so nobody notices the change of kit.
  if(!model.avatar&&fittings>0&&clubhouse.suit(model,team,order(pos))){
    fittings--;
    // How many of the computer's players wear the realistic model, for tests.
    dom.dataset.squad=[...models.values()].filter(m=>m.avatar).length;
  }
  return model;
}
// The studio shows the player's own avatar once the wardrobe has loaded.
function sitter(team,pos,number,name){
  if(wardrobe&&mine?.look&&cast.fits(mine.look)){
    studio.hide();
    const star=studio.find('me',order(pos),mine.look,team,number||mine.number||order(pos),name||mine.name);
    star.root.visible=true;
    return star;
  }
  const key=team+pos;
  if(!portraits.has(key))portraits.set(key,makePlayer(team,order(pos)));
  return portraits.get(key);
}
// Hang the cloth and settle the arms before a still.
function sit(model,...pose){
  model.update(...pose);
  if(!model.avatar)return;
  model.avatar.guard(model.guarded);model.avatar.helmet(model.helmet.visible);
  model.avatar.mood('still');model.avatar.glow(.34);
  for(let i=0;i<24;i++)model.avatar.update(5+i/60,1/60,{height:460});
  studio.settle();
}
// The career preview borrows this renderer. Never reveal its canvas until a
// complete lobby frame for the latest position and outfit has replaced it.
let personal=false,profileLoaded=false,cardRequest=0,cardTimeout;
function cardState(state){
  const box=$('#portrait'),status=box.querySelector('[role=status]');
  if(state==='loading'&&cardTimeout)return;
  clearTimeout(cardTimeout);
  box.dataset.sitter=state;
  status.hidden=state==='avatar'||state==='club';
  status.textContent=state==='error'?'球員資料載入失敗':'球員資料載入中…';
  const retry=box.querySelector('button');
  retry.hidden=state!=='error';
  cardTimeout=state==='loading'?setTimeout(()=>{retry.hidden=false},30000):null;
}
export function watchPortrait(enabled){
  personal=enabled;
  $('#portrait button').onclick=()=>location.reload();
  cardState('loading');
}
export function portraitFailed(){cardState('error')}
export function profileReady(){profileLoaded=true;refreshCard()}
function updateCard(){
  if(!cardRenderer||personal&&(!profileLoaded||!wardrobe||!mine?.look))return;
  cardDue=false;
  const request=++cardRequest;
  drawCard(request).catch(()=>{if(request===cardRequest)portraitFailed()});
}
async function drawCard(request){
  const box=$('#portrait');
  if(box.dataset.sitter!=='error')cardState('loading');
  if(personal){
    await wardrobe.prepare(mine.look);
    if(request!==cardRequest)return;
    if(!wardrobe.isReady(mine.look))throw Error('Avatar unavailable');
  }
  if(portraitModel)portrait.remove(portraitModel.root);
  portraitModel=sitter(side,selected);
  portrait.add(portraitModel.root);
  sit(portraitModel,'portrait',0,0);
  if(personal){
    // Creating the outfit starts its print jobs, even on cached bodies.
    await Promise.all([wardrobe.printed(),portraitModel.avatar.coming]);
    if(request!==cardRequest)return;
  }
  const w=box.clientWidth,h=box.clientHeight;
  if(!w||!h){cardDue=true;return}
  cardRenderer.setSize(w,h,false);
  const span=.344*Math.max(1,.79*h/w);
  Object.assign(faceCam,{left:-span*w/h,right:span*w/h,top:span,bottom:-span});
  faceCam.position.set(-.92,1.62,4);
  faceCam.lookAt(0,1.537,0);
  faceCam.updateProjectionMatrix();
  cardRenderer.render(portrait,faceCam);
  cardState(personal?'avatar':'club');
}
const pendingPortraits=new WeakMap();
export function careerPortrait(target,team,pos,number,name,stance){
  if(!cardRenderer||!target)return;
  pendingPortraits.delete(target);
  const current=portraitModel;
  if(current)portrait.remove(current.root);
  const player=sitter(team,pos,number,name);
  portrait.add(player.root);
  if(!player.avatar)player.uniformFor(number,name);
  if(stance){
    sit(player,'swing',.16,.112,true,0,0,[0,0],{reset:true,stance});
    cardRenderer.setSize(target.width,target.height,false);
    Object.assign(faceCam,{left:-.995,right:.995,top:1.23,bottom:-1.23});
    faceCam.position.set(3.3,1.54,1.97);
    faceCam.lookAt(.04,1.12,.03);
  }else{
    sit(player,'portrait',0,0);
    cardRenderer.setSize(220,212,false);
    Object.assign(faceCam,{left:-.4,right:.4,top:.39,bottom:-.39});
    faceCam.position.set(-2.25,1.65,4);
    faceCam.lookAt(0,1.5,0);
  }
  faceCam.updateProjectionMatrix();
  cardRenderer.render(portrait,faceCam);
  const ctx=target.getContext('2d');
  ctx.clearRect(0,0,target.width,target.height);
  ctx.drawImage(cardRenderer.domElement,0,0,target.width,target.height);
  portrait.remove(player.root);
  if(!player.avatar)player.uniformFor();
  updateCard();
  // A career canvas is a still, unlike the continuously rendered field.
  // When a reserve face sheet or the player's own face arrives, refresh only
  // its latest request.
  const material=player.face.material;
  const ready=player.avatar?player.avatar.coming?.then(()=>!!player.avatar.head):!material.map&&material.userData.ready;
  if(ready){
    const ticket={};
    pendingPortraits.set(target,ticket);
    return ready.then(loaded=>{
      if(pendingPortraits.get(target)!==ticket)return;
      pendingPortraits.delete(target);
      if(loaded)careerPortrait(target,team,pos,number,name,stance);
    });
  }
}
function resize(){
  // Turning a phone leaves the tags of the old layout outside the new one, and
  // the window counts them in its own size. The canvas is always as shown.
  width=dom.clientWidth;height=dom.clientHeight;
  applyRatio();renderer.setSize(width,height,false);
  camera.aspect=width/height;
  camera.updateProjectionMatrix();
  // Results hold their camera. Reframe on rotation even if a ruling or
  // replay is paused, otherwise the old lens stretches into the new canvas.
  if(!game&&!reel){updateCard();placeLobby()}
  else lastMode='';
  draw(reel?reel.g.time*1000:performance.now(),true);
}
function project(x,z,y) {
  angle.set(x,z,-y).project(camera);
  return [(angle.x+1)*width/2,(1-angle.y)*height/2,angle.z>1||angle.z< -1];
}
const fieldButtons=[...document.querySelectorAll('[data-throw-at]')];
const ballEdge=$('#ballEdge');
function locatePlay(g,me){
  const throwing=g.phase==='held'&&g.holder===localId||g.throwMeter&&g.throwMeter.pressed==null;
  for(const el of fieldButtons){
    if(!throwing){if(!el.hidden)el.hidden=true;continue}
    const b=bag(+el.dataset.throwAt);
    const [x,y,behind]=project(b.x,1.95,b.y);
    // Leave the scoreboard, radar, thumbstick and the lower controls clear.
    const top=width<650?Math.min(238,height*.42):height<=580?114:156;
    const side=width<650?54:92;
    const crowded=x<Math.min(245,width*.44)&&y<top+94 || x>width-Math.min(224,width*.36)&&y<top+102;
    const hide=behind||x<side||x>width-side||y<top||y>height-(height<581?107:153)||crowded||
      Math.hypot(me.x-b.x,me.y-b.y)<2.8;
    if(el.hidden!==hide)el.hidden=hide;
    if(!el.hidden)el.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%,-100%)';
  }
  if(!inPlay(g)||batMode||g.holder||!ball.visible){
    if(!ballEdge.hidden)ballEdge.hidden=true;
    return;
  }
  const [x,y,behind]=project(ball.position.x,ball.position.y,-ball.position.z);
  const dx=(x-width/2)*(behind?-1:1),dy=(y-height/2)*(behind?-1:1);
  const inside=!behind&&x>=8&&x<=width-8&&y>=8&&y<=height-8;
  if(inside!==ballEdge.hidden)ballEdge.hidden=inside;
  if(inside)return;
  const top=height<480?72:width<650?Math.min(242,height*.42):91;
  const bottom=height-(height<480?90:142);
  const tx=width/2-32,ty=Math.max(15,dy>0?bottom-height/2:height/2-top);
  const k=Math.min(tx/(Math.abs(dx)||.001),ty/(Math.abs(dy)||.001));
  let px=width/2+k*dx,py=height/2+k*dy;
  if(px<211||px>width-185)py=Math.max(py,Math.min(height*.45,width<650?261:304));
  if(width<650&&height<480)py=clamp(py,145,height-96);
  ballEdge.style.transform='translate3d('+Math.round(px)+'px,'+Math.round(py)+'px,0) rotate('+Math.atan2(dy,dx)+'rad)';
}
function placeLobby(){
  if(!width||game)return;
  const panel=$('#chooser').getBoundingClientRect();
  const mobile=matchMedia('(max-width: 940px) and (orientation:portrait)').matches;
  const availableW=mobile?width:panel.left;
  const availableH=mobile?panel.top:height;
  const short=mobile&&height<735;
  const {eye,at,zoom=1}=park?.lobby||{eye:[0,54,53],at:[0,0,-39]};
  const f=Math.min((availableW-60)*1.38,availableH*(short?1.18:1.26))*(mobile?1:zoom);
  camera.position.set(...eye);
  camera.lookAt(...at);
  camera.fov=2*Math.atan(height/2/f)*180/Math.PI;
  camera.setViewOffset(width,height,(width-availableW)/2, (height-availableH)/2 - availableH*(short?.098:mobile?.071:.032), width,height);
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  // On a phone the name of the park sits right above the card.
  $('#location').style.setProperty('--card',Math.round(panel.top)+'px');
  for(const [pos,[x,y]] of Object.entries(defaultPositions)){
    const el=$('#seat-'+pos);
    if(!el)continue;
    const [px,py]=project(x,2.3,y);
    const shift=pos==='3B'?-15:pos==='1B'?15:0;
    el.style.left=px+shift+'px';
    el.style.top=py-(mobile?4:8)+'px';
  }
}
export function choose(team,pos){
  const changed=side!==team||selected!==pos;
  selected=pos;side=team;
  if(!renderer)return;
  if(changed||cardDue&&!game||!portraitModel?.avatar&&portraitModel!==portraits.get(side+selected))updateCard();
  placeLobby();draw(performance.now(),true);
}
export function switchCamera(){
  view=(view+1)%2;
  if(view===0){fieldYaw=0;fieldPitch=0;}
  lastMode='';
  return view;
}
export function rotateFieldCamera(dYaw,dPitch=0){
  fieldYaw+=dYaw;
  fieldPitch=clamp(fieldPitch+dPitch,-.22,.35);
}
export function setFieldSpin(dir){fieldSpin=dir;}
// Which side of a fielder the lens is on. Everybody looks in at the plate from
// their position, the catcher out at the field. With the ball at the backstop
// behind them they turn round until somebody has it.
const turned=g=>g.phase==='play'&&g.ballPath?.kind==='wild'&&g.ballPath.to.y<-4;
function lensOf(g,me){
  const [x,y]=defaultPositions[me.pos];
  return me.pos!=='C'?Math.atan2(x,y):turned(g)?0:Math.PI;
}
export function resetFieldCamera(towardBall=false){
  if(towardBall&&game&&inPlay(game)){
    const me=game.players.find(p=>p.id===localId);
    if(me&&defaultPositions){
      const targetToward=Math.atan2(me.x-game.ball.x,me.y-game.ball.y),now=lensOf(game,me)+fieldYaw;
      const diff=Math.atan2(Math.sin(targetToward-now),Math.cos(targetToward-now));
      fieldYaw+=diff;
      fieldPitch=0;
      return;
    }
  }
  fieldYaw=0;fieldPitch=0;
}
export const fieldCameraAngle=()=>fieldYaw;
export const reversed=()=>lastMode==='mound'||lastMode==='strikeout'&&!view&&game?.pitcher===localId;
export function movement(x,y){
  return [x*directions.right[0]+y*directions.up[0],x*directions.right[1]+y*directions.up[1]];
}
// The side at bat sees the hitter watch it go. Everybody else is busy with the
// ball and gets to see it once it is in the seats.
function witness(g){
  if(reduced.matches)return false;
  if(reel)return reel.angle!=='plate';
  return !view&&g.players.find(p=>p.id===localId)?.team===g.batting;
}
function followThrough(g){
  return g.phase==='play'&&g.ballPath?.kind!=='wild'&&g.elapsed<(g.bunted?.15:.19)&&(g.swung||g.bunted);
}
// The umpire's report arrives with the ruling; the batted ball is earlier.
function touchedBall(g){
  return !!g.batContact||g.phase==='play'&&g.ballPath?.kind!=='wild'||g.contactReport?.quality>-14;
}
// How long ago the pitch got away from the catcher with somebody to run on it.
// The picture of the plate goes on where it was.
const passed={};
function passedAge(g){
  if(g.loose&&(passed.pitch!==g.sequence||g.time<passed.at))Object.assign(passed,{pitch:g.sequence,at:g.time-g.elapsed,left:false});
  return passed.pitch===g.sequence&&g.time>=passed.at&&g.phase!=='pitch'&&g.phase!=='ready'?g.time-passed.at:null;
}
// When the last swing went through with nothing in its way. They take their
// time to get back into the stance, and hurry once the pitcher winds up.
const whiff={batter:null,at:0,film:null};
function whiffAge(g){
  let since=g.time-whiff.at;
  if(whiff.batter!==g.batter||whiff.film!==(reel?.frames??null)||since<0)return null;
  const windup=g.windup||.7,wound=g.elapsed-g.duration+windup;
  if(wound>0){
    const before=since-wound;
    since=before+wound*Math.max(1,(SETTLED-before)/windup);
  }
  return since<SETTLED?since:null;
}
function inPlay(g){
  return ['play','throw','pickoff','held'].includes(g.phase);
}
function track(g,me,dt,pull=0){
  const live=inPlay(g)&&!(g.batter===localId&&followThrough(g));
  const offense=g.batting===me.team;
  const mine=g.batter===me.id;
  const runner=offense&&g.runners.find(p=>p.id===(live&&g.runControl?.id||me.id));
  batMode=!live&&(mine||me.pos==='C'&&!offense||g.pitcher===me.id||offense&&!view&&!runner);
  let mode=batMode?(!view&&g.pitcher===me.id?'mound':'plate'):view?'overview':offense?'running':'field';
  // Hold a high drive in frame while first is still a long way away.
  // Give the view back to the runner early for throws, slides and short hops.
  const drive=mine&&!view&&live&&!reduced.matches&&g.phase==='play'&&g.ballPath?.kind==='fly'&&
    g.contactReport?.exitSpeed>=92&&g.contactReport.launchAngle>=13&&g.elapsed<2.05&&g.ball.z>1.2&&
    runner?.id===me.id&&runner.progress<.63&&!runner.sliding&&!runner.diving;
  if(!reel&&(g.practice&&live||drive))mode='follow';
  if(reel){
    batMode=(!inPlay(g)&&(!g.contactReport?.exitSpeed||g.phase!=='result'))||reel.angle!=='delivery'&&followThrough(g);
    mode=batMode?reel.angle:reel.angle==='plate'?'overview':'follow';
  }
  const mobile=width<650;
  // Compose by aspect ratio as well as CSS pixels. A portrait tablet
  // needs the same room for the bat and hands as a narrow mobile screen.
  const portraitMix=mobile?1:ease((1.15-camera.aspect)/.69);
  let fov=mobile?66:50;
  if(mode==='plate'){
    fov=39+25*portraitMix+2.4*pull;
    goal.set(0,1.61,3.78+.82*portraitMix+(!reel&&view&&g.pitcher!==me.id?.85:0));
    center.set(-(.22+.38*portraitMix)*pull*handSign(g.batHand),.98-.08*pull,-1.18);
  }else if(mode==='mound'){
    // A centre-field lens keeps both the delivery and the catch in shot.
    // Size the lens from the physical plate width so the reticle still
    // meets the seam of the ball at the corners, including on phones.
    const portraitPhone=mobile&&camera.aspect<.7;
    let radius=portraitPhone?Math.min(height*.053,width*.098):Math.min(height*.061,width*.108);
    let frameHeight=portraitPhone ? .77 : mobile ? .97 : 1.03;
    // Short portrait screens need room above the helmets for both the
    // catcher and hand controls, and below the zone for pickoffs. Fitting
    // the lens keeps the real plate, pointer and pitch markers aligned.
    if(!reel&&camera.aspect<1&&height<800){
      radius=Math.min(radius,Math.max(24,(height-452)/4.6));
      frameHeight=Math.max(frameHeight,1.92-(height*.5-222)*.30/radius);
    }
    const shoulder=Math.min(2.48,width*(camera.aspect<1?.132:.082)/radius);
    const depth=44;
    // Keep the pitcher clear of the active box even in opposite-handed matchups.
    goal.set(-shoulder*handSign(g.batHand),2.21,-depth);
    center.set(0,frameHeight,0);
    fov=2*Math.atan(height*.15/(radius*goal.distanceTo(center)))*180/Math.PI;
  }else if(mode==='delivery'){
    // A true side view of the mound shows the entire stride and the
    // trailing heel. Frame from phase time for deterministic scrubbing.
    const move=reduced.matches?0:ease((pitchPhase(g)-.245)/.574);
    const span=Math.max(2.43,2.94/camera.aspect);
    center.set(.01,1.18,-17.99+.49*move);
    goal.set(-5.09*handSign(g.throwHand),1.29,-16.56+.39*move);
    fov=360/Math.PI*Math.atan(.5*span/goal.distanceTo(center));
  }else if(mode==='dugout'){
    // The open side of the hitter, looking down the bat path.
    const widen=Math.max(1,.89/camera.aspect);
    goal.set(3.84*widen*handSign(g.batHand),1.22+.53*widen,-4.08*widen);
    center.set(-.56*handSign(g.batHand),1.03,-.18);
    fov=28+2*portraitMix;
  }else if(mode==='follow'){
    const b=g.ball;
    const widen=Math.max(1,.92/camera.aspect);
    const side=reel?.angle==='mound'?-1:1;
    // Pan from a fixed, elevated platform. A flight earns a wider frame,
    // then the lens tightens as the ball reaches a glove.
    const span=g.phase==='play'?15:10;
    const height=clamp(8+b.z*.37,6,16);
    goal.set(b.x*.4+side*14,height,8-b.y*.28);
    center.set(b.x,Math.max(.83,b.z),-b.y);
    const distance=goal.distanceTo(center);
    fov=clamp(2*Math.atan((span*.50*widen)/distance)*180/Math.PI,9,68);
  }else if(mode==='field'&&me.id===g.pitcher&&live&&!g.pitch&&Math.abs(fieldYaw)<.01){
    // On a pickoff, look down the throw so even a portrait screen can
    // frame the runner. Stay with the tag when the ball reaches the bag.
    const end=g.phase==='pickoff'?bag(g.throwBase):g.ball;
    const x=(g.ball.x+end.x)/2,y=(g.ball.y+end.y)/2;
    const length=Math.max(1,Math.hypot(end.x-me.x,end.y-me.y));
    goal.set(x+14*(me.x-end.x)/length,15,14*(end.y-me.y)/length-y);
    center.set(x,.8,-y);
  }else if(mode==='field'){
    if(fieldSpin&&!reel)fieldYaw+=fieldSpin*2.4*dt;
    const deltaX=me.x,deltaY=me.y;
    const toward=lensOf(g,me)+fieldYaw;
    const dx=Math.sin(toward),dy=Math.cos(toward);
    const custom=Math.abs(fieldYaw)>.01||Math.abs(fieldPitch)>.01;
    const amount=live&&!custom?Math.min(1,20/Math.max(1,Math.hypot(g.ball.x-deltaX,g.ball.y-deltaY))):0;
    const tx=deltaX+(g.ball.x-deltaX)*amount*.34;
    const ty=deltaY+(g.ball.y-deltaY)*amount*.34;
    const dist=live?14:5.55;
    // At the backstop the lens looks over the front rows, and as far as second
    // base.
    const deep=me.pos==='C'&&live&&!turned(g)?-me.y:0;
    const elev=clamp((live?13:3.28)+clamp((deep-8.5)*1.1,0,4.5)+fieldPitch*(live?10:4.5),2.1,22);
    const lead=live?custom?2.4:1+clamp((deep-4)*1.7,0,11):2.6;
    center.set(tx-dx*lead,live?(custom?1.05:.8):1.0,-ty+dy*lead);
    goal.set(tx+dx*dist,elev,-ty-dy*dist);
    // The upper deck starts right there. Stay in front of it.
    if(live)goal.z=Math.min(goal.z,23.6-Math.max(0,Math.abs(goal.x)-10));
  }else if(mode==='running'){
    const r=runner;
    if(r){
      // Long flies should not pull the runner into the controls. Follow the
      // current base path, easing in over the final steps before a slide.
      const half=Math.min(3,Math.floor(r.progress));
      const dx=half===0||half===3?1:-1,dy=half<2?1:-1;
      const slide=(r.sliding||r.diving)&&!reduced.matches;
      const distance=slide?3.7:(mobile?8:11),height=slide?2.7:(mobile?8:10.5);
      const path=r.target<r.progress||r.diving&&r.lead>0?-1:1;
      const next=path>0?Math.min(r.target,half+1):half;
      const end=bag(next);
      if(!slide&&(g.carryBase===next||g.throwBase===next||
        g.phase==='held'&&Math.hypot(g.ball.x-end.x,g.ball.y-end.y)<12)){
        // Fit both ends of a force play in the shot. In portrait the
        // fielder stepping on first otherwise leaves the edge of the frame.
        const span=Math.hypot(end.x-r.x,end.y-r.y);
        const reach=(span*.5+1.7)/(Math.tan(fov*Math.PI/360)*camera.aspect);
        const zoom=Math.max(1,reach/Math.hypot(distance,distance,height-.84));
        center.set((r.x+end.x)/2,.84,-(r.y+end.y)/2);
        goal.set(center.x+dy*distance*zoom,.84+(height-.84)*zoom,center.z+dx*distance*zoom);
      }else{
        const bx=clamp((g.ball.x-r.x)*.055,-1.6,1.6);
        const by=clamp((g.ball.y-r.y)*.055,-1.6,1.6);
        goal.set(r.x+dy*distance,height,-r.y+dx*distance);
        center.set(r.x+dx*(slide?.65:1.4)*path+(slide?0:bx),slide?.48:.84,
                   -r.y-dy*(slide?.65:1.4)*path-(slide?0:by));
      }
    }else{
      goal.set(g.ball.x*.8,25,22-g.ball.y*.8);center.set(g.ball.x,.8,-g.ball.y);
    }
  }else{
    const x=g.ball.x*.55,y=clamp(g.ball.y*.53+13,21,68);
    goal.set(x,52,43-y);center.set(x,0,-y);
    fov=mobile?78:59;
  }
  const switchBox=mode==='mound'&&camera.position.x*goal.x<0||mode==='field'&&me.pos==='C'&&about!==(about=turned(g));
  const customField=mode==='field'&&(Math.abs(fieldYaw)>.01||Math.abs(fieldPitch)>.01||fieldSpin!==0);
  const alpha=!switchBox&&lastMode===mode&&mode!=='delivery'&&!reduced.matches?1-Math.exp(-dt*(customField?20:mode==='field'?12:9)):1;
  lastMode=mode;
  camera.position.lerp(goal,alpha);look.lerp(center,alpha);
  camera.fov=fov;
  camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  const dir=camera.getWorldDirection(heading);dir.y=0;dir.normalize();
  directions.up=[dir.x,-dir.z];
  directions.right=[-dir.z,-dir.x];
  if(batMode&&!reel){
    const [cx,cy]=project(0,.95,0);
    const size=Math.max(Math.abs(project(.30,.95,0)[0]-cx), mode==='mound'?0:Math.min(62,width*.135,height*.108));
    const zone=$('#zone');
    box={x:cx,y:cy,half:size};
    zone.style.cssText='left:'+cx+'px;top:'+cy+'px;width:'+size*2+'px;height:'+size*2.8+'px;transform:translate(-50%,-50%) scaleX('+(reversed()?-1:1)+')';
  }
}
// Keep the arm velocity through release. Give the trail foot time to
// swing through even when a 170 km/h pitch is already in the mitt.
function pitchPhase(g){
  if(g.phase==='ready'){
    const length=g.windup||.7;
    return clamp(1+(g.elapsed-g.duration)/length,0,1)*PITCH_RELEASE;
  }
  const t=g.elapsed+(g.phase==='pitch'?0:g.pitch?.duration||0);
  return Math.min(1,PITCH_RELEASE+t/(1+1.58*t));
}
// The official award commits immediately. The cutaway starts at the old
// bags and shows the first few steps, without creating a second live play.
const leaveBox=.58;
// Hold the live camera for the final pitch mark. Give a batter ducking
// away from ball four time to recover before lowering the bat.
export const walkSceneAge=g=>g.walkFrom ? g.elapsed-(g.pitch ? (g.pitch.withdraw?.74:.58) : 0) : null;
function awardRunner(g,id){
  const batter=id===g.batter;
  const base=batter?0:g.walkFrom.indexOf(id)+1;
  if(!batter&&!base||batter&&g.elapsed<leaveBox)return null;
  const from=batter?{x:-.935*handSign(g.batHand),y:-BATTER_DEPTH}:bag(base);
  const forced=batter||g.bases[base-1]!==id;
  const to=bag(base+1);
  const age=Math.max(0,g.elapsed-(batter?leaveBox:.43));
  const distance=forced?2.58*(age-.25*(1-Math.exp(-age*4))):0;
  const part=distance/Math.hypot(to.x-from.x,to.y-from.y);
  return {x:from.x+(to.x-from.x)*part,y:from.y+(to.y-from.y)*part,
    progress:base+part,target:forced?base+1:base};
}
// The rules move a runner like a bead on a wire. Put a body behind it.
const RUNNING=new Set(['play','held','throw','pickoff','result']);
// How many stand behind the plate having scored, this frame and the last.
let scored=0,scorers=0;
// Runners the picture has put on the ground. A tag goes low for them.
const grounded=new Set();
const boxSpot=g=>({x:-.935*handSign(g.batHand),y:-(g.bunting||g.bunted?.035:BATTER_DEPTH)});
function basePath(g,p,model,r,{walk,onBase,decision,dt}){
  const live=!walk&&!g.homerTrot&&RUNNING.has(g.phase);
  if(!live){model.lane?.reset();return [r,null]}
  // The rules let go of them at the plate or on the call. They still have to
  // slow down.
  const left=r?null:model.lane?.spent;
  if(left&&left.age<3.4)r=left;
  if(!r)return [r,null];
  const holder=g.holder&&g.players.find(f=>f.id===g.holder);
  const lane=model.lane??=createLane(bag);
  const at=lane.step(dt,r,{scored,time:tickTime,late:lateTime,gone:!onBase,called:onBase?null:decision,fresh:g.batter===p.id,
    since:g.phase==='play'?g.elapsed:9,from:g.batter===p.id?boxSpot(g):null,
    deep:Math.hypot(g.ball.x,g.ball.y)>44&&g.throwBase!==1,
    settled:n=>{
      const call=g.umpireCalls?.find(c=>c.runner===p.id&&c.base===n&&c.kind==='safe');
      return !!call&&g.throwBase!==n&&g.time-(call.receivedAt??call.at)>(call.receivedAt==null?.12:.34);
    },
    contested:n=>g.throwBase===n||g.carryBase===n||!!holder&&Math.hypot(holder.x-bag(n).x,holder.y-bag(n).y)<5});
  for(let n=1;n<=4;n++){
    const far=lane.passing(n);
    if(far!=null&&far<14&&far>-4&&lane.speed>2)corners[n]=g.time;
  }
  if(lane.spent?.target===4)scorers++;
  const flat=at.up?null:at.down;
  if(at.fell&&!flat&&!at.slide)elbow[r.target]=g.time;
  if(flat)grounded.add(p.id);else grounded.delete(p.id);
  return [{...r,x:at.x,y:at.y,sliding:flat==='slide',diving:flat==='dive'},at];
}
// A home run and any other run end the same way: with teammates in a line and
// a slap of the hand for each of them.
let stagedShot='';
const STAGES={homer:inHomer,run:inRun,finale:inFinale};
const roleIn=(staged,id,at,now)=>STAGES[staged.kind](staged,id,at,now);
// Ahead of whoever walks down the line and a step to their left: the hands
// meet in the open, and both faces show.
const WELCOME={x:7.9,y:-3.1,z:1.82};
// Out in front of them on the infield side, where the eyes are. The lens
// stands still, turns with them and closes in a little.
function showStroll(plan,s,dt){
  const narrow=width<650||camera.aspect<1,{dx,dy,x:fx,y:fy}=strollAt(plan,plan.flip,loft),far=narrow?4.9:4.15,wide=.5;
  const lx=fx+far*(dx*Math.cos(wide)-dy*Math.sin(wide)),ly=fy+far*(dy*Math.cos(wide)+dx*Math.sin(wide));
  const {x,y}=strollAt(plan,s,loft),up=ease((s-plan.flip+.1)/.45);
  goal.set(lx,1.2,-ly);
  center.set(x,1.07+.16*up,-y);
  filmStage('stroll',dt,(narrow?45:31)+(reduced.matches?0:2.5*ease(s/plan.cut)));
}
// Then the ball, from over the infield, with the wall it is going to clear in
// the picture. The lens ends where the shot of the seats begins.
function showFlight(g,plan){
  const {arc:{wall},cut}=plan,b=g.ball,u=ease((g.elapsed-cut)/Math.max(.1,wall.t-cut)),near=ease((u-.55)/.45);
  const high=width<650||camera.aspect<1?42:24;
  camera.position.set(wall.x*(.16+.4*u),9.5-3.5*u,-(4+(wall.y*.56-4)*u));
  // Between the ball and the foot of the wall at first, and on the ball alone
  // as it gets there.
  const {x,y:h,z}=camera.position,way=Math.hypot(b.x-x,b.y+z),back=Math.hypot(wall.x-x,wall.y+z);
  const top=Math.atan2(Math.max(4.8,b.z)-h,way),low=Math.atan2(.4-h,back),aim=top+(low-top)*.5*(1-near);
  look.set(b.x,h+way*Math.tan(aim),-b.y);
  camera.fov=Math.max(high,(top-low)*180/Math.PI*1.22)*(1-near)+high*near;
  camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode='homer';batMode=false;
}
// Is the picture with somebody who knows it is gone, while the ball is still
// on its way? There is nothing to steer then.
export const cutaway=()=>!!game&&!reel&&game.phase==='play'&&lastMode==='homerTrot'&&stagedShot==='stroll';
function showHomer(g,staged,dt){
  const path=g.ballPath?.homeRun,b=g.ball;
  const delay=path?path.seats-path.wall+.04:0;
  if(!staged||g.elapsed<staged.from){
    const p=reduced.matches||!path?1:ease((g.elapsed-delay)/1.18);
    const focus=1-p;
    camera.position.set(b.x*.56*focus,6-1.7*p,5.3*p-b.y*.56*focus);
    look.set(b.x*focus,Math.max(4.8,b.z)*focus+p*19,-95*p-b.y*focus);
    camera.fov=(width<650||camera.aspect<1?42:24)+p*22;
    camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    lastMode='homer';batMode=false;
    return;
  }
  const {x,y}=inHomer(staged,staged.scorer,g.elapsed);
  if(staged.stroll&&g.elapsed<staged.cut)showStroll(staged.stroll,staged.since+g.elapsed-staged.from,dt);
  else if(g.elapsed<staged.cut){
    // Wait up the line to second and pan with the runner round the bag.
    const narrow=width<650||camera.aspect<1;
    const at=bag(1),age=g.elapsed-staged.from,back=(narrow?1.35:1)*(6.1+.5*age);
    goal.set(at.x-.71*(back+1.9),1.95,-(at.y+.71*(back-1.9)));
    center.set(x,1.12,-y);
    filmStage('round',dt,narrow?48:35);
  }else showWelcome(g,staged,dt);
}
// They come home. Walk backwards in front of them and stop beside the plate.
function showWelcome(g,staged,dt){
  const {x,y,dx,dy}=roleIn(staged,staged.scorer,g.elapsed),t=g.elapsed-staged.home,narrow=width<650||camera.aspect<1;
  const home=staged.kind==='run'?1:ease((t+1.9)/2.3);
  goal.set(x+dx*5.6-dy*2.1,2.1,-(y+dy*5.6+dx*2.1)).lerp(spot.set(WELCOME.x,WELCOME.z,-WELCOME.y),home);
  // Leave room for the teammates beside them.
  const beside=.45*ease((t+.4)/.8);
  center.set(x+dy*beside,1.16+.1*ease(t+.5),-(y-dx*beside));
  filmStage(staged.kind,dt,narrow?46:37-6*home);
}
function filmStage(shot,dt,fov){
  // Cut from one shot to the other.
  const mode=shot==='round'||shot==='homer'||shot==='stroll'?'homerTrot':'welcome';
  const cut=reduced.matches||lastMode!==mode||stagedShot!==shot||dt<=.001;
  stagedShot=shot;
  camera.position.lerp(goal,cut?1:1-Math.exp(-dt*9));
  look.lerp(center,cut?1:1-Math.exp(-dt*22));
  camera.fov=fov;
  camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode=mode;batMode=false;
}
// The winners in two files. The lens walks backwards ahead of the first one.
let lastOut=null;
const finaleAge=g=>{
  if(lastOut?.match!==g.matchId)lastOut={match:g.matchId,at:lastPaint};
  return (lastPaint-lastOut.at)/1000;
};
// How long the close-up of the last out stays on after it.
const lastLook=shot=>shot.dive?2.2:1.55;
// Seconds before the result may come down over the winners' high fives. The
// losing side does not have to watch.
export function curtain(g){
  if(!renderer||reduced.matches||document.hidden)return 0;
  const staged=finale(g,localId),me=g.players.find(p=>p.id===localId),{shot}=cutin;
  return staged&&me?.team===staged.team?FINALE+(shot?shot.behind+shot.hit-shot.call.at+lastLook(shot):0):0;
}
function showFinale(staged,t,dt){
  const narrow=width<650||camera.aspect<1,{x,y}=inFinale(staged,staged.files[0][0],t);
  goal.set(x-4.3,1.72,-(y-3.1));
  center.set(x-.28,1.43,-(y+.22));
  filmStage('finale',dt,narrow?45:33);
}
function showWalk(g){
  const runner=awardRunner(g,g.batter);
  const follow=reduced.matches?0:ease((g.elapsed-.65)/1.35);
  const wide=clamp(1.05/camera.aspect,1,1.63);
  const start=-.36*handSign(g.batHand);
  const x=start+follow*((runner?.x??0)+.28-start);
  const z=.94-follow*((runner?.y??0)+.84);
  center.set(x,1.16,z);
  camera.position.set(5.15*wide+x*.66,2.06+wide*.32,-3.38*wide+z*.38);
  camera.fov=(width<650?39:30)+4*follow;
  camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode='walk';batMode=false;
}
let droppedBat,tossed=null;
const clubAxis=vec(),upward=vec(0,1,0),level=new T.Quaternion(),strewn={at:[0,0,0],q:[0,0,0,1]};
function looseBat(club){
  if(droppedBat?.userData.from!==club){
    droppedBat?.removeFromParent();
    droppedBat=club.clone();
    droppedBat.userData.from=club;
    scene.add(droppedBat);
  }
  droppedBat.visible=true;
  return droppedBat;
}
// Off to first base they let the bat down beside them and open the hand. One
// that is hit a long way gets a flick to go with it.
function letGoOf(g,model,at){
  const from=model.release(null,g.bunted),{speed=0,loft=0}=g.ballPath?.launch??{},{dx=0,dz=0,speed:pace=0}=model.mover.steps.motion;
  from.v[0]+=.9*dx*pace;from.v[2]+=.9*dz*pace;
  if(!g.bunted&&loft>18&&speed>39){from.v[1]+=1.5;from.v[0]-=1.3*handSign(g.batHand)}
  return {fall:tumble(from),club:model.club,turn:g.turn,at};
}
function tossBat(g){
  if(!tossed||tossed.turn!==g.turn||g.time<tossed.at-1e-6)return;
  const {at,q}=tossed.fall(g.time-tossed.at,strewn),bat=looseBat(tossed.club);
  bat.position.fromArray(at);bat.quaternion.fromArray(q);
}
function dropBat(club,age,side){
  looseBat(club);
  // The barrel clears the runner's first step and settles in foul ground.
  const t=Math.min(.46,age),roll=1-Math.exp(-Math.max(0,age-.46)*7);
  const angle=-.79-t*1.88-roll*.23;
  const bounce=.046*Math.sin(Math.PI*roll);
  droppedBat.position.set((-.72-1.87*t-.14*roll)*side,Math.max(.042,1.005+.13*t-4.905*t*t)+bounce,
    BATTER_DEPTH+.51+.7*t+.04*roll);
  clubAxis.set(Math.sin(angle)*side,.12*(1-t/.46),Math.cos(angle)).normalize();
  droppedBat.quaternion.setFromUnitVectors(upward,clubAxis);
}
// From the first-base side the punching elbow clears the catcher's
// helmet. Keep the full width of the gesture on narrow screens as well.
function showStrikeout(g){
  const portrait=ease((1.15-camera.aspect)/.62);
  const push=reduced.matches?0:ease((g.elapsed-.32)/.81);
  const span=Math.max(2.59-.084*push,2.07/camera.aspect);
  look.set(-.68+.27*portrait,1.096+.155*portrait+.017*push,2.51+.35*portrait);
  camera.position.set(look.x+4.05,1.43+.32*portrait,look.z-3.22);
  camera.fov=360/Math.PI*Math.atan(.5*span/camera.position.distanceTo(look));
  camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode='strikeout';batMode=false;
}
// Track the player on stage. Positions come from the introduction itself,
// so the lens and the feet stay together at any frame rate.
function showEntrance(g,act){
  const lead=g.players.find(p=>p.id===(act.ids.includes(localId)?localId:act.ids[0]));
  if(!lead||!wardrobe)return false;
  const at=entrancePose(g,act,lead),raised=at.motion.cue?.flair===0;
  const frame=wardrobe.shot(at.t,{length:at.length,walk:at.walk,aspect:camera.aspect,
    still:reduced.matches,brief:act.again,tall:act.kind==='field'||raised,mirror:act.kind==='bat'?-handSign(g.batHand):1});
  const elev=fieldHeight(at.x,at.y),c=Math.cos(at.facing),n=Math.sin(at.facing);
  // A bat held up at arm's length reaches well above the head.
  center.set(at.x,elev+frame.aim+(raised?.13*frame.hero:0),-at.y);
  camera.position.set(at.x+frame.x*c+frame.z*n,Math.max(elev+frame.y,.16),-at.y-frame.x*n+frame.z*c);
  camera.fov=frame.fov;
  look.copy(center);
  camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode='entrance';batMode=false;
  stageCue={act,lead,glow:frame.glow,turn:g.turn};
  return true;
}
// Who is on the field in this frame, by their number in the match.
const bodies=new Map();
// The call seen from near, after it was made.
function showCall(g,call) {
  const {base}=call;
  const end=bag(base);
  let x=call.x??end.x,y=call.y??end.y,down=0;
  const catchOut=call.kind==='catch',taker=catchOut&&g.players.find(p=>p.id===call.fielder);
  let panX=x,panY=y;
  if(taker){
    // A diver slides on after the catch. Set up where they come to rest and
    // pan along with them.
    const {lunge}=taker,age=lunge?.age??UPRIGHT,lead=.6*diveLead(age);
    const left=travelled(UPRIGHT)-travelled(age)+diveLead(age);
    x=taker.x;y=taker.y;panX=x;panY=y;
    if(lunge){
      down=lunge.progress;
      panX+=lunge.dx*lead;panY+=lunge.dy*lead;
      x+=lunge.dx*left;y+=lunge.dy*left;
    }
  }
  // Look along the throwing side of each bag. Keep the umpire visible
  // beside the play and leave the upper part of the frame for the call.
  const side=base===3?-1:1;
  const widthFactor=Math.max(1,1.1/camera.aspect);
  const travel=reduced.matches?0:.5*ease(g.elapsed/1.65);
  const span=((catchOut?6.4:8.9)-travel)*Math.min(1.48,widthFactor);
  const bearing=catchOut?Math.atan2(-x,Math.max(y,2))+.26:[0,-.27,-.12,.27,Math.PI+.16][base];
  center.set(panX+(catchOut?0:.84*side),catchOut?1.4-.55*ease(down):1.53,-panY);
  camera.position.set(x+span*Math.sin(bearing),(catchOut?2.35:3.54)+travel*.42,-y+span*Math.cos(bearing));
  camera.fov=width<650?49:35;
  camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode='call';batMode=false;
}
// The close-up that begins before the out. The lens stands still, pushes in a
// little, and pans along with whoever makes it.
let panned=null;
const lying={};
function showOut(g,shot,dt) {
  const {lens,call}=shot,age=g.time-shot.from,body=bodies.get(call.fielder)?.root.position,taker=g.players.find(p=>p.id===call.fielder);
  let x=body?.x??taker?.x??call.x,y=body?-body.z:taker?.y??call.y,aim=lens.aim;
  // It goes down with whoever lies there, and up again with them.
  if(shot.dive)aim-=.75*(.88-diveAt(shot.dive.age+g.time-shot.hit,lying,true).y);
  if(shot.leap!=null)aim+=.62*airborne((g.time-shot.leap)/AIR,shot.rise);
  if(shot.kind==='tag'){
    // Between the two at first, and then with the glove.
    const prey=bodies.get(call.runner)?.root.position,both=prey?.5*(1-ease((g.time-shot.hit-.15)/.7)):0;
    if(both){x+=(prey.x-x)*both;y+=(-prey.z-y)*both}
  }
  // An upright phone has room for one person, not quite for two or one laid out.
  const wide=shot.kind==='tag'||shot.dive?1.48:1.2;
  const push=reduced.matches?0:.5*ease(age/1.65),span=(lens.span-push)*Math.min(wide,Math.max(1,1.1/camera.aspect));
  const ax=lens.ax??Math.sin(lens.bearing),ay=lens.ay??-Math.cos(lens.bearing);
  goal.set(lens.x+span*ax,lens.height+.3*push,-lens.y-span*ay);
  if(shot.kind==='catch'){
    // From somebody who comes up to it, it backs away.
    const near=Math.hypot(goal.x-x,goal.z+y),room=Math.max(0,.86*span/Math.max(near,.1)-1);
    goal.x+=(goal.x-x)*room;goal.z+=(goal.z+y)*room;
  }
  if(lens.side)x+=.5*lens.side;
  center.set(x,aim,-y);
  // The picture cuts to it. From there on the head turns like a cameraman's.
  if(lastMode!=='call'||panned!==shot||dt<=0)look.copy(center);
  else look.lerp(center,1-Math.exp(-dt*11));
  panned=shot;
  camera.position.copy(goal);
  camera.fov=width<650?49:35;
  camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode='call';batMode=false;
}
// Nobody else walks through it. Whoever is out of a close-up stays out.
function strays(shot,who){
  const {x,z}=who.root.position;
  if(who.strayed!==shot&&inTheWay({x:camera.position.x,y:-camera.position.z},{x:look.x,y:-look.z},camera.aspect*Math.tan(camera.fov*Math.PI/360),{x,y:-z}))who.strayed=shot;
  return who.strayed===shot;
}
// When somebody was last seen coming round each bag, or getting up off it.
const corners=[0,-9,-9,-9,-9],elbow=[0,-9,-9,-9,-9];
// A defender can keep a cleat on the edge while the runner touches the
// other side. Their simulation points both denote the centre of the bag.
// `now` is how far aside the picture has them already.
function coverOffset(g,p,now) {
  if(g.phase==='ready'||g.phase==='pitch')return null;
  for(let n=1;n<=4;n++){
    const b=bag(n),far=Math.hypot(p.x-b.x,p.y-b.y);
    if(far<=.39&&g.throwBase!==n&&g.holder!==p.id&&Math.abs(g.time-corners[n])<.12){
      // Step inside and leave them the bag.
      const cy=bag(1).y,out=Math.hypot(b.x,b.y-cy);
      return {x:p.x-b.x/out*1.7,y:p.y-(b.y-cy)/out*1.7};
    }
    if(g.homerTrot&&g.phase==='result'&&far<3){
      // Nothing left to defend. Clear the way round the bases.
      const cy=bag(1).y,out=Math.hypot(b.x,b.y-cy);
      return {x:b.x+b.x/out*3,y:b.y+(b.y-cy)/out*3};
    }
    if(far>.39)continue;
    const rising=Math.abs(g.time-elbow[n])<.12;
    const contested=rising||g.throwBase===n||g.runners.some(r=>Math.hypot(r.x-b.x,r.y-b.y)<4)
      ||g.umpireCalls?.some(c=>c.runner&&c.base===n);
    if(!contested)continue;
    // At first they stretch from the fair side, but somebody going back there
    // comes from second. At second, leave the path from first clear and open
    // the glove toward home so a late tag stays visible beside the runner.
    const [dx,dy]=n===1?(g.phase==='pickoff'||g.umpireCalls?.some(c=>c.base===1&&c.approach<0)?[-.5,-.34]:[-.43,.43]):
      n===2?(g.stealReport?[.63,.17]:[.43,.43]):n===3?[-.43,.43]:[-.43,-.43];
    // Whoever gets up off the bag needs room for it.
    const room=rising?1.9:1;
    return {x:p.x+dx*room,y:p.y+dy*room};
  }
  // A tag is put on from beside the line. Nobody stands on top of a runner.
  const call=g.umpireCalls?.find(c=>c.fielder===p.id&&c.kind==='out'&&c.progress%1);
  const prey=call??(g.holder===p.id||g.receiver===p.id?g.runners.find(r=>r.progress%1&&Math.hypot(r.x-p.x,r.y-p.y)<5):null);
  if(!prey)return null;
  const from=Math.floor(prey.progress),a=bag(from),b=bag(from+1),leg=Math.hypot(b.x-a.x,b.y-a.y);
  const nx=(b.y-a.y)/leg,ny=(a.x-b.x)/leg,off=(p.x-a.x)*nx+(p.y-a.y)*ny,seen=off+now.x*nx+now.y*ny;
  const room=Math.abs(g.time-elbow[from+1])<.12?1.05:.64;
  // Inside the diamond, unless they are across the line already.
  const step=(seen>.12?Math.max(room,off):Math.min(-room,off))-off;
  return {x:p.x+nx*step,y:p.y+ny*step};
}
// Height of a head on screen in pixels. Full face detail needs about 24.
function headSize(obj){
  const through=(lens,tall)=>.25*obj.scale.y*tall/(2*Math.max(.1,lens.position.distanceTo(obj.position))*Math.tan(lens.fov*Math.PI/360));
  const seen=through(camera,height);
  // Whichever picture shows more of the runner in the window.
  const close=shownRunner??newcomer;
  return close&&obj===bodies.get(close)?.root?Math.max(seen,through(inset.camera,shotRect.h)):seen;
}
// The runner's window: see runner-view.js for when and whom.
export let runnerView=storage(VIEW_KEY,'on')!=='off';
export function setRunnerView(on){
  runnerView=on;
  try{localStorage.setItem(VIEW_KEY,on?'on':'off')}catch{}
}
const director=createRunnerView(),chase=createChase(),spare=createBudget();
const windowEl=$('#runnerView'),shotEl=$('#runnerShot'),shotRect={x:0,y:0,w:0,h:0},paneRect={x:0,y:0,w:0,h:0};
const overlays=['#banner','#feedback','#hint','#pitchReview','#say','#chatLog','#toast'].map($);
let shownRunner=null,newcomer=null,shotAt=0,pitchSeen=null,windowText='';
const boxOf=(el,out)=>{
  const {left,top,width:w,height:h}=el.getBoundingClientRect();
  return Object.assign(out,{x:left,y:top,w,h});
};
const overlay={};
// Whatever the player is busy with is not to be covered: the ball, words on the
// screen, and in the field whoever they steer and the ring it comes down in.
function inTheWindow(g,me){
  const things=[],put=(x,h,y,r)=>{const [px,py,behind]=project(x,h,y);if(!behind)things.push({x:px,y:py,r})};
  if(ball.visible)put(ball.position.x,ball.position.y,-ball.position.z,13);
  const fielding=me.team!==g.batting;
  if(fielding&&drop.visible){
    const {x,y}=g.landing,[px]=project(x,.2,y),[qx]=project(x+1.2,.2,y);
    put(x,.2,y,Math.min(60,Math.abs(qx-px)+6));
  }
  const model=fielding&&bodies.get(me.id)?.root;
  if(model?.visible)for(const h of [.2,1,1.9])put(model.position.x,h,-model.position.z,16);
  // More room before it comes back than it takes to stay.
  return touches(paneRect,things,shownRunner?6:14)||overlays.some(el=>{
    if(!el||el.hidden)return false;
    const {x,y,w,h}=boxOf(el,overlay);
    return w>0&&h>0&&x<paneRect.x+paneRect.w+4&&x+w>paneRect.x-4&&y<paneRect.y+paneRect.h+4&&y+h>paneRect.y-4;
  });
}
function aim(root,{eye,at,fov}){
  boxOf(shotEl,shotRect);
  const lens=inset.camera,{y}=root.position;
  lens.position.set(eye.x,eye.z+y,-eye.y);
  lens.aspect=shotRect.w/shotRect.h||1;lens.fov=fov;
  lens.lookAt(at.x,at.z+y,-at.y);lens.updateProjectionMatrix();lens.updateMatrixWorld();
}
// The first close look at somebody compiles their eyes and loads their face,
// which is felt as a hitch. It is taken unseen while everybody waits for the
// pitch, one person at a time and once each.
const met=new WeakMap();
function acquaint(g){
  const stage=id=>{
    const {x,z}=bodies.get(id).root.position;
    aim(bodies.get(id).root,{eye:{x:x+2.6,y:2.6-z,z:1.4},at:{x,y:-z,z:1},fov:36});
  };
  if(newcomer){
    const {avatar}=bodies.get(newcomer)??{};
    if(avatar){
      stage(newcomer);met.set(avatar,quality);
      if(shotRect.w)inset.draw(scene,shotRect,{height,alpha:0,high:quality==='high'});
    }
    newcomer=null;
    return;
  }
  if(g.phase!=='ready')return;
  const next=[g.batter,...g.runners.map(r=>r.id)].find(id=>{
    const m=bodies.get(id);
    return m?.avatar&&m.root.visible&&met.get(m.avatar)!==quality;
  });
  // The face changes with the next picture, and is there for the one after.
  if(next!=null){newcomer=next;stage(next)}
}
function showRunner(now,g,me,filmed,dt){
  if(g&&pitchSeen!==g.sequence){pitchSeen=g.sequence;spare.fresh()}
  // Not in films and close-ups, and not while somebody strolls after a home run.
  const free=!!g&&!filmed&&!batMode&&!(g.phase==='play'&&walkOff(g));
  const on=runnerView&&!!spare.rate&&free&&(inPlay(g)||!!shownRunner);
  if(on)boxOf(windowEl,paneRect);
  const sight=id=>{
    const root=bodies.get(id)?.root;
    if(!root?.visible)return null;
    const {x,y,z}=root.position,[px,py,behind]=project(x,y+.95,-z),[,top]=project(x,y+1.85,-z),[,foot]=project(x,y,-z);
    return {x:px,y:py,behind,tall:Math.abs(foot-top)};
  };
  const view=director.step(now/1000,{g,me,on:on&&paneRect.w>0,lens:lastMode,sight,screen:{width,height},reduced:reduced.matches,
    busy:on&&paneRect.w>0&&inTheWindow(g,me)});
  if(!view.alpha){
    if(shownRunner||windowEl.style.opacity!=='0')windowEl.style.opacity='0';
    shownRunner=null;
    if(runnerView&&free&&spare.rate)acquaint(g);
    else newcomer=null;
    return;
  }
  newcomer=null;
  const model=bodies.get(view.id),{x,z}=model.root.position,{speed,course}=model.mover.steps.motion;
  const others=[...bodies.values()].filter(m=>m!==model&&m.root.visible).map(m=>({x:m.root.position.x,y:-m.root.position.z}));
  for(const {root} of umpires?.crew??[])if(root.visible)others.push({x:root.position.x,y:-root.position.z});
  aim(model.root,chase.step(dt,{x,y:-z,dx:Math.sin(course),dy:-Math.cos(course),speed,low:model.low??0},others,view.cut));
  const text=view.name+'\n'+view.to+'\n'+(view.team!==me.team)+'\n'+(g.clubs?.[view.team]??view.team);
  if(text!==windowText){
    windowText=text;
    windowEl.querySelector('strong').textContent=view.name;
    windowEl.querySelector('span').textContent=view.to;
    windowEl.classList.toggle('rival',view.team!==me.team);
    windowEl.style.setProperty('--kit',CLUBS[g.clubs?.[view.team]??view.team].color);
  }
  windowEl.style.opacity=view.alpha.toFixed(2);
  const paint=view.cut||now-shotAt>=1000/spare.rate-4;
  shownRunner=view.id;
  // The ball is enlarged for the distance of the main lens, and its trail too.
  const scale=ball.scale.x,trail=dots.filter(m=>m.visible);
  if(paint){
    shotAt=now;
    ball.scale.setScalar(Math.min(scale,Math.max(.82,inset.camera.position.distanceTo(ball.position)*.092)));ball.updateMatrixWorld();
    for(const m of trail)m.visible=false;
  }
  inset.draw(scene,shotRect,{height,alpha:view.alpha,radius:13,high:quality==='high',size:spare.size,paint});
  if(paint){
    ball.scale.setScalar(scale);ball.updateMatrixWorld();
    for(const m of trail)m.visible=true;
  }
}
// The flight the ball is on. It is remembered for a moment past the pickup, so
// that the ball can finish it.
const loose={path:null,start:0};
const loft={x:0,y:0};
const inFlight=t=>liveBallAt(loose.path,t);
const swing=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
// Where the picture will have a fielder in t seconds.
function bound(g,model,p){
  const {position:at}=model.root,dive=p.lunge&&model.lunge;
  if(dive){
    const from=travelled(dive.age);
    return t=>{const far=travelled(dive.age+t)-from;loft.x=at.x+dive.dx*far;loft.y=-at.z+dive.dy*far;return loft};
  }
  const {speed,course}=model.mover?.steps.motion??{speed:0,course:0};
  const vx=speed*Math.sin(course),vy=-speed*Math.cos(course);
  // Under a fly they pull up where it comes down.
  let stop=.45;
  if(g.landing&&speed>1)stop=clamp(((g.landing.x-at.x)*vx+(g.landing.y+at.z)*vy)/speed**2,0,stop);
  return t=>{const far=Math.min(t,stop);loft.x=at.x+vx*far;loft.y=-at.z+vy*far;return loft};
}
// What the glove has to do about the ball right now: where and when they
// meet, relative to the body, and which way to face. The rules call it caught
// a step early. `took` then keeps how long the rest of the flight lasts.
function takeBall(g,model,p,ruling){
  const pickup=g.pickup?.id===p.id&&g.pickup.from==='play'?g.pickup:null;
  const at=pickup?.at??(ruling?.kind==='catch'&&ruling.fielder===p.id?ruling.at:null);
  const root=model.root.position,b=g.ball;
  if(at==null)model.took=null;
  if(!loose.path||at==null&&(g.phase!=='play'||g.holder||Math.hypot(b.x-root.x,b.y+root.z)>34))return null;
  const spot=bound(g,model,p),clock=g.time-loose.start;
  let meet;
  if(at==null){
    meet=meeting(inFlight,clock,spot,p.lunge?{horizon:.5,reach:2.4,hand:.95}:undefined);
    // One along the ground is seen coming from further to the side.
    if(!meet&&!p.lunge){meet=meeting(inFlight,clock,spot,{reach:2.4});if(meet?.fly||meet?.z>1)meet=null}
  }
  else{
    if(model.took?.at!==at){
      model.glove.getWorldPosition(glovePoint);
      const {x,y,z}=glovePoint;
      const span=arrival(inFlight,at-loose.start,t=>{const to=spot(t);return {x:x+to.x-root.x,y:to.y+root.z-z,z:y}});
      model.took={at,span,side:0,...inFlight(at-loose.start+span)};
    }
    const left=at+model.took.span-g.time;
    if(left>0)meet={...model.took,in:left};
  }
  if(!meet)return null;
  const {x,y}=spot(meet.in),dx=meet.x-x,dz=y-meet.y;
  const {rotation,scale}=model.root,c=Math.cos(rotation.y),n=Math.sin(rotation.y);
  const side=clamp(Math.sign(scale.x)*(c*dx-n*dz)-.1,-.8,.8);
  if(at!=null)model.took.side=side;
  const from=inFlight(Math.max(0,clock+meet.in-.32)),far=Math.hypot(from.x-x,from.y-y);
  return {meet,side,reach:{x:root.x+dx,y:meet.z,z:root.z+dz},yaw:far>.9?Math.atan2(from.x-x,y-from.y):null};
}
// Fly the ball its last stretch into the leather. Returns how much is left.
function finishFlight(position,g,model,pickup){
  const {took}=model,age=g.time-(took??pickup).at,span=took?.span??.065;
  if(age>=span)return 0;
  const left=1-ease(age/span),b=took?inFlight(age+took.at-loose.start):pickup;
  position.lerp(pickupPoint.set(b.x,b.z,-b.y),left);
  return left;
}
// A ball that goes by wide of them takes a last long step, aside from where the
// rules have them. Once it is in the glove, and thrown, they come back.
const WIDE=.74,FARTHEST=.95,LONG=4.4;
// How far to their left a ball on the ground will pass, and how much of that
// the step makes up in time.
const lateral={side:0,cover:0,c:1,n:0};
function aside(model,{meet,reach,yaw}){
  const {position:at,rotation}=model.root,s=model.step??={x:0,y:0,vx:0,vy:0},soon=Math.min(meet.in,.45);
  // Left of whoever looks along yaw is (c,n) on the field.
  const facing=yaw??rotation.y,c=Math.cos(facing),n=Math.sin(facing);
  const side=(reach.x-at.x+s.vx*soon)*c+(at.z-reach.z+s.vy*soon)*n,over=Math.max(0,Math.abs(side)-WIDE);
  lateral.side=side;lateral.c=c;lateral.n=n;
  lateral.cover=Math.sign(side)*Math.min(over,LONG*meet.in,Math.max(0,FARTHEST-Math.sign(side)*(s.x*c+s.y*n)));
  return lateral;
}
const hugging=meet=>!!meet&&!meet.fly&&meet.z<1.5;
// `taken` is what the glove is up to, `stay` that this is no time to go anywhere.
function stepOver(model,taken,stay,dt){
  const s=model.step??={x:0,y:0,vx:0,vy:0};
  let vx=0,vy=0;
  if(hugging(taken?.meet)){
    const {cover,c,n}=aside(model,taken),v=clamp(cover/Math.max(.05,taken.meet.in),-LONG,LONG);
    vx=v*c;vy=v*n;
  }else if(!stay){
    const far=Math.hypot(s.x,s.y);
    if(far<.004){s.x=s.y=s.vx=s.vy=0;return s}
    const v=Math.min(1.5,far*5)/far;
    vx=-s.x*v;vy=-s.y*v;
  }
  const k=1-Math.exp(-dt*20);
  s.vx+=(vx-s.vx)*k;s.vy+=(vy-s.vy)*k;
  s.x+=s.vx*dt;s.y+=s.vy*dt;
  const far=Math.hypot(s.x,s.y);
  if(far>FARTHEST){s.x*=FARTHEST/far;s.y*=FARTHEST/far}
  return s;
}
// A ball on the ground is picked up in one movement, and that goes on once it
// is in the glove. Keep where and when the two met, relative to the body.
function scoopOf(g,model,p,taken,dt){
  const meet=taken?.meet,{position:at}=model.root;
  let s=model.scoop;
  if(meet&&!meet.fly&&meet.z<LOW&&!p.lunge&&!model.jump){
    // Where it will be next to them after that step, not where it is now.
    const {cover,c,n}=aside(model,taken),{step}=model,soon=Math.min(meet.in,.45);
    const x=taken.reach.x-at.x+step.vx*soon-cover*c,z=taken.reach.z-at.z-step.vy*soon+cover*n,k=s?1-Math.exp(-dt*18):1;
    // The step itself is no sprint: they get down for it all the same.
    const {speed=0,course=0}=model.mover?.steps.motion??{},pace=Math.hypot(speed*Math.sin(course)-step.vx,speed*Math.cos(course)+step.vy);
    s=model.scoop??={x:0,y:0,z:0,when:0,speed:pace};
    s.x+=(x-s.x)*k;s.y+=(meet.z-s.y)*k;s.z+=(z-s.z)*k;
    s.when=g.time+meet.in;s.speed+=(pace-s.speed)*(1-Math.exp(-dt*6));
  }else if(!s||p.id!==g.holder||g.time-s.when>AWAY+.16)return model.scoop=null;
  return {x:at.x+s.x,y:s.y,z:at.z+s.z,t:g.time-s.when,speed:s.speed};
}
// What keeps a fielder from going anywhere right now, if anything.
export const stuck=p=>p.lunge?p.lunge.age>.5?'起身中…':'撲球！':p.jump>0?'起跳！':p.sink?'落地站穩中…':'';
// Seconds since a fielder left their feet, or null. The rules hand the player
// back while they are still on one knee; let them stand up unless they move.
function diving(model,p,time,late){
  const now=p.lunge,last=model.lunge;
  if(now){
    let {age}=now;
    // Films saved before the clock was kept only know how far they stretch.
    if(age==null)age=now.progress>=1?clamp((last?.age??.27)+(time-(last?.at??time)),.27,.52):diveAge(now.progress,now.progress<(last?.progress??0));
    else age+=late;
    model.lunge={dx:now.dx,dy:now.dy,progress:now.progress,down:now.down,age,at:time,x:p.x,y:p.y};
    return true;
  }
  if(!last)return false;
  const age=last.age+time-last.at;
  if(age>=last.age&&downClock(age,last.down)<UPRIGHT&&Math.hypot(p.x-last.x,p.y-last.y)<.02){last.age=age;last.at=time;return true}
  model.lunge=null;
  return false;
}
// The throw somebody is making, until they have walked out of it. That goes on
// after the ball has arrived, as long as they have nothing better to do.
function throwOf(g,model,p){
  const path=g.ballPath,live=p.id===g.thrower&&!!path?.windup,began=g.time-g.elapsed;
  if(live){
    if(!model.toss||Math.abs(model.toss.line-began)>.04){
      const {dx=path.to.x-p.x,dy=path.to.y-p.y}=path;
      model.toss={line:began,yaw:Math.atan2(dx,-dy),clock:{}};
    }
    throwClock(path,g.phase==='pickoff',model.toss.clock);
  }
  const {toss}=model;
  if(!toss)return null;
  const {clock}=toss,at=g.time-toss.line,late=at-clock.release,{speed=0,dz=1}=model.mover?.steps.motion??{};
  // Called off, over, or running somewhere else already.
  const off=late>.1&&speed>3.6||late>.16&&speed>1.1&&dz<.3;
  if(at<0||late>OUT||!live&&late<0||g.phase==='ready'||off){model.toss=null;return null}
  if(at<clock.recovery)return null;
  const stage=throwStage(clock,at);
  Object.assign(toss,{live,stage});
  Object.assign(clock,{at,stage,line:toss.line});
  return toss;
}
// The two in a close-up act it out: `played` is the body of whoever makes the
// out, `flinch` the runner who feels it. A body is this many seconds behind its
// mark when it keeps up with it.
const played={},flinch={},leather=vec(),touch=vec(),limbs=[vec(),vec(),vec()],nearest=vec(),reaching=vec();
const LAG={fielder:2/42,runner:2/70},touched={shot:null,at:vec()};
// Which way to face in the end. Nobody turns their back on the lens for it.
const seenFrom=(at,yaw)=>{const lens=Math.atan2(goal.x-at.x,goal.z-at.z);return lens+clamp(swing(yaw,lens),-1.15,1.15)};
// Where the leather meets the runner as the picture has them: on the ribs of
// somebody on their feet, on whatever comes first of somebody on the ground.
function touchPoint(model,by,low){
  const {root,body,sides}=model,{x,z}=by.root.position;
  root.updateWorldMatrix(true,false);
  if(!low){
    touch.set(0,.2,0).applyQuaternion(body.quaternion).add(body.position);root.localToWorld(touch);
    const dx=x-touch.x,dz=z-touch.z,far=Math.hypot(dx,dz)||1;
    touch.x+=.17*dx/far;touch.z+=.17*dz/far;
    return touch;
  }
  // From just over the ground on the fielder's own side.
  const at=root.localToWorld(spot.set(0,.3,0).applyQuaternion(body.quaternion).add(body.position));
  const dx=at.x-x,dz=at.z-z,far=Math.hypot(dx,dz)||1,out=Math.min(.55,far*.6);
  const from=heading.set(x+out*dx/far,root.position.y+.3,z+out*dz/far);
  let best=9;
  for(const {palm,lower,upper,foot,shin,thigh} of sides){
    for(const chain of [[foot,shin,thigh],[{position:palm},lower,upper]]){
      chain.forEach((part,i)=>root.localToWorld(limbs[i].copy(part.position)));
      for(let i=0;i<2;i++){
        const a=limbs[i],b=limbs[i+1];
        nearest.subVectors(b,a);
        const u=clamp(reaching.subVectors(from,a).dot(nearest)/nearest.lengthSq(),0,1);
        nearest.multiplyScalar(u).add(a);
        const gap=nearest.distanceTo(from);
        if(gap<best){best=gap;touch.copy(nearest)}
      }
    }
  }
  const tx=x-touch.x,tz=z-touch.z,off=Math.hypot(tx,tz)||1;
  touch.x+=.1*tx/off;touch.z+=.1*tz/off;touch.y+=.05;
  return touch;
}
// A fielder's next task can begin between two frames: a chase turns into a
// reach, a catch into a carry. Hands and hips need a moment to follow. The
// numbers are the most each may change in a second.
const PACE={near:7.5,reaching:7.5,gloveY:7,gloveX:6,secure:7,trophy:5,grab:9};
let painted=0;
function settleHands(player,pose,motion,dt){
  const h=player.hands??={set:0,near:0,reaching:0,gloveY:1.06,gloveX:0,secure:0,trophy:0,grab:0,dx:0,dy:1,dz:0,pose:''};
  const {position:at}=player.root,was=h.pose;h.pose=pose;
  if(pose==='ready')motion.set=h.set+=((motion.set||0)-h.set)*(1-Math.exp(-dt*(h.set>(motion.set||0)?6:16)));
  else h.set=0;
  if(pose==='catch'){
    const {reach}=motion;
    if(reach){h.dx=reach.x-at.x;h.dy=reach.y;h.dz=reach.z-at.z}
    const want={near:motion.near||0,reaching:motion.reaching??1,gloveY:motion.gloveY??1.06,gloveX:motion.gloveX||0,
      secure:motion.secure||0,trophy:motion.trophy||0,grab:reach?motion.reaching??1:0};
    // Out of the easy stance both hands start from there. Every other pose
    // is blended into this one as a whole.
    if(was==='ready'||was==='idle')h.near=h.reaching=h.secure=h.trophy=h.grab=0;
    const fresh=was!=='catch';
    for(const key in want){
      const most=fresh&&(was!=='ready'&&was!=='idle'||key[0]==='g')&&key!=='grab'?1e3:PACE[key]*dt;
      motion[key]=h[key]+=clamp(want[key]-h[key],-most,most);
    }
    if(h.grab)motion.reach={x:at.x+h.dx,y:h.dy,z:at.z+h.dz};
  }else if(pose==='fieldDive'){
    if(motion.reach){h.dx=motion.reach.x-at.x;h.dy=motion.reach.y;h.dz=motion.reach.z-at.z}
    motion.grab=h.grab+=clamp((motion.reach?motion.reaching:0)-h.grab,-PACE.grab*dt,PACE.grab*dt);
    if(h.grab)motion.reach={x:at.x+h.dx,y:h.dy,z:at.z+h.dz};
  }else h.grab=0;
}
function person(player,x,y,t,pose,progress,yaw,attack,dt,phase='lobby',motion={}){
  const obj=player.root,{mark}=motion;
  if(mark){x+=(mark.x-x)*mark.w;y+=(mark.y-y)*mark.w}
  const ox=obj.position.x,oy=-obj.position.z;
  const m=Math.hypot(x-ox,y-oy);
  // The next play starts with everyone on their mark. Those who are already
  // there, give or take a step, need no cut.
  const takingField=phase==='ready'&&player.phase!=='ready'&&(m>1.6||attack||player.phase==='over');
  // Whoever was off the screen a frame ago is simply there now.
  const unseen=player.painted!==painted-1&&player.painted!==painted;
  const reset=!player.phase||phase==='lobby'||player.phase==='lobby'||takingField||unseen||m>4||player.left!==!!motion.left;
  player.left=!!motion.left;
  player.phase=phase;
  player.painted=painted;
  // The mover carries the body after its point in the game and remembers
  // where the shoes stand. Batters and pitchers never leave their marks.
  const mover=player.mover??=createMover(obj);
  const still=pose==='batter'||pose==='swing'||pose==='pitch';
  // A swing turns the body right round and a delivery carries it a long step
  // off the rubber. The next step starts from there, not from the old mark.
  const planted=still||pose==='bunt';
  if(reset)player.astray=null;
  else if(planted!==player.planted){
    if(planted){player.reseat(x,-y,yaw);player.astray=null}
    else{
      const at=player.stance();
      player.reseat(at.x,at.z,at.yaw);
      mover.seat(at.x,at.z,at.yaw,attack&&pose!=='swagger');
      player.astray=attack?null:{x:at.x-x,y:-at.z-y,px:x,py:y};
    }
  }
  player.planted=planted;
  const {astray}=player;
  if(astray){
    // A pitcher takes a few steps to be back where the rules have him.
    const far=Math.hypot(astray.x,astray.y),moved=Math.hypot(x-astray.px,y-astray.py);
    const left=far&&Math.max(0,far-(motion.hurry??1.25)*dt-.4*moved)/far;
    astray.px=x;astray.py=y;astray.x*=left;astray.y*=left;
    x+=astray.x;y+=astray.y;
    if(!left)player.astray=null;
  }
  // Everything in a throw is measured from the line to the target. Look along
  // it from the first moment; the body itself comes round in its own time.
  const thrown=pose==='throw',line=thrown?motion.throw.line:null;
  if(!reset&&line!==null&&line!==player.line){player.reseat(obj.position.x,obj.position.z,yaw);mover.aim(yaw)}
  const flat=pose==='fieldDive'||pose==='dive'||pose==='rise'||pose==='slide';
  if(pose==='fieldDive'){
    // The leap carries them ahead of the rules, the slide lets those catch up.
    const {dx,dy,age}=player.lunge,far=diveLead(age)*(1-(mark?.w??0));
    loft.x=x+dx*far;loft.y=y+dy*far;
    if(far)stayInside(loft,.95);
    ({x,y}=loft);
  }
  if(thrown){
    // It takes a step off the wall to throw, once they have turned round.
    const {at,recovery,set,release}=motion.throw;
    if(reset||line!==player.line){
      loft.x=x;loft.y=y;stayInside(loft,.9);
      player.room={x:loft.x-x,y:loft.y-y};
    }
    const off=ease((at-recovery)/clamp(set-recovery-.3,.12,.5))*(1-ease((at-release-.1)/.6));
    x+=player.room.x*off;y+=player.room.y*off;
  }
  player.line=line;
  if(!attack)settleHands(player,pose,motion,reset?1e3:dt);
  mover.move(dt,x,-y,yaw,{reset:reset||still,flip:motion.left?-1:1,
    // These know which way to face. Anyone else turns into a run.
    hold:thrown||flat||pose==='jump'||pose==='leap'||!!motion.hold||motion.scoop&&motion.near>.02,square:pose==='catch'&&(motion.near>.02||!!motion.reach)||!!motion.lead?.square,jab:!!motion.lead&&motion.dash>.5,shuffle:!!motion.lead?.square,tick:motion.gliding?null:tickTime,late:motion.gliding?0:lateTime,stiff:attack?70:42,rate:flat?26:20,pelvis:thrown?player.pelvis:null,
    dash:motion.dash,ran:motion.ran,top:flat?16:11.5,goal:motion.goal?{x:motion.goal.x,z:-motion.goal.y}:null,
    cap:flat?24:motion.turn??11});
  obj.position.y=fieldHeight(obj.position.x,-obj.position.z);
  obj.visible=true;
  motion.steps=mover.steps;
  motion.reset=reset;
  motion.gaze=phase==='lobby'?null:motion.eyes?eyes.set(motion.eyes.x,motion.eyes.z,-motion.eyes.y):motion.aloft?plate:gaze;
  const seen=headSize(obj);
  if(!player.avatar)player.detail(seen>24);
  player.update(pose,t,progress,attack,0,0,player.batAim,motion);
  const {avatar}=player;
  if(!avatar||offstage)return;
  player.freeHand=pose==='walkup'||pose==='swagger';
  avatar.detail?.(seen*renderer.getPixelRatio());
  avatar.guard(player.guarded);
  avatar.ball(motion.ball||pose==='pitch'&&progress<PITCH_RELEASE||pose==='throw'&&progress<THROW_RELEASE);
  avatar.helmet(player.helmet.visible);
  avatar.mood(motion.smile||motion.show>.12&&motion.show<.95?'happy':'calm');
  // Open fingers to slap a hand or to clap, a fist for the glove.
  // High fives are given with the right hand by everyone; the rest is mirrored
  // for a left-hander.
  const {act,five}=motion,clap=motion.clap>.3,palm=five?.raise>.3||motion.greet>.3?'five':clap?'open':motion.fist>.3||motion.pound>.3?'fist':'relaxed',free=motion.dash>.5&&pose==='idle'&&palm==='relaxed'?'loose':'relaxed';
  const hands=pose==='walkup'?[player.openHand?'open':'relaxed','relaxed']:pose==='swagger'?['relaxed',player.openHand?'open':'relaxed']:act?['relaxed',act.right]:[clap?palm:free,palm==='relaxed'?free:palm];
  avatar.hands(...(motion.left&&!five?hands.reverse():hands));
  avatar.glow(motion.glow??.28);
  avatar.update(t,dt,{height:height*renderer.getPixelRatio()});
}
// The hitter of a home run from contact on: the finish, the look, the stroll
// and what becomes of the bat. s is the time since contact, and `time` the
// match's own clock at that moment.
const lane={};
function strut(g,model,p,plan,s,t,dt,time){
  const {arc,hold,flip,kind}=plan,eye=arc.at(Math.min(s,arc.seats?.t??arc.end.t));
  const motion={windup:0,left:g.batHand==='L',gliding:true,smile:s>hold-.1,eyes:{x:eye.x,y:eye.y,z:Math.max(2.2,eye.z)}};
  if(p.id===localId)motion.stance=g.stance;
  model.trail=reduced.matches?0:1;model.dive=0;
  if(g.pitch)model.batAim=g.pitch.aim;
  // Seen for the second time they have the bat in their hands again.
  if(s<flip&&tossed?.turn===g.turn)tossed=null;
  if(s<hold){
    motion.proud=ease((s-.22)/.36);
    person(model,.935*plan.side,-BATTER_DEPTH,t,'swing',Math.min(.82,swingFinish(s)),0,true,dt,g.phase,motion);
    return;
  }
  // The frame that would step over the moment the bat goes is cut in two.
  const step=(at,dt,t)=>{
    strollAt(plan,at,lane);
    motion.cue={s:at,hold,flip,kind};motion.turn=2.6+6*ease(at-flip);
    person(model,lane.x,lane.y,t,'swagger',0,lane.yaw,true,dt,g.phase,motion);
  };
  const past=s-flip;
  if(past>=0&&past<dt){
    const shown=offstage;
    offstage=true;step(flip-1e-6,dt-past,t-past);offstage=shown;
    const from=model.release(kind),go=1.22*Math.min(1,(flip-hold)/.4);
    from.v[0]+=lane.dx*go;from.v[2]-=lane.dy*go;
    tossed={fall:tumble(from),club:model.club,turn:g.turn,at:time-past};
    step(s,past,t);
  }else step(s,dt,t);
}
// Dirt and dust from slides, dives, braking throws and hard running steps.
function kickUp(g,model,pose,motion,r){
  const {x,z}=model.root.position,y=-z,clay=onClay(x,y),since=g.time-(model.grainAt??-1);
  const {course,speed,landed,push,bank}=model.mover.steps.motion,toss=pose==='throw'?motion.throw:null;
  // Spikes digging in against the run, and the landing of a crow hop.
  const brace=toss&&(toss.at<toss.set-.2&&speed>1.4&&Math.hypot(push,bank)>.2||toss.hop>.25&&landed&&toss.at<toss.set-.1);
  if((speed>1&&(pose==='slide'&&motion.slide?.s>=2||r?.diving&&model.dive>.6)||brace)&&since>(brace?.055:.035)){
    model.grainAt=g.time;
    particles.emit(x,y,.065,brace?4:5,clay,brace?.68:.81);
    if(!brace)particles.puff(x,y,.03,3,clay,{dx:.2*speed*Math.sin(course),dy:-.2*speed*Math.cos(course),spread:1.2,size:.95,life:.95});
  }
  const age=pose==='fieldDive'?model.lunge.age:null;
  if(age!=null&&age>=LAND-.05&&age<GETUP+.04&&since>.03){
    // A burst where the chest lands, then a thinning trail behind the slide.
    const first=age<LAND+.02,{dx,dy}=model.lunge,left=1-(age-LAND)/(GETUP-LAND);
    model.grainAt=g.time;
    particles.emit(x+dx*.35,y+dy*.35,.05,first?13:Math.max(2,Math.round(7*left)),clay,first?1.05:.72);
    // It comes out from under the body, to both sides and behind.
    particles.puff(x-dx*(first?.05:.35),y-dy*(first?.05:.35),.03,first?12:3,clay,
      {dx:dx*(first?1.6:.7),dy:dy*(first?1.6:.7),spread:first?1.9:1.1,size:first?1.05:.85,life:first?1.1:.85});
  }
  // A cleat digging in at speed leaves a wisp behind on the dirt.
  if(landed&&speed>4.6&&onClay(landed.x,-landed.z))
    particles.puff(landed.x,-landed.z,.05,1,true,{spread:.35,size:.5+.05*speed,life:.5});
}
let pausedAt=null,reel=null,tickTime=null,lateTime=0;
// The last moments of the match, for the close-up of an out.
const cutin=createCutin();
let closeup=null,overAt=0;
// A film entered in the middle: everybody runs up to that moment unseen, so
// that nobody is caught standing in mid-stride.
const RUNUP=.6,BEAT=1/30;
let offstage=false;
// The picture cuts to somebody who is on the way already.
function cutTo(model,cut,dt,enter){
  if(model.cue===cut)return;
  model.cue=cut;model.phase=null;
  offstage=true;
  for(let back=RUNUP;back>-BEAT/2;back-=BEAT)enter(dt+back,BEAT);
  offstage=false;
}
function resetMotion(){
  cast.reset();
  umpires?.draw(null);particles.draw(null,0);
  loose.path=tossed=whiff.batter=null;
  for(const m of models.values()){
    m.phase=m.cue=null;m.load=0;m.dive=0;m.jump=m.sink=0;m.plateTime=null;m.grainAt=-1;
    m.diveYaw=0;m.dropping=null;m.lunge=m.took=m.dived=m.astray=m.toss=m.step=m.scoop=null;m.planted=false;m.rise=0;m.lane?.reset();
  }
  corners.fill(-9);elbow.fill(-9);
}
// before(seconds) is the same film that much earlier, or null ahead of its start.
export function playback(g,angle,swingAt,seek,actor,before=()=>null,frames=null){
  if(!g){
    if(!reel)return;
    const saved=reel.saved;reel=null;
    release.copy(saved.release);throwOffset.copy(saved.throwOffset);
    camera.position.copy(saved.position);camera.quaternion.copy(saved.rotation);
    camera.fov=saved.fov;look.copy(saved.look);
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    lastMode=saved.mode;batMode=saved.bat;localId=saved.actor;
    if(!game)placeLobby();
    resetMotion();
    lastPaint=(pausedAt??performance.now())-33;
    draw(performance.now(),true);
    return;
  }
  if(!reel)reel={saved:{actor:localId,release:release.clone(),throwOffset:throwOffset.clone(),
    position:camera.position.clone(),rotation:camera.quaternion.clone(),look:look.clone(),fov:camera.fov,mode:lastMode,bat:batMode}};
  if(!game&&actor){localId=actor;camera.clearViewOffset()}
  const show=g=>{
    if(reel.g?.thrower!==g.thrower)throwOffset.set(0,0,0);
    Object.assign(reel,{g,angle,swingAt,frames,shot:shotOf(frames)});
    draw(g.time*1000,true);
  };
  if(seek){
    resetMotion();lastMode='';lastPaint=null;
    throwOffset.set(0,0,0);
    release.set(0,1.727,-RELEASE_DISTANCE);
    offstage=true;
    for(let back=RUNUP;back>BEAT/2;back-=BEAT){
      const earlier=before(back);
      if(!earlier)continue;
      lastPaint??=earlier.time*1000-33;
      show(earlier);
    }
    offstage=false;
    lastMode='';lastPaint??=g.time*1000-33;
  }
  show(g);
}
export function setPaused(paused){
  const now=performance.now();
  if(paused){pausedAt??=now;return}
  if(pausedAt===null)return;
  phaseStart+=now-pausedAt;overAt+=now-pausedAt;
  shiftBar(now-pausedAt);
  if(prevSwing)prevSwing+=now-pausedAt;
  pausedAt=null;
}
function draw(now,force=false){
  if(!renderer||!width||(reel||pausedAt!==null)&&!force)return;
  if(!reel&&pausedAt!==null)now=pausedAt;
  const shot=!reel&&game?cutin.shot:null;
  if(!shot){
    closeup=null;
    return renderScene(now,force,reel?.g??game,reel?.shot);
  }
  // Cut to the close-up a moment before the out. The match itself goes on.
  // The match stops with the last out. The picture of it runs on.
  const time=game.phase==='over'?game.time+(now-overAt)/1000:presentBall(now,game).time;
  if(closeup!==shot){
    closeup=shot;resetMotion();
    lastPaint=now-(RUNUP+BEAT)*1000;
    offstage=true;
    for(let back=RUNUP;back>BEAT/2;back-=BEAT){
      const earlier=cutin.view(time-back);
      if(earlier)renderScene(now-back*1000,true,earlier,shot);
    }
    offstage=false;lastMode='';
  }
  const past=cutin.view(time);
  if(past)renderScene(now,force,past,shot);
}
// `shot` is the close-up the picture is in, or on the way to.
function renderScene(now,force,game,shot=null){
  const filmed=!!(reel||shot);
  const dt=clamp((now-lastPaint)/1000,0,.1);
  if(!game&&!force&&dt<.055)return;
  if(game&&!force&&!reel)pace(now-lastPaint);
  lastPaint=now;painted++;
  const t=now/1000;
  for(const p of models.values())p.root.visible=false;
  fittings=2;
  cast.hide();mitt.next();
  if(droppedBat)droppedBat.visible=false;
  drop.visible=edge.visible=ball.visible=shadow.visible=meRing.visible=false;
  for(const m of dots)m.visible=false;
  let shown=null;
  if(!game){
    umpires?.draw(null);particles.draw(null,dt);
    for(const [pos,[x,y]] of Object.entries(defaultPositions)){
      const p=pos===selected&&wardrobe&&mine?.look&&cast.fits(mine.look)?cast.find('me',order(pos),mine.look,side,mine.number||order(pos),mine.name):teamPerson(side,pos);
      if(!p.avatar)p.uniformFor();
      p.root.scale.setScalar(pos===selected?1.65:1.32);
      person(p,x,y,t,'idle',0,pos==='C'?Math.PI:0,false,dt,'lobby',pos===selected?waiting(t):{});
      if(pos===selected){
        meRing.visible=true;meRing.position.set(x,pos==='P'?.23:.135,-y);
        meRing.scale.setScalar(1.9+Math.sin(t*3)*.07);meRing.material.color.set(RING);
      }
    }
  }else{
    const g=shown=presentBall(now,game,filmed),late=g.time-game.time;
    tickTime=game.time;lateTime=late;
    if(g.phase==='play'&&g.ballPath){loose.path=g.ballPath;loose.start=g.time-g.elapsed}
    else if(g.phase==='ready'||g.phase==='pitch')loose.path=null;
    const me=g.players.find(p=>p.id===localId);
    if(!me)return;
    const result=g.phase==='result'||g.phase==='over';
    const homer=g.phase==='result'&&/^全壘打/.test(g.message);
    const hit=inPlay(g);
    // Cut on the same authoritative tick as the HUD's pitch marker.
    const punch=strikeoutCloseup(game);
    const walk=g.walkFrom?{...g,elapsed:walkSceneAge(g)}:null;
    const gone=passedAge(g);
    const brushback=g.pitch?.withdraw&&(g.phase==='pitch'||gone!=null||g.phase==='result')&&(!walk||walk.elapsed<0);
    const command=g.swingStart??(reel?reel.swingAt:null);
    const swingAge=!g.swung?null:Math.max(0,command!=null?g.time-command:(now-prevSwing)/1000);
    const dodge=brushback&&!g.bunted&&!g.bunting?
      evasivePose(g.pitch,gone??(result?g.elapsed:g.elapsed-g.pitch.duration),swingAge):null;
    const foul=g.ballPath?.kind==='foul';
    const idle=g.phase==='ready';
    const windup=g.ballPath?.windup||0;
    const preparing=windup>0&&g.elapsed<=windup;
    const recovery=g.ballPath?.recovery||0;
    const delivery=g.windup||.7;
    const readyLoad=idle?ease((g.elapsed-g.duration+delivery)/delivery):0;
    covering=false;
    let arriving=0;
    const faceHome=me.team!==g.batting;
    const ruling=fieldRuling(g);
    // Teammates come out for a run, and for the final out. Whoever made that
    // finishes it first.
    const stroll=homer||g.phase==='play'&&!g.homerTrot?walkOff(g):null,seen=!!stroll&&witness(g);
    const staged=homer?homerScene(g,seen?null:stroll):g.phase==='over'&&!reel?(!shot||g.time>=shot.hit+lastLook(shot)?finale(g,localId):null):reduced.matches?null:runScene(g,ruling);
    const stageAge=staged?.kind==='finale'?finaleAge(g):g.elapsed;
    if(homer)showHomer(g,staged,dt);
    // Keep the point of contact in the batter's view until the ball is
    // about to leave it. Cut earlier on a hard slice or a portrait screen.
    const act=reel?null:activeEntrance(g);
    stageCue=null;
    if(act&&showEntrance(g,act));
    else if(shot&&!staged&&g.time>=shot.from-1e-6)showOut(g,shot,dt);
    else if(staged?.kind==='run')showWelcome(g,staged,dt);
    else if(staged?.kind==='finale')showFinale(staged,stageAge,dt);
    else if(punch)showStrikeout(g);
    else if(foul&&(!batMode||g.ballTime>.15||g.ball.x<-.69||g.ball.x>(camera.aspect<.94?.84:1.45))){
      frameFoul(camera,look,g,width,height);
      lastMode='foul';batMode=false;
    }else if(walk&&walk.elapsed>=0)showWalk(walk);
    else if(ruling&&!homer)showCall(g,ruling);
    // The lens beside the mound goes to them without a detour.
    else if(seen&&!homer&&(!followThrough(g)||reel?.angle==='delivery')){if(g.elapsed<stroll.cut)showStroll(stroll,g.elapsed,dt);else showFlight(g,stroll)}
    else if(!result||!lastMode||reel&&!homer||brushback&&batMode)track(g,me,dt,dodge?.pull);
    const near=!!shot&&lastMode==='call'&&panned===shot;
    umpires?.draw(g,lastMode,dt,camera,shot,near?who=>strays(shot,who):null);
    park.userData.setScore?.(g.score[1],g.score[0],g.inning,g);
    scored=scorers;scorers=0;
    // Runners first: the gloves go where they are.
    bodies.clear();
    for(const p of [...g.players].sort((a,b)=>(b.team===g.batting)-(a.team===g.batting))){
      const attack=p.team===g.batting;
      const batter=attack&&g.batter===p.id;
      const decision=g.umpireCalls?.find(c=>c.runner===p.id&&(c===ruling||g.time-c.at<.64));
      const settling=decision&&g.time-decision.at<(ruling?.75:.24);
      const retired=decision&&{x:decision.rx,y:decision.ry,progress:decision.progress,target:decision.base};
      const onBase=attack&&g.runners.find(rr=>rr.id===p.id);
      // With the ball rolling loose they stay in the box, unless they may run.
      if(batter&&gone!=null&&onBase?.progress>0)passed.left=true;
      const waits=batter&&gone!=null&&!passed.left;
      let r=attack&&!(batter&&(followThrough(g)||brushback&&gone==null)||waits)&&
        (walk?awardRunner(walk,p.id):g.homerTrot?null:onBase||retired);
      const club=g.clubs?.[p.team]??p.team;
      const model=starFor(p,club,p.id===me.id?g.jersey:0)||teamPerson(club,p.pos);
      let glide=null;
      bodies.set(p.id,model);
      // The rules run them round the bases at once. They take their time.
      const proud=batter&&!!stroll&&!homer&&!followThrough(g);
      if(proud){r=null;model.lane?.reset();grounded.delete(p.id)}
      else if(attack)[r,glide]=basePath(g,p,model,r,{walk,onBase,decision,dt});
      // Caught between two bags in a close-up they have a mark of their own.
      const hunted=!!r&&!!shot?.runner&&p.id===shot.call.runner;
      if(hunted){r={...r,sliding:false,diving:false,cheering:false};glide=null;grounded.delete(p.id)}
      // How long ago the one who lays out for the ball left the ground.
      const laid=shot?.dive&&p.id===shot.call.fielder&&(hit||result)&&!followThrough(g)?shot.dive.age+g.time-shot.hit:null;
      // Whoever only took or missed the pitch is still standing at the plate.
      const taken=batter&&g.pitchReview?.atPlate;
      const role=staged&&roleIn(staged,p.id,stageAge);
      if(staged&&!role&&(attack?staged.kind!=='run':staged.kind==='finale'))continue;
      if(attack&&!r&&!role&&!proud&&!waits&&(!batter||hit&&!followThrough(g)||result&&!batMode&&!foul&&!walk&&!punch&&!taken))continue;
      if(g.practice&&g.practice.kind!=='pitch'&&!attack&&!['P','C'].includes(p.pos))continue;
      // The first hitter waits off camera while the defence runs out. On a
      // portrait phone the lens backs through the catcher's spot.
      if(stageCue?.act.kind==='field'?batter:stageCue&&!attack&&p.pos==='C'&&camera.aspect<1)continue;
      if(!attack&&!role&&p.pos==='C'&&((batMode&&!reversed()&&lastMode!=='dugout')||homer&&!(staged?.stroll&&g.elapsed<staged.cut))){
        if(p.id===localId&&!filmed)showMitt(g,model,club,dt);
        continue;
      }
      // Whoever covered or backed up the plate leaves it to them.
      if(!attack&&!role&&staged&&p.y<8&&Math.abs(p.x)<10&&(staged.kind==='run'||g.elapsed>staged.cut))continue;
      const number=g.jersey&&me.team===p.team?jerseyFor(p.pos,me.pos,g.jersey):0;
      if(model.avatar)model.avatar.label?.(number||model.slot,number&&p.id===me.id?p.name:model.surname);
      else if(number)model.uniformFor(number,p.id===me.id?p.name:undefined);
      else model.uniformFor();
      model.root.scale.setScalar(1);
      if(proud){
        strut(g,model,p,stroll,g.elapsed,t,dt,g.time);
        if(!reduced.matches)kickUp(g,model,'idle',{},null);
        continue;
      }
      if(role){
        const winner=role.part==='winner',cut='stage'+role.shot+':'+g.turn;
        // Whoever comes out of the dugout has a cap on. The winners walk in
        // from the field.
        const enter=(early,step)=>{
          const at=roleIn(staged,p.id,stageAge-early,stageAge);
          if(at?.part==='stroll')strut(g,model,p,staged.stroll,at.since,t-early,step,g.time-early);
          else if(at)person(model,at.x,at.y,t-early,'idle',0,at.yaw,attack&&!winner,step,g.phase,{windup:0,gliding:true,smile:true,
            cap:role.part==='mate'&&!g.homerTrot?.some(e=>e.id===p.id)&&!g.scorers?.includes(p.id),
            left:batter?g.batHand==='L':p.id===g.pitcher&&g.throwHand==='L',eyes:at.eyes,five:at.five,clap:at.clap||0,beat:at.beat,fist:at.fist||0});
        };
        cutTo(model,cut,dt,enter);
        enter(0,dt);
        if(!reduced.matches)kickUp(g,model,'idle',{},null);
        continue;
      }
      const location=r||((g.carryBase&&g.holder===p.id)?g.ball:p);
      let {x,y}=batter&&!r?boxSpot(g):location;
      if(!attack){
        // To the edge of the bag and off it again takes a step.
        const aside=model.aside??={x:0,y:0},cover=coverOffset(g,p,aside);
        const dx=(cover?cover.x-p.x:0)-aside.x,dy=(cover?cover.y-p.y:0)-aside.y,far=Math.hypot(dx,dy);
        // Not in the middle of a throw, though. Two pictures within the same
        // tick of the clock are no time apart.
        const part=p.id===g.thrower&&g.elapsed<windup+.4?0:!model.phase||far<=2.6*dt?1:2.6*dt/far;
        aside.x+=dx*part;aside.y+=dy*part;
        x+=aside.x;y+=aside.y;
        // While the picture is about the hitter the catcher stays where the ball
        // was to come, and leaves the plate to them.
        if(p.pos==='C'&&(seen&&!homer||staged?.stroll))[x,y]=defaultPositions.C;
        const on=shot&&runOut(shot,p.id,g.time);
        if(on){loft.x=x+on.x;loft.y=y+on.y;stayInside(loft,.95);({x,y}=loft)}
      }
      // The centre-field broadcast camera looks over second base. Keep a
      // runner or covering infielder from blocking the lens during delivery.
      if(lastMode==='mound'&&y>26&&Math.abs(x)<5)continue;
      let yaw=p.id===g.holder?model.root.rotation.y:Math.atan2(g.ball.x-x,y-g.ball.y);
      let pose='ready', progress=0;
      const toss=attack?null:throwOf(g,model,p);
      let over=null;
      const motion={windup:windup-recovery,quick:delivery<.6,mask:!attack&&p.pos==='C',ball:p.id===g.holder&&!idle&&g.phase!=='throw',gliding:!!glide};
      if(p.id===g.pitcher){
        motion.armSlot=g.armSlot;
        motion.left=g.throwHand==='L';
      // A left-handed hitter stays the same person on the way to first.
      }else if(batter)motion.left=g.batHand==='L';
      if(!r||model.phase==='lobby'||idle&&model.phase==='result')model.dive=0;
      if(!attack){
        const height=p.jump||0;
        model.jump=height+((model.jump||0)-height)*Math.exp(-dt*45);
        if(model.jump<.005)model.jump=0;
        // The knees take the landing: down at once, and up again as slowly as
        // the legs come back to them.
        const left=p.sink||0,dip=left>.74?ease((1-left)/.26):ease(left/.74);
        model.sink=dip+((model.sink||0)-dip)*Math.exp(-dt*38);
        if(model.sink<.005)model.sink=0;
        motion.sink=model.sink;
      }
      if(r){
        pose=glide?.slide&&(!glide.up||glide.slide.pop)?'slide':'idle';
        if(pose==='slide'){
          const {n,s,pop}=glide.slide,end=bag(n);
          motion.slide={end:{x:end.x,z:-end.y},s,pop,flat:n===4};
        }
        for(let n=1;n<4;n++){const at=bag(n);if(Math.hypot(at.x-r.x,at.y-r.y)<1.8)motion.bag={x:at.x,z:-at.y}}
        if(batter&&!walk){
          // The bat comes along for the first step. By the clock of the match,
          // so that everybody sees it leave the hand at the same moment.
          if(model.planted)model.dropping=g.time-(g.phase==='play'?Math.max(0,g.elapsed-(g.bunted?.15:.19)):0);
          if(model.dropping!=null&&g.time>=model.dropping){motion.drop=g.time-model.dropping;motion.bunted=g.bunted}
        }
        const start=g.stealReport?.from;
        motion.plant=glide?.fell||hunted?0:stealPlant(start,r,decision,g.time);
        // Flat out to the bag, and down in the first strides of it.
        if(r.stealing&&start!=null){
          motion.dash=1-motion.plant;
          motion.ran=Math.hypot(r.x-bag(start).x,r.y-bag(start).y)-g.stealReport.lead;
        }else if(glide&&!hunted){motion.dash=glide.dash;motion.ran=glide.ran}
        if(motion.dash){
          // They turn to where they are going at once, not when they get going.
          const back=r.target<r.progress,at=Math.min(3,back?Math.ceil(r.progress)-1:Math.floor(r.progress)),a=bag(at),b=bag(at+1),way=back?-1:1;
          yaw=Math.atan2(way*(b.x-a.x),way*(a.y-b.y));
        }
        if(glide?.yaw!=null)yaw=glide.yaw;
        if(motion.plant){
          const from=bag(start),end=bag(start+1);
          yaw=Math.atan2(end.x-from.x,from.y-end.y);
        }
        if(!hunted&&!glide?.slide)motion.lead=takeLead(model.off??=newLead(),g,r,dt,bag,!model.phase||model.phase==='lobby'||model.phase!=='ready'&&model.phase!=='pitch');
        if(motion.lead?.square)yaw=motion.lead.yaw;
        if(r.diving){
          const end=bag(Math.min(Math.ceil(r.progress),r.target));
          const remaining=Math.hypot(end.x-r.x,end.y-r.y);
          if(remaining>.05)model.diveYaw=Math.atan2(end.x-r.x,r.y-end.y);
          model.dive=Math.min(1,Math.max((model.dive||0)+dt*5,1-remaining/1.6));
          pose='dive';yaw=model.diveYaw;progress=model.dive;
        }else if(glide?.down==='slide'&&glide.up&&!glide.slide.pop){
          pose='getup';progress=glide.up;
        }else if(glide?.down==='dive'){
          // Off the chest on a hand and a knee, and stand on the bag.
          pose='rise';model.dive=0;
          motion.age=GETUP+(UPRIGHT-GETUP)*glide.up;
          motion.back=.78*(1-ease(glide.up/.85));
        }else if(model.dive){
          // Out of the rules' hands before the lane had them.
          model.dive=Math.max(0,model.dive-dt*4);
          pose='dive';yaw=model.diveYaw;progress=model.dive;
        }
      }else if(batter){
        model.dropping=null;
        if(tossed?.turn===g.turn)tossed=null;
        if(p.id===localId)motion.stance=g.stance;
        if(punch){
          motion.lowerBat=ease((g.elapsed-.161)/.512);
          motion.retired=true;
        }
        if(walk)motion.lowerBat=ease((walk.elapsed-.1)/.445);
        if(gone!=null&&g.strikes===3)motion.lowerBat=ease((gone-.42)/.7);
        yaw=0;
        pose='batter';
        model.trail=0;
        if(dodge){
          motion.avoid=dodge.avoid;
          motion.withdraw=dodge.withdraw;
          motion.trackY=dodge.trackY;
        }
        if(dodge&&!g.swung){
          model.load=dodge.load;
          pose='swing';progress=model.load;
        }else if((g.bunting||g.bunted)&&!punch){
          pose='bunt';
          model.load=0;
          if(g.bunting||g.buntAim)model.batAim=g.buntAim;
          if(g.bunted)progress=clamp(g.elapsed/.12,0,1);
        }else if(g.swung){
          const elapsed=swingAge;
          // A clean miss leaves only a faint sweep; contact lights it up.
          model.trail=reduced.matches?0:touchedBall(g)?1:.4;
          const touched=foul||followThrough(g);
          model.batAim=(touched||g.batContact)&&g.pitch?g.pitch.aim:g.swingAim;
          const normal=(1-SWING_POINT)*g.pitch.duration;
          if(dodge){
            model.load=dodge.load;
            model.plateTime=normal;
          }else if(g.phase==='pitch'){
            const lead=elapsed+g.pitch.duration-g.elapsed;
            // Derive the starting load from the command, even on a cold seek.
            // A direct seek and continuous playback must have the same pose.
            const u=clamp(1-lead/g.pitch.duration,0,1);
            model.load=.045*(1-ease(u/.56))+battingLoad(u);
            model.plateTime=lead<.44*g.pitch.duration?Math.max(normal,lead):normal;
          }
          const age=g.batContact?Math.max(elapsed,normal+g.elapsed-g.pitch.duration):elapsed;
          const load=model.load||0,plate=model.plateTime??normal;
          const past=touched?g.ballTime??g.elapsed:age-swingContact(load,plate);
          // After strike three there is no stance to go back to.
          const beaten=past>=0&&(punch||gone!=null&&g.strikes===3);
          if(beaten){motion.lowerBat=0;motion.beaten=past}
          progress=past<0?swingPhase(load,age,plate):beaten?swingBeaten(past):swingSettle(past);
          if(past>=0)Object.assign(whiff,{batter:g.batter,at:g.time-past,film:reel?.frames??null});
          if(progress<1)pose='swing';
        }else{
          if(g.phase==='pitch'){
            const u=g.pitch.progress;
            model.load=.045*(1-ease(u/.56))+battingLoad(u);
            motion.trackY=clamp(g.pitch.where[1],-1,1)*ease(u/.44);
          }else if(result||gone!=null){
            // The stride is down whether they swing or not. They hold it, see
            // the call and come back up.
            const load=battingLoad(1),rest=g.pitch?ease(((gone??g.elapsed)-.2)/.62):1;
            model.load=rest<1?load:0;motion.rest=rest;
          }else{
            model.load=.045*readyLoad;model.plateTime=null;
            const since=idle?whiffAge(g):null;
            if(since!=null){pose='swing';progress=swingSettle(since);motion.still=readyLoad}
          }
          if(model.load&&pose==='batter'){pose='swing';progress=model.load;}
        }
      }else if(p.id===g.pitcher&&(idle||g.phase==='pitch'||walk||result&&g.pitch&&g.pitchReview?.atPlate)){
        yaw=0;pose='pitch';
        progress=walk&&!g.pitch?0:pitchPhase(g);
        // Once the follow-through has come to rest the pitcher steps back
        // onto the rubber, in time for the next wind-up.
        const before=g.duration-g.elapsed-delivery-.34;
        if(result?g.pitch&&g.elapsed>.3:idle&&model.astray&&before>0){
          pose='ready';
          if(idle)motion.hurry=Math.max(1.25,Math.hypot(model.astray.x,model.astray.y)/before);
        }
      // Even one who was out of the picture gets up from the squat.
      }else if(p.pos==='C'&&(!hit||followThrough(g)||g.phase==='play'&&gone<.06)&&(!result||g.pitchReview?.atPlate||walk||punch)){
        pose='catcher';yaw=Math.PI;
        // In a fresh seek the catcher is still braced at contact. Track
        // the departing ball with the eyes before rising from the squat.
        const rise=punch?.57*ease((g.elapsed-1.02)/.73):walk?ease((walk.elapsed-.27)/.56):
          hit||foul?ease(((g.ballTime??g.elapsed)-.046)/.24):0;
        // Back into the squat for the next pitch, not dropped into it.
        motion.rise=model.rise=model.phase&&rise<model.rise?Math.max(rise,model.rise-2.2*dt):rise;
        if(g.pitch){
          const reach=ease((g.pitch.progress-.47)/.51)*(result?1-ease(g.elapsed/.52):1);
          const [mx,my]=p.bot?g.pitch.aim:mittOf(g);
          motion.gloveX=-.30*mx*reach;
          motion.gloveY=.86+(.42*my-.042)*reach;
        }
      }
      else if(p.id===shot?.call.fielder&&(hit||result)&&!followThrough(g)&&(laid==null||laid>=SHOWN)){
        // The one this close-up is about.
        const {call,meet,face,way}=shot,since=g.time-shot.hit,at=model.root.position;
        pose='act';motion.gliding=motion.hold=true;
        motion.mark=markOf(shot.fielder,shot,g.time+LAG.fielder);
        let toward=yaw;
        if(shot.kind==='catch'){
          // After a dive the ball is all there is left to put away.
          const t=laid?1.2+laid-SHOWN:since,going=motion.mark&&since>0?shot.fielder(since):null;
          const up=shot.leap!=null?(g.time-shot.leap)/AIR:9;
          if(up>-.18&&up<1){pose='leap';motion.act=leapAt(since,up,played,shot.rise)}
          else motion.act=catchAt(t,{height:shot.leap!=null?1.95:meet?.z??1,way:laid?'knock':way,speed:laid?0:shot.speed,side:shot.side,landed:up<9&&up>=1?(up-1)*AIR:null},played);
          if(meet&&since<.3){
            // Once it is in, the glove goes where the body goes.
            const from=going&&{x:going.x,y:going.y},first=going&&shot.fielder(0);
            motion.reach={x:meet.x+(from?from.x-first.x:0),y:meet.z,z:-meet.y-(from?from.y-first.y:0)};
          }
          toward=face&&t<.34?Math.atan2(face.x,-face.y):seenFrom(at,Math.atan2(-at.x,-at.z-(OUTER.has(p.pos)||y<1?18:0)));
          // On the move the body goes where the legs go.
          const {speed,course}=model.mover?.steps.motion??{speed:0};
          if(shot.fast)motion.hold=pose==='leap';
          if(t>.5&&speed>.5)toward=course;
          motion.turn=t<.34?11:4.6;
        }else{
          const prey=bodies.get(call.runner),low=shot.low||=grounded.has(call.runner);
          motion.act=tagAt(since,{low,way,speed:shot.speed},played);
          if(prey){
            // From one limb to the next the glove slides, it does not jump.
            const {x:px,z:pz}=prey.root.position;
            touchPoint(prey,model,low).sub(spot.set(px,0,pz));
            if(touched.shot!==shot){touched.shot=shot;touched.at.copy(touch)}
            else touched.at.lerp(touch,1-Math.exp(-dt*24));
            const tx=px+touched.at.x,ty=touched.at.y,tz=pz+touched.at.z;
            motion.reach={x:tx,y:ty,z:tz};
            toward=since<.34?Math.atan2(tx-at.x,tz-at.z):seenFrom(at,Math.atan2(-at.x,-at.z-(call.base===4||y<9?18:9)));
            if(shot.runner&&since<0)toward+=swing(turnWith(shot,since+.08),toward)*(1-ease((since+.2)/.2));
          }
          motion.turn=since<.12?11:since<.34?7:4.2;
        }
        yaw=toward;
        motion.ball=played.inHand>.5;
      }
      else if(toss?.live){
        pose='throw';
      }else if(laid==null?diving(model,p,g.time,late):laid>0){
        // The close-up has its own clock for it.
        if(laid)model.lunge={...shot.dive,age:laid,progress:1,at:g.time,x:p.x,y:p.y};
        const {dx,dy}=model.lunge,age=laid||downClock(model.lunge.age,model.lunge.down);
        pose='fieldDive';
        motion.age=age;motion.proud=!!laid;
        model.dived={at:g.time,turn:g.turn};
        // The chest opens towards home plate.
        motion.open=(laid?shot.lens.ay*dx<shot.lens.ax*dy:x*dy<y*dx)?-1:1;
        yaw=Math.atan2(dx,-dy);
        // Back up on a knee they already look for the throw. When it is over
        // they turn to the lens a little.
        const up=laid?ease((age-1.12)/.46):ease((age-.6)/.36);
        if(up){
          const to=bag(OUTER.has(p.pos)?2:1),at=model.root.position;
          yaw+=laid?clamp(swing(Math.atan2(goal.x-at.x,goal.z-at.z),yaw),-.6,.6)*up:clamp(swing(Math.atan2(to.x-x,y-to.y),yaw),-1.2,1.2)*up;
        }
        if(laid){
          const {meet}=shot,left=shot.hit-g.time;
          if(left>-.02){motion.reach={x:meet.x,y:meet.z,z:-meet.y};motion.reaching=1-ease((left-.03)/.2)}
        }else{
          const taken=takeBall(g,model,p,ruling);
          if(taken){
            motion.reach=taken.reach;
            motion.reaching=1-ease((taken.meet.in-.03)/.22);
          }
        }
      }else if(model.jump){
        pose='jump';progress=model.jump;
      }else{
        const fieldCall=g.umpireCalls?.find(c=>c.fielder===p.id&&(c===ruling||g.time-(c.receivedAt??c.at)<.64));
        const receiving=g.receiver===p.id,low=fieldCall&&(fieldCall.diving||fieldCall.sliding||grounded.has(fieldCall.runner));
        const gap=Math.hypot(g.ball.x-x,g.ball.y-y);
        const picking=g.phase==='play'&&gap<4.7&&g.ball.z<2.6&&laid==null;
        const pickup=g.pickup?.id===p.id&&g.holder===p.id?g.pickup:null;
        // Run with the arms and reach for the ball only over the last steps.
        const close=1-ease((gap-1.1)/2.5);
        const taken=attack||receiving||laid!=null?null:takeBall(g,model,p,ruling),meet=taken?.meet;
        over=taken;
        if(meet){
          // The glove is there before the ball, and square to where it comes from.
          pose='catch';
          motion.reach=taken.reach;
          // At a full sprint the arms keep pumping until the last moment.
          const calm=1-.42*Math.min(1,(model.mover?.steps.motion.speed??0)/7);
          // Getting down to a hop takes longer than putting out an arm.
          motion.reaching=1-ease((meet.in-.05)/((meet.fly?.5:.34+.2*(1-ease(meet.z/.7)))*calm));
          motion.near=Math.max(motion.reaching,p.glove?.6:0);
          motion.gloveY=meet.z;
          motion.gloveX=taken.side;
          if(p.id!==g.holder&&taken.yaw!=null)yaw=taken.yaw;
          motion.scoop=scoopOf(g,model,p,taken,dt);
          if(motion.scoop)motion.near=lowered(motion.scoop.t,motion.scoop.speed);
        }else if(!attack&&!receiving&&(motion.scoop=scoopOf(g,model,p,null,dt))){
          // It is in. Up with it, and both hands to the belt.
          const {t}=motion.scoop,up=ease((t-.05)/AWAY);
          pose='catch';motion.near=1-up;motion.secure=up;motion.gloveY=1.13;
        }else if(receiving||picking||fieldCall||p.glove||p.id===g.holder){
          pose='catch';
          motion.near=receiving||picking?Math.max(close,p.glove?.6:0):fieldCall?1:p.id===g.holder?0:.6;
          if(receiving){
            const {from,to,height,wide}=g.ballPath;
            yaw=Math.atan2(from.x-x,y-from.y);
            motion.gloveY=height==null?1.15:clamp(height,.2,2);
            // Reach for one that is off the mark.
            if(height!=null)motion.gloveX=clamp((wide?.6:1)*(Math.cos(yaw)*(to.x-x)+Math.sin(yaw)*(to.y-y))-.1,-.8,.8);
          }else if(fieldCall?.kind==='safe'&&fieldCall.receivedAt!=null){
            const age=g.time-fieldCall.receivedAt;
            const reach=ease(age/.18)*(1-ease((age-.38)/.45));
            yaw=Math.atan2(fieldCall.rx-x,y-fieldCall.ry);
            motion.gloveY=1.15-reach*(low ? .90 : .62);
            motion.secure=ease((age-.7)/.4);
          }else if(fieldCall?.kind==='out'&&Math.hypot(fieldCall.rx-x,fieldCall.ry-y)<1.5){
            // Sweep across the runner's path as the umpire makes the call.
            const age=g.time-fieldCall.at,reach=ease((age+.02)/.1)*(1-ease((age-.23)/.31));
            yaw=Math.atan2(fieldCall.rx-x,y-fieldCall.ry);
            motion.gloveY=1.08-reach*(low?.88:.57);
            motion.secure=ease((age-.5)/.4);
          }else if(fieldCall?.kind==='out'){
            // A force at the bag needs no tag. Show the ball.
            motion.gloveY=1.15;
            motion.secure=ease((g.time-fieldCall.at-.2)/.35);
          }else if(pickup||fieldCall?.kind==='catch'){
            // Bring it in from where the glove met it.
            const {took}=model,age=g.time-(pickup??fieldCall).at-(took?.span??0),z=took?.z??(pickup??g.ball).z;
            const tuck=ease(age/(pickup?.26:.42));
            motion.gloveY=z+((pickup?1.13:1.19)-z)*tuck;
            motion.gloveX=(took?.side??0)*(1-tuck);
            motion.near=1-tuck;
            motion.secure=ease((age-.12)/(pickup?.3:.4));
            if(!pickup&&g.phase==='result'){
              // That is the out. Face the infield, and after a dive hold the
              // ball up for the umpire.
              if(age>.2)yaw=Math.atan2(-x,y);
              const show=model.dived?.turn===g.turn?ease((g.time-model.dived.at-.06)/.34):0;
              motion.trophy=show;
              motion.secure*=1-show;
              motion.gloveY+=(1.94-motion.gloveY)*show;
            }
          }else if(picking){
            motion.gloveY=g.ball.z;
          }else if(p.id===g.holder)motion.secure=1;
        }
        // A look into the glove, then up again.
        if(p.id===g.holder||fieldCall?.kind==='catch'){
          const since=g.time-(pickup??fieldCall)?.at;
          motion.aloft=!(since<.62);
        }
        // Down on the balls of the feet for the pitch, up again to read the hit.
        if(!attack&&pose==='ready')motion.set=(OUTER.has(p.pos)?.55:1)*(idle?readyLoad:g.phase==='pitch'?1:g.phase==='play'?1-ease((g.elapsed-.1)/.4):0);
      }
      if(toss&&(pose==='throw'||pose==='ready')){
        pose='throw';yaw=toss.yaw;
        progress=progressAt(toss.stage);
        motion.throw=toss.clock;
      }
      if(r&&ruling&&ruling.runner===p.id&&!settling&&ruling.approach&&glide?.yaw==null){
        const toward=bag((ruling.base+3)%4),b=bag(ruling.base);
        yaw=Math.atan2(b.x-toward.x,toward.y-b.y);
      }
      if(hunted){
        const {x:nx,y:ny}=shot.runner(g.time-shot.hit+LAG.runner+.05);
        motion.mark=markOf(shot.runner,shot,g.time+LAG.runner);motion.gliding=true;
        yaw=Math.atan2(nx-motion.mark?.x,motion.mark?.y-ny)||yaw;
        // Inside the diamond is on the left of whoever runs on.
        motion.dodge=dodgeAt(g.time-shot.hit,(shot.nx*-shot.dy+shot.ny*shot.dx>0?1:-1)*(motion.left?-1:1),flinch);
        motion.turn=5;
      }
      if(laid!=null&&!motion.mark){
        // Whoever dives leaves the ground where the ball will find the mitt.
        motion.mark=markOf(shot.fielder,shot,g.time+LAG.fielder);motion.gliding=true;
      }
      if(stageCue?.act.ids.includes(p.id)){
        const cut=act.from+':'+g.turn;
        // The catcher shows their face first and puts the mask on for the game.
        const enter=(early,step)=>{
          const cue=entrancePose(g,act,p,early);
          person(model,cue.x,cue.y,t-early,cue.pose,0,cue.yaw,attack,step,g.phase,
            {...motion,...cue.motion,gliding:true,mask:false,ball:false,left:attack?g.batHand==='L':motion.left,glow:stageCue.glow});
        };
        cutTo(model,cut,dt,enter);
        enter(0,dt);
        continue;
      }
      // Leave the stage on a cut, not on a blend across two camera angles.
      if(model.cue&&idle){model.cue=null;model.phase=null}
      if(!attack){
        const {x:dx,y:dy}=stepOver(model,over,p.id===g.holder&&g.time-(model.took?.at??-9)<.25||p.id===g.thrower&&g.elapsed<windup+.2,dt);
        if(dx||dy){loft.x=x+dx;loft.y=y+dy;stayInside(loft,.9);({x,y}=loft)}
      }
      if(attack)model.low=pose==='slide'||pose==='dive'||pose==='rise'||pose==='getup'?1:0;
      person(model,x,y,t,pose,progress,yaw,attack,dt,g.phase,motion);
      // The lens goes along with whoever is introduced. Nobody stands in its way.
      if(stageCue&&Math.hypot(camera.position.x-x,camera.position.z+y)<1.35)model.root.visible=false;
      if(near&&p.id!==shot.call.fielder&&p.id!==shot.call.runner&&strays(shot,model))model.root.visible=false;
      if(batter&&walk&&walk.elapsed>=leaveBox)dropBat(model.club,walk.elapsed-leaveBox,handSign(g.batHand));
      else if(motion.drop>=dropAt(g.bunted)&&tossed?.turn!==g.turn)tossed=letGoOf(g,model,model.dropping+dropAt(g.bunted));
      if(!reduced.matches)kickUp(g,model,pose,motion,r);
      if(idle&&p.id===g.pitcher)model.releasePoint.getWorldPosition(release);
      if(p.id===g.receiver&&!g.ballPath.wide&&Math.hypot(x-g.ballPath.to.x,y-g.ballPath.to.y)<1.52){
        covering=true;
        model.glove.getWorldPosition(receivePoint);
      }
      const acted=!!motion.act||laid!=null;
      if(acted){
        model.glove.getWorldPosition(leather);
        model.releasePoint.getWorldPosition(heldPoint);
        heldPoint.lerpVectors(leather,heldPoint,motion.act?.inHand??0);
        if(shot.kind==='tag'?ruling:g.time>=shot.hit){ball.position.copy(heldPoint);ball.visible=true;ball.scale.setScalar(.68)}
      }else if(ruling?.fielder===p.id){
        model.glove.getWorldPosition(ball.position);ball.visible=true;
        const left=ruling.kind==='catch'?finishFlight(ball.position,g,model,{...g.ball,at:ruling.at}):0;
        ball.scale.setScalar(.7+left*Math.max(0,camera.position.distanceTo(ball.position)*.092-.7));
      }
      const windingThrow=preparing&&p.id===g.thrower;
      if(!acted&&(p.id===g.holder&&!idle||windingThrow)){
        model.releasePoint.getWorldPosition(heldPoint);
        const pickup=g.pickup;
        if(g.stealReport&&g.umpireCalls?.some(c=>c.fielder===p.id&&c.receivedAt!=null)){
          model.glove.getWorldPosition(heldPoint);
        }else if(pickup?.id===p.id){
          model.glove.getWorldPosition(glovePoint);
          // Keep a diving catch in the glove until the fielder is back up.
          // A queued short toss still transfers the ball before release.
          const tuck=ease((g.time-Math.max(pickup.readyAt,pickup.at+(model.took?.span??0))-.06)/.19);
          const transfer=windingThrow&&model.toss?ease(((model.toss.stage??0)-.25)/.6):0;
          heldPoint.lerp(glovePoint,1-Math.max(tuck,transfer));
          if(pickup.from==='play')arriving=finishFlight(heldPoint,g,model,pickup);
        }
      }
      if(windingThrow){
        throwOffset.copy(heldPoint);
        throwOffset.x-=g.ball.x;throwOffset.y-=g.ball.z;throwOffset.z+=g.ball.y;
      }
      if(!filmed&&!stageCue&&p.id===(attack&&g.runControl?.id||localId)&&!batMode&&!homer&&!foul&&!punch&&lastMode!=='call'){
        meRing.visible=true;meRing.scale.setScalar(1.14);
        meRing.position.copy(model.root.position);meRing.position.y+=.135;
        // Grey while they have no say over their legs.
        meRing.material.color.set(!attack&&stuck(p)?0xa7afb8:RING);
      }
    }
    // By the time they come home whoever bats next has picked it up.
    if(!walk&&!(staged&&(staged.kind!=='homer'||g.elapsed>=staged.cut)))tossBat(g);
    particles.draw(reduced.matches?null:g,dt);
    if(!filmed&&g.landing&&!result){
      drop.visible=edge.visible=true;
      drop.position.set(g.landing.x,.22,-g.landing.y);edge.position.copy(drop.position);
      drop.scale.setScalar(1+.1*Math.sin(t*9));edge.scale.copy(drop.scale);
    }
    if(idle&&g.winding){
      ball.rotation.set(.83,.51*handSign(g.throwHand),-.27,'XYZ');
      ball.position.copy(release);ball.visible=true;
      ball.scale.setScalar(.68);
    }
    const rebounding=g.phase==='result'&&(g.pitch?.bodyHit||g.pitch?.loose);
    // In a close-up it flies until the leather has it, whatever the rules say.
    const aloft=shot?.path&&(hit||result)?shot.hit-g.time:null;
    if(aloft!=null?aloft>0:!punch&&(!result&&!idle||foul||g.ballPath?.homeRun||rebounding)){
      ball.visible=shadow.visible=true;
      const b=aloft?shot.ball(g.time):g.ball,path=aloft?shot.path:g.ballPath;
      const travel=aloft?g.time-shot.start:g.ballTime??g.elapsed;
      if(g.phase==='pitch')pitchPosition(ball.position,b);
      else fieldPosition(ball.position,b,path,travel);
      if(aloft)ball.position.lerp(leather,1-ease(aloft/.05));
      else if(g.holder)ball.position.copy(heldPoint);
      const dist=camera.position.distanceTo(ball.position);
      let scale=(g.holder||preparing) ? .68 : g.phase==='pitch' ? .77+dist*.032 : Math.max(.82,dist*.092);
      if((g.phase==='pitch'||rebounding)&&lastMode==='mound'){
        scale=Math.max(.87,dist*Math.tan(camera.fov*Math.PI/360)*Math.max(10/height,.012)/.055);
      }
      if(g.phase==='pitch')scale=.68+(scale-.68)*ease(g.elapsed/.052);
      if(arriving)scale+=(Math.max(.82,dist*.092)-scale)*arriving;
      if(path?.homeRun){
        const left=path.homeRun.seats-travel;
        shadow.visible=false;
        scale=dist*Math.tan(camera.fov*Math.PI/360)*Math.max(.014,12/height)/.055*ease(left/.055);
        ball.visible=left>0;
      }
      if((lastMode==='follow'||hit&&lastMode==='homer')&&!g.holder&&!preparing)scale=Math.max(.82,dist*Math.tan(camera.fov*Math.PI/360)*Math.max(11/height,.013)/.055);
      if(foul){
        // Maintain a readable white ball over the seats on small screens.
        // Only a ball that actually reaches the crowd sinks out of sight.
        if(!batMode)scale=Math.max(scale,dist*Math.tan(camera.fov*Math.PI/360)*Math.max(12/height,.015)/.055);
        if(path.seatsAt!=null){
          scale*=1-ease((travel-path.seatsAt+.04)/.12);
          ball.visible=scale>0;
          shadow.visible=travel<path.wallAt;
        }
      }
      const ground=path?fieldHeight(b.x,b.y):.006;
      // The distant ball is enlarged for readability. Keep its lower edge
      // above the turf and mound, and stop its spin when the roll ends.
      if(path||rebounding)ball.position.y=Math.max(ball.position.y,ground+ball.geometry.parameters.radius*scale);
      if(!path?.launch&&!g.holder&&!preparing){
        if(path&&path.kind==='throw'){
          const dx=b.x-path.from.x,dy=b.y-path.from.y;
          ball.rotation.set(Math.hypot(dx,dy)/.13,-Math.atan2(path.to.x-path.from.x,path.to.y-path.from.y),0,'YXZ');
        }else if(path||rebounding?.from){
          const {from}=path||rebounding,dx=b.x-from.x,dy=b.y-from.y;
          ball.rotation.set(-Math.hypot(dx,dy)/.09,-Math.atan2(dx,dy),0,'YXZ');
        }else if(g.phase==='pitch'){
          const spin=g.elapsed*(g.pitch.type==='split'?19:44);
          const roll=g.pitch.type==='curve'?-1:1;
          ball.rotation.set(.83+spin*roll,(.51+spin*.23)*handSign(g.throwHand),-.27+spin*.12,'XYZ');
        }else ball.rotation.set(t*17,t*6,t*10,'XYZ');
      }
      ball.scale.setScalar(scale);
      shadow.position.set(ball.position.x,ground+.009,ball.position.z);
      shadow.material.opacity=.34/(1+Math.max(0,b.z)*.24);
      shadow.scale.setScalar(scale*.62);
      if(ball.visible&&!g.holder&&!reduced.matches){
        for(let i=dots.length-1;i>=0;i--){
          const m=dots[i];
          m.scale.setScalar(scale*(.87-i*.095));
          if(g.phase==='pitch'){
            const at=g.elapsed-.006*(i+1);
            m.visible=at>0;
            const tail=pitchFlight(g.pitch,at);
            pitchPosition(m.position,tail.ball);
          }else if(path){
            // Sample a fixed stretch of time on this path only. Copying
            // previous screen positions leaves gaps and stale pitch trails.
            const at=travel-(foul?.009:.015)*(i+1);
            if(at<=windup)continue;
            const tail=liveBallAt(path,at);
            const radius=m.geometry.parameters.radius*m.scale.x;
            fieldPosition(m.position,tail,path,at);
            m.position.y=Math.max(m.position.y,fieldHeight(tail.x,tail.y)+radius);
            m.visible=m.position.distanceTo(ball.position)>ball.geometry.parameters.radius*scale;
          }
        }
      }
    }
    if(!filmed)locatePlay(g,me);
    else if(!reel)for(const el of [...fieldButtons,ballEdge])if(!el.hidden)el.hidden=true;
    if(!filmed&&faceHome&&g.phase==='play'&&g.landing){
      const distance=Math.hypot(g.landing.x-me.x,g.landing.y-me.y);
      const hint=$('#hint');
      const message=g.loose&&me.pos!=='C'?'捕手漏接！'+(me.pos==='P'?'快去補本壘':'守好壘包'):g.loose&&me.sink&&g.elapsed<.9?'漏接！轉身找球…':
        stuck(me)||(g.loose?'漏接！快去撿球  ·  距離 '+Math.round(distance)+' 公尺':distance<3.5?'按住接球鍵！':'移向橘圈  ·  距離 '+Math.round(distance)+' 公尺');
      if(hint.textContent!==message)hint.textContent=message;
    }
  }
  gaze.copy(ball.visible?ball.position:plate);
  if(offstage)return;
  cast.settle();
  effects(!park.indoors&&!reduced.matches&&game?.phase==='result'&&(lastMode==='homer'||lastMode==='homerTrot')?game.elapsed:0);
  if(!reduced.matches){
    const cheer=game&&(game.phase==='result'&&/安打|全壘打|三振|接殺|得分|盜壘成功/.test(game.message)?1:
      game.phase==='play'||game.phase==='throw'?.76:game.phase==='foul'||game.phase==='pickoff'?.34:0);
    park.userData.cheer?.(t,cheer||0,dt);
  }else park.userData.cheer?.(0,0,1);
  lights.follow(camera,game?lastMode:'lobby',look);
  broadcast(scene,camera,game?lastMode:'lobby',quality==='high');
  showRunner(now,game&&shown,game?.players.find(p=>p.id===localId),filmed,dt);
}
// `ahead`: how far the clock of the rules has run on since. Returns how many
// seconds the picture is behind this state.
export function frame(g,id,ahead=0) {
  if(!g){
    game=null;cutin.reset();lastMode='';view=0;fieldYaw=0;fieldPitch=0;fieldSpin=0;pendingSwing=false;stageCue=null;localId=undefined;
    if(renderer){resize();park.userData.setScore?.(0,0,1);}
    return 0;
  }
  if(g.phase==='ready'&&game&&(game.phase==='result'||game.phase==='over')){
    fieldYaw=0;fieldPitch=0;
  }
  {
    const start=performance.now()-(g.elapsed+ahead)*1000;
    if(game?.phase!==g.phase||game.ballPath?.kind!==g.ballPath?.kind||game.carryBase!==g.carryBase||g.elapsed<game.elapsed){
      phaseStart=start;shownTime=g.elapsed;
      throwOffset.set(0,0,0);
    }else if(Math.abs(start-phaseStart)>100)phaseStart=start;
    else phaseStart+=(start-phaseStart)*.12;
  }
  if(g.phase==='over'&&game?.phase!=='over')overAt=performance.now();
  if(g.swung&&!game?.swung&&!pendingSwing)prevSwing=performance.now();
  if(g.swung||g.phase!=='pitch')pendingSwing=false;
  if(!game){camera.clearViewOffset();lastMode='';}
  game=g;localId=id;
  return cutin.take(g);
}
// `quiet` settles once the player's own outfit is in. The club players' photos
// and the turf only start downloading then.
export function init(positions,quiet=Promise.resolve()){
  defaultPositions=positions;
  umpires??=makeCrew(scene,bag,{robe:clubhouse.robe,size:obj=>headSize(obj)*renderer.getPixelRatio()});
  renderer=new T.WebGLRenderer({canvas:dom,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  // The neutral curve keeps both kits, the clay and every skin tone true to
  // their painted colours and only rolls off the highlights.
  renderer.toneMapping=T.NeutralToneMapping;
  renderer.shadowMap.enabled=true;
  // r183 folds PCFSoftShadowMap into PCFShadowMap: a rotated Vogel disk of
  // hardware-filtered taps, softened by shadow.radius in lighting.js.
  renderer.shadowMap.type=T.PCFShadowMap;
  setAnisotropy(renderer.capabilities.getMaxAnisotropy());

  broadcast=createBroadcast(renderer);
  inset=createInset(renderer);
  park=createGrounds(scene,renderer.capabilities.getMaxAnisotropy(),quiet,stadium);
  cardRenderer=new T.WebGLRenderer({alpha:true,antialias:true});
  cardRenderer.setPixelRatio(Math.max(2,Math.min(devicePixelRatio,3)));
  cardRenderer.outputColorSpace=T.SRGBColorSpace;
  cardRenderer.toneMapping=T.NeutralToneMapping;
  cardRenderer.toneMappingExposure=1;
  lights=createLights(scene,portrait,renderer,park,cardRenderer);
  lights.setQuality(quality==='high');
  lights.setTime(park.indoors?'dome':timeOfDay);
  $('#portrait').append(cardRenderer.domElement);
  new ResizeObserver(()=>{if(!game)updateCard()}).observe($('#portrait'));
  quiet.then(()=>loadPlayerMaps(refreshCard));
  resize();
  window.addEventListener('resize',resize);
  // Mobile browser chrome can resize the visible canvas without a window resize.
  new ResizeObserver(()=>{
    if(dom.clientWidth!==width||dom.clientHeight!==height)resize();
  }).observe(dom);
  function tick(now){requestAnimationFrame(tick);draw(now);}
  requestAnimationFrame(tick);
}
