// Fogbound Isles — all drawing. One canvas, painter's order: sea, lanes,
// currents, reefs, islands, towers and their beams, pickups, people, the
// keeper, then fog over everything the lights have not yet won back.

import {
  WORLD, ISLANDS, REEFS, TREES, LANES, CURRENTS, NPCS,
  lighthousePos, makeRng,
} from './world.js';

const TAU = Math.PI * 2;

// Foam flecks and wave glints, seeded once in world space.
const GLINTS = (() => {
  const rng = makeRng(4242);
  return Array.from({ length: 420 }, () => ({
    x: rng() * WORLD.w, y: rng() * WORLD.h, s: 4 + rng() * 14, p: rng() * TAU,
  }));
})();

// Fog banks: big soft ellipses that drift and thin as towers light.
const FOG = (() => {
  const rng = makeRng(90210);
  return Array.from({ length: 46 }, () => ({
    x: rng() * WORLD.w, y: rng() * WORLD.h,
    rx: 220 + rng() * 420, ry: 90 + rng() * 170,
    drift: 4 + rng() * 9, p: rng() * TAU,
  }));
})();

export function cameraFor(state, view) {
  const p = state.player;
  const cx = clamp(p.x, view.w / 2 - 160, WORLD.w - view.w / 2 + 160);
  const cy = clamp(p.y, view.h / 2 - 120, WORLD.h - view.h / 2 + 120);
  const shake = state.shake > 0 ? state.shake : 0;
  return {
    x: cx - view.w / 2 + (shake ? (Math.random() - 0.5) * shake * 14 : 0),
    y: cy - view.h / 2 + (shake ? (Math.random() - 0.5) * shake * 14 : 0),
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function draw(ctx, view, state) {
  const cam = cameraFor(state, view);
  drawSea(ctx, view, cam, state);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawLanes(ctx, state);
  drawCurrents(ctx, state);
  drawReefs(ctx, state);
  for (const island of ISLANDS) drawIsland(ctx, island, state);
  drawPickups(ctx, state);
  for (const npc of NPCS) drawNpc(ctx, npc, state);
  drawWaypoint(ctx, state);
  drawPlayer(ctx, state);
  drawBeams(ctx, state);
  ctx.restore();
  drawFog(ctx, view, cam, state);
  drawDawnTint(ctx, view, state);
  if (state.mode === 'play') {
    drawHud(ctx, view, state);
    drawMinimap(ctx, view, state);
    drawWaypointArrow(ctx, view, cam, state);
    if (state.chartOpen) drawChart(ctx, view, state);
    drawToast(ctx, view, state);
    drawPrompt(ctx, view, state);
  }
  if (state.mode === 'title') drawTitle(ctx, view, state);
  if (state.mode === 'won') drawEnd(ctx, view, state, true);
  if (state.mode === 'lost') drawEnd(ctx, view, state, false);
}

function drawSea(ctx, view, cam, state) {
  const dawn = dawnAmount(state);
  const g = ctx.createLinearGradient(0, 0, 0, view.h);
  g.addColorStop(0, mix('#0a2739', '#2a4a63', dawn));
  g.addColorStop(0.55, mix('#0f3a4d', '#3d6a7d', dawn));
  g.addColorStop(1, mix('#12455a', '#7d8f8a', dawn));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);
  // Wave glints twinkle in world space.
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  ctx.strokeStyle = 'rgba(190,225,235,0.35)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (const glint of GLINTS) {
    if (glint.x < cam.x - 30 || glint.x > cam.x + view.w + 30) continue;
    if (glint.y < cam.y - 30 || glint.y > cam.y + view.h + 30) continue;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(state.t * 0.7 + glint.p));
    ctx.globalAlpha = tw * 0.55;
    ctx.beginPath();
    ctx.moveTo(glint.x - glint.s / 2, glint.y);
    ctx.quadraticCurveTo(glint.x, glint.y - 3, glint.x + glint.s / 2, glint.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// 0 in deep fog-night, 1 at full dawn (win screen or timer nearly out).
export function dawnAmount(state) {
  if (state.mode === 'won') return clamp(state.dawnT / 2.2, 0, 1);
  if (state.mode === 'title') return 0.12;
  return clamp(1 - state.timeLeft / 480, 0, 1) * 0.45;
}

function drawLanes(ctx, state) {
  ctx.save();
  ctx.strokeStyle = 'rgba(240,230,200,0.34)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([3, 13]);
  ctx.lineCap = 'round';
  for (const [a, b] of LANES) {
    const A = ISLANDS[a];
    const B = ISLANDS[b];
    const mx = (A.x + B.x) / 2;
    const my = (A.y + B.y) / 2 - 60;
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.quadraticCurveTo(mx, my, B.x, B.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCurrents(ctx, state) {
  ctx.save();
  for (const c of CURRENTS) {
    ctx.fillStyle = 'rgba(150,210,225,0.07)';
    roundRect(ctx, c.x, c.y, c.w, c.h, 46);
    ctx.fill();
    const ang = Math.atan2(c.dy, c.dx);
    ctx.strokeStyle = 'rgba(170,225,240,0.4)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 5; i++) {
      const fx = c.x + ((i * 83 + state.t * 26) % c.w);
      const fy = c.y + 40 + i * (c.h - 80) / 4;
      drawArrow(ctx, fx, fy, ang, 26);
    }
    ctx.fillStyle = 'rgba(210,238,246,0.55)';
    ctx.font = 'italic 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.label, c.x + c.w / 2, c.y + c.h - 14);
  }
  ctx.restore();
}

function drawArrow(ctx, x, y, ang, len) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.lineTo(len / 2, 0);
  ctx.moveTo(len / 2 - 8, -5);
  ctx.lineTo(len / 2, 0);
  ctx.lineTo(len / 2 - 8, 5);
  ctx.stroke();
  ctx.restore();
}

function drawReefs(ctx, state) {
  for (const reef of REEFS) {
    // Foam ring first — the fair warning Tomas talks about.
    const pulse = 1 + 0.07 * Math.sin(state.t * 1.6 + reef.seed);
    ctx.fillStyle = 'rgba(235,248,250,0.28)';
    ellipse(ctx, reef.x, reef.y, reef.r * 1.55 * pulse, reef.r * 1.05 * pulse);
    ctx.fill();
    ctx.fillStyle = 'rgba(235,248,250,0.4)';
    ellipse(ctx, reef.x, reef.y, reef.r * 1.2, reef.r * 0.8);
    ctx.fill();
    // Jagged black rock.
    ctx.fillStyle = '#1c2733';
    ctx.beginPath();
    const rng = makeRng(Math.floor(reef.seed * 1000) + 7);
    for (let i = 0; i <= 9; i++) {
      const a = (i / 9) * TAU;
      const rr = reef.r * (0.62 + rng() * 0.5);
      const px = reef.x + Math.cos(a) * rr;
      const py = reef.y + Math.sin(a) * rr * 0.72;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ellipse(ctx, reef.x - reef.r * 0.25, reef.y - reef.r * 0.3, reef.r * 0.4, reef.r * 0.18);
    ctx.fill();
  }
}

function drawIsland(ctx, island, state) {
  const idx = ISLANDS.indexOf(island);
  const lit = state.lit[idx];
  // Shallows, sand, grass — three nested ellipses, slightly irregular.
  blob(ctx, island, 1.14, 'rgba(120,200,205,0.20)');
  blob(ctx, island, 1.0, '#e3cb96');
  blob(ctx, island, 0.88, `hsl(${island.hue} 36% ${lit ? 38 : 31}%)`);
  blob(ctx, island, 0.66, `hsl(${island.hue} 40% ${lit ? 43 : 35}%)`);
  // Foam edge.
  ctx.save();
  ctx.strokeStyle = 'rgba(245,252,252,0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -state.t * 14;
  ellipse(ctx, island.x, island.y, island.r * 1.03, island.r * 0.85);
  ctx.stroke();
  ctx.restore();
  // Pines.
  for (const tree of TREES) {
    if (Math.hypot(tree.x - island.x, tree.y - island.y) > island.r) continue;
    drawPine(ctx, tree, lit);
  }
  // Village houses on Tidemother, a hut or two elsewhere.
  const houses = idx === 2
    ? [[-40, 30], [30, 55], [80, 5], [-85, 70], [5, -25]]
    : [[30, 45], [-45, 60]];
  for (const [dx, dy] of houses) drawHouse(ctx, island.x + dx, island.y + dy, lit);
  drawLighthouse(ctx, island, lit, state);
  // Name plate, readable through fog once near or lit.
  ctx.save();
  ctx.font = '600 19px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,26,36,0.55)';
  const label = island.name + (lit ? '  ✦' : '');
  ctx.fillText(label, island.x + 1, island.y + island.r * 0.86 + 2);
  ctx.fillStyle = lit ? '#ffe9b0' : 'rgba(240,246,246,0.92)';
  ctx.fillText(label, island.x, island.y + island.r * 0.86);
  ctx.restore();
}

function blob(ctx, island, scale, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  const rng = makeRng(island.x * 3 + island.y);
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * TAU;
    const wobble = 1 + 0.045 * Math.sin(a * 3 + rng() * 0.6);
    const px = island.x + Math.cos(a) * island.r * scale * wobble;
    const py = island.y + Math.sin(a) * island.r * 0.82 * scale * wobble;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawPine(ctx, tree, lit) {
  const s = tree.s;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ellipse(ctx, tree.x + 3, tree.y + 4, 11 * s, 4.5 * s);
  ctx.fill();
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(tree.x - 1.6 * s, tree.y - 6 * s, 3.2 * s, 8 * s);
  const greens = lit ? ['#2e6b46', '#378254', '#43996a'] : ['#22493a', '#28573f', '#2f6649'];
  for (let tier = 0; tier < 3; tier++) {
    const w = (15 - tier * 3.6) * s;
    const yBase = tree.y - 4 * s - tier * 9 * s;
    ctx.fillStyle = greens[tier];
    ctx.beginPath();
    ctx.moveTo(tree.x - w, yBase);
    ctx.lineTo(tree.x, yBase - 17 * s);
    ctx.lineTo(tree.x + w, yBase);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHouse(ctx, x, y, lit) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ellipse(ctx, x + 3, y + 14, 24, 7);
  ctx.fill();
  ctx.fillStyle = '#e8dcc4';
  ctx.fillRect(x - 17, y - 8, 34, 22);
  ctx.fillStyle = '#9c4a38';
  ctx.beginPath();
  ctx.moveTo(x - 21, y - 8);
  ctx.lineTo(x, y - 26);
  ctx.lineTo(x + 21, y - 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lit ? '#ffd97a' : '#33424e';
  ctx.fillRect(x - 11, y - 1, 7, 8);
  ctx.fillRect(x + 5, y - 1, 7, 8);
  ctx.fillStyle = '#6b4a33';
  ctx.fillRect(x - 3, y + 2, 7, 12);
}

function drawLighthouse(ctx, island, lit, state) {
  const p = lighthousePos(island);
  const H = 86;
  // Warm pool of light on the ground when lit.
  if (lit) {
    const g = ctx.createRadialGradient(p.x, p.y - H, 10, p.x, p.y - H, 230);
    g.addColorStop(0, 'rgba(255,216,130,0.34)');
    g.addColorStop(1, 'rgba(255,216,130,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y - H, 230, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ellipse(ctx, p.x + 5, p.y + 6, 26, 8);
  ctx.fill();
  // Tapered tower with red bands.
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const y0 = p.y - (H * i) / bands;
    const y1 = p.y - (H * (i + 1)) / bands;
    const w0 = 17 - i * 1.5;
    const w1 = 17 - (i + 1) * 1.5;
    ctx.fillStyle = i % 2 === 0 ? '#f3ede0' : '#c0453a';
    ctx.beginPath();
    ctx.moveTo(p.x - w0, y0);
    ctx.lineTo(p.x + w0, y0);
    ctx.lineTo(p.x + w1, y1);
    ctx.lineTo(p.x - w1, y1);
    ctx.closePath();
    ctx.fill();
  }
  // Gallery and lamp room.
  ctx.fillStyle = '#26313c';
  ctx.fillRect(p.x - 15, p.y - H - 6, 30, 6);
  ctx.fillStyle = lit ? '#ffe08a' : '#46545f';
  ctx.fillRect(p.x - 9, p.y - H - 22, 18, 16);
  ctx.strokeStyle = '#26313c';
  ctx.lineWidth = 2;
  ctx.strokeRect(p.x - 9, p.y - H - 22, 18, 16);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - H - 22);
  ctx.lineTo(p.x, p.y - H - 6);
  ctx.stroke();
  ctx.fillStyle = '#8c3a30';
  ctx.beginPath();
  ctx.moveTo(p.x - 13, p.y - H - 22);
  ctx.lineTo(p.x, p.y - H - 36);
  ctx.lineTo(p.x + 13, p.y - H - 22);
  ctx.closePath();
  ctx.fill();
  if (lit) {
    const flicker = 0.9 + 0.1 * Math.sin(state.t * 9 + p.x);
    const g = ctx.createRadialGradient(p.x, p.y - H - 14, 2, p.x, p.y - H - 14, 46 * flicker);
    g.addColorStop(0, 'rgba(255,240,190,0.95)');
    g.addColorStop(0.35, 'rgba(255,214,120,0.55)');
    g.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y - H - 14, 46 * flicker, 0, TAU);
    ctx.fill();
  }
}

// Rotating beams, drawn over fog-edge but under the fog layer itself is
// impossible in one pass — beams go after the world, fog after beams, so
// beams glow through thinning fog exactly as they should.
function drawBeams(ctx, state) {
  ISLANDS.forEach((island, idx) => {
    if (!state.lit[idx]) return;
    const p = lighthousePos(island);
    const lampY = p.y - 100;
    const baseAng = state.t * 0.45 + idx * 1.7;
    for (const flip of [0, Math.PI]) {
      const ang = baseAng + flip;
      const len = 520;
      const spread = 0.16;
      const g = ctx.createRadialGradient(p.x, lampY, 20, p.x, lampY, len);
      g.addColorStop(0, 'rgba(255,224,150,0.30)');
      g.addColorStop(1, 'rgba(255,224,150,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(p.x, lampY);
      ctx.arc(p.x, lampY, len, ang - spread, ang + spread);
      ctx.closePath();
      ctx.fill();
    }
  });
}

function drawPickups(ctx, state) {
  state.flasks.forEach((flask) => {
    if (flask.taken) return;
    const bob = Math.sin(state.t * 2.2 + flask.x) * 2.5;
    const g = ctx.createRadialGradient(flask.x, flask.y + bob, 2, flask.x, flask.y + bob, 34);
    g.addColorStop(0, 'rgba(255,205,110,0.55)');
    g.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(flask.x, flask.y + bob, 34, 0, TAU);
    ctx.fill();
    // Little brass oil flask.
    ctx.fillStyle = '#b07f2e';
    roundRect(ctx, flask.x - 7, flask.y - 9 + bob, 14, 19, 5);
    ctx.fill();
    ctx.fillStyle = '#d9a84a';
    roundRect(ctx, flask.x - 7, flask.y - 9 + bob, 6, 19, 3);
    ctx.fill();
    ctx.fillStyle = '#7a5518';
    ctx.fillRect(flask.x - 3.5, flask.y - 15 + bob, 7, 7);
    ctx.fillStyle = '#ffe6a8';
    ctx.beginPath();
    ctx.arc(flask.x, flask.y + 1 + bob, 3.4, 0, TAU);
    ctx.fill();
  });
  state.bottles.forEach((bottle) => {
    if (bottle.found) return;
    const bob = Math.sin(state.t * 1.8 + bottle.y) * 3;
    ctx.save();
    ctx.translate(bottle.x, bottle.y + bob);
    ctx.rotate(0.7 + Math.sin(state.t + bottle.x) * 0.12);
    ctx.fillStyle = 'rgba(140,220,205,0.85)';
    roundRect(ctx, -5, -13, 10, 24, 4);
    ctx.fill();
    ctx.fillStyle = '#8a6a45';
    ctx.fillRect(-3, -18, 6, 6);
    ctx.fillStyle = 'rgba(250,244,220,0.95)';
    ctx.fillRect(-3, -7, 6, 12);
    ctx.restore();
    ctx.strokeStyle = 'rgba(235,248,250,0.4)';
    ctx.lineWidth = 1.6;
    ellipse(ctx, bottle.x, bottle.y + 6, 16 + 3 * Math.sin(state.t * 2 + bottle.x), 5);
    ctx.stroke();
  });
}

function drawNpc(ctx, npc, state) {
  const bob = Math.sin(state.t * 2 + npc.x) * 1.4;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ellipse(ctx, npc.x, npc.y + 13, 11, 4);
  ctx.fill();
  ctx.fillStyle = npc.color;
  roundRect(ctx, npc.x - 7, npc.y - 6 + bob, 14, 19, 6);
  ctx.fill();
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(npc.x, npc.y - 13 + bob, 7, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#3a2e26';
  ctx.beginPath();
  ctx.arc(npc.x, npc.y - 16 + bob, 7, Math.PI, TAU);
  ctx.fill();
  ctx.font = '600 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,26,36,0.6)';
  ctx.fillText(npc.name, npc.x + 1, npc.y - 27 + bob);
  ctx.fillStyle = 'rgba(246,250,250,0.95)';
  ctx.fillText(npc.name, npc.x, npc.y - 28 + bob);
}

function drawWaypoint(ctx, state) {
  if (!state.waypoint) return;
  const { x, y } = state.waypoint;
  const pulse = 1 + 0.18 * Math.sin(state.t * 4);
  ctx.strokeStyle = 'rgba(255,224,150,0.95)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(x, y, 15 * pulse, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, TAU);
  ctx.fillStyle = '#ffe096';
  ctx.fill();
  ctx.save();
  ctx.setLineDash([4, 9]);
  ctx.strokeStyle = 'rgba(255,224,150,0.55)';
  ctx.beginPath();
  ctx.moveTo(state.player.x, state.player.y);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.restore();
}

function drawPlayer(ctx, state) {
  const p = state.player;
  if (p.sailing) {
    // Wake.
    ctx.strokeStyle = 'rgba(230,246,248,0.4)';
    ctx.lineWidth = 2.4;
    for (let i = 1; i <= 3; i++) {
      const back = i * 17;
      const wx = p.x - Math.cos(p.face) * back;
      const wy = p.y - Math.sin(p.face) * back;
      ctx.beginPath();
      ctx.arc(wx, wy, 7 + i * 6, p.face + 2.5, p.face + 3.8);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(p.x, p.y + Math.sin(state.t * 2.4) * 1.8);
    ctx.rotate(p.face + Math.PI / 2);
    // Hull.
    ctx.fillStyle = '#7a4a2c';
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.quadraticCurveTo(15, -6, 12, 20);
    ctx.quadraticCurveTo(6, 28, 0, 28);
    ctx.quadraticCurveTo(-6, 28, -12, 20);
    ctx.quadraticCurveTo(-15, -6, 0, -30);
    ctx.fill();
    ctx.fillStyle = '#96603a';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.quadraticCurveTo(10, -4, 8, 17);
    ctx.quadraticCurveTo(0, 22, -8, 17);
    ctx.quadraticCurveTo(-10, -4, 0, -24);
    ctx.fill();
    // Mast and sail, belly full of fog-wind.
    ctx.strokeStyle = '#5a4030';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, -26);
    ctx.stroke();
    const billow = 13 + Math.sin(state.t * 3) * 2.5;
    ctx.fillStyle = '#f4ecd9';
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.quadraticCurveTo(billow + 6, -6, 2, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e5d9bd';
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.quadraticCurveTo(-billow, -8, -2, 11);
    ctx.closePath();
    ctx.fill();
    // Lantern at the stern — the keeper's own small light.
    const g = ctx.createRadialGradient(0, 24, 1, 0, 24, 30);
    g.addColorStop(0, 'rgba(255,220,140,0.85)');
    g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 24, 30, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.arc(0, 24, 3.6, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Keeper at the tiller.
    drawKeeper(ctx, p.x - Math.cos(p.face) * 12, p.y - Math.sin(p.face) * 12, p.face, state, true);
  } else {
    drawKeeper(ctx, p.x, p.y, p.face, state, false);
  }
}

function drawKeeper(ctx, x, y, face, state, seated) {
  const step = state.player.moving && !seated ? Math.sin(state.t * 11) * 3.4 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ellipse(ctx, x, y + 14, 11, 4.2);
  ctx.fill();
  if (!seated) {
    ctx.strokeStyle = '#33424e';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 3, y + 6);
    ctx.lineTo(x - 3 + step, y + 14);
    ctx.moveTo(x + 3, y + 6);
    ctx.lineTo(x + 3 - step, y + 14);
    ctx.stroke();
  }
  // Oilskin coat, keeper yellow.
  ctx.fillStyle = '#e0a83c';
  roundRect(ctx, x - 8, y - 7, 16, 16, 6);
  ctx.fill();
  ctx.fillStyle = '#c98f2a';
  roundRect(ctx, x - 8, y + 2, 16, 7, 4);
  ctx.fill();
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(x, y - 14, 7.2, 0, TAU);
  ctx.fill();
  // Sou'wester hat.
  ctx.fillStyle = '#b97e26';
  ellipse(ctx, x, y - 17, 10.5, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - 17, 6.4, Math.PI, TAU);
  ctx.fill();
  // Hand lantern glow while walking.
  if (!seated) {
    const lx = x + Math.cos(face) * 13;
    const ly = y + 2 + Math.sin(face) * 6;
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, 42);
    g.addColorStop(0, 'rgba(255,220,140,0.7)');
    g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, 42, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.2, 0, TAU);
    ctx.fill();
  }
}

function drawFog(ctx, view, cam, state) {
  const unlit = state.lit.filter((v) => !v).length;
  const density = state.mode === 'won'
    ? Math.max(0, 0.5 - state.dawnT * 0.22)
    : 0.10 + unlit * 0.085;
  if (density <= 0.01) return;
  ctx.save();
  for (const bank of FOG) {
    const driftX = ((bank.x + state.t * bank.drift) % (WORLD.w + 700)) - 350;
    const sx = driftX - cam.x;
    const sy = bank.y + Math.sin(state.t * 0.11 + bank.p) * 26 - cam.y;
    if (sx < -bank.rx || sx > view.w + bank.rx) continue;
    if (sy < -bank.ry || sy > view.h + bank.ry) continue;
    const g = ctx.createRadialGradient(sx, sy, 10, sx, sy, bank.rx);
    g.addColorStop(0, `rgba(207,218,222,${density})`);
    g.addColorStop(1, 'rgba(207,218,222,0)');
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1, bank.ry / bank.rx);
    ctx.translate(-sx, -sy);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, bank.rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  // Edge vignette keeps the eye centred in the murk.
  const v = ctx.createRadialGradient(
    view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.42,
    view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.78,
  );
  v.addColorStop(0, 'rgba(10,24,32,0)');
  v.addColorStop(1, `rgba(10,24,32,${0.24 + density * 0.4})`);
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.restore();
}

function drawDawnTint(ctx, view, state) {
  const dawn = dawnAmount(state);
  if (dawn <= 0.02) return;
  const g = ctx.createLinearGradient(0, 0, 0, view.h);
  g.addColorStop(0, `rgba(255,170,110,${0.20 * dawn})`);
  g.addColorStop(0.6, `rgba(255,205,140,${0.10 * dawn})`);
  g.addColorStop(1, 'rgba(255,220,170,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);
  if (state.mode === 'won') {
    const sunY = view.h * (0.62 - 0.34 * dawn);
    const g2 = ctx.createRadialGradient(view.w / 2, sunY, 8, view.w / 2, sunY, 340);
    g2.addColorStop(0, 'rgba(255,240,200,0.9)');
    g2.addColorStop(0.25, 'rgba(255,205,130,0.45)');
    g2.addColorStop(1, 'rgba(255,205,130,0)');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(view.w / 2, sunY, 340, 0, TAU);
    ctx.fill();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(7,24,34,0.66)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,230,200,0.28)';
  ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
}

function drawHud(ctx, view, state) {
  panel(ctx, 18, 16, 330, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f6efdc';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText('Fogbound Isles', 36, 46);
  // Dawn countdown bar.
  const frac = clamp(state.timeLeft / 480, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, 36, 58, 294, 10, 5);
  ctx.fill();
  const grad = ctx.createLinearGradient(36, 0, 330, 0);
  grad.addColorStop(0, '#f2a65a');
  grad.addColorStop(1, '#ffe096');
  ctx.fillStyle = grad;
  if (frac > 0) {
    roundRect(ctx, 36, 58, Math.max(10, 294 * frac), 10, 5);
    ctx.fill();
  }
  const mins = Math.floor(state.timeLeft / 60);
  const secs = Math.floor(state.timeLeft % 60);
  ctx.font = '600 15px Georgia, serif';
  ctx.fillStyle = state.timeLeft < 60 ? '#ffb59a' : '#dfe9e4';
  ctx.fillText(`dawn in ${mins}:${String(secs).padStart(2, '0')}`, 36, 90);
  // Tower pips and oil.
  for (let i = 0; i < 5; i++) {
    const x = 168 + i * 26;
    ctx.fillStyle = state.lit[i] ? '#ffd97a' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(x, 74);
    ctx.lineTo(x + 7, 90);
    ctx.lineTo(x - 7, 90);
    ctx.closePath();
    ctx.fill();
    if (state.lit[i]) {
      ctx.fillStyle = 'rgba(255,217,122,0.35)';
      ctx.beginPath();
      ctx.arc(x, 82, 13, 0, TAU);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#f6efdc';
  ctx.font = '600 16px Georgia, serif';
  ctx.fillText(`oil × ${state.oil}`, 36, 112);
  ctx.fillStyle = 'rgba(223,233,228,0.85)';
  ctx.font = '15px Georgia, serif';
  const litCount = state.lit.filter(Boolean).length;
  ctx.fillText(`towers ${litCount}/5 · bottles ${state.bottlesFound}/8`, 118, 112);
  // Hull, only worth showing once it matters or while sailing.
  if (state.player.sailing || state.hull < 100) {
    panel(ctx, 18, 132, 330, 44);
    ctx.fillStyle = '#dfe9e4';
    ctx.font = '600 14px Georgia, serif';
    ctx.fillText('hull', 36, 159);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, 82, 148, 248, 10, 5);
    ctx.fill();
    ctx.fillStyle = state.hull > 35 ? '#7fd1a8' : '#e87a5a';
    roundRect(ctx, 82, 148, Math.max(6, 248 * clamp(state.hull / 100, 0, 1)), 10, 5);
    ctx.fill();
  }
  // Objective, top centre.
  ctx.textAlign = 'center';
  ctx.font = 'italic 600 18px Georgia, serif';
  ctx.fillStyle = 'rgba(7,24,34,0.55)';
  const objective = objectiveText(state);
  const w = ctx.measureText(objective).width + 44;
  panel(ctx, view.w / 2 - w / 2, 16, w, 42);
  ctx.fillStyle = '#f6efdc';
  ctx.fillText(objective, view.w / 2, 43);
  // Controls hint, bottom left.
  ctx.textAlign = 'left';
  ctx.font = '14px Georgia, serif';
  ctx.fillStyle = 'rgba(240,246,246,0.66)';
  ctx.fillText('WASD / arrows move · E talk & light · M chart · click sets a course', 20, view.h - 18);
}

function objectiveText(state) {
  const lit = state.lit.filter(Boolean).length;
  if (lit === 5) return 'All five towers burn — dawn is coming.';
  if (state.oil === 0) return `Find lamp oil, then light the towers (${lit}/5 lit)`;
  const next = ISLANDS[state.lit.findIndex((v) => !v)];
  return `Light the tower on ${next.name} (${lit}/5 lit)`;
}

export function chartRect(view) {
  const w = Math.min(view.w - 140, 980);
  const h = w * (WORLD.h / WORLD.w);
  return { x: (view.w - w) / 2, y: (view.h - h) / 2, w, h };
}

export function chartToWorld(view, sx, sy) {
  const r = chartRect(view);
  return {
    x: ((sx - r.x) / r.w) * WORLD.w,
    y: ((sy - r.y) / r.h) * WORLD.h,
  };
}

function drawChartContents(ctx, rect, state, detailed) {
  const sx = (x) => rect.x + (x / WORLD.w) * rect.w;
  const sy = (y) => rect.y + (y / WORLD.h) * rect.h;
  const scale = rect.w / WORLD.w;
  ctx.save();
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, detailed ? 16 : 10);
  ctx.clip();
  const g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  g.addColorStop(0, '#123c50');
  g.addColorStop(1, '#1a5468');
  ctx.fillStyle = g;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  // Currents.
  for (const c of CURRENTS) {
    ctx.fillStyle = 'rgba(150,210,225,0.13)';
    roundRect(ctx, sx(c.x), sy(c.y), c.w * scale, c.h * scale, 18);
    ctx.fill();
    if (detailed) {
      ctx.strokeStyle = 'rgba(190,232,246,0.65)';
      ctx.lineWidth = 2;
      drawArrow(ctx, sx(c.x + c.w / 2), sy(c.y + c.h / 2), Math.atan2(c.dy, c.dx), 34);
    }
  }
  // Lanes.
  ctx.strokeStyle = 'rgba(240,230,200,0.5)';
  ctx.lineWidth = detailed ? 2.2 : 1.4;
  ctx.setLineDash([3, 8]);
  for (const [a, b] of LANES) {
    ctx.beginPath();
    ctx.moveTo(sx(ISLANDS[a].x), sy(ISLANDS[a].y));
    ctx.quadraticCurveTo(
      sx((ISLANDS[a].x + ISLANDS[b].x) / 2),
      sy((ISLANDS[a].y + ISLANDS[b].y) / 2 - 60),
      sx(ISLANDS[b].x), sy(ISLANDS[b].y),
    );
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Reefs as warning dots.
  ctx.fillStyle = 'rgba(20,30,40,0.75)';
  for (const reef of REEFS) {
    ctx.beginPath();
    ctx.arc(sx(reef.x), sy(reef.y), Math.max(1.6, reef.r * scale * 0.8), 0, TAU);
    ctx.fill();
  }
  // Islands and towers.
  ISLANDS.forEach((island, idx) => {
    ctx.fillStyle = '#e3cb96';
    ellipse(ctx, sx(island.x), sy(island.y), island.r * scale, island.r * 0.82 * scale);
    ctx.fill();
    ctx.fillStyle = `hsl(${island.hue} 38% ${state.lit[idx] ? 42 : 34}%)`;
    ellipse(ctx, sx(island.x), sy(island.y), island.r * 0.86 * scale, island.r * 0.7 * scale);
    ctx.fill();
    const lp = lighthousePos(island);
    if (state.lit[idx]) {
      const glow = ctx.createRadialGradient(sx(lp.x), sy(lp.y), 2, sx(lp.x), sy(lp.y), detailed ? 60 : 26);
      glow.addColorStop(0, 'rgba(255,224,150,0.8)');
      glow.addColorStop(1, 'rgba(255,224,150,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx(lp.x), sy(lp.y), detailed ? 60 : 26, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = state.lit[idx] ? '#ffd97a' : '#5a6a74';
    ctx.beginPath();
    ctx.arc(sx(lp.x), sy(lp.y), detailed ? 6 : 3.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (detailed) {
      ctx.font = '600 16px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(7,24,34,0.65)';
      ctx.fillText(island.name, sx(island.x) + 1, sy(island.y) + island.r * 0.82 * scale + 19);
      ctx.fillStyle = '#f6efdc';
      ctx.fillText(island.name, sx(island.x), sy(island.y) + island.r * 0.82 * scale + 18);
    }
  });
  // Waypoint and route.
  if (state.waypoint) {
    ctx.strokeStyle = 'rgba(255,224,150,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(sx(state.player.x), sy(state.player.y));
    ctx.lineTo(sx(state.waypoint.x), sy(state.waypoint.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(sx(state.waypoint.x), sy(state.waypoint.y), detailed ? 8 : 5, 0, TAU);
    ctx.stroke();
  }
  // Keeper.
  const px = sx(state.player.x);
  const py = sy(state.player.y);
  ctx.fillStyle = '#fff6dd';
  ctx.beginPath();
  ctx.arc(px, py, detailed ? 6.5 : 4.4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#b97e26';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = '#fff6dd';
  ctx.lineWidth = 2.4;
  drawArrow(ctx, px + Math.cos(state.player.face) * 13, py + Math.sin(state.player.face) * 13, state.player.face, detailed ? 17 : 12);
  ctx.restore();
  ctx.strokeStyle = 'rgba(240,230,200,0.4)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, detailed ? 16 : 10);
  ctx.stroke();
}

function drawMinimap(ctx, view, state) {
  const w = 252;
  const h = w * (WORLD.h / WORLD.w);
  const rect = { x: view.w - w - 18, y: 16, w, h };
  panel(ctx, rect.x - 8, rect.y - 8, w + 16, h + 34);
  drawChartContents(ctx, rect, state, false);
  ctx.font = '600 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(246,239,220,0.9)';
  ctx.fillText('the fog sea · M for chart', rect.x + w / 2, rect.y + h + 19);
}

function drawChart(ctx, view, state) {
  ctx.fillStyle = 'rgba(5,18,26,0.72)';
  ctx.fillRect(0, 0, view.w, view.h);
  const rect = chartRect(view);
  panel(ctx, rect.x - 14, rect.y - 52, rect.w + 28, rect.h + 96);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6efdc';
  ctx.font = '700 26px Georgia, serif';
  ctx.fillText('Chart of the Fog Sea', view.w / 2, rect.y - 18);
  drawChartContents(ctx, rect, state, true);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = 'rgba(246,239,220,0.85)';
  ctx.fillText('click the chart to set a course · M or Esc to close', view.w / 2, rect.y + rect.h + 32);
}

function drawWaypointArrow(ctx, view, cam, state) {
  if (!state.waypoint || state.chartOpen) return;
  const sx = state.waypoint.x - cam.x;
  const sy = state.waypoint.y - cam.y;
  if (sx > 40 && sx < view.w - 40 && sy > 40 && sy < view.h - 40) return;
  const cx = view.w / 2;
  const cy = view.h / 2;
  const ang = Math.atan2(sy - cy, sx - cx);
  const ex = clamp(sx, 56, view.w - 56);
  const ey = clamp(sy, 84, view.h - 70);
  const dist = Math.round(Math.hypot(state.waypoint.x - state.player.x, state.waypoint.y - state.player.y) / 10);
  ctx.save();
  ctx.translate(ex, ey);
  ctx.fillStyle = 'rgba(7,24,34,0.7)';
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,224,150,0.8)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.strokeStyle = '#ffe096';
  ctx.lineWidth = 3;
  drawArrow(ctx, 0, -4, ang, 24);
  ctx.font = '600 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6efdc';
  ctx.fillText(`${dist}m`, 0, 19);
  ctx.restore();
}

function drawToast(ctx, view, state) {
  if (!state.toast || state.t > state.toast.until) return;
  const fade = clamp((state.toast.until - state.t) / 0.6, 0, 1);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = 'italic 18px Georgia, serif';
  const lines = wrapText(ctx, state.toast.text, 620);
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 48;
  const h = lines.length * 25 + 30;
  const x = view.w / 2 - w / 2;
  const y = view.h - h - 56;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6efdc';
  lines.forEach((line, i) => ctx.fillText(line, view.w / 2, y + 34 + i * 25));
  ctx.restore();
}

function drawPrompt(ctx, view, state) {
  if (!state.prompt) return;
  ctx.save();
  ctx.font = '600 17px Georgia, serif';
  const w = ctx.measureText(state.prompt).width + 42;
  panel(ctx, view.w / 2 - w / 2, view.h - 118, w, 40);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(state.prompt, view.w / 2, view.h - 92);
  ctx.restore();
}

function drawTitle(ctx, view, state) {
  const g = ctx.createLinearGradient(0, 0, 0, view.h);
  g.addColorStop(0, 'rgba(6,20,30,0.30)');
  g.addColorStop(0.55, 'rgba(6,20,30,0.08)');
  g.addColorStop(1, 'rgba(6,20,30,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,233,176,0.95)';
  ctx.font = '600 19px Georgia, serif';
  ctx.fillText('·  T H E   F O G   S E A  ·', view.w / 2, view.h * 0.20);
  ctx.font = '700 84px Georgia, serif';
  ctx.fillStyle = 'rgba(6,20,30,0.65)';
  ctx.fillText('Fogbound Isles', view.w / 2 + 3, view.h * 0.20 + 88);
  ctx.fillStyle = '#f8f1de';
  ctx.fillText('Fogbound Isles', view.w / 2, view.h * 0.20 + 85);
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillStyle = 'rgba(240,246,246,0.94)';
  ctx.fillText('Five lighthouses have gone dark. Sail the fog sea, gather lamp oil,', view.w / 2, view.h * 0.20 + 128);
  ctx.fillText('and light every tower before the dawn bell rings.', view.w / 2, view.h * 0.20 + 156);
  const pulse = 0.72 + 0.28 * Math.sin(state.t * 2.6);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.font = '700 25px Georgia, serif';
  ctx.fillStyle = '#ffe096';
  ctx.fillText('Press Enter or click to set sail', view.w / 2, view.h * 0.74);
  ctx.restore();
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = 'rgba(240,246,246,0.82)';
  ctx.fillText('WASD / arrows — walk & sail      E — talk, light towers      M — chart      Click — set a course', view.w / 2, view.h * 0.74 + 42);
  ctx.fillText('Walk the isles, sail the channels, ride the tides, mind the reefs. Eight minutes to dawn.', view.w / 2, view.h * 0.74 + 70);
}

function drawEnd(ctx, view, state, won) {
  const g = ctx.createLinearGradient(0, 0, 0, view.h);
  g.addColorStop(0, won ? 'rgba(70,40,30,0.18)' : 'rgba(6,18,26,0.55)');
  g.addColorStop(1, won ? 'rgba(40,26,26,0.42)' : 'rgba(6,18,26,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.font = '700 68px Georgia, serif';
  ctx.fillStyle = 'rgba(6,20,30,0.6)';
  const title = won ? 'Dawn over the Fog Sea' : 'The Fog Keeps the Sea';
  ctx.fillText(title, view.w / 2 + 3, view.h * 0.34 + 3);
  ctx.fillStyle = won ? '#fff3d6' : '#dfe9e4';
  ctx.fillText(title, view.w / 2, view.h * 0.34);
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillStyle = 'rgba(246,244,236,0.95)';
  const lines = won
    ? [
      'All five towers burn, the ninth bell rings, and the fog lets go of the water.',
      `Time to spare ${formatTime(state.timeLeft)} · bottles found ${state.bottlesFound}/8 · hull ${Math.round(state.hull)}%`,
    ]
    : [
      state.loseReason === 'hull'
        ? 'The reefs took the boat. The towers wait for another keeper.'
        : 'Dawn came grey and silent, with towers still dark in the murk.',
      `Towers lit ${state.lit.filter(Boolean).length}/5 · bottles found ${state.bottlesFound}/8`,
    ];
  lines.forEach((line, i) => ctx.fillText(line, view.w / 2, view.h * 0.34 + 48 + i * 32));
  const pulse = 0.72 + 0.28 * Math.sin(state.t * 2.6);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.font = '700 24px Georgia, serif';
  ctx.fillStyle = '#ffe096';
  ctx.fillText('Press R to sail again', view.w / 2, view.h * 0.66);
  ctx.restore();
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function mix(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
  return `rgb(${r},${g},${bl})`;
}
