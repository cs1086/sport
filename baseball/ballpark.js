import * as T from 'three';
import {PITCH_RELEASE,handSign} from './delivery.mjs?v=sport36';
import {makeCrew,strikeoutCloseup} from './officials.js?v=sport36';
import {jerseyFor} from './career.mjs?v=sport36';
import {METER_PEAK, meterCursor, meterZone} from './drills.mjs?v=sport36';
import {onClay} from './physics.mjs?v=sport36';
import {matchBall,seamMotion,celebration,fieldParticles,frameFoul} from './baseball.js?v=sport36';
import {createBroadcast} from './broadcast.js?v=sport36';
import {createLights} from './lighting.js?v=sport36';
import {buildStadium} from './stadium.js?v=sport36';
import {BATTER_DEPTH,battingLoad,evasivePose,stealPlant,makePlayer,loadPlayerMaps,playerLook,setAnisotropy,swingFinish,swingPhase,THROW_RELEASE} from './players.js?v=sport36';
import {createCast,entrancePose} from './walkup.js?v=sport36';
import {createClubhouse} from './clubhouse.js?v=sport36';
import {activeEntrance, bag, FIELD_SPEED, fieldHeight, fieldRuling, liveBallAt, pitchFlight, deflectedPitch, RELEASE_DISTANCE, SWING_POINT} from './game.mjs?v=sport36';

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
const gaze=vec(0,1,0),plate=vec(0,1,0);
let width,height,renderer,cardRenderer,park,defaultPositions,portraitModel;
const portraits=new Map();
let game,localId,selected='SS',side=1,lastPaint=0,prevSwing=0,lastMode='',view=0;
let fieldYaw=0,fieldPitch=0,fieldSpin=0;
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
  module?.printed().then(refreshCard);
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

// Sample the umpire's trajectory at display refresh rate, up to two ticks
// ahead during network stalls. Never rewind within the same play.
function presentBall(now,game){
  const path=game.ballPath;
  const elapsed=reel?game.elapsed:shownTime=Math.max(shownTime,game.elapsed,Math.min(game.elapsed+.067,(now-phaseStart)/1000));
  const time=game.time+elapsed-game.elapsed;
  if((game.meter||game.pressed)&&!reel){
    const cue=$('#releaseCue');
    const windup=game.windup||1.28;
    const u=game.pressed&&game.meterLock!=null?game.meterLock:clamp(1-(game.duration-elapsed)/windup,0,1);
    const {pos,dir}=meterCursor(u);
    const zone=game.meterZone||meterZone({control:game.pitcherControl??1});
    const inGood=dir==='back'&&Math.abs(pos-zone.targetPos)<=zone.goodHalfPos;
    const inPerfect=dir==='back'&&Math.abs(pos-zone.targetPos)<=zone.perfectHalfPos;
    cue.style.setProperty('--needle',(pos*100).toFixed(2)+'%');
    cue.style.setProperty('--zone-left',((zone.targetPos-zone.goodHalfPos)*100).toFixed(2)+'%');
    cue.style.setProperty('--zone-width',(zone.goodHalfPos*200).toFixed(2)+'%');
    cue.style.setProperty('--perfect-left',((zone.targetPos-zone.perfectHalfPos)*100).toFixed(2)+'%');
    cue.style.setProperty('--perfect-width',(zone.perfectHalfPos*200).toFixed(2)+'%');
    cue.dataset.dir=dir;
    cue.dataset.locked=game.pressed?'true':'false';
    cue.classList.toggle('inside',inGood);
    cue.classList.toggle('perfect',inPerfect);
    cue.classList.toggle('peak',!game.pressed&&Math.abs(u-METER_PEAK)<.055);
    const tag=cue.querySelector('.meter-tag');
    if(tag){
      const label=game.pressed?(inPerfect?'完美控球！':inGood?'精準控球':dir==='up'?'太早出手':pos>zone.targetPos?'偏早出手':'偏晚出手'):
        dir==='up'?'蓄力中 →':inPerfect?'完美！出手！':inGood?'區間內！按出手':'◀ 折返進區間出手';
      if(tag.textContent!==label)tag.textContent=label;
    }
  }
  if(game.phase==='result'&&game.pitch?.bodyHit)
    return {...game,elapsed,time,ball:deflectedPitch(game.pitch,elapsed)};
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
  const pending=reel?null:pendingSwing;
  const contact=game.swung||pending||game.bunting||game.pitch.withdraw;
  const {where,progress,ball}=pitchFlight(game.pitch,contact?Math.min(elapsed,game.duration):elapsed);
  // Only the physical ball travels. The hollow mark shows where to aim.
  const [x,y]=game.pitch.aim;
  if(!reel){
    target.style.left=(1+x)*50+'%';
    target.style.top=(1-y)*50+'%';
    target.style.opacity=clamp((progress-.36)*6,0,1)*clamp((1-progress)*5,0,1);
  }
  return {...game,time,elapsed,ball,swung:game.swung||!!pending,swingAim:game.swingAim||pending,pitch:{...game.pitch,where,progress}};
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

const effects=celebration(scene),particles=fieldParticles(scene);
const storage=(key,fallback)=>{try{return localStorage.getItem(key)||fallback}catch{return fallback}};
export let timeOfDay=['day','sunset','night'].find(x=>x===storage('maogeTime','day'))||'day';
const defaultQuality=matchMedia('(pointer:coarse)').matches?'lite':'high';
export let quality=storage('maogeQuality',defaultQuality)==='lite'?'lite':'high';
let lights,broadcast;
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
  lights.setTime(time);
  if(refresh){
    lights.setQuality(level==='high');
    resize();
  }
  draw(performance.now(),true);
}
function hoop(color,inner,outer){
  const mesh=new T.Mesh(new T.RingGeometry(inner,outer,56),new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  mesh.rotation.x=-Math.PI/2;scene.add(mesh);return mesh;
}
const meRing=hoop(0xffca53,.67,.715),drop=hoop(0xff7629,1.43,1.60),edge=hoop(white,1.60,1.65);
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
function updateCard(){
  if(!cardRenderer)return;
  cardDue=false;
  if(portraitModel)portrait.remove(portraitModel.root);
  portraitModel=sitter(side,selected);
  portrait.add(portraitModel.root);
  sit(portraitModel,'portrait',0,0);
  const box=$('#portrait');
  box.dataset.sitter=portraitModel.avatar?'avatar':'club';   // for tests
  const w=box.clientWidth,h=box.clientHeight;
  if(!w||!h)return;
  cardRenderer.setSize(w,h,false);
  const span=.344*Math.max(1,.79*h/w);
  Object.assign(faceCam,{left:-span*w/h,right:span*w/h,top:span,bottom:-span});
  faceCam.position.set(-.92,1.62,4);
  faceCam.lookAt(0,1.537,0);
  faceCam.updateProjectionMatrix();
  cardRenderer.render(portrait,faceCam);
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
  if(player.avatar)return;
  // A career canvas is a still, unlike the continuously rendered field.
  // When a reserve face sheet arrives, refresh only its latest request.
  const material=player.face.material;
  if(!material.map&&material.userData.ready){
    const ticket={};
    pendingPortraits.set(target,ticket);
    return material.userData.ready.then(loaded=>{
      if(pendingPortraits.get(target)!==ticket)return;
      pendingPortraits.delete(target);
      if(loaded)careerPortrait(target,team,pos,number,name,stance);
    });
  }
}
function resize(){
  width=window.innerWidth;height=window.innerHeight;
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
  const throwing=g.phase==='held'&&g.holder===localId;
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
  const f=Math.min((availableW-60)*1.38,availableH*(short?1.18:1.26));
  camera.position.set(0,54,53);
  camera.lookAt(0,0,-39);
  camera.fov=2*Math.atan(height/2/f)*180/Math.PI;
  camera.setViewOffset(width,height,(width-availableW)/2, (height-availableH)/2 - availableH*(short?.098:mobile?.071:.032), width,height);
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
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
export function resetFieldCamera(towardBall=false){
  if(towardBall&&game&&inPlay(game)){
    const me=game.players.find(p=>p.id===localId);
    if(me&&defaultPositions){
      const base=defaultPositions[me.pos];
      const baseToward=me.pos==='C'?Math.PI:Math.atan2(base[0],base[1]);
      const targetToward=Math.atan2(me.x-game.ball.x,me.y-game.ball.y);
      const diff=Math.atan2(Math.sin(targetToward-(baseToward+fieldYaw)),Math.cos(targetToward-(baseToward+fieldYaw)));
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
function followThrough(g){
  return g.phase==='play'&&g.ballPath?.kind!=='wild'&&g.elapsed<(g.bunted?.15:.19)&&(g.swung||g.bunted);
}
// The umpire's report arrives with the ruling; the batted ball is earlier.
function touchedBall(g){
  return !!g.batContact||g.phase==='play'&&g.ballPath?.kind!=='wild'||g.contactReport?.quality>-14;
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
    const base=defaultPositions[me.pos];
    const baseToward=me.pos==='C'?Math.PI:Math.atan2(base[0],base[1]);
    const toward=baseToward+fieldYaw;
    const dx=Math.sin(toward),dy=Math.cos(toward);
    const custom=Math.abs(fieldYaw)>.01||Math.abs(fieldPitch)>.01;
    const amount=live&&!custom?Math.min(1,20/Math.max(1,Math.hypot(g.ball.x-deltaX,g.ball.y-deltaY))):0;
    const tx=deltaX+(g.ball.x-deltaX)*amount*.34;
    const ty=deltaY+(g.ball.y-deltaY)*amount*.34;
    const dist=live?14:5.55;
    const elev=clamp((live?13:3.28)+fieldPitch*(live?10:4.5),2.1,22);
    center.set(tx-dx*(live?(custom?2.4:1):2.6),live?(custom?1.05:.8):1.0,-ty+dy*(live?(custom?2.4:1):2.6));
    goal.set(tx+dx*dist,elev,-ty-dy*dist);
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
  const switchBox=mode==='mound'&&camera.position.x*goal.x<0;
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
function trotPoint(progress){
  const p=clamp(progress,0,4);
  const i=Math.min(3,Math.floor(p)),f=p-i;
  const a=bag(i),b=bag(i+1);
  // Gently bow outward between corners so runners arc realistically around the bases.
  const midX=a.x+(b.x-a.x)*f,midY=a.y+(b.y-a.y)*f;
  const cx=0,cy=bag(1).y;
  const ox=midX-cx,oy=midY-cy,olen=Math.hypot(ox,oy)||1;
  const bow=Math.sin(Math.PI*f)*.85;
  return {x:midX+ox/olen*bow,y:midY+oy/olen*bow};
}
function trotRunner(g,id){
  const list=g.homerTrot;
  if(!list||g.phase!=='result')return null;
  const idx=list.findIndex(r=>r.id===id);
  if(idx<0)return null;
  const entry=list[idx];
  const batterEntry=list.find(r=>r.id===g.batter)||list.at(-1);
  const hr=g.ballPath?.homeRun;
  const delay=hr?Math.min(.85,Math.max(.25,(hr.seats-hr.wall)*.52)):.25;
  const runSpan=Math.max(3.2,(g.duration-.85)-delay);
  const rate=(4-batterEntry.from)/runSpan;
  const raw=entry.from+Math.max(0,g.elapsed-delay)*rate;
  if(raw>=4){
    if(id===g.batter)return {x:.1,y:.25,progress:4,target:4,trot:true,cheering:true,yaw:Math.atan2(4.5,-4.65)};
    const slot=list.filter(r=>r.id!==g.batter).findIndex(r=>r.id===id);
    return {x:-1.4-slot*1.05,y:.5+slot*.75,progress:4,target:4,trot:true,cheering:true,yaw:Math.atan2(4.6+slot*1.05,-4.4-slot*.75)};
  }
  const cur=trotPoint(raw);
  const ahead=trotPoint(Math.min(4,raw+.03));
  return {x:cur.x,y:cur.y,progress:raw,target:4,trot:true,cheering:false,yaw:Math.atan2(ahead.x-cur.x,cur.y-ahead.y)};
}
function showHomer(g,dt){
  const path=g.ballPath?.homeRun,b=g.ball;
  const delay=path?path.seats-path.wall+.04:0;
  const batterTrot=g.homerTrot&&(trotRunner(g,g.batter)||trotRunner(g,g.homerTrot.at(-1).id));
  const watchEnd=path?Math.min(1.0,Math.max(.52,path.seats-path.wall+.1)):.42;
  if(!batterTrot||g.elapsed<watchEnd){
    const p=reduced.matches||!path?1:ease((g.elapsed-delay)/1.18);
    const focus=1-p;
    camera.position.set(b.x*.56*focus,6-1.7*p,5.3*p-b.y*.56*focus);
    look.set(b.x*focus,Math.max(4.8,b.z)*focus+p*19,-95*p-b.y*focus);
    camera.fov=(width<650||camera.aspect<1?42:24)+p*22;
    camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    lastMode='homer';batMode=false;
    return;
  }
  const cx=0,cy=bag(1).y;
  const plateGoalX=4.6,plateGoalY=2.35,plateGoalZ=-4.9;
  const plateLookX=.1,plateLookY=1.22,plateLookZ=-.25;
  if(batterTrot.cheering){
    goal.set(plateGoalX,plateGoalY,plateGoalZ);
    center.set(plateLookX,plateLookY,plateLookZ);
  }else{
    const rx=batterTrot.x,ry=batterTrot.y;
    const aheadPt=trotPoint(Math.min(4,batterTrot.progress+.06));
    let tx=aheadPt.x-rx,ty=aheadPt.y-ry;
    const tlen=Math.hypot(tx,ty)||1;
    tx/=tlen;ty/=tlen;
    let ix=cx-rx,iy=cy-ry;
    const ilen=Math.hypot(ix,iy)||1;
    ix/=ilen;iy/=ilen;
    const ox=rx+tx*6.8+ix*5.6;
    const oy=ry+ty*6.8+iy*5.6;
    const plateMix=ease((batterTrot.progress-3.5)/.5);
    goal.set(ox*(1-plateMix)+plateGoalX*plateMix,2.85*(1-plateMix)+plateGoalY*plateMix,-oy*(1-plateMix)+plateGoalZ*plateMix);
    center.set(rx*(1-plateMix)+plateLookX*plateMix,1.18*(1-plateMix)+plateLookY*plateMix,-ry*(1-plateMix)+plateLookZ*plateMix);
  }
  const posBlend=reduced.matches||lastMode!=='homerTrot'||dt<=.001?1:1-Math.exp(-dt*16);
  const lookBlend=reduced.matches||lastMode!=='homerTrot'||dt<=.001?1:1-Math.exp(-dt*28);
  camera.position.lerp(goal,posBlend);
  look.lerp(center,lookBlend);
  camera.fov=width<650||camera.aspect<1?50:42;
  camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode='homerTrot';batMode=false;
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
let droppedBat;
const clubAxis=vec(),upward=vec(0,1,0);
function dropBat(club,age,side){
  if(droppedBat?.userData.from!==club){
    droppedBat?.removeFromParent();
    droppedBat=club.clone();
    droppedBat.userData.from=club;
    scene.add(droppedBat);
  }
  // The barrel clears the runner's first step and settles in foul ground.
  const t=Math.min(.46,age),roll=1-Math.exp(-Math.max(0,age-.46)*7);
  const angle=-.79-t*1.88-roll*.23;
  const bounce=.046*Math.sin(Math.PI*roll);
  droppedBat.visible=true;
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
  const at=entrancePose(g,act,lead),frame=wardrobe.shot(at.t,{length:at.length,walk:at.walk,aspect:camera.aspect,
    still:reduced.matches,brief:act.again,tall:act.kind==='field',mirror:act.kind==='bat'?-handSign(g.batHand):1});
  const elev=fieldHeight(at.x,at.y),c=Math.cos(at.facing),n=Math.sin(at.facing);
  center.set(at.x,elev+frame.aim,-at.y);
  camera.position.set(at.x+frame.x*c+frame.z*n,Math.max(elev+frame.y,.16),-at.y-frame.x*n+frame.z*c);
  camera.fov=frame.fov;
  look.copy(center);
  camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode='entrance';batMode=false;
  stageCue={act,lead,glow:frame.glow,turn:g.turn};
  return true;
}
function showCall(g,call) {
  const {base}=call;
  const end=bag(base);
  const x=call.x??end.x,y=call.y??end.y;
  const catchOut=call.kind==='catch';
  // Look along the throwing side of each bag. Keep the umpire visible
  // beside the play and leave the upper part of the frame for the call.
  const side=base===3?-1:1;
  const widthFactor=Math.max(1,1.1/camera.aspect);
  const travel=reduced.matches?0:.5*ease(g.elapsed/1.65);
  const span=((catchOut?6.4:8.9)-travel)*Math.min(1.48,widthFactor);
  const bearing=catchOut?Math.atan2(-x,Math.max(y,2))+.26:[0,-.27,-.12,.27,Math.PI+.16][base];
  center.set(x+(catchOut?0:.84*side),catchOut?1.4:1.53,-y);
  camera.position.set(x+span*Math.sin(bearing),(catchOut?2.35:3.54)+travel*.42,-y+span*Math.cos(bearing));
  camera.fov=width<650?49:35;
  camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lastMode='call';batMode=false;
}
// A defender can keep a cleat on the edge while the runner touches the
// other side. Their simulation points both denote the centre of the bag.
function coverOffset(g,p) {
  if(g.phase==='ready'||g.phase==='pitch')return null;
  for(let n=1;n<=4;n++){
    const b=bag(n);
    if(Math.hypot(p.x-b.x,p.y-b.y)>.39)continue;
    const contested=g.throwBase===n||g.runners.some(r=>Math.hypot(r.x-b.x,r.y-b.y)<4)
      ||g.umpireCalls?.some(c=>c.runner&&c.base===n);
    if(contested){
      // At second, leave the path from first clear and open the glove
      // toward home so a late tag stays visible beside the runner.
      if(n===2&&g.stealReport)return {x:p.x+.63,y:p.y+.17};
      const dx=n===1||n===4?1:-1,dy=n<3?1:-1;
      return {x:p.x+.36*dy,y:p.y-.36*dx};
    }
  }
  return null;
}
// Height of a head on screen in pixels. Full face detail needs about 24.
function headSize(obj){
  const d=Math.max(.1,camera.position.distanceTo(obj.position));
  return .25*obj.scale.y*height/(2*d*Math.tan(camera.fov*Math.PI/360));
}
function person(player,x,y,t,pose,progress,yaw,attack,dt,phase='lobby',motion={}){
  const obj=player.root;
  const ox=obj.position.x,oy=-obj.position.z;
  const m=Math.hypot(x-ox,y-oy);
  const takingField=phase==='ready'&&player.phase!=='ready';
  const reset=!player.phase||phase==='lobby'||player.phase==='lobby'||takingField||m>4||player.left!==!!motion.left;
  player.left=!!motion.left;
  player.phase=phase;
  const elev=fieldHeight(x,y);
  const blend=reset?1:1-Math.exp(-dt*27);
  obj.position.lerp(spot.set(x,elev,-y),blend);
  obj.visible=true;

  // Measure rendered travel, independently of the glove, ball and throwing
  // poses. The feet advance the same distance at any display refresh rate.
  const mobile=pose==='ready'||pose==='idle'||pose==='catch'||pose==='throw';
  const distance=m*blend;
  if(motion.trotProgress!=null){
    // Keep the home run trot in a crisp, rhythmic jog even across frame jumps.
    player.gait=.86;
    player.stride=(motion.trotProgress*18)%(2*Math.PI);
  }else if(reset||!mobile){
    player.gait=player.stride=0;
  }else if(dt>0){
    const moving=Math.min(1,distance/(dt*2));
    player.gait+=(moving-player.gait)*(1-Math.exp(-dt*28));
    if(player.gait<.005)player.gait=0;
    player.stride=(player.stride+distance*1.6)%(2*Math.PI);
  }
  const facing=motion.trotProgress!=null?yaw:player.gait>.17&&m>.001&&pose!=='throw'&&!motion.receiving?Math.atan2(x-ox,oy-y):yaw;
  if(reset||pose==='batter'||pose==='swing'||pose==='pitch')obj.rotation.y=facing;
  else obj.rotation.y+=Math.atan2(Math.sin(facing-obj.rotation.y),Math.cos(facing-obj.rotation.y))*(1-Math.exp(-dt*(pose==='throw'?38:22)));
  motion.reset=reset;
  motion.gaze=phase==='lobby'?null:gaze;
  const seen=headSize(obj);
  if(!player.avatar)player.detail(seen>24);
  player.update(pose,t,progress,attack,player.gait,player.stride,player.batAim,motion);
  const {avatar}=player;
  if(!avatar)return;
  player.freeHand=pose==='walkup';
  avatar.detail?.(seen*renderer.getPixelRatio());
  avatar.guard(player.guarded);
  avatar.ball(motion.ball||pose==='pitch'&&progress<PITCH_RELEASE||pose==='throw'&&progress<THROW_RELEASE);
  avatar.helmet(player.helmet.visible);
  avatar.mood(pose==='cheer'||motion.show>.12&&motion.show<.95?'happy':'calm');
  avatar.glow(motion.glow??.28);
  avatar.update(t,dt,{height:height*renderer.getPixelRatio()});
}
let pausedAt=null,reel=null;
function resetMotion(){
  cast.reset();
  for(const m of models.values()){
    m.phase=null;m.load=0;m.dive=0;m.jump=0;m.plateTime=null;m.grainAt=-1;
    m.slideYaw=null;m.diveYaw=0;
  }
}
export function playback(g,angle,swingAt,seek,actor){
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
  if(seek){
    resetMotion();lastMode='';lastPaint=g.time*1000-33;
    throwOffset.set(0,0,0);
    release.set(0,1.727,-RELEASE_DISTANCE);
  }
  if(reel.g?.thrower!==g.thrower)throwOffset.set(0,0,0);
  Object.assign(reel,{g,angle,swingAt});
  draw(g.time*1000,true);
}
export function setPaused(paused){
  const now=performance.now();
  if(paused){pausedAt??=now;return}
  if(pausedAt===null)return;
  phaseStart+=now-pausedAt;
  if(prevSwing)prevSwing+=now-pausedAt;
  pausedAt=null;
}
function draw(now,force=false){
  if(!renderer||!width||(reel||pausedAt!==null)&&!force)return;
  if(!reel&&pausedAt!==null)now=pausedAt;
  renderScene(now,force,reel?.g??game);
}
function renderScene(now,force,game){
  const dt=clamp((now-lastPaint)/1000,0,.1);
  if(!game&&!force&&dt<.055)return;
  if(game&&!force&&!reel)pace(now-lastPaint);
  lastPaint=now;
  const t=now/1000;
  for(const p of models.values())p.root.visible=false;
  fittings=2;
  cast.hide();
  if(droppedBat)droppedBat.visible=false;
  drop.visible=edge.visible=ball.visible=shadow.visible=meRing.visible=false;
  for(const m of dots)m.visible=false;
  if(!game){
    umpires?.draw(null);particles.draw(null,dt);
    for(const [pos,[x,y]] of Object.entries(defaultPositions)){
      const p=pos===selected&&wardrobe&&mine?.look&&cast.fits(mine.look)?cast.find('me',order(pos),mine.look,side,mine.number||order(pos),mine.name):teamPerson(side,pos);
      if(!p.avatar)p.uniformFor();
      p.root.scale.setScalar(pos===selected?1.65:1.32);
      person(p,x,y,t,pos===selected?'cheer':'idle',0,pos==='C'?Math.PI:0,false,dt);
      if(pos===selected){
        meRing.visible=true;meRing.position.set(x,pos==='P'?.23:.135,-y);
        meRing.scale.setScalar(1.9+Math.sin(t*3)*.07);
      }
    }
  }else{
    const g=presentBall(now,game);
    const me=g.players.find(p=>p.id===localId);
    if(!me)return;
    const result=g.phase==='result'||g.phase==='over';
    const homer=g.phase==='result'&&/^(場內)?全壘打/.test(g.message);
    if(homer)showHomer(g,dt);
    const hit=inPlay(g);
    // Cut on the same authoritative tick as the HUD's pitch marker.
    const punch=strikeoutCloseup(game);
    const walk=g.walkFrom?{...g,elapsed:walkSceneAge(g)}:null;
    const brushback=g.pitch?.withdraw&&(g.phase==='pitch'||g.phase==='result')&&(!walk||walk.elapsed<0);
    const command=g.swingStart??(reel?reel.swingAt:null);
    const swingAge=!g.swung?null:Math.max(0,command!=null?g.time-command:(now-prevSwing)/1000);
    const dodge=brushback&&!g.bunted&&!g.bunting?
      evasivePose(g.pitch,result?g.elapsed:g.elapsed-g.pitch.duration,swingAge):null;
    const foul=g.ballPath?.kind==='foul';
    const idle=g.phase==='ready';
    const windup=g.ballPath?.windup||0;
    const preparing=windup>0&&g.elapsed<=windup;
    const recovery=g.ballPath?.recovery||0;
    const delivery=g.windup||.7;
    const readyLoad=idle?ease((g.elapsed-g.duration+delivery)/delivery):0;
    covering=false;
    const faceHome=me.team!==g.batting;
    const ruling=fieldRuling(g);
    // Keep the point of contact in the batter's view until the ball is
    // about to leave it. Cut earlier on a hard slice or a portrait screen.
    const act=reel?null:activeEntrance(g);
    stageCue=null;
    if(act&&showEntrance(g,act));
    else if(punch)showStrikeout(g);
    else if(foul&&(!batMode||g.ballTime>.15||g.ball.x<-.69||g.ball.x>(camera.aspect<.94?.84:1.45))){
      frameFoul(camera,look,g,width,height);
      lastMode='foul';batMode=false;
    }else if(walk&&walk.elapsed>=0)showWalk(walk);
    else if(ruling&&!homer)showCall(g,ruling);
    else if(!result||!lastMode||reel&&!homer||brushback&&batMode)track(g,me,dt,dodge?.pull);
    umpires?.draw(g,lastMode,dt,camera);
    park.userData.setScore?.(g.score[1],g.score[0],g.inning,g);
    for(const p of g.players){
      const attack=p.team===g.batting;
      const batter=attack&&g.batter===p.id;
      const decision=g.umpireCalls?.find(c=>c.runner===p.id&&(c===ruling||g.time-c.at<.64));
      const settling=decision&&g.time-decision.at<(ruling?.75:.24);
      const retired=decision&&{x:decision.rx,y:decision.ry,progress:decision.progress,target:decision.base};
      const r=attack&&!(batter&&(followThrough(g)||brushback))&&
        (walk?awardRunner(walk,p.id):g.homerTrot?trotRunner(g,p.id):g.runners.find(rr=>rr.id===p.id)||retired);
      if(attack&&!r&&(!batter||hit&&!followThrough(g)||result&&!batMode&&!foul&&!walk&&!punch))continue;
      if(g.practice&&g.practice.kind!=='pitch'&&!attack&&!['P','C'].includes(p.pos))continue;
      // The first hitter waits off camera while the defence runs out. On a
      // portrait phone the lens backs through the catcher's spot.
      if(stageCue?.act.kind==='field'?batter:stageCue&&!attack&&p.pos==='C'&&camera.aspect<1)continue;
      if(!attack&&p.pos==='C'&&((batMode&&!reversed()&&lastMode!=='dugout')||homer))continue;
      const club=g.clubs?.[p.team]??p.team;
      const model=starFor(p,club,p.id===me.id?g.jersey:0)||teamPerson(club,p.pos);
      const number=g.jersey&&me.team===p.team?jerseyFor(p.pos,me.pos,g.jersey):0;
      if(model.avatar)model.avatar.label?.(number||model.slot,number&&p.id===me.id?p.name:model.surname);
      else if(number)model.uniformFor(number,p.id===me.id?p.name:undefined);
      else model.uniformFor();
      model.root.scale.setScalar(1);
      const location=r||(!attack&&coverOffset(g,p))||((g.carryBase&&g.holder===p.id)?g.ball:p);
      const x=batter&&!r?-.935*handSign(g.batHand):location.x,y=batter&&!r?-(g.bunting||g.bunted ? .035 : BATTER_DEPTH):location.y;
      // The centre-field broadcast camera looks over second base. Keep a
      // runner or covering infielder from blocking the lens during delivery.
      if(lastMode==='mound'&&y>26&&Math.abs(x)<5)continue;
      let yaw=p.id===g.holder?model.root.rotation.y:Math.atan2(g.ball.x-x,y-g.ball.y);
      let pose='ready', progress=0;
      const motion={windup:windup-recovery,quick:delivery<.6,mask:!attack&&p.pos==='C',ball:p.id===g.holder&&!idle&&g.phase!=='throw'};
      if(p.id===g.pitcher){
        motion.armSlot=g.armSlot;
        motion.left=g.throwHand==='L';
      }else if(batter&&!r)motion.left=g.batHand==='L';
      if(!r||model.phase==='lobby'||idle&&model.phase==='result')model.dive=0;
      if(!attack){
        const height=p.jump||0;
        model.jump=height+((model.jump||0)-height)*Math.exp(-dt*45);
        if(model.jump<.005)model.jump=0;
      }
      if(r){
        pose=r.cheering?'cheer':r.sliding||settling&&decision.sliding?'slide':'idle';
        if(r.trot&&!r.cheering)motion.trotProgress=r.progress;
        if(r.trot&&r.yaw!=null)yaw=r.yaw;
        const start=g.stealReport?.from;
        motion.plant=stealPlant(start,r,decision,g.time);
        if(motion.plant){
          const from=bag(start),end=bag(start+1);
          yaw=Math.atan2(end.x-from.x,from.y-end.y);
        }
        if(settling&&model.slideYaw!=null&&decision.sliding)yaw=model.slideYaw;
        if(r.diving||r.sliding){
          const end=bag(Math.min(Math.ceil(r.progress),r.target));
          yaw=Math.atan2(end.x-r.x,r.y-end.y);
          if(r.sliding)model.slideYaw=yaw;
          if(r.diving){
            model.diveYaw=yaw;
            const remaining=Math.hypot(end.x-r.x,end.y-r.y);
            model.dive=Math.min(1,Math.max((model.dive||0)+dt*5,1-remaining/1.6));
          }
        }
        if(model.dive){
          if(!r.diving&&!(settling&&decision.diving))model.dive=Math.max(0,model.dive-dt*4);
          pose='dive';yaw=model.diveYaw;progress=model.dive;
        }
      }else if(batter){
        if(p.id===localId)motion.stance=g.stance;
        if(punch){
          motion.lowerBat=ease((g.elapsed-.161)/.512);
          motion.retired=true;
        }
        if(walk)motion.lowerBat=ease((walk.elapsed-.1)/.445);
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
          progress=touched?swingFinish(g.ballTime??g.elapsed):
            swingPhase(model.load||0,age,model.plateTime??normal);
          if(progress<1)pose='swing';
        }else{
          if(g.phase==='pitch'){
            const u=g.pitch.progress;
            model.load=.045*(1-ease(u/.56))+battingLoad(u);
            motion.trackY=clamp(g.pitch.where[1],-1,1)*ease(u/.44);
          }else if(result)model.load=Math.max(0,(model.load||0)-dt);
          else {model.load=.045*readyLoad;model.plateTime=null}
          if(model.load){pose='swing';progress=model.load;}
        }
      }else if(p.id===g.pitcher&&(idle||g.phase==='pitch'||walk||result&&g.pitch&&g.pitchReview?.atPlate)){
        yaw=0;pose='pitch';
        progress=walk&&!g.pitch?0:pitchPhase(g);
      }else if(p.pos==='C'&&(!hit||followThrough(g))&&(!result||g.pitchReview?.atPlate||walk||punch)){
        pose='catcher';yaw=Math.PI;
        // In a fresh seek the catcher is still braced at contact. Track
        // the departing ball with the eyes before rising from the squat.
        if(punch)motion.rise=.57*ease((g.elapsed-1.02)/.73);
        else if(walk)motion.rise=ease((walk.elapsed-.27)/.56);
        else if(hit||foul)motion.rise=ease(((g.ballTime??g.elapsed)-.046)/.24);
        if(g.pitch){
          const reach=ease((g.pitch.progress-.47)/.51)*(result?1-ease(g.elapsed/.52):1);
          motion.gloveX=-.30*g.pitch.aim[0]*reach;
          motion.gloveY=.86+(.42*g.pitch.aim[1]-.042)*reach;
        }
      }
      else if(p.id===g.thrower&&g.elapsed>=recovery&&(g.phase==='throw'||g.phase==='pickoff')){
        pose='throw';
        if(windup){
          const end=g.ballPath.to;
          const throwYaw=Math.atan2(end.x-x,y-end.y);
          yaw=throwYaw;
          const setup=g.ballPath.setup||0, braceAmt=g.ballPath.brace||0, hopAmt=g.ballPath.hop||0;
          const fw=g.ballPath.footwork, momYaw=g.ballPath.momentumYaw;
          const yawDiff=momYaw!=null?Math.atan2(Math.sin(momYaw-throwYaw),Math.cos(momYaw-throwYaw)):0;
          if(preparing){
            const sinceRec=g.elapsed-recovery;
            if(setup>0&&sinceRec<setup){
              const su=clamp(sinceRec/setup,0,1);
              if(fw==='brace'){
                motion.brace=braceAmt*Math.sin(Math.PI*Math.min(1,su/.92));
                motion.braceDir=Math.sin(yawDiff);
                yaw=throwYaw+yawDiff*(1-ease(su));
                progress=.14*ease(su);
              }else if(fw==='hop'){
                motion.hopPower=hopAmt;
                motion.hopPhase=su;
                progress=.16*ease(su);
              }else if(fw==='both'){
                if(su<.52){
                  const bu=su/.52;
                  motion.brace=braceAmt*Math.sin(Math.PI*Math.min(1,bu));
                  motion.braceDir=Math.sin(yawDiff);
                  yaw=throwYaw+yawDiff*(1-ease(bu));
                }else{
                  motion.hopPower=hopAmt;
                  motion.hopPhase=(su-.52)/.48;
                }
                progress=.16*ease(su);
              }else{
                progress=.14*ease(su);
              }
            }else{
              const au=clamp((sinceRec-setup)/Math.max(.001,windup-recovery-setup),0,1);
              const baseP=setup>0?.16:0;
              // Smooth gather/footwork into accelerating arm whip toward release.
              progress=baseP+(THROW_RELEASE-baseP)*au*(.48+.52*au);
              if(hopAmt>0&&setup>0){
                motion.hopPower=hopAmt;
                motion.hopPhase=1;
                motion.hopCarry=1-ease(au);
              }
            }
          }else{
            const after=Math.max(0,g.elapsed-windup);
            progress=THROW_RELEASE+(1-THROW_RELEASE)*(1-Math.exp(-after*4.4));
          }
        }else progress=Math.min(1,.45+g.elapsed*1.4);
      }else if(p.lunge){
        pose='fieldDive';
        progress=p.lunge.progress;
        yaw=Math.atan2(p.lunge.dx,-p.lunge.dy);
      }else if(model.jump){
        pose='jump';progress=model.jump;
      }else{
        const fieldCall=g.umpireCalls?.find(c=>c.fielder===p.id&&(c===ruling||g.time-(c.receivedAt??c.at)<.64));
        const receiving=g.receiver===p.id;
        const gap=Math.hypot(g.ball.x-x,g.ball.y-y);
        const picking=g.phase==='play'&&gap<4.7&&g.ball.z<2.6;
        const pickup=g.pickup?.id===p.id&&g.holder===p.id?g.pickup:null;
        if(receiving||picking||fieldCall||p.glove||p.id===g.holder){
          pose='catch';
          motion.receiving=receiving||picking||!!fieldCall;
          if(receiving){
            yaw=Math.atan2(g.ballPath.from.x-x,y-g.ballPath.from.y);
            motion.gloveY=1.15;
          }else if(fieldCall?.kind==='safe'&&fieldCall.receivedAt!=null){
            const age=g.time-fieldCall.receivedAt;
            const reach=ease(age/.18)*(1-ease((age-.38)/.45));
            yaw=Math.atan2(fieldCall.rx-x,y-fieldCall.ry);
            motion.gloveY=1.15-reach*(fieldCall.diving||fieldCall.sliding ? .90 : .62);
          }else if(fieldCall?.kind==='out'){
            // Sweep across the runner's path as the umpire makes the call.
            const reach=1-ease((g.time-fieldCall.at-.23)/.31);
            yaw=Math.atan2(fieldCall.rx-x,y-fieldCall.ry);
            motion.gloveY=1.08-reach*(fieldCall.diving||fieldCall.sliding?.88:.57);
          }else if(pickup){
            const tuck=ease((g.time-pickup.at)/.26);
            motion.gloveY=pickup.z+(1.13-pickup.z)*tuck;
          }else if(fieldCall?.kind==='catch'){
            const secure=ease((g.time-fieldCall.at-.15)/.42);
            motion.gloveY=g.ball.z+(1.19-g.ball.z)*secure;
          }else if(picking){
            motion.gloveY=g.ball.z;
          }
        }
      }
      if(r&&ruling&&ruling.runner===p.id&&!settling&&ruling.approach){
        const toward=bag((ruling.base+3)%4),b=bag(ruling.base);
        yaw=Math.atan2(b.x-toward.x,toward.y-b.y);
      }
      if(result&&g.phase==='over'&&g.score[p.team]>g.score[1-p.team])pose='cheer';
      if(stageCue?.act.ids.includes(p.id)){
        const cue=entrancePose(g,stageCue.act,p);
        // Cut to the opening position, then keep the feet on their marks.
        if(model.cue!==stageCue.act.from+':'+g.turn){model.cue=stageCue.act.from+':'+g.turn;model.phase=null}
        // The catcher shows their face first and puts the mask on for the game.
        person(model,cue.x,cue.y,t,cue.pose,0,cue.yaw,attack,dt,g.phase,{...motion,...cue.motion,mask:false,ball:false,left:attack?g.batHand==='L':motion.left,glow:stageCue.glow});
        continue;
      }
      // Leave the stage on a cut, not on a blend across two camera angles.
      if(model.cue&&idle){model.cue=null;model.phase=null}
      person(model,x,y,t,pose,progress,yaw,attack,dt,g.phase,motion);
      if(batter&&walk&&walk.elapsed>=leaveBox)dropBat(model.club,walk.elapsed-leaveBox,handSign(g.batHand));
      const footDust=pose==='throw'&&((motion.brace||0)>.24||((motion.hopPower||0)>.25&&motion.hopPhase>=.74&&motion.hopPhase<=.92));
      if(!reduced.matches&&(r?.sliding||r?.diving&&model.dive>.6||p.lunge?.progress>.71||footDust)&&
        g.time-(model.grainAt??-1)>(footDust?.055:.035)){
        model.grainAt=g.time;
        particles.emit(x,y,.065,footDust?4:5,onClay(x,y),footDust?.68:.81);
      }
      if(idle&&p.id===g.pitcher)model.releasePoint.getWorldPosition(release);
      if(p.id===g.receiver&&Math.hypot(x-g.ballPath.to.x,y-g.ballPath.to.y)<1.52){
        covering=true;
        model.glove.getWorldPosition(receivePoint);
      }
      if(ruling?.fielder===p.id){
        model.glove.getWorldPosition(ball.position);ball.visible=true;
        if(ruling.kind==='catch'){
          pickupPoint.set(g.ball.x,g.ball.z,-g.ball.y);
          ball.position.lerp(pickupPoint,1-ease(g.elapsed/.07));
        }
        ball.scale.setScalar(.7);
      }
      const windingThrow=preparing&&p.id===g.thrower;
      if((p.id===g.holder&&!idle)||windingThrow){
        model.releasePoint.getWorldPosition(heldPoint);
        const pickup=g.pickup;
        if(g.stealReport&&g.umpireCalls?.some(c=>c.fielder===p.id&&c.receivedAt!=null)){
          model.glove.getWorldPosition(heldPoint);
        }else if(pickup?.id===p.id){
          model.glove.getWorldPosition(glovePoint);
          const age=g.time-pickup.at;
          // Keep a diving catch in the glove until the fielder is back up.
          // A queued short toss still transfers the ball before release.
          const tuck=ease((g.time-pickup.readyAt-.06)/.19);
          const transfer=windingThrow?ease((g.elapsed-recovery)/((windup-recovery)*.76)):0;
          heldPoint.lerp(glovePoint,1-Math.max(tuck,transfer));
          if(pickup.from==='play'){
            pickupPoint.set(pickup.x,pickup.z,-pickup.y);
            heldPoint.lerp(pickupPoint,1-ease(age/.065));
          }
        }
      }
      if(windingThrow){
        throwOffset.copy(heldPoint);
        throwOffset.x-=g.ball.x;throwOffset.y-=g.ball.z;throwOffset.z+=g.ball.y;
      }
      if(!reel&&!stageCue&&p.id===(attack&&g.runControl?.id||localId)&&!batMode&&!homer&&!foul&&!punch){
        meRing.visible=true;meRing.scale.setScalar(1.14);
        meRing.position.copy(model.root.position);meRing.position.y+=.135;
      }
    }
    particles.draw(reduced.matches?null:g,dt);
    if(!reel&&g.landing&&!result){
      drop.visible=edge.visible=true;
      drop.position.set(g.landing.x,.22,-g.landing.y);edge.position.copy(drop.position);
      drop.scale.setScalar(1+.1*Math.sin(t*9));edge.scale.copy(drop.scale);
    }
    if(idle&&g.winding){
      ball.rotation.set(.83,.51*handSign(g.throwHand),-.27,'XYZ');
      ball.position.copy(release);ball.visible=true;
      ball.scale.setScalar(.68);
    }
    const rebounding=g.phase==='result'&&g.pitch?.bodyHit;
    if(!punch&&(!result&&!idle||foul||g.ballPath?.homeRun||rebounding)){
      ball.visible=shadow.visible=true;
      const b=g.ball,path=g.ballPath;
      const travel=g.ballTime??g.elapsed;
      if(g.phase==='pitch')pitchPosition(ball.position,b);
      else fieldPosition(ball.position,b,path,travel);
      if(g.holder)ball.position.copy(heldPoint);
      const dist=camera.position.distanceTo(ball.position);
      let scale=(g.holder||preparing) ? .68 : g.phase==='pitch' ? .77+dist*.032 : Math.max(.82,dist*.092);
      if((g.phase==='pitch'||rebounding)&&lastMode==='mound'){
        scale=Math.max(.87,dist*Math.tan(camera.fov*Math.PI/360)*Math.max(10/height,.012)/.055);
      }
      if(g.phase==='pitch')scale=.68+(scale-.68)*ease(g.elapsed/.052);
      if(path?.homeRun){
        const left=path.homeRun.seats-travel;
        shadow.visible=false;
        scale=dist*Math.tan(camera.fov*Math.PI/360)*Math.max(.014,12/height)/.055*ease(left/.055);
        ball.visible=left>0;
      }
      if(lastMode==='follow'&&!g.holder&&!preparing)scale=Math.max(.82,dist*Math.tan(camera.fov*Math.PI/360)*Math.max(11/height,.013)/.055);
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
        }else if(path&&path.kind!=='throw'){
          const dx=b.x-path.from.x,dy=b.y-path.from.y;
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
    if(!reel)locatePlay(g,me);
    if(!reel&&faceHome&&g.phase==='play'&&g.landing){
      const distance=Math.hypot(g.landing.x-me.x,g.landing.y-me.y);
      const hint=$('#hint');
      const message=me.lunge?'撲球！':distance<3.5?'按住接球鍵！':'移向橘圈  ·  距離 '+Math.round(distance)+' 公尺';
      if(hint.textContent!==message)hint.textContent=message;
    }
  }
  cast.settle();
  gaze.copy(ball.visible?ball.position:plate);
  effects(!reduced.matches&&game?.phase==='result'&&(lastMode==='homer'||lastMode==='homerTrot')?game.elapsed:0);
  if(!reduced.matches){
    const cheer=game&&(game.phase==='result'&&/安打|全壘打|三振|接殺|得分|盜壘成功/.test(game.message)?1:
      game.phase==='play'||game.phase==='throw'?.76:game.phase==='foul'||game.phase==='pickoff'?.34:0);
    park.userData.cheer?.(t,cheer||0,dt);
  }else park.userData.cheer?.(0,0,1);
  lights.follow(camera,game?lastMode:'lobby',look);
  broadcast(scene,camera,game?lastMode:'lobby',quality==='high');
}
export function frame(g,id) {
  if(!g){
    game=null;lastMode='';view=0;fieldYaw=0;fieldPitch=0;fieldSpin=0;pendingSwing=false;stageCue=null;localId=undefined;
    if(renderer){resize();park.userData.setScore?.(0,0,1);}
    return;
  }
  if(g.phase==='ready'&&game&&(game.phase==='result'||game.phase==='over')){
    fieldYaw=0;fieldPitch=0;
  }
  {
    const start=performance.now()-g.elapsed*1000;
    if(game?.phase!==g.phase||game.ballPath?.kind!==g.ballPath?.kind||game.carryBase!==g.carryBase||g.elapsed<game.elapsed){
      phaseStart=start;shownTime=g.elapsed;
      throwOffset.set(0,0,0);
    }else if(Math.abs(start-phaseStart)>100)phaseStart=start;
    else phaseStart+=(start-phaseStart)*.12;
  }
  if(g.swung&&!game?.swung&&!pendingSwing)prevSwing=performance.now();
  if(g.swung||g.phase!=='pitch')pendingSwing=false;
  if(!game){camera.clearViewOffset();lastMode='';}
  game=g;localId=id;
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
  park=buildStadium(scene,renderer.capabilities.getMaxAnisotropy(),quiet);
  cardRenderer=new T.WebGLRenderer({alpha:true,antialias:true});
  cardRenderer.setPixelRatio(Math.max(2,Math.min(devicePixelRatio,3)));
  cardRenderer.outputColorSpace=T.SRGBColorSpace;
  cardRenderer.toneMapping=T.NeutralToneMapping;
  cardRenderer.toneMappingExposure=1;
  lights=createLights(scene,portrait,renderer,park,cardRenderer);
  lights.setQuality(quality==='high');
  lights.setTime(timeOfDay);
  $('#portrait').append(cardRenderer.domElement);
  new ResizeObserver(()=>{if(!game)updateCard()}).observe($('#portrait'));
  quiet.then(()=>loadPlayerMaps(refreshCard));
  resize();
  window.addEventListener('resize',resize);
  function tick(now){requestAnimationFrame(tick);draw(now);}
  requestAnimationFrame(tick);
}
