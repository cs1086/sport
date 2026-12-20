import { Game, START, POS } from './game.mjs?v=sport9';

// The static build runs the same simulation and delivers the same JSON events
// as the server. Nothing in a solo match depends on a network connection.
export function localGameSocket() {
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
          configure(msg);
          game = new Game([profile], innings);
          room();
          emit({type: 'frame', s: game.state(id)});
          resume();
          break;
        case 'input':
          if (game && (!document.hidden || msg.act==='bunt' && msg.held===false)) {
            const subframe=previous===null?0:remaining+(performance.now()-previous)/1000;
            game.input(id,msg,subframe);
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
    if (msg.innings === 1 || msg.innings === 3) innings = msg.innings;
  }
  function room() {
    emit({type: 'room', code: 'SOLO', host: id, players: [profile], solo: true, innings, started: !!game});
  }

  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previous = null;
    remaining = 0;
  }
  function resume() {
    if (game && game.phase !== 'over' && !document.hidden && frame === null) {
      frame = requestAnimationFrame(tick);
    }
  }
  function visibility() {
    if (document.hidden) pause();
    else resume();
  }
  function tick(now) {
    frame = null;
    if (!game || document.hidden) return pause();
    // Fixed steps preserve pitch timing on high-refresh screens. Discard long
    // stalls instead of fast-forwarding through a player's turn on return.
    remaining += previous === null ? 0 : Math.min(0.1, (now - previous) / 1000);
    previous = now;
    if (remaining >= step) {
      while (remaining >= step && game.phase !== 'over') {
        game.step(step);
        remaining -= step;
      }
      emit({type: 'frame', s: game.state(id)});
    }
    if (game.phase === 'over') pause();
    else resume();
  }

  document.addEventListener('visibilitychange', visibility);
  hello();
  return socket;
}
