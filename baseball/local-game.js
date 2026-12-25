import { Game, START, POS } from './game.mjs?v=sport50';
import { lengthOf } from './career.mjs?v=sport50';
import { saveGame, loadGame } from './season-game.mjs?v=sport50';

// The static build runs the same simulation and delivers the same JSON events
// as the server. Nothing in a solo match depends on a network connection.
export function localGameSocket(slots) {
  let suspended=false, options={}, pace=1;
  const id = 'local-player';
  const step = 1 / 30;
  let game = null;
  let profile = null;
  let innings = 3;
  let frame = null;
  let previous = null;
  let remaining = 0;

  const socket = {
    readyState: 1,
    onmessage: null,
    onclose: null,
    send(raw) {
      if (socket.readyState !== 1) return;
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (!msg || typeof msg.type !== 'string') return;
      switch (msg.type) {
        case 'hello':
          hello();
          break;
        case 'solo':
        case 'start':
        case 'replay':
          if (game && game.phase !== 'over') break;
          suspended=false;
          if(msg.resume){
            try{
              ({game,profile,options}=loadGame(msg.resume));
              innings=game.innings;
              game.resumeEntrance(msg.entrances);
            }catch{
              game=null;
              emit({type:'error',text:'無法續打這場比賽，請重新開賽。'});
              break;
            }
          }else{
            configure(msg);
            options=msg.options||{};
            game = new Game([profile], innings, Math.random, {...options, entrances: msg.entrances});
            checkpoint();
          }
          pace=1;
          room();
          emit({type: 'frame', s: {...game.state(id),recent:game.pitchHistory.slice(-9)}});
          resume();
          break;
        case 'pause':
          suspended=!!msg.paused;
          if(suspended)pause();
          else resume();
          break;
        case 'tempo':
          pace=msg.fast?5:1;
          break;
        case 'entrances':
          game?.setEntrances(msg.mode);
          break;
        case 'input':
          if (game && !suspended && (!document.hidden || msg.act==='bunt' && msg.held===false)) {
            const subframe=previous===null?0:remaining+(performance.now()-previous)/1000;
            const phase=game.phase;
            const changed=game.input(id,msg,subframe);
            // A new hand or arm slot can be the last action before leaving.
            // Intentional walks also settle here, outside the simulation tick.
            if((msg.act==='switch'&&changed)||(phase!=='result'&&game.phase==='result'))checkpoint();
          }
          break;
        case 'team':
        case 'seat':
          if (game) break;
          configure(msg);
          room();
          break;
        case 'leave':
        case 'lobby':
          pause();
          game = profile = null;
          emit({type: 'left'});
          break;
        case 'ping':
          emit({type: 'pong', at: msg.at});
          break;
        case 'chat':
          if (profile && typeof msg.text === 'string' && msg.text.trim()) {
            emit({type: 'chat', name: profile.name, text: msg.text.trim().slice(0, 65), teamOnly: !!msg.teamOnly});
          }
          break;
        case 'join':
        case 'create':
          emit({type: 'error', text: '此版本提供單人對戰，請選擇快速開打。'});
          break;
      }
    },
    close() {
      if (socket.readyState === 3) return;
      socket.readyState = 3;
      pause();
      game = profile = null;
      document.removeEventListener('visibilitychange', visibility);
      queueMicrotask(() => socket.onclose?.());
    },
  };

  function emit(message) {
    // Game.state already detaches every mutable position and stat. Avoid
    // allocating a second JSON copy of all eighteen players on every tick.
    if(message.type==='frame'&&socket.onframe){
      queueMicrotask(()=>{if(socket.readyState===1)socket.onframe(message)});
      return;
    }
    const data = JSON.stringify(message);
    queueMicrotask(() => {
      if (socket.readyState === 1) socket.onmessage?.({data});
    });
  }
  function hello() {
    emit({type: 'hello', id, positions: START});
  }
  function configure(msg) {
    const name = typeof msg.name === 'string' ? Array.from(msg.name.trim()).slice(0, 10).join('') : '';
    profile = {
      id,
      name: name || profile?.name || '旅人',
      team: msg.team === 0 || msg.team === 1 ? msg.team : profile?.team ?? 1,
      pos: POS.includes(msg.pos) ? msg.pos : profile?.pos ?? 'SS',
    };
    innings = lengthOf(msg.innings,innings);
  }
  function room() {
    emit({type: 'room', code: 'SOLO', host: id, players: [profile], solo: true, innings, started: !!game});
  }

  function checkpoint(){
    if(slots && !options.practice){
      const data=saveGame(game,profile,options);
      if(data)slots.save(game.league,data);
    }
  }
  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previous = null;
    remaining = 0;
  }
  function resume() {
    if (game && !suspended && game.phase !== 'over' && !document.hidden && frame === null) {
      frame = requestAnimationFrame(tick);
    }
  }
  function visibility() {
    if (document.hidden) pause();
    else resume();
  }
  function tick(now) {
    frame = null;
    if (!game || suspended || document.hidden) return pause();
    // Fixed steps preserve pitch timing on high-refresh screens. Discard long
    // stalls instead of fast-forwarding through a player's turn on return.
    remaining += previous === null ? 0 : Math.min(0.1, (now - previous) / 1000);
    previous = now;
    if (remaining >= step) {
      while (remaining >= step && game.phase !== 'over') {
        // Speed through CPU teammates only. A plate appearance or a runner
        // controlled by this player always resumes at normal speed.
        for(let i=0;i<pace;i++){
          const watching=game.batter.team===profile.team&&game.batter.bot&&!game.controlledRunner(id);
          if(i>0&&!watching)break;
          const phase=game.phase;
          game.step(step);
          if(game.phase!==phase&&(game.phase==='result'||game.phase==='ready'))checkpoint();
          if(game.phase==='over'||!watching)break;
        }
        remaining -= step;
      }
      // The clock is a little further on than the last whole step. A press is
      // judged by it, so the picture has to run by it as well.
      emit({type: 'frame', s: game.state(id), ahead: remaining + (performance.now() - now) / 1000});
    }
    if (game.phase === 'over') pause();
    else resume();
  }

  document.addEventListener('visibilitychange', visibility);
  hello();
  return socket;
}
