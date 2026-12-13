// Lanternfall Tactics — a turn-based tactics campaign on floating sky-islands.
// Engine: grid tactics with terrain, abilities, status effects, enemy AI,
// three missions, between-mission boons, synthesized audio, canvas art.
import { W, H, TERRAIN, CLASSES, SQUAD, MISSIONS, BOONS } from './data.js';
import { skyScene, tile, unit as drawUnit, panel, text, rr, lantern, hash, shade } from './art.js';
import { sfx, toggleMute, isMuted } from './audio.js';

const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const OX = 28, OY = 96, TS = 64, BW = W * TS, BH = H * TS;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let rngState = (parseInt(params.get('seed') || '7', 10) || 7) >>> 0;
const rnd = () => { rngState |= 0; rngState = (rngState + 0x6D2B79F5) | 0; let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clock = () => SHOT ? 6000 : performance.now();
const sleep = (ms) => new Promise(r => setTimeout(r, SHOT ? 0 : ms));
const key = (x, y) => x + ',' + y;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const centre = (x, y) => ({ x: OX + x * TS + TS / 2, y: OY + y * TS + TS / 2 });

const G = {
  screen: 'title', help: false, mission: 0, turn: 1, phase: 'player', busy: false,
  units: [], map: [], selected: null, inspected: null, hover: null, cursor: null,
  mode: 'idle', moveRange: new Map(), capture: 0, log: [], floaters: [], particles: [],
  projectiles: [], slashes: [], banner: null, shake: 0, mouse: { x: 0, y: 0 },
  mods: { hp: 0, dmg: 0, move: 0, cdReduce: 0, shieldStart: 0, hit: 0, crit: 0 },
  totals: { kills: 0, turns: 0, damage: 0, healed: 0 }, boonChoices: [], result: null,
  startPos: null, hint: '',
};

function logMsg(s) { G.log.unshift(s); G.log = G.log.slice(0, 5); }
function banner(main, sub, color = '#ffd98f') { G.banner = { main, sub, color, t0: clock(), ttl: SHOT ? 999999 : 1500 }; }

function makeUnit(name, kind, team, x, y, color) {
  const c = CLASSES[kind], p = centre(x, y);
  const bonusHp = team === 'player' ? G.mods.hp : 0;
  return {
    id: name + kind + x + y, name, kind, team, x, y, px: p.x, py: p.y, color: color || (team === 'enemy' ? '#8a4a52' : '#3f7fbf'),
    label: c.label, boss: !!c.boss, maxHp: c.hp + bonusHp, hp: c.hp + bonusHp,
    move: c.move + (team === 'player' ? G.mods.move : 0), minR: c.minR, maxR: c.maxR,
    dmg: c.dmg + (team === 'player' ? G.mods.dmg : 0), hit: c.hit + (team === 'player' ? G.mods.hit : 0),
    crit: c.crit + (team === 'player' ? G.mods.crit : 0), ability: c.ability, cdLeft: 0,
    acted: false, moved: false, dead: false, alpha: 1, flash: 0, walk: 0, lungeX: 0, lungeY: 0,
    status: { burn: 0, poison: 0, stun: 0, shield: team === 'player' ? G.mods.shieldStart : 0 },
  };
}
const terrainAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 'W' : G.map[y][x];
const unitAt = (x, y) => G.units.find(u => !u.dead && u.x === x && u.y === y);
const alive = (team) => G.units.filter(u => !u.dead && u.team === team);
function rangeOf(u, x = u.x, y = u.y) {
  return u.maxR + (((u.kind === 'bow' || u.kind === 'archer') && terrainAt(x, y) === 'H') ? 1 : 0);
}
const canHitFrom = (u, x, y, target) => { const d = Math.abs(x - target.x) + Math.abs(y - target.y); return d >= u.minR && d <= rangeOf(u, x, y); };
const canHit = (u, target) => canHitFrom(u, u.x, u.y, target);

// Dijkstra movement range with terrain costs; foes block, allies may be passed.
function reachable(u) {
  const out = new Map(), start = { x: u.x, y: u.y, cost: 0, prev: null };
  out.set(key(u.x, u.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const t = TERRAIN[terrainAt(x, y)];
      if (!t || t.cost > 50) continue;
      const occ = unitAt(x, y);
      if (occ && occ.team !== u.team) continue;
      const cost = cur.cost + t.cost;
      if (cost > u.move) continue;
      const old = out.get(key(x, y));
      if (!old || cost < old.cost) { const node = { x, y, cost, prev: cur }; out.set(key(x, y), node); queue.push(node); }
    }
  }
  for (const [k, node] of [...out]) { const occ = unitAt(node.x, node.y); if (occ && occ !== u) out.delete(k); }
  return out;
}
function pathTo(range, x, y) {
  const node = range.get(key(x, y)); if (!node) return null;
  const path = []; let n = node;
  while (n) { path.unshift({ x: n.x, y: n.y }); n = n.prev; }
  return path;
}

function forecast(a, d, dmgOverride = null) {
  const evade = TERRAIN[terrainAt(d.x, d.y)].evade;
  const high = terrainAt(a.x, a.y) === 'H' ? 10 : 0;
  const hit = clamp(a.hit + high - evade, 25, 98);
  const dmg = dmgOverride ?? a.dmg;
  const counter = (!d.dead && canHit(d, a)) ? { dmg: Math.round(d.dmg * 0.7), hit: clamp(d.hit + (terrainAt(d.x, d.y) === 'H' ? 10 : 0) - TERRAIN[terrainAt(a.x, a.y)].evade, 25, 98) } : null;
  return { hit, dmg, crit: a.crit, counter, evade };
}

function floater(x, y, s, color = '#fff', size = 22) {
  G.floaters.push({ x, y, s, color, size, t0: clock(), ttl: SHOT ? 999999 : 1300 });
}
function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, v = speed * (0.3 + rnd() * 0.9);
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, color, r: 2 + rnd() * 3.5, t0: clock(), ttl: SHOT ? 999999 : 650 + rnd() * 400 });
  }
}

async function animateMove(u, path) {
  for (let i = 1; i < path.length; i++) {
    const from = { x: u.px, y: u.py }, to = centre(path[i].x, path[i].y);
    const t0 = performance.now(), dur = 135;
    u.walk = 0.01;
    await new Promise(res => {
      let done = false;
      const finish = () => { if (!done) { done = true; u.px = to.x; u.py = to.y; res(); } };
      setTimeout(finish, dur + 300); // fallback if rAF stalls (hidden tab)
      const step = () => {
        if (done) return;
        const k = clamp((performance.now() - t0) / dur, 0, 1);
        u.px = from.x + (to.x - from.x) * k; u.py = from.y + (to.y - from.y) * k; u.walk = k + i;
        if (k < 1) requestAnimationFrame(step); else finish();
      }; step();
    });
    u.x = path[i].x; u.y = path[i].y;
    if (i % 2 === 0) sfx.step();
  }
  u.walk = 0; const p = centre(u.x, u.y); u.px = p.x; u.py = p.y;
}

function applyDamage(target, amount, source, label = '') {
  if (target.dead) return 0;
  let dealt = amount;
  if (target.status.shield > 0) {
    const absorbed = Math.min(target.status.shield, dealt);
    target.status.shield -= absorbed; dealt -= absorbed;
    if (absorbed) floater(target.px, target.py - 74, `⛨-${absorbed}`, '#9fd8ff', 17);
  }
  target.hp -= dealt; target.flash = clock() + 180;
  floater(target.px, target.py - 56, label || `-${dealt}`, target.team === 'player' ? '#ff9a8a' : '#ffd166', label.includes('CRIT') ? 30 : 23);
  burst(target.px, target.py - 30, target.team === 'player' ? '#ff8a70' : '#ffc46b', 14);
  if (source && source.team === 'player') G.totals.damage += dealt;
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0; target.dead = true;
    if (target.team === 'enemy') G.totals.kills++;
    floater(target.px, target.py - 92, 'DOWN!', '#ffdf9e', 24);
    burst(target.px, target.py - 28, '#ffe2a8', 30, 190);
    logMsg(`${target.name} is down!`); sfx.death();
  }
  return dealt;
}

async function strike(a, d, opts = {}) {
  const dmgBase = opts.dmg ?? a.dmg;
  const fc = forecast(a, d, dmgBase);
  const ranged = dist(a, d) > 1 || ['bow', 'archer', 'mage', 'cultist', 'healer', 'acolyte', 'warden'].includes(a.kind);
  if (ranged) {
    const kind = (a.kind === 'bow' || a.kind === 'archer') ? 'arrow' : 'ember';
    if (kind === 'arrow') sfx.bow(); else sfx.fire();
    G.projectiles.push({ x0: a.px + 14, y0: a.py - 42, x1: d.px, y1: d.py - 34, t0: clock(), dur: 300, kind });
    await sleep(310);
  } else {
    sfx.swing();
    a.lungeX = Math.sign(d.x - a.x) * 18; a.lungeY = Math.sign(d.y - a.y) * 12;
    G.slashes.push({ x: d.px, y: d.py - 34, angle: Math.atan2(d.y - a.y, d.x - a.x), t0: clock() });
    await sleep(170); a.lungeX = 0; a.lungeY = 0;
  }
  const roll = rnd() * 100;
  if (roll > fc.hit && !opts.sure) {
    floater(d.px, d.py - 60, 'MISS', '#cfd8ff', 20); sfx.miss();
    logMsg(`${a.name} misses ${d.name} (${fc.hit}% hit).`);
    return false;
  }
  const crit = rnd() * 100 < a.crit && !opts.noCrit;
  const dmg = Math.max(1, Math.round((dmgBase + ri(-2, 2)) * (crit ? 1.6 : 1)));
  if (crit) { sfx.crit(); G.shake = 7; } else sfx.hit();
  applyDamage(d, dmg, a, crit ? `CRIT -${dmg}` : '');
  logMsg(`${a.name} hits ${d.name} for ${dmg}${crit ? ' (crit!)' : ''}.`);
  if (opts.burn && !d.dead) { d.status.burn = 2; floater(d.px + 22, d.py - 78, '🔥 burn', '#ff9a5c', 16); }
  if (opts.poison && !d.dead) { d.status.poison = 3; floater(d.px + 22, d.py - 78, '☠ poison', '#a8e063', 16); }
  if (opts.stun && !d.dead && rnd() < 0.6) { d.status.stun = 1; floater(d.px, d.py - 96, '★ stunned', '#ffe98a', 17); }
  await sleep(240);
  // Counterattack: basic attacks only, defender must reach the attacker.
  if (!opts.noCounter && !d.dead && !a.dead && canHit(d, a)) {
    logMsg(`${d.name} counterattacks!`);
    await strike(d, a, { dmg: Math.round(d.dmg * 0.7), noCounter: true, noCrit: true });
  }
  return true;
}

function setCooldown(u) { u.cdLeft = Math.max(1, u.ability.cd - (u.team === 'player' ? G.mods.cdReduce : 0)); }
function finishAction(u) {
  u.acted = true; u.moved = false;
  if (G.selected === u) { G.selected = null; G.mode = 'idle'; G.moveRange = new Map(); }
  G.startPos = null;
  checkEnd();
}
function foesOf(u) { return alive(u.team === 'player' ? 'enemy' : 'player'); }
function alliesOf(u) { return alive(u.team); }

async function useAbility(u, targetTile, targetUnit) {
  const ab = u.ability; G.busy = true; G.mode = 'idle';
  logMsg(`${u.name} uses ${ab.name}!`);
  if (ab.kind === 'aoeSelf') {
    sfx.swing(); G.shake = 5;
    burst(u.px, u.py - 30, '#ffd98f', 34, 220);
    G.slashes.push({ x: u.px, y: u.py - 32, angle: 0, ring: true, t0: clock() });
    await sleep(260);
    for (const f of foesOf(u).filter(f => dist(u, f) === 1)) await strike(u, f, { dmg: ab.dmg, noCounter: true, sure: true, stun: u.kind === 'blade' });
  } else if (ab.kind === 'aoeTile') {
    sfx.fire();
    G.projectiles.push({ x0: u.px + 14, y0: u.py - 46, x1: centre(targetTile.x, targetTile.y).x, y1: centre(targetTile.y, targetTile.y).y - 10, t0: clock(), dur: 340, kind: u.kind === 'bow' || u.kind === 'archer' ? 'volley' : 'ember' });
    await sleep(360); G.shake = 6;
    for (let dx = -ab.radius; dx <= ab.radius; dx++) for (let dy = -ab.radius; dy <= ab.radius; dy++) {
      const p = centre(targetTile.x + dx, targetTile.y + dy);
      burst(p.x, p.y - 16, ab.burn ? '#ff8a4c' : '#ffe2a8', 12, 150);
    }
    await sleep(160);
    for (const f of foesOf(u).filter(f => Math.abs(f.x - targetTile.x) <= ab.radius && Math.abs(f.y - targetTile.y) <= ab.radius))
      await strike(u, f, { dmg: ab.dmg, noCounter: true, sure: true, burn: !!ab.burn });
  } else if (ab.kind === 'heal') {
    sfx.heal();
    const t = targetUnit || u;
    burst(t.px, t.py - 36, '#b8ffc8', 26, 90);
    const healed = Math.min(ab.heal, t.maxHp - t.hp);
    t.hp += healed; t.status.shield += 6;
    if (u.team === 'player') G.totals.healed += healed;
    floater(t.px, t.py - 66, `+${healed} ♥`, '#8affa8', 24);
    logMsg(`${u.name} mends ${t.name} for ${healed} (+shield).`);
    await sleep(420);
  } else if (ab.kind === 'dashStrike') {
    const t = targetUnit;
    // Land on a free tile beside the target, closest to the attacker.
    const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy }))
      .filter(p => p.x >= 0 && p.y >= 0 && p.x < W && p.y < H && TERRAIN[terrainAt(p.x, p.y)].cost < 50 && !unitAt(p.x, p.y))
      .sort((a, b) => dist(u, a) - dist(u, b));
    burst(u.px, u.py - 30, '#b79aff', 22, 120); sfx.swing();
    await sleep(200);
    if (spots.length) { u.x = spots[0].x; u.y = spots[0].y; const p = centre(u.x, u.y); u.px = p.x; u.py = p.y; }
    burst(u.px, u.py - 30, '#b79aff', 22, 120);
    await strike(u, t, { dmg: ab.dmg, poison: u.kind === 'rogue' });
  }
  setCooldown(u); G.busy = false; finishAction(u);
}

async function basicAttack(u, target) {
  G.busy = true;
  await strike(u, target, {});
  G.busy = false; finishAction(u);
}

function startMission(idx) {
  const m = MISSIONS[idx];
  G.mission = idx; G.map = m.map; G.turn = 1; G.phase = 'player'; G.capture = 0;
  G.selected = null; G.inspected = null; G.mode = 'idle'; G.moveRange = new Map();
  G.floaters = []; G.particles = []; G.projectiles = []; G.slashes = []; G.log = [];
  G.units = SQUAD.map((s, i) => makeUnit(s.name, s.kind, 'player', m.squadAt[i][0], m.squadAt[i][1], s.color));
  const foeColors = { brute: '#96603a', archer: '#5e7a46', cultist: '#b04a34', wolf: '#5a5f78', acolyte: '#7a6496', warden: '#4a3a5e' };
  for (const [kind, name, x, y] of m.foes) G.units.push(makeUnit(name, kind, 'enemy', x, y, foeColors[kind] || '#7a4450'));
  G.screen = 'battle'; G.help = false; G.busy = false;
  banner(m.title, m.objective);
  logMsg(m.intro); logMsg('Select a lantern-bearer to move.');
  sfx.turn();
}
function newCampaign() {
  G.mods = { hp: 0, dmg: 0, move: 0, cdReduce: 0, shieldStart: 0, hit: 0, crit: 0 };
  G.totals = { kills: 0, turns: 0, damage: 0, healed: 0 };
  rngState = (parseInt(params.get('seed') || String(Date.now() % 100000), 10) || 7) >>> 0;
  startMission(0);
}
function rating() {
  const score = G.totals.kills * 120 + G.totals.damage * 2 + G.totals.healed * 3 - G.totals.turns * 25 + alive('player').length * 150;
  return { score: Math.max(0, score), grade: score > 2600 ? 'S' : score > 2100 ? 'A' : score > 1600 ? 'B' : 'C' };
}
function checkEnd() {
  if (G.screen !== 'battle') return;
  const m = MISSIONS[G.mission];
  if (!alive('player').length) { G.screen = 'defeat'; sfx.defeat(); return; }
  const won = m.kind === 'boss' ? !G.units.some(u => u.boss && !u.dead)
    : m.kind === 'capture' ? (G.capture >= 2 || !alive('enemy').length)
    : !alive('enemy').length;
  if (!won) return;
  G.totals.turns += G.turn;
  if (G.mission >= MISSIONS.length - 1) { G.screen = 'victory'; sfx.victory(); }
  else {
    const pool = [...BOONS].sort(() => rnd() - 0.5);
    G.boonChoices = pool.slice(0, 3); G.screen = 'boon'; sfx.boon();
  }
}
function applyBoon(b) {
  if (b.id === 'vitality') G.mods.hp += 6;
  else if (b.id === 'edge') G.mods.dmg += 2;
  else if (b.id === 'wind') G.mods.move += 1;
  else if (b.id === 'focus') G.mods.cdReduce += 1;
  else if (b.id === 'aegis') G.mods.shieldStart += 10;
  else if (b.id === 'luck') { G.mods.hit += 10; G.mods.crit += 8; }
  logMsg(`Boon chosen: ${b.name}`);
  startMission(G.mission + 1);
}

function tickStatuses(team) {
  for (const u of alive(team)) {
    if (u.status.burn > 0) { u.status.burn--; applyDamage(u, 3, null, '🔥 -3'); logMsg(`${u.name} burns for 3.`); }
    if (!u.dead && u.status.poison > 0) { u.status.poison--; applyDamage(u, 2, null, '☠ -2'); logMsg(`${u.name} suffers poison.`); }
  }
}
async function endPlayerTurn() {
  if (G.busy || G.phase !== 'player' || G.screen !== 'battle') return;
  G.selected = null; G.mode = 'idle'; G.moveRange = new Map();
  const m = MISSIONS[G.mission];
  if (m.kind === 'capture') {
    const shrine = findShrine();
    if (shrine && alive('player').some(u => u.x === shrine.x && u.y === shrine.y)) {
      G.capture++; banner('Shrine held!', `Capture ${G.capture} / 2 — hold one more turn`, '#ffe98a'); sfx.boon();
      logMsg(`The shrine lantern flares. Capture ${G.capture}/2.`);
      await sleep(900);
      checkEnd(); if (G.screen !== 'battle') return;
    }
  }
  G.phase = 'enemy'; G.busy = true;
  banner('Enemy Phase', 'The Ashbound move…', '#ff9a8a'); sfx.enemyTurn();
  await sleep(950);
  tickStatuses('enemy');
  for (const u of alive('enemy')) { u.acted = false; u.moved = false; if (u.cdLeft > 0) u.cdLeft--; }
  for (const u of [...alive('enemy')]) {
    if (G.screen !== 'battle') break;
    if (u.dead) continue;
    if (u.status.stun > 0) { u.status.stun = 0; floater(u.px, u.py - 70, '★ stunned', '#ffe98a', 18); logMsg(`${u.name} is stunned and loses the turn.`); await sleep(500); continue; }
    await enemyAct(u);
    checkEnd();
    await sleep(180);
  }
  if (G.screen !== 'battle') { G.busy = false; return; }
  G.turn++; G.phase = 'player'; G.busy = false;
  tickStatuses('player');
  for (const u of alive('player')) { u.acted = false; u.moved = false; if (u.cdLeft > 0) u.cdLeft--; }
  banner('Player Phase', `Turn ${G.turn} — ${m.objective}`);
  sfx.turn(); checkEnd();
}
function findShrine() {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (G.map[y][x] === 'S') return { x, y };
  return null;
}

// ---- Enemy AI: score every reachable tile × action, take the best. ----
async function enemyAct(u) {
  const range = reachable(u);
  const players = alive('player'); if (!players.length) return;
  let best = null;
  const consider = (score, tilePos, action) => { if (!best || score > best.score) best = { score, tile: tilePos, action }; };
  for (const node of range.values()) {
    const cover = TERRAIN[terrainAt(node.x, node.y)].evade / 5;
    for (const p of players) {
      if (canHitFrom(u, node.x, node.y, p)) {
        const evade = TERRAIN[terrainAt(p.x, p.y)].evade;
        const hit = clamp(u.hit + (terrainAt(node.x, node.y) === 'H' ? 10 : 0) - evade, 25, 98) / 100;
        let score = hit * u.dmg + (u.dmg >= p.hp ? 45 : 0) + (1 - p.hp / p.maxHp) * 20 + cover - node.cost * 0.4;
        if (p.kind === 'healer' || p.kind === 'mage') score += 6; // hunt the fragile lanterns
        consider(score, node, { type: 'attack', target: p });
      }
    }
    if (u.cdLeft === 0) {
      const ab = u.ability;
      if (ab.kind === 'heal') {
        for (const ally of alliesOf(u)) {
          const d = Math.abs(node.x - ally.x) + Math.abs(node.y - ally.y);
          if (d <= ab.range && ally.hp < ally.maxHp - 6)
            consider(Math.min(ab.heal, ally.maxHp - ally.hp) * 1.4 + cover, node, { type: 'ability', target: ally });
        }
      } else if (ab.kind === 'aoeSelf') {
        const n = players.filter(p => Math.abs(p.x - node.x) + Math.abs(p.y - node.y) === 1).length;
        if (n) consider(n * ab.dmg + cover, node, { type: 'ability' });
      } else if (ab.kind === 'aoeTile') {
        for (const p of players) {
          const d = Math.abs(node.x - p.x) + Math.abs(node.y - p.y);
          if (d >= 1 && d <= ab.range) {
            const hits = players.filter(q => Math.abs(q.x - p.x) <= ab.radius && Math.abs(q.y - p.y) <= ab.radius).length;
            consider(hits * ab.dmg * 1.15 + cover, node, { type: 'ability', tile: { x: p.x, y: p.y } });
          }
        }
      } else if (ab.kind === 'dashStrike') {
        for (const p of players) {
          const d = Math.abs(node.x - p.x) + Math.abs(node.y - p.y);
          if (d <= ab.range && d > 1) consider(ab.dmg + (ab.dmg >= p.hp ? 45 : 0) + (1 - p.hp / p.maxHp) * 18, node, { type: 'ability', target: p });
        }
      }
    }
  }
  if (!best) {
    // Advance: toward the nearest player (or the shrine on capture maps), favouring cover.
    const shrine = MISSIONS[G.mission].kind === 'capture' ? findShrine() : null;
    let bestNode = null, bestScore = -1e9;
    for (const node of range.values()) {
      const near = Math.min(...players.map(p => Math.abs(p.x - node.x) + Math.abs(p.y - node.y)));
      let score = -near * 6 + TERRAIN[terrainAt(node.x, node.y)].evade / 4 - node.cost * 0.2;
      if (shrine && u.kind === 'brute') score -= (Math.abs(shrine.x - node.x) + Math.abs(shrine.y - node.y)) * 3;
      if (score > bestScore) { bestScore = score; bestNode = node; }
    }
    if (bestNode && (bestNode.x !== u.x || bestNode.y !== u.y)) await animateMove(u, pathTo(range, bestNode.x, bestNode.y));
    return;
  }
  if (best.tile.x !== u.x || best.tile.y !== u.y) await animateMove(u, pathTo(range, best.tile.x, best.tile.y));
  await sleep(140);
  if (best.action.type === 'attack' && !best.action.target.dead) await strike(u, best.action.target, {});
  else if (best.action.type === 'ability') {
    const keepBusy = G.busy;
    await useAbility(u, best.action.tile || { x: u.x, y: u.y }, best.action.target);
    G.busy = keepBusy;
  }
  u.acted = true;
}

// ---- Input ----
function select(u) {
  G.selected = u; G.inspected = null; G.mode = 'idle';
  G.moveRange = u.moved ? new Map() : reachable(u);
  G.hint = `${u.name}: blue tiles = move · click a red-ringed foe to attack · 1 = ${u.ability.name}`;
  sfx.select();
}
function deselect() { G.selected = null; G.mode = 'idle'; G.moveRange = new Map(); G.hint = ''; }
async function clickTile(x, y) {
  if (G.screen !== 'battle' || G.busy || G.phase !== 'player' || G.help) return;
  const clicked = unitAt(x, y), sel = G.selected;
  if (G.mode === 'ability' && sel) {
    const ab = sel.ability;
    if (ab.kind === 'aoeTile' && dist(sel, { x, y }) >= 1 && dist(sel, { x, y }) <= ab.range) { await useAbility(sel, { x, y }, clicked); return; }
    if (ab.kind === 'heal' && clicked && clicked.team === 'player' && dist(sel, clicked) <= ab.range) { await useAbility(sel, { x, y }, clicked); return; }
    if (ab.kind === 'dashStrike' && clicked && clicked.team === 'enemy' && dist(sel, clicked) <= ab.range) { await useAbility(sel, { x, y }, clicked); return; }
    G.mode = 'idle'; G.hint = 'Ability cancelled.'; return;
  }
  if (sel && !sel.acted) {
    if (clicked && clicked.team === 'enemy' && canHit(sel, clicked)) { await basicAttack(sel, clicked); return; }
    if (!sel.moved && G.moveRange.has(key(x, y)) && !(x === sel.x && y === sel.y)) {
      G.busy = true; G.startPos = { x: sel.x, y: sel.y };
      await animateMove(sel, pathTo(G.moveRange, x, y));
      sel.moved = true; G.busy = false; G.moveRange = new Map();
      G.hint = `${sel.name} moved — attack, use ${sel.ability.name} (1), Wait (2), or Undo (Esc).`;
      return;
    }
    if (sel.moved) { G.hint = 'Finish this unit first: attack, ability, Wait, or Undo.'; return; }
  }
  if (clicked && clicked.team === 'player' && !clicked.acted) { select(clicked); return; }
  if (clicked) { G.inspected = clicked; deselect(); G.inspected = clicked; return; }
  deselect(); G.inspected = null;
}
function abilityButton() {
  const u = G.selected;
  if (!u || u.acted || G.busy || G.phase !== 'player') return;
  if (u.cdLeft > 0) { G.hint = `${u.ability.name} recharging — ${u.cdLeft} turn(s) left.`; return; }
  if (u.ability.kind === 'aoeSelf') { useAbility(u, { x: u.x, y: u.y }, null); return; }
  G.mode = G.mode === 'ability' ? 'idle' : 'ability';
  G.hint = G.mode === 'ability' ? `Choose a target for ${u.ability.name} (range ${u.ability.range}). Esc cancels.` : '';
  sfx.click();
}
function waitButton() { if (G.selected && !G.busy) { logMsg(`${G.selected.name} waits.`); sfx.click(); finishAction(G.selected); } }
function undoButton() {
  const u = G.selected;
  if (!u || !u.moved || !G.startPos || G.busy) return;
  u.x = G.startPos.x; u.y = G.startPos.y; const p = centre(u.x, u.y); u.px = p.x; u.py = p.y;
  u.moved = false; G.startPos = null; select(u); G.hint = 'Move undone.';
}

function getButtons() {
  const B = [];
  const add = (x, y, w, h, label, fn, opts = {}) => B.push({ x, y, w, h, label, fn, ...opts });
  if (G.help) { add(540, 656, 200, 46, 'Close  (H)', () => { G.help = false; }); return B; }
  if (G.screen === 'title') {
    add(470, 560, 340, 58, '▶  Begin the Campaign', () => newCampaign(), { big: true });
    add(470, 632, 340, 46, 'How to Play', () => { G.help = true; });
  } else if (G.screen === 'battle') {
    const u = G.selected, px = 836;
    add(px, 470, 196, 44, u ? `✦ ${u.ability.name}${u.cdLeft ? ` (${u.cdLeft})` : ''}  [1]` : '✦ Ability  [1]', abilityButton, { disabled: !u || u.cdLeft > 0 });
    add(px + 204, 470, 196, 44, '◷ Wait  [2]', waitButton, { disabled: !u });
    add(px, 522, 196, 40, '↩ Undo Move', undoButton, { disabled: !u || !u.moved });
    add(px + 204, 522, 196, 40, G.phase === 'player' ? 'End Turn  [E] ▸' : 'Enemy moving…', () => endPlayerTurn(), { disabled: G.phase !== 'player' || G.busy, accent: true });
    add(px, 570, 128, 36, '? Help [H]', () => { G.help = true; });
    add(px + 136, 570, 128, 36, isMuted() ? '♪ Sound Off' : '♪ Sound On', () => toggleMute());
    add(px + 272, 570, 128, 36, '⟲ Restart', () => startMission(G.mission));
  } else if (G.screen === 'boon') {
    G.boonChoices.forEach((b, i) => add(190 + i * 310, 330, 280, 240, '', () => applyBoon(b), { card: b, hot: String(i + 1) }));
  } else if (G.screen === 'victory') {
    add(470, 660, 340, 54, '▶  Play Again', () => newCampaign(), { big: true });
  } else if (G.screen === 'defeat') {
    add(380, 600, 250, 52, '⟲ Retry Mission', () => startMission(G.mission), { big: true });
    add(650, 600, 250, 52, 'Restart Campaign', () => newCampaign());
  }
  return B;
}
function canvasPos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * 1280 / r.width, y: (e.clientY - r.top) * 800 / r.height };
}
cv.addEventListener('mousemove', e => {
  G.mouse = canvasPos(e);
  const x = Math.floor((G.mouse.x - OX) / TS), y = Math.floor((G.mouse.y - OY) / TS);
  G.hover = (x >= 0 && y >= 0 && x < W && y < H && G.mouse.x >= OX && G.mouse.y >= OY) ? { x, y } : null;
});
cv.addEventListener('click', e => {
  const p = canvasPos(e);
  for (const b of getButtons()) {
    if (!b.disabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { sfx.click(); b.fn(); return; }
  }
  if (G.screen === 'battle' && G.hover) clickTile(G.hover.x, G.hover.y);
});
cv.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (G.mode === 'ability') { G.mode = 'idle'; G.hint = 'Ability cancelled.'; }
  else if (G.selected && G.selected.moved) undoButton();
  else deselect();
});
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'tab') {
    e.preventDefault();
    if (G.screen !== 'battle' || G.busy || G.phase !== 'player') return;
    const ready = alive('player').filter(u => !u.acted && !(G.selected && G.selected.moved && u !== G.selected));
    if (!ready.length) return;
    const i = ready.indexOf(G.selected);
    select(ready[(i + 1) % ready.length]);
  } else if (k === 'escape') {
    if (G.help) G.help = false;
    else if (G.mode === 'ability') { G.mode = 'idle'; G.hint = 'Ability cancelled.'; }
    else if (G.selected && G.selected.moved) undoButton();
    else deselect();
  } else if (k === 'e') endPlayerTurn();
  else if (k === '1') { if (G.screen === 'boon' && G.boonChoices[0]) applyBoon(G.boonChoices[0]); else abilityButton(); }
  else if (k === '2') { if (G.screen === 'boon' && G.boonChoices[1]) applyBoon(G.boonChoices[1]); else waitButton(); }
  else if (k === '3' && G.screen === 'boon' && G.boonChoices[2]) applyBoon(G.boonChoices[2]);
  else if (k === 'h') G.help = !G.help;
  else if (k === 'm') toggleMute();
  else if (k === 'enter') {
    if (G.screen === 'title') newCampaign();
    else if (G.cursor) clickTile(G.cursor.x, G.cursor.y);
  } else if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
    e.preventDefault();
    if (!G.cursor) G.cursor = G.selected ? { x: G.selected.x, y: G.selected.y } : { x: 5, y: 4 };
    if (k === 'arrowup' || k === 'w') G.cursor.y = clamp(G.cursor.y - 1, 0, H - 1);
    if (k === 'arrowdown' || k === 's') G.cursor.y = clamp(G.cursor.y + 1, 0, H - 1);
    if (k === 'arrowleft' || k === 'a') G.cursor.x = clamp(G.cursor.x - 1, 0, W - 1);
    if (k === 'arrowright' || k === 'd') G.cursor.x = clamp(G.cursor.x + 1, 0, W - 1);
    G.hover = { ...G.cursor };
  }
});

// ---- Rendering ----
function drawButtons(t) {
  for (const b of getButtons()) {
    const hover = G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h;
    if (b.card) {
      panel(ctx, b.x, b.y, b.w, b.h, hover ? 'rgba(64,48,30,0.96)' : 'rgba(28,24,46,0.94)', hover ? '#ffd98f' : '#8a6d3b');
      text(ctx, b.card.icon, b.x + b.w / 2, b.y + 58, 54, '#ffd98f', 'center');
      text(ctx, b.card.name, b.x + b.w / 2, b.y + 122, 23, '#f4ead2', 'center', '700');
      wrap(b.card.desc, b.x + b.w / 2, b.y + 158, b.w - 44, 17, '#d8cdb2', 'center');
      text(ctx, `press ${b.hot}`, b.x + b.w / 2, b.y + b.h - 26, 14, '#a99f83', 'center');
      continue;
    }
    const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    if (b.disabled) { grad.addColorStop(0, '#3a3750'); grad.addColorStop(1, '#2c2a40'); }
    else if (b.accent || b.big) { grad.addColorStop(0, hover ? '#e8a34c' : '#c97e35'); grad.addColorStop(1, hover ? '#c97e35' : '#a86428'); }
    else { grad.addColorStop(0, hover ? '#4c4668' : '#3d3956'); grad.addColorStop(1, '#2e2b44'); }
    rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = b.disabled ? '#55506e' : '#c9a86a'; ctx.lineWidth = hover && !b.disabled ? 2.5 : 1.5; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.big ? 23 : 16, b.disabled ? '#8d88a3' : '#fff3da', 'center', '700');
  }
}
function wrap(s, x, y, maxW, size, color, align = 'left', lh = size + 5) {
  ctx.font = `600 ${size}px Georgia,serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) { text(ctx, line, x, yy, size, color, align); line = w; yy += lh; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color, align);
  return yy;
}

function drawBoard(t) {
  // island slab under the board
  ctx.fillStyle = 'rgba(16,12,30,0.55)';
  ctx.beginPath(); ctx.moveTo(OX - 14, OY + BH + 8); ctx.lineTo(OX + BW + 14, OY + BH + 8);
  ctx.lineTo(OX + BW - 90, OY + BH + 58); ctx.lineTo(OX + 130, OY + BH + 66); ctx.closePath(); ctx.fill();
  ctx.save();
  if (G.shake > 0) { ctx.translate((rnd() - 0.5) * G.shake, (rnd() - 0.5) * G.shake); G.shake *= 0.86; if (G.shake < 0.3) G.shake = 0; }
  rr(ctx, OX - 8, OY - 8, BW + 16, BH + 16, 14);
  ctx.fillStyle = '#241e3a'; ctx.fill(); ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 3; ctx.stroke();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) tile(ctx, OX + x * TS, OY + y * TS, TS, G.map[y][x], x, y, t);

  const sel = G.selected;
  if (sel && G.phase === 'player') {
    // attack-range tiles from current position (red hatch outline)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.abs(x - sel.x) + Math.abs(y - sel.y);
      if (d >= sel.minR && d <= rangeOf(sel)) {
        ctx.fillStyle = 'rgba(230,70,55,0.13)'; ctx.fillRect(OX + x * TS + 2, OY + y * TS + 2, TS - 4, TS - 4);
        ctx.strokeStyle = 'rgba(255,110,90,0.4)'; ctx.lineWidth = 1.5; ctx.strokeRect(OX + x * TS + 3, OY + y * TS + 3, TS - 6, TS - 6);
      }
    }
    // movement range
    for (const node of G.moveRange.values()) {
      if (node.x === sel.x && node.y === sel.y) continue;
      ctx.fillStyle = 'rgba(70,150,255,0.34)'; ctx.fillRect(OX + node.x * TS + 2, OY + node.y * TS + 2, TS - 4, TS - 4);
      ctx.fillStyle = 'rgba(190,225,255,0.9)';
      ctx.beginPath(); ctx.arc(OX + node.x * TS + TS / 2, OY + node.y * TS + TS / 2, 4, 0, 7); ctx.fill();
    }
    // attack-range outlines redrawn above the movement wash so both read clearly
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = Math.abs(x - sel.x) + Math.abs(y - sel.y);
      if (d >= sel.minR && d <= rangeOf(sel)) {
        ctx.strokeStyle = 'rgba(255,92,70,0.75)'; ctx.lineWidth = 2.5;
        ctx.strokeRect(OX + x * TS + 4, OY + y * TS + 4, TS - 8, TS - 8);
      }
    }
    // path preview to hovered reachable tile
    if (G.hover && G.moveRange.has(key(G.hover.x, G.hover.y))) {
      const path = pathTo(G.moveRange, G.hover.x, G.hover.y);
      ctx.strokeStyle = '#ffe98a'; ctx.lineWidth = 4; ctx.setLineDash([8, 6]); ctx.lineCap = 'round';
      ctx.beginPath();
      path.forEach((p, i) => { const c = centre(p.x, p.y); i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    // ability targeting area
    if (G.mode === 'ability') {
      const ab = sel.ability;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const d = Math.abs(x - sel.x) + Math.abs(y - sel.y);
        if (d >= 1 && d <= (ab.range || 1)) {
          ctx.fillStyle = 'rgba(255,170,60,0.20)'; ctx.fillRect(OX + x * TS + 2, OY + y * TS + 2, TS - 4, TS - 4);
        }
      }
      if (G.hover && ab.kind === 'aoeTile') {
        for (let dx = -ab.radius; dx <= ab.radius; dx++) for (let dy = -ab.radius; dy <= ab.radius; dy++) {
          const x = G.hover.x + dx, y = G.hover.y + dy;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          ctx.fillStyle = 'rgba(255,90,40,0.45)'; ctx.fillRect(OX + x * TS + 2, OY + y * TS + 2, TS - 4, TS - 4);
          ctx.strokeStyle = '#ffb060'; ctx.lineWidth = 2; ctx.strokeRect(OX + x * TS + 3, OY + y * TS + 3, TS - 6, TS - 6);
        }
      }
    }
    // foes in basic-attack range get a pulsing red ring
    for (const f of alive('enemy')) if (canHit(sel, f)) {
      ctx.strokeStyle = `rgba(255,80,60,${0.65 + 0.35 * Math.sin(t * 0.008)})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.px, f.py - 22, 30, 0, 7); ctx.stroke();
    }
  }
  if (G.hover) {
    ctx.strokeStyle = '#fff3da'; ctx.lineWidth = 2.5;
    ctx.strokeRect(OX + G.hover.x * TS + 2, OY + G.hover.y * TS + 2, TS - 4, TS - 4);
  }
  if (G.cursor && G.screen === 'battle') {
    ctx.strokeStyle = 'rgba(255,233,138,0.8)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.strokeRect(OX + G.cursor.x * TS + 6, OY + G.cursor.y * TS + 6, TS - 12, TS - 12); ctx.setLineDash([]);
  }
  // units, back to front
  const sorted = [...G.units].sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    if (u.dead && u.alpha <= 0) continue;
    if (u.dead) u.alpha = Math.max(0, u.alpha - 0.02);
    const bob = u.dead ? 0 : Math.sin(t * 0.003 + u.x * 1.3 + u.y) * 1.6;
    ctx.save(); ctx.globalAlpha = u.alpha;
    if (sel === u) {
      ctx.strokeStyle = '#ffe98a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(u.px, u.py + 2, 26 + Math.sin(t * 0.006) * 2, 10, 0, 0, 7); ctx.stroke();
    }
    drawUnit(ctx, u.px + u.lungeX, u.py + 14 + u.lungeY, u, {
      t, bob, walk: u.walk, flash: clock() < u.flash ? 1 : 0,
      grey: u.team === 'player' && u.acted && G.phase === 'player',
    });
    ctx.restore();
    if (!u.dead) {
      // HP bar + team pip
      const bw = u.boss ? 56 : 44, bx = u.px - bw / 2, by = u.py - (u.boss ? 78 : 66);
      ctx.fillStyle = 'rgba(12,10,24,0.75)'; rr(ctx, bx - 1, by - 1, bw + 2, 9, 4); ctx.fill();
      const frac = u.hp / u.maxHp;
      ctx.fillStyle = u.team === 'player' ? (frac > 0.35 ? '#5ec96e' : '#e8b64c') : (frac > 0.35 ? '#e0644c' : '#ff9a5c');
      if (frac > 0) { rr(ctx, bx, by, bw * frac, 7, 3); ctx.fill(); }
      if (u.status.shield > 0) { ctx.fillStyle = '#9fd8ff'; rr(ctx, bx, by - 5, Math.min(bw, u.status.shield * 3), 4, 2); ctx.fill(); }
      text(ctx, `${u.hp}`, u.px, by + 16, 12, '#fff3da', 'center', '700', 'Verdana,sans-serif');
      const icons = (u.status.burn ? '🔥' : '') + (u.status.poison ? '☠' : '') + (u.status.stun ? '★' : '');
      if (icons) text(ctx, icons, u.px + bw / 2 + 8, by + 4, 14, '#ffd166', 'left');
      if (u.boss || sel === u || (G.hover && G.hover.x === u.x && G.hover.y === u.y))
        text(ctx, u.name, u.px, by - 12, u.boss ? 16 : 14, u.team === 'player' ? '#bfe0ff' : '#ffb0a0', 'center', '700');
    }
  }
  // projectiles, slashes, particles, floaters
  for (const p of G.projectiles) {
    const k = clamp((clock() - p.t0) / p.dur, 0, 1);
    const x = p.x0 + (p.x1 - p.x0) * k, y = p.y0 + (p.y1 - p.y0) * k - Math.sin(k * Math.PI) * 46;
    if (p.kind === 'arrow' || p.kind === 'volley') {
      const ang = Math.atan2(p.y1 - p.y0 - Math.cos(k * Math.PI) * 46 * Math.PI / 3, p.x1 - p.x0);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#e8d8b0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(13, 0); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(6, -4); ctx.lineTo(6, 4); ctx.fill();
      ctx.restore();
      if (p.kind === 'volley') for (let i = 1; i < 5; i++) {
        ctx.strokeStyle = 'rgba(232,216,176,0.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - i * 16, y - i * 12); ctx.lineTo(x - i * 16 + 16, y - i * 12 + 8); ctx.stroke();
      }
    } else {
      const g = ctx.createRadialGradient(x, y, 1, x, y, 20);
      g.addColorStop(0, '#fff0c0'); g.addColorStop(0.4, '#ff9a4c'); g.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 20, 0, 7); ctx.fill();
      burstTrail(x, y);
    }
  }
  G.projectiles = G.projectiles.filter(p => clock() - p.t0 < p.dur + 60);
  for (const s of G.slashes) {
    const k = clamp((clock() - s.t0) / 320, 0, 1);
    ctx.save(); ctx.translate(s.x, s.y); ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = '#fff3da'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    if (s.ring) { ctx.beginPath(); ctx.arc(0, 0, 18 + k * 52, 0, 7); ctx.stroke(); }
    else { ctx.rotate(s.angle); ctx.beginPath(); ctx.arc(0, 0, 30, -1.1 + k * 1.6, -0.2 + k * 1.6); ctx.stroke(); }
    ctx.restore();
  }
  G.slashes = G.slashes.filter(s => clock() - s.t0 < 340);
  for (const p of G.particles) {
    const age = (clock() - p.t0) / 1000, life = p.ttl / 1000;
    const a = clamp(1 - age / life, 0, 1); if (a <= 0) continue;
    ctx.globalAlpha = a; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x + p.vx * age, p.y + p.vy * age + 190 * age * age, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  G.particles = G.particles.filter(p => clock() - p.t0 < p.ttl);
  for (const f of G.floaters) {
    const age = (clock() - f.t0) / 1000;
    ctx.globalAlpha = clamp(1.25 - age, 0, 1);
    ctx.font = `800 ${f.size}px Verdana,sans-serif`; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(16,12,30,0.85)';
    const yy = f.y - age * 42;
    ctx.strokeText(f.s, f.x, yy); ctx.fillStyle = f.color; ctx.fillText(f.s, f.x, yy);
  }
  ctx.globalAlpha = 1;
  G.floaters = G.floaters.filter(f => clock() - f.t0 < f.ttl);
  ctx.restore();
}
function burstTrail(x, y) {
  if (!SHOT && rnd() < 0.7) G.particles.push({ x, y, vx: (rnd() - 0.5) * 40, vy: 30, color: '#ff9a4c', r: 2.5, t0: clock(), ttl: 380 });
}

function unitCard(u, x, y, w) {
  panel(ctx, x, y, w, 196);
  drawUnit(ctx, x + 52, y + 92, u, { scale: 1.25, t: clock() });
  text(ctx, u.name, x + 104, y + 30, 25, '#f4ead2', 'left', '700');
  text(ctx, u.label + (u.team === 'enemy' ? ' · Ashbound' : ' · Lanternbearer'), x + 104, y + 56, 15, u.team === 'player' ? '#9fd0ff' : '#ffb0a0');
  const bw = w - 128;
  ctx.fillStyle = '#2c2a44'; rr(ctx, x + 104, y + 70, bw, 14, 6); ctx.fill();
  ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#5ec96e' : '#e8b64c';
  if (u.hp > 0) { rr(ctx, x + 104, y + 70, bw * u.hp / u.maxHp, 14, 6); ctx.fill(); }
  text(ctx, `HP ${u.hp}/${u.maxHp}${u.status.shield ? `  ⛨${u.status.shield}` : ''}`, x + 104 + bw / 2, y + 78, 13, '#fff', 'center', '700', 'Verdana,sans-serif');
  const stats = [`Move ${u.move}`, `Range ${u.minR}–${rangeOf(u)}`, `Damage ${u.dmg}`, `Hit ${u.hit}%`, `Crit ${u.crit}%`];
  stats.forEach((s, i) => text(ctx, s, x + 24 + (i % 3) * 138, y + 112 + Math.floor(i / 3) * 24, 16, '#e6dcc2'));
  const st = [u.status.burn && `🔥 burn ${u.status.burn}`, u.status.poison && `☠ poison ${u.status.poison}`, u.status.stun && '★ stunned'].filter(Boolean).join('   ');
  if (st) text(ctx, st, x + w - 18, y + 112, 15, '#ffb060', 'right');
  text(ctx, `✦ ${u.ability.name}${u.cdLeft ? ` — ready in ${u.cdLeft}` : ' — ready'}`, x + 24, y + 164, 17, u.cdLeft ? '#a99f83' : '#ffd98f', 'left', '700');
  wrap(u.ability.desc, x + 24, y + 186, w - 48, 14, '#cbbf9f');
}
function drawHUD(t) {
  const m = MISSIONS[G.mission];
  panel(ctx, 16, 12, 1248, 66);
  lantern(ctx, 52, 45, 13, t, 1);
  text(ctx, 'LANTERNFALL TACTICS', 82, 36, 24, '#ffd98f', 'left', '700');
  text(ctx, m.title, 82, 62, 15, '#d8cdb2');
  text(ctx, `Turn ${G.turn}`, 640, 34, 22, '#f4ead2', 'center', '700');
  const phaseCol = G.phase === 'player' ? '#8affa8' : '#ff9a8a';
  text(ctx, G.phase === 'player' ? '● PLAYER PHASE' : '● ENEMY PHASE', 640, 62, 16, phaseCol, 'center', '700');
  text(ctx, `⚔ foes left ${alive('enemy').length}`, 742, 36, 17, '#ffb0a0', 'left', '700');
  text(ctx, `♥ squad ${alive('player').length}/5${m.kind === 'capture' ? ` · 🏮 ${G.capture}/2` : ''}`, 742, 62, 16, '#bfe0ff');
  wrap(`Objective: ${m.objective}`, 918, 32, 330, 15, '#ffe9b8', 'left', 20);
  // right panel
  const px = 820, pw = 432;
  const focus = G.selected || G.inspected || (G.hover && unitAt(G.hover.x, G.hover.y));
  if (focus) unitCard(focus, px, 96, pw);
  else {
    panel(ctx, px, 96, pw, 196);
    text(ctx, 'Your Lanternbearers', px + 24, 126, 21, '#ffd98f', 'left', '700');
    alive('player').forEach((u, i) => {
      const yy = 158 + i * 26;
      drawUnit(ctx, px + 34, yy + 10, u, { scale: 0.55, t });
      text(ctx, `${u.name} · ${u.label}`, px + 62, yy, 15, u.acted ? '#8d88a3' : '#f4ead2');
      text(ctx, `HP ${u.hp}/${u.maxHp}${u.acted ? ' · done' : ''}`, px + pw - 20, yy, 14, '#cbbf9f', 'right');
    });
  }
  // forecast / terrain box
  panel(ctx, px, 304, pw, 152, 'rgba(20,18,36,0.92)');
  const sel = G.selected;
  const hoverUnit = G.hover && unitAt(G.hover.x, G.hover.y);
  if (sel && hoverUnit && hoverUnit.team === 'enemy' && canHit(sel, hoverUnit)) {
    const fc = forecast(sel, hoverUnit);
    text(ctx, '⚔ Attack Forecast', px + 22, 330, 19, '#ffd98f', 'left', '700');
    text(ctx, `${sel.name} → ${hoverUnit.name}`, px + 22, 360, 17, '#f4ead2', 'left', '700');
    text(ctx, `Damage ${fc.dmg} (±2) · Hit ${fc.hit}% · Crit ${fc.crit}%`, px + 22, 388, 16, '#e6dcc2');
    text(ctx, fc.counter ? `Counter: ${fc.counter.dmg} dmg · ${fc.counter.hit}% hit` : 'No counterattack', px + 22, 414, 16, fc.counter ? '#ffb0a0' : '#8affa8');
    text(ctx, hoverUnit.hp <= fc.dmg ? 'A clean hit could fell them!' : `Foe HP ${hoverUnit.hp}/${hoverUnit.maxHp}`, px + 22, 438, 15, '#cbbf9f');
  } else if (G.hover) {
    const ter = TERRAIN[terrainAt(G.hover.x, G.hover.y)];
    text(ctx, ter.name, px + 22, 330, 19, '#ffd98f', 'left', '700');
    wrap(ter.desc, px + 22, 360, pw - 44, 16, '#e6dcc2');
    if (hoverUnit) text(ctx, `${hoverUnit.name} — HP ${hoverUnit.hp}/${hoverUnit.maxHp}`, px + 22, 414, 16, hoverUnit.team === 'player' ? '#bfe0ff' : '#ffb0a0', 'left', '700');
    else text(ctx, 'Tab: next unit · E: end turn · H: help', px + 22, 414, 15, '#a99f83');
  } else {
    text(ctx, 'Field Notes', px + 22, 330, 19, '#ffd98f', 'left', '700');
    wrap('Forest and ruins grant evade. Skyhills boost hit and bow range. The cloudsea cannot be crossed — mind the bridges.', px + 22, 362, pw - 44, 16, '#e6dcc2');
  }
  // log
  panel(ctx, 16, 688, 780, 96, 'rgba(18,16,34,0.9)');
  text(ctx, G.hint || 'Select a lantern-bearer. Blue = move, red = attack range.', 36, 708, 16, '#ffe9b8', 'left', '700');
  G.log.slice(0, 3).forEach((s, i) => text(ctx, '· ' + s, 36, 732 + i * 19, 14.5, i ? '#a99f83' : '#d8cdb2'));
  panel(ctx, px, 620, pw, 164, 'rgba(18,16,34,0.9)');
  text(ctx, 'Squad', px + 20, 642, 16, '#ffd98f', 'left', '700');
  G.units.filter(u => u.team === 'player').forEach((u, i) => {
    const yy = 668 + i * 22;
    text(ctx, u.dead ? `✝ ${u.name}` : `${u.acted ? '◷' : '●'} ${u.name}`, px + 20, yy, 15, u.dead ? '#7a748c' : u.acted ? '#a99f83' : '#f4ead2');
    ctx.fillStyle = '#2c2a44'; rr(ctx, px + 150, yy - 6, 180, 11, 5); ctx.fill();
    if (!u.dead) { ctx.fillStyle = '#5ec96e'; rr(ctx, px + 150, yy - 6, 180 * u.hp / u.maxHp, 11, 5); ctx.fill(); }
    text(ctx, `${u.hp}/${u.maxHp}`, px + pw - 18, yy, 14, '#cbbf9f', 'right');
  });
  drawButtons(t);
  if (G.banner) {
    const age = clock() - G.banner.t0, k = clamp(age / 260, 0, 1), fade = clamp((G.banner.ttl - age) / 350, 0, 1);
    if (age < G.banner.ttl) {
      ctx.save(); ctx.globalAlpha = Math.min(k, fade);
      panel(ctx, 190, 300, 560, 104, 'rgba(18,14,34,0.88)', G.banner.color);
      text(ctx, G.banner.main, 470, 336, 38, G.banner.color, 'center', '700');
      text(ctx, G.banner.sub, 470, 378, 17, '#f4ead2', 'center');
      ctx.restore();
    } else G.banner = null;
  }
}

function drawTitle(t) {
  skyScene(ctx, 1280, 800, t);
  // hero island
  ctx.fillStyle = '#2c2444';
  ctx.beginPath(); ctx.moveTo(240, 520); ctx.lineTo(1040, 520); ctx.lineTo(880, 640); ctx.lineTo(640, 690); ctx.lineTo(420, 630); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d7d4a'; ctx.beginPath(); ctx.ellipse(640, 518, 405, 34, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#4d6b3e'; ctx.beginPath(); ctx.ellipse(640, 512, 380, 28, 0, 0, 7); ctx.fill();
  for (let i = 0; i < 8; i++) lantern(ctx, 300 + i * 96, 452 - (i % 2) * 26 + Math.sin(t * 0.002 + i) * 4, 11, t, i);
  const kinds = ['blade', 'bow', 'mage', 'healer', 'rogue'], cols = ['#e8b64c', '#57c785', '#e0643c', '#f2e3b3', '#9a7bd8'];
  kinds.forEach((k, i) => drawUnit(ctx, 430 + i * 105, 512, { kind: k, team: 'player', color: cols[i] }, { scale: 1.7, t, bob: Math.sin(t * 0.003 + i * 1.4) * 3 }));
  drawUnit(ctx, 1010, 500, { kind: 'warden', team: 'enemy', color: '#4a3a5e', boss: true }, { scale: 1.5, t });
  ctx.save(); ctx.shadowColor = 'rgba(255,160,60,0.65)'; ctx.shadowBlur = 34;
  text(ctx, 'LANTERNFALL', 640, 150, 96, '#ffe9b8', 'center', '700');
  ctx.restore();
  text(ctx, 'T A C T I C S', 640, 226, 44, '#ffd98f', 'center', '700');
  text(ctx, 'Five lantern-bearers. Three sky-islands. One last light to defend.', 640, 282, 21, '#f4ead2', 'center');
  const feats = ['Terrain & cover', '5 classes, 5 abilities', 'Burn · poison · stun', 'Enemy AI', 'Boons between missions'];
  feats.forEach((f, i) => {
    const x = 150 + i * 200;
    panel(ctx, x, 318, 184, 40, 'rgba(20,17,38,0.78)');
    text(ctx, f, x + 92, 339, 14.5, '#ffe9b8', 'center', '700');
  });
  text(ctx, 'Mouse + keyboard · Tab next unit · E end turn · works offline', 640, 724, 15, '#e6dcc2', 'center');
  drawButtons(t);
}
function drawHelp() {
  ctx.fillStyle = 'rgba(8,6,20,0.72)'; ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 290, 70, 700, 660);
  text(ctx, 'How to Play', 640, 116, 36, '#ffd98f', 'center', '700');
  const lines = [
    ['Goal', 'Win 3 missions: rout the raiders, capture the shrine, fell the Ash Warden.'],
    ['Your turn', 'Click a lantern-bearer (or Tab). Blue tiles are movement (terrain costs apply);'],
    ['', 'the dashed line previews the path. After moving you may still act.'],
    ['Attack', 'Click a red-ringed foe in range. Hover first for the forecast: damage, hit %,'],
    ['', 'crit %, and whether they counterattack. Bows cannot fire point-blank.'],
    ['Ability [1]', 'Each hero has a signature ability on cooldown — whirlwind, volley, ember'],
    ['', 'nova, mending light, shadow strike. Wait is [2]; Esc undoes a move.'],
    ['Terrain', 'Lanternwood +25 evade · Ruins +15 · Skyhill +10 hit & +1 bow range.'],
    ['', 'Cloudsea is impassable; bridges cross it.'],
    ['Status', '🔥 burn and ☠ poison tick each phase · ★ stun skips a turn · ⛨ shield absorbs.'],
    ['Keys', 'Tab next · E end turn · 1 ability · 2 wait · Arrows/WASD + Enter cursor ·'],
    ['', 'H help · M mute · Right-click cancels.'],
    ['Boons', 'After each mission, choose 1 of 3 boons. The squad heals between missions.'],
  ];
  lines.forEach(([a, b], i) => {
    if (a) text(ctx, a, 340, 166 + i * 34, 17, '#ffd98f', 'left', '700');
    text(ctx, b, 480, 166 + i * 34, 16.5, '#f4ead2');
  });
  drawButtons(clock());
}
function drawBoon(t) {
  skyScene(ctx, 1280, 800, t, 0.35);
  text(ctx, 'Mission Complete!', 640, 120, 56, '#ffe9b8', 'center', '700');
  text(ctx, 'The lanterns burn brighter. Choose a boon before the next island — the squad is healed.', 640, 178, 20, '#f4ead2', 'center');
  text(ctx, `Foes felled so far: ${G.totals.kills} · Damage dealt: ${G.totals.damage} · Healing: ${G.totals.healed}`, 640, 222, 17, '#d8cdb2', 'center');
  SQUAD.forEach((s, i) => drawUnit(ctx, 480 + i * 80, 300, { kind: s.kind, team: 'player', color: s.color }, { scale: 1.15, t, bob: Math.sin(t * 0.003 + i) * 2 }));
  drawButtons(t);
}
function drawEnd(t, won) {
  skyScene(ctx, 1280, 800, t, won ? 0.08 : 0.55);
  if (won) for (let i = 0; i < 22; i++) lantern(ctx, 60 + hash(i, 5) * 1160, 90 + hash(i, 9) * 420 + Math.sin(t * 0.0016 + i * 2) * 10, 9 + hash(i, 3) * 10, t, i);
  lantern(ctx, 640, 210, won ? 46 : 22, t, 7);
  text(ctx, won ? 'THE LAST LANTERN BURNS' : 'THE LIGHT GOES OUT', 640, 330, 58, won ? '#ffe9b8' : '#c9c2d8', 'center', '700');
  text(ctx, won ? 'The Ash Warden is ash once more, and every island lantern answers yours.'
    : 'The Ashbound snuff the final flame… but lanterns can always be relit.', 640, 384, 20, '#f4ead2', 'center');
  const r = rating();
  panel(ctx, 390, 416, 500, 178);
  const rows = [['Foes felled', G.totals.kills], ['Damage dealt', G.totals.damage], ['Healing done', G.totals.healed],
    ['Turns taken', G.totals.turns], ['Lantern-bearers standing', alive('player').length + ' / 5']];
  rows.forEach(([a, b], i) => {
    text(ctx, a, 430, 446 + i * 29, 18, '#d8cdb2');
    text(ctx, String(b), 850, 446 + i * 29, 18, '#f4ead2', 'right', '700');
  });
  if (won) {
    ctx.save(); ctx.shadowColor = 'rgba(255,180,70,0.8)'; ctx.shadowBlur = 24;
    text(ctx, r.grade, 1010, 470, 110, '#ffd166', 'center', '700'); ctx.restore();
    text(ctx, `Score ${r.score}`, 1010, 548, 20, '#ffe9b8', 'center', '700');
    SQUAD.forEach((s, i) => drawUnit(ctx, 440 + i * 100, 652, { kind: s.kind, team: 'player', color: s.color }, { scale: 0.92, t, bob: Math.sin(t * 0.003 + i * 1.3) * 2 }));
  }
  drawButtons(t);
}

function frame() {
  const t = clock();
  ctx.clearRect(0, 0, 1280, 800);
  if (G.screen === 'title') drawTitle(t);
  else if (G.screen === 'boon') drawBoon(t);
  else if (G.screen === 'victory') drawEnd(t, true);
  else if (G.screen === 'defeat') drawEnd(t, false);
  else { skyScene(ctx, 1280, 800, t, 0.42); drawBoard(t); drawHUD(t); }
  if (G.help) drawHelp();
  requestAnimationFrame(frame);
}

// ---- Deterministic screenshot setups (?shot=…&seed=7) ----
function place(name, x, y, hp) {
  const u = G.units.find(v => v.name === name); if (!u) return null;
  u.x = x; u.y = y; const p = centre(x, y); u.px = p.x; u.py = p.y;
  if (hp != null) u.hp = hp;
  return u;
}
function setupShot() {
  if (SHOT === 'title') { G.screen = 'title'; G.mouse = { x: 640, y: 589 }; return; }
  if (SHOT === 'battle') {
    startMission(1); G.banner = null; G.turn = 3; G.capture = 1;
    place('Kael', 5, 4, 29); place('Mira', 4, 5, 25); place('Soren', 3, 6, 18);
    place('Lian', 4, 7, 27); place('Nia', 4, 6, 21);
    place('Hald', 6, 4, 31); place('Vex', 9, 3, 24); place('Pyra', 8, 6, 17);
    place('Mourn', 10, 5, 25); place('Fang', 7, 2, 19); place('Odo', 8, 3, 38);
    place('Slink', 10, 7, 24); place('Rime', 6, 8, 26);
    const kael = G.units.find(u => u.name === 'Kael');
    kael.status.shield = 6;
    G.units.find(u => u.name === 'Pyra').status.burn = 2;
    G.units.find(u => u.name === 'Nia').acted = true;
    const mira = G.units.find(u => u.name === 'Mira');
    select(mira);
    G.hover = { x: 6, y: 4 }; // Hald, inside Mira's bow range — forecast shows
    G.log = ['Kael holds the bridge approach.', 'Pyra is burning!', 'Capture 1/2 — hold the shrine.'];
    G.hint = 'Mira selected: blue = move · red = bow range · forecast at right';
    G.mouse = { x: OX + 6 * TS + 32, y: OY + 4 * TS + 32 };
    return;
  }
  if (SHOT === 'combat') {
    startMission(2); G.banner = null; G.turn = 4;
    place('Kael', 4, 5, 26); place('Mira', 3, 6, 20); place('Soren', 5, 5, 23);
    place('Lian', 6, 6, 24); place('Nia', 7, 5, 19);
    place('Ash Warden', 5, 3, 47); place('Pyra', 4, 3, 15); place('Cinder', 6, 3, 24);
    place('Bramm', 3, 4, 30); place('Hald', 7, 4, 33); place('Vex', 2, 2, 24);
    place('Slink', 9, 2, 18); place('Mourn', 6, 1, 25);
    const soren = G.units.find(u => u.name === 'Soren');
    select(soren); G.mode = 'ability'; G.hover = { x: 5, y: 3 };
    G.units.find(u => u.name === 'Pyra').status.burn = 2;
    G.units.find(u => u.name === 'Kael').status.shield = 8;
    const wp = centre(5, 3);
    G.projectiles.push({ x0: soren.px + 14, y0: soren.py - 46, x1: wp.x, y1: wp.y - 10, t0: clock() - 190, dur: 340, kind: 'ember' });
    burst(wp.x, wp.y - 20, '#ff8a4c', 26, 170); burst(wp.x - 60, wp.y - 14, '#ffc46b', 14, 130); burst(wp.x + 60, wp.y - 14, '#ff9a5c', 14, 130);
    floater(wp.x, wp.y - 104, 'CRIT -18', '#ffd166', 30);
    floater(wp.x - 72, wp.y - 84, '-11', '#ffd166', 23);
    floater(wp.x + 76, wp.y - 88, '🔥 burn', '#ff9a5c', 18);
    floater(centre(4, 5).x, centre(4, 5).y - 84, '⛨ shield', '#9fd8ff', 17);
    G.log = ['Soren unleashes Ember Nova!', 'The Warden reels from the blast.', 'Kael is shielded by Lian.'];
    G.hint = 'Ember Nova: orange 3×3 blast — click to unleash';
    G.mouse = { x: wp.x, y: wp.y };
    return;
  }
  if (SHOT === 'victory') {
    startMission(2); G.banner = null;
    G.totals = { kills: 23, turns: 17, damage: 412, healed: 96 };
    G.screen = 'victory'; G.mouse = { x: 640, y: 687 };
    return;
  }
}
if (SHOT) setupShot();
window.__lanternfall = G; // debug/testing hook
frame();
