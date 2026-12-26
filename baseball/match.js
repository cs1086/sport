import {strikeoutAtPlate,strikeoutCloseup} from './officials.js?v=sport51';
import {beginSwing,holdMitt,pictureTime,pitchMark,trackPitch,switchCamera,movement,reversed,stuck,walkSceneAge,rotateFieldCamera,resetFieldCamera,setFieldSpin} from './ballpark.js?v=sport51';
import {barShown,barWaits,pressNow,resetBar,startBar} from './meter.js?v=sport51';
import {CLUBS} from './career.mjs?v=sport51';
import {DRILLS,INSIDE_LIMIT,paceText} from './drills.mjs?v=sport51';
// A throw has a bar like a pitch: pick a bag, then the strength, then let go.
// Whoever would rather leave it to the fielder can switch it off.
export let twoStep=true;
try{twoStep=localStorage.getItem('baseball.throw')!=='direct'}catch{}
export function setTwoStep(value){
  twoStep=value;
  try{localStorage.setItem('baseball.throw',value?'meter':'direct')}catch{}
}
const aiming=()=>!!g?.throwMeter&&g.throwMeter.pressed==null;
// A bag asked for just before the ball is there.
let early=null;
import {ARM_SLOTS,handSign} from './delivery.mjs?v=sport51';
import {insidePitch,limitAim,MITT,PITCHES,pitchSpeed,fieldRuling,bag,batRadius,offTarget} from './game.mjs?v=sport51';
import {createAim} from './aim.js?v=sport51';
import {updateAudio,resetAudio} from './audio.js?v=sport51';
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const visible=(s,v)=>{
  const el=$(s),hidden=!v;
  if(el.hidden!==hidden)el.hidden=hidden;
};
const attr=(el,key,value)=>{
  if(el.getAttribute(key)!==String(value))el.setAttribute(key,value);
};
const keys=new Set(), move=[0,0];
const throwBases={KeyD:1,KeyW:2,KeyA:3,KeyS:4};
const throwKey=['','D','W','A','S'];
// The result banner also describes a base. Only actual throw buttons
// carry a numeric destination, even on the play following a close call.
const throwControls=all('#fieldActions button[data-base],#floatNames button[data-throw-at]')
  .map(button=>({button,base:Number(button.dataset.base||button.dataset.throwAt)}));
const arrows={ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d'};
const defaultPower=45;
let power=defaultPower,savedPower=defaultPower;
let wire,tip,roles,mode='',g,me,player,aim=[0,0],pitchType='fast',glove=false,lastActive=false;
const isTouch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
let buntPointer=null,buntKey=false,buntSent=false,buntAim=null;
let glovePointer=null,stickPointer=null,orbitPointer=null,feedbackTimer,lastRadar=0;
let heldForward=null,extendAt=0,swingStarted=-Infinity,swungAt=null,nextRun=null;
// In a match auto-aim takes over near the pitch. Practice stays manual.
const aimer=createAim($('#zone'),matchMedia('(pointer:coarse)').matches);
const assisted=()=>mode==='bat'&&!!g?.autoAim&&!buntSent;
// From the wind-up until the ball is there, the ring of whoever plays the
// catcher is the mitt.
let raised=false,told=null,toldAt=0,telling=0;
const catching=()=>mode==='call'&&!!g&&(g.winding||g.phase==='pitch');
const ringed=()=>assisted()||catching();
const buttons={bat:'揮棒',pitch:'投球',call:'配球',def:'接球',run:'滑壘'};
const baseNames=['本壘','一壘','二壘','三壘','本壘'];
const pitchTypes=Object.keys(PITCHES);
const pitchLabel=Object.fromEntries(pitchTypes.map(type=>[type,PITCHES[type].name]));
let quick=false;
const clamp=(v,r=1)=>Math.max(-r,Math.min(r,v));
const changed=(el,v)=>{if(el.textContent!==String(v))el.textContent=v};
function setGlove(on){
  glove=on;
  $('#act').classList.toggle('down',on);
}
export function reset(){
  cancelInput();resetAudio();resetBar();
  clearTimeout(feedbackTimer);$('#feedback').textContent='';
  setSlotMenu(false);visible('#switches',false);
  g=null;mode='';aim=[0,0];lastActive=false;lastRadar=0;swungAt=null;aimer.forget();
  power=savedPower=defaultPower;raised=false;holdMitt(null);
  swingStarted=-Infinity;nextRun=null;quick=false;choosePitch('fast');
  showPower();
  $('#banner').hidden=true;
  $('#say').hidden=true;$('#chatLog').replaceChildren();$('#stick i').style.transform='';
}
function syncBunt(){
  const held=!!(buntKey||buntPointer!==null);
  if(held===buntSent&&(!held||buntAim===aim))return;
  buntSent=held;buntAim=aim;
  if(mode==='bat'&&g&&!g.swung)wire({type:'input',act:'bunt',held,aim});
  $('#bunt').setAttribute('aria-pressed',held);
  refresh();
}
function releaseBunt(){
  buntKey=false;buntPointer=null;syncBunt();
}
// Metres to the bag a runner gets to next.
const toBag=r=>Math.abs((r.target>r.progress?Math.min(r.target,Math.floor(r.progress)+1):r.target)-r.progress)*Math.hypot(19.4,19.4);
const controlled=()=>g.runners.find(r=>r.id===(g.runControl?.id||me));
function action(act,base){
  if(!g||g.phase==='over')return;
  // Whoever goes down stops at that bag. Further takes another press.
  if((act==='slide'||act==='dive')&&mode==='run'){
    const r=controlled();
    if(r&&toBag(r)<7)heldForward=null;
  }
  const more={};
  if(act==='pitch'){
    more.meter=true;
    if(quick)more.quick=true;
    startBar('pitch',0,{type:pitchType,quick});
  }else if(act==='throw'&&twoStep){
    more.meter=true;
    // The same bag again is a press on its bar.
    if(barWaits('throw',base))more.t=pressNow();
    else startBar('throw',base);
  }else if(act==='release')more.t=pressNow();
  // The rules may be a moment further on: what counts is the mark on this screen.
  else if(act==='swing')more.t=pictureTime();
  wire({type:'input',act,base,aim,power:power/100,pitchType,...more});
}
function canPickoff(base){
  return mode==='pitch'&&g.phase==='ready'&&!g.winding&&!!g.bases[base-1];
}
function acceptSign(){
  if(mode!=='pitch'||g.phase!=='ready'||g.winding||!g.pitchCall)return;
  choosePitch(g.pitchCall.type);
  aim=[...g.pitchCall.aim];
  refresh();
}
function runCommand(forward,held=null){
  heldForward=null;
  const act=forward?'advance':'retreat';
  if(mode==='bat'&&(g.swung||performance.now()-swingStarted<450)){
    // A keypress just after a local swing may precede the host's contact frame.
    nextRun={act,held};
    return;
  }
  if(g.phase==='ready'||g.phase==='pitch'){
    if(!forward||g.runControl?.canSteal)action(forward?'steal':'retreat');
    return;
  }
  if(mode!=='run')return;
  if(forward&&g.phase!=='pickoff'){
    const r=controlled();
    if(r?.sliding||r?.diving)return;
    heldForward=held;
    extendAt=r.target+1;
  }
  action(act);
}
function endAdvance(token){
  if(heldForward===token)heldForward=null;
  if(nextRun?.held===token)nextRun.held=null;
}
function setPower(percent){
  power=percent;
  if(percent<100)savedPower=percent;
  showPower();
  refresh();
}
function toggleStrongSwing(){
  if(mode!=='bat'||!g||g.swung||buntSent)return;
  setPower(power<100?100:savedPower);
}
function toggleQuick(){
  if(mode!=='pitch'||g.phase!=='ready'||g.winding||!g.bases.some(Boolean))return;
  quick=!quick;
  showPower();
}
// How hard to swing is chosen beforehand. How hard to throw is up to the bar;
// there it says what a full one gives.
function showPower(){
  const input=$('#power input'),throwing=mode==='pitch'||mode==='call';
  const velocity=pitchSpeed(pitchType,1,quick&&mode==='pitch',g?.condition);
  if(input.hidden!==throwing)input.hidden=throwing;
  input.value=power;
  changed($('#power span'),throwing?'最快':'力道');
  changed($('#power b'),throwing?velocity:power+'%');
  visible('#power small',throwing);
  attr(input,'aria-valuetext',power+'%');
  $('#quick').setAttribute('aria-pressed',String(quick));
  $('#strongSwing').setAttribute('aria-pressed',mode==='bat'&&power===100);
}
function mainAction(){
  if(!g||$('#modal').open||!$('#say').hidden)return;
  if(mode==='def'){setGlove(true);action('catch');}
  if(mode==='bat'&&!buntSent&&beginSwing(aim)){swingStarted=performance.now();swungAt=g.sequence;action('swing')}
  if((mode==='pitch'||mode==='hold')&&barWaits())return action('release');
  if((mode==='pitch'||mode==='call')&&g.phase==='ready'&&!g.winding)action(mode);
  if(mode==='run')action('slide');
}
function release(){
  if(glove){setGlove(false);if(g)wire({type:'input',glove:false})}
}
function stopStick(){
  const stick=$('#stick');
  if(stickPointer!==null&&stick.hasPointerCapture(stickPointer))stick.releasePointerCapture(stickPointer);
  stickPointer=null;move.fill(0);$('#stick i').style.transform='';outgoing();
}
export function cancelInput(){
  heldForward=nextRun=null;keys.clear();aimer.drop();setFieldSpin(0);orbitPointer=null;releaseBunt();glovePointer=null;release();stopStick();
}
const insideAim=()=>!g?.practice&&(mode==='pitch'||mode==='call');
const horizontalAim=(x,max)=>insideAim()?limitAim(x,g.batHand,max):clamp(x,max);
function sight(dropped=false){
  const ret=$('#reticle');
  ret.style.left=(1+aim[0])*50+'%';ret.style.top=(1-aim[1])*50+'%';
  const assist=assisted(),mitt=dropped||catching();
  // The ring in a match is the reach of auto-aim, or of the mitt, to scale.
  ret.style.width=(mitt?MITT/.30*100:mode==='pitch'||mode==='call'?18:buntSent?86:assist?aimer.radius(power/100,g.vision)/.30*100:
    batRadius(power/100,g?.vision)*78)+'%';
  ret.classList.toggle('square',buntSent);
  ret.classList.toggle('assist',assist);
  ret.classList.toggle('mitt',mitt);
  ret.classList.toggle('dropped',dropped);
  ret.classList.toggle('locked',!dropped&&(assist||mitt)&&aimer.locked);
  ret.classList.toggle('brush',!mitt&&insideAim()&&insidePitch(aim[0],g.batHand));
}
// The authority judges the catch. It hears where the mitt is up to thirty times
// a second, and always where it came to rest.
function tellMitt(){
  clearTimeout(telling);telling=0;
  if(!catching()||g.phase!=='pitch'||!told||offTarget(aim,told)<.003)return;
  const wait=33-(performance.now()-toldAt);
  if(wait>0){telling=setTimeout(tellMitt,wait);return}
  told=aim;toldAt=performance.now();
  wire({type:'input',aim});
}
// The mitt goes up with the wind-up. Without a sign of their own the catcher
// learns where to set up when the pitcher lets go.
function raiseMitt(){
  if(!catching()){raised=false;return}
  if(!raised){
    raised=true;told=null;
    aimer.raise(g.mitt||g.pitchCall?.aim||[0,0],g.batHand);
  }
  if(g.phase==='pitch'&&!told&&g.mitt){told=[...g.mitt];aimer.settle(g.mitt)}
}
// Take the ring where the batter points. What is on screen when they swing is
// what gets sent, and it stays put until that pitch is over.
function follow(){
  if(catching()){
    aim=aimer.cover(g.phase==='pitch'&&g.pitch?g.pitch.aim:null);
    holdMitt(aim);
    tellMitt();
    return sight();
  }
  if(!assisted())return;
  if(g.phase!=='pitch'||!g.swung&&swungAt!==g.sequence)
    aim=aimer.update(g.phase==='pitch'&&g.pitch&&!g.pitch.withdraw?pitchMark(g):null,power/100,g.vision);
  sight();
}
const refresh=()=>ringed()?follow():sight();
// A breaking pitch takes its mark along, and the ring that has caught it.
trackPitch(()=>{if(assisted()&&g.phase==='pitch')follow()});
// A held arrow key moves the ring smoothly, not at the rate keys repeat.
let gliding=false,glideAt=0;
function glide(now){
  if(!ringed()||!aimer.steering){gliding=false;return}
  if(glideAt)aimer.glide(Math.min(.05,(now-glideAt)/1000));
  glideAt=now;
  follow();
  requestAnimationFrame(glide);
}
function steer(e){
  if(!e.repeat)aimer.press(e.code);
  follow();
  if(gliding||!aimer.steering)return;
  gliding=true;glideAt=0;
  requestAnimationFrame(glide);
}
function point(e){
  if(ringed()){
    if(e.pointerType==='mouse')aimer.mouse(e.clientX,e.clientY);
    else if(e.type==='pointerdown')aimer.touch(e.pointerId,e.clientX,e.clientY);
    else aimer.drag(e.pointerId,e.clientX,e.clientY);
    return follow();
  }
  if(mode==='pitch'&&g?.winding)return;
  const b=$('#zone').getBoundingClientRect();
  if(!b.width)return;
  const x=(e.clientX-b.left)/b.width*2-1,y=1-(e.clientY-b.top)/b.height*2;
  const across=x*(reversed()?-1:1);
  const relative=across*handSign(g.batHand);
  if(e.type==='pointermove'&&(relative>1.45||relative<(insideAim()?INSIDE_LIMIT-.22:-1.45)||Math.abs(y)>1.45))return;
  aim=[horizontalAim(across,1.43),clamp(y,1.43)];
  sight();
}
const slots=Object.keys(ARM_SLOTS);
const currentHand=()=>mode==='bat'?g.batHand:g.throwHand;
const canSwitch=()=>g?.phase==='ready'&&!g.winding&&(mode==='pitch'||mode==='bat');
function setSlotMenu(open){
  visible('#slotMenu',open);
  attr($('#armSlot'),'aria-expanded',open);
}
function setHand(hand){
  setSlotMenu(false);
  if(!canSwitch())return;
  wire({type:'input',act:'switch',turn:g.turn,[mode==='bat'?'batHand':'throwHand']:hand});
}
function setSlot(armSlot){
  setSlotMenu(false);
  if(!canSwitch()||mode!=='pitch')return;
  wire({type:'input',act:'switch',turn:g.turn,armSlot});
}
function installSwitches(){
  const row=$('#switches'),menu=$('#slotMenu');
  // Each silhouette is viewed from the plate. Reflect it with the
  // pitcher's hand so low sidearm and submarine read at a glance.
  const poses=[[13,6,7,10,8,2],[12,6,7,10,3,5],[11,7,6,11,2,13],[10,10,5,16,2,21]];
  for(const [i,slot] of slots.entries()){
    const [x,y,ux,uy,hx,hy]=poses[i];
    const button=document.createElement('button');
    button.dataset.slot=slot;
    button.innerHTML='<svg aria-hidden="true" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">'+
      '<circle cx="'+x+'" cy="'+y+'" r="2" fill="currentColor"/>'+
      '<path d="M21 22L15 18L10 24M15 18L'+x+' '+(y+5)+'L20 11L23 14"/>'+
      '<path stroke="var(--gold)" d="M'+x+' '+(y+5)+'L'+ux+' '+uy+'L'+hx+' '+hy+'"/>'+
      '<circle cx="'+hx+'" cy="'+hy+'" r="1.65" fill="white" stroke="none"/></svg>'+ARM_SLOTS[slot];
    button.onclick=()=>setSlot(slot);
    menu.append(button);
  }
  for(const button of all('#hands [data-hand]'))button.onclick=()=>setHand(button.dataset.hand);
  $('#armSlot').onclick=()=>setSlotMenu(menu.hidden);
  row.onpointerdown=e=>{if(e.button===0)e.preventDefault()};
  for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
    if(!menu.hidden&&!row.contains(e.target))setSlotMenu(false);
  },true);
}
function drawSwitches(){
  const visibleNow=canSwitch();
  visible('#switches',visibleNow);
  if(!visibleNow){
    if(!$('#slotMenu').hidden)setSlotMenu(false);
    return;
  }
  const pitching=mode==='pitch',hand=currentHand()||'R';
  for(const button of all('#hands [data-hand]')){
    const side=button.dataset.hand;
    changed(button,(side==='L'?'左':'右')+(pitching?'投':'打'));
    attr(button,'aria-pressed',hand===side);
  }
  visible('#armSlot',pitching);
  if(!pitching&&!$('#slotMenu').hidden)setSlotMenu(false);
  if(pitching){
    const slot=g.armSlot||'overhand';
    changed($('#armSlot span'),ARM_SLOTS[slot]);
    attr($('#armSlot'),'aria-label','投球姿勢，'+ARM_SLOTS[slot]);
    $('#slotMenu').classList.toggle('left',hand==='L');
    for(const b of all('#slotMenu [data-slot]'))attr(b,'aria-pressed',b.dataset.slot===slot);
  }
}
function choosePitch(type){
  if(g?.pitchRanks&&!g.pitchRanks[type]){
    tip(mode==='call'?'投手尚未學會這種球路':'球員生涯 → 商城 可學習'+pitchLabel[type]);
    return;
  }
  pitchType=type;
  showPower();
  for(const el of all('[data-pitch]')){
    const active=el.dataset.pitch===type;
    el.classList.toggle('on',active);
    el.setAttribute('aria-pressed',String(active));
  }
}
function outgoing(){
  if(buntSent)syncBunt();
  if(!g||mode!=='def'&&mode!=='hold'){setFieldSpin(0);return;}
  setFieldSpin(Number(keys.has('KeyX'))-Number(keys.has('KeyZ')));
  const x=move[0]+Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
  const y=move[1]+Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown'));
  if(x||y||glove||lastActive)wire({type:'input',move:movement(x,y),glove});
  lastActive=!!(x||y||glove);
}
function say(){
  $('#say').hidden=!$('#say').hidden;cancelInput();
  if(!$('#say').hidden)$('#say input').focus();
}
export function installGame(send,notice,names){
  wire=send;tip=notice;roles=names;
  installSwitches();
  $('#power input').oninput=e=>setPower(e.target.valueAsNumber);
  changed($('#strongSwing'),isTouch?'強振':'強振 F');
  $('#strongSwing').title='按 F 切換最強力道（100%）與原 Contact 力道';
  $('#strongSwing').onclick=toggleStrongSwing;
  all('[data-pitch]').forEach(el=>el.onclick=()=>choosePitch(el.dataset.pitch));
  all('[data-pickoff]').forEach(el=>el.onclick=()=>{
    const base=+el.dataset.pickoff;
    if(canPickoff(base))action('pickoff',base);
  });
  // The second press is about timing: take it when the finger comes down.
  for(const {button,base} of throwControls){
    const press=()=>{if(mode==='hold'&&!$('#modal').open&&$('#say').hidden)action('throw',base)};
    button.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();press()};
    button.onclick=e=>{if(e.detail===0)press()};
  }
  $('#jump').onclick=()=>action('jump');
  $('#fieldDive').onclick=()=>action('dive');
  $('#relay').onclick=()=>action(aiming()?'hold':'relay');
  $('#dive').onclick=()=>action('dive');
  const bunt=$('#bunt');
  bunt.onpointerdown=e=>{
    if(mode!=='bat'||e.button!==0||buntPointer!==null||!$('#say').hidden||g.swung)return;
    e.preventDefault();
    buntPointer=e.pointerId;bunt.setPointerCapture(e.pointerId);syncBunt();
  };
  bunt.onlostpointercapture=e=>{if(e.pointerId===buntPointer){buntPointer=null;syncBunt()}};
  $('#act').onpointerdown=e=>{
    if(e.button!==0||glovePointer!==null)return;
    if(mode==='def')glovePointer=e.pointerId;
    e.preventDefault();mainAction();
  };
  $('#act').onclick=e=>{if(e.detail===0)mainAction()};
  $('#sign').onclick=acceptSign;
  $('#quick').onclick=toggleQuick;
  $('#steal').onclick=()=>runCommand(!g.runControl?.armed&&!g.runners.some(r=>r.id===g.runControl?.id&&r.stealing&&r.target>r.progress));
  $('#back').onclick=()=>runCommand(false);
  $('#forward').onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
    runCommand(true,e.pointerId);
  };
  $('#forward').onlostpointercapture=e=>endAdvance(e.pointerId);
  $('#forward').onclick=e=>{if(e.detail===0)runCommand(true)};
  $('#scene').oncontextmenu=e=>{
    if(g&&(mode==='def'||mode==='hold'))e.preventDefault();
  };
  $('#scene').onpointermove=e=>{
    const mouse=e.pointerType==='mouse';
    if(g&&!$('#zone').hidden&&(e.buttons||mode==='bat'&&mouse)&&!(mouse&&ringed()))point(e);
  };
  $('#scene').onpointerdown=e=>{
    if(!g||$('#modal').open||!$('#say').hidden)return;
    if((mode==='def'||mode==='hold')&&(e.button===0||e.button===2)){
      if(orbitPointer===null){
        orbitPointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,dragged:false,right:e.button===2};
      }
      if(e.button===2){e.preventDefault();return;}
    }
    if(e.button!==0)return;
    if(mode==='def'){
      if(glovePointer!==null)return;
      glovePointer=e.pointerId;
    }
    if(!$('#zone').hidden)point(e);
    if((e.pointerType==='mouse'&&mode==='bat')||mode==='def')mainAction();
  };
  addEventListener('pointermove',e=>{
    // Know where the mouse is between pitches as well.
    if(e.pointerType==='mouse'&&!$('#modal').open){
      if(e.target.closest?.('button,input,select,a'))aimer.leave();
      else aimer.mouse(e.clientX,e.clientY);
      follow();
    }
    if(!orbitPointer||e.pointerId!==orbitPointer.id)return;
    if(!g||(mode!=='def'&&mode!=='hold')){orbitPointer=null;return;}
    const dx=e.clientX-orbitPointer.x,dy=e.clientY-orbitPointer.y;
    orbitPointer.x=e.clientX;orbitPointer.y=e.clientY;
    if(!orbitPointer.dragged&&(orbitPointer.right||Math.hypot(e.clientX-orbitPointer.startX,e.clientY-orbitPointer.startY)>6)){
      orbitPointer.dragged=true;
      if(glovePointer===e.pointerId){glovePointer=null;release();}
    }
    if(orbitPointer.dragged)rotateFieldCamera(dx*.0085,dy*.004);
  });
  $('#camera').onclick=()=>{
    const alternate=switchCamera();
    tip(mode==='pitch'?(alternate?'本壘視角':'投手視角'):!alternate?'球員視角':mode==='bat'?'廣角打擊視角':'全場視角');
  };
  $('#chat').onclick=say;
  $('#say').onsubmit=e=>{
    e.preventDefault();const input=$('#say input');
    if(input.value.trim())wire({type:'chat',text:input.value,teamOnly:$('#say select').value==='team'});
    input.value='';input.blur();say();
  };
  const stick=$('#stick');
  function drag(e){
    const r=stick.getBoundingClientRect();
    move[0]=clamp((e.clientX-r.left-r.width/2)/32);
    move[1]=clamp((r.top+r.height/2-e.clientY)/32);
    const norm=Math.max(1,Math.hypot(...move));move[0]/=norm;move[1]/=norm;
    $('#stick i').style.transform='translate('+move[0]*31+'px,'+-move[1]*31+'px)';
  }
  stick.onpointerdown=e=>{
    if(stickPointer!==null||$('#modal').open||!$('#say').hidden)return;
    stickPointer=e.pointerId;stick.setPointerCapture(e.pointerId);drag(e);outgoing();
  };
  stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))drag(e)};
  stick.onlostpointercapture=e=>{if(stickPointer===e.pointerId)stopStick()};
  addEventListener('keydown',e=>{
    if(!g||$('#modal').open||$('#film').open||e.ctrlKey||e.metaKey||e.altKey)return;
    const arrow=arrows[e.code], key=arrow||e.key.toLowerCase(), base=throwBases[e.code];
    if(!$('#say').hidden){if(key==='escape')say();return;}
    if(arrow&&e.target.matches('input[type=range]')&&!buntSent)return;
    if(!$('#slotMenu').hidden&&e.key==='Escape'){
      e.preventDefault();setSlotMenu(false);$('#armSlot').focus();return;
    }
    if(!$('#switches').hidden){
      if(e.target.closest?.('#switches')&&key==='enter')return;
      if(!e.repeat&&e.code==='KeyH'){
        e.preventDefault();setHand(currentHand()==='L'?'R':'L');return;
      }
      if(!e.repeat&&e.code==='KeyJ'&&mode==='pitch'){
        e.preventDefault();setSlot(slots[(slots.indexOf(g.armSlot)+1)%slots.length]);return;
      }
    }
    if(e.code==='KeyI'&&g.walkToken&&!e.repeat){
      e.preventDefault();$('#intentionalWalk').click();return;
    }
    if(key==='enter'){e.preventDefault();say();return;}
    if(key===' '||arrow)e.preventDefault();
    if(key===' '&&!e.repeat)mainAction();
    if(key==='v'&&!e.repeat)$('#camera').click();
    if(mode==='def'||mode==='hold'){
      if(arrow||e.code==='KeyZ'||e.code==='KeyX'){
        keys.add(e.code);if(!e.repeat)outgoing();
      }else if(!e.repeat){
        if(e.code==='KeyC'){resetFieldCamera(false);return;}
        if(e.code==='KeyQ'){resetFieldCamera(true);return;}
        if(mode==='def'&&e.code==='KeyW')action('jump');
        if(mode==='def'&&e.code==='KeyS')action('dive');
        const want=/^[1234]$/.test(key)?+key:mode==='hold'||e.code==='KeyD'||e.code==='KeyA'?base:0;
        if(mode==='def'&&want)early={base:want,at:performance.now()};
        if(mode==='hold'&&e.code==='KeyE')action(aiming()?'hold':'relay');
        if(mode==='hold'&&want)action('throw',want);
      }
    }else if((mode==='run'||mode==='bat'&&!buntSent&&
        (g.runControl?.canSteal||g.swung||performance.now()-swingStarted<450))&&
        (e.code==='KeyW'||e.code==='KeyS'||mode==='run'&&(key==='w'||key==='s'))){
      e.preventDefault();
      if(!e.repeat)runCommand(e.code==='KeyW'||e.code==='ArrowUp',e.code);
      return;
    }else if(mode==='run'&&!e.repeat){
      if(e.code==='KeyR')action('slide');
      if(e.code==='KeyG')action('dive');
    }else if((mode==='pitch'||mode==='call')&&!e.repeat){
      if(e.code==='KeyQ')acceptSign();
      if(base&&canPickoff(base))action('pickoff',base);
      if(e.code==='KeyF')toggleQuick();
      if(/^[123456]$/.test(key)&&g.phase==='ready'&&!g.winding)choosePitch(pitchTypes[+key-1]);
    }else if(mode==='bat'&&!g.swung&&!e.repeat){
      if(e.code==='KeyC'){e.preventDefault();buntKey=true;syncBunt()}
      if(e.code==='KeyF'&&!buntSent)toggleStrongSwing();
    }
    if((mode==='bat'&&['w','a','s','d'].includes(key))||((mode==='call'||mode==='pitch'&&!g.winding)&&arrow)){
      if(ringed())return steer(e);
      // Holding a direction through contact must not repeat past the plate.
      if(buntSent&&e.repeat)return;
      const dx=buntSent?.36:.18;
      aim=[horizontalAim(aim[0]+(key==='a'?-dx:key==='d'?dx:0)*(reversed()?-1:1),1.4),clamp(aim[1]+(key==='w'?.18:key==='s'?-.18:0),1.4)];
      sight();if(buntSent)syncBunt();
    }
  });
  addEventListener('keyup',e=>{endAdvance(e.code);keys.delete(e.code);aimer.free(e.code);if(e.code==='KeyC'){buntKey=false;syncBunt()}if(e.code==='Space'&&glovePointer===null)release();outgoing()});
  addEventListener('blur',cancelInput);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelInput()});
  const finishPointer=e=>{
    endAdvance(e.pointerId);
    if(orbitPointer?.id===e.pointerId)orbitPointer=null;
    aimer.lift(e.pointerId);
    if(e.pointerId===buntPointer){buntPointer=null;syncBunt()}
    if(e.pointerId===stickPointer)stopStick();
    if(e.pointerId===glovePointer){glovePointer=null;release();}
  };
  addEventListener('pointerup',finishPointer);addEventListener('pointercancel',finishPointer);
  setInterval(outgoing,50);
  choosePitch('fast');
}
function radar(){
  const c=$('#radar').getContext('2d');
  c.clearRect(0,0,360,270);
  const dot=(x,y,r,color)=>{
    c.beginPath();c.arc(180+x*2.25,243-y*2.15,r,0,Math.PI*2);c.fillStyle=color;c.fill();
  };
  c.lineWidth=3;c.strokeStyle='#c9e6ff91';
  c.beginPath();c.moveTo(180,243);c.lineTo(21,91);c.quadraticCurveTo(180,-43,339,91);c.closePath();c.stroke();
  c.beginPath();c.moveTo(136,201);c.lineTo(180,159);c.lineTo(224,201);c.stroke();
  for(let n=1;n<=4;n++){
    const {x,y}=bag(n);
    if(n===g.throwBase||n===g.carryBase)dot(x,y,16,'#73ffe6ae');
    c.save();c.translate(180+x*2.25,243-y*2.15);c.rotate(Math.PI*.25);
    c.fillStyle='#f6ebcb';c.fillRect(-5,-5,10,10);c.restore();
  }
  const route=(a,b,color)=>{
    c.strokeStyle=color;c.lineWidth=3;c.setLineDash([6,6]);
    c.beginPath();c.moveTo(180+a.x*2.25,243-a.y*2.15);c.lineTo(180+b.x*2.25,243-b.y*2.15);c.stroke();
    c.setLineDash([]);
  };
  for(const r of g.runners){
    if(r.target!==r.progress)route(r,bag(r.target>r.progress?Math.floor(r.progress)+1:Math.floor(r.progress)),'#ffb377');
  }
  if(g.ballPath?.kind==='throw')route(g.ball,g.ballPath.to,'#aff9ff');
  else if(g.landing)route(g.ball,g.landing,'#ffffff9e');
  for(const p of [...g.players.filter(p=>p.team!==g.batting),...g.runners]){
    if(p.id===me||p.id===g.runControl?.id)dot(p.x,p.y,13,'#ffd439');
    dot(p.x,p.y,7,p.team===undefined?'#ff663a':'#62bdff');
  }
  if(g.landing)dot(g.landing.x,g.landing.y,10,'#ff8730');
  dot(g.ball.x,g.ball.y,9,'#061021');dot(g.ball.x,g.ball.y,6,'white');
}
function drawStrategy(runner){
  const sign=g.phase==='ready'&&!g.winding&&g.pitchCall;
  visible('#sign',mode==='pitch'&&!!sign);
  visible('#callSpot',!!sign&&(mode==='pitch'||mode==='call'));
  if(sign){
    const [x,y]=sign.aim;
    const spot=$('#callSpot');
    spot.style.left=(1+x)*50+'%';spot.style.top=(1-y)*50+'%';
    const side=x*(reversed()?-1:1);
    const location=insidePitch(x,g.batHand)?'貼身':(side<-.34?'左':side>.34?'右':'')+(y<-.34?'下':y>.34?'上':'')||'正中';
    const applied=pitchType===sign.type&&aim[0]===x&&aim[1]===y;
    changed($('#sign strong'),pitchLabel[sign.type]+'・'+location);
    changed($('#sign em'),applied?'已採用':isTouch?'採用':'採用 Q');
    attr($('#sign'),'aria-pressed',applied);
    attr($('#sign'),'title',sign.reason||'隊友暗號');
  }
  const steal=mode==='bat'&&g.runControl?.canSteal&&!g.swung;
  visible('#steal',steal);
  if(steal){
    const going=g.runControl.armed||runner.stealing&&runner.target>runner.progress;
    changed($('#steal b'),g.runControl.base+'B');
    const lead=runner.stealing?(going?'起跑':'回壘中'):going?'準備':'代跑';
    const risk=!runner.stealing&&runner.lead>3.55;
    $('#steal').classList.toggle('risk',risk);
    attr($('#steal'),'title',risk?'離壘較遠，小心牽制':'投手抬腿時起跑');
    const distance=!runner.stealing&&runner.lead>0?'　'+runner.lead.toFixed(1)+' m':'';
    changed($('#steal span'),(risk?'警戒':lead)+'・盜'+baseNames[g.runControl.base+1]+distance);
    changed($('#steal em'),going?(isTouch?'退壘':'退壘 S'):(isTouch?'盜壘':'盜壘 W'));
    attr($('#steal'),'aria-pressed',!!going);
  }
}
function stealAlert(){
  const catcher=g.catcher===me;
  const threat=catcher&&(mode==='call'||mode==='hold')&&g.runners
    .filter(r=>r.stealing&&r.target!==r.progress)
    .sort((a,b)=>b.progress-a.progress)[0];
  const base=threat&&(threat.target>threat.progress?Math.floor(threat.progress)+1:Math.floor(threat.progress));
  if(mode==='hold'){
    for(const {button,base:n} of throwControls){
      const urgent=base===n&&base!==4;
      button.classList.toggle('urgent',urgent);
      const end=bag(n);
      const covered=g.players.some(p=>p.team===player.team&&p.id!==me&&Math.hypot(end.x-p.x,end.y-p.y)<1.5);
      button.classList.toggle('covered',covered);
      attr(button,'title',baseNames[n]+(covered?'有人補位':'目前無人站壘'));
    }
  }
  if(!threat)return '';
  if(base===4)return '跑者衝本壘！守住本壘觸殺';
  const destination=baseNames[base];
  const play=threat.target>threat.progress?'盜':'退回';
  return '跑者'+play+destination+'！'+(mode==='call'?'接球後':'')+(isTouch?'點':'按 '+throwKey[base]+' 傳')+destination;
}
function reviewPitch(selectable){
  const last=g.pitchReview;
  const involved=[g.batter,g.pitcher,g.catcher].includes(me);
  const shown=!!last&&involved&&g.phase!=='over';
  const atPlate=shown&&(g.phase==='ready'||g.phase==='result'&&last.atPlate&&!strikeoutCloseup(g)&&!fieldRuling(g)&&(!g.walkFrom||walkSceneAge(g)<0));
  visible('#zone',selectable||atPlate);
  const dropped=atPlate&&g.phase==='result'&&g.catcher===me&&!!g.mitt;
  if(dropped){aim=[...g.mitt];sight(true)}
  visible('#reticle',selectable||dropped);
  visible('#lastSpot',atPlate);
  $('#lastSpot').classList.toggle('impact',!!(g.phase==='result'&&g.pitch?.withdraw));
  // A ball drawn over the back of the mitt would look stuck to it.
  $('#lastSpot').classList.toggle('caught',g.phase==='result'&&g.catcher===me&&!g.mitt&&g.elapsed<.62);
  visible('#pitchReview',shown);
  if(!shown)return;
  const [x,y]=last.aim;
  for(const dot of [$('#lastSpot'),$('#pitchReview i')]){
    dot.style.left=(1+x)*50+'%';
    dot.style.top=(1-y)*50+'%';
  }
  const zone=$('#pitchReview .miniZone');
  zone.classList.toggle('reverse',reversed());
  // Scale the *whole* thumbnail on deep inside pitches, leaving the true
  // horizontal distance and the marker on the field unchanged.
  zone.style.scale=Math.abs(x)>1.5?String(1.5/Math.abs(x)):'';
  changed($('#pitchReview strong'),pitchLabel[last.type]);
  attr($('#pitchReview'),'title',pitchLabel[last.type]+' Lv. '+(last.rank||1));
  changed($('#pitchReview b'),last.speed);
  const hit=g.contactReport, steal=g.stealReport;
  const stats=$('#playStats');
  const running=steal&&(g.stealPlay||g.phase==='result'&&/盜壘|安全回壘/.test(g.message));
  const delivery=me===g.pitcher&&g.releaseReport;
  visible('#playStats',hit?.exitSpeed||running||delivery);
  if(hit?.exitSpeed){
    changed(stats.children[0],'擊球初速　'+hit.exitSpeed+' km/h');
    changed(stats.children[1],'仰角 '+hit.launchAngle+'°　'+(hit.projected?'推估 ':'')+hit.distance+' m');
  }else if(running){
    changed(stats.children[0],'離壘 '+steal.lead.toFixed(1)+' m');
    changed(stats.children[1],steal.popTime?'傳球 '+steal.popTime.toFixed(2)+' 秒':steal.delay<60?'抓準起跑':'晚起跑 '+steal.delay+' ms');
  }else if(delivery){
    const {offset,perfect,inZone,power,cost,boost}=delivery;
    const verdict=offset===null?'沒按控球':perfect?'完美控球':inZone?'精準控球':(offset<0?'早了 ':'晚了 ')+Math.abs(offset)+' ms';
    changed(stats.children[0],verdict+(boost?'　球速 '+(boost>0?'+':'')+boost:''));
    changed(stats.children[1],power==null?'':'力道 '+Math.round(power*100)+'%　體力 -'+cost+'%');
  }
}
export function paint(state,id,race=null){
  const prev=g;g=state;me=id;
  player=g.players.find(p=>p.id===me);
  if(!player)return;
  const defense=g.batting!==player.team;
  const active=['play','throw','held','pickoff'].includes(g.phase);
  const runner=g.runners.find(r=>r.id===(g.runControl?.id||id));
  const isRunning=runner&&(runner.id===id||active)&&!(g.pitch?.withdraw&&g.batter===id&&g.phase==='result');
  const ended=g.phase==='over'||g.phase==='result';
  const nextMode=ended?'result':g.practice&&active?'drive':g.phase==='foul'?'foul':defense?g.pitcher===id&&!active?'pitch':g.catcher===id&&!active?'call':
    g.holder===id||aiming()?'hold':'def':isRunning?'run':g.batter===id&&!active?'bat':'watch';
  if(nextMode!==mode){
    if(mode==='bat')releaseBunt();
    if(mode==='def'||mode==='hold'){
      if(nextMode==='def'||nextMode==='hold'){glovePointer=null;release()}
      else cancelInput();
    }
    mode=nextMode;
    if(mode!=='pitch')quick=false;
    $('#hud').dataset.mode=mode;
    if(mode==='pitch'||mode==='call'||mode==='bat'){aim=[0,0];aimer.centre();showPower()}
    if(mode!=='run')heldForward=null;
    if(mode==='run'&&nextRun)runCommand(nextRun.act==='advance',nextRun.held);
    nextRun=null;
    if(mode==='hold'&&early&&!aiming()&&performance.now()-early.at<900)action('throw',early.base);
    if(mode!=='def')early=null;
    swingStarted=-Infinity;
    refresh();
  }
  raiseMitt();
  follow();
  const cursor=mode==='bat'||catching()?'crosshair':'';
  if($('#scene').style.cursor!==cursor)$('#scene').style.cursor=cursor;
  if(quick&&!g.bases.some(Boolean)){quick=false;showPower()}
  if(mode==='pitch'||mode==='call'){
    const locked=g.phase!=='ready'||g.winding;
    if(g.pitchRanks&&!g.pitchRanks[pitchType])choosePitch('fast');
    for(const button of all('[data-pitch]')){
      const type=button.dataset.pitch;
      const rank=g.pitchRanks?.[type]??(type==='fast'?1:0);
      if(button.dataset.rank!==String(rank)){
        button.dataset.rank=String(rank);
        const label=pitchLabel[type]+' · '+(rank?'Lv. '+rank:mode==='call'?'投手尚未學習':'到生涯商城學習');
        button.title=label;
        button.setAttribute('aria-label',label);
      }
      if(button.disabled!==(!rank||locked))button.disabled=!rank||locked;
    }
    $('#pitches').classList.toggle('reverse',!!reversed()===(g.throwHand==='L'));
    if(prev?.batHand!==g.batHand&&!catching()){
      aim=[horizontalAim(aim[0],1.5),aim[1]];
      sight();
    }
  }
  // Holding W or the touch button queues exactly one more bag on approach.
  // A short press still advances once, independent of OS key repeat.
  if(runner?.sliding||runner?.diving)heldForward=null;
  if(heldForward!==null&&runner&&runner.target===extendAt&&extendAt<4&&runner.progress>=extendAt-.12){
    extendAt++;
    action('advance');
  }
  // The server measures contact against the locked aim, not the render clock.
  if(g.contactReport&&!prev?.contactReport&&g.batter===id){
    const {offset,quality,wide}=g.contactReport;
    const timing=Math.abs(offset)<=42?'時機準確':offset<0?'早了 '+Math.abs(offset)+' ms':'晚了 '+Math.abs(offset)+' ms';
    const report=$('#feedback');
    const foul=g.message.includes('界外');
    const impact=foul?'界外球':quality>72?'扎實擊球':quality>10?'擊中來球':g.phase==='foul'||quality>-14?'擦棒':'未擊中';
    report.textContent=g.contactReport.bunt?
      (foul?'短打界外':g.phase==='foul'?'短打　·　'+g.message:quality>10?'短打成功':'短打落空'):(wide?'沒瞄準　·　':'')+timing+'　·　'+impact;
    report.classList.toggle('good',!foul&&g.phase!=='foul'&&quality>55);
    clearTimeout(feedbackTimer);
    feedbackTimer=setTimeout(()=>report.textContent='',1050);
  }
  if(g.phase==='ready'&&prev?.phase!=='ready'||ended&&prev?.phase==='foul')$('#feedback').textContent='';
  // How far short of it the mitt was, unless there is a ball to go after.
  if(g.catcher===id&&prev?.phase==='pitch'&&g.phase==='result'&&g.mitt&&g.pitch){
    const report=$('#feedback');
    report.textContent='漏接　·　手套差 '+Math.max(1,Math.round((offTarget(g.mitt,g.pitch.aim)-MITT)*100))+' 公分';
    report.classList.remove('good');
    clearTimeout(feedbackTimer);
    feedbackTimer=setTimeout(()=>report.textContent='',1350);
  }
  updateAudio(g);
  const teams=g.clubs??[0,1];
  all('#runs>div').forEach((el,i)=>{
    const club=CLUBS[teams[i]];
    changed(el.querySelector('b'),g.score[i]);el.classList.toggle('up',i===g.batting);
    if(!prev||el.dataset.club!==String(teams[i])){
      changed(el.querySelector('span'),club.short);changed(el.querySelector('i'),club.mark);
      el.dataset.club=teams[i];el.style.setProperty('--kit',club.color);
    }
  });
  const aboard=g.bases.map((v,i)=>v?baseNames[i+1]:'').filter(Boolean).join('、');
  attr($('#board'),'aria-label',CLUBS[teams[0]].short+' '+g.score[0]+' 比'+CLUBS[teams[1]].short+' '+g.score[1]+'，'+g.inning+' 局'+(g.batting?'下':'上')+'，'+g.balls+' 壞球、'+g.strikes+' 好球、'+g.outs+' 出局，'+(aboard?aboard+' 有人':'壘上無人'));
  const drill=g.practice;
  if(!prev||prev.practice?.kind!==g.practice?.kind){
    $('#board').classList.toggle('training',!!drill);
    visible('#drillBoard',!!drill);
    $('#board').title=drill?'本次特訓':'本場紀錄與逐局比分';
  }
  if(drill){
    const attempt=Math.min(drill.limit,drill.done+(ended?0:1));
    changed($('#drillBoard strong'),DRILLS[drill.kind]);
    changed($('#drillBoard small'),'第 '+attempt+' / '+drill.limit+' 球');
    changed($('#drillBoard b'),drill.score);
    const vs=drill.kind==='daily'?paceText(race,drill.done,drill.score):'';
    visible('#paceNote',!!vs);
    changed($('#paceNote'),vs);
    attr($('#board'),'aria-label',DRILLS[drill.kind]+'，第 '+attempt+' 球，'+drill.score+' 分');
  }
  changed($('#diamond b'),g.inning+(g.batting?' ▼':' ▲'));
  all('#diamond i').forEach((el,i)=>el.classList.toggle('occupied',!!g.bases[i]));
  all('#counts>div').forEach((row,n)=>[...row.querySelectorAll('i')].forEach((el,i)=>el.classList.toggle('lit',[g.balls,g.strikes,g.outs][n]>i)));
  const batter=g.players.find(p=>p.id===g.batter);
  const role=defense?roles[player.pos][0]:isRunning?'跑壘':g.batter===me?'打擊':'等待打擊';
  changed($('#identity b'),defense?player.pos:isRunning?'RUN':'BAT');
  changed($('#identity strong'),player.name+' · '+role);
  changed($('#identity small'),CLUBS[teams[player.team]].name+'　'+g.innings+' 局賽');
  const speed=g.pitch&&(!g.pitchReview||![g.batter,g.pitcher,g.catcher].includes(me))?pitchLabel[g.pitch.type]+'　'+g.pitch.speed+' km/h':'';
  const calling=mode==='pitch'||mode==='call';
  const meter=calling&&g.condition?'P '+(g.stats[g.pitcher]?.pitches??0)+'　體力 '+g.condition.energy+'%　·　':'';
  const log=$('#gameLog');
  const slot=g.order?.[g.batting]?.indexOf(g.batter)??-1;
  const waiting=g.order?.[player.team]?.indexOf(me)??-1;
  const label=slot<0?(calling?'':'打者　'):'第 '+(slot+1)+' 棒　';
  const info=calling?'':mode==='watch'&&waiting>=0&&!defense?'　·　你是第 '+(waiting+1)+' 棒':'　·　'+(defense?'守備':'進攻');
  const matchUp=mode==='bat'?((slot>=0?label:'')+(g.throwHand==='L'?'左投':'右投')+'・'+(ARM_SLOTS[g.armSlot]||'上肩')):'';
  const box=calling&&g.batHand==='L'?'左打　':'';
  changed(log,active?g.message:speed||matchUp||meter+label+box+batter.name+(batter.bot&&slot<0?'  AI':'')+info);
  log.classList.toggle('tired',!!(calling&&g.condition?.energy<30));
  if(drill){
    const report=drill.kind==='pitch'?'控球　·　每球最高 100 分':'最遠 '+drill.longest+' m　·　全壘打 '+drill.homers;
    changed(log,active?g.contactReport.distance+' m　·　'+g.contactReport.exitSpeed+' km/h':report);
    changed($('#identity small'),drill.kind==='pitch'?'精準投球':drill.slow?'慢速練習':'十球打擊');
  }
  const selectable=mode==='bat'||mode==='pitch'||mode==='call';
  drawSwitches();
  drawStrategy(runner);
  $('#hud').classList.toggle('aiming',selectable);
  visible('#options',selectable);visible('#pitches',mode==='pitch'||mode==='call');
  const running=active&&g.phase!=='pickoff';
  visible('#act',!!buttons[mode]&&(mode!=='run'||running));
  visible('#fieldActions',mode==='hold');visible('#jump',mode==='def');
  visible('#fieldDive',mode==='def');
  changed($('#jump'),isTouch?'跳接':'跳接 W');
  changed($('#fieldDive'),isTouch?'撲球':'撲球 S');
  visible('#baseActions',mode==='run');visible('#forward',mode==='run'&&(running||g.runControl?.canSteal&&g.phase!=='pickoff'));
  changed($('#forward'),(running?'進壘':'盜'+baseNames[(g.runControl?.base??1)+1])+(isTouch?'':' W'));
  attr($('#forward'),'aria-pressed',heldForward!==null||!!g.runControl?.armed);
  changed($('#back'),isTouch?'退壘':'退壘 S');
  changed($('#dive'),isTouch?'撲壘':'撲壘 G');
  const pickoff=mode==='pitch'&&g.phase==='ready'&&!g.winding&&g.bases.some(Boolean);
  visible('#intentionalWalk',!!g.walkToken);
  visible('#pickoffs',pickoff);
  visible('#pitchTactics',pickoff||g.walkToken);
  if(!$('#pickoffs').hidden)all('[data-pickoff]').forEach(el=>{
    const base=+el.dataset.pickoff;
    el.hidden=!canPickoff(base);
    const runner=g.runners.find(r=>g.bases[base-1]===r.id);
    el.classList.toggle('risk',runner?.lead>3.55);
  });
  visible('#stick',isTouch&&['def','hold'].includes(mode));
  reviewPitch(selectable);
  visible('#target',g.phase==='pitch'&&(mode==='bat'||mode==='call'));
  visible('#throwKeys',mode==='def'&&!player.lunge);
  changed($('#throwKeys span'),twoStep?'選壘包再按兩下':'持球後');
  changed($('#relay span'),aiming()?'收手':'中繼');
  visible('#strongSwing',mode==='bat');
  $('#strongSwing').disabled=g.swung||buntSent;
  visible('#bunt',mode==='bat');
  $('#bunt').disabled=g.swung;
  changed($('#bunt'),buntSent?'短打中':isTouch?'按住短打':'短打 C');
  $('#power input').disabled=buntSent||((mode==='pitch'||mode==='call')&&(g.winding||g.phase!=='ready'));
  visible('#radar',!drill&&!selectable&&!ended&&mode!=='foul');
  if(!$('#radar').hidden&&performance.now()-lastRadar>65){radar();lastRadar=performance.now();}
  $('#banner').classList.toggle('hr',ended&&/^(場內)?全壘打/.test(g.message));
  visible('#banner',ended);
  if(ended){
    const banner=$('#banner'),call=fieldRuling(g);
    changed(banner,g.message);
    // What the booth says about a ball over the fence, also for whoever has the sound off.
    if(g.homerTrot)banner.dataset.quote='像大跌的股票一樣，回不來了！';
    else delete banner.dataset.quote;
    if(strikeoutAtPlate(g)){
      banner.dataset.ruling='out';
      banner.dataset.base='K';
    }else if(g.ballPath?.kind==='foul'){
      banner.dataset.ruling='foul';
      banner.dataset.base=g.ballPath.to.x<0?'三壘側':'一壘側';
    }else if(call){
      const catchOut=call.kind==='catch';
      banner.dataset.ruling=catchOut?'out':call.kind;
      banner.dataset.base=catchOut?'OUT':baseNames[call.base]+(call.kind==='safe'?'  SAFE':'  OUT');
    }else{
      delete banner.dataset.ruling;delete banner.dataset.base;
    }
  }
  visible('#releaseCue',barShown(g));
  const waits=mode==='pitch'&&barWaits('pitch');
  if(buttons[mode])changed($('#act'),(waits==='power'?'定力道':waits?'出手':g.pitchMeter?'已出手':buttons[mode])+(isTouch?'':mode==='run'?' R':'  ␣'));
  $('#act').disabled=(mode==='pitch'||mode==='call')&&(g.phase!=='ready'||g.winding&&!waits)||mode==='bat'&&(g.phase!=='pitch'||g.swung||buntSent)||mode==='run'&&!active;
  const seconds=Math.max(0,Math.ceil(g.duration-g.elapsed));
  if((mode==='pitch'||mode==='call')&&g.phase==='ready'&&!g.winding)attr($('#act'),'data-seconds',seconds+' 秒');
  else $('#act').removeAttribute('data-seconds');
  const gap=runner&&toBag(runner);
  const runTip=g.tagUp?'接殺後可進壘':g.flyHold&&runner&&runner.progress>=1?'等接殺後起跑':runner&&gap<7&&gap>.05?(isTouch?'可滑壘或撲壘':'R 滑壘　G 撲壘'):'按住'+(isTouch?'進壘':' W ')+'連續推進';
  const warning=insideAim()&&insidePitch(aim[0],g.batHand)&&g.phase==='ready'&&!g.winding;
  const throwPrep=g.phase==='throw'&&g.thrower===player.id&&g.ballPath?.footwork&&g.elapsed<(g.ballPath.recovery||0)+(g.ballPath.setup||0)
    ?({both:'穩住重心並墊步蓄力…',brace:'煞車穩住重心…',hop:'長傳墊步蓄力…'}[g.ballPath.footwork]||''):'';
  const aimed=aiming()&&g.throwMeter.base,pressed=aimed&&barWaits('throw',aimed);
  // The ball got away from the catcher and they are still at their bag. One
  // that lies in front of the plate is nothing to run on.
  const wild=g.loose&&g.phase==='play'&&runner&&runner.target<=runner.progress&&runner.progress>=1;
  const chance=wild&&g.ballPath?.to.y<-5&&Math.floor(runner.progress)+1;
  const blocked=chance<4&&g.runners.some(r=>r!==runner&&r.target===chance);
  // The feet have to wait: whoever is on the bar needs to know about the presses.
  const hint=warning?'內角貼身 · 小心觸身球':aimed?
      (pressed==='power'?(isTouch?'再點'+baseNames[aimed]:'再按 '+throwKey[aimed]+' ')+'定力道，不按就是全力':
        '折返進黃色區再'+(isTouch?'點一次'+baseNames[aimed]:'按一次 '+throwKey[aimed])):throwPrep||stealAlert()||{
    pitch:waits==='power'?'越接近滿格按，球越快，也越難控':waits?'折返進綠區時按出手':g.pitchMeter?'已出手':
      g.winding?'投手準備出手！':g.phase==='ready'?(quick?'快投防盜壘 · 減速 5 km/h':drill?'採用暗號，投球後按兩下':(isTouch?'':'投球後')+'按兩下：① 力道 ② 控球')+'　'+seconds+' 秒':pitchLabel[g.pitch?.type]+'  ·  投球中',
    call:g.winding?'準備接球！用'+(isTouch?'手指':'滑鼠或方向鍵')+'移動手套':g.phase==='pitch'?'手套蓋住藍色落點':(g.pitchCall?.manual?'暗號已送出':'選球種和位置，送出暗號')+'　'+seconds+' 秒',
    bat:buntSent?(isTouch?'另一指瞄準':'方向鍵調整方向')+'，放開可收棒':
      g.phase==='ready'&&!g.winding?(g.autoAim?(isTouch?'拖曳黃圈罩住藍色落點就自動瞄準':'黃圈罩住藍色落點就自動瞄準 · F 切換強振'):isTouch?'觸碰九宮格瞄準':'滑鼠或方向鍵瞄準 · F 切換強振')+'　'+seconds+' 秒':'',
    def:stuck(player)||(isTouch?'搖桿移動　拖曳轉視角　按住接球':'方向鍵移動　空白鍵接球　拖曳 / ZX 轉視角'),
    hold:(isTouch?'搖桿':'方向鍵')+'踩壘或'+(twoStep?'選壘包傳球':'傳球')+' · 拖曳/ZX 轉視角　'+Math.max(0,g.duration-g.elapsed).toFixed(1),
    run:blocked?'漏接！等前面的跑者先跑':chance?'漏接！'+(isTouch?'點進壘':'按 W ')+(chance===4?'搶':'上')+baseNames[chance]:wild?'球掉在捕手身前，先別跑':g.loose&&runner?.id===g.batter&&runner.progress<1?'不死三振！快跑上一壘':running?(runner?.target<runner?.progress?'退回':'前往')+baseNames[runner?.target]+'　·　'+runTip:
      g.phase==='pickoff'?'投手牽制！快撲回壘包':runner?.stealing?(runner.target>runner.progress?'盜壘起跑！':'退回壘包'):
      g.runControl?.armed?'準備盜壘，留意牽制':'留意牽制，可退壘或撲回',
    drive:'',
    watch:g.loose?'漏接！隊友看準機會進壘':'隊友打擊中　·　可切換視角觀戰'
  }[mode];
  visible('#hint',!!hint);
  if(hint&&!(mode==='def'&&g.landing))changed($('#hint'),hint);
}
