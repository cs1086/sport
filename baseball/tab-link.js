// Use the room channel for discovery only. Each guest gets its own channel
// so private messages and game updates go to their intended recipients.
function channel(code, suffix = '') {
  try { return new BroadcastChannel('sunport-bball:' + code.toUpperCase() + suffix); }
  catch { return null; }
}

function openLink(port) {
  const handlers = { data: [], error: [], close: [] };
  const emit = (type, value) => handlers[type].forEach(fn => fn(value));
  let lastSeen = Date.now();
  const link = {
    open: true,
    on(type, fn) { handlers[type].push(fn); return link; },
    send(value) {
      if (!link.open) return;
      try { port.postMessage({ type: 'data', value }); }
      catch (error) { emit('error', error); link.close(); }
    },
    close() {
      if (!link.open) return;
      link.open = false;
      clearInterval(heartbeat);
      port.postMessage({ type: 'close' });
      port.close();
      emit('close');
    },
  };
  port.onmessage = ({ data }) => {
    if (!link.open) return;
    lastSeen = Date.now();
    if (data?.type === 'close') link.close();
    if (data?.type === 'data') emit('data', data.value);
  };
  port.onmessageerror = error => { emit('error', error); link.close(); };
  // pagehide normally handles a departing tab. Detect crashed tabs too.
  const heartbeat = setInterval(() => {
    if (Date.now() - lastSeen > 18000) link.close();
    else port.postMessage({ type: 'ping' });
  }, 3000);
  return link;
}

export function listenTabs(code, onLink) {
  const room = channel(code);
  if (!room) return () => {};
  const links = new Set();
  room.onmessage = ({ data }) => {
    if (data?.type !== 'probe' || !/^[0-9a-f-]{36}$/.test(data.id)) return;
    const port = channel(code, ':' + data.id);
    if (!port) return;
    const link = openLink(port);
    links.add(link);
    link.on('close', () => links.delete(link));
    port.postMessage({ type: 'welcome' });
    onLink(link);
  };
  function stop() {
    globalThis.removeEventListener?.('pagehide', stop);
    room.close();
    for (const link of links) link.close();
  }
  globalThis.addEventListener?.('pagehide', stop);
  return stop;
}

export function connectTab(code, onOpen, onMissing) {
  const id = crypto.randomUUID();
  const room = channel(code);
  const port = room && channel(code, ':' + id);
  let link, stopped = false;
  const timeout = setTimeout(() => { stop(); onMissing(); }, port ? 500 : 0);
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timeout);
    globalThis.removeEventListener?.('pagehide', stop);
    room?.close();
    if (link) link.close();
    else port?.close();
  }
  globalThis.addEventListener?.('pagehide', stop);
  if (port) {
    port.onmessage = ({ data }) => {
      if (stopped || data?.type !== 'welcome') return;
      clearTimeout(timeout);
      room.close();
      link = openLink(port);
      link.on('close', stop);
      onOpen(link);
    };
    room.postMessage({ type: 'probe', id });
  }
  return stop;
}
