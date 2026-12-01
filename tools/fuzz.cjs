// Random play in the browser: `node tools/fuzz.cjs [seconds-per-run]`.
// Mashes keys and clicks across the title, journal, camps and the Endless Fen with every outside request
// blocked, and fails on any page error, console error, blocked request, frozen clock or non-finite number.
const { startServer, openGame, makeBot } = require('./driver.cjs');

const SECONDS = Number(process.argv[2] ?? 40);
const KEYS = ['KeyA', 'KeyD', 'ShiftLeft', 'Space', 'KeyE', 'KeyQ', 'KeyF', 'KeyR', 'KeyB', 'KeyC', 'KeyJ', 'Escape', 'Enter', 'KeyN', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit0', 'ArrowDown', 'ArrowUp'];

async function fuzzRun(port, query, seed) {
  const { browser, page, problems } = await openGame({ port, query });
  const bot = makeBot(page);
  let r = seed;
  const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  const t0 = Date.now();
  let lastTime = -1;
  let frozen = 0;
  const bad = [];
  while (Date.now() - t0 < SECONDS * 1000) {
    const key = KEYS[Math.floor(rnd() * KEYS.length)];
    if (rnd() < 0.15) await page.mouse.click(Math.floor(rnd() * 1024), Math.floor(rnd() * 640));
    else await bot.press(key, 20 + Math.floor(rnd() * 300));
    const s = await bot.snap();
    if (s.mode === 'play' && s.run && !s.run.over && !s.run.dusk && !s.paused && !s.craftOpen) {
      frozen = s.run.time === lastTime ? frozen + 1 : 0;
      lastTime = s.run.time;
      const nums = [s.run.time, s.run.player.x, ...Object.values(s.run.vitals).filter((v) => typeof v === 'number'), ...s.run.creatures.map((c) => c.x)];
      if (!nums.every(Number.isFinite)) bad.push(`non-finite number at t=${s.run.time}`);
      if (frozen > 20) bad.push('the clock stopped while playing');
    }
  }
  await browser.close();
  return { problems, bad };
}

(async () => {
  const port = 8800 + Math.floor(Math.random() * 400);
  const server = await startServer(port);
  let failures = 0;
  try {
    for (const [query, seed] of [['?fresh=1&mute=1&seed=5', 11], ['?fresh=1&mute=1&camp=endless&seed=8', 29], ['?fresh=1&mute=1&camp=gloams-heart&seed=3', 47]]) {
      const { problems, bad } = await fuzzRun(port, query, seed);
      const issues = [...problems.console, ...problems.blocked.map((u) => `blocked ${u}`), ...bad];
      console.log(`${issues.length ? 'FAIL' : 'ok  '} ${query}${issues.length ? `: ${issues.slice(0, 5).join(' | ')}` : ''}`);
      failures += issues.length ? 1 : 0;
    }
  } finally {
    server.kill();
  }
  process.exitCode = failures ? 1 : 0;
})();
