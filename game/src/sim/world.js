// The fen itself: a long strip of peat, pools and reed beds, its five zones and the things to gather.
import { WORLD } from './config.js';

export const ZONES = [
  { id: 'hummock', name: 'Stone Hummock', from: 0, to: 0.17 },
  { id: 'carr', name: 'Willow Carr', from: 0.17, to: 0.4 },
  { id: 'cut', name: 'Peat Cut', from: 0.4, to: 0.6 },
  { id: 'marsh', name: 'Reed Marsh', from: 0.6, to: 0.83 },
  { id: 'bank', name: 'Bramble Bank', from: 0.83, to: 1 },
];

/** Gatherable kinds: what they give, how long a pull takes by hand, and how a tool speeds it. */
export const NODE_KINDS = {
  willow: { name: 'Willow', gives: 'wood', amount: 6, time: 1.5, tool: 'axe', toolTime: 0.6, extra: ['resin', 0.3], regrow: 2 },
  deadfall: { name: 'Deadfall', gives: 'wood', amount: 3, time: 0.8, regrow: 1 },
  reeds: { name: 'Reed Bed', gives: 'reed', amount: 5, time: 0.55, regrow: 3 },
  peat: { name: 'Peat Bank', gives: 'peat', amount: 5, time: 1.3, tool: 'axe', toolTime: 0.8, regrow: 1 },
  rock: { name: 'Stone Outcrop', gives: 'stone', amount: 5, time: 1.7, tool: 'axe', toolTime: 0.9, extra: ['flint', 0.35], regrow: 1 },
  bramble: { name: 'Bramble', gives: 'berries', amount: 4, time: 0.6, yield: 2, regrow: 2 },
  mushrooms: { name: 'Bog Caps', gives: 'mushroom', amount: 3, time: 0.5, regrow: 2 },
  claybank: { name: 'Clay Bank', gives: 'clay', amount: 4, time: 1, regrow: 1 },
  eels: { name: 'Eel Hole', gives: 'eel', amount: 4, time: 1.4, tool: 'spear', toolTime: 0.7, odds: 0.35, toolOdds: 0.8, regrow: 2 },
};

const ZONE_NODES = {
  hummock: { rock: 6, claybank: 1, deadfall: 2, mushrooms: 1 },
  carr: { willow: 7, deadfall: 3, mushrooms: 3, bramble: 1 },
  cut: { peat: 4, reeds: 2, deadfall: 1, willow: 1 },
  marsh: { reeds: 7, claybank: 2, mushrooms: 1 },
  bank: { bramble: 6, willow: 2, rock: 1, mushrooms: 2 },
};

export function zoneAt(fen, x) {
  const f = x / fen.width;
  return ZONES.find((z) => f >= z.from && f < z.to) ?? ZONES[ZONES.length - 1];
}

/** Build a fen from the camp's seed: terrain samples, pools, and nodes kept clear of the camp clearing. */
export function createFen(rng, layout = {}) {
  const width = WORLD.width;
  const step = 16;
  const samples = [];
  const p1 = rng.range(0, 6.28), p2 = rng.range(0, 6.28), p3 = rng.range(0, 6.28);
  for (let x = 0; x <= width + step; x += step) {
    const campFlat = Math.min(1, Math.abs(x - WORLD.campX) / 260);
    const y = (Math.sin(x * 0.0021 + p1) * 12 + Math.sin(x * 0.0067 + p2) * 6 + Math.sin(x * 0.013 + p3) * 2.5) * campFlat;
    samples.push(y);
  }
  const fen = { width, step, samples, pools: [], nodes: [], nextId: 1 };
  const poolCount = layout.pools ?? 4;
  const poolSpots = [0.64, 0.72, 0.79, 0.1, 0.3, 0.88];
  for (let i = 0; i < poolCount; i += 1) {
    const cx = width * (poolSpots[i % poolSpots.length] + rng.range(-0.015, 0.015));
    const half = rng.range(70, 120);
    fen.pools.push({ x0: cx - half, x1: cx + half, depth: rng.range(34, 48) });
  }
  for (const pool of fen.pools) {
    for (let i = 0; i < samples.length; i += 1) {
      const x = i * step;
      if (x > pool.x0 - 30 && x < pool.x1 + 30) {
        const edge = Math.min(1, Math.min(x - (pool.x0 - 30), pool.x1 + 30 - x) / 50);
        samples[i] = Math.max(samples[i], WORLD.waterLevel - 10 + pool.depth * edge);
      }
    }
    addNode(fen, 'eels', (pool.x0 + pool.x1) / 2);
  }
  const density = layout.density ?? 1;
  for (const zone of ZONES) {
    for (const [kind, count] of Object.entries(ZONE_NODES[zone.id])) {
      const n = Math.max(1, Math.round(count * density));
      for (let k = 0; k < n; k += 1) {
        for (let tries = 0; tries < 30; tries += 1) {
          const x = width * rng.range(zone.from + 0.01, zone.to - 0.01);
          if (Math.abs(x - WORLD.campX) < 150) continue;
          if (isWater(fen, x) && kind !== 'claybank') continue;
          if (fen.nodes.some((o) => Math.abs(o.x - x) < 46)) continue;
          addNode(fen, kind, x);
          break;
        }
      }
    }
  }
  fen.nodes.sort((a, b) => a.x - b.x);
  return fen;
}

function addNode(fen, kind, x) {
  const def = NODE_KINDS[kind];
  fen.nodes.push({ id: fen.nextId++, kind, x, amount: def.amount, max: def.amount, shake: 0, variant: (x * 7.31) % 1 });
}

/** Ground height (y grows downward) under x, interpolated between samples. */
export function groundY(fen, x) {
  const fx = Math.max(0, Math.min(fen.width, x)) / fen.step;
  const i = Math.floor(fx);
  const t = fx - i;
  const a = fen.samples[i] ?? 0;
  const b = fen.samples[i + 1] ?? a;
  return a + (b - a) * t;
}

export function isWater(fen, x) {
  return fen.pools.some((p) => x > p.x0 && x < p.x1);
}

/** The node Tamsin can work: nearest with stock left within reach, in front of her first. */
export function nodeInReach(fen, x, facing, reach) {
  let best = null;
  let bestScore = Infinity;
  for (const node of fen.nodes) {
    if (node.amount <= 0) continue;
    const dx = node.x - x;
    if (Math.abs(dx) > reach) continue;
    const score = Math.abs(dx) + (Math.sign(dx) === facing || Math.abs(dx) < 12 ? 0 : 40);
    if (score < bestScore) {
      bestScore = score;
      best = node;
    }
  }
  return best;
}

export function gatherTime(kind, toolId) {
  const def = NODE_KINDS[kind];
  return def.tool && def.tool === toolId ? def.toolTime : def.time;
}

/** What one finished pull gives: [{id, n}] (an eel hole may give nothing). */
export function gatherYield(kind, toolId, rng) {
  const def = NODE_KINDS[kind];
  if (def.odds !== undefined) {
    const p = def.tool === toolId ? def.toolOdds : def.odds;
    return rng.chance(p) ? [{ id: def.gives, n: 1 }] : [];
  }
  const out = [{ id: def.gives, n: def.yield ?? 1 }];
  if (def.extra && rng.chance(def.extra[1])) out.push({ id: def.extra[0], n: 1 });
  return out;
}

/** Dawn regrowth: every node slowly fills back toward its stock. */
export function regrowNodes(fen) {
  for (const node of fen.nodes) {
    node.amount = Math.min(node.max, node.amount + NODE_KINDS[node.kind].regrow);
  }
}
