import * as T from 'three';
import {matchBall,celebration} from './baseball.js?v=sport6';
import {createBroadcast} from './broadcast.js?v=sport6';
import {createLights} from './lighting.js?v=sport6';
import {buildStadium} from './stadium.js?v=sport6';
import {battingLoad,makePlayer,loadPlayerMaps,swingPhase,THROW_RELEASE} from './players.js?v=sport6';
import {bag, FIELD_SPEED, liveBallAt, pitchFlight, RELEASE_DISTANCE, SWING_POINT} from './game.mjs?v=sport6';

const $=s=>document.querySelector(s);
const vec=(...args)=>new T.Vector3(...args);
const white=0xfffef0;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const dom=document.getElementById('scene');
const camera=new T.PerspectiveCamera(45,1,.08,900);
const scene=new T.Scene();
const portrait=new T.Scene();
const faceCam=new T.OrthographicCamera(-1,1,1,-1,.1,10);
const look=vec(),goal=vec(),center=vec();
let width,height,renderer,cardRenderer,park,defaultPositions,portraitModel;
const portraits=new Map();
let game,localId,selected='SS',side=1,lastPaint=0,prevSwing=0,lastMode='',view=0;
const models=new Map(),dots=[];
let batMode=false;
const angle=new T.Vector3();
const release=vec(0,1.727,-RELEASE_DISTANCE),heldPoint=vec();
const throwOffset=vec();
let phaseStart=0, shownTime=0, pendingSwing=false;
const pointer=$('#beat i'),target=$('#target');
const beatScale=84;
$('#beat').style.setProperty('--sweet',SWING_POINT*beatScale+'%');

// Sample the umpire's trajectory at display refresh rate, up to two ticks
// ahead during network stalls. Never rewind within the same play.
function presentBall(now){
  const path=game.ballPath;
  if(!path&&!game.carryBase&&game.phase!=='pitch')return game;
  const elapsed=shownTime=Math.max(shownTime,Math.min(game.elapsed+.067,(now-phaseStart)/1000));
  if(path){
    const ball=liveBallAt(path,elapsed);
    const rolling=path.kind==='wild'||elapsed>=path.duration&&(path.kind==='ground'||path.kind==='fly');
    return {...game,elapsed,ball,landing:rolling?ball:game.landing};
  }
  if(game.carryBase){
    // Predict only a committed run to a bag. Manual movement stays with
    // the server, which also decides when the foot records the out.
    const b=game.ball,end=bag(game.carryBase);
    const dx=end.x-b.x,dy=end.y-b.y;
    const lead=clamp(elapsed-game.elapsed,0,.067)*FIELD_SPEED;
    const u=Math.min(1,lead/Math.max(.001,Math.hypot(dx,dy)));
    return {...game,ball:{...b,x:b.x+dx*u,y:b.y+dy*u}};
  }
  const contact=game.swung||pendingSwing||game.bunting;
  const {where,progress,ball}=pitchFlight(game.pitch,contact?Math.min(elapsed,game.duration):elapsed);
  // Only the physical ball travels. The hollow mark shows where to aim.
  const [x,y]=game.pitch.aim;
  target.style.left=(1+x)*50+'%';
  target.style.top=(1-y)*50+'%';
  target.style.opacity=clamp((progress-.36)*6,0,1)*clamp((1-progress)*5,0,1);
  pointer.style.left=Math.min(100,elapsed/game.duration*beatScale)+'%';
  return {...game,elapsed,ball,swung:game.swung||!!pendingSwing,swingAim:game.swingAim||pendingSwing,pitch:{...game.pitch,where,progress}};
}
// Animate a local swing on input. The host still judges contact and timing.
export function beginSwing(aim){
  if(game?.phase!=='pitch'||game.swung||pendingSwing)return false;
  prevSwing=performance.now();
  pendingSwing=aim;
  return true;
}
function pitchPosition(position,b,progress){
  // Carry the model's wrist offset continuously from release to the plate.
  const weight=(1-progress)**2;
  position.set(b.x+release.x*weight,b.z+(release.y-1.727)*weight,
    -b.y+(release.z+RELEASE_DISTANCE)*weight);
}
function fieldPosition(position,b,path,elapsed){
  position.set(b.x,b.z,-b.y);
  if(!path?.windup)return;
  // Blend the last wrist offset out over the flight, even for the trail.
  // The ball reaches the same point and at the same instant as the umpire.
  const remaining=clamp((path.duration-elapsed)/(path.duration-path.windup),0,1);
  position.addScaledVector(throwOffset,remaining*remaining);
}

const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const directions={right:[1,0],up:[0,1]};

const effects=celebration(scene);
const storage=(key,fallback)=>{try{return localStorage.getItem(key)||fallback}catch{return fallback}};
export let timeOfDay=['day','sunset','night'].find(x=>x===storage('maogeTime','day'))||'day';
const defaultQuality=matchMedia('(pointer:coarse)').matches?'lite':'high';
export let quality=storage('maogeQuality',defaultQuality)==='lite'?'lite':'high';
let lights,broadcast;
function applyRatio(){
  const high=quality==='high';
  const pixels=high?2450000:1152000;
  const cap=high?1.65:Math.min(1.25,1280/width);
  const ratio=Math.min(devicePixelRatio,cap,Math.sqrt(pixels/(width*height)));
  if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);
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
const shadow=new T.Mesh(new T.CircleGeometry(.27,20),new T.MeshBasicMaterial({color:0x102d13,transparent:true,opacity:.5}));
shadow.rotation.x=-Math.PI/2;
scene.add(ball,shadow);
for(let i=0;i<5;i++){
  const m=new T.Mesh(new T.SphereGeometry(.046,8,6),new T.MeshBasicMaterial({color:0xffecb9,transparent:true,depthWrite:false,opacity:.35-i*.062}));
  scene.add(m);dots.push(m);
}
function teamPerson(team,pos) {
  const key=team+pos;
  if(!models.has(key)){
    const n=Object.keys(defaultPositions).indexOf(pos)+1;
    const player=makePlayer(team,n);
    player.root.visible=false;
    models.set(key,player);
    scene.add(player.root);
  }
  return models.get(key);
}
function updateCard(){
  if(!cardRenderer)return;
  if(portraitModel)portrait.remove(portraitModel.root);
  const key=side+selected;
  if(!portraits.has(key))portraits.set(key,makePlayer(side,Object.keys(defaultPositions).indexOf(selected)+1));
  portraitModel=portraits.get(key);
  portrait.add(portraitModel.root);
  portraitModel.update('portrait',0,0);
  const box=$('#portrait');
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
function resize(){
  width=window.innerWidth;height=window.innerHeight;
  applyRatio();renderer.setSize(width,height,false);
  camera.aspect=width/height;
  if(!game){updateCard();placeLobby();draw(performance.now(),true);}
}
function project(x,z,y) {
  angle.set(x,z,-y).project(camera);
  return [(angle.x+1)*width/2,(1-angle.y)*height/2,angle.z>1||angle.z< -1];
}
function placeLobby(){
  if(!width||game)return;
  const panel=$('#chooser').getBoundingClientRect();
  const mobile=matchMedia('(max-width: 940px) and (orientation:portrait)').matches;
  const availableW=mobile?width:panel.left;
  const availableH=mobile?panel.top:height;
  const f=Math.min((availableW-60)*1.38, availableH*1.26);
  camera.position.set(0,54,53);
  camera.lookAt(0,0,-39);
  camera.fov=2*Math.atan(height/2/f)*180/Math.PI;
  camera.setViewOffset(width,height,(width-availableW)/2, (height-availableH)/2 - availableH*(mobile?.071:.032), width,height);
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
  if(changed||portraitModel!==portraits.get(side+selected))updateCard();
  placeLobby();draw(performance.now(),true);
}
export function switchCamera(){view=(view+1)%2;lastMode='';return view;}
export const reversed=()=>lastMode==='mound';
export function movement(x,y){
  return [x*directions.right[0]+y*directions.up[0],x*directions.right[1]+y*directions.up[1]];
}
function followThrough(g){
  return g.phase==='play'&&g.ballPath?.kind!=='wild'&&g.elapsed<(g.bunted?.15:.19)&&(g.swung||g.bunted);
}
function inPlay(g){
  return ['play','throw','pickoff','held'].includes(g.phase);
}
function track(g,me,dt){
  const live=inPlay(g)&&!(g.batter===localId&&followThrough(g));
  const offense=g.batting===me.team;
  const mine=g.batter===me.id;
  const runner=offense&&g.runners.find(p=>p.id===me.id);
  batMode=!live&&(mine||me.pos==='C'&&!offense||g.pitcher===me.id||offense&&!view&&!runner);
  const mode=batMode?(view&&g.pitcher===me.id?'mound':'plate'):view?'overview':offense?'running':'field';
  const mobile=width<650;
  let fov=mobile?66:50;
  if(mode==='plate'){
    fov=mobile?64:39;
    goal.set(0,1.61,(mobile?4.6:3.78)+(view?.85:0));
    center.set(0,.98,-1.18);
  }else if(mode==='mound'){
    fov=mobile?58:38;
    goal.set(-.76,2.30,-22.5);
    center.set(0,1,0);
  }else if(mode==='field'&&me.id===g.pitcher&&live&&!g.pitch){
    // On a pickoff, look down the throw so even a portrait screen can
    // frame the runner. Stay with the tag when the ball reaches the bag.
    const end=g.phase==='pickoff'?bag(g.throwBase):g.ball;
    const x=(g.ball.x+end.x)/2,y=(g.ball.y+end.y)/2;
    const length=Math.max(1,Math.hypot(end.x-me.x,end.y-me.y));
    goal.set(x+14*(me.x-end.x)/length,15,14*(end.y-me.y)/length-y);
    center.set(x,.8,-y);
  }else if(mode==='field'){
    const deltaX=me.x,deltaY=me.y;
    const base=defaultPositions[me.pos];
    const toward=me.pos==='C'?Math.PI:Math.atan2(base[0],base[1]);
    const dx=Math.sin(toward),dy=Math.cos(toward);
    const amount=live?Math.min(1,20/Math.max(1,Math.hypot(g.ball.x-deltaX,g.ball.y-deltaY))):0;
    const tx=deltaX+(g.ball.x-deltaX)*amount*.34;
    const ty=deltaY+(g.ball.y-deltaY)*amount*.34;
    const dist=live?14:5.55;
    center.set(tx-dx*(live?1:2.6),live?.8:1.0,-ty+dy*(live?1:2.6));
    goal.set(tx+dx*dist,live?13:3.28,-ty-dy*dist);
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
  const alpha=lastMode===mode&&!reduced.matches?1-Math.exp(-dt*(mode==='field'?12:9)):1;
  lastMode=mode;
  camera.position.lerp(goal,alpha);look.lerp(center,alpha);
  camera.fov=fov;
  camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  const dir=camera.getWorldDirection(vec());dir.y=0;dir.normalize();
  directions.up=[dir.x,-dir.z];
  directions.right=[-dir.z,-dir.x];
  if(batMode){
    const [cx,cy]=project(0,.95,0);
    const size=Math.max(Math.abs(project(.30,.95,0)[0]-cx), Math.min(62,width*.135,height*.108));
    const zone=$('#zone');
    zone.style.cssText='left:'+cx+'px;top:'+cy+'px;width:'+size*2+'px;height:'+size*2.8+'px;transform:translate(-50%,-50%) scaleX('+(reversed()?-1:1)+')';
    $('#beat').style.top=cy+size*1.4+16+'px';
  }
}
function fieldHeight(x,y){
  return Math.max(.006,.188*clamp((2.84-Math.hypot(x,y-18.44))/1.52,0,1));
}
function person(player,x,y,t,pose,progress,yaw,attack,dt,phase='lobby'){
  const obj=player.root;
  const ox=obj.position.x,oy=-obj.position.z;
  const m=Math.hypot(x-ox,y-oy);
  const takingField=phase==='ready'&&player.phase!=='ready';
  const reset=!player.phase||phase==='lobby'||player.phase==='lobby'||takingField||m>4;
  player.phase=phase;
  const elev=fieldHeight(x,y);
  const blend=reset?1:1-Math.exp(-dt*27);
  obj.position.lerp(vec(x,elev,-y),blend);
  obj.visible=true;

  // Measure rendered travel, independently of the glove, ball and throwing
  // poses. The feet advance the same distance at any display refresh rate.
  const mobile=pose==='ready'||pose==='idle'||pose==='catch'||pose==='catcher'||pose==='throw';
  const distance=m*blend;
  if(reset||!mobile){
    player.gait=player.stride=0;
  }else if(dt>0){
    const moving=Math.min(1,distance/(dt*2));
    player.gait+=(moving-player.gait)*(1-Math.exp(-dt*28));
    if(player.gait<.005)player.gait=0;
    player.stride=(player.stride+distance*1.6)%(2*Math.PI);
  }
  const facing=player.gait&&m>.001&&pose!=='throw'?Math.atan2(x-ox,oy-y):yaw;
  if(reset||!mobile)obj.rotation.y=facing;
  else obj.rotation.y+=Math.atan2(Math.sin(facing-obj.rotation.y),Math.cos(facing-obj.rotation.y))*(1-Math.exp(-dt*25));
  player.update(pose,t,progress,attack,player.gait,player.stride,player.batAim);
}
function draw(now,force=false){
  if(!renderer||!width)return;
  const dt=Math.min(.1,(now-lastPaint)/1000);
  if(!game&&!force&&dt<.055)return;
  lastPaint=now;
  const t=now/1000;
  for(const p of models.values())p.root.visible=false;
  drop.visible=edge.visible=ball.visible=shadow.visible=meRing.visible=false;
  for(const m of dots)m.visible=false;
  if(!game){
    for(const [pos,[x,y]] of Object.entries(defaultPositions)){
      const p=teamPerson(side,pos);
      p.root.scale.setScalar(pos===selected?1.65:1.32);
      person(p,x,y,t,pos===selected?'cheer':'idle',0,pos==='C'?Math.PI:0,false,dt);
      if(pos===selected){
        meRing.visible=true;meRing.position.set(x,pos==='P'?.23:.135,-y);
        meRing.scale.setScalar(1.9+Math.sin(t*3)*.07);
      }
    }
  }else{
    const g=presentBall(now);
    const me=g.players.find(p=>p.id===localId);
    if(!me)return;
    const result=g.phase==='result'||g.phase==='over';
    const homer=g.phase==='result'&&/^(場內)?全壘打/.test(g.message);
    if(homer){
      const p=clamp(g.elapsed/1.85,0,1);
      camera.position.set(reduced.matches?0:1.75-p*3,3.5+p,5.3);
      camera.lookAt(0,15+p*8,-95);
      camera.fov=width<650?64:46;
      camera.updateProjectionMatrix();camera.updateMatrixWorld();
      lastMode='homer';
    }
    const hit=inPlay(g);
    const idle=g.phase==='ready';
    const windup=g.ballPath?.windup||0;
    const preparing=windup>0&&g.elapsed<=windup;
    const faceHome=me.team!==g.batting;
    if(!result||!lastMode)track(g,me,dt);
    park.userData.setScore?.(g.score[1],g.score[0],g.inning,g);
    for(const p of g.players){
      const attack=p.team===g.batting;
      const batter=attack&&g.batter===p.id;
      const r=attack&&!(batter&&followThrough(g))&&g.runners.find(rr=>rr.id===p.id);
      if(attack&&!r&&(!batter||hit&&!followThrough(g)||result&&!batMode))continue;
      if(!attack&&p.pos==='C'&&((batMode&&!reversed())||homer))continue;
      const model=teamPerson(p.team,p.pos);
      model.root.scale.setScalar(1);
      const location=r||((g.carryBase&&g.holder===p.id)?g.ball:p);
      const x=batter&&!r?-.935:location.x,y=batter&&!r?-.035:location.y;
      let yaw=p.id===g.holder?model.root.rotation.y:Math.atan2(g.ball.x-x,y-g.ball.y);
      let pose='ready', progress=0;
      if(!r||model.phase==='lobby'||idle&&model.phase==='result')model.dive=0;
      if(!attack){
        const height=p.jump||0;
        model.jump=height+((model.jump||0)-height)*Math.exp(-dt*45);
        if(model.jump<.005)model.jump=0;
      }
      if(r){
        pose=r.sliding?'slide':'idle';
        if(r.diving||r.sliding){
          const end=bag(Math.min(Math.ceil(r.progress),r.target));
          yaw=Math.atan2(end.x-r.x,r.y-end.y);
          if(r.diving){
            model.diveYaw=yaw;
            const remaining=Math.hypot(end.x-r.x,end.y-r.y);
            model.dive=Math.min(1,Math.max((model.dive||0)+dt*5,1-remaining/1.6));
          }
        }
        if(model.dive){
          if(!r.diving)model.dive=Math.max(0,model.dive-dt*4);
          pose='dive';yaw=model.diveYaw;progress=model.dive;
        }
      }else if(batter){
        yaw=0;
        pose='batter';
        if(g.bunting||g.bunted){
          pose='bunt';
          model.load=0;
          if(g.bunting)model.batAim=g.buntAim;
          if(g.bunted)progress=clamp(g.elapsed/.12,0,1);
        }else if(g.swung){
          const elapsed=Math.max(0,now-prevSwing)/1000;
          model.batAim=g.swingAim;
          progress=swingPhase(model.load||0,elapsed,(1-SWING_POINT)*g.pitch.duration);
          if(progress<1)pose='swing';
        }else{
          if(g.phase==='pitch')model.load=battingLoad(g.pitch.progress);
          else if(result)model.load=Math.max(0,(model.load||0)-dt);
          else model.load=0;
          if(model.load){pose='swing';progress=model.load;}
        }
      }else if(p.id===g.pitcher&&(idle||g.phase==='pitch')){
        yaw=0;pose='pitch';
        progress=idle?clamp((g.elapsed-g.duration+.7)*.72/.7,0,.72):Math.min(1,.72+g.elapsed*.98);
      }else if(p.pos==='C'&&!hit){pose='catcher';yaw=Math.PI;}
      else if(p.id===g.thrower&&(g.phase==='throw'||g.phase==='pickoff')){
        pose='throw';
        if(windup){
          const end=g.ballPath.to;
          yaw=Math.atan2(end.x-x,y-end.y);
          progress=preparing?THROW_RELEASE*g.elapsed/windup:Math.min(1,THROW_RELEASE+(g.elapsed-windup)*1.4);
        }else progress=Math.min(1,.45+g.elapsed*1.4);
      }else if(model.jump){
        pose='jump';progress=model.jump;
      }else if(p.glove||p.id===g.holder)pose='catch';
      if(result&&g.phase==='over'&&g.score[p.team]>g.score[1-p.team])pose='cheer';
      person(model,x,y,t,pose,progress,yaw,attack,dt,g.phase);
      if(p.id===g.pitcher&&idle)model.releasePoint.getWorldPosition(release);
      if(p.id===g.holder&&!idle)model.releasePoint.getWorldPosition(heldPoint);
      if(preparing&&p.id===g.thrower){
        model.releasePoint.getWorldPosition(throwOffset);
        throwOffset.x-=g.ball.x;throwOffset.y-=g.ball.z;throwOffset.z+=g.ball.y;
      }
      if(p.id===localId&&!batMode&&!homer){
        meRing.visible=true;meRing.scale.setScalar(1.14);
        meRing.position.copy(model.root.position);meRing.position.y+=.135;
      }
    }
    if(g.landing&&!result){
      drop.visible=edge.visible=true;
      drop.position.set(g.landing.x,.22,-g.landing.y);edge.position.copy(drop.position);
      drop.scale.setScalar(1+.1*Math.sin(t*9));edge.scale.copy(drop.scale);
    }
    if(idle&&g.winding){
      ball.position.copy(release);ball.visible=true;
      ball.scale.setScalar(.68);
    }
    if(!result&&!idle){
      ball.visible=shadow.visible=true;
      const b=g.ball,path=g.ballPath;
      if(g.phase==='pitch')pitchPosition(ball.position,b,g.pitch.progress);
      else fieldPosition(ball.position,b,path,g.elapsed);
      if(g.holder)ball.position.copy(heldPoint);
      const dist=camera.position.distanceTo(ball.position);
      const scale=(g.holder||preparing) ? .68 : g.phase==='pitch' ? .77+dist*.032 : Math.max(.82,dist*.092);
      const ground=path?fieldHeight(b.x,b.y):.006;
      // The distant ball is enlarged for readability. Keep its lower edge
      // above the turf and mound, and stop its spin when the roll ends.
      if(path)ball.position.y=Math.max(ball.position.y,ground+ball.geometry.parameters.radius*scale);
      if(path&&path.kind!=='throw'){
        const dx=b.x-path.from.x,dy=b.y-path.from.y;
        ball.rotation.set(-Math.hypot(dx,dy)/.09,-Math.atan2(dx,dy),0,'YXZ');
      }else ball.rotation.set(t*17,t*6,t*10,'XYZ');
      ball.scale.setScalar(scale);
      shadow.position.set(ball.position.x,ground+.009,ball.position.z);
      shadow.material.opacity=.34/(1+Math.max(0,b.z)*.24);
      shadow.scale.setScalar(scale*.62);
      if(!g.holder&&!reduced.matches){
        for(let i=dots.length-1;i>=0;i--){
          const m=dots[i];
          m.scale.setScalar(scale*(.87-i*.095));
          if(g.phase==='pitch'){
            const at=g.elapsed-.006*(i+1);
            m.visible=at>0;
            const tail=pitchFlight(g.pitch,at);
            pitchPosition(m.position,tail.ball,tail.progress);
          }else if(path){
            // Sample a fixed stretch of time on this path only. Copying
            // previous screen positions leaves gaps and stale pitch trails.
            const at=g.elapsed-.015*(i+1);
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
    if(faceHome&&g.phase==='play'&&g.landing){
      const distance=Math.hypot(g.landing.x-me.x,g.landing.y-me.y);
      const hint=$('#hint');
      const message=distance<3.5?'按住接球鍵！':'移向橘圈  ·  距離 '+Math.round(distance)+' 公尺';
      if(hint.textContent!==message)hint.textContent=message;
    }
  }
  effects(!reduced.matches&&game?.phase==='result'&&lastMode==='homer'?game.elapsed:0);
  lights.follow(camera,game?lastMode:'lobby',look);
  broadcast(scene,camera,game?lastMode:'lobby',quality==='high');
}
export function frame(g,id) {
  if(!g){
    game=null;lastMode='';view=0;pendingSwing=false;
    if(renderer){resize();park.userData.setScore?.(0,0,1);}
    return;
  }
  if(g.phase==='pitch'||g.ballPath||g.carryBase){
    const start=performance.now()-g.elapsed*1000;
    if(game?.phase!==g.phase||game.ballPath?.kind!==g.ballPath?.kind||game.carryBase!==g.carryBase||g.elapsed<game.elapsed){
      phaseStart=start;shownTime=g.elapsed;
      throwOffset.set(0,0,0);
    }else if(Math.abs(start-phaseStart)>100)phaseStart=start;
    else phaseStart+=(start-phaseStart)*.12;
  }else if(g.phase==='ready')pointer.style.left='0%';
  if(g.swung&&!game?.swung&&!pendingSwing)prevSwing=performance.now();
  if(g.swung||g.phase!=='pitch')pendingSwing=false;
  if(!game){camera.clearViewOffset();lastMode='';}
  game=g;localId=id;
}
export function init(positions){
  defaultPositions=positions;
  renderer=new T.WebGLRenderer({canvas:dom,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;

  broadcast=createBroadcast(renderer);
  park=buildStadium(scene);
  lights=createLights(scene,portrait,renderer,park);
  lights.setQuality(quality==='high');
  lights.setTime(timeOfDay);
  cardRenderer=new T.WebGLRenderer({alpha:true,antialias:true});
  cardRenderer.setPixelRatio(2);
  $('#portrait').append(cardRenderer.domElement);
  new ResizeObserver(()=>{if(!game)updateCard()}).observe($('#portrait'));
  loadPlayerMaps(()=>{if(!game)updateCard()});
  resize();
  window.addEventListener('resize',resize);
  function tick(now){requestAnimationFrame(tick);draw(now);}
  requestAnimationFrame(tick);
}
