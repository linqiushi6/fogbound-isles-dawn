// Fogbound Isles — world data and geography helpers.
// The fog sea: five islands, five dark lighthouses, one small boat, and a
// dawn that is eight minutes away. Everything here is plain data plus the
// few questions the rest of the game asks about the map.

export const WORLD = { w: 2600, h: 1700 };

// Deterministic scatter so every visit (and every screenshot) sees the
// same reefs, pines and foam.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Each island carries one lighthouse. `light` is the tower's offset from
// the island centre; `hue` tints its grass so the five isles read apart
// on the chart and in the fog.
export const ISLANDS = [
  { name: 'Ember Cay', x: 430, y: 1190, r: 195, hue: 96, light: { dx: -60, dy: -95 } },
  { name: 'Gullrock', x: 780, y: 500, r: 165, hue: 130, light: { dx: 55, dy: -70 } },
  { name: 'Tidemother Isle', x: 1360, y: 920, r: 235, hue: 78, light: { dx: -110, dy: -120 } },
  { name: 'Brine Hollow', x: 1960, y: 470, r: 175, hue: 155, light: { dx: 70, dy: -60 } },
  { name: 'Last Light', x: 2190, y: 1260, r: 205, hue: 45, light: { dx: 40, dy: -110 } },
];

export function lighthousePos(island) {
  return { x: island.x + island.light.dx, y: island.y + island.light.dy };
}

// Lamp oil: one flask lights one tower. Seven exist for five towers, so a
// missed flask is a detour, not a dead end. Two float in risky water.
export const OIL_FLASKS = [
  { x: 520, y: 1300 },   // Ember Cay shore, near the start
  { x: 700, y: 610 },    // Gullrock south beach
  { x: 1180, y: 760 },   // drifting off Tidemother's west point
  { x: 1470, y: 1080 },  // Tidemother village green
  { x: 1760, y: 700 },   // open water, reef country
  { x: 2050, y: 580 },   // Brine Hollow east shore
  { x: 2070, y: 1140 },  // Last Light west beach
];

// Drift bottles: eight scraps of the keeper's log, washed up around the sea.
export const BOTTLES = [
  { x: 640, y: 1010, text: 'Log, day 1: the fog came in like a held breath. Five towers, and not one of them lit.' },
  { x: 1010, y: 640, text: 'Log, day 2: oil keeps in the shallows. Mind the black rocks — they bite hulls.' },
  { x: 1240, y: 1180, text: 'Log, day 3: the tide runs north past Tidemother. Ride it, do not fight it.' },
  { x: 1620, y: 560, text: 'Log, day 4: gulls nest on Gullrock. They know the way home even in this.' },
  { x: 1830, y: 980, text: 'Log, day 5: every tower lit thins the fog. You can feel the sea remember the sky.' },
  { x: 2260, y: 820, text: 'Log, day 6: Brine Hollow folk leave oil by the east shore for whoever still sails.' },
  { x: 1980, y: 1400, text: 'Log, day 7: Last Light is named for the order we light them. Or the hope.' },
  { x: 350, y: 820, text: 'Log, day 8: if you are reading this, the dawn is yours to bring back. Sail.' },
];

// Islanders. Talking is optional; each one points at something real.
export const NPCS = [
  { x: 470, y: 1245, name: 'Old Maren', color: '#e8b04b', line: 'Maren: "Oil by the south shore, keeper. Light Ember first — it is closest to your heart."', island: 0 },
  { x: 815, y: 545, name: 'Pip', color: '#7fd1c0', line: 'Pip: "I counted the gulls twice. They are waiting for the lights like the rest of us."', island: 1 },
  { x: 1330, y: 985, name: 'Sister Vale', color: '#d97b8f', line: 'Sister Vale: "The tide north of here runs strong. Let it carry you to Brine Hollow."', island: 2 },
  { x: 1425, y: 880, name: 'Tomas', color: '#8fb8e8', line: 'Tomas: "Reefs hide under the foam. Slow down where the water turns white."', island: 2 },
  { x: 1915, y: 520, name: 'Wren', color: '#b8e87f', line: 'Wren: "We leave oil on the east shore. Take it. Bring the dawn, that is payment enough."', island: 3 },
  { x: 2145, y: 1320, name: 'The Keeper', color: '#f2ead8', line: 'The Keeper: "Last Light last, as always. Ring the ninth bell for me when it burns."', island: 4 },
];

// Tide currents: rectangles of moving water. Sailing inside one adds its
// push to the boat; the chart draws them as pale arrows.
export const CURRENTS = [
  { x: 1150, y: 380, w: 340, h: 300, dx: 55, dy: -95, label: 'north tide' },
  { x: 900, y: 1150, w: 420, h: 260, dx: 105, dy: -25, label: 'east drift' },
  { x: 2050, y: 760, w: 300, h: 340, dx: -30, dy: 105, label: 'south run' },
];

// Reef clusters: seeded scatter in the channels, kept off the beaches so
// landings stay fair. A reef is a circle the hull can strike.
export const REEFS = (() => {
  const rng = makeRng(20261224);
  const reefs = [];
  let guard = 0;
  while (reefs.length < 30 && guard++ < 4000) {
    const x = 140 + rng() * (WORLD.w - 280);
    const y = 140 + rng() * (WORLD.h - 280);
    const clear = ISLANDS.every((i) => Math.hypot(x - i.x, y - i.y) > i.r + 95);
    const apart = reefs.every((r) => Math.hypot(x - r.x, y - r.y) > 150);
    if (clear && apart) reefs.push({ x, y, r: 26 + rng() * 30, seed: rng() * 1000 });
  }
  return reefs;
})();

// Pines and rocks per island, seeded once.
export const TREES = (() => {
  const rng = makeRng(777);
  const trees = [];
  for (const island of ISLANDS) {
    const count = Math.round(island.r / 9);
    for (let n = 0; n < count; n++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * island.r * 0.72;
      const x = island.x + Math.cos(a) * d;
      const y = island.y + Math.sin(a) * d * 0.82;
      const lp = lighthousePos(island);
      if (Math.hypot(x - lp.x, y - lp.y) < 58) continue;
      trees.push({ x, y, s: 0.75 + rng() * 0.7, tone: rng() });
    }
  }
  return trees;
})();

// The dotted sailing lanes the chart suggests between neighbouring isles.
export const LANES = [
  [0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [2, 4],
];

// How "land" a point is: 1 deep inside an island, 0 open sea. The shore
// band between is where the keeper steps between boat and beach.
export function landness(x, y) {
  let best = 0;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, (y - island.y) / 0.82);
    const t = 1 - d / island.r;
    if (t > best) best = t;
  }
  return best;
}

export function nearestIsland(x, y) {
  let best = null;
  let bestD = Infinity;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, y - island.y) - island.r;
    if (d < bestD) { bestD = d; best = island; }
  }
  return best;
}

export function currentAt(x, y) {
  for (const c of CURRENTS) {
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return c;
  }
  return null;
}
