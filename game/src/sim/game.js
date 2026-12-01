// One run at one camp: Tamsin's moves, gathering, crafting, building and fighting, stepped at a fixed rate.
// Pure rules: no drawing and no browser, so the same steps run in the tests under Node.
import { COMBAT, DAY, PLAYER, STEP, WORLD } from './config.js';
import { createRng, hashSeed } from './rng.js';
import { ITEMS, RECIPES, BUILDS, BUILD_BY_ID, createSatchel, addItem, removeItems, countItem, hasAll, missingFor } from './items.js';
import { clockOf, rollWeather, weatherOn } from './daynight.js';
import { createVitals, tickVitals, hurt, consume } from './vitals.js';
import { createFen, groundY, isWater, nodeInReach, gatherTime, gatherYield, NODE_KINDS, zoneAt } from './world.js';
import { createStructure, placementProblem, tickStructures, nearestLitFire, stokeFire, refillLantern, fireLightAt, lightSources } from './structures.js';
import { tickCreatures, hurtCreature, spawnCreature, BESTIARY } from './creatures.js';
import { tickDirector, takeDuskChoice, analyzeFall } from './director.js';
import { keepsakeEffects, goalProgress, seasonOf } from './campaign.js';

export function createRun({ camp, seed, keepsakes = [] }) {
  const rng = createRng(seed ?? hashSeed(camp.id));
  const { mods, start } = keepsakeEffects(keepsakes);
  const fen = createFen(rng, { pools: camp.season === 'rime' ? 3 : 4 });
  const slots = PLAYER.inventorySlots + (mods.extraSlots ?? 0);
  const run = {
    camp, season: seasonOf(camp), seed, rng, mods, keepsakes, fen,
    time: DAY.seconds * 0.1, clock: null, weather: rollWeather(rng, seasonOf(camp).weather, camp.nights + 1), weatherNow: 'clear',
    player: {
      x: WORLD.campX - 30, y: 0, vx: 0, vy: 0, facing: 1, onGround: true, alive: true, action: null, swing: 0,
      invuln: 0, hurtFlash: 0, selected: 0, torchLit: false, torchBurn: 0, resting: false, wading: false, inHut: false, step: 0,
    },
    vitals: createVitals(), satchel: createSatchel(slots), structures: [], creatures: [],
    events: [], timeline: [], fx: [], floaters: [], replay: [], nightLog: [], banner: null, dusk: null, tonight: null, duskAsked: false,
    fireBonus: 1, wispDrain: 0, buildMode: false, buildIndex: 0, over: false, won: false, fall: null, timeScale: 1, shake: 0,
    say: null, sayQueue: [], lastSay: {}, nightStartedAt: 0,
    stats: { gathered: {}, crafted: {}, built: {}, meals: 0, kills: 0, snared: 0, breaches: 0, hitsTaken: 0, damageTaken: 0, maxPack: 0, lowestHealth: 100, torchUsed: false, wadeNight: 0, darkNight: false, froze: false, nightsSurvived: 0, choices: [] },
  };
  run.clock = clockOf(run.time);
  run.weatherNow = weatherOn(run, 1);
  addItem(run.satchel, 'wood', 2, PLAYER.stackLimit);
  addItem(run.satchel, 'berries', 3, PLAYER.stackLimit);
  for (const [id, n] of Object.entries(start)) addItem(run.satchel, id, n, PLAYER.stackLimit);
  if (start.cloak) run.player.cloak = true;
  run.player.y = groundY(fen, run.player.x);
  run.hitPlayer = (damage, cause, by) => hitPlayer(run, damage, cause, by);
  run.onCreatureFell = (c) => creatureFell(run, c);
  for (let i = 0; i < camp.hogs; i += 1) spawnCreature(run, 'hog', fen.width * (0.86 + i * 0.06));
  run.banner = { text: camp.name.toUpperCase(), sub: `${run.season.name} · ${camp.nights} nights · ${camp.goal.label}`, t: 3.5 };
  queueSay(run, 'tamsin', 'Peat, reed and eel before dark. Fire first.');
  return run;
}

export function selectedItem(run) {
  return run.satchel[run.player.selected]?.id ?? null;
}

/** One fixed step. `input` is the frame's intent: {left, right, run, jump, use, eat, stoke, rest, slot, build, buildPick, choice}. */
export function stepRun(run, input, dt = STEP) {
  if (run.over) return;
  const p = run.player;
  const prevClock = run.clock;
  if (run.dusk) {
    if (input.choice !== undefined && input.choice !== null) takeDuskChoice(run, input.choice);
    return;
  }
  run.time += dt;
  run.clock = clockOf(run.time);
  run.weatherNow = weatherOn(run, run.clock.day);
  const raining = run.weatherNow === 'drizzle';
  const frost = run.weatherNow === 'frost';

  if (input.slot !== null && input.slot !== undefined && input.slot < run.satchel.length) {
    if (run.buildMode) run.buildIndex = Math.min(BUILDS.length - 1, input.slot);
    else p.selected = input.slot;
  }
  if (input.build) run.buildMode = !run.buildMode;
  const held = selectedItem(run);
  p.torchLit = held === 'torch' && (run.clock.isNight || run.clock.phase === 'dusk' || run.clock.sun < 0.5);
  if (p.torchLit) {
    p.torchBurn += dt;
    run.stats.torchUsed = true;
    if (p.torchBurn > 200) {
      p.torchBurn = 0;
      removeItems(run.satchel, { torch: 1 });
      note(run, 'Torch burned down', '#ffb347');
    }
  }

  // Movement: walk, run on stamina, wade slowly, jump.
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  p.wading = isWater(run.fen, p.x) && groundY(run.fen, p.x) > WORLD.waterLevel + 6;
  const canRun = input.run && run.vitals.stamina > 4 && !p.wading && dir !== 0;
  const speed = (canRun ? PLAYER.run : PLAYER.walk) * (p.wading ? 0.55 : 1) * (p.action?.kind === 'gather' ? 0 : 1);
  p.vx = dir * speed;
  if (dir !== 0) {
    p.facing = dir;
    if (p.action?.kind === 'gather') p.action = null;
    p.resting = false;
  }
  p.x = Math.max(WORLD.edgeMargin, Math.min(run.fen.width - WORLD.edgeMargin, p.x + p.vx * dt));
  const ground = groundY(run.fen, p.x);
  if (input.jump && p.onGround && !p.wading) {
    p.vy = -PLAYER.jump;
    p.onGround = false;
  }
  if (!p.onGround) {
    p.vy += WORLD.gravity * dt;
    p.y += p.vy * dt;
    if (p.y >= ground) {
      p.y = ground;
      p.vy = 0;
      p.onGround = true;
    }
  } else p.y = ground;
  p.step += Math.abs(p.vx) * dt;
  p.swing = Math.max(0, p.swing - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 3);
  p.inHut = run.structures.some((s) => s.id === 'hut' && Math.abs(s.x - p.x) < 40);

  if (input.use) useAction(run);
  if (input.eat) eatSelected(run);
  if (input.stoke) stokeNearest(run);
  tickGathering(run, dt);

  // Rest: time runs six times faster near a fire or in the hut, while nothing hunts close by.
  const threatNear = run.creatures.some((c) => c.kind !== 'wisp' && Math.abs(c.x - p.x) < 420 && !['GRAZE', 'FLEE', 'FADE'].includes(c.state));
  const restSpot = p.inHut || nearestLitFire(run, p.x, 110);
  p.resting = Boolean(input.rest && restSpot && !threatNear && dir === 0);
  run.timeScale = p.resting ? DAY.restSpeed : 1;

  // The body.
  run.wispDrain = 0;
  tickCreatures(run, dt);
  const heat = fireLightAt(run, p.x);
  const ctx = {
    running: canRun, night: run.clock.isNight, sun: run.clock.sun, raining: raining && !p.inHut, frost, fireHeat: heat,
    inHut: p.inHut, wading: p.wading, cloak: Boolean(p.cloak), wispDrain: run.wispDrain, mods: run.mods,
    leech: p.wading && run.clock.isNight ? 2.2 : 0,
  };
  if (p.wading && run.clock.isNight) run.stats.wadeNight += dt;
  const died = tickVitals(run.vitals, ctx, dt);
  run.ctx = ctx;
  if (run.vitals.warmth <= 0) run.stats.froze = true;
  run.stats.lowestHealth = Math.min(run.stats.lowestHealth, run.vitals.health);
  if (died && run.vitals.health <= 0) fallRun(run);

  tickStructures(run, dt, raining);
  tickDirector(run, prevClock, run.clock);
  const pack = run.creatures.filter((c) => c.kind === 'hound' && ['STALK', 'CHARGE', 'LUNGE', 'GNAW'].includes(c.state)).length;
  run.stats.maxPack = Math.max(run.stats.maxPack, pack);
  tickChatter(run, dt, pack);
  if (run.banner) {
    run.banner.t -= dt;
    if (run.banner.t <= 0) run.banner = null;
  }
  for (const f of run.floaters) f.t += dt;
  run.floaters = run.floaters.filter((f) => f.t < 1.6);
  run.shake = Math.max(0, run.shake - dt * 2.5);
  recordReplay(run);
}

function useAction(run) {
  const p = run.player;
  if (run.buildMode) return placeBuild(run, BUILDS[run.buildIndex].id);
  const tool = ITEMS[selectedItem(run)]?.kind === 'tool' ? selectedItem(run) : null;
  const reach = (tool && ITEMS[tool].reach) || PLAYER.reach;
  const target = run.creatures
    .filter((c) => c.kind !== 'wisp' || p.torchLit)
    .filter((c) => Math.abs(c.x - p.x) < reach + (c.kind === 'stalker' ? 20 : 0) && (Math.sign(c.x - p.x) === p.facing || Math.abs(c.x - p.x) < 16))
    .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
  if (target || p.torchLit) {
    swing(run, target, tool);
    if (target) return;
  }
  const rack = run.structures.find((s) => s.id === 'rack' && Math.abs(s.x - p.x) < 60);
  if (rack) {
    const ready = rack.drying.filter((d) => d.t >= 40);
    if (ready.length) {
      rack.drying = rack.drying.filter((d) => d.t < 40);
      addItem(run.satchel, 'driedEel', ready.length, PLAYER.stackLimit);
      note(run, `+${ready.length} Dried Eel`, ITEMS.driedEel.color);
      return;
    }
    if (countItem(run.satchel, 'eel') > 0 && rack.drying.length < 4) {
      removeItems(run.satchel, { eel: 1 });
      rack.drying.push({ t: 0 });
      note(run, 'Eel hung to dry (40 s)', ITEMS.eel.color);
      return;
    }
  }
  const node = nodeInReach(run.fen, p.x, p.facing, PLAYER.reach + 10);
  if (node) {
    const total = gatherTime(node.kind, tool);
    p.action = { kind: 'gather', node, t: 0, total };
    p.facing = Math.sign(node.x - p.x) || p.facing;
    return;
  }
  if (!p.torchLit) swing(run, null, tool);
}

function swing(run, target, tool) {
  const p = run.player;
  if (p.swing > 0 || run.vitals.stamina < 3) return;
  p.swing = COMBAT.swingTime;
  run.vitals.stamina = Math.max(0, run.vitals.stamina - COMBAT.swingStamina);
  const dmg = tool ? ITEMS[tool].damage : COMBAT.handDamage;
  const scare = tool === 'torch' && p.torchLit;
  run.fx.push({ type: 'swing', x: p.x + p.facing * 30, y: p.y - 40, facing: p.facing, torch: scare });
  if (scare) {
    for (const c of run.creatures) {
      if (c.kind === 'wisp' && Math.abs(c.x - p.x) < 130) hurtCreature(run, c, 0, { scare: true });
    }
  }
  if (!target) return;
  const fell = hurtCreature(run, target, dmg, { scare });
  target.x += p.facing * (scare ? 40 : 18);
  run.fx.push({ type: 'hit', x: target.x, y: target.y - 26, big: dmg >= 13 });
  note(run, `−${dmg}${scare ? ' · SCARED' : ''}`, scare ? '#ffcf6a' : '#ffffff', target.x, target.y - 70);
  if (!fell && scare && target.kind === 'hound') run.stats.scares = (run.stats.scares ?? 0) + 1;
}

function tickGathering(run, dt) {
  const p = run.player;
  const a = p.action;
  if (!a || a.kind !== 'gather') return;
  if (a.node.amount <= 0 || Math.abs(a.node.x - p.x) > PLAYER.reach + 14) {
    p.action = null;
    return;
  }
  a.t += dt;
  a.node.shake = 1;
  if (Math.floor((a.t - dt) / 0.3) !== Math.floor(a.t / 0.3)) run.fx.push({ type: 'chips', x: a.node.x, y: p.y - 30, kind: a.node.kind });
  if (a.t >= a.total) {
    const tool = selectedItem(run);
    const odds = a.node.kind === 'eels' ? (run.mods.eelBonus ?? 0) : 0;
    let got = gatherYield(a.node.kind, tool, run.rng);
    if (!got.length && odds && run.rng.chance(odds)) got = [{ id: 'eel', n: 1 }];
    a.node.amount -= 1;
    for (const g of got) {
      const left = addItem(run.satchel, g.id, g.n, PLAYER.stackLimit);
      const kept = g.n - left;
      if (kept > 0) {
        run.stats.gathered[g.id] = (run.stats.gathered[g.id] ?? 0) + kept;
        note(run, `+${kept} ${ITEMS[g.id].name}`, ITEMS[g.id].color);
        run.fx.push({ type: 'pickup', x: a.node.x, y: p.y - 40, id: g.id });
      } else note(run, 'Satchel full!', '#ff8f6a');
    }
    if (!got.length) note(run, 'The eel slipped away', '#9fb7c9');
    a.t = 0;
    a.total = gatherTime(a.node.kind, tool);
    if (a.node.amount <= 0) p.action = null;
  }
}

/** Build in front of Tamsin; returns {ok, text}. */
export function placeBuild(run, id) {
  const p = run.player;
  const def = BUILD_BY_ID[id];
  const x = buildSpot(run, id);
  const problem = placementProblem(run, id, x);
  if (problem) return fail(run, `Can't build: ${problem}`);
  if (!hasAll(run.satchel, def.needs)) {
    const miss = missingFor(run.satchel, def.needs).map((m) => `${m.need - m.have} ${ITEMS[m.id].name}`).join(', ');
    return fail(run, `Need ${miss}`);
  }
  removeItems(run.satchel, def.needs);
  const s = createStructure(id, x);
  if (s.fuel !== undefined && id !== 'lantern') {
    s.fuel += (run.mods.fireStart ?? 0) + (run.drywood ?? 0);
    run.drywood = 0;
  }
  run.structures.push(s);
  run.stats.built[id] = (run.stats.built[id] ?? 0) + 1;
  run.events.push({ t: run.time, kind: 'build', text: `Built ${ITEMS[id].name}`, x });
  run.fx.push({ type: 'build', x, y: groundY(run.fen, x) });
  note(run, `${ITEMS[id].name} built`, '#ffe2a0', x, groundY(run.fen, x) - 80);
  checkGoal(run);
  p.action = null;
  return { ok: true, text: `Built ${ITEMS[id].name}` };
}

export function buildSpot(run, id) {
  const def = BUILD_BY_ID[id];
  return Math.round(run.player.x + run.player.facing * (def.width / 2 + 26));
}

/** Craft one recipe; cooking needs a lit fire within 90. Returns {ok, text}. */
export function craft(run, recipeId) {
  const r = RECIPES.find((x) => x.id === recipeId);
  if (!r) return fail(run, 'Unknown recipe');
  if (r.at === 'fire' && !nearestLitFire(run, run.player.x, 90)) return fail(run, 'Cook beside a lit fire');
  if (!hasAll(run.satchel, r.needs)) {
    const miss = missingFor(run.satchel, r.needs).map((m) => `${m.need - m.have} ${ITEMS[m.id].name}`).join(', ');
    return fail(run, `Need ${miss}`);
  }
  removeItems(run.satchel, r.needs);
  if (recipeId === 'cloak') {
    run.player.cloak = true;
  } else if (addItem(run.satchel, recipeId, r.makes, PLAYER.stackLimit) > 0) {
    addItemsBack(run, r.needs);
    return fail(run, 'Satchel full');
  }
  run.stats.crafted[recipeId] = (run.stats.crafted[recipeId] ?? 0) + r.makes;
  run.events.push({ t: run.time, kind: 'craft', text: `Made ${ITEMS[recipeId].name}` });
  note(run, `Made ${ITEMS[recipeId].name}`, ITEMS[recipeId].color);
  checkGoal(run);
  return { ok: true, text: `Made ${ITEMS[recipeId].name}` };
}

function addItemsBack(run, needs) {
  for (const [id, n] of Object.entries(needs)) addItem(run.satchel, id, n, PLAYER.stackLimit);
}

function eatSelected(run) {
  let id = selectedItem(run);
  const usable = (x) => x && (ITEMS[x].food || ITEMS[x].heal);
  if (!usable(id)) id = run.satchel.map((s) => s?.id).find((x) => usable(x) && x !== 'eel') ?? run.satchel.map((s) => s?.id).find(usable);
  if (!id) return fail(run, 'Nothing to eat');
  const line = consume(run.vitals, id);
  if (!line) return null;
  removeItems(run.satchel, { [id]: 1 });
  if (ITEMS[id].food) run.stats.meals += 1;
  run.events.push({ t: run.time, kind: 'eat', text: line });
  note(run, line, '#bff0a0');
  if (run.vitals.health <= 0) fallRun(run);
  return line;
}

function stokeNearest(run) {
  // A low lantern within reach takes a lump of resin first.
  const lantern = run.structures.find((s) => s.id === 'lantern' && s.fuel < 200 && Math.abs(s.x - run.player.x) < 70);
  if (lantern && countItem(run.satchel, 'resin') > 0) {
    removeItems(run.satchel, { resin: 1 });
    const add = refillLantern(lantern);
    run.events.push({ t: run.time, kind: 'stoke', text: 'Lantern refilled with resin' });
    note(run, `Lantern refilled · ${add} s`, '#ffd27a', lantern.x, groundY(run.fen, lantern.x) - 110);
    return add;
  }
  const fire = nearestLitFire(run, run.player.x, 90) ?? run.structures.find((s) => (s.id === 'campfire' || s.id === 'brazier') && Math.abs(s.x - run.player.x) < 90);
  if (!fire) return fail(run, 'No fire within reach');
  const fuel = countItem(run.satchel, 'peat') > 0 ? 'peat' : fire.id === 'campfire' && countItem(run.satchel, 'wood') > 0 ? 'wood' : null;
  if (!fuel) return fail(run, fire.id === 'brazier' ? 'The brazier burns peat only' : 'No peat or wood to burn');
  removeItems(run.satchel, { [fuel]: 1 });
  const add = stokeFire(fire, fuel);
  run.events.push({ t: run.time, kind: 'stoke', text: `Stoked with ${ITEMS[fuel].name} (+${add} s)` });
  note(run, `+${add} s fire`, '#ffb35c', fire.x, fire.y ?? groundY(run.fen, fire.x) - 60);
  run.fx.push({ type: 'flare', x: fire.x, y: groundY(run.fen, fire.x) });
  // A flare drives back what lurks at the light's edge.
  for (const c of run.creatures) {
    if (Math.abs(c.x - fire.x) < 240) hurtCreature(run, c, 0, { scare: true });
  }
  return add;
}

function hitPlayer(run, damage, cause, by) {
  const p = run.player;
  if (!p.alive || p.invuln > 0) return;
  const dead = hurt(run.vitals, damage, cause);
  p.invuln = PLAYER.hurtInvuln;
  p.hurtFlash = 1;
  p.vx = 0;
  p.x += (by ? Math.sign(p.x - by.x) || 1 : 1) * 26;
  p.action = null;
  run.shake = Math.min(1, run.shake + 0.6);
  run.stats.hitsTaken += 1;
  if (run.clock.isNight && run.nightLog.length) {
    run.nightLog.at(-1).hits += 1;
    run.nightLog.at(-1).damage += damage;
  }
  run.stats.damageTaken += damage;
  run.fx.push({ type: 'blood', x: p.x, y: p.y - 34 });
  note(run, `−${damage} health${BESTIARY[cause] ? ` · ${BESTIARY[cause].name}` : ''}`, '#ff5a4a', p.x, p.y - 84);
  run.events.push({ t: run.time, kind: 'hurt', text: `${BESTIARY[cause]?.name ?? cause} hit for ${damage}` });
  if (dead) fallRun(run);
}

function creatureFell(run, c) {
  const def = BESTIARY[c.kind];
  run.stats.kills += 1;
  for (const [id, n] of Object.entries(def.drops)) {
    addItem(run.satchel, id, n, PLAYER.stackLimit);
    run.stats.gathered[id] = (run.stats.gathered[id] ?? 0) + n;
  }
  run.fx.push({ type: 'fell', x: c.x, y: c.y, kind: c.kind });
  note(run, `${def.name} down!`, '#ffd27a', c.x, c.y - 90);
  run.events.push({ t: run.time, kind: 'kill', text: `${def.name} driven off for good` });
  checkGoal(run);
}

function fallRun(run) {
  if (run.over) return;
  run.player.alive = false;
  run.over = true;
  run.fall = analyzeFall(run);
  run.events.push({ t: run.time, kind: 'fall', text: run.fall.title });
}

function checkGoal(run) {
  const g = goalProgress(run);
  if (g.done && !run.goalDone) {
    run.goalDone = true;
    run.banner = { text: 'GOAL COMPLETE', sub: run.camp.goal.label, t: 2.6 };
    run.events.push({ t: run.time, kind: 'goal', text: `Goal: ${run.camp.goal.label}` });
  }
}

function note(run, text, color, x, y) {
  // The same words already floating are not stacked again.
  if (run.floaters.some((f) => f.text === text && f.t < 1.2)) return null;
  run.floaters.push({ text, color, x: x ?? run.player.x, y: y ?? run.player.y - 92, t: 0 });
  return null;
}

function fail(run, text) {
  note(run, text, '#ff9b80');
  run.lastProblem = { text, t: run.time };
  return { ok: false, text };
}

/** Lines from Tamsin and from Pip the crow, said when something worth saying happens. */
const LINES = {
  dusk: ['pip', 'Sun’s going. Feed the fire, Tam!'],
  pack: ['pip', 'Hounds! A whole pack of ’em!'],
  hungry: ['tamsin', 'My belly’s louder than the frogs.'],
  cold: ['tamsin', 'Can’t feel my fingers. Fire. Now.'],
  wisp: ['pip', 'Don’t look at the lights over the water!'],
  stalker: ['pip', 'Something tall in the reeds… keep it bright.'],
  dawn: ['tamsin', 'Light. We made it through.'],
  wade: ['pip', 'Out of the water! Leeches wake at night.'],
};

export function queueSay(run, who, text) {
  run.sayQueue.push({ who, text });
}

function tickChatter(run, dt, pack) {
  const c = run.clock;
  const want = (key, cond) => {
    if (cond && run.time - (run.lastSay[key] ?? -999) > 60) {
      run.lastSay[key] = run.time;
      queueSay(run, LINES[key][0], LINES[key][1]);
    }
  };
  want('dusk', c.phase === 'dusk');
  want('pack', pack >= 3);
  const charging = run.creatures.some((x) => x.kind === 'hound' && (x.state === 'CHARGE' || x.state === 'LUNGE'));
  const raking = run.creatures.some((x) => x.kind === 'stalker' && (x.state === 'RAKE' || x.state === 'STRIKE'));
  if (raking && run.stalkerBannerNight !== c.day) {
    run.stalkerBannerNight = c.day;
    run.banner = { text: 'THE REEDSTALKER', sub: 'Tall as the reeds — it rakes the walls down when the fire burns low', t: 5 };
    run.events.push({ t: run.time, kind: 'pack', text: 'The Reedstalker reached the camp' });
  } else if (pack >= 3 && charging && run.packBannerNight !== c.day) {
    run.packBannerNight = c.day;
    run.banner = { text: `PACK CHARGE ×${pack}`, sub: 'Three or more hounds run straight through the firelight', t: 5 };
    run.events.push({ t: run.time, kind: 'pack', text: `Pack of ${pack} charged the camp` });
  }
  want('hungry', run.vitals.hunger < 25);
  want('cold', run.vitals.warmth < 20);
  want('wisp', run.creatures.some((x) => x.kind === 'wisp' && x.state === 'DRAIN'));
  want('stalker', run.creatures.some((x) => x.kind === 'stalker' && Math.abs(x.x - run.player.x) < 500));
  want('wade', run.player.wading && c.isNight);
  // A line waits while a banner holds the screen, and picks up where it left off once the banner has gone.
  if (run.say && !run.banner) {
    run.say.t += dt;
    if (run.say.t > 4) run.say = null;
  }
  if (!run.say && run.sayQueue.length && !run.banner) run.say = { ...run.sayQueue.shift(), t: 0 };
}

/** The last six seconds, kept at 15 frames a second for the replay window on the results card. */
function recordReplay(run) {
  if (run.time - (run.replay.at(-1)?.t ?? -1) < 1 / 15) return;
  const p = run.player;
  run.replay.push({
    t: run.time,
    p: { x: p.x, y: p.y, facing: p.facing, swing: p.swing, hurt: p.hurtFlash, step: p.step, torch: p.torchLit },
    cs: run.creatures.map((c) => ({ kind: c.kind, x: c.x, y: c.y, facing: c.facing, state: c.state, anim: c.anim, timer: c.timer })),
    ss: run.structures.map((s) => ({ id: s.id, x: s.x, fuel: s.fuel ?? 0, hp: s.hp, maxHp: s.maxHp })),
  });
  if (run.replay.length > 90) run.replay.shift();
}

/** What the HUD offers under Tamsin's hand right now (a node, a fire, a rack), for the prompt line. */
export function contextHint(run) {
  const p = run.player;
  if (run.buildMode) {
    const b = BUILDS[run.buildIndex];
    const problem = placementProblem(run, b.id, buildSpot(run, b.id));
    return problem ? `Can't build here: ${problem}` : `E place ${ITEMS[b.id].name} · 1–8 choose · B close`;
  }
  const node = nodeInReach(run.fen, p.x, p.facing, PLAYER.reach + 10);
  if (node) {
    const def = NODE_KINDS[node.kind];
    const tool = selectedItem(run);
    return `E ${node.kind === 'eels' ? 'spear for eels' : 'gather'} · ${def.name} (${node.amount} left)${def.tool && def.tool !== tool ? ` · faster with ${ITEMS[def.tool].name}` : ''}`;
  }
  const lantern = run.structures.find((s) => s.id === 'lantern' && s.fuel < 200 && Math.abs(s.x - p.x) < 70);
  if (lantern) return `F refill the lantern with resin (${Math.round(lantern.fuel)} s left)`;
  if (nearestLitFire(run, p.x, 90)) return 'F stoke fire · C cook · hold R rest';
  return `${zoneAt(run.fen, p.x).name} · B build · C craft · Q eat`;
}

export { lightSources, RECIPES, BUILDS, ITEMS };
