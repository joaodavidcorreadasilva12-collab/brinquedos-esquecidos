// Brinquedos Esquecidos - servidor multiplayer (salas de até 6 + Sr. Risadinha)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000, MAX = 6, TICK = 1 / 20;
const page = () => '<!doctype html>\n<script>window.BE_SERVER=location.protocol.replace("http","ws")+"//"+location.host</script>\n'
  + fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

const server = http.createServer((req, res) => {
  if (req.url === '/health') return res.end('ok');
  if (req.url.split('?')[0] !== '/') { res.statusCode = 404; return res.end('nao encontrado'); }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.end(page());
});
const wss = new WebSocketServer({ server, maxPayload: 1024 });
const rooms = new Map();

/* ---------- mapa (precisa ser igual ao do index.html) ---------- */
const box = (x, z, w, d, h) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
const LOCKERS = [[1,-7],[-1,-18],[1,-27],[-1,-35],[1,-44],[-1,-49]].map(([s, z]) => ({ x: 2.65 * s, z }));
const SOLIDS = [
  box(-2,-9,1.9,1.1,1.25), box(2.1,-17,1.7,1.4,2.3), box(-1.9,-25,2.1,1.2,1.25), box(2,-33,1.9,1.1,1.25),
  box(-2.1,-41,1.7,1.4,2.3), box(1.9,-50,2.1,1.2,1.25), box(-2,-55,1.9,1,1.25), box(1.7,-3,.6,.6,.68),
  ...LOCKERS.map(l => box(l.x, l.z, .7, 1, 2.2)),
];
const ROUTE = [-12,-30,-46,-58,-38,-20];
const blocked = (x, z, r) => x < -3 + r || x > 3 - r || z > 2 - r || z < -62 + r
  || SOLIDS.some(s => x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r);
function clear(a, b) {
  return !SOLIDS.some(s => {
    let t0 = 0, t1 = 1;
    for (const [p, q, lo, hi] of [[a.x,b.x,s.x0,s.x1],[a.y,b.y,0,s.h],[a.z,b.z,s.z0,s.z1]]) {
      const d = q - p;
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return false; continue; }
      let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false;
    }
    return true;
  });
}

/* ---------- Sr. Risadinha ---------- */
function canSee(M, p) {
  if (p.h) return false;
  const dx = p.x - M.x, dz = p.z - M.z, d = Math.hypot(dx, dz);
  if (d > (p.c ? 11 : 18) + (p.l ? 6 : 0)) return false;
  if (d > 1.6 && (dx * Math.sin(M.yaw) + dz * Math.cos(M.yaw)) / d < .45) return false;
  return clear({ x: M.x, y: 2.3, z: M.z }, { x: p.x, y: p.c ? .85 : 1.65, z: p.z });
}
const active = (room) => [...room.players.values()].filter(p => !p.down);
const turn = (M, a, k) => { M.yaw += Math.atan2(Math.sin(a - M.yaw), Math.cos(a - M.yaw)) * Math.min(1, k); };
function walkClear(M, tx, tz) {
  const n = Math.ceil(Math.hypot(tx - M.x, tz - M.z) / .25);
  for (let i = 1; i <= n; i++) if (blocked(M.x + (tx - M.x) * i / n, M.z + (tz - M.z) * i / n, .4)) return false;
  return true;
}
function think(room, dt) {
  const M = room.m, now = Date.now();
  const targets = active(room).filter(p => now > p.safeUntil);
  const visible = targets.filter(p => canSee(M, p))
    .sort((a, b) => Math.hypot(a.x - M.x, a.z - M.z) - Math.hypot(b.x - M.x, b.z - M.z));
  const chosen = visible.find(p => p.id === M.tg) || visible[0];
  M.seen = chosen ? M.seen + dt : 0;
  if (chosen && (M.seen > .35 || M.state === 'chase')) {
    M.state = 'chase'; M.tg = chosen.id; M.last = { x: chosen.x, z: chosen.z };
  } else if (M.state === 'chase') { M.state = 'search'; M.wait = 4; M.tg = 0; }
  const hard = 1 + Math.min((now - room.began) / 240000, .45);
  const target = M.state === 'patrol' ? { x: 0, z: ROUTE[M.wp] } : M.last;
  const speed = (M.state === 'chase' ? 3.5 : M.state === 'search' ? 2.2 : 1.4) * hard;
  let tx = target.x, tz = target.z;
  if (Math.abs(tz - M.z) > .3 && !walkClear(M, tx, tz)) { if (Math.abs(M.x) > .15) tz = M.z; tx = 0; }
  const dx = tx - M.x, dz = tz - M.z, d = Math.hypot(dx, dz), left = Math.hypot(target.x - M.x, target.z - M.z);
  if (left > .7 && d > .05) {
    const step = Math.min(speed * dt, d), nx = M.x + dx / d * step, nz = M.z + dz / d * step;
    if (!blocked(nx, M.z, .38)) M.x = nx;
    if (!blocked(M.x, nz, .38)) M.z = nz;
    M.walk += step; turn(M, Math.atan2(dx, dz), dt * 6);
  } else if (M.state === 'patrol') M.wp = (M.wp + 1) % ROUTE.length;
  if (M.state === 'search') { M.wait -= dt; if (left <= .9) turn(M, M.yaw + 1, dt * 2); if (M.wait <= 0) M.state = 'patrol'; }
  for (const p of targets) {
    if (!p.h && Math.hypot(p.x - M.x, p.z - M.z) < .95 && clear({ x: M.x, y: 1, z: M.z }, { x: p.x, y: .8, z: p.z })) knock(room, p);
  }
}
function knock(room, p) {
  p.down = true;
  const M = room.m; if (M.tg === p.id) { M.tg = 0; M.state = 'patrol'; }
}

/* ---------- salas ---------- */
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const broadcast = (room, msg) => room.players.forEach(p => send(p.ws, msg));
function lobby(room) {
  const players = [...room.players.values()].map(p => ({ id: p.id, nick: p.nick }));
  room.players.forEach(p => send(p.ws, { t: 'room', code: room.code, you: p.id, host: room.host, started: room.started, players }));
}
function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c; do c = Array.from({ length: 5 }, () => A[crypto.randomInt(A.length)]).join(''); while (rooms.has(c));
  return c;
}
function start(room) {
  room.started = true; room.began = Date.now();
  room.m = { x: 0, z: -40, yaw: 0, state: 'patrol', wp: 0, last: { x: 0, z: 0 }, wait: 0, walk: 0, seen: 0, tg: 0 };
  let i = 0;
  room.players.forEach(p => {
    Object.assign(p, { x: (i % 3 - 1) * .8, z: .2 + Math.floor(i / 3) * .9, yaw: 0, c: false, l: false, h: false, down: false, safeUntil: 0 });
    i++; send(p.ws, { t: 'go', x: p.x, z: p.z });
  });
}
function end(room, win) { room.started = false; broadcast(room, { t: 'end', win }); lobby(room); }
function leave(ws) {
  const room = ws.room; if (!room) return;
  ws.room = null; room.players.delete(ws.pid);
  if (!room.players.size) return rooms.delete(room.code);
  if (room.host === ws.pid) room.host = room.players.keys().next().value;
  lobby(room);
  if (room.started && !active(room).length) end(room, false);
}
function join(ws, room, nick) {
  const clean = String(nick || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14) || 'Jogador';
  ws.room = room; ws.pid = room.next++;
  room.players.set(ws.pid, { id: ws.pid, ws, nick: clean, x: 0, z: 0, yaw: 0, down: false, safeUntil: 0 });
  if (!room.host) room.host = ws.pid;
  lobby(room);
}

const num = (v, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0;
wss.on('connection', ws => {
  ws.alive = true;
  ws.on('pong', () => ws.alive = true);
  ws.on('error', () => {});
  ws.on('close', () => leave(ws));
  ws.on('message', data => {
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const room = ws.room, me = room && room.players.get(ws.pid);
    if (m.t === 'create' && !room) {
      if (rooms.size >= 200) return send(ws, { t: 'error', msg: 'Servidor cheio. Tente mais tarde.' });
      const r = { code: newCode(), players: new Map(), host: 0, next: 1, started: false };
      rooms.set(r.code, r); join(ws, r, m.nick);
    } else if (m.t === 'join' && !room) {
      const r = rooms.get(String(m.code || '').toUpperCase().trim());
      if (!r) return send(ws, { t: 'error', msg: 'Sala não encontrada. Confira o código.' });
      if (r.players.size >= MAX) return send(ws, { t: 'error', msg: 'A sala já tem 6 jogadores.' });
      if (r.started) return send(ws, { t: 'error', msg: 'A partida já começou. Espere terminar.' });
      join(ws, r, m.nick);
    } else if (!me) return;
    else if (m.t === 'start') { if (room.host === me.id && !room.started) { start(room); lobby(room); } }
    else if (!room.started) return;
    else if (m.t === 'pos') {
      if (me.down) { me.yaw = num(m.yaw, -1e4, 1e4); me.l = !!m.l; return; }
      const x = num(m.x, -2.7, 2.7), z = num(m.z, -61.7, 1.7);
      const h = !!m.h && LOCKERS.some(l => Math.hypot(l.x - x, l.z - z) < .8);
      // ele viu você entrar no armário
      if (h && !me.h && room.m.state === 'chase' && room.m.tg === me.id && canSee(room.m, me)) return knock(room, me);
      Object.assign(me, { x, z, h, yaw: num(m.yaw, -1e4, 1e4), c: !!m.c, l: !!m.l });
    } else if (m.t === 'revive') {
      const o = room.players.get(m.id);
      if (o && o.down && !me.down && !me.h && Math.hypot(o.x - me.x, o.z - me.z) < 1.9) { o.down = false; o.safeUntil = Date.now() + 4000; }
    } else if (m.t === 'door') { if (!me.down && me.z < -60.2) end(room, true); }
  });
});

const r2 = v => Math.round(v * 100) / 100;
setInterval(() => {
  rooms.forEach(room => {
    if (!room.started) return;
    think(room, TICK);
    const M = room.m;
    broadcast(room, { t: 'state',
      p: [...room.players.values()].map(p => [p.id, r2(p.x), r2(p.z), r2(p.yaw), +!!p.c, +!!p.l, +!!p.h, +p.down]),
      m: [r2(M.x), r2(M.z), r2(M.yaw), M.state, r2(M.walk), M.tg] });
    if (!active(room).length) end(room, false);
  });
}, TICK * 1000);
// derruba conexões mortas
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 15000);

server.listen(PORT, () => console.log('Brinquedos Esquecidos em http://localhost:' + PORT));
