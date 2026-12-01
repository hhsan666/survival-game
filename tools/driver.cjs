// A play-test driver for Gloamfen: it plays the game with ordinary key presses in headless Chromium,
// reading window.__gloamfen.snapshot() only to decide where to walk and what to press.
// Used by tools/capture.cjs (the screenshots) and tools/playthrough.cjs (the offline play-through).
const { spawn } = require('node:child_process');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');

async function startServer(port) {
  const child = spawn(process.execPath, [path.join(ROOT, 'serve.ts'), '--port', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve) => child.stdout.once('data', resolve));
  return child;
}

/** Open the game with every request outside the local server blocked and counted. */
async function openGame({ port, query = '', viewport = { width: 1024, height: 640 } }) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const problems = { console: [], blocked: [] };
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.console.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.console.push(`pageerror: ${e.message}`));
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(`http://127.0.0.1:${port}/`)) return route.continue();
    problems.blocked.push(url);
    return route.abort();
  });
  await page.goto(`http://127.0.0.1:${port}/${query}`);
  await page.waitForTimeout(800);
  return { browser, page, problems };
}

function makeBot(page) {
  const snap = () => page.evaluate(() => window.__gloamfen.snapshot());
  const wait = (ms) => page.waitForTimeout(ms);
  const press = async (key, ms = 60) => {
    await page.keyboard.down(key);
    await wait(ms);
    await page.keyboard.up(key);
    await wait(40);
  };
  const count = (s, id) => s.run.satchel.reduce((n, slot) => n + (slot && slot.id === id ? slot.n : 0), 0);

  async function walkTo(x, { tolerance = 8, run = true, guard } = {}) {
    for (let i = 0; i < 600; i += 1) {
      const s = await snap();
      if (!s.run || s.run.over) return s;
      if (s.run.dusk) await press('Space');
      if (guard && (await guard(s))) return s;
      const dx = x - s.run.player.x;
      if (Math.abs(dx) <= tolerance) break;
      const key = dx > 0 ? 'KeyD' : 'KeyA';
      const fast = run && Math.abs(dx) > 120;
      if (fast) await page.keyboard.down('ShiftLeft');
      await page.keyboard.down(key);
      await wait(Math.min(250, Math.max(30, Math.abs(dx) * (fast ? 2.5 : 4))));
      await page.keyboard.up(key);
      if (fast) await page.keyboard.up('ShiftLeft');
    }
    return snap();
  }

  async function face(dir) {
    const s = await snap();
    if (s.run.player.facing !== dir) await press(dir > 0 ? 'KeyD' : 'KeyA', 30);
  }

  /** Gather from the nearest node of a kind until `want` more of `item` are in the satchel. */
  async function gather(kind, item, want, { near, maxNodes = 4, skip = [] } = {}) {
    const start = count(await snap(), item);
    const tried = new Set(skip);
    for (let n = 0; n < maxNodes; n += 1) {
      let s = await snap();
      if (count(s, item) - start >= want || s.run.over) break;
      const from = near ?? s.run.player.x;
      const node = s.run.nodes.filter((o) => o.kind === kind && o.amount > 0 && !tried.has(o.x)).sort((a, b) => Math.abs(a.x - from) - Math.abs(b.x - from))[0];
      if (!node) break;
      tried.add(node.x);
      const side = s.run.player.x < node.x ? -1 : 1;
      await walkTo(node.x + side * 34);
      await face(-side);
      for (let k = 0; k < 40; k += 1) {
        s = await snap();
        if (count(s, item) - start >= want || s.run.over) break;
        const live = s.run.nodes.find((o) => o.x === node.x);
        if (!live || live.amount <= 0) break;
        if (s.run.player.action !== 'gather') await press('KeyE');
        await wait(220);
      }
    }
    return count(await snap(), item) - start;
  }

  async function selectSlotOf(item) {
    const s = await snap();
    const i = s.run.satchel.findIndex((slot) => slot && slot.id === item);
    if (i >= 0) await press(i === 9 ? 'Digit0' : `Digit${i + 1}`);
    return i;
  }

  async function build(index, dir) {
    await face(dir);
    let s = await snap();
    if (!s.run.buildMode) await press('KeyB');
    await press(`Digit${index + 1}`);
    await press('KeyE');
    s = await snap();
    if (s.run.buildMode) await press('KeyB');
    return snap();
  }

  async function craft(index) {
    await press('KeyC');
    await press(`Digit${index + 1}`);
    await press('KeyC');
    return snap();
  }

  /** Hold R (rest by the fire) until the predicate holds or the run ends. */
  async function restUntil(pred, maxMs = 240000) {
    const t0 = Date.now();
    await page.keyboard.down('KeyR');
    try {
      while (Date.now() - t0 < maxMs) {
        const s = await snap();
        if (s.run.over || (await pred(s))) return s;
        if (s.run.dusk) {
          await page.keyboard.up('KeyR');
          return s;
        }
        await wait(150);
      }
    } finally {
      await page.keyboard.up('KeyR');
    }
    return snap();
  }

  return { snap, wait, press, walkTo, face, gather, build, craft, selectSlotOf, restUntil, count };
}

/**
 * Play the first camp (Heron Stile) from the title menu to its result with ordinary input: a fire, the palisade
 * the camp asks for, two nights held by the fire. Returns the last snapshot.
 */
async function playFirstCamp(bot, log = () => {}) {
  await bot.press('Enter');
  await bot.wait(500);
  let s = await bot.snap();
  const campX = s.run.player.x;
  await bot.gather('deadfall', 'wood', 3, { near: campX });
  await bot.gather('willow', 'wood', 5, { near: campX - 400 });
  await bot.gather('rock', 'stone', 2, { near: 400 });
  await bot.gather('reeds', 'reed', 4, { near: campX });
  await bot.walkTo(campX);
  await bot.build(0, 1);
  await bot.walkTo(campX - 80);
  await bot.build(1, -1);
  for (let night = 1; night <= 2; night += 1) {
    const fire = (await bot.snap()).run.structures.find((x) => x.id === 'campfire');
    for (let k = 0; k < 2 && fire; k += 1) {
      const q = await bot.snap();
      if (!q.run.satchel.some((x) => x && (x.id === 'wood' || x.id === 'peat'))) break;
      await bot.walkTo(fire.x - 30, { tolerance: 12 });
      await bot.press('KeyF');
    }
    await bot.restUntil((q) => q.run.dusk || q.run.clock.isNight || q.run.over, 240000);
    s = await bot.snap();
    if (s.run.dusk) await bot.press('Space');
    for (let i = 0; i < 3000; i += 1) {
      s = await bot.snap();
      if (s.run.over || (!s.run.clock.isNight && s.run.stats.nightsSurvived >= night)) break;
      const p = s.run.player;
      const near = s.run.creatures.filter((c) => c.kind !== 'hog' && Math.abs(c.x - p.x) < 80)[0];
      if (near) {
        await bot.face(Math.sign(near.x - p.x) || 1);
        await bot.press('KeyE');
      } else {
        if (s.run.vitals.hunger < 40) await bot.press('KeyQ');
        await bot.wait(150);
      }
    }
    log(`first camp, night ${night}: over=${s.run.over} won=${s.run.won} health=${Math.round(s.run.vitals.health)}`);
    if (s.run.over) break;
  }
  await bot.wait(1500);
  return bot.snap();
}

module.exports = { ROOT, startServer, openGame, makeBot, playFirstCamp };
