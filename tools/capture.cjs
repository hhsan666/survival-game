// Takes Gloamfen's screenshots by playing the game with ordinary keyboard input (see driver.cjs):
// the Endless Fen from the title menu, a day of gathering and building, two nights, the fall, the journal.
//   node tools/capture.cjs [outDir]      (needs Playwright's Chromium; writes candidate JPEGs to outDir)
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, startServer, openGame, makeBot, playFirstCamp } = require('./driver.cjs');

const OUT = path.resolve(process.argv[2] ?? path.join(ROOT, 'tools', 'out'));
const PORT = 8200 + Math.floor(Math.random() * 500);
const SEED = Number(process.env.SEED ?? 11);
const COVER_NIGHT = Number(process.env.COVER_NIGHT ?? 2);
const CAMPAIGN_FIRST = process.env.CAMPAIGN_FIRST === '1';

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await startServer(PORT);
  const { browser, page, problems } = await openGame({ port: PORT, query: `?fresh=1&mute=1&seed=${SEED}` });
  const bot = makeBot(page);
  const shot = async (name, quality = 88) => {
    const file = path.join(OUT, `${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality });
    console.log(`shot ${name} (${fs.statSync(file).size} bytes)`);
  };
  try {
    if (CAMPAIGN_FIRST) {
      // The first camp of the campaign, won the ordinary way, so the journal and the results show progress.
      const done = await playFirstCamp(bot, console.log);
      console.log('first camp', JSON.stringify({ won: done.run?.won, stars: done.records.stars }));
      await bot.press('Escape'); // back to the title, carrying no keepsake so the Endless run plays the same rules
      await bot.wait(600);
    }
    // Title → The Endless Fen.
    await bot.press('ArrowDown');
    await bot.press('ArrowDown');
    await bot.press('Enter');
    await bot.wait(600);
    let s = await bot.snap();
    const campCenter = s.run.player.x;
    const willow = s.run.nodes.filter((n) => n.kind === 'willow').sort((a, b) => Math.abs(a.x - campCenter) - Math.abs(b.x - campCenter))[0];
    const campX = willow.x + (willow.x < campCenter ? 150 : -150);
    console.log('camp at', Math.round(campX), 'willow at', Math.round(willow.x));

    // Day 1: wood and resin from the willow carr (sparing the camp's own willow for the day scene), stone and flint
    // from the hummock, reeds near camp.
    await bot.gather('willow', 'wood', 12, { near: campX - 300, maxNodes: 5, skip: [willow.x] });
    await bot.gather('deadfall', 'wood', 3);
    await bot.gather('rock', 'stone', 4, { near: 500 });
    s = await bot.snap();
    if (bot.count(s, 'flint') < 1) await bot.gather('rock', 'flint', 1, { maxNodes: 3 });
    await bot.gather('reeds', 'reed', 7, { near: campX });
    await bot.gather('peat', 'peat', 5, { near: campX, maxNodes: 3 });
    s = await bot.snap();
    console.log('satchel', JSON.stringify(s.run.satchel.filter(Boolean)));

    // Build the camp: fire in the middle, a palisade each side, a drying rack, then a spear and a torch.
    await bot.walkTo(campX);
    await bot.build(0, 1); // campfire to the east of Tamsin
    await bot.walkTo(campX - 70);
    await bot.build(1, -1); // west palisade
    await bot.walkTo(campX + 120);
    await bot.build(1, 1); // east palisade
    await bot.walkTo(campX + 20);
    await bot.build(4, -1); // drying rack beside the fire
    await bot.craft(2); // eel spear
    await bot.craft(3); // pitch torch (if resin was found)
    if (process.env.MORE_BUILDS === '1') {
      // A snare outside the east wall and a lantern pole inside the camp.
      await bot.gather('willow', 'wood', 3, { near: campX - 700, maxNodes: 2, skip: [willow.x] });
      await bot.craft(0); // reed rope
      await bot.walkTo(campX + 190);
      await bot.build(3, 1); // snare trap, outside the east wall
      await bot.walkTo(campX + 75);
      await bot.build(5, 1); // lantern pole, between the fire and the east wall
    }
    s = await bot.snap();
    console.log('built', JSON.stringify(s.run.structures.map((x) => x.id)), 'clock', s.run.clock.label);

    // Day scene: gather beside what was built, a willow by the camp if one still stands, else reeds or berries there.
    s = await bot.snap();
    const w2 = s.run.nodes
      .filter((n) => n.amount > 0 && Math.abs(n.x - campX) < 300 && ['willow', 'reeds', 'berries'].includes(n.kind))
      .sort((a, b) => (a.kind === 'willow' ? 0 : 1) - (b.kind === 'willow' ? 0 : 1) || Math.abs(a.x - campX) - Math.abs(b.x - campX))[0];
    console.log('day scene at', w2 ? `${w2.kind} ${Math.round(w2.x)} (${w2.amount})` : 'nothing near camp');
    if (w2) {
      const side = s.run.player.x < w2.x ? -1 : 1;
      await bot.walkTo(w2.x + side * 34);
      await bot.face(-side);
      await bot.press('KeyE');
      await bot.wait(700);
      await shot('day-a');
      await bot.wait(500);
      await shot('day-b');
      // The same moment with the build bar open: what each build costs, and the ghost of where it would stand.
      await bot.press('KeyB');
      await bot.press('Digit3');
      await bot.wait(400);
      await shot('day-c');
      await bot.press('KeyB');
    }

    // Eels: spear them at the nearest pool, hang them on the rack.
    await bot.selectSlotOf('spear');
    await bot.gather('eels', 'eel', 2, { maxNodes: 2 });
    await bot.walkTo(campX + 5);
    await bot.face(-1);
    for (let i = 0; i < 2; i += 1) await bot.press('KeyE');
    await bot.selectSlotOf('torch');

    // Rest by the fire to dusk; spend the last light; hold the camp through night 1.
    await feedFire(bot, 1);
    await bot.walkTo(campX - 30);
    s = await bot.restUntil((q) => q.run.dusk || q.run.clock.phase === 'dusk');
    await duskChoice(bot);
    await holdCamp(bot, campX, async () => false, 1);
    // Later nights before the cover night: hold the camp through each, feed the fire, rest the day away.
    for (let night = 2; night < COVER_NIGHT; night += 1) {
      await prepareCamp(bot, campX);
      await feedFire(bot, 2);
      await bot.restUntil((q) => q.run.dusk || q.run.clock.isNight, 200000);
      await duskChoice(bot);
      await holdCamp(bot, campX, async () => false, night);
      console.log(`night ${night} held`, JSON.stringify((await bot.snap()).run.vitals));
    }
    // The cover night: ready the camp, feed the fire, rest to dusk, then the pack.
    if (COVER_NIGHT > 2) await prepareCamp(bot, campX);
    await feedFire(bot, 2);
    await bot.restUntil((q) => q.run.dusk || q.run.clock.isNight, 200000);
    if ((await bot.snap()).run.dusk) {
      await bot.wait(700);
      await shot('dusk');
    }
    await duskChoice(bot);
    let covers = 0;
    let flees = 0;
    let nightStart = null;
    await holdCamp(bot, campX, async (q) => {
      const p = q.run.player;
      if (q.run.clock.isNight && nightStart === null) nightStart = q.run.time;
      const close = q.run.creatures.filter((c) => c.kind === 'hound' && Math.abs(c.x - p.x) < 190);
      const hot = close.some((c) => c.state === 'LUNGE' || c.state === 'CHARGE');
      const stalkerInView = COVER_NIGHT < 3 || q.run.creatures.some((c) => c.kind === 'stalker' && Math.abs(c.x - p.x) < 300);
      // A pack on Tamsin with one hound charging, or any hound close while a banner names the night's danger;
      // a hound just sent fleeing by the torch is the moment most worth having, so it gets frames of its own.
      const fleeing = q.run.creatures.some((c) => c.kind === 'hound' && c.state === 'FLEE' && Math.abs(c.x - p.x) < 260);
      const ready = (close.length >= 2 && hot) || (q.run.banner && close.length >= 1);
      if (q.run.clock.isNight && stalkerInView && ((fleeing && flees < 6) || (ready && !fleeing && covers - flees < 6))) {
        if (fleeing) flees += 1;
        await shot(`cover-${covers}`);
        console.log(`cover-${covers}`, JSON.stringify({ banner: q.run.banner, say: q.run.say, weather: q.run.weather, close: close.length, fleeing }));
        covers += 1;
      }
      return covers >= 12 || (nightStart !== null && q.run.time - nightStart > (COVER_NIGHT >= 3 ? 55 : 40));
    }, COVER_NIGHT);
    // Let the night take her: put the torch away (an empty hand gives no light) and step out toward the pack.
    s = await bot.snap();
    const empty = s.run.satchel.findIndex((slot) => slot === null);
    if (empty >= 0) await bot.press(empty === 9 ? 'Digit0' : `Digit${empty + 1}`);
    for (let i = 0; i < 160; i += 1) {
      s = await bot.snap();
      if (s.run.over) break;
      const hunters = s.run.creatures.filter((c) => (c.kind === 'hound' || c.kind === 'stalker') && c.state !== 'FLEE' && c.state !== 'FADE');
      const h = hunters.sort((a, b) => Math.abs(a.x - s.run.player.x) - Math.abs(b.x - s.run.player.x))[0];
      await bot.walkTo(h ? h.x : campX - 600, { tolerance: 20, run: false });
      await bot.wait(100);
    }
    await bot.wait(2500);
    await bot.press('Digit1');
    await bot.wait(1200);
    await shot('results-a');
    await bot.wait(900);
    await shot('results-b');
    await bot.press('KeyJ');
    await bot.wait(700);
    await shot('journal');
    s = await bot.snap();
    console.log('final', JSON.stringify({ mode: s.mode, records: s.records.runs, falls: s.records.falls }));
  } finally {
    console.log('console problems:', problems.console.length, problems.console.slice(0, 5));
    console.log('blocked requests:', problems.blocked.length, problems.blocked.slice(0, 5));
    await browser.close();
    server.kill();
  }
}

/** A day's chores before the night: wood, reeds and peat, walls rebuilt each side of the fire, a fresh torch. */
async function prepareCamp(bot, campX) {
  let s = await bot.snap();
  if (s.run.over || s.run.clock.isNight) return;
  await bot.gather('willow', 'wood', 6, { near: campX, maxNodes: 3 });
  await bot.gather('deadfall', 'wood', 2, { near: campX, maxNodes: 2 });
  await bot.gather('reeds', 'reed', 4, { near: campX, maxNodes: 2 });
  await bot.gather('peat', 'peat', 3, { near: campX, maxNodes: 2 });
  // Food for the night: spear three eels, hang two on the rack to dry, roast the rest at the fire.
  await bot.selectSlotOf('spear');
  await bot.gather('eels', 'eel', 3, { maxNodes: 3 });
  s = await bot.snap();
  const rack = s.run.structures.find((x) => x.id === 'rack');
  if (rack && bot.count(s, 'eel') >= 2) {
    await bot.selectSlotOf('berries');
    await bot.walkTo(rack.x + 30, { tolerance: 10 });
    await bot.face(-1);
    await bot.press('KeyE');
    await bot.press('KeyE');
  }
  s = await bot.snap();
  const fire = s.run.structures.find((x) => x.id === 'campfire');
  if (fire) {
    await bot.walkTo(fire.x - 30, { tolerance: 12 });
    for (let k = 0; k < bot.count(s, 'eel'); k += 1) await bot.craft(5);
    s = await bot.snap();
    if (s.run.vitals.hunger < 60 && bot.count(s, 'roastEel') > 0) {
      await bot.selectSlotOf('roastEel');
      await bot.press('KeyQ');
    }
  }
  s = await bot.snap();
  const fx = fire ? fire.x : campX;
  const walls = s.run.structures.filter((x) => x.id === 'palisade' || x.id === 'stakes');
  if (!walls.some((w) => w.x < fx)) {
    await bot.walkTo(fx - 100);
    await bot.build(1, -1);
  }
  if (!walls.some((w) => w.x > fx)) {
    await bot.walkTo(fx + 100);
    await bot.build(1, 1);
  }
  s = await bot.snap();
  if (!s.run.satchel.some((x) => x && x.id === 'torch')) await bot.craft(3);
  await bot.walkTo(campX - 30);
  await bot.selectSlotOf('torch');
  console.log('camp ready', JSON.stringify(s.run.structures.map((x) => `${x.id}:${Math.round(x.hp)}`)));
}

async function feedFire(bot, times) {
  for (let i = 0; i < times; i += 1) {
    const s = await bot.snap();
    const fire = s.run.structures.find((x) => x.id === 'campfire');
    if (!fire || !(bot.count(s, 'wood') || bot.count(s, 'peat'))) return;
    await bot.walkTo(fire.x - 30, { tolerance: 12 });
    await bot.press('KeyF');
  }
}

async function duskChoice(bot) {
  const s = await bot.snap();
  if (!s.run.dusk) return;
  const peat = bot.count(s, 'peat');
  const wood = bot.count(s, 'wood');
  if (peat >= 2) await bot.press('Digit3');
  else if (wood >= 3) await bot.press('Digit1');
  else await bot.press('Space');
  await bot.wait(300);
  const q = await bot.snap();
  if (q.run.dusk) await bot.press('Space');
}

/** Stay by the fire through the night: stoke it, swing the torch at anything close, stop at dawn. */
async function holdCamp(bot, campX, onTick, night) {
  for (let i = 0; i < 2000; i += 1) {
    const s = await bot.snap();
    if (s.run.over) return;
    if (s.run.dusk) await bot.press('Space');
    if (await onTick(s)) return;
    if (!s.run.clock.isNight && s.run.stats.nightsSurvived >= night) return;
    const p = s.run.player;
    const food = s.run.satchel.some((x) => x && ['berries', 'driedEel', 'roastEel', 'berryCake', 'stew', 'mushroom', 'eel'].includes(x.id));
    if (s.run.vitals.hunger < 45 && food) await bot.press('KeyQ');
    const fire = s.run.structures.find((x) => x.id === 'campfire');
    if (fire && fire.fuel < 120 && (bot.count(s, 'peat') || bot.count(s, 'wood'))) {
      await bot.walkTo(fire.x - 30, { tolerance: 12 });
      await bot.press('KeyF');
    }
    const near = s.run.creatures.filter((c) => c.kind !== 'hog' && Math.abs(c.x - p.x) < 80).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    if (near) {
      await bot.face(Math.sign(near.x - p.x) || 1);
      await bot.press('KeyE');
    } else if (Math.abs(p.x - (campX - 30)) > 40) await bot.walkTo(campX - 30, { tolerance: 20 });
    else await bot.wait(120);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
