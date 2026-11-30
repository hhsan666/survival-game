// Gloamfen: boot, the screen flow (title, play, journal, results) and the fixed-step loop.
import { createRun, stepRun, craft, selectedItem, contextHint } from './sim/game.js';
import { CAMPS, ENDLESS, KEEPSAKES, campById, freshRecords, recordRun } from './sim/campaign.js';
import { STEP, VIEW, DAY } from './sim/config.js';
import { RECIPES, BUILDS } from './sim/items.js';
import { fireLightAt } from './sim/structures.js';
import { createCamera, updateCamera, drawSky, drawBackdrop, drawGround, drawNodes, drawStructures, drawLighting, drawWeather, drawForeground } from './view/scene.js';
import { drawTamsin, drawPip, drawCreatures, spawnFx, drawParticles, emitEmbers } from './view/actors.js';
import { drawTopBand, drawBottomBand, drawEdgeWarnings, drawBanner, drawFloaters, drawBuildBar, drawCraftPanel, drawHint, drawBuildGhost } from './view/hud.js';
import { drawTitle, drawJournal, drawDusk, drawResults, drawPause } from './view/screens.js';
import { attachInput, isHeld, took, takeClicks, takeWheel, digitPressed, clearPresses } from './input.js';
import { unlockAudio, play, ambience, setMuted } from './audio/sound.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const darkCanvas = document.createElement('canvas');
darkCanvas.width = VIEW.width;
darkCanvas.height = VIEW.height;
const statusLine = document.getElementById('status');

const RECORDS_KEY = 'gloamfen.records.v1';
const records = loadRecords();
const app = {
  mode: 'title', run: null, cam: createCamera(), particles: [], hits: [], t: 0, acc: 0,
  menu: { index: 0, items: [] }, journalCamp: Math.max(0, records.unlocked - 1), craftOpen: false, paused: false,
  offer: [], chosen: null, eventsSeen: 0, creaturesSeen: 0, demo: null, recorded: false,
};

function loadRecords() {
  if (params.has('fresh')) return freshRecords();
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    return raw ? { ...freshRecords(), ...JSON.parse(raw) } : freshRecords();
  } catch {
    return freshRecords();
  }
}

function saveRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Private windows may refuse storage; the run still plays.
  }
}

function runSeed(camp) {
  const s = Number(params.get('seed'));
  return Number.isFinite(s) && params.has('seed') ? s : (records.runs * 7919 + camp.id.length * 104729 + 17) >>> 0;
}

function startRun(camp) {
  app.run = createRun({ camp, seed: runSeed(camp), keepsakes: records.keepsakes });
  app.cam = createCamera();
  updateCamera(app.cam, app.run, 0, { zoom: 1.65 });
  app.mode = 'play';
  app.particles = [];
  app.craftOpen = false;
  app.paused = false;
  app.eventsSeen = 0;
  app.recorded = false;
  app.chosen = null;
  clearPresses();
}

function nextCamp() {
  const idx = Math.min(records.unlocked - 1, CAMPS.length - 1);
  return CAMPS[idx];
}

function buildMenu() {
  const next = nextCamp();
  app.menu.items = [
    { label: records.runs ? `Continue · ${next.name}` : `Set out · ${next.name}`, sub: `${next.nights} nights`, act: () => startRun(next) },
    { label: 'Field Journal & camps', sub: 'J', act: () => { app.mode = 'journal'; } },
    { label: 'The Endless Fen', sub: `best ${records.endlessBest}`, act: () => startRun(ENDLESS) },
  ];
}

function demoRun() {
  if (!app.demo) {
    app.demo = createRun({ camp: CAMPS[0], seed: 3 });
    app.demo.time = DAY.seconds * 0.6;
    app.demo.banner = null;
    app.demo.say = null;
    app.demo.sayQueue = [];
    app.demo.structures.push({ id: 'campfire', x: app.demo.player.x + 60, hp: 40, maxHp: 40, fuel: 200, flare: 0, hitFlash: 0, age: 0 });
  }
  return app.demo;
}

// ---------------------------------------------------------------- update

function handleClicks() {
  const clicks = takeClicks();
  let sceneClick = false;
  for (const c of clicks) {
    const hit = [...app.hits].reverse().find((h) => c.x >= h.x && c.x <= h.x + h.w && c.y >= h.y && c.y <= h.y + h.h);
    if (hit) doAction(hit.action);
    else if (app.mode === 'play') sceneClick = true;
  }
  return sceneClick;
}

function doAction(a) {
  const run = app.run;
  if (a.type === 'menu') app.menu.items[a.index]?.act();
  else if (a.type === 'slot' && run) run.player.selected = a.index;
  else if (a.type === 'buildPick' && run) run.buildIndex = a.index;
  else if (a.type === 'craft' && run) play(craft(run, a.id).ok ? 'craft' : 'error');
  else if (a.type === 'dusk' && run) app.pendingChoice = a.index;
  else if (a.type === 'keepsake') app.chosen = a.id;
  else if (a.type === 'camp') {
    if (a.index < records.unlocked) {
      if (app.journalCamp === a.index) startRun(CAMPS[a.index]);
      app.journalCamp = a.index;
    }
  } else if (a.type === 'resume') app.paused = false;
}

function updatePlay(dt) {
  const run = app.run;
  const sceneClick = handleClicks();
  if (took('Escape')) {
    if (app.craftOpen) app.craftOpen = false;
    else if (run.buildMode) run.buildMode = false;
    else app.paused = !app.paused;
  }
  if (app.paused) {
    if (took('KeyJ')) { app.mode = 'journal'; app.paused = false; }
    if (took('KeyT')) { app.mode = 'title'; app.paused = false; buildMenu(); }
    return;
  }
  if (took('KeyC')) {
    app.craftOpen = !app.craftOpen;
    run.buildMode = false;
  }
  if (took('KeyJ')) { app.mode = 'journal'; return; }
  let digit = digitPressed();
  const wheel = takeWheel();
  if (wheel && !app.craftOpen) run.player.selected = (run.player.selected + wheel + run.satchel.length) % run.satchel.length;
  let choice = app.pendingChoice ?? null;
  app.pendingChoice = null;
  if (run.dusk) {
    if (digit !== null && digit <= 2) choice = digit;
    if (took('Space')) choice = 'skip';
    digit = null;
  }
  if (app.craftOpen && digit !== null) {
    const r = RECIPES[digit];
    if (r) play(craft(run, r.id).ok ? 'craft' : 'error');
    digit = null;
  }
  const intent = {
    left: isHeld('KeyA', 'ArrowLeft'),
    right: isHeld('KeyD', 'ArrowRight'),
    run: isHeld('ShiftLeft', 'ShiftRight'),
    jump: took('Space', 'KeyW', 'ArrowUp'),
    use: took('KeyE') || sceneClick,
    eat: took('KeyQ'),
    stoke: took('KeyF'),
    rest: isHeld('KeyR'),
    slot: run.buildMode && digit !== null ? Math.min(digit, BUILDS.length - 1) : digit,
    build: took('KeyB'),
    choice,
  };
  if (intent.build) app.craftOpen = false;
  app.acc += dt;
  let first = true;
  while (app.acc >= STEP) {
    const steps = run.timeScale > 1 ? run.timeScale : 1;
    for (let k = 0; k < steps; k += 1) {
      stepRun(run, first ? intent : { ...intent, jump: false, use: false, eat: false, stoke: false, build: false, slot: null, choice: null });
      first = false;
    }
    app.acc -= STEP;
  }
  soundsFor(run);
  if (run.over && !app.recorded) finishRun();
}

function finishRun() {
  const run = app.run;
  app.recorded = true;
  recordRun(records, run);
  const pool = KEEPSAKES.map((k) => k.id).filter((id) => !records.keepsakes.includes(id));
  app.offer = [];
  let i = Math.floor(run.time * 13) % Math.max(1, pool.length);
  while (app.offer.length < 3 && pool.length) {
    app.offer.push(pool.splice(i % pool.length, 1)[0]);
    i += 5;
  }
  saveRecords();
  app.resultsAt = app.t;
  play(run.won ? 'win' : 'fall');
}

function updateResults() {
  handleClicks();
  const d = digitPressed();
  if (d !== null && app.offer[d]) app.chosen = app.offer[d];
  const keep = () => {
    if (app.chosen && !records.keepsakes.includes(app.chosen)) {
      records.keepsakes.push(app.chosen);
      if (records.keepsakes.length > 3) records.keepsakes.shift();
      saveRecords();
    }
  };
  if (took('KeyR')) { keep(); startRun(app.run.camp); }
  else if (took('KeyN', 'Enter')) { keep(); startRun(app.run.camp.id === 'endless' ? ENDLESS : nextCamp()); }
  else if (took('KeyJ')) { keep(); app.mode = 'journal'; }
  else if (took('Escape')) { keep(); app.mode = 'title'; buildMenu(); }
}

function updateTitle() {
  handleClicks();
  if (took('ArrowDown', 'KeyS')) app.menu.index = (app.menu.index + 1) % app.menu.items.length;
  if (took('ArrowUp', 'KeyW')) app.menu.index = (app.menu.index + app.menu.items.length - 1) % app.menu.items.length;
  if (took('Enter', 'Space', 'KeyE')) app.menu.items[app.menu.index].act();
  if (took('KeyJ')) app.mode = 'journal';
}

function updateJournal() {
  handleClicks();
  if (took('ArrowRight', 'KeyD')) app.journalCamp = Math.min(records.unlocked - 1, app.journalCamp + 1);
  if (took('ArrowLeft', 'KeyA')) app.journalCamp = Math.max(0, app.journalCamp - 1);
  if (took('Enter')) startRun(CAMPS[app.journalCamp]);
  if (took('Escape', 'KeyJ')) {
    if (app.run && !app.run.over) app.mode = 'play';
    else { app.mode = 'title'; buildMenu(); }
  }
}

const SOUND_FOR = { build: 'build', hurt: 'hurt', eat: 'eat', stoke: 'stoke', dusk: 'dusk', night: 'night', dawn: 'dawn', snare: 'snare', craft: 'craft', kill: 'hit', breach: 'breach' };

function soundsFor(run) {
  for (; app.eventsSeen < run.events.length; app.eventsSeen += 1) {
    const s = SOUND_FOR[run.events[app.eventsSeen].kind];
    if (s) play(s);
  }
  for (const e of run.fx) {
    if (e.type === 'chips') play('chop');
    else if (e.type === 'pickup') play('pick');
    else if (e.type === 'swing') play('swing');
    else if (e.type === 'hit') play('hit');
  }
  const hounds = run.creatures.filter((c) => c.kind === 'hound').length;
  if (hounds > app.creaturesSeen) play('howl');
  app.creaturesSeen = hounds;
}

// ---------------------------------------------------------------- render

function drawWorld(run, opts = {}) {
  const cam = app.cam;
  const t = app.t;
  drawSky(ctx, run, cam, t);
  drawBackdrop(ctx, run, cam);
  ctx.save();
  const shake = run.shake * 6;
  ctx.translate(VIEW.width / 2 - cam.x * cam.zoom + (Math.random() - 0.5) * shake, groundScreenY() - cam.y * cam.zoom + (Math.random() - 0.5) * shake);
  ctx.scale(cam.zoom, cam.zoom);
  drawGround(ctx, run, cam, t);
  drawNodes(ctx, run, cam, t);
  drawStructures(ctx, run, cam, t);
  if (!opts.demo) drawBuildGhost(ctx, run);
  drawCreatures(ctx, run, cam, t, { tags: false });
  const p = run.player;
  if (!opts.demo) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const held = selectedItem(run);
    drawTamsin(ctx, { facing: p.facing, step: p.step, swing: p.swing, hurt: p.hurtFlash, torch: p.torchLit, tool: ['axe', 'spear', 'torch'].includes(held) ? held : null, resting: p.resting, cloak: p.cloak, alive: p.alive, gather: p.action?.kind === 'gather' }, (1 - run.clock.sun) * (1 - fireLightAt(run, p.x)), t);
    ctx.restore();
    const alarmed = run.creatures.some((c) => c.kind !== 'hog' && Math.abs(c.x - p.x) < 300);
    if (p.alive) drawPip(ctx, p.x, p.y, p.facing, alarmed, 1 - run.clock.sun, t);
  }
  spawnFx(app.particles, run);
  emitEmbers(app.particles, run);
  drawParticles(ctx, app.particles, 1 / 60);
  ctx.restore();
  drawLighting(ctx, darkCanvas, run, cam, t);
  drawWeather(ctx, run, t);
  drawForeground(ctx, run, cam, t);
  if (!opts.demo) {
    drawCreatures(ctx, run, cam, t, { bodies: false });
    drawFloaters(ctx, run, cam);
    drawEdgeWarnings(ctx, run, cam, t);
  }
}

function groundScreenY() {
  return Math.round(VIEW.topBand + (VIEW.height - VIEW.topBand - VIEW.bottomBand) * 0.8);
}

function render() {
  app.hits = [];
  ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
  if (app.mode === 'title') {
    const demo = demoRun();
    demo.time += 1 / 60;
    demo.clock = { ...demo.clock, ...clockAt(demo.time) };
    updateCamera(app.cam, demo, 1 / 60, { zoom: 1.2 });
    drawWorld(demo, { demo: true });
    drawTitle(ctx, app.menu, records, app.t, app.hits);
    return;
  }
  if (app.mode === 'journal') {
    drawJournal(ctx, records, app.journalCamp, app.t, app.hits);
    return;
  }
  const run = app.run;
  drawWorld(run);
  drawTopBand(ctx, run);
  drawBottomBand(ctx, run, app.hits, app.t);
  if (!run.over) {
    drawBanner(ctx, run);
    drawBuildBar(ctx, run, app.cam, app.hits);
    if (app.craftOpen) drawCraftPanel(ctx, run, app.hits);
    else if (!run.dusk && !run.buildMode) drawHint(ctx, contextHint(run));
    if (run.dusk) drawDusk(ctx, run, app.hits);
    if (app.paused) drawPause(ctx, app.hits);
  } else if (app.t - app.resultsAt > 0.8) {
    drawResults(ctx, run, app.offer, app.chosen, app.t, app.hits);
  }
}

import { clockOf } from './sim/daynight.js';
function clockAt(time) {
  return clockOf(time);
}

// ---------------------------------------------------------------- loop

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  const backing = Math.min(2, Math.max(1, scale * (window.devicePixelRatio || 1)));
  canvas.width = Math.round(VIEW.width * backing);
  canvas.height = Math.round(VIEW.height * backing);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  app.t += dt;
  if (app.mode === 'play') {
    if (app.run.over) updateResults();
    else updatePlay(dt);
    if (app.mode === 'play') {
      updateCamera(app.cam, app.run, dt);
      ambience(app.run, fireLightAt(app.run, app.run.player.x));
    }
  } else if (app.mode === 'title') updateTitle();
  else if (app.mode === 'journal') updateJournal();
  render();
  if (app.mode === 'play' && statusLine) statusLine.textContent = app.run.over ? (app.run.won ? 'Camp survived' : 'Tamsin fell') : `${app.run.clock.phase} ${app.run.clock.day}`;
  requestAnimationFrame(frame);
}

attachInput(canvas, unlockAudio);
setMuted(params.has('mute'));
window.addEventListener('resize', fitCanvas);
fitCanvas();
buildMenu();
if (params.get('camp')) startRun(campById(params.get('camp')));
requestAnimationFrame(frame);

// A read-only view of the game for the repository's play-test scripts (tools/): what is on screen, never a control.
window.__gloamfen = {
  snapshot() {
    const run = app.run;
    return {
      mode: app.mode, paused: app.paused, craftOpen: app.craftOpen, records: JSON.parse(JSON.stringify(records)),
      run: run && {
        time: run.time, clock: run.clock, over: run.over, won: run.won, fall: run.fall, dusk: Boolean(run.dusk), weather: run.weatherNow,
        player: { x: run.player.x, facing: run.player.facing, alive: run.player.alive, selected: run.player.selected, wading: run.player.wading, action: run.player.action?.kind ?? null },
        vitals: { ...run.vitals }, satchel: run.satchel.map((s) => s && { ...s }), buildMode: run.buildMode, buildIndex: run.buildIndex,
        structures: run.structures.map((s) => ({ id: s.id, x: s.x, hp: s.hp, fuel: s.fuel ?? null })),
        creatures: run.creatures.map((c) => ({ kind: c.kind, x: c.x, state: c.state, hp: c.hp })),
        nodes: run.fen.nodes.map((n) => ({ kind: n.kind, x: n.x, amount: n.amount })), pools: run.fen.pools,
        stats: run.stats, events: run.events.length, timeScale: run.timeScale,
      },
    };
  },
};
