// The bar of a pitch or a throw, as it is on this device.
//
// The rules judge the presses, by the time the player's own bar showed. In a
// room it runs from their own first press: the trip over the network must not
// turn a good release into a late one, and neither must a slow picture.
import {MARK, MARK_AT, PEAK, aimZone, needle, pressBar} from './throwing.mjs?v=sport47';
import {meterZone, sweepOf} from './drills.mjs?v=sport47';
import {pitchSpeed} from './game.mjs?v=sport47';

const cue=document.querySelector('#releaseCue');
const tag=cue.querySelector('.meter-tag'),sub=cue.querySelector('.meter-sub'),mark=cue.querySelector('.meter-mark');
const coarse=matchMedia('(pointer:coarse)').matches;
const BAG_NAMES=['','一壘','二壘','三壘','本壘'],BAG_KEYS=['','D','W','A','S'];
const bagButtons=[0,1,2,3,4].map(n=>[...document.querySelectorAll('#fieldActions [data-base="'+n+'"],#floatNames [data-throw-at="'+n+'"]')]);
const TOLD=.4                    // s for the rules to confirm a press
const SHOWN={throw:.95,pitch:.6} // s the outcome stays up after the ball is gone

let game=null,shown={at:0,elapsed:0};
// What this player has pressed, until the rules have it as well.
let own=null;
// The bar of the pitch that is on its way to the plate.
let last=null;

const meterOf=(g,kind)=>kind==='throw'?g?.throwMeter:kind==='pitch'?g?.pitchMeter:null;
const since=(now,at)=>(now-at)/1000;
function ownBar(now){
  if(!own)return null;
  const rules=meterOf(game,own.kind);
  if(rules&&(rules.base??0)===own.base)own.seen=true;
  // Over, or turned down.
  else if(own.seen||since(now,own.at)>(game?.solo?.1:.6))own=null;
  return own;
}
// The bar as the rules have it, with whatever this player did a moment ago.
function current(now=performance.now()){
  const mine=ownBar(now),kind=game?.throwMeter?'throw':game?.pitchMeter||mine?.kind==='pitch'?'pitch':null;
  if(!kind)return null;
  const rules=meterOf(game,kind),match=mine?.kind===kind&&(!rules||(rules.base??0)===mine.base)?mine:null;
  const bar={kind,recovery:0,...(rules??{...match.plan,power:null,pressed:null})};
  const official=rules?shown.elapsed+Math.min(.067,since(now,shown.at))-(bar.from||0):null;
  const local=match&&since(now,match.at);
  bar.t=official===null?local:game.solo||!match||Math.abs(local-official)>1?official:local;
  // Turned down after all, it runs on.
  if(match&&since(now,match.told)<TOLD){bar.power??=match.power;bar.pressed??=match.pressed}
  return bar;
}
export function startBar(kind,base=0,choice=null){
  own={kind,base,at:performance.now(),told:-Infinity,power:null,pressed:null,seen:false,
    plan:choice&&{...choice,sweep:sweepOf(choice.quick,game?.condition?.energy)}};
  last=null;
}
// Which press the bar is waiting for: 'power', 'release', or null for none. A
// bag asked for a moment ago has a bar on its way.
export function barWaits(kind,base){
  const now=performance.now(),bar=current(now);
  if(!bar)return own?.kind==='throw'&&kind==='throw'&&(base==null||own.base===base)?'power':null;
  if(kind&&bar.kind!==kind||base!=null&&bar.base!==base||bar.pressed!=null)return null;
  return bar.power==null&&needle(bar.t/bar.sweep).dir==='up'?'power':'release';
}
// When the key went down or the finger landed. A page that is busy drawing gets
// to hear of it a little later.
const TARDY=250
function pressedAt(){
  const now=performance.now(),at=globalThis.event?.timeStamp;
  return at<=now&&now-at<TARDY?at:now;
}
// A press on the running bar: when it was, for the rules.
export function pressNow(){
  const now=pressedAt(),bar=current(now);
  if(bar&&bar.pressed==null){
    own??={kind:bar.kind,base:bar.base??0,at:now-bar.t*1000,told:-Infinity,seen:true};
    const next={sweep:bar.sweep,power:bar.power,pressed:null,tapped:own.tapped};
    if(pressBar(next,bar.t,bar.kind==='throw'?bar.recovery+.07:0))
      Object.assign(own,{power:next.power,pressed:next.pressed,tapped:next.tapped,told:now});
  }
  const t=bar?bar.t:own&&since(now,own.at);
  return t==null?undefined:Math.round(t*1e4)/1e4;
}
export function barShown(g){
  game=g;
  if(g.throwMeter)return !(g.throwReport&&g.time-g.throwReport.at>SHOWN.throw);
  if(g.pitchMeter||ownBar(performance.now())?.kind==='pitch')return true;
  return !!last&&!!g.releaseReport&&g.phase==='pitch'&&g.elapsed<SHOWN.pitch;
}
export function shiftBar(ms){if(own){own.at+=ms;own.told+=ms}}
export function resetBar(){own=last=game=null;light(0,false)}

let lit=0,litNow=false;
function light(base,now){
  if(base===lit&&now===litNow)return;
  for(const button of bagButtons[lit])button.classList.remove('aiming','now');
  lit=base;litNow=now;
  for(const button of bagButtons[base]){button.classList.add('aiming');button.classList.toggle('now',now)}
}
const put=(el,text)=>{if(el.textContent!==text)el.textContent=text};
const percent=n=>(n*100).toFixed(2)+'%';

export function drawBar(g,elapsed,now){
  game=g;shown={at:now,elapsed};
  let bar=current(now);
  if(bar)last=bar.kind==='pitch'?bar:null;
  else if(g.phase==='pitch')bar=last;
  else last=null;
  if(!bar){light(0,false);return}
  const {kind,sweep,power}=bar,done=bar.pressed!=null,t=Math.min(done?bar.pressed:bar.t,sweep);
  const {pos,dir}=needle(t/sweep),up=dir==='up';
  // Until the strength is taken, the zone is the one it would get right here.
  const force=power??(up?pos:1);
  const zone=kind==='pitch'?meterZone({control:g.pitcherControl,rank:g.pitchRanks?.[bar.type],type:bar.type,quick:bar.quick,power:force}):
    aimZone({...bar.skill,power:force});
  const scale=kind==='pitch'?1:1/(sweep*(1-PEAK)),good=zone.good*scale,best=zone.perfect*scale;
  const off=pos-MARK_AT,from=Math.max(0,MARK_AT-good);
  const at={up,done,force,inside:!up&&Math.abs(off)<=good,perfect:!up&&Math.abs(off)<=best,past:!up&&off<0,over:!done&&bar.t>=sweep};
  for(const [name,value] of [['--needle',pos],['--zone-left',from],['--zone-width',MARK_AT+good-from],
    ['--perfect-left',MARK_AT-best],['--perfect-width',2*best],['--force',power??0]])cue.style.setProperty(name,percent(value));
  cue.dataset.kind=kind;cue.dataset.dir=dir;cue.dataset.locked=String(done);
  cue.classList.toggle('inside',at.inside);cue.classList.toggle('perfect',at.perfect);
  cue.classList.toggle('peak',power==null&&up&&pos>.9);
  mark.hidden=power==null;
  if(kind==='throw')drawThrow(g,bar,at);
  else drawPitch(g,bar,at);
}
function drawPitch(g,bar,{up,inside,perfect,done,over,force}){
  light(0,false);
  const speed=pitchSpeed(bar.type,force,bar.quick,g.condition?.adjustment??0,g.condition?.fastBoost);
  const ms=Math.round((bar.pressed-MARK*bar.sweep)*1000);
  put(tag,done?perfect?'完美控球！':inside?'精準控球':(ms<0?'早了 ':'晚了 ')+Math.abs(ms)+' ms':over?'沒按到控球':
    up?bar.power==null?'① 力道 →':'力道鎖定':perfect?'就是現在！':inside?'出手！':'← ② 控球');
  put(sub,(bar.power==null?'':Math.round(bar.power*100)+'%　')+speed+' km/h');
}
function drawThrow(g,bar,{up,inside,perfect,done,over,past}){
  light(done?0:bar.base,!done&&inside);
  const bag=BAG_NAMES[bar.base],report=g.throwReport,down=bar.t<bar.recovery;
  if(done){
    const fine=!report||report.verdict==='perfect'||report.verdict==='good';
    put(tag,fine?perfect?'完美傳球！':'傳得準':report.verdict==='none'?'沒按出手':(report.offset<0?'太早 ':'太晚 ')+Math.abs(report.offset)+' ms');
    put(sub,fine?'傳向'+bag:report.wide?'暴傳！':report.up>.5?'傳高了':report.up<-.5?'傳低了':'傳偏了');
    return;
  }
  put(tag,up?(down?'起身中 · ':'')+(bar.power==null?'① 力道 →':'力道 '+Math.round(bar.power*100)+'%'):
    over?'沒按出手':down?'起身中…':perfect?'就是現在！':inside?'出手！':past?'快出手！':'← ② 準度');
  put(sub,coarse?'再點'+bag:'再按 '+BAG_KEYS[bar.base]);
}
