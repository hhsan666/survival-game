// The fen's 30 things: what can be gathered, crafted and built, their recipes, and the 10-slot satchel.

/** kind: resource | tool | food | gear | structure. food: hunger restored when eaten. */
export const ITEMS = {
  wood: { name: 'Willow Wood', kind: 'resource', color: '#a8743f' },
  reed: { name: 'Reed Bundle', kind: 'resource', color: '#d8c06a' },
  peat: { name: 'Peat Brick', kind: 'resource', color: '#6b4a33' },
  stone: { name: 'Fen Stone', kind: 'resource', color: '#9aa0a6' },
  flint: { name: 'Flint', kind: 'resource', color: '#56606e' },
  resin: { name: 'Willow Resin', kind: 'resource', color: '#e0a23a' },
  berries: { name: 'Bramble Berries', kind: 'food', food: 8, color: '#8c2f5a' },
  eel: { name: 'Raw Eel', kind: 'food', food: 10, sour: 6, color: '#5b7c72' },
  mushroom: { name: 'Bog Cap', kind: 'food', food: 6, color: '#c9b48e' },
  hide: { name: 'Hound Hide', kind: 'resource', color: '#4b4552' },
  bone: { name: 'Bone', kind: 'resource', color: '#e8e2d0' },
  clay: { name: 'Bank Clay', kind: 'resource', color: '#b0765a' },
  axe: { name: 'Stone Axe', kind: 'tool', power: 2.2, damage: 13, color: '#c7c2b8' },
  spear: { name: 'Eel Spear', kind: 'tool', power: 1.2, damage: 18, reach: 84, color: '#d9d4c4' },
  torch: { name: 'Pitch Torch', kind: 'tool', power: 1, damage: 10, scare: true, light: 120, color: '#ffb347' },
  rope: { name: 'Reed Rope', kind: 'resource', color: '#c9ab5b' },
  poultice: { name: 'Moss Poultice', kind: 'gear', heal: 28, color: '#7fae6a' },
  roastEel: { name: 'Roast Eel', kind: 'food', food: 32, color: '#c9773d' },
  berryCake: { name: 'Berry Cake', kind: 'food', food: 30, color: '#b0466f' },
  stew: { name: 'Fen Stew', kind: 'food', food: 50, warmth: 22, color: '#a8653a' },
  driedEel: { name: 'Dried Eel', kind: 'food', food: 26, color: '#8a5a3c' },
  cloak: { name: 'Hide Cloak', kind: 'gear', wear: true, color: '#5d4b5e' },
  campfire: { name: 'Campfire', kind: 'structure', color: '#ff8a3a' },
  brazier: { name: 'Peat Brazier', kind: 'structure', color: '#ff9f4a' },
  palisade: { name: 'Reed Palisade', kind: 'structure', color: '#b8955a' },
  stakes: { name: 'Stake Wall', kind: 'structure', color: '#9b7347' },
  snare: { name: 'Snare Trap', kind: 'structure', color: '#c9ab5b' },
  rack: { name: 'Drying Rack', kind: 'structure', color: '#a0784b' },
  hut: { name: 'Reed Hut', kind: 'structure', color: '#c4a35e' },
  lantern: { name: 'Lantern Pole', kind: 'structure', color: '#ffd27a' },
};

export const ITEM_COUNT = Object.keys(ITEMS).length;

/** Hand crafting (C). at: 'fire' needs a lit fire within reach. */
export const RECIPES = [
  { id: 'rope', needs: { reed: 3 }, makes: 1 },
  { id: 'axe', needs: { wood: 2, stone: 2, rope: 1 }, makes: 1 },
  { id: 'spear', needs: { wood: 2, flint: 1 }, makes: 1 },
  { id: 'torch', needs: { wood: 1, resin: 1 }, makes: 1 },
  { id: 'poultice', needs: { reed: 1, mushroom: 2 }, makes: 1 },
  { id: 'roastEel', needs: { eel: 1 }, at: 'fire', makes: 1 },
  { id: 'berryCake', needs: { berries: 3 }, at: 'fire', makes: 1 },
  { id: 'stew', needs: { eel: 1, mushroom: 2 }, at: 'fire', makes: 1 },
  { id: 'cloak', needs: { hide: 2, rope: 1 }, makes: 1 },
];

/** Building (B): placed in the world in front of Tamsin. */
export const BUILDS = [
  { id: 'campfire', needs: { wood: 3, stone: 2 }, width: 44, hp: 40, why: 'Light 150 · warmth · cooking' },
  { id: 'palisade', needs: { wood: 3, reed: 2 }, width: 26, hp: 80, why: 'Blocks hounds & hogs' },
  { id: 'stakes', needs: { wood: 4, flint: 1 }, width: 30, hp: 60, why: 'Blocks + spikes 8/hit' },
  { id: 'snare', needs: { rope: 1, wood: 1 }, width: 30, hp: 1, why: 'Stuns 3s · 20 dmg' },
  { id: 'rack', needs: { wood: 3, reed: 2 }, width: 46, hp: 30, why: 'Dries eel → food' },
  { id: 'lantern', needs: { wood: 2, resin: 1 }, width: 18, hp: 30, why: 'Lit dusk to dawn · wisps flee' },
  { id: 'brazier', needs: { stone: 4, clay: 2 }, width: 34, hp: 60, why: 'Light 200 · rainproof' },
  { id: 'hut', needs: { wood: 6, reed: 6 }, width: 92, hp: 90, why: 'Shelter · rest · warmth' },
];

export const BUILD_BY_ID = Object.fromEntries(BUILDS.map((b) => [b.id, b]));

export function createSatchel(slots) {
  return Array.from({ length: slots }, () => null);
}

export function countItem(satchel, id) {
  let n = 0;
  for (const slot of satchel) if (slot && slot.id === id) n += slot.n;
  return n;
}

/** Add n of an item, stacking first; returns how many did not fit. */
export function addItem(satchel, id, n, stackLimit) {
  let left = n;
  for (const slot of satchel) {
    if (left <= 0) break;
    if (slot && slot.id === id && slot.n < stackLimit) {
      const take = Math.min(left, stackLimit - slot.n);
      slot.n += take;
      left -= take;
    }
  }
  for (let i = 0; i < satchel.length && left > 0; i += 1) {
    if (satchel[i] === null) {
      const take = Math.min(left, stackLimit);
      satchel[i] = { id, n: take };
      left -= take;
    }
  }
  return left;
}

export function hasAll(satchel, needs) {
  return Object.entries(needs).every(([id, n]) => countItem(satchel, id) >= n);
}

/** What is missing for a recipe, as [{id, need, have}]. */
export function missingFor(satchel, needs) {
  return Object.entries(needs)
    .map(([id, need]) => ({ id, need, have: countItem(satchel, id) }))
    .filter((m) => m.have < m.need);
}

export function removeItems(satchel, needs) {
  if (!hasAll(satchel, needs)) return false;
  for (const [id, need] of Object.entries(needs)) {
    let left = need;
    for (let i = satchel.length - 1; i >= 0 && left > 0; i -= 1) {
      const slot = satchel[i];
      if (slot && slot.id === id) {
        const take = Math.min(left, slot.n);
        slot.n -= take;
        left -= take;
        if (slot.n === 0) satchel[i] = null;
      }
    }
  }
  return true;
}
