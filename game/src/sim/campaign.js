// The long way across the fen: four seasons of camps, the keepsakes carried between runs, and the records kept.

export const SEASONS = [
  { id: 'thaw', name: 'Thaw', weather: { drizzle: 0.35, fog: 0.15 }, tint: '#6f8f7a' },
  { id: 'light', name: 'Long Light', weather: { drizzle: 0.15, fog: 0.12 }, tint: '#c9a35a' },
  { id: 'rot', name: 'Rotfall', weather: { drizzle: 0.35, fog: 0.3 }, tint: '#a86a3a' },
  { id: 'rime', name: 'Rime', weather: { frost: 0.5, fog: 0.2 }, tint: '#8fb0c9' },
];

const G = (kind, n, label, item) => ({ kind, n, label, item });

/** 16 camps, four per season. diff scales the night packs; stalkerFrom is the first night a Reedstalker walks. */
export const CAMPS = [
  { id: 'heron-stile', name: 'Heron Stile', season: 'thaw', nights: 2, diff: 0, hogs: 0, stalkerFrom: 99, wisps: 0.5, goal: G('build', 1, 'Raise a Reed Palisade', 'palisade') },
  { id: 'peat-steps', name: 'Peat Steps', season: 'thaw', nights: 2, diff: 0.1, hogs: 0, stalkerFrom: 99, wisps: 0.6, goal: G('gather', 6, 'Cut 6 peat bricks', 'peat') },
  { id: 'eelwater', name: 'Eelwater', season: 'thaw', nights: 3, diff: 0.2, hogs: 0, stalkerFrom: 99, wisps: 1, goal: G('craft', 3, 'Roast 3 eels', 'roastEel') },
  { id: 'willow-carr', name: 'Willow Carr', season: 'thaw', nights: 3, diff: 0.3, hogs: 1, stalkerFrom: 99, wisps: 1, goal: G('craft', 1, 'Make a Stone Axe', 'axe') },
  { id: 'saltreed-hollow', name: 'Saltreed Hollow', season: 'light', nights: 3, diff: 0.35, hogs: 1, stalkerFrom: 99, wisps: 1, goal: G('build', 1, 'Build a Drying Rack', 'rack') },
  { id: 'bramble-bank', name: 'Bramble Bank', season: 'light', nights: 3, diff: 0.4, hogs: 2, stalkerFrom: 99, wisps: 1, goal: G('gather', 12, 'Pick 12 berries', 'berries') },
  { id: 'gloam-ford', name: 'Gloam Ford', season: 'light', nights: 3, diff: 0.45, hogs: 1, stalkerFrom: 3, wisps: 1.2, goal: G('snare', 2, 'Snare 2 hunters') },
  { id: 'lantern-way', name: 'The Lantern Way', season: 'light', nights: 4, diff: 0.5, hogs: 1, stalkerFrom: 3, wisps: 2, goal: G('build', 2, 'Light 2 lantern poles', 'lantern') },
  { id: 'drowned-mill', name: 'The Drowned Mill', season: 'rot', nights: 4, diff: 0.55, hogs: 1, stalkerFrom: 3, wisps: 1.5, goal: G('build', 1, 'Raise a Reed Hut', 'hut') },
  { id: 'mire-lights', name: 'Mire Lights', season: 'rot', nights: 4, diff: 0.6, hogs: 0, stalkerFrom: 3, wisps: 3, goal: G('fire', 1, 'Keep a fire lit every night') },
  { id: 'rooks-causeway', name: "Rook's Causeway", season: 'rot', nights: 4, diff: 0.65, hogs: 2, stalkerFrom: 2, wisps: 1.5, goal: G('kills', 4, 'Drive off 4 hunters for good') },
  { id: 'sedge-end', name: 'Sedge End', season: 'rot', nights: 4, diff: 0.7, hogs: 1, stalkerFrom: 2, wisps: 2, goal: G('craft', 1, 'Sew a Hide Cloak', 'cloak') },
  { id: 'frostmere', name: 'Frostmere', season: 'rime', nights: 5, diff: 0.75, hogs: 1, stalkerFrom: 3, wisps: 2, goal: G('warm', 1, 'Never let warmth reach 0') },
  { id: 'black-tarn', name: 'Black Tarn', season: 'rime', nights: 5, diff: 0.8, hogs: 1, stalkerFrom: 2, wisps: 2.5, goal: G('build', 1, 'Build a Peat Brazier', 'brazier') },
  { id: 'the-long-dark', name: 'The Long Dark', season: 'rime', nights: 5, diff: 0.9, hogs: 2, stalkerFrom: 2, wisps: 2.5, goal: G('nobreach', 1, 'No wall torn down') },
  { id: 'gloams-heart', name: "Gloam's Heart", season: 'rime', nights: 6, diff: 1, hogs: 2, stalkerFrom: 2, wisps: 3, goal: G('survive', 6, 'Outlast six nights') },
];

export const ENDLESS = { id: 'endless', name: 'The Endless Fen', season: 'rot', nights: 99, diff: 0.4, hogs: 2, stalkerFrom: 3, wisps: 2, goal: G('survive', 99, 'Survive as long as you can') };

/** Keepsakes: one is chosen after every run and carried into the next. */
export const KEEPSAKES = [
  { id: 'boots', name: 'Oiled Boots', text: 'Wading chills 60% less', mods: { wadeFactor: 0.4 } },
  { id: 'heron', name: 'Heron Feather', text: 'Hound packs need one more to charge the light', mods: { packPlus: 1 } },
  { id: 'ember', name: 'Ember Pouch', text: 'Start with a Pitch Torch', start: { torch: 1 } },
  { id: 'peatSack', name: 'Peat Sack', text: 'Start with 3 peat bricks', start: { peat: 3 } },
  { id: 'wool', name: 'Felted Wool', text: 'Start wearing a Hide Cloak', start: { cloak: 1 } },
  { id: 'satchel', name: 'Long Satchel', text: '+2 satchel slots', mods: { extraSlots: 2 } },
  { id: 'basket', name: 'Eel Basket', text: 'Eel holes give eels 20% more often', mods: { eelBonus: 0.2 } },
  { id: 'striker', name: 'Flint Striker', text: 'New fires start with +60 s of fuel', mods: { fireStart: 60 } },
  { id: 'honey', name: 'Comb Honey', text: 'Hunger falls 20% slower', mods: { hungerFactor: 0.8 } },
];

export function campById(id) {
  return CAMPS.find((c) => c.id === id) ?? (id === ENDLESS.id ? ENDLESS : CAMPS[0]);
}

export function seasonOf(camp) {
  return SEASONS.find((s) => s.id === camp.season) ?? SEASONS[0];
}

/** Combined mods and starting kit of the keepsakes carried. */
export function keepsakeEffects(ids) {
  const mods = {};
  const start = {};
  for (const id of ids) {
    const k = KEEPSAKES.find((x) => x.id === id);
    if (!k) continue;
    Object.assign(mods, k.mods ?? {});
    for (const [item, n] of Object.entries(k.start ?? {})) start[item] = (start[item] ?? 0) + n;
  }
  return { mods, start };
}

/** Progress toward a camp's goal from the run's stats: {done, have, need}. */
export function goalProgress(run) {
  const g = run.camp.goal;
  const s = run.stats;
  let have = 0;
  if (g.kind === 'build') have = s.built[g.item] ?? 0;
  else if (g.kind === 'gather') have = s.gathered[g.item] ?? 0;
  else if (g.kind === 'craft') have = s.crafted[g.item] ?? 0;
  else if (g.kind === 'snare') have = s.snared;
  else if (g.kind === 'kills') have = s.kills;
  else if (g.kind === 'survive') have = s.nightsSurvived;
  else if (g.kind === 'fire') return { done: s.nightsSurvived >= run.camp.nights && !s.darkNight, have: s.darkNight ? 0 : 1, need: 1 };
  else if (g.kind === 'warm') return { done: s.nightsSurvived >= run.camp.nights && !s.froze, have: s.froze ? 0 : 1, need: 1 };
  else if (g.kind === 'nobreach') return { done: s.nightsSurvived >= run.camp.nights && s.breaches === 0, have: s.breaches === 0 ? 1 : 0, need: 1 };
  return { done: have >= g.n, have: Math.min(have, g.n), need: g.n };
}

/** Stars: 1 for outlasting the camp's nights, 1 for its goal, 1 for never dropping under 40 health. */
export function starsFor(run) {
  if (!run.won) return 0;
  return 1 + (goalProgress(run).done ? 1 : 0) + (run.stats.lowestHealth >= 40 ? 1 : 0);
}

export function freshRecords() {
  return { stars: {}, best: {}, unlocked: 1, keepsakes: [], runs: 0, falls: {}, totals: { nights: 0, eels: 0, built: 0 }, endlessBest: 0 };
}

/** Fold a finished run into the records (the caller persists them). */
export function recordRun(records, run) {
  const r = records;
  r.runs += 1;
  r.totals.nights += run.stats.nightsSurvived;
  r.totals.eels += run.stats.gathered.eel ?? 0;
  r.totals.built += Object.values(run.stats.built).reduce((a, b) => a + b, 0);
  if (run.camp.id === ENDLESS.id) r.endlessBest = Math.max(r.endlessBest, run.stats.nightsSurvived);
  r.best[run.camp.id] = Math.max(r.best[run.camp.id] ?? 0, run.stats.nightsSurvived);
  if (run.won) {
    r.stars[run.camp.id] = Math.max(r.stars[run.camp.id] ?? 0, starsFor(run));
    const index = CAMPS.findIndex((c) => c.id === run.camp.id);
    if (index >= 0) r.unlocked = Math.max(r.unlocked, Math.min(CAMPS.length, index + 2));
  } else if (run.fall) {
    r.falls[run.fall.cause] = (r.falls[run.fall.cause] ?? 0) + 1;
  }
  return r;
}
