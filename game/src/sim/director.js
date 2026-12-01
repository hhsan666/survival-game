// The night director: who comes each night and when, the dusk choice, the run's timeline, and why a run fell.
import { DAY } from './config.js';
import { ITEMS, countItem, removeItems, addItem, BUILD_BY_ID } from './items.js';
import { spawnCreature, BESTIARY } from './creatures.js';
import { regrowNodes } from './world.js';
import { stokeFire } from './structures.js';

/** The hunters of night n: [{kind, at (0..1 through the night), side}]. */
export function planNight(camp, n, rng) {
  const out = [];
  const hounds = Math.min(7, 1 + Math.floor(n * (0.7 + camp.diff * 0.9)) + (camp.diff > 0.5 ? 1 : 0));
  for (let i = 0; i < hounds; i += 1) out.push({ kind: 'hound', at: 0.04 + (i / hounds) * 0.5 + rng.range(0, 0.06), side: i % 2 ? 1 : -1 });
  const wisps = Math.floor(camp.wisps * (n >= 2 ? 1 : 0.5) + rng.range(0, 0.99));
  for (let i = 0; i < wisps; i += 1) out.push({ kind: 'wisp', at: rng.range(0.05, 0.6), side: 1 });
  if (n >= camp.stalkerFrom) out.push({ kind: 'stalker', at: 0.25 + rng.range(0, 0.15), side: rng.chance(0.5) ? 1 : -1 });
  return out.sort((a, b) => a.at - b.at);
}

/** What the night forecast card says about tonight. */
export function forecastLine(plan) {
  const count = {};
  for (const s of plan) count[s.kind] = (count[s.kind] ?? 0) + 1;
  return Object.entries(count).map(([k, n]) => `${n} ${BESTIARY[k].name}${n > 1 ? 's' : ''}`).join(' · ');
}

/**
 * The dusk choice: three ways to spend the last light, each with its cost and its risk. Every option
 * spends one thing to save another, and says the odds before you pick.
 */
export function duskChoices(run) {
  const walls = run.structures.filter((s) => s.id === 'palisade' || s.id === 'stakes' || s.id === 'hut');
  const fire = run.structures.find((s) => (s.id === 'campfire' || s.id === 'brazier'));
  const safe = walls.length
    ? { key: 1, risk: 'SAFE', title: 'Shore up the walls', cost: { wood: 3 }, gain: `+40 HP to ${walls.length} wall${walls.length > 1 ? 's' : ''}`, odds: 'No risk', apply: () => walls.forEach((w) => { w.hp = Math.min(w.maxHp + 40, w.hp + 40); w.maxHp = Math.max(w.maxHp, w.hp); }) }
    : { key: 1, risk: 'SAFE', title: 'Stack dry firewood', cost: { wood: 3 }, gain: fire ? 'Fire +180 s of fuel' : 'Next fire starts with +180 s', odds: 'No risk', apply: () => { if (fire) fire.fuel = Math.min(300, fire.fuel + 180); else run.drywood = (run.drywood ?? 0) + 180; } };
  const forage = {
    key: 2, risk: 'RISKY', title: 'Last forage at the far bank', cost: { stamina: 30 }, gain: '+3 berries, +1 eel', odds: '60%: one more hound tonight',
    apply: () => {
      addItem(run.satchel, 'berries', 3, 20);
      addItem(run.satchel, 'eel', 1, 20);
      run.vitals.stamina = Math.max(0, run.vitals.stamina - 30);
      if (run.rng.chance(0.6)) {
        run.tonight.push({ kind: 'hound', at: 0.12, side: -1 });
        run.tonight.sort((a, b) => a.at - b.at);
        return 'A hound caught your scent (+1 tonight)';
      }
      return 'Slipped back unseen';
    },
  };
  const bank = {
    key: 3, risk: 'GAMBLE', title: 'Bank the fire high', cost: { peat: 2 }, gain: 'Fire +300 s · light +35%', odds: 'Draws 2 more wisps',
    apply: () => {
      if (fire) stokeFire(fire, 'peat');
      if (fire) fire.fuel = 300;
      run.fireBonus = 1.35;
      run.tonight.push({ kind: 'wisp', at: 0.2, side: 1 }, { kind: 'wisp', at: 0.35, side: 1 });
      run.tonight.sort((a, b) => a.at - b.at);
      return 'The fire roars; something pale gathers over the pools';
    },
  };
  return [safe, forage, bank].map((c) => ({ ...c, affordable: canPay(run, c.cost) }));
}

function canPay(run, cost) {
  return Object.entries(cost).every(([k, n]) => (k === 'stamina' ? run.vitals.stamina >= n : countItem(run.satchel, k) >= n));
}

export function takeDuskChoice(run, index) {
  if (index === 'skip' && run.dusk) {
    run.events.push({ t: run.time, kind: 'choice', text: 'Kept the last light for the camp' });
    run.stats.choices.push('NONE');
    run.dusk = null;
    return true;
  }
  const choice = run.dusk?.choices[index];
  if (!choice || !choice.affordable) return false;
  const items = Object.fromEntries(Object.entries(choice.cost).filter(([k]) => k !== 'stamina'));
  if (!removeItems(run.satchel, items)) return false;
  const outcome = choice.apply() || choice.gain;
  run.events.push({ t: run.time, kind: 'choice', text: `${choice.title}: ${outcome}` });
  run.dusk.taken = { choice, outcome };
  run.lastChoice = { night: run.dusk.night, risk: choice.risk, title: choice.title, cost: choice.cost, gain: choice.gain, odds: choice.odds, outcome };
  run.stats.choices.push(choice.risk);
  run.dusk = null;
  return true;
}

/** Spawns, dusk, dawn and the timeline: called once per step after the clock moves. */
export function tickDirector(run, prevClock, clock) {
  if (clock.phase === 'dusk' && prevClock.phase === 'day' && !run.duskAsked) {
    run.duskAsked = true;
    run.tonight = planNight(run.camp, clock.day, run.rng);
    run.dusk = { choices: duskChoices(run), forecast: forecastLine(run.tonight), night: clock.day };
    run.events.push({ t: run.time, kind: 'dusk', text: `Dusk of day ${clock.day}: ${run.dusk.forecast}` });
  }
  if (clock.isNight && !prevClock.isNight) {
    if (!run.tonight) run.tonight = planNight(run.camp, clock.day, run.rng);
    run.nightStartedAt = run.time;
    run.nightLog.push({ night: clock.day, hunters: 0, hits: 0, damage: 0, breaches: 0, darkSeconds: 0, survived: false });
    run.events.push({ t: run.time, kind: 'night', text: `Night ${clock.day} falls` });
    run.banner = { text: `NIGHT ${clock.day}`, sub: forecastLine(run.tonight), t: 3.2 };
    if (run.dusk) run.dusk = null;
  }
  if (clock.isNight && run.tonight) {
    const nightFrac = (run.time - run.nightStartedAt) / ((DAY.nightEnd - DAY.nightStart) * DAY.seconds);
    while (run.tonight.length && run.tonight[0].at <= nightFrac) {
      const s = run.tonight.shift();
      const p = run.player.x;
      const x = s.kind === 'wisp' ? nearestPoolX(run, p) : Math.max(40, Math.min(run.fen.width - 40, p + s.side * run.rng.range(560, 760)));
      spawnCreature(run, s.kind, x);
      if (run.nightLog.length) run.nightLog.at(-1).hunters += 1;
    }
    const fireLit = run.structures.some((s) => (s.id === 'campfire' || s.id === 'brazier') && s.fuel > 0);
    if (!fireLit) {
      run.stats.darkNight = true;
      if (run.nightLog.length) run.nightLog.at(-1).darkSeconds += 1 / 60;
    }
  }
  if (prevClock.isNight && !clock.isNight) {
    run.stats.nightsSurvived += 1;
    if (run.nightLog.length) run.nightLog.at(-1).survived = true;
    run.tonight = null;
    run.duskAsked = false;
    run.fireBonus = 1;
    regrowNodes(run.fen);
    run.events.push({ t: run.time, kind: 'dawn', text: `Dawn — night ${prevClock.night} survived` });
    if (run.stats.nightsSurvived >= run.camp.nights) {
      run.won = true;
      run.over = true;
    } else run.banner = { text: `DAY ${clock.day}`, sub: `${run.camp.nights - run.stats.nightsSurvived} night${run.camp.nights - run.stats.nightsSurvived > 1 ? 's' : ''} to go`, t: 2.6 };
  }
  if (run.time - (run.timeline.at(-1)?.t ?? -9) >= 1.5) {
    run.timeline.push({ t: run.time, health: run.vitals.health, hunger: run.vitals.hunger, warmth: run.vitals.warmth, night: clock.isNight });
  }
}

function nearestPoolX(run, x) {
  let best = run.fen.pools[0];
  for (const p of run.fen.pools) if (Math.abs((p.x0 + p.x1) / 2 - x) < Math.abs((best.x0 + best.x1) / 2 - x)) best = p;
  return best ? (best.x0 + best.x1) / 2 : x + 400;
}

const CAUSES = {
  hound: { title: 'Torn down by Gloamhounds', short: 'Gloamhounds' },
  hog: { title: 'Gored by a Bramblehog', short: 'Bramblehog' },
  stalker: { title: 'Struck down by the Reedstalker', short: 'Reedstalker' },
  starve: { title: 'Starved in the fen', short: 'Hunger' },
  cold: { title: 'Froze where the fire died', short: 'Cold' },
  leech: { title: 'Bled out to the peat leeches', short: 'Leeches' },
  sour: { title: 'Sickened by raw eel', short: 'Raw eel' },
};

/** Why the run fell, in numbers, and what to do differently: shown on the results card. */
export function analyzeFall(run) {
  const cause = run.vitals.lastHurtBy ?? 'hound';
  const info = CAUSES[cause] ?? CAUSES.hound;
  const s = run.stats;
  const clock = run.clock;
  const when = clock.isNight ? `night ${clock.day}` : `day ${clock.day}`;
  const lines = [];
  const fixes = [];
  const meals = s.meals;
  const neededMeals = Math.max(2, Math.ceil((run.time / 240) * 2.6));
  const fires = run.structures.filter((x) => x.id === 'campfire' || x.id === 'brazier');
  const fuel = fires.reduce((a, f) => a + f.fuel, 0);
  const walls = run.structures.filter((x) => x.id === 'palisade' || x.id === 'stakes');
  if (cause === 'hound' || cause === 'stalker' || cause === 'hog') {
    lines.push(`${s.hitsTaken} hits taken, ${Math.round(s.damageTaken)} damage · pack of ${s.maxPack} at once`);
    lines.push(`Fire fuel at the end: ${Math.round(fuel)} s · walls standing: ${walls.length} · ${s.breaches} breached`);
    if (fuel < 30) fixes.push('Stack 2 peat by the fire before dusk: a fed fire keeps lone hounds out');
    if (s.breaches > 0) fixes.push(`${s.breaches} wall${s.breaches > 1 ? 's' : ''} fell: take the SAFE dusk choice (Wood 3 → +40 HP each)`);
    if (walls.length < 2) fixes.push('Raise a Stake Wall each side of camp (Wood 4, Flint 1): gnawing hounds bleed on it');
    if (s.maxPack >= 3) fixes.push(`A pack of ${s.maxPack} ignores firelight: meet it with the torch (FLEE 3 s) between two walls`);
    if (!s.torchUsed) fixes.push('Craft a Pitch Torch (Wood 1, Resin 1): one swing sends a hound fleeing');
    if (cause === 'hog') fixes.push('Step aside when a hog lowers its head: its charge runs straight');
  } else if (cause === 'starve') {
    lines.push(`Ate ${meals} meal${meals === 1 ? '' : 's'}; ${neededMeals} needed by ${when}`);
    lines.push(`Food in the satchel at the end: ${foodValue(run)} hunger`);
    fixes.push('Build a Drying Rack near the pools and keep 3 dried eels for the night');
    fixes.push('Roast eels at the fire: 32 hunger each against 10 raw');
  } else if (cause === 'cold') {
    lines.push(`Warmth at 0 for ${Math.round(run.vitals.coldFor)} s · fire fuel ${Math.round(fuel)} s`);
    fixes.push('Stay in the firelight after dusk: it gives +2.6 warmth a second');
    fixes.push('Sew a Hide Cloak (2 hides, 1 rope) or raise a Reed Hut for the cold nights');
  } else if (cause === 'leech') {
    lines.push(`Waded ${Math.round(s.wadeNight)} s in the pools after dark`);
    fixes.push('Fish the eel holes by day; after dusk keep to dry ground');
  } else {
    lines.push('Raw eel took the last of your health');
    fixes.push('Cook eels at a fire first');
  }
  return { cause, title: info.title, short: info.short, when, lines, fixes: fixes.slice(0, 3) };
}

function foodValue(run) {
  let total = 0;
  for (const slot of run.satchel) if (slot && ITEMS[slot.id].food) total += ITEMS[slot.id].food * slot.n;
  return total;
}

export function buildName(id) {
  return ITEMS[id]?.name ?? BUILD_BY_ID[id]?.id ?? id;
}
