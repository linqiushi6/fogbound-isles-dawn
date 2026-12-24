// Fogbound Isles — game state, input and the loop.
// You are the new keeper. The fog took the five towers in the night; dawn
// is eight minutes out. Walk the isles, sail the channels, gather lamp
// oil, light every tower, ring the ninth bell.

import {
  WORLD, ISLANDS, REEFS, NPCS, OIL_FLASKS, BOTTLES,
  lighthousePos, landness, currentAt,
} from './world.js';
import { draw, cameraFor, chartRect, chartToWorld } from './render.js';
import {
  initAudio, sfxPickup, sfxBottle, sfxTalk, sfxReef, sfxGull, sfxBell, sfxDawn,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const view = { w: 1280, h: 720 };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const START = { x: 455, y: 1265 }; // Ember Cay, by Maren's door

function freshState() {
  return {
    mode: 'title',
    t: 0,
    timeLeft: 480,
    player: { x: START.x, y: START.y, vx: 0, vy: 0, face: -0.6, sailing: false, moving: false },
    oil: 0,
    hull: 100,
    lit: [false, false, false, false, false],
    flasks: OIL_FLASKS.map((f) => ({ ...f, taken: false })),
    bottles: BOTTLES.map((b) => ({ ...b, found: false })),
    bottlesFound: 0,
    talked: new Set(),
    waypoint: null,
    chartOpen: false,
    toast: null,
    prompt: null,
    shake: 0,
    reefCooldown: 0,
    gullTimer: 6,
    dawnT: 0,
    loseReason: null,
  };
}

let state = freshState();
const keys = new Set();
let mouse = { x: 0, y: 0, down: false };

function toast(text, seconds = 5.5) {
  state.toast = { text, until: state.t + seconds };
}

function startGame() {
  const keepT = state.t;
  state = freshState();
  state.t = keepT;
  state.mode = 'play';
  toast('Ember Cay. Maren waits by the houses — and oil lies on the south shore.', 6);
  announce('The game begins on Ember Cay. Light all five lighthouses before dawn.');
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function litCount() {
  return state.lit.filter(Boolean).length;
}

// ---- interaction -------------------------------------------------------

function nearestInteractable() {
  const p = state.player;
  let best = null;
  ISLANDS.forEach((island, idx) => {
    if (state.lit[idx]) return;
    const lp = lighthousePos(island);
    const d = Math.hypot(p.x - lp.x, p.y - lp.y);
    if (d < 78 && (!best || d < best.d)) {
      best = {
        d, kind: 'tower', idx,
        prompt: state.oil > 0
          ? `E — light the ${island.name} tower (oil × ${state.oil})`
          : `${island.name} tower is dark — it needs lamp oil`,
      };
    }
  });
  for (const npc of NPCS) {
    const d = Math.hypot(p.x - npc.x, p.y - npc.y);
    if (d < 62 && (!best || d < best.d)) {
      best = { d, kind: 'npc', npc, prompt: `E — talk to ${npc.name}` };
    }
  }
  return best;
}

function interact() {
  const target = nearestInteractable();
  if (!target) return false;
  if (target.kind === 'npc') {
    toast(target.npc.line, 6.5);
    state.talked.add(target.npc.name);
    sfxTalk();
    return true;
  }
  if (target.kind === 'tower') {
    const island = ISLANDS[target.idx];
    if (state.oil <= 0) {
      toast(`The ${island.name} lamp is dry. Find lamp oil — beaches and shallows keep it.`, 5);
      return true;
    }
    state.oil -= 1;
    state.lit[target.idx] = true;
    sfxBell(litCount() === 5);
    if (litCount() === 5) {
      state.mode = 'won';
      state.dawnT = 0;
      sfxDawn();
      announce('All five lighthouses are lit. Dawn breaks over the fog sea. You win.');
    } else {
      toast(`${island.name} burns again. The fog thins — ${litCount()} of 5 towers lit.`, 5.5);
      announce(`${island.name} lighthouse lit. ${litCount()} of 5.`);
    }
    return true;
  }
  return false;
}

// ---- update ------------------------------------------------------------

function update(dt) {
  state.t += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
  if (state.mode === 'won') state.dawnT += dt;
  if (state.mode !== 'play') return;

  state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.mode = 'lost';
    state.loseReason = 'dawn';
    announce('Dawn came with towers still dark. The fog keeps the sea.');
    return;
  }

  const p = state.player;
  let ax = 0;
  let ay = 0;
  if (keys.has('arrowleft') || keys.has('a')) ax -= 1;
  if (keys.has('arrowright') || keys.has('d')) ax += 1;
  if (keys.has('arrowup') || keys.has('w')) ay -= 1;
  if (keys.has('arrowdown') || keys.has('s')) ay += 1;
  // Holding the mouse steers toward the cursor — a second way to sail.
  if (ax === 0 && ay === 0 && mouse.down && !state.chartOpen) {
    const cam = cameraFor(state, view);
    const wx = mouse.x + cam.x;
    const wy = mouse.y + cam.y;
    const dx = wx - p.x;
    const dy = wy - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 26) { ax = dx / d; ay = dy / d; }
  }
  const len = Math.hypot(ax, ay);
  p.moving = len > 0;
  const onLand = landness(p.x, p.y) > 0.10;
  p.sailing = !onLand;
  const speed = p.sailing ? 258 : 168;
  const accel = p.sailing ? 2.1 : 7.5;
  if (len > 0) {
    const tx = (ax / len) * speed;
    const ty = (ay / len) * speed;
    p.vx += (tx - p.vx) * Math.min(1, accel * dt);
    p.vy += (ty - p.vy) * Math.min(1, accel * dt);
    const targetFace = Math.atan2(p.vy, p.vx);
    p.face = turnToward(p.face, targetFace, (p.sailing ? 2.6 : 9) * dt);
  } else {
    const drag = p.sailing ? 0.55 : 6.5;
    p.vx -= p.vx * Math.min(1, drag * dt);
    p.vy -= p.vy * Math.min(1, drag * dt);
  }
  // Tides push the boat, never the walker.
  if (p.sailing) {
    const current = currentAt(p.x, p.y);
    if (current) {
      p.vx += current.dx * dt * 1.15;
      p.vy += current.dy * dt * 1.15;
    }
  }
  p.x = clamp(p.x + p.vx * dt, 36, WORLD.w - 36);
  p.y = clamp(p.y + p.vy * dt, 36, WORLD.h - 36);

  // Reefs bite hulls, with a breath between strikes.
  state.reefCooldown = Math.max(0, state.reefCooldown - dt);
  if (p.sailing && state.reefCooldown <= 0) {
    for (const reef of REEFS) {
      const d = Math.hypot(p.x - reef.x, p.y - reef.y);
      if (d < reef.r * 0.92) {
        const hitSpeed = Math.hypot(p.vx, p.vy);
        state.hull -= hitSpeed > 190 ? 15 : 8;
        state.shake = 1;
        state.reefCooldown = 1.1;
        const push = Math.atan2(p.y - reef.y, p.x - reef.x);
        p.vx = Math.cos(push) * 130;
        p.vy = Math.sin(push) * 130;
        sfxReef();
        toast(state.hull > 35
          ? 'Reef! The hull groans — watch for white water.'
          : 'Reef! The hull is splintering. One or two more and she goes down.', 4);
        if (state.hull <= 0) {
          state.hull = 0;
          state.mode = 'lost';
          state.loseReason = 'hull';
          announce('The boat broke on the reefs. Game over.');
        }
        break;
      }
    }
  }

  // Pickups are touch-based: oil for the lamps, bottles for the story.
  for (const flask of state.flasks) {
    if (!flask.taken && Math.hypot(p.x - flask.x, p.y - flask.y) < 42) {
      flask.taken = true;
      state.oil += 1;
      sfxPickup();
      toast(`Lamp oil taken (× ${state.oil}). A tower somewhere is waiting.`, 4);
    }
  }
  for (const bottle of state.bottles) {
    if (!bottle.found && Math.hypot(p.x - bottle.x, p.y - bottle.y) < 44) {
      bottle.found = true;
      state.bottlesFound += 1;
      sfxBottle();
      toast(bottle.text, 7);
    }
  }

  // Arriving at the waypoint clears it with a soft note.
  if (state.waypoint && Math.hypot(p.x - state.waypoint.x, p.y - state.waypoint.y) < 46) {
    state.waypoint = null;
    toast('You have reached your mark.', 3);
  }

  const target = nearestInteractable();
  state.prompt = target ? target.prompt : null;

  state.gullTimer -= dt;
  if (state.gullTimer <= 0) {
    state.gullTimer = 9 + Math.random() * 14;
    sfxGull();
  }
}

function turnToward(current, target, maxStep) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// ---- input -------------------------------------------------------------

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  initAudio();
  if (state.mode === 'title' && (key === 'enter' || key === ' ')) { startGame(); return; }
  if ((state.mode === 'won' || state.mode === 'lost') && key === 'r') { startGame(); return; }
  if (key === 'm' && state.mode === 'play') state.chartOpen = !state.chartOpen;
  if (key === 'escape') state.chartOpen = false;
  if (key === 'e' && state.mode === 'play' && !state.chartOpen) interact();
  keys.add(key);
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointermove', (event) => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
});
canvas.addEventListener('pointerdown', (event) => {
  initAudio();
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  mouse.down = true;
  if (state.mode === 'title') { startGame(); return; }
  if (state.mode !== 'play') return;
  if (state.chartOpen) {
    const rect = chartRect(view);
    if (event.clientX >= rect.x && event.clientX <= rect.x + rect.w &&
        event.clientY >= rect.y && event.clientY <= rect.y + rect.h) {
      const w = chartToWorld(view, event.clientX, event.clientY);
      state.waypoint = { x: clamp(w.x, 40, WORLD.w - 40), y: clamp(w.y, 40, WORLD.h - 40) };
      toast('Course set. Follow the lantern mark.', 3.5);
    }
    return;
  }
  // A click on the sea sets a course; holding steers (handled in update).
  const cam = cameraFor(state, view);
  state.waypoint = {
    x: clamp(event.clientX + cam.x, 40, WORLD.w - 40),
    y: clamp(event.clientY + cam.y, 40, WORLD.h - 40),
  };
});
window.addEventListener('pointerup', () => { mouse.down = false; });

// ---- screenshot & test hooks -------------------------------------------
// ?shot=title|sail|chart|dawn stages a deterministic scene for the entry
// screenshots. ?test=1 plays a scripted route and reports into the DOM.

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

function stageShot(name) {
  if (name === 'title') {
    state.mode = 'title';
    state.player.x = 1050;
    state.player.y = 815;
    state.player.face = -0.5;
    state.player.sailing = true;
    state.lit = [true, false, true, false, false];
    state.t = 12;
  } else if (name === 'sail') {
    state.mode = 'play';
    state.player.x = 1080;
    state.player.y = 660;
    state.player.face = -0.85;
    state.player.sailing = true;
    state.player.moving = true;
    state.lit = [true, true, false, false, false];
    state.oil = 1;
    state.timeLeft = 372;
    state.waypoint = { x: 1250, y: 800 };
    state.t = 95;
    toast('Gullrock burns again. The fog thins — 2 of 5 towers lit.', 99);
  } else if (name === 'chart') {
    state.mode = 'play';
    state.player.x = 1180;
    state.player.y = 820;
    state.player.sailing = true;
    state.lit = [true, true, true, false, false];
    state.oil = 2;
    state.timeLeft = 301;
    state.chartOpen = true;
    state.waypoint = { x: 1960, y: 470 };
    state.t = 180;
  } else if (name === 'dawn') {
    state.mode = 'won';
    state.lit = [true, true, true, true, true];
    state.player.x = 1360;
    state.player.y = 700;
    state.player.face = -1.2;
    state.player.sailing = true;
    state.timeLeft = 143;
    state.bottlesFound = 5;
    state.hull = 84;
    state.dawnT = 2.4;
    state.t = 340;
  }
}

function runTest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  const step = (seconds) => {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) update(1 / 60);
  };
  try {
    startGame();
    check('starts in play mode', state.mode === 'play');
    // Walk east with a real key held.
    keys.add('d');
    step(1.2);
    keys.delete('d');
    check('keyboard walking moves the keeper', state.player.x > START.x + 60);
    // Fetch the Ember Cay oil flask.
    const flask = state.flasks[0];
    state.player.x = flask.x;
    state.player.y = flask.y;
    step(0.1);
    check('oil flask pickup', state.oil === 1 && flask.taken);
    // Talk to Maren.
    state.player.x = NPCS[0].x + 10;
    state.player.y = NPCS[0].y;
    check('npc talk', interact() === true && state.talked.has('Old Maren'));
    // Light Ember Cay.
    const lp = lighthousePos(ISLANDS[0]);
    state.player.x = lp.x + 20;
    state.player.y = lp.y + 30;
    check('light first tower', interact() === true && state.lit[0] && state.oil === 0);
    // Sail: open water means sailing, and the tide pushes.
    state.player.x = 1300;
    state.player.y = 520;
    state.player.vx = 0;
    state.player.vy = 0;
    step(0.5);
    check('sailing on open water', state.player.sailing === true);
    check('tide current pushes boat', state.player.vy < -5);
    // Reef strike costs hull.
    const reef = REEFS[0];
    state.player.x = reef.x;
    state.player.y = reef.y;
    state.player.vx = 200;
    state.player.vy = 0;
    state.reefCooldown = 0;
    const hullBefore = state.hull;
    step(0.05);
    check('reef strike damages hull', state.hull < hullBefore);
    // Bottle pickup.
    const bottle = state.bottles[0];
    state.player.x = bottle.x;
    state.player.y = bottle.y;
    step(0.1);
    check('drift bottle found', state.bottlesFound === 1);
    // Light the remaining four towers with granted oil -> win.
    for (let idx = 1; idx < 5; idx++) {
      state.oil += 1;
      const pos = lighthousePos(ISLANDS[idx]);
      state.player.x = pos.x + 15;
      state.player.y = pos.y + 25;
      interact();
    }
    check('lighting all five wins', state.mode === 'won' && litCount() === 5);
    // Restart and run the clock out -> lose.
    startGame();
    state.timeLeft = 0.05;
    step(0.2);
    check('dawn timer loses', state.mode === 'lost' && state.loseReason === 'dawn');
  } catch (err) {
    results.push(`FAIL exception ${err && err.message}`);
  }
  const summary = results.join('\n');
  document.title = results.every((r) => r.startsWith('PASS')) ? 'TEST PASS' : 'TEST FAIL';
  if (statusEl) statusEl.textContent = summary;
  const pre = document.createElement('pre');
  pre.id = 'test-results';
  pre.textContent = summary;
  document.body.appendChild(pre);
  return summary;
}

if (shot) stageShot(shot);

// ---- loop ---------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  else state.t += dt * 0.25; // gentle motion behind staged screenshots
  draw(ctx, view, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (params.get('test') === '1') {
  // Let one frame render first so canvas errors surface too.
  requestAnimationFrame(() => setTimeout(runTest, 30));
}

// Small handle for automated checks; harmless in normal play.
window.__fogbound = {
  get state() { return state; },
  startGame,
  interact,
};
