// 3D office. Every walk is caused by a real event from Claude Code:
//   gets a task  -> walks to Jarvis, takes the sheet, goes to the desk and works
//   finishes     -> carries the result to Jarvis, then takes a break in the lounge
//   team meeting -> everybody walks to the meeting room
//   needs you    -> whoever needs you walks into your office and waits at your desk
import * as THREE from './vendor/three.bundle.js';

const $ = (id) => document.getElementById(id);
const demo = window.OFFICE_DEMO || location.search === '?demo';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const darkMode = matchMedia('(prefers-color-scheme: dark)');

/* ---------- people and places (metres; x = left/right, z = back/front) ---------- */
const TEAM = [
  { id: 'jarvis', name: 'Jarvis', role: 'Leader', shirt: '#1D4ED8', hair: '#3B2A20', skin: '#D9A07A', desk: [0, -5.6] },
  { id: 'friday', name: 'Friday', role: 'Planner', shirt: '#0E7490', hair: '#1F2937', skin: '#C98F68', desk: [-9, 4.6] },
  { id: 'archy', name: 'Archy', role: 'Database architect', shirt: '#C2410C', hair: '#4A2F1B', skin: '#E3B08C', desk: [-8.6, -0.4] },
  { id: 'engy', name: 'Engy', role: 'Backend developer', shirt: '#15803D', hair: '#111827', skin: '#B97F5A', desk: [-4.2, -0.4] },
  { id: 'picasso', name: 'Picasso', role: 'Front end and UI/UX', shirt: '#BE185D', hair: '#5B3A1E', skin: '#E0A77D', desk: [4.2, -0.4] },
  { id: 'tats', name: 'Tats', role: 'Tester', shirt: '#E2E8F0', hair: '#2B2B2B', skin: '#D49A72', desk: [-8.6, -5.6] },
  { id: 'shield', name: 'Shield', role: 'Cyber security', shirt: '#991B1B', hair: '#1F2937', skin: '#C08660', desk: [8.6, -5.6] },
  { id: 'treka', name: 'Treka', role: 'Senior developer', shirt: '#6D28D9', hair: '#9CA3AF', skin: '#DDA680', desk: [8.6, -0.4] },
];
const BY = Object.fromEntries(TEAM.map((p) => [p.id, p]));
const seat = (p) => ({ x: p.desk[0], z: p.desk[1] - 0.85, face: 0, sit: true });
const FRONT = [-1.1, 0, 1.1].map((x) => ({ x, z: -4.2, face: Math.PI }));
// your office: you sit on the left, visitors stand in front of your desk
const OWNER = { id: 'you', name: 'You', shirt: '#0F172A', hair: '#1F1A17', skin: '#D39B72' };
const YOU = [[-3.35, 5.7], [-3.35, 4.9], [-3.35, 6.5], [-2.45, 5.3], [-2.45, 6.1], [-2.45, 6.9], [-3.35, 7.3], [-2.45, 4.5]].map(([x, z]) => ({ x, z, face: -Math.PI / 2 }));
const LOUNGE = [
  { x: 1.2, z: 4.05, face: 0, sit: true }, { x: 2.3, z: 4.05, face: 0, sit: true }, { x: 3.4, z: 4.05, face: 0, sit: true },
  { x: 0.1, z: 5.5, face: Math.PI / 2 }, { x: 4.7, z: 5.5, face: -Math.PI / 2 }, { x: 1.2, z: 7, face: Math.PI }, { x: 2.5, z: 7, face: Math.PI },
  { x: 4.7, z: 6.5, face: 0 }, { x: -1.2, z: 3.4, face: 0.6 }, { x: 5.5, z: 3.1, face: -0.6 },
];
// meeting table: Jarvis at the head, then the seats in team order
const TABLE = { x: 9.4, z: 5.4 };
const MEET = [[1.8, 0, -Math.PI / 2], [0.9, -1.12, 0], [0, -1.12, 0], [-0.9, -1.12, 0], [0.9, 1.12, Math.PI], [0, 1.12, Math.PI], [-0.9, 1.12, Math.PI], [-1.8, 0, Math.PI / 2]].map(([x, z, face]) => ({ x: TABLE.x + x, z: TABLE.z + z, face, sit: true }));

/* ---------- state from events ---------- */
const S = {}, feed = [];
let defaults = {}, any = false, meeting = null;
for (const p of TEAM) S[p.id] = { on: new Set(), mode: 'off', note: '', task: '', model: '' };
S.you = { mode: '', on: new Set() };
const LABEL = { off: 'Not started', idle: 'At the desk', busy: 'Working', done: 'Handed back the task', wait: 'Waiting for you', ask: 'Needs your approval' };
const nameOf = (id) => BY[id]?.name || id;

function apply(e) {
  any = true;
  const a = S[e.agent], say = (text) => { feed.push([e.t, text]); if (feed.length > 40) feed.shift(); };
  if (e.ev === 'open' || e.ev === 'close') {
    meeting = null;
    for (const p of TEAM) { Object.assign(S[p.id], { mode: 'off', note: '', task: '' }); S[p.id].on.clear(); rest(p.id); }
    if (e.ev === 'open') { S.jarvis.mode = 'idle'; go('jarvis', [{ at: 'desk' }]); }
    return say(e.ev === 'open' ? 'The office opened' : 'The office closed');
  }
  if (e.ev === 'meet') {
    meeting = e.note || 'Team meeting'; S.jarvis.mode = 'busy'; S.jarvis.note = 'Leading the meeting';
    for (const p of TEAM) go(p.id, [{ at: 'meet' }]);
    return say('Team meeting: ' + meeting);
  }
  if (meeting && (e.ev === 'meetend' || (e.agent === 'jarvis' && e.ev === 'wait'))) {
    meeting = null; say('The meeting ended');
    for (const p of TEAM) if (S[p.id].mode !== 'ask') go(p.id, [{ at: p.id === 'jarvis' || S[p.id].mode === 'busy' ? 'desk' : 'rest' }]);
  }
  if (!a || e.ev === 'meetend') return;
  const main = e.agent === 'jarvis';
  if (e.ev === 'start') {
    const already = a.mode === 'busy' && a.on.size > 0;
    if (e.id) a.on.add(e.id);
    a.mode = 'busy'; a.note = main ? e.note || '' : meeting ? 'Speaking in the meeting' : 'Starting';
    if (e.model) a.model = e.model;
    say(main ? 'You sent Jarvis a message' : nameOf(e.agent) + ' started');
    if (main) go('jarvis', [{ at: 'desk' }]); else if (!already) go(e.agent, [{ at: 'jarvis', take: true }, { at: 'desk' }]);
  } else if (e.ev === 'tool') {
    a.mode = 'busy'; a.note = e.note || '';
    go(e.agent, [{ at: 'desk' }], true);
  } else if (e.ev === 'assign') {
    a.mode = 'busy'; a.note = 'Giving a task to ' + nameOf(e.to);
    const b = S[e.to]; if (b) { b.task = e.note || ''; b.model = e.model || defaults[e.to] || b.model; }
    say('Jarvis gave ' + nameOf(e.to) + ' a task: ' + (e.note || 'no title') + (e.model ? ' (' + e.model + ')' : ''));
    go('jarvis', [{ at: 'desk' }], true);
  } else if (e.ev === 'stop') {
    a.on.delete(e.id);
    if (!a.on.size) { a.mode = 'done'; a.note = ''; go(e.agent, [{ at: 'jarvis', give: true }, { at: 'rest' }]); }
    say(nameOf(e.agent) + ' reported back to Jarvis');
  } else if (e.ev === 'ok') {
    // you answered: back to work
    for (const p of TEAM) if (S[p.id].mode === 'ask' && (p.id === e.agent || S[p.id].guess)) { S[p.id].mode = 'busy'; S[p.id].note = 'Continuing'; S[p.id].guess = false; say(nameOf(p.id) + ' got your answer'); go(p.id, [{ at: 'desk' }], true); }
  } else if (e.ev === 'wait' || e.ev === 'ask') {
    // a notice without a reason may only repeat a request that is already in your office
    if (e.ev === 'ask' && !e.note && TEAM.some((p) => S[p.id].mode === 'ask')) return;
    a.mode = e.ev; a.note = e.note || ''; a.guess = e.ev === 'ask' && !e.note;
    say(e.ev === 'wait' ? 'Jarvis is waiting for you' : nameOf(e.agent) + ' needs you' + (e.note ? ': ' + e.note : ''));
    go(e.agent, [{ at: 'you' }]);
  }
}

/* ---------- walking: a grid of free floor, shortest path, smoothed ---------- */
const W = 24, H = 16, C = 0.25, NX = W / C, NZ = H / C, blocked = new Uint8Array(NX * NZ);
const cell = (x, z) => [Math.min(NX - 1, Math.max(0, Math.floor((x + W / 2) / C))), Math.min(NZ - 1, Math.max(0, Math.floor((z + H / 2) / C)))];
const mid = (i, j) => ({ x: (i + 0.5) * C - W / 2, z: (j + 0.5) * C - H / 2 });
function solid(x, z, w, d, pad = 0.27) {
  const [a, b] = cell(x - w / 2 - pad, z - d / 2 - pad), [c, e] = cell(x + w / 2 + pad, z + d / 2 + pad);
  for (let i = a; i <= c; i++) for (let j = b; j <= e; j++) blocked[j * NX + i] = 1;
}
function nearestFree(x, z) {
  const [ci, cj] = cell(x, z); let best = null, bd = 1e9;
  for (let i = Math.max(0, ci - 8); i <= Math.min(NX - 1, ci + 8); i++) for (let j = Math.max(0, cj - 8); j <= Math.min(NZ - 1, cj + 8); j++) {
    const d = (i - ci) ** 2 + (j - cj) ** 2; if (!blocked[j * NX + i] && d < bd) { bd = d; best = [i, j]; }
  }
  return best;
}
function clear(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
  for (let k = 0; k <= n; k++) { const [i, j] = cell(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n); if (blocked[j * NX + i]) return false; }
  return true;
}
function route(from, to) {
  const s = nearestFree(from.x, from.z), t = nearestFree(to.x, to.z);
  if (!s || !t) return [to];
  const start = s[1] * NX + s[0], goal = t[1] * NX + t[0], cost = new Float32Array(NX * NZ).fill(1e9), prev = new Int32Array(NX * NZ).fill(-1), open = [[0, start]];
  cost[start] = 0;
  while (open.length) {
    let m = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[m][0]) m = k;
    const n = open[m][1]; open[m] = open[open.length - 1]; open.pop();
    if (n === goal) break;
    const i = n % NX, j = (n / NX) | 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const x = i + di, y = j + dj, q = y * NX + x;
      if ((!di && !dj) || x < 0 || y < 0 || x >= NX || y >= NZ || blocked[q]) continue;
      if (di && dj && (blocked[j * NX + x] || blocked[y * NX + i])) continue;
      const c = cost[n] + (di && dj ? 1.414 : 1);
      if (c < cost[q] - 1e-4) { cost[q] = c; prev[q] = n; open.push([c + Math.hypot(x - t[0], y - t[1]), q]); }
    }
  }
  const raw = []; for (let n = goal; n !== -1; n = prev[n]) raw.unshift(mid(n % NX, (n / NX) | 0));
  const out = []; let k = 0;
  while (k < raw.length - 1) { let far = k + 1; for (let q = raw.length - 1; q > k; q--) if (clear(raw[k], raw[q])) { far = q; break; } out.push(raw[far]); k = far; }
  out.push({ x: to.x, z: to.z });
  return out;
}

/* ---------- movement queue for each person ---------- */
const M = {}; let live = false;
for (const p of TEAM) M[p.id] = { x: 0, z: 0, rot: 0, sit: 0, walk: 0, plan: [], step: null, path: [], pause: 0, carry: false, spot: -1, slot: -1, held: 0 };
function restSpot(id) {
  const used = new Set(TEAM.filter((p) => p.id !== id).map((p) => M[p.id].spot)), free = LOUNGE.map((_, i) => i).filter((i) => !used.has(i) && i !== M[id].spot);
  M[id].spot = live ? free[Math.floor(Math.random() * free.length)] : free[0];
  return LOUNGE[M[id].spot];
}
function place(id, at) {
  if (at !== 'rest') M[id].spot = -1;
  if (at !== 'you') M[id].slot = -1;
  if (at === 'desk') return seat(BY[id]);
  if (at === 'you') { const used = TEAM.filter((p) => p.id !== id).map((p) => M[p.id].slot); M[id].slot = YOU.findIndex((_, i) => !used.includes(i)); return YOU[M[id].slot]; }
  if (at === 'meet') return MEET[TEAM.indexOf(BY[id])];
  if (at === 'jarvis') return FRONT[TEAM.indexOf(BY[id]) % 3];
  return restSpot(id);
}
function go(id, steps, soft) {
  if (meeting && !['meet', 'you'].includes(steps[0].at)) { // everyone stays until it ends
    const n = M[id], end = n.plan[n.plan.length - 1] || n.step || n.last; if (end?.at !== 'you') return; steps = [{ at: 'meet' }];
  }
  const m = M[id], last = m.plan[m.plan.length - 1] || m.step || m.last;
  if (soft && last?.at === steps[0].at) return;
  m.plan = m.plan.filter((s) => !['rest', 'you', 'meet'].includes(s.at));
  if (m.step && ['rest', 'you', 'meet'].includes(m.step.at)) { m.step = null; m.path = []; }
  m.plan.push(...steps.map((s) => ({ ...s })));
  if (m.plan.length > 6) m.plan = m.plan.slice(-4);
  if (!live || still) jump(id);
}
function rest(id) { M[id].plan = []; M[id].step = null; M[id].path = []; M[id].carry = false; go(id, [{ at: 'rest' }]); }
function jump(id) {
  const m = M[id], end = m.plan[m.plan.length - 1]; if (!end) return;
  const s = place(id, end.at); Object.assign(m, { x: s.x, z: s.z, rot: s.face, sit: s.sit ? 1 : 0, walk: 0, plan: [], step: null, path: [], carry: false, last: end, goal: s });
}
const turn = (from, to, k) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return from + d * k; };
function move(id, dt) {
  const m = M[id];
  if (m.pause > 0) { m.pause -= dt; m.walk += (0 - m.walk) * Math.min(1, dt * 10); if (m.goal) m.rot = turn(m.rot, m.goal.face, Math.min(1, dt * 8)); return; }
  if (!m.step && m.plan.length) {
    m.step = m.plan.shift(); m.goal = place(id, m.step.at);
    if (m.step.give) m.carry = true;
    m.path = route(m, m.goal);
  }
  if (!m.step) {
    m.walk += (0 - m.walk) * Math.min(1, dt * 10); m.sit += ((m.goal?.sit ? 1 : 0) - m.sit) * Math.min(1, dt * 7);
    if (m.goal) m.rot = turn(m.rot, m.goal.face, Math.min(1, dt * 8));
    return;
  }
  if (m.sit > 0.08) { m.sit += (0 - m.sit) * Math.min(1, dt * 9); return; }
  m.sit = 0;
  const p = m.path[0];
  if (!p) {
    if (m.step.take) { m.carry = true; m.pause = 0.9; } else if (m.step.give) { m.carry = false; m.pause = 1.1; } else if (m.step.at === 'desk') m.carry = false;
    m.last = m.step; m.step = null; return;
  }
  const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz);
  // give way when somebody is right in front
  const me = TEAM.indexOf(BY[id]);
  const wait = m.held < 1.2 && TEAM.some((o, k) => { const q = M[o.id]; if (k >= me || !q.step) return false; const ex = q.x - m.x, ez = q.z - m.z, f = Math.hypot(ex, ez); return f < 0.75 && d > 0 && (ex * dx + ez * dz) / (f * d || 1) > 0.5; });
  if (wait) { m.held += dt; m.walk += (0 - m.walk) * Math.min(1, dt * 10); return; }
  m.held = Math.max(0, m.held - dt * 0.4);
  const v = 2.1 * (m.plan.length > 2 ? 1.8 : 1) * dt;
  if (d <= v) { m.x = p.x; m.z = p.z; m.path.shift(); } else { m.x += dx / d * v; m.z += dz / d * v; m.rot = turn(m.rot, Math.atan2(dx, dz), Math.min(1, dt * 10)); }
  m.walk += (1 - m.walk) * Math.min(1, dt * 10);
}

/* ---------- building the office ---------- */
let gl;
try { gl = new THREE.WebGLRenderer({ antialias: true }); } catch { $('labels').innerHTML = ''; $('view').textContent = 'This browser cannot show 3D. The team list still works.'; }
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200), mats = {}, box = new THREE.BoxGeometry(1, 1, 1);
const mat = (c, o) => (o ? new THREE.MeshLambertMaterial({ color: c, ...o }) : (mats[c] ||= new THREE.MeshLambertMaterial({ color: c })));
function add(parent, geo, m, x, y, z, cast = true) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; }
const B = (x, y, z, w, h, d, c, parent = scene, cast = true) => { const o = add(parent, box, typeof c === 'string' ? mat(c) : c, x, y, z, cast); o.scale.set(w, h, d); return o; };
const cyl = (x, y, z, r, h, c, parent = scene, r2 = r) => add(parent, new THREE.CylinderGeometry(r, r2, h, 24), mat(c), x, y, z);
const ball = (x, y, z, r, c, parent = scene) => add(parent, new THREE.SphereGeometry(r, 20, 14), mat(c), x, y, z);
function sign(text, w, h, x, y, z, o = {}) {
  const c = document.createElement('canvas'); c.width = 128 * w; c.height = 128 * h; const g = c.getContext('2d');
  if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = o.fg || '#334155'; g.font = `700 ${c.height * (o.size || 0.6)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: !o.bg })); s.position.set(x, y, z); if (o.flat) s.rotation.x = -Math.PI / 2; if (o.ry) s.rotation.y = o.ry; scene.add(s);
}
const screens = {}, people = {}; let board, tv, lamp;
M.you = { x: -5.4, z: 5.7, rot: Math.PI / 2, sit: 1, walk: 0, carry: false, last: { at: 'office' } };
function build() {
  B(0, -0.2, 0, W + 0.6, 0.4, H + 0.6, '#94A3B8'); B(0, 0.005, 0, W, 0.02, H, '#D9C3A5', scene, false);
  for (let x = -11; x < 12; x += 2) B(x, 0.017, 0, 0.03, 0.004, H, '#C8AF8D', scene, false);
  const rug = (x, z, w, d, c) => B(x, 0.022, z, w, 0.02, d, c, scene, false);
  rug(0, -6, 6.6, 4, '#BFD4F5'); rug(-8.8, -6, 6.4, 4, '#C9EBDD'); rug(8.8, -6, 6.4, 4, '#F3CFCF'); rug(2.3, 5.4, 5.6, 4, '#D8CCEF'); rug(-9, 4.5, 5.6, 4.6, '#F6E3B4'); rug(9.4, 5.3, 5.1, 5.2, '#BFE3E8');
  // back and left walls are high, front and right are low so you can see in
  B(0, 1.5, -8.1, W + 0.4, 3, 0.2, '#EEF2F8'); B(-12.1, 1.5, 0, 0.2, 3, H + 0.4, '#E3E9F2'); B(0, 0.2, 8.1, W + 0.4, 0.4, 0.2, '#CBD5E1'); B(12.1, 0.2, 0, 0.2, 0.4, H + 0.4, '#CBD5E1');
  const glass = new THREE.MeshLambertMaterial({ color: '#A5C8F0', transparent: true, opacity: 0.28 });
  for (const x of [-4.4, 4.4]) { B(x, 1, -6.1, 0.08, 2, 3.8, glass, scene, false); B(x, 2.02, -6.1, 0.12, 0.06, 3.8, '#64748B'); solid(x, -6.1, 0.1, 3.8); }
  sign('TEST LAB', 3, 0.5, -9.2, 2.5, -7.98); sign('SECURITY', 3, 0.5, 8.6, 2.5, -7.98); sign('PLANNING', 3, 0.5, -11.98, 2.5, 4.6, { ry: Math.PI / 2 });
  // live task board behind Jarvis
  const c = document.createElement('canvas'); c.width = 1024; c.height = 352; board = { c, g: c.getContext('2d'), t: new THREE.CanvasTexture(c), last: '' }; board.t.colorSpace = THREE.SRGBColorSpace; board.t.anisotropy = 4;
  B(0, 1.95, -7.97, 5.4, 1.95, 0.06, '#475569'); const bd = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.78), new THREE.MeshBasicMaterial({ map: board.t })); bd.position.set(0, 1.95, -7.93); scene.add(bd);
  // meeting room: glass on two sides, door on the left, screen with the topic
  B(9.4, 0.9, 2.7, 5.2, 1.8, 0.08, glass, scene, false); B(9.4, 1.82, 2.7, 5.2, 0.06, 0.12, '#64748B'); solid(9.4, 2.7, 5.2, 0.1);
  for (const [z, d] of [[3.55, 1.7], [7.15, 1.7]]) { B(6.8, 0.9, z, 0.08, 1.8, d, glass, scene, false); B(6.8, 1.82, z, 0.12, 0.06, d, '#64748B'); solid(6.8, z, 0.1, d); }
  B(TABLE.x, 0.74, TABLE.z, 2.6, 0.08, 1.3, '#8B5E3C'); for (const s of [-1, 1]) B(TABLE.x + s * 0.85, 0.36, TABLE.z, 0.12, 0.72, 0.8, '#6B4C33'); solid(TABLE.x, TABLE.z, 2.6, 1.3);
  for (const s of MEET) { const ch = new THREE.Group(); ch.position.set(s.x, 0, s.z); ch.rotation.y = s.face; scene.add(ch); B(0, 0.45, -0.03, 0.5, 0.08, 0.48, '#0F766E', ch); B(0, 0.78, -0.3, 0.5, 0.6, 0.06, '#0F766E', ch); add(ch, new THREE.CylinderGeometry(0.05, 0.05, 0.42), mat('#64748B'), 0, 0.22, 0); }
  { const k = document.createElement('canvas'); k.width = 768; k.height = 288; tv = { c: k, g: k.getContext('2d'), t: new THREE.CanvasTexture(k), last: null }; tv.t.colorSpace = THREE.SRGBColorSpace; tv.t.anisotropy = 4; B(9.4, 1.45, 2.8, 3, 1.14, 0.08, '#1F2937'); const s = new THREE.Mesh(new THREE.PlaneGeometry(2.88, 1.08), new THREE.MeshBasicMaterial({ map: tv.t })); s.position.set(9.4, 1.45, 2.85); scene.add(s); }
  // desks
  for (const p of TEAM) {
    const [x, z] = p.desk, boss = p.id === 'jarvis', w = boss ? 2.6 : 1.9;
    B(x, 0.74, z, w, 0.07, 0.85, boss ? '#8B5E3C' : '#C99A6B'); for (const s of [-1, 1]) B(x + s * (w / 2 - 0.08), 0.36, z, 0.08, 0.72, 0.75, '#8A6545'); solid(x, z, w, 0.85);
    B(x, 0.45, z - 0.88, 0.55, 0.08, 0.5, '#334155'); B(x, 0.8, z - 1.16, 0.55, 0.65, 0.07, '#334155'); cyl(x, 0.22, z - 0.88, 0.05, 0.42, '#64748B');
    B(x, 0.79, z - 0.08, 0.62, 0.025, 0.4, '#94A3B8'); const lid = B(x, 0.98, z + 0.14, 0.62, 0.38, 0.025, '#64748B'); lid.rotation.x = 0.18;
    const light = B(x, 0.99, z + 0.16, 0.26, 0.1, 0.02, new THREE.MeshBasicMaterial({ color: '#475569' }), scene, false); light.rotation.x = 0.18; screens[p.id] = light.material;
    cyl(x + w / 2 - 0.25, 0.84, z + 0.05, 0.055, 0.12, p.shirt); sign(p.name, 1.1, 0.24, x, 0.5, z + 0.44, { bg: p.shirt, fg: p.id === 'tats' ? '#0F172A' : '#fff', size: 0.68 });
  }
  // things that belong to each job
  for (let i = 0; i < 3; i++) { cyl(-11 + i * 0.5, 1.05, -7.4, 0.02 + 0.03, 0.3, ['#34D399', '#60A5FA', '#F472B6'][i], scene, 0.14); } B(-10.5, 0.45, -7.4, 1.7, 0.9, 0.7, '#CBD5E1'); solid(-10.5, -7.4, 1.7, 0.7);
  for (const x of [10.6, 11.4]) { B(x, 0.95, -7.3, 0.7, 1.9, 0.8, '#1F2937'); for (let k = 0; k < 5; k++) B(x, 0.4 + k * 0.32, -6.88, 0.5, 0.05, 0.02, new THREE.MeshBasicMaterial({ color: k % 2 ? '#F87171' : '#34D399' }), scene, false); } solid(11, -7.3, 1.5, 0.8);
  for (let k = 0; k < 3; k++) cyl(-11.1, 0.3 + k * 0.42, -0.6, 0.5, 0.34, '#FB923C'); solid(-11.1, -0.6, 1, 1);
  B(-6.4, 0.8, -1.2, 0.6, 1.6, 0.7, '#334155'); for (let k = 0; k < 4; k++) B(-6.4, 0.35 + k * 0.33, -0.84, 0.4, 0.05, 0.02, new THREE.MeshBasicMaterial({ color: '#34D399' }), scene, false); solid(-6.4, -1.2, 0.6, 0.7);
  { const x = 6.4, z = -1.1; for (const s of [-1, 1]) { const l = B(x + s * 0.25, 0.8, z, 0.05, 1.7, 0.05, '#8A6545'); l.rotation.z = s * 0.16; } B(x, 1.15, z + 0.06, 0.95, 0.7, 0.05, '#fff'); B(x - 0.2, 1.2, z + 0.1, 0.25, 0.25, 0.02, '#F472B6'); B(x + 0.2, 1.08, z + 0.1, 0.3, 0.2, 0.02, '#60A5FA'); solid(x, z, 0.9, 0.3); }
  B(11.4, 0.9, -0.8, 0.5, 1.8, 1.8, '#8A6545'); for (let k = 0; k < 3; k++) for (let q = 0; q < 6; q++) B(11.2, 0.4 + k * 0.55, -1.45 + q * 0.25, 0.3, 0.36, 0.15, ['#60A5FA', '#F472B6', '#FBBF24', '#34D399', '#A78BFA'][(k * 2 + q) % 5]); solid(11.4, -0.8, 0.5, 1.8);
  B(-11.96, 1.45, 4.6, 0.04, 1.2, 2.8, '#fff'); for (let k = 0; k < 10; k++) B(-11.92, 1.15 + (k % 2) * 0.55, 3.55 + (k >> 1) * 0.52, 0.03, 0.38, 0.38, ['#FBBF24', '#60A5FA', '#F472B6', '#34D399'][k % 4], scene, false);
  // lounge: sofa, table, coffee bar, plants
  B(2.3, 0.28, 3.98, 3.6, 0.36, 0.8, '#7C6BB5'); B(2.3, 0.62, 3.56, 3.6, 0.75, 0.22, '#6A5AA3'); solid(2.3, 3.85, 3.6, 0.9, 0.12); B(2.3, 0.36, 5.6, 1.8, 0.07, 0.85, '#C99A6B'); B(2.3, 0.17, 5.6, 0.7, 0.34, 0.4, '#8A6545'); solid(2.3, 5.6, 1.8, 0.85, 0.2); cyl(2, 0.45, 5.5, 0.06, 0.1, '#fff'); cyl(2.7, 0.45, 5.7, 0.06, 0.1, '#fff');
  B(4.7, 0.5, 7.4, 2, 1, 0.6, '#F1F5F9'); B(4.7, 1.03, 7.4, 2.1, 0.06, 0.7, '#475569'); B(4.2, 1.28, 7.4, 0.4, 0.45, 0.4, '#1F2937'); for (let k = 0; k < 3; k++) cyl(4.8 + k * 0.2, 1.11, 7.3, 0.055, 0.1, ['#F87171', '#FBBF24', '#60A5FA'][k]); solid(4.7, 7.4, 2, 0.6);
  for (const [x, z] of [[-11.3, 7.3], [-5.2, -7.4], [5.2, -7.4], [-11.3, 1.6], [-0.2, 2.4], [11.3, 1.6]]) { cyl(x, 0.22, z, 0.24, 0.44, '#E2E8F0', scene, 0.18); ball(x, 0.85, z, 0.42, '#3F9C6A'); ball(x + 0.18, 1.15, z + 0.05, 0.28, '#4DB37D'); solid(x, z, 0.5, 0.5); }
  // your office: glass walls, door at the back right
  rug(-3.9, 5.5, 4.3, 4.9, '#22365F');
  B(-4.75, 0.9, 3, 2.7, 1.8, 0.08, glass, scene, false); B(-4.75, 1.82, 3, 2.7, 0.06, 0.12, '#64748B'); solid(-4.75, 3, 2.7, 0.1);
  for (const x of [-6.1, -1.7]) { B(x, 0.9, 5.5, 0.08, 1.8, 5, glass, scene, false); B(x, 1.82, 5.5, 0.12, 0.06, 5, '#64748B'); solid(x, 5.5, 0.1, 5); }
  B(-4.75, 1.4, 3.06, 2.4, 0.5, 0.04, '#1D4ED8'); sign('YOUR OFFICE', 2.3, 0.44, -4.75, 1.4, 3.09, { fg: '#fff', size: 0.68 });
  B(-4.5, 0.74, 5.7, 0.95, 0.08, 2.5, '#6B3F22'); for (const q of [-1, 1]) B(-4.5, 0.36, 5.7 + q * 1.12, 0.85, 0.72, 0.1, '#54311A'); B(-4.12, 0.45, 5.7, 0.06, 0.5, 2.1, '#54311A'); solid(-4.5, 5.7, 0.95, 2.5);
  { const ch = new THREE.Group(); ch.position.set(-5.4, 0, 5.7); ch.rotation.y = Math.PI / 2; scene.add(ch); B(0, 0.45, 0, 0.62, 0.1, 0.56, '#7C2D12', ch); B(0, 0.95, -0.32, 0.62, 0.95, 0.09, '#7C2D12', ch); cylTo(ch); solid(-5.4, 5.7, 0.6, 0.6); }
  { const lap = new THREE.Group(); lap.position.set(-4.62, 0.79, 6.45); lap.rotation.y = -Math.PI / 2 - 0.35; scene.add(lap); B(0, 0, 0.06, 0.6, 0.025, 0.4, '#94A3B8', lap); const lid = B(0, 0.2, -0.14, 0.6, 0.38, 0.025, '#64748B', lap); lid.rotation.x = -0.18; }
  cyl(-4.35, 0.84, 4.85, 0.055, 0.12, '#F8FAFC'); lamp = new THREE.MeshBasicMaterial({ color: '#475569' }); add(scene, new THREE.CylinderGeometry(0.05, 0.07, 0.1, 16), mat('#CBD5E1'), -4.25, 0.83, 5.1); add(scene, new THREE.SphereGeometry(0.09, 16, 10), lamp, -4.25, 0.93, 5.1, false);
  cyl(-5.65, 0.22, 7.55, 0.24, 0.44, '#E2E8F0', scene, 0.18); ball(-5.65, 0.85, 7.55, 0.38, '#3F9C6A'); solid(-5.65, 7.55, 0.5, 0.5);
  people.you = person(OWNER); screens.you = new THREE.MeshBasicMaterial();
  for (const p of TEAM) people[p.id] = person(p);
}
const cylTo = (g) => add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.42), mat('#64748B'), 0, 0.22, 0);
function person(p) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); scene.add(g);
  const pants = '#27364F', limb = new THREE.CapsuleGeometry(0.075, 0.28, 4, 10), legs = [], arms = [];
  add(body, new THREE.CapsuleGeometry(0.2, 0.32, 6, 16), mat(p.shirt), 0, 0.98, 0).scale.z = 0.75;
  ball(0, 1.5, 0, 0.19, p.skin, body); const hair = add(body, new THREE.SphereGeometry(0.205, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), mat(p.hair), 0, 1.53, -0.025); hair.rotation.x = -0.25;
  for (const s of [-1, 1]) {
    ball(s * 0.068, 1.52, 0.176, 0.021, '#111827', body);
    const leg = new THREE.Group(); leg.position.set(s * 0.1, 0.74, 0); add(leg, limb, mat(pants), 0, -0.18, 0); const shin = new THREE.Group(); shin.position.y = -0.36; add(shin, limb, mat(pants), 0, -0.15, 0); B(0, -0.34, 0.05, 0.13, 0.08, 0.25, '#111827', shin); leg.add(shin); body.add(leg); legs.push([leg, shin]);
    const arm = new THREE.Group(); arm.position.set(s * 0.26, 1.2, 0); add(arm, new THREE.CapsuleGeometry(0.055, 0.34, 4, 10), mat(p.shirt), 0, -0.2, 0); ball(0, -0.44, 0, 0.06, p.skin, arm); body.add(arm); arms.push(arm);
  }
  // Friday, Archy and Engy have long hair: behind the head, at the sides, and a ponytail for Archy under the helmet
  if (['friday', 'archy', 'engy'].includes(p.id)) {
    const back = add(body, new THREE.CapsuleGeometry(0.16, 0.26, 6, 16), mat(p.hair), 0, 1.36, -0.1); back.scale.z = 0.55;
    for (const s of [-1, 1]) add(body, new THREE.CapsuleGeometry(0.045, 0.24, 4, 10), mat(p.hair), s * 0.175, 1.37, 0.02);
    if (p.id === 'archy') add(body, new THREE.CapsuleGeometry(0.06, 0.26, 4, 10), mat(p.hair), 0, 1.16, -0.2);
  }
  // one thing to recognise each person by
  if (p.id === 'you') { B(0, 1.12, 0.155, 0.13, 0.28, 0.02, '#F8FAFC', body); B(0, 1.1, 0.17, 0.045, 0.26, 0.02, '#D97706', body); }
  if (p.id === 'jarvis') B(0, 1.08, 0.165, 0.06, 0.3, 0.02, '#F8FAFC', body);
  if (p.id === 'archy') { add(body, new THREE.SphereGeometry(0.225, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#FBBF24'), 0, 1.56, 0); cyl(0, 1.57, 0.03, 0.27, 0.025, '#FBBF24', body); }
  if (p.id === 'engy') { const h = add(body, new THREE.TorusGeometry(0.21, 0.025, 8, 24, Math.PI), mat('#111827'), 0, 1.52, 0); h.rotation.y = 0; for (const s of [-1, 1]) ball(s * 0.21, 1.5, 0, 0.06, '#34D399', body); }
  if (p.id === 'picasso') { const b = ball(0.05, 1.69, -0.02, 0.2, '#111827', body); b.scale.y = 0.35; b.rotation.z = -0.25; }
  if (p.id === 'tats') B(0, 0.98, 0.16, 0.05, 0.42, 0.02, '#14B8A6', body);
  if (p.id === 'shield') { cyl(0, 1.66, 0, 0.2, 0.09, '#0F172A', body); B(0, 1.625, 0.2, 0.26, 0.02, 0.16, '#0F172A', body); B(0.1, 1.12, 0.16, 0.08, 0.1, 0.02, '#FBBF24', body); }
  if (p.id === 'treka') for (const s of [-1, 1]) { add(body, new THREE.TorusGeometry(0.05, 0.01, 6, 16), mat('#111827'), s * 0.068, 1.52, 0.19); }
  if (p.id === 'friday') { B(0.1, 1.12, 0.165, 0.1, 0.12, 0.02, '#FBBF24', body); }
  const paper = B(0, 1.06, 0.42, 0.3, 0.38, 0.02, new THREE.MeshLambertMaterial({ color: '#fff', emissive: '#555' }), body); paper.rotation.x = -0.5;
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 2, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 1; hit.userData.id = p.id; g.add(hit);
  return { g, body, legs, arms, paper, hit, phase: TEAM.indexOf(p) + 1 };
}
function pose(id, time) {
  const m = M[id], p = people[id], s = m.sit, w = m.walk * Math.sin(time * 9 + p.phase), typing = m.last?.at === 'desk' && s > 0.9 && S[id].mode === 'busy' && !m.step;
  p.g.position.set(m.x, 0, m.z); p.g.rotation.y = m.rot;
  p.body.position.y = -0.27 * s + Math.abs(w) * 0.03 + (still ? 0 : Math.sin(time * 1.6 + p.phase) * 0.006); p.body.position.z = 0;
  p.legs.forEach(([leg, shin], k) => { const d = k ? -1 : 1; leg.rotation.x = d * w * 0.65 - s * 1.5; shin.rotation.x = Math.max(0, -d * w) * 0.8 + s * 1.5; });
  p.arms.forEach((a, k) => { const d = k ? 1 : -1; a.rotation.x = m.carry ? -1.15 : typing ? -1.05 + (still ? 0 : Math.sin(time * 14 + k * 2) * 0.07) : d * w * 0.6 - s * 0.5; });
  if (!m.step && ['wait', 'ask'].includes(S[id].mode) && m.last?.at === 'you') p.arms[1].rotation.x = -2.7 + (still ? 0 : Math.sin(time * 5) * 0.25);
  if (!m.step && m.last?.at === 'meet' && S[id].mode === 'busy') p.arms[1].rotation.x = -1.25 + (still ? 0 : Math.sin(time * 4 + p.phase) * 0.3); // speaking
  p.paper.visible = m.carry; screens[id].color.set(typing ? '#38BDF8' : '#475569');
}
function drawScreen() {
  if (tv.last === (meeting || '')) return; tv.last = meeting || '';
  const g = tv.g; g.fillStyle = meeting ? '#1D4ED8' : '#334155'; g.fillRect(0, 0, 768, 288); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 40px system-ui,sans-serif'; g.fillText(meeting ? 'Meeting' : 'Meeting room', 384, meeting ? 84 : 144); if (meeting) { g.font = '700 56px system-ui,sans-serif'; g.fillText(meeting, 384, 172, 720); }
  tv.t.needsUpdate = true;
}
function drawBoard() {
  const rows = TEAM.filter((p) => p.id !== 'jarvis' && S[p.id].mode === 'busy').map((p) => [p, S[p.id].task || 'Working']), key = JSON.stringify(rows.map((r) => [r[0].id, r[1]]));
  if (key === board.last) return; board.last = key;
  const g = board.g; g.fillStyle = '#F8FAFC'; g.fillRect(0, 0, 1024, 352); g.fillStyle = '#0F172A'; g.font = '700 46px system-ui,sans-serif'; g.textBaseline = 'middle'; g.fillText(rows.length ? 'Working on' : 'No open tasks', 32, 44);
  rows.slice(0, 4).forEach(([p, t], i) => { const y = 112 + i * 64; g.fillStyle = p.shirt; g.fillRect(32, y - 22, 14, 44); g.fillStyle = '#0F172A'; g.font = '700 34px system-ui,sans-serif'; g.fillText(p.name, 64, y); g.font = '400 34px system-ui,sans-serif'; g.fillText(t.length > 38 ? t.slice(0, 37) + '…' : t, 270, y); });
  board.t.needsUpdate = true;
}

/* ---------- labels, list, camera ---------- */
let selected = null; const labels = {}, buttons = {};
for (const p of TEAM) {
  const l = document.createElement('div'); l.className = 'lb'; l.append(document.createElement('b'), document.createElement('span')); l.firstChild.textContent = p.name; $('labels').append(l); labels[p.id] = l;
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.innerHTML = '<span class="dot"></span><span class="nm"></span><span class="md"></span><span class="st"></span>';
  b.querySelector('.dot').style.background = p.shirt === '#E2E8F0' ? '#14B8A6' : p.shirt; b.querySelector('.nm').textContent = p.name; b.title = p.role; b.onclick = () => select(selected === p.id ? null : p.id); $('team').append(b); buttons[p.id] = b;
}
{ const l = document.createElement('div'); l.className = 'lb'; l.append(document.createElement('b'), document.createElement('span')); l.firstChild.textContent = 'You'; $('labels').append(l); labels.you = l; }
function select(id) { selected = id; for (const p of TEAM) { buttons[p.id].setAttribute('aria-pressed', String(p.id === id)); labels[p.id].classList.toggle('sel', p.id === id); } if (!id) homeCamera(); }
function paint() {
  let n = 0;
  for (const p of TEAM) {
    const a = S[p.id], b = buttons[p.id], busy = a.mode === 'busy'; if (busy) n++;
    const inRoom = meeting && !busy && a.mode !== 'ask'; b.className = inRoom ? 'meet' : a.mode; b.querySelector('.md').textContent = a.model || defaults[p.id] || '';
    b.querySelector('.st').textContent = (inRoom ? 'In the meeting' : busy ? a.note || 'Working' : a.mode === 'ask' && a.note ? 'Needs you: ' + a.note : LABEL[a.mode]) + (a.on.size > 1 ? ' (' + a.on.size + ' tasks)' : '') + (a.task && (busy || a.mode === 'done') ? ' · ' + a.task : '');
    const l = labels[p.id]; l.classList.toggle('ask', a.mode === 'ask' || a.mode === 'wait'); l.classList.toggle('quiet', a.mode === 'off' || a.mode === 'done');
    l.lastChild.textContent = busy ? a.note || 'Working' : ['ask', 'wait'].includes(a.mode) ? a.note || LABEL[a.mode] : '';
  }
  waiting();
  $('sum').textContent = demo ? 'Sample activity, not real work' : !any ? 'Nobody is working yet. Start Claude Code in this folder.' : n ? n + ' working now' : 'Nobody is working right now';
  $('feed').replaceChildren(...(feed.length ? feed.slice(-12).reverse() : [[0, 'No activity yet']]).map(([t, x]) => { const li = document.createElement('li'), s = document.createElement('span'); s.textContent = x; if (t) { const tm = document.createElement('time'); tm.textContent = new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); li.append(tm); } li.append(s); return li; }));
  if (gl) { drawBoard(); drawScreen(); }
}
// tells you, also in the browser tab, that somebody is in your office
function waiting() {
  const who = TEAM.filter((p) => ['ask', 'wait'].includes(S[p.id].mode)), b = $('need'); b.hidden = !who.length;
  if (who.length) { const a = S[who[0].id]; b.textContent = who.length > 1 ? who.length + ' people are waiting in your office' : who[0].name + (a.mode === 'wait' ? ' is waiting for your next message' : ' needs you' + (a.note ? ': ' + a.note : '')); }
  document.title = (who.length ? '(' + who.length + ') ' : '') + 'Money Manager office';
  labels.you.classList.toggle('ask', who.length > 0); labels.you.lastChild.textContent = who.length ? who.length + ' waiting' : ''; if (lamp) lamp.color.set(who.length ? '#F59E0B' : '#475569');
}
function myOffice() { select(null); const f = Math.max(1, 1.15 / camera.aspect); ideal = { pos: new THREE.Vector3(-0.6, 8.6 * f, 5.5 + 11 * f), at: new THREE.Vector3(-3.7, 0.6, 5.3) }; }
let controls, ideal = null; const v3 = new THREE.Vector3();
function homeCamera() { const far = Math.max(1.14, 1.72 / camera.aspect); ideal = { pos: new THREE.Vector3(9.5, 21, 25).multiplyScalar(far * 1.02), at: new THREE.Vector3(0, 0, 0.2) }; if (!live) { camera.position.copy(ideal.pos); controls.target.copy(ideal.at); ideal = null; } }
function size() { const r = $('stage').getBoundingClientRect(); gl.setSize(r.width, r.height); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); }
function theme() { const d = darkMode.matches; scene.background = new THREE.Color(d ? '#0B1222' : '#DCE6F2'); sun.intensity = d ? 1.1 : 2.3; sky.intensity = d ? 1.15 : 1.9; }
const sun = new THREE.DirectionalLight('#FFF4E0', 2.3), sky = new THREE.HemisphereLight('#EAF2FF', '#B9A48A', 1.9);

function placeLabels() {
  const r = $('stage').getBoundingClientRect(), put = [];
  const list = [...TEAM, OWNER].map((p) => { v3.set(M[p.id].x, 1.95 - 0.27 * M[p.id].sit, M[p.id].z).project(camera); const l = labels[p.id]; return { l, x: (v3.x + 1) / 2 * r.width, y: (1 - v3.y) / 2 * r.height, w: l.offsetWidth, h: l.offsetHeight, ok: v3.z < 1, hide: meeting && M[p.id].last?.at === 'meet' && !M[p.id].step && S[p.id].mode !== 'busy' && selected !== p.id }; }).sort((a, b) => b.y - a.y);
  for (const q of list) { if (q.hide) { q.l.style.visibility = 'hidden'; continue; } let y = q.y - q.h; for (let k = 0; k < 8; k++) { const hit = put.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 3 && y < o.y + o.h + 2 && y + q.h + 2 > o.y); if (!hit) break; y = hit.y - q.h - 3; } put.push({ x: q.x, y, w: q.w, h: q.h }); q.l.style.transform = `translate(${(q.x - q.w / 2).toFixed(1)}px,${y.toFixed(1)}px)`; q.l.style.visibility = q.ok && !q.hide ? '' : 'hidden'; }
}
let stroll = 12, clock = 0;
function step(dt) {
  clock += dt;
  if (!still && live && (stroll -= dt) < 0) { stroll = 9 + Math.random() * 9; const free = TEAM.filter((p) => ['off', 'done'].includes(S[p.id].mode) && !M[p.id].step && !M[p.id].plan.length); if (free.length) go(free[Math.floor(Math.random() * free.length)].id, [{ at: 'rest' }]); }
  for (const p of TEAM) { move(p.id, dt); if (gl) pose(p.id, clock); }
  if (gl) pose('you', clock);
}
function frame() {
  if (selected) { const m = M[selected]; v3.set(m.x, 0.9, m.z); const off = camera.position.clone().sub(controls.target); controls.target.lerp(v3, 0.08); if (off.length() > 13) off.setLength(off.length() + (13 - off.length()) * 0.06); camera.position.copy(controls.target).add(off); }
  else if (ideal) { camera.position.lerp(ideal.pos, 0.08); controls.target.lerp(ideal.at, 0.08); if (camera.position.distanceTo(ideal.pos) < 0.05) ideal = null; }
  controls.update(); gl.render(scene, camera); placeLabels();
}
if (gl) {
  gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; $('stage').prepend(gl.domElement); gl.domElement.setAttribute('aria-hidden', 'true');
  sun.position.set(7, 18, 11); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 45 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; scene.add(sun, sky);
  build(); theme(); darkMode.addEventListener('change', theme);
  controls = new THREE.OrbitControls(camera, gl.domElement); Object.assign(controls, { enableDamping: true, maxPolarAngle: 1.35, minDistance: 6, maxDistance: 75 }); controls.addEventListener('start', () => (ideal = null));
  size(); homeCamera(); new ResizeObserver(() => { size(); if (!selected && !live) homeCamera(); }).observe($('stage'));
  let down; gl.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  gl.domElement.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const r = gl.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera); const h = ray.intersectObjects(TEAM.map((p) => people[p.id].hit))[0]; if (h) select(h.object.userData.id); });
  $('mine').onclick = $('need').onclick = myOffice;
  $('reset').onclick = () => { select(null); homeCamera(); };
}
for (const p of TEAM) rest(p.id);

/* ---------- where events come from ---------- */
const DEMO = [[0, {"ev": "open", "agent": "jarvis"}],
  [1, {"ev": "start", "agent": "jarvis", "note": "Reading your message"}],
  [3, {"ev": "meet", "agent": "jarvis", "note": "Milestone 2 kickoff"}],
  [14, {"ev": "assign", "agent": "jarvis", "to": "friday", "note": "Present the plan", "model": "opus-5"}],
  [14.2, {"ev": "start", "agent": "friday", "id": "a"}],
  [19, {"ev": "stop", "agent": "friday", "id": "a"}],
  [19.5, {"ev": "start", "agent": "shield", "id": "s"}],
  [24, {"ev": "stop", "agent": "shield", "id": "s"}],
  [26, {"ev": "meetend", "agent": "jarvis"}],
  [34, {"ev": "assign", "agent": "jarvis", "to": "engy", "note": "T-012 Safe to spend", "model": "sonnet"}],
  [34.2, {"ev": "start", "agent": "engy", "id": "b"}],
  [36, {"ev": "assign", "agent": "jarvis", "to": "picasso", "note": "T-013 Home screen", "model": "sonnet"}],
  [36.2, {"ev": "start", "agent": "picasso", "id": "c"}],
  [43, {"ev": "tool", "agent": "engy", "note": "Writing cycle.js"}],
  [45, {"ev": "tool", "agent": "picasso", "note": "Editing home.html"}],
  [46, {"ev": "ask", "agent": "engy", "note": "Wants to run a command"}],
  [48.5, {"ev": "ask", "agent": "picasso", "note": "Wants to edit home.html"}],
  [56, {"ev": "ok", "agent": "engy"}],
  [58, {"ev": "ok", "agent": "picasso"}],
  [63, {"ev": "stop", "agent": "engy", "id": "b"}],
  [66, {"ev": "assign", "agent": "jarvis", "to": "tats", "note": "T-012 Test the numbers", "model": "sonnet"}],
  [66.2, {"ev": "start", "agent": "tats", "id": "d"}],
  [69, {"ev": "stop", "agent": "picasso", "id": "c"}],
  [75, {"ev": "tool", "agent": "tats", "note": "Running a command"}],
  [81, {"ev": "stop", "agent": "tats", "id": "d"}],
  [85, {"ev": "assign", "agent": "jarvis", "to": "shield", "note": "T-012 Security review", "model": "opus-5"}],
  [85.2, {"ev": "start", "agent": "shield", "id": "e"}],
  [86.5, {"ev": "assign", "agent": "jarvis", "to": "treka", "note": "T-013 Final review", "model": "opus-5"}],
  [86.7, {"ev": "start", "agent": "treka", "id": "f"}],
  [95, {"ev": "tool", "agent": "shield", "note": "Reading cycle.js"}],
  [96, {"ev": "tool", "agent": "treka", "note": "Reading home.html"}],
  [103, {"ev": "stop", "agent": "shield", "id": "e"}],
  [106, {"ev": "stop", "agent": "treka", "id": "f"}],
  [114, {"ev": "wait", "agent": "jarvis"}]];
const DEMO_LENGTH = 126;
let demoAt = 0, demoNext = 0;
function demoTick(dt) {
  demoAt += dt;
  while (demoNext < DEMO.length && DEMO[demoNext][0] <= demoAt) { const e = DEMO[demoNext++][1]; if (e.ev === 'open' && any) { S.jarvis.mode = 'idle'; } else apply({ ...e, t: Date.now() }); paint(); }
  if (demoAt > DEMO_LENGTH) { demoAt = 0; demoNext = 0; }
}
let seen = -1;
async function poll() {
  try {
    const d = await (await fetch('/state')).json(); defaults = d.models;
    if (d.size < seen) seen = -1;
    const fresh = d.events.filter((e) => e.n > seen); for (const e of fresh) apply(e); if (fresh.length) seen = fresh[fresh.length - 1].n;
    live = true; paint();
  } catch { $('sum').textContent = 'The office server stopped. Run: node office/server.mjs'; }
  setTimeout(poll, 1000);
}
if (demo) { defaults = { jarvis: 'opus-5', friday: 'opus-5', archy: 'opus-5', engy: 'sonnet', picasso: 'sonnet', tats: 'sonnet', shield: 'opus-5', treka: 'opus-5' }; live = true; demoTick(0.01); paint(); } else poll();

window.office = { step, frame, demoTick, M, S, blocked, cell, NX, seat, FRONT, YOU, LOUNGE, MEET, TEAM, route, clear, select, myOffice }; // used by tests
if (!window.OFFICE_TEST) { let last = performance.now(); const loop = (t) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; if (demo) demoTick(dt); step(dt); if (gl) frame(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
