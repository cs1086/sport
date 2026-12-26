import { sendFrames, receiveFrames, roomVersion, streamVersion } from './stream.js?v=sport52';
import { lengthOf, cleanBuild } from './career.mjs?v=sport52';
import { Game, START, POS } from './game.mjs?v=sport52';
import { isVenue } from './venues.mjs?v=sport52';
import { listenTabs, connectTab } from './tab-link.js?v=sport52';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => alphabet[b % 32]).join('');
const hostAddress = code => 'sunport-bball-' + code.toLowerCase();
const clean = (v, len) => typeof v === 'string'
  ? Array.from(v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim()).slice(0, len).join('')
  : '';
// 商城造型只檢查格式；有哪些商品、能不能穿，由各玩家的瀏覽器再判斷。
const LOOK_ID = /^[mf]-[a-z]{2,8}-[a-z]{2,14}-[a-z]{2,12}$/;
const small = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : 0;
const cleanLook = look => {
  if (!look || typeof look !== 'object' || !Array.isArray(look.o)) return undefined;
  const o = [...new Set(look.o.filter(id => typeof id === 'string' && LOOK_ID.test(id)))].slice(0, 14);
  return { g: look.g === 'f' ? 'f' : 'm', s: small(look.s, 16), h: small(look.h, 16), c: small(look.c, 16), e: small(look.e, 16), o };
};
const unavailable = '無法建立連線，請檢查網路或改用單人練賽';
const lost = '房主已離開或連線中斷，比賽已結束';
const outdated = '你和房主的遊戲版本不同，請兩邊都重新整理頁面，再開一次房間';

// PeerJS brokers the connection. Only the host owns the simulation, roster
// and chat routing. Guests never supply their own player ID.
export function peerGameSocket() {
  let peer, upstream, timeout, ticker, reconnect, closeTabs;
  let code, host, game, innings, venue, joined = false, lastTick = 0;
  const members = new Map();
  const writers = new WeakMap();

  function emit(message) {
    const data = JSON.stringify(message);
    queueMicrotask(() => {
      if (socket.readyState === 1) socket.onmessage?.({ data });
    });
  }

  function stop() {
    clearTimeout(timeout);
    clearTimeout(reconnect);
    clearInterval(ticker);
    const previous = peer;
    peer = upstream = game = host = null;
    joined = false;
    members.clear();
    closeTabs?.();
    closeTabs = null;
    previous?.destroy();
  }

  function exit(text) {
    stop();
    emit({ type: 'left' });
    if (text) emit({ type: 'error', text });
  }

  const socket = {
    readyState: 1, onmessage: null, onclose: null,
    send(raw) {
      if (socket.readyState !== 1) return;
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m.type !== 'string') return;
      if (m.type === 'leave') return exit();
      if (!peer && !closeTabs && (m.type === 'create' || m.type === 'join')) return begin(m);
      if (!joined) return;
      if (host) handle(host, m);
      else send(upstream, m);
    },
    close() {
      socket.readyState = 3;
      stop();
    },
  };

  function send(link, message) {
    if (!link) return emit(message);
    if (!link.open) return;
    if (message.type === 'frame' && message.s.phase !== 'over' &&
        link.dataChannel?.bufferedAmount > 65536) return;
    if(message.type==='frame'&&writers.has(link))message=writers.get(link)(message.s);
    try { link.send(message)?.catch(() => link.close()); }
    catch { link.close(); }
  }

  function broadcast(message, team) {
    for (const [link, player] of members) {
      if (team !== undefined && player.team !== team) continue;
      send(link, message.type === 'frame' ? { type: 'frame', s: game.viewFor(message.s, player.id) } : message);
    }
  }

  const roster = () => [...members.values()];
  const lobby = () => broadcast({
    type: 'room', code, host: host.id, players: roster().map(({build,...p})=>({...p,level:build.level})), solo: false, innings, venue, started: !!game,
  });

  function enter(link, m) {
    if (game || members.size >= 18) {
      send(link, { type: 'error', text: game ? '比賽進行中，請等下一場' : '房間已滿' });
      return;
    }
    const players = roster();
    let team = m.team === 0 ? 0 : 1;
    if (link && m.team == null) team = players.filter(p => p.team === 0).length <= players.length / 2 ? 0 : 1;
    const free = t => [m.pos, ...POS].find(pos => POS.includes(pos) &&
      !players.some(p => p.team === t && p.pos === pos));
    if (!free(team)) team = 1 - team;
    const id = crypto.randomUUID().slice(0, 12);
    const player = { id, build:cleanBuild(m.build), name: clean(m.name, 10) || '旅人', team, pos: free(team) };
    const look = cleanLook(m.look);
    if (look) player.look = look;
    if (m.guest === true) player.guest = true; // 訪客標籤，房間裡每個人都看得到。
    members.set(link, player);
    if (!link) {
      host = player;
      joined = true;
      clearTimeout(timeout);
    }
    send(link, { type: 'hello', id, positions: START, rules: roomVersion });
    lobby();
  }

  function start(m) {
    innings = lengthOf(m.innings, innings);
    game = new Game(roster(), innings, Math.random, {multiplayer:true, entrances:m.entrances});
    lobby();
    broadcast({ type: 'frame', s: game.state() });
    clearInterval(ticker);
    ticker = setInterval(() => {
      lastTick = performance.now();
      game.step(1 / 30);
      broadcast({ type: 'frame', s: game.state() });
      if (game.phase === 'over') clearInterval(ticker);
    }, 1000 / 30);
  }

  const chats = new WeakMap();
  function handle(player, m, link = null) {
    if (m.type === 'ping') return send(link, { type: 'pong', at: m.at });
    if(m.type==='build'&&(!game||game.phase==='over')){
      player.build=cleanBuild(m.build);
      if(!game)lobby();
      return;
    }
    if (m.type === 'seat' && !game && POS.includes(m.pos)) {
      const team = m.team === 0 ? 0 : 1;
      if (roster().some(p => p !== player && p.team === team && p.pos === m.pos)) {
        return send(link, { type: 'error', text: '此守位已有隊友' });
      }
      Object.assign(player, { team, pos: m.pos, name: clean(m.name, 10) || player.name });
      const look = cleanLook(m.look);
      if (look) player.look = look;
      lobby();
    } else if (player === host && m.type === 'venue' && !game && isVenue(m.venue)) {
      venue = m.venue;
      lobby();
    } else if (player === host && (m.type === 'start' || m.type === 'replay') && (!game || game.phase === 'over')) {
      if(m.build)player.build=cleanBuild(m.build);
      start(m);
    } else if (player === host && m.type === 'lobby' && game?.phase === 'over') {
      game = null;
      lobby();
    } else if (m.type === 'input' && game) {
      // Game.input validates and clamps movement, aim, power, actions and bases.
      game.input(player.id, m, (performance.now() - lastTick) / 1000);
    } else if (m.type === 'chat') {
      const text = clean(m.text, 65);
      if (!text || Date.now() - (chats.get(player) || 0) < 500) return;
      chats.set(player, Date.now());
      broadcast({ type: 'chat', name: player.name, text, teamOnly: !!m.teamOnly },
        m.teamOnly ? player.team : undefined);
    }
  }

  function accept(link) {
    const deadline = setTimeout(() => link.close(), 15000);
    let count = 0, epoch = Date.now();
    function dropped() {
      clearTimeout(deadline);
      const player = members.get(link);
      if (!player) return;
      members.delete(link);
      if (game && game.phase !== 'over') game.disconnect(player.id);
      lobby();
    }
    link.on('close', dropped);
    link.on('error', () => { dropped(); link.close(); });
    link.on('data', m => {
      if (!host || !link.open || !m || typeof m.type !== 'string') return;
      if (Date.now() - epoch >= 1000) { count = 0; epoch = Date.now(); }
      if (++count > 140 || JSON.stringify(m).length > 2048) return;
      const player = members.get(link);
      if (player) handle(player, m, link);
      else if (m.type === 'join' && m.code === code) {
        if (m.rules !== roomVersion) return send(link, { type: 'error', text: outdated });
        if(m.stream===streamVersion)writers.set(link,sendFrames());
        enter(link, m);
        if (members.has(link)) clearTimeout(deadline);
      }
    });
  }

  function join(link, m) {
    let userId;
    if (!link) return exit(unavailable);
    upstream = link;
    const expand=receiveFrames();
    const dropped = () => { if (upstream === link) exit(joined ? lost : unavailable); };
    link.on('close', dropped);
    link.on('error', dropped);
    link.on('data', data => {
      if (upstream !== link || !data || typeof data.type !== 'string') return;
      data=expand(data);
      if(!data)return;
      if (!joined && data.type === 'error') return exit(clean(data.text, 90) || unavailable);
      if (data.type === 'hello') {
        if (userId || typeof data.id !== 'string' || !data.id) return;
        if (data.rules !== roomVersion) return exit(outdated);
        userId = data.id;
        return emit({ type: 'hello', id: userId, positions: START });
      }
      if (data.type === 'room') {
        if (!userId || data.code !== code || !Array.isArray(data.players) ||
            !data.players.some(p => p?.id === userId)) return exit(unavailable);
        joined = true;
        clearTimeout(timeout);
      } else if (!joined || !['frame','chat','error','pong'].includes(data.type)) return;
      if (data.type === 'frame' && (!Array.isArray(data.s?.players) || !data.s.stats?.[userId])) return;
      emit(data);
    });
    const request = () => send(link, { ...m, code, stream:streamVersion, rules:roomVersion });
    if (link.open) request();
    else link.on('open', request);
  }

  function begin(m, attempt = 0) {
    const creating = m.type === 'create';
    code = creating ? makeCode() : clean(m.code, 5).toUpperCase();
    if (!/^[A-Z2-9]{5}$/.test(code)) return exit('請輸入五碼房間代碼');
    innings = lengthOf(m.innings);
    venue = isVenue(m.venue) ? m.venue : 'harbor';
    timeout = setTimeout(() => exit('連線逾時，請確認房號或換個網路再試'), 18000);
    if (creating) connectPeer(m, attempt);
    else closeTabs = connectTab(code, link => join(link, m), () => connectPeer(m, attempt));
  }

  function connectPeer(m, attempt) {
    if (socket.readyState !== 1) return;
    const creating = m.type === 'create';
    // The public TURN endpoints bundled with PeerJS have been retired.
    const config = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
    try { peer = new Peer(creating ? hostAddress(code) : 'sunport-guest-' + crypto.randomUUID(), { config }); }
    catch { return exit(unavailable); }
    const current = peer;
    current.on('open', () => {
      if (current !== peer || joined) return;
      if (creating) {
        enter(null, m);
        closeTabs = listenTabs(code, accept);
      } else {
        join(current.connect(hostAddress(code), { reliable: true, serialization: 'json' }), m);
      }
    });
    current.on('connection', link => {
      if (current === peer && host) accept(link);
      else link.close();
    });
    current.on('close', () => { if (current === peer) exit(joined ? lost : unavailable); });
    current.on('disconnected', () => {
      // Existing WebRTC channels survive a signaling outage.
      if (current === peer && host) {
        clearTimeout(reconnect);
        reconnect = setTimeout(() => {
          if (current === peer && current.disconnected && !current.destroyed) current.reconnect();
        }, 2500);
      }
    });
    current.on('error', err => {
      if (current !== peer) return;
      if (joined && ['network', 'disconnected', 'peer-unavailable', 'webrtc'].includes(err.type)) return;
      if (creating && !joined && err.type === 'unavailable-id' && attempt < 2) {
        stop();
        return begin(m, attempt + 1);
      }
      exit(err.type === 'peer-unavailable' ? '找不到房間，請檢查代碼' : unavailable);
    });
  }
  return socket;
}
