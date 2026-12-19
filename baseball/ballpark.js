import * as T from 'three';
import {matchBall,celebration} from './baseball.js';
import {createLights} from './lighting.js';
import {buildStadium} from './stadium.js';
import {makePlayer} from './players.js';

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
let game,localId,selected='SS',side=1,lastPaint=0,prevSwing=0,thrower='',lastMode='',view=0;
const models=new Map(),dots=[];
let batMode=false;
const angle=new T.Vector3();
const release=vec(),heldPoint=vec();

const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const directions={right:[1,0],up:[0,1]};

const effects=celebration(scene);
const storage=(key,fallback)=>{try{return localStorage.getItem(key)||fallback}catch{return fallback}};
export let timeOfDay=['day','sunset','night'].find(x=>x===storage('maogeTime','day'))||'day';
const defaultQuality=matchMedia('(pointer:coarse)').matches?'lite':'high';
export let quality=storage('maogeQuality',defaultQuality)==='lite'?'lite':'high';
let lights;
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
  const span=.409*Math.max(1,.79*h/w);
  Object.assign(faceCam,{left:-span*w/h,right:span*w/h,top:span,bottom:-span});
  faceCam.position.set(.12,1.49,4);
  faceCam.lookAt(0,1.49,0);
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
  if(changed)updateCard();
  placeLobby();draw(performance.now(),true);
}
export function switchCamera(){view=(view+1)%2;lastMode='';return view;}
export const reversed=()=>lastMode==='mound';
export function movement(x,y){
  return [x*directions.right[0]+y*directions.up[0],x*directions.right[1]+y*directions.up[1]];
}
function followThrough(g){
  return g.phase==='play'&&g.elapsed<.15&&g.swung&&g.batter===localId;
}
function track(g,me,dt){
  const live=['play','throw','held'].includes(g.phase)&&!followThrough(g);
  const offense=g.batting===me.team;
  const mine=g.batter===me.id;
  batMode=!live&&(mine||me.pos==='C'&&!offense||g.pitcher===me.id||offense&&!view);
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
    const r=g.runners.find(p=>p.id===me.id);
    if(r){
      // Long flies should not pull the runner into the controls. Follow the
      // current base path, easing in over the final steps before a slide.
      const half=Math.min(3,Math.floor(r.progress));
      const dx=half===0||half===3?1:-1,dy=half<2?1:-1;
      const slide=r.sliding&&!reduced.matches;
      const distance=slide?3.7:(mobile?8:11);
      const path=r.target>=r.progress?1:-1;
      const bx=clamp((g.ball.x-r.x)*.055,-1.6,1.6);
      const by=clamp((g.ball.y-r.y)*.055,-1.6,1.6);
      goal.set(r.x+dy*distance,slide?2.7:(mobile?8:10.5),-r.y+dx*distance);
      center.set(r.x+dx*(slide?.65:1.4)*path+(slide?0:bx),slide?.48:.84,
                 -r.y-dy*(slide?.65:1.4)*path-(slide?0:by));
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
function person(player,x,y,t,pose,progress,yaw,attack,dt,instant){
  const obj=player.root;
  const ox=obj.position.x,oy=-obj.position.z;
  const m=Math.hypot(x-ox,y-oy);
  const running=pose==='run'||(pose==='ready'||pose==='idle')&&m>.13&&m<4&&!instant;
  const elev=Math.max(.006,.188*clamp((2.84-Math.hypot(x,y-18.44))/1.52,0,1));
  obj.position.lerp(vec(x,elev,-y),instant||m>4?1:1-Math.exp(-dt*27));
  obj.visible=true;
  const facing=running&&m>.018?Math.atan2(x-ox,oy-y):yaw;
  if(instant||!running||m>4)obj.rotation.y=facing;
  else obj.rotation.y+=Math.atan2(Math.sin(facing-obj.rotation.y),Math.cos(facing-obj.rotation.y))*(1-Math.exp(-dt*25));
  player.update(running?'run':pose,t,progress,attack);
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
      person(p,x,y,t,pos===selected?'cheer':'idle',0,pos==='C'?Math.PI:0,false,dt,true);
      if(pos===selected){
        meRing.visible=true;meRing.position.set(x,pos==='P'?.23:.135,-y);
        meRing.scale.setScalar(1.9+Math.sin(t*3)*.07);
      }
    }
  }else{
    const g=game; const me=g.players.find(p=>p.id===localId);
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
    const hit=['play','throw','held'].includes(g.phase);
    const idle=g.phase==='ready';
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
      const x=r?r.x:batter?-.935:p.x,y=r?r.y:batter?-.035:p.y;
      let yaw=Math.atan2(g.ball.x-x,y-g.ball.y);
      let pose='ready', progress=0;
      if(r){
        pose=r.sliding?'slide':'idle';
        if(r.sliding)yaw=[2.356,-2.356,-.785,.785][Math.floor(r.progress)]||0;
      }else if(batter){
        yaw=0;
        const elapsed=now-prevSwing;
        progress=elapsed<115?.43*elapsed/115:.43+.57*(elapsed-115)/346;
        pose=g.swung&&progress<1?'swing':'batter';
      }else if(p.id===g.pitcher&&(idle||g.phase==='pitch')){
        yaw=0;pose='pitch';
        progress=idle?clamp((g.elapsed-g.duration+.7)*.72/.7,0,.72):Math.min(1,.72+g.elapsed*.98);
      }else if(p.pos==='C'&&!hit){pose='catcher';yaw=Math.PI;}
      else if(p.id===thrower&&g.phase==='throw'){
        pose='throw';progress=Math.min(1,.45+g.elapsed*1.4);
      }else if(p.glove||p.id===g.holder)pose='catch';
      if(result&&g.phase==='over'&&g.score[p.team]>g.score[1-p.team])pose='cheer';
      person(model,x,y,t,pose,progress,yaw,attack,dt,idle||force);
      if(p.id===g.pitcher&&idle)model.releasePoint.getWorldPosition(release);
      if(p.id===g.holder&&!idle)model.releasePoint.getWorldPosition(heldPoint);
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
      const b=g.ball;
      ball.position.set(b.x,b.z,-b.y);
      if(g.phase==='pitch'&&g.pitch&&g.pitch.progress<.35){
        // Fade the small difference between the simulation origin and the actual wrist.
        const weight=(1-g.pitch.progress/.35)**2;
        ball.position.x+=release.x*weight;
        ball.position.y+=(release.y-1.727)*weight;
        ball.position.z+=(release.z+18.44)*weight;
      }
      if(g.holder)ball.position.copy(heldPoint);
      const dist=camera.position.distanceTo(ball.position);
      const scale=g.holder?.68:Math.max(.82,dist*.092);
      ball.rotation.set(t*17,t*6,t*10);
      ball.scale.setScalar(scale);
      shadow.position.set(ball.position.x,.015,ball.position.z);
      shadow.material.opacity=.34/(1+Math.max(0,b.z)*.24);
      shadow.scale.setScalar(scale*.62);
      if(!g.holder&&!reduced.matches){
        for(let i=dots.length-1;i>=0;i--){
          const m=dots[i];
          m.visible=g.elapsed>.03*(i+1);
          m.scale.setScalar(scale*(.87-i*.095));
          m.position.copy(i?dots[i-1].position:ball.position);
        }
      }
    }
    if(faceHome&&g.phase==='play'&&g.landing){
      const distance=Math.hypot(g.landing.x-me.x,g.landing.y-me.y);
      $('#hint').textContent=distance<3.5?'按住空白鍵接球！':'移向橘圈  ·  距離 '+Math.round(distance)+' 公尺';
    }
  }
  effects(!reduced.matches&&game?.phase==='result'&&lastMode==='homer'?game.elapsed:0);
  lights.follow(camera,game?lastMode:'lobby',look);
  renderer.render(scene,camera);
}
export function frame(g,id) {
  if(!g){
    game=null;lastMode='';view=0;
    if(renderer){resize();park.userData.setScore?.(0,0,1);}
    return;
  }
  if(g.swung&&!game?.swung)prevSwing=performance.now();
  if(g.phase==='throw'&&game?.holder)thrower=game.holder;
  if(!game){camera.clearViewOffset();lastMode='';}
  game=g;localId=id;
}
export function init(positions){
  defaultPositions=positions;
  renderer=new T.WebGLRenderer({canvas:dom,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;

  park=buildStadium(scene);
  lights=createLights(scene,portrait,renderer,park);
  lights.setQuality(quality==='high');
  lights.setTime(timeOfDay);
  cardRenderer=new T.WebGLRenderer({alpha:true,antialias:true});
  cardRenderer.setPixelRatio(Math.min(devicePixelRatio,2));
  $('#portrait').append(cardRenderer.domElement);
  resize();
  window.addEventListener('resize',resize);
  function tick(now){requestAnimationFrame(tick);draw(now);}
  requestAnimationFrame(tick);
}
