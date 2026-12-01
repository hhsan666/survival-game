// What Tamsin builds and how it behaves: fires that burn fuel and push back the dark, walls that hold,
// snares that bite, racks that dry eels, and the hut that keeps the rain off.
import { FIRE, WORLD } from './config.js';
import { BUILD_BY_ID } from './items.js';
import { isWater } from './world.js';

const LIGHTS = { campfire: 150, brazier: 200, lantern: 110 };
const BLOCKERS = new Set(['palisade', 'stakes', 'hut']);

export function createStructure(id, x) {
  const def = BUILD_BY_ID[id];
  const s = { id, x, hp: def.hp, maxHp: def.hp, age: 0, flare: 0, hitFlash: 0 };
  if (id === 'campfire') s.fuel = 140;
  if (id === 'brazier') s.fuel = 160;
  if (id === 'lantern') s.fuel = 300;
  if (id === 'rack') s.drying = [];
  if (id === 'snare') s.armed = true;
  return s;
}

/** Why a build cannot stand at x, or null when it can. */
export function placementProblem(run, id, x) {
  const def = BUILD_BY_ID[id];
  if (x < WORLD.edgeMargin || x > run.fen.width - WORLD.edgeMargin) return 'too close to the edge of the fen';
  if (isWater(run.fen, x - def.width / 2) || isWater(run.fen, x + def.width / 2)) return 'the ground is under water';
  for (const s of run.structures) {
    const other = BUILD_BY_ID[s.id];
    if (Math.abs(s.x - x) < (other.width + def.width) / 2 - 4) return `too close to the ${other.id === 'hut' ? 'hut' : other.id}`;
  }
  return null;
}

export function isLit(s) {
  return (s.id === 'campfire' || s.id === 'brazier' || s.id === 'lantern') && s.fuel > 0;
}

/** Light radius of a structure now: fires grow with their fuel and flare when stoked. */
export function lightRadius(s, bonus = 1) {
  if (!isLit(s)) return 0;
  const base = LIGHTS[s.id];
  if (s.id === 'lantern') return base;
  const fuelPart = Math.min(1, s.fuel / FIRE.maxFuel);
  return (base * (0.62 + FIRE.fuelRadius * fuelPart) + s.flare * 60) * bonus;
}

/** Every light in the fen this step, the torch in Tamsin's hand included. */
export function lightSources(run) {
  const out = [];
  for (const s of run.structures) {
    const r = lightRadius(s, s.id === 'lantern' ? 1 : run.fireBonus);
    if (r > 0) out.push({ x: s.x, r, kind: s.id, s });
  }
  if (run.player.torchLit) out.push({ x: run.player.x, r: 115, kind: 'torch' });
  return out;
}

/** How strongly a point is lit by fire (0..1), used for warmth and for hounds' fear. */
export function fireLightAt(run, x) {
  let best = 0;
  for (const l of lightSources(run)) {
    const d = Math.abs(l.x - x);
    if (d < l.r) best = Math.max(best, 1 - d / l.r);
  }
  return best;
}

export function nearestLitFire(run, x, within) {
  let best = null;
  for (const s of run.structures) {
    if ((s.id === 'campfire' || s.id === 'brazier') && s.fuel > 0 && Math.abs(s.x - x) <= within) {
      if (!best || Math.abs(s.x - x) < Math.abs(best.x - x)) best = s;
    }
  }
  return best;
}

/** The first wall standing between two points, nearest to `from`. */
export function wallBetween(run, from, to) {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  let best = null;
  for (const s of run.structures) {
    if (!BLOCKERS.has(s.id) || s.hp <= 0) continue;
    if (s.x > lo && s.x < hi && (!best || Math.abs(s.x - from) < Math.abs(best.x - from))) best = s;
  }
  return best;
}

/** Fuel burns (faster in rain unless it is the brazier; a lantern only from dusk to dawn), racks dry, flares fade. */
export function tickStructures(run, dt, raining) {
  const dark = run.clock.isNight || run.clock.phase === 'dusk';
  for (const s of run.structures) {
    s.age += dt;
    s.flare = Math.max(0, s.flare - dt * 0.8);
    s.hitFlash = Math.max(0, s.hitFlash - dt * 3);
    if (s.fuel !== undefined && s.fuel > 0) {
      const rate = s.id === 'lantern' ? (dark ? 1 : 0) : FIRE.burnRate * (raining && s.id === 'campfire' ? FIRE.rainBurnFactor : 1);
      s.fuel = Math.max(0, s.fuel - rate * dt);
      if (s.fuel === 0) run.events.push({ t: run.time, kind: 'fire-out', text: `${s.id === 'lantern' ? 'Lantern' : 'Fire'} went out` });
    }
    if (s.drying) {
      for (const d of s.drying) d.t = Math.min(40, d.t + dt);
    }
  }
  run.structures = run.structures.filter((s) => s.hp > 0 || s.id === 'snare');
}

/** Refill a lantern with resin: it burns 300 s of dark. */
export function refillLantern(s) {
  s.fuel = 300;
  s.flare = 1;
  return 300;
}

/** Feed a fire: wood adds 60 s, peat 150 s; a brazier takes peat only. */
export function stokeFire(s, fuelId) {
  if (s.id === 'brazier' && fuelId !== 'peat') return 0;
  const add = fuelId === 'peat' ? 150 : 60;
  s.fuel = Math.min(FIRE.maxFuel, s.fuel + add);
  s.flare = 1;
  return add;
}

export function damageStructure(run, s, amount, by) {
  s.hp = Math.max(0, s.hp - amount);
  s.hitFlash = 1;
  if (s.hp === 0) {
    run.events.push({ t: run.time, kind: 'breach', text: `${BUILD_BY_ID[s.id] ? s.id : 'wall'} torn down by ${by}`, x: s.x });
    if (!run.banner || run.banner.t < 1) run.banner = { text: 'WALL DOWN', sub: `Your ${s.id} was torn down by ${by}`, t: 3 };
    run.stats.breaches += 1;
    if (run.nightLog?.length && run.clock?.isNight) run.nightLog.at(-1).breaches += 1;
  }
}
