// The fen's rules, checked under Node with no browser: `node tools/rules.test.mjs`.
// Each check plays the real simulation (game/src/sim) and asserts a survival rule the game promises.
import { createRun, stepRun, placeBuild, craft } from '../game/src/sim/game.js';
import { CAMPS, ENDLESS } from '../game/src/sim/campaign.js';
import { clockOf } from '../game/src/sim/daynight.js';
import { DAY, STEP } from '../game/src/sim/config.js';
import { addItem, countItem, createSatchel } from '../game/src/sim/items.js';
import { spawnCreature } from '../game/src/sim/creatures.js';
import { createStructure, lightRadius } from '../game/src/sim/structures.js';

let failed = 0;
let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL ${name}: ${e.message}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
const idle = () => ({ left: false, right: false, slot: null, choice: 'skip' });
function steps(run, seconds, input = idle) {
  for (let i = 0; i < seconds / STEP && !run.over; i += 1) stepRun(run, typeof input === 'function' ? input(run) : input);
}
function atNight(run) {
  run.time = DAY.seconds * (DAY.nightStart + 0.02);
  run.clock = clockOf(run.time);
  run.tonight = [];
  run.duskAsked = true;
}
function fireAt(run, x, fuel = 300) {
  const s = createStructure('campfire', x);
  s.fuel = fuel;
  run.structures.push(s);
  return s;
}

check('hunger falls over time and food raises it', () => {
  const run = createRun({ camp: CAMPS[0], seed: 1 });
  const h0 = run.vitals.hunger;
  steps(run, 30);
  assert(run.vitals.hunger < h0 - 5, `hunger ${h0} → ${run.vitals.hunger}`);
  const before = run.vitals.hunger;
  stepRun(run, { ...idle(), eat: true });
  assert(run.vitals.hunger > before + 5, 'eating berries should add hunger');
});

check('starving costs health, and the fall names hunger', () => {
  const run = createRun({ camp: CAMPS[0], seed: 2 });
  run.satchel = createSatchel(10);
  run.vitals.hunger = 0;
  run.vitals.health = 5;
  steps(run, 20);
  assert(run.over && run.fall?.cause === 'starve', `cause ${run.fall?.cause}`);
});

check('night away from fire chills; firelight warms', () => {
  const run = createRun({ camp: CAMPS[0], seed: 3 });
  atNight(run);
  run.vitals.warmth = 60;
  steps(run, 10);
  assert(run.vitals.warmth < 60, `warmth ${run.vitals.warmth}`);
  fireAt(run, run.player.x + 20);
  const w = run.vitals.warmth;
  steps(run, 10);
  assert(run.vitals.warmth > w, 'a lit fire should warm Tamsin');
});

check('fire burns its fuel down; its light follows the fuel', () => {
  const s = createStructure('campfire', 100);
  const r0 = lightRadius(s);
  s.fuel = 0;
  assert(r0 > 0 && lightRadius(s) === 0, 'an unfuelled fire gives no light');
});

check('building needs its materials and spends exactly them', () => {
  const run = createRun({ camp: CAMPS[0], seed: 4 });
  run.satchel = createSatchel(10);
  const r1 = placeBuild(run, 'palisade');
  assert(!r1.ok && run.structures.length === 0, 'built without materials');
  addItem(run.satchel, 'wood', 5, 20);
  addItem(run.satchel, 'reed', 2, 20);
  const r2 = placeBuild(run, 'palisade');
  assert(r2.ok && run.structures.length === 1, r2.text);
  assert(countItem(run.satchel, 'wood') === 2 && countItem(run.satchel, 'reed') === 0, 'wrong cost spent');
});

check('cooking needs a lit fire', () => {
  const run = createRun({ camp: CAMPS[0], seed: 5 });
  addItem(run.satchel, 'eel', 1, 20);
  assert(!craft(run, 'roastEel').ok, 'cooked with no fire');
  fireAt(run, run.player.x + 30);
  assert(craft(run, 'roastEel').ok && countItem(run.satchel, 'roastEel') === 1, 'could not cook by the fire');
});

check('the satchel holds what fits and gives back the rest', () => {
  const sat = createSatchel(2);
  const left = addItem(sat, 'wood', 45, 20);
  assert(left === 5 && countItem(sat, 'wood') === 40, `left ${left}`);
});

check('a lone hound will not charge into firelight', () => {
  const run = createRun({ camp: CAMPS[0], seed: 6 });
  atNight(run);
  fireAt(run, run.player.x);
  spawnCreature(run, 'hound', run.player.x + 500);
  steps(run, 40);
  assert(run.stats.hitsTaken === 0, `hit ${run.stats.hitsTaken} times inside the light`);
});

check('a pack of three charges through the firelight', () => {
  const run = createRun({ camp: CAMPS[0], seed: 7 });
  atNight(run);
  fireAt(run, run.player.x);
  for (let i = 0; i < 3; i += 1) spawnCreature(run, 'hound', run.player.x + (i % 2 ? -1 : 1) * (420 + i * 30));
  steps(run, 40);
  assert(run.stats.hitsTaken > 0, 'the pack never reached Tamsin');
});

check('a wall stops a hound until it is gnawed down', () => {
  const run = createRun({ camp: CAMPS[0], seed: 8 });
  atNight(run);
  const wall = createStructure('palisade', run.player.x + 60);
  run.structures.push(wall);
  spawnCreature(run, 'hound', run.player.x + 400);
  let hitBeforeBreach = false;
  for (let i = 0; i < 40 / STEP && !run.over; i += 1) {
    stepRun(run, idle());
    if (wall.hp > 0 && run.stats.hitsTaken > 0) hitBeforeBreach = true;
  }
  assert(!hitBeforeBreach, 'a hound hit Tamsin through a standing wall');
  assert(wall.hp < wall.maxHp, 'the hound never gnawed the wall');
});

check('dawn sends the hounds away', () => {
  const run = createRun({ camp: CAMPS[0], seed: 9 });
  run.time = DAY.seconds * (DAY.nightEnd - 0.01);
  run.clock = clockOf(run.time);
  run.duskAsked = true;
  run.tonight = [];
  fireAt(run, run.player.x);
  spawnCreature(run, 'hound', run.player.x + 300);
  steps(run, 25);
  assert(!run.creatures.some((c) => c.kind === 'hound'), 'hounds stayed after dawn');
});

check('no hounds walk on the first day', () => {
  const run = createRun({ camp: ENDLESS, seed: 10 });
  steps(run, DAY.seconds * 0.4);
  assert(!run.creatures.some((c) => c.kind === 'hound'), 'a hound appeared by day');
});

check('the clock runs dawn, day, dusk, night in order', () => {
  const order = [];
  for (let f = 0; f < 1; f += 0.01) {
    const c = clockOf(DAY.seconds * f);
    if (order.at(-1) !== c.phase) order.push(c.phase);
    assert(c.isNight === (f >= DAY.nightStart && f < DAY.nightEnd), `isNight wrong at ${f}`);
  }
  assert(order.join(',') === 'dawn,day,dusk,night,dawn', order.join(','));
});

check('a lantern burns only from dusk to dawn, and resin refills it', () => {
  const run = createRun({ camp: CAMPS[0], seed: 4 });
  const lantern = createStructure('lantern', run.player.x + 40);
  run.structures.push(lantern);
  steps(run, 30);
  assert(lantern.fuel === 300, `a lantern burned by day: ${lantern.fuel}`);
  atNight(run);
  steps(run, 20);
  assert(lantern.fuel < 290 && lantern.fuel > 270, `a lantern did not burn at night: ${lantern.fuel}`);
  addItem(run.satchel, 'resin', 1, 20);
  lantern.fuel = 50;
  stepRun(run, { ...idle(), stoke: true });
  assert(lantern.fuel > 299 && countItem(run.satchel, 'resin') === 0, `resin did not refill it: ${lantern.fuel}`);
});

check('the dusk choice charges its cost', () => {
  const run = createRun({ camp: CAMPS[0], seed: 11 });
  addItem(run.satchel, 'wood', 6, 20);
  run.time = DAY.seconds * (DAY.duskStart - 0.002);
  run.clock = clockOf(run.time);
  steps(run, 2, { left: false, right: false, slot: null, choice: null });
  assert(run.dusk, 'no dusk card');
  const wood = countItem(run.satchel, 'wood');
  stepRun(run, { ...idle(), choice: 0 });
  assert(!run.dusk && countItem(run.satchel, 'wood') === wood - 3, 'safe choice did not cost 3 wood');
});

check('same seed and same input give the same run', () => {
  const play = () => {
    const run = createRun({ camp: ENDLESS, seed: 99 });
    let k = 0;
    steps(run, DAY.seconds * 1.2, () => {
      k += 1;
      return { left: k % 400 < 150, right: k % 400 > 250, use: k % 37 === 0, eat: k % 900 === 0, slot: null, choice: 'skip' };
    });
    return JSON.stringify([run.player.x, run.vitals, run.satchel, run.creatures.map((c) => [c.kind, Math.round(c.x), c.state]), run.stats]);
  };
  assert(play() === play(), 'two identical runs differ');
});

check('random play never breaks the numbers (sim fuzz, 6 runs)', () => {
  for (let seed = 0; seed < 6; seed += 1) {
    const camp = seed % 2 ? ENDLESS : CAMPS[(seed * 5) % CAMPS.length];
    const run = createRun({ camp, seed: 1000 + seed });
    let r = seed * 7 + 1;
    const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
    let input = idle();
    for (let i = 0; i < 60 * 300 && !run.over; i += 1) {
      if (i % 20 === 0) {
        input = { left: rnd() < 0.3, right: rnd() < 0.3, run: rnd() < 0.3, jump: rnd() < 0.05, use: rnd() < 0.3, eat: rnd() < 0.03, stoke: rnd() < 0.03, rest: rnd() < 0.2, build: rnd() < 0.05, slot: rnd() < 0.1 ? Math.floor(rnd() * 10) : null, choice: rnd() < 0.5 ? Math.floor(rnd() * 3) : 'skip' };
      } else input = { ...input, jump: false, use: false, eat: false, stoke: false, build: false, slot: null };
      stepRun(run, input);
      if (i % 120 === 0) {
        if (rnd() < 0.1) placeBuild(run, ['campfire', 'palisade', 'stakes', 'snare', 'rack', 'lantern', 'brazier', 'hut'][Math.floor(rnd() * 8)]);
        if (rnd() < 0.1) craft(run, ['rope', 'axe', 'spear', 'torch', 'poultice', 'roastEel', 'berryCake', 'stew', 'cloak'][Math.floor(rnd() * 9)]);
        const nums = [run.player.x, run.player.y, ...Object.values(run.vitals).filter((v) => typeof v === 'number'), ...run.creatures.map((c) => c.x)];
        assert(nums.every(Number.isFinite), `non-finite number in run ${seed} at step ${i}`);
        assert(run.satchel.every((s) => s === null || s.n > 0), `empty stack left in satchel (run ${seed})`);
        assert(Object.values(run.vitals).filter((v) => typeof v === 'number').every((v) => v >= 0), 'a vital went negative');
      }
    }
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
