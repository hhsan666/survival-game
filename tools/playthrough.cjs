// Offline play-through of the first camp, title to results, with ordinary input: `node tools/playthrough.cjs`.
// Every request outside the local server is blocked and counted; any console error, blocked request, or a run
// that does not reach the results card fails it.
const { startServer, openGame, makeBot } = require('./driver.cjs');

(async () => {
  const port = 9300 + Math.floor(Math.random() * 400);
  const server = await startServer(port);
  const { browser, page, problems } = await openGame({ port, query: '?fresh=1&mute=1&seed=21' });
  const bot = makeBot(page);
  let ok = false;
  try {
    await bot.press('Enter'); // "Set out · Heron Stile"
    await bot.wait(500);
    let s = await bot.snap();
    if (s.mode !== 'play' || s.run.clock.day !== 1) throw new Error('the menu did not start the first camp');
    const campX = s.run.player.x;
    await bot.gather('deadfall', 'wood', 3, { near: campX });
    await bot.gather('willow', 'wood', 4, { near: campX - 400 });
    await bot.gather('rock', 'stone', 2, { near: 400 });
    await bot.gather('reeds', 'reed', 4, { near: campX });
    await bot.walkTo(campX);
    await bot.build(0, 1); // campfire
    await bot.walkTo(campX - 80);
    await bot.build(1, -1); // palisade: the camp's goal
    s = await bot.snap();
    console.log('built', s.run.structures.map((x) => x.id).join(', '), '· goal stats', JSON.stringify(s.run.stats.built));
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
      console.log(`night ${night}: over=${s.run.over} won=${s.run.won} health=${Math.round(s.run.vitals.health)}`);
      if (s.run.over) break;
    }
    await bot.wait(1500);
    s = await bot.snap();
    ok = Boolean(s.run?.over) && s.mode === 'play';
    console.log(`results reached: ${ok} · won: ${s.run?.won} · fall: ${s.run?.fall?.title ?? '-'}`);
  } finally {
    console.log(`console problems: ${problems.console.length} ${problems.console.slice(0, 3).join(' | ')}`);
    console.log(`blocked requests: ${problems.blocked.length}`);
    await browser.close();
    server.kill();
    process.exitCode = ok && !problems.console.length && !problems.blocked.length ? 0 : 1;
  }
})();
