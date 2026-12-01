// Whole screens and overlays: the title, the Field Journal (camps, recipes, hunters, records), the dusk choice,
// and the results card with its graph, its reasons and fixes, the replay window and the keepsake choice.
import { VIEW } from '../sim/config.js';
import { ITEMS, ITEM_COUNT, RECIPES, BUILDS } from '../sim/items.js';
import { BESTIARY } from '../sim/creatures.js';
import { CAMPS, SEASONS, KEEPSAKES, starsFor, goalProgress } from '../sim/campaign.js';
import { panel, text, outlinedText, drawIcon, INK, roundRect, alpha, mix, font } from './painter.js';
import { drawTamsin, drawHound, drawHog, drawWisp, drawStalker } from './actors.js';
import { drawStructure } from './scene.js';

const W = VIEW.width;
const H = VIEW.height;

export const HEADLINE_STATS = `${CAMPS.length} CAMPS · ${ITEM_COUNT} ITEMS · ${SEASONS.length} SEASONS · ${Object.keys(BESTIARY).length} HUNTERS`;

export function drawTitle(ctx, menu, records, t, hits) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(10,8,20,0.55)');
  g.addColorStop(0.5, 'rgba(10,8,20,0.05)');
  g.addColorStop(1, 'rgba(10,8,20,0.75)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.shadowColor = 'rgba(255,150,70,0.9)';
  ctx.shadowBlur = 30;
  outlinedText(ctx, 'GLOAMFEN', W / 2, 150, 96, '#ffe2a0', '#2a1208', 'center', 10);
  ctx.restore();
  outlinedText(ctx, 'Cut peat by day. Keep the fire by night. Outlast the fen.', W / 2, 190, 21, '#efe2c4', '#140c08', 'center', 4);
  outlinedText(ctx, HEADLINE_STATS, W / 2, 222, 15, '#ffd27a', '#140c08', 'center', 4);
  const x = W / 2 - 170;
  menu.items.forEach((item, i) => {
    const y = 262 + i * 54;
    const on = i === menu.index;
    panel(ctx, x, y, 340, 44, { dark: !on, rim: on ? '#ffd27a' : INK.wood });
    text(ctx, item.label, W / 2, y + 28, 19, on ? INK.ink : '#efe2c4', 'center');
    if (item.sub) text(ctx, item.sub, W / 2 + 160, y + 28, 11, on ? '#7a4a2a' : '#b8a888', 'right', 'normal');
    hits.push({ x, y, w: 340, h: 44, action: { type: 'menu', index: i } });
  });
  panel(ctx, 20, H - 118, 330, 100, { dark: true });
  text(ctx, 'HOW TO PLAY', 34, H - 94, 13, '#ffd27a');
  ['A/D move · Shift run · Space jump', 'E gather / swing · Q eat · F stoke fire or lantern', 'B build · C craft · J journal · hold R rest', '1–0 or click: choose satchel slot'].forEach((l, i) => text(ctx, l, 34, H - 74 + i * 16, 12, '#efe2c4', 'left', 'normal'));
  panel(ctx, W - 300, H - 118, 280, 100, { dark: true });
  text(ctx, 'RECORDS', W - 286, H - 94, 13, '#ffd27a');
  const stars = Object.values(records.stars).reduce((a, b) => a + b, 0);
  [`Camps open: ${records.unlocked}/${CAMPS.length} · stars ${stars}/${CAMPS.length * 3}`, `Runs ${records.runs} · nights survived ${records.totals.nights}`, `Endless fen best: ${records.endlessBest} nights`, `Keepsakes carried: ${records.keepsakes.length}`].forEach((l, i) => text(ctx, l, W - 286, H - 74 + i * 16, 12, '#efe2c4', 'left', 'normal'));
}

/** A camp's thumbnail: its season's sky, a far bank, reeds and a fire, drawn small. */
function campThumb(ctx, x, y, w, h, camp, i, locked) {
  const season = SEASONS.find((s) => s.id === camp.season);
  ctx.save();
  roundRect(ctx, x, y, w, h, 5);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  const dusk = i % 2 === 1;
  sky.addColorStop(0, dusk ? '#2a2350' : mix(season.tint, '#4f8cc9', 0.5));
  sky.addColorStop(1, dusk ? '#d0644a' : mix(season.tint, '#f0e0b0', 0.5));
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = mix(season.tint, '#1a1a20', 0.6);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  for (let k = 0; k <= 10; k += 1) ctx.lineTo(x + (k / 10) * w, y + h * 0.62 - Math.sin(k * 1.3 + i) * h * 0.12);
  ctx.lineTo(x + w, y + h);
  ctx.fill();
  ctx.fillStyle = mix(season.tint, '#000000', 0.75);
  ctx.fillRect(x, y + h * 0.8, w, h * 0.2);
  if (camp.season === 'rime') {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(x, y + h * 0.78, w, 3);
  }
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(x + w * 0.55, y + h * 0.8, 3, 0, Math.PI * 2);
  ctx.fill();
  if (locked) {
    ctx.fillStyle = 'rgba(20,14,10,0.6)';
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

/** The Field Journal: the route of 16 camps over four seasons, every recipe and build, the hunters, the records. */
export function drawJournal(ctx, records, selectedCamp, t, hits) {
  ctx.fillStyle = '#1a120c';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 12, 10, W - 24, H - 20, { fill: '#e9dab8' });
  ctx.strokeStyle = 'rgba(90,58,34,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2, 22);
  ctx.lineTo(W / 2, H - 22);
  ctx.stroke();
  text(ctx, 'FIELD JOURNAL', 32, 44, 26, '#5a2a14');
  text(ctx, HEADLINE_STATS, W - 32, 42, 12, '#7a4a2a', 'right');
  // Left page: the way across the fen.
  text(ctx, 'THE WAY ACROSS THE FEN', 32, 70, 14, '#7a2e1a');
  SEASONS.forEach((s, si) => {
    const y = 82 + si * 128;
    roundRect(ctx, 28, y, W / 2 - 52, 120, 8);
    ctx.fillStyle = alpha(s.tint, 0.22);
    ctx.fill();
    text(ctx, s.name.toUpperCase(), 40, y + 18, 13, mix(s.tint, '#2a1208', 0.55));
    const camps = CAMPS.filter((c) => c.season === s.id);
    camps.forEach((camp, k) => {
      const i = CAMPS.indexOf(camp);
      const x = 40 + k * 112;
      const ty = y + 26;
      const locked = i >= records.unlocked;
      campThumb(ctx, x, ty, 100, 54, camp, i, locked);
      if (i === selectedCamp) {
        ctx.strokeStyle = '#d8433a';
        ctx.lineWidth = 3;
        roundRect(ctx, x - 2, ty - 2, 104, 58, 6);
        ctx.stroke();
      }
      text(ctx, `${i + 1}. ${camp.name}`, x, ty + 68, 10, locked ? '#9a8a70' : INK.ink);
      const stars = records.stars[camp.id] ?? 0;
      text(ctx, locked ? 'locked' : `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} · ${camp.nights}n`, x, ty + 82, 10, locked ? '#9a8a70' : '#a8701a', 'left', 'normal');
      if (k < 3) {
        ctx.strokeStyle = 'rgba(120,70,40,0.6)';
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x + 100, ty + 27);
        ctx.lineTo(x + 112, ty + 27);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      hits.push({ x, y: ty, w: 100, h: 54, action: { type: 'camp', index: i } });
    });
  });
  const sel = CAMPS[selectedCamp];
  text(ctx, `▶ ${sel.name}: ${sel.nights} nights · ${sel.goal.label} · Enter to set out`, 32, H - 30, 12, '#5a2a14', 'left');
  // Right page: crafting and building.
  const rx = W / 2 + 18;
  text(ctx, `RECIPES & BUILDS · ${RECIPES.length + BUILDS.length}`, rx, 70, 14, '#7a2e1a');
  const all = [...RECIPES.map((r) => ({ id: r.id, needs: r.needs, at: r.at })), ...BUILDS.map((b) => ({ id: b.id, needs: b.needs, build: true }))];
  all.forEach((r, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = rx + col * 158;
    const y = 80 + row * 40;
    roundRect(ctx, x, y, 152, 36, 6);
    ctx.fillStyle = r.build ? 'rgba(168,112,26,0.16)' : 'rgba(63,143,138,0.14)';
    ctx.fill();
    drawIcon(ctx, r.id, x + 18, y + 18, 26);
    text(ctx, ITEMS[r.id].name, x + 36, y + 15, 11, INK.ink);
    text(ctx, Object.entries(r.needs).map(([id, n]) => `${n} ${id}`).join(' ') + (r.at ? ' @fire' : ''), x + 36, y + 29, 9, '#6a4a2a', 'left', 'normal');
  });
  // The hunters and their states.
  const hy = 80 + Math.ceil(all.length / 3) * 40 + 10;
  text(ctx, 'HUNTERS OF THE FEN', rx, hy, 14, '#7a2e1a');
  Object.entries(BESTIARY).forEach(([kind, def], i) => {
    const y = hy + 10 + i * 34;
    roundRect(ctx, rx, y, 470, 30, 6);
    ctx.fillStyle = 'rgba(42,29,20,0.1)';
    ctx.fill();
    ctx.save();
    ctx.translate(rx + 22, y + 26);
    ctx.scale(kind === 'stalker' ? 0.17 : 0.34, kind === 'stalker' ? 0.17 : 0.34);
    if (kind === 'hound') drawHound(ctx, { facing: 1, state: 'STALK', anim: 0, timer: 0, hurtFlash: 0 }, 0, t);
    else if (kind === 'hog') drawHog(ctx, { facing: 1, state: 'GRAZE', anim: 0, timer: 0, hurtFlash: 0 }, 0, t);
    else if (kind === 'wisp') { ctx.translate(0, -40); drawWisp(ctx, { phase: 0, vx: 0 }, t); }
    else if (kind === 'stalker') drawStalker(ctx, { facing: 1, state: 'STALK', phase: 0, hurtFlash: 0 }, 0, t);
    else { ctx.fillStyle = '#3a2a2a'; ctx.fillRect(-20, -14, 40, 8); }
    ctx.restore();
    text(ctx, def.name, rx + 46, y + 13, 11, INK.ink);
    text(ctx, def.states.join(' › '), rx + 46, y + 26, 9, '#7a2e1a', 'left', 'normal');
    text(ctx, def.weak, rx + 466, y + 19, 9, '#5a3a22', 'right', 'normal');
  });
  const ry = hy + 10 + 5 * 34 + 6;
  const stars = Object.values(records.stars).reduce((a, b) => a + b, 0);
  const falls = Object.entries(records.falls).sort((a, b) => b[1] - a[1])[0];
  text(ctx, `RECORDS · runs ${records.runs} · nights ${records.totals.nights} · stars ${stars}/48 · endless best ${records.endlessBest}${falls ? ` · most falls: ${falls[0]} ×${falls[1]}` : ''}`, rx, Math.min(H - 30, ry + 8), 11, '#5a2a14', 'left', 'normal');
}

/** Dusk: three ways to spend the last light, each with its cost, its gain and its odds. */
// What each dusk choice buys, as pictures for its card: [icon, label].
const DUSK_GAINS = {
  'Shore up the walls': [['palisade', '+40 HP']],
  'Stack dry firewood': [['campfire', '+180 s']],
  'Last forage at the far bank': [['berries', '+3'], ['eel', '+1']],
  'Bank the fire high': [['campfire', '+300 s']],
};

/** A dusk card's trade drawn as pictures: what is paid, an arrow, what it buys. */
function drawTrade(ctx, c, cx, cy) {
  const cells = [...Object.entries(c.cost).map(([k, n]) => [k, `−${n}`]), ['→', ''], ...(DUSK_GAINS[c.title] ?? [])];
  const step = 58;
  cells.forEach(([id, label], i) => {
    const x = cx - ((cells.length - 1) * step) / 2 + i * step;
    if (id === '→') {
      text(ctx, '→', x, cy + 9, 28, '#7a4a2a', 'center');
      return;
    }
    if (id === 'stamina') {
      roundRect(ctx, x - 22, cy - 8, 44, 16, 6);
      ctx.fillStyle = '#5f9a45';
      ctx.fill();
      text(ctx, 'STAMINA', x, cy + 4, 8, '#fff', 'center');
    } else drawIcon(ctx, id, x, cy, 36);
    text(ctx, label, x, cy + 32, 12, label.startsWith('−') ? '#a8321e' : '#2f6a2a', 'center');
  });
}

/** What a risky choice may bring, drawn small in the card's corner: a hound, or two wisps. */
function drawRiskGlyph(ctx, risk, x, y, t) {
  if (risk === 'SAFE') return;
  ctx.save();
  ctx.translate(x, y);
  if (risk === 'RISKY') {
    ctx.translate(-4, 8);
    ctx.scale(0.44, 0.44);
    drawHound(ctx, { facing: -1, state: 'STALK', anim: 0, timer: 0, hurtFlash: 0 }, 0.15, t);
  } else {
    ctx.scale(0.55, 0.55);
    ctx.translate(-22, -24);
    drawWisp(ctx, { phase: 0, vx: 0 }, t);
    ctx.translate(34, 14);
    drawWisp(ctx, { phase: 1.7, vx: 0 }, t);
  }
  ctx.restore();
}

export function drawDusk(ctx, run, hits, t = 0) {
  ctx.fillStyle = 'rgba(14,8,20,0.55)';
  ctx.fillRect(0, VIEW.topBand, W, H - VIEW.topBand - VIEW.bottomBand);
  outlinedText(ctx, `DUSK OF DAY ${run.dusk.night} — SPEND THE LAST LIGHT`, W / 2, VIEW.topBand + 50, 30, '#ffd27a', '#1a0c06', 'center', 6);
  outlinedText(ctx, `Tonight: ${run.dusk.forecast}`, W / 2, VIEW.topBand + 78, 16, '#efe2c4', '#1a0c06', 'center', 4);
  const colors = { SAFE: '#4f8a3a', RISKY: '#c98a1a', GAMBLE: '#b8331e' };
  run.dusk.choices.forEach((c, i) => {
    const x = 92 + i * 290;
    const y = VIEW.topBand + 100;
    panel(ctx, x, y, 262, 230, { rim: c.affordable ? colors[c.risk] : '#6a5a4a' });
    roundRect(ctx, x + 14, y + 14, 86, 24, 6);
    ctx.fillStyle = colors[c.risk];
    ctx.fill();
    text(ctx, `${c.key} · ${c.risk}`, x + 57, y + 31, 13, '#fff', 'center');
    text(ctx, c.title, x + 16, y + 66, 17, INK.ink);
    const cost = Object.entries(c.cost).map(([k, n]) => `${k === 'stamina' ? 'Stamina' : ITEMS[k].name} −${n}`).join(', ');
    text(ctx, `Cost: ${cost}`, x + 16, y + 96, 13, c.affordable ? '#5a3a22' : '#a8321e', 'left', 'normal');
    text(ctx, `Gain: ${c.gain}`, x + 16, y + 120, 13, '#2f6a2a', 'left', 'normal');
    text(ctx, `Risk: ${c.odds}`, x + 16, y + 144, 13, colors[c.risk], 'left', 'normal');
    drawTrade(ctx, c, x + 131, y + 174);
    drawRiskGlyph(ctx, c.risk, x + 226, y + 40, t);
    text(ctx, c.affordable ? `Press ${c.key} or click` : 'Cannot pay', x + 131, y + 222, 12, c.affordable ? '#7a4a2a' : '#a8321e', 'center');
    hits.push({ x, y, w: 262, h: 230, action: { type: 'dusk', index: i } });
  });
  outlinedText(ctx, 'Space: keep the light for the camp (no cost, no gain)', W / 2, VIEW.topBand + 358, 14, '#d9c59b', '#140c08', 'center', 3);
  hits.push({ x: W / 2 - 220, y: VIEW.topBand + 340, w: 440, h: 26, action: { type: 'dusk', index: 'skip' } });
}

/** Results: the headline, health/hunger/warmth over the run with its events, why it ended, how to do better. */
export function drawResults(ctx, run, keepsakeOffer, chosenKeepsake, t, hits, previous = null) {
  ctx.fillStyle = 'rgba(10,6,4,0.6)';
  ctx.fillRect(0, 0, W, H);
  const x = 36, y = 24, w = W - 72, h = H - 48;
  panel(ctx, x, y, w, h);
  const nights = run.stats.nightsSurvived;
  const stars = starsFor(run);
  const head = run.won ? `SURVIVED ${nights} NIGHT${nights === 1 ? '' : 'S'}  ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : `FELL ON ${run.fall?.when.toUpperCase() ?? 'THE FEN'} · ${nights} NIGHT${nights === 1 ? '' : 'S'} SURVIVED`;
  outlinedText(ctx, head, W / 2, y + 46, 30, run.won ? '#ffd27a' : '#ff8a6a', '#2a1208', 'center', 6);
  text(ctx, run.won ? `${run.camp.name} · ${run.camp.goal.label}: ${goalProgress(run).done ? 'done' : 'not done'}` : `${run.fall?.title ?? ''} · ${run.camp.name}`, W / 2, y + 70, 14, '#5a2a14', 'center');
  drawGraph(ctx, run, x + 18, y + 84, 520, 190);
  drawReplay(ctx, run, x + 556, y + 84, w - 574, 190, t);
  // Why, and what to try.
  const fy = y + 290;
  if (run.fall) {
    text(ctx, 'WHY IT ENDED', x + 18, fy, 14, '#a8321e');
    run.fall.lines.forEach((l, i) => text(ctx, `• ${l}`, x + 18, fy + 20 + i * 17, 12, INK.ink, 'left', 'normal'));
    text(ctx, 'HOW TO FIX IT', x + 18, fy + 62, 14, '#2f6a2a');
    run.fall.fixes.forEach((l, i) => text(ctx, `→ ${l}`, x + 18, fy + 80 + i * 16, 12, '#2a4a1a', 'left', 'normal'));
  } else {
    text(ctx, 'HOW THE NIGHTS WENT', x + 18, fy, 14, '#2f6a2a');
    [`Lowest health ${Math.round(run.stats.lowestHealth)} · hits taken ${run.stats.hitsTaken} · walls breached ${run.stats.breaches}`, `Fires kept: ${run.stats.darkNight ? 'a night went dark' : 'lit every night'} · max pack ${run.stats.maxPack}`, `Dusk choices: ${run.stats.choices.join(', ') || 'none'}`].forEach((l, i) => text(ctx, `• ${l}`, x + 18, fy + 20 + i * 17, 12, INK.ink, 'left', 'normal'));
  }
  const s = run.stats;
  const gathered = Object.values(s.gathered).reduce((a, b) => a + b, 0);
  const built = Object.values(s.built).reduce((a, b) => a + b, 0);
  text(ctx, `Meals ${s.meals} · Gathered ${gathered} · Built ${built} · Crafted ${Object.values(s.crafted).reduce((a, b) => a + b, 0)} · Scared off ${s.scares ?? 0} · Driven off ${s.kills} · Snared ${s.snared}`, x + 18, fy + 136, 12, '#5a3a22', 'left', 'normal');
  drawNightTable(ctx, run, x + 18, fy + 150, 520, previous);
  // Keepsakes: pick one to carry into the next run.
  const kx = x + 556;
  text(ctx, 'CARRY ONE KEEPSAKE INTO THE NEXT RUN', kx, fy, 13, '#7a2e1a');
  keepsakeOffer.forEach((id, i) => {
    const k = KEEPSAKES.find((q) => q.id === id);
    const ky = fy + 10 + i * 40;
    const on = chosenKeepsake === id;
    panel(ctx, kx, ky, w - 574, 36, { dark: !on, rim: on ? '#ffd27a' : INK.wood });
    text(ctx, `${i + 1}  ${k.name}`, kx + 12, ky + 16, 12, on ? INK.ink : '#ffd27a');
    text(ctx, k.text, kx + 12, ky + 30, 11, on ? '#5a3a22' : '#efe2c4', 'left', 'normal');
    hits.push({ x: kx, y: ky, w: w - 574, h: 36, action: { type: 'keepsake', id } });
  });
  text(ctx, 'R retry camp · N next camp · J journal · Esc title', x + w - 18, y + h - 14, 12, '#7a4a2a', 'right', 'normal');
}

/** Night by night: hunters, hits, walls lost and dark seconds, then this run against the last. */
function drawNightTable(ctx, run, x, y, w, previous) {
  const cols = [['NIGHT', 0], ['HUNTERS', 70], ['HITS', 160], ['DAMAGE', 220], ['WALLS LOST', 300], ['DARK', 400], ['RESULT', 455]];
  roundRect(ctx, x, y, w, 20 + Math.max(1, run.nightLog.length) * 17 + 4, 6);
  ctx.fillStyle = 'rgba(42,29,20,0.08)';
  ctx.fill();
  cols.forEach(([h, dx]) => text(ctx, h, x + 8 + dx, y + 15, 10, '#7a2e1a'));
  run.nightLog.slice(-4).forEach((n, i) => {
    const ry = y + 32 + i * 17;
    const cells = [`${n.night}`, `${n.hunters}`, `${n.hits}`, `${Math.round(n.damage)}`, `${n.breaches}`, `${Math.round(n.darkSeconds)} s`, n.survived ? 'survived' : 'fell'];
    cells.forEach((c, k) => text(ctx, c, x + 8 + cols[k][1], ry, 12, k === 6 ? (n.survived ? '#2f6a2a' : '#a8321e') : INK.ink, 'left', k === 6 ? 'bold' : 'normal'));
  });
  if (previous) {
    // This run against the last one, on its own line under the table.
    const d = run.stats.nightsSurvived - previous.nights;
    const below = y + 20 + Math.max(1, Math.min(4, run.nightLog.length)) * 17 + 18;
    text(ctx, `VS LAST RUN: nights ${previous.nights} → ${run.stats.nightsSurvived} (${d >= 0 ? '+' : ''}${d}) · hits taken ${previous.hits} → ${run.stats.hitsTaken}`, x + 8, below, 11, '#5a2a14', 'left', 'bold');
  }
}

function drawGraph(ctx, run, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 6);
  ctx.fillStyle = '#21170f';
  ctx.fill();
  const tl = run.timeline;
  if (tl.length < 2) return;
  const t0 = tl[0].t;
  const t1 = tl.at(-1).t;
  const span = Math.max(1, t1 - t0);
  const px = (tt) => x + 10 + ((tt - t0) / span) * (w - 20);
  const py = (v) => y + h - 22 - (v / 100) * (h - 44);
  // Nights shaded.
  for (let i = 1; i < tl.length; i += 1) {
    if (tl[i].night) {
      ctx.fillStyle = 'rgba(70,90,170,0.22)';
      ctx.fillRect(px(tl[i - 1].t), y + 4, px(tl[i].t) - px(tl[i - 1].t) + 1, h - 8);
    }
  }
  for (const v of [0, 50, 100]) {
    ctx.strokeStyle = 'rgba(239,226,196,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 10, py(v));
    ctx.lineTo(x + w - 10, py(v));
    ctx.stroke();
    text(ctx, `${v}`, x + w - 12, py(v) - 3, 9, '#a89878', 'right', 'normal');
  }
  const series = [['health', INK.blood], ['hunger', INK.hunger], ['warmth', INK.warmth]];
  for (const [key, color] of series) {
    ctx.strokeStyle = color;
    ctx.lineWidth = key === 'health' ? 4 : 2.5;
    ctx.beginPath();
    tl.forEach((p, i) => (i ? ctx.lineTo(px(p.t), py(p[key])) : ctx.moveTo(px(p.t), py(p[key]))));
    ctx.stroke();
  }
  series.forEach(([key, color], i) => text(ctx, key.toUpperCase(), x + 14 + i * 78, y + 18, 11, color));
  text(ctx, 'night', x + w - 14, y + 18, 11, '#8fa0e0', 'right', 'normal');
  // Event markers along the bottom.
  const marks = { build: ['▲', '#ffd27a'], hurt: ['✕', '#ff6a5a'], eat: ['●', '#b8f08a'], breach: ['!', '#ff3a2a'], dusk: ['◐', '#d9a0ff'], kill: ['✦', '#ffe08a'], choice: ['?', '#9fd8ff'] };
  let lastX = -99;
  let lastRow = 0;
  for (const e of run.events) {
    const m = marks[e.kind];
    if (!m || e.t < t0) continue;
    const ex = px(e.t);
    ctx.strokeStyle = alpha(m[1], 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ex, y + h - 18);
    ctx.lineTo(ex, y + 24);
    ctx.stroke();
    text(ctx, m[0], ex, y + h - 6, 12, m[1], 'center');
    if (ex - lastX > 58 && ['build', 'breach', 'dusk', 'kill', 'pack'].includes(e.kind)) {
      const label = e.kind === 'build' ? e.text.replace('Built ', '') : e.kind === 'breach' ? 'Wall lost' : e.kind === 'dusk' ? 'Dusk' : e.kind === 'pack' ? 'Pack charge' : 'Hunter down';
      text(ctx, label, ex + 3, y + 34 + (lastRow = (lastRow + 1) % 3) * 12, 9, '#efe2c4', 'left', 'normal');
      lastX = ex;
    }
  }
}

/** The replay window: the last three seconds before the end, at half speed. */
function drawReplay(ctx, run, x, y, w, h, t) {
  roundRect(ctx, x, y, w, h, 6);
  ctx.fillStyle = '#0d1020';
  ctx.fill();
  const frames = run.replay.slice(-45);
  if (!frames.length) return;
  const i = Math.floor(((t * 7.5) % frames.length));
  const f = frames[i];
  ctx.save();
  roundRect(ctx, x, y, w, h, 6);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#0b1024');
  sky.addColorStop(1, '#2c3358');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  const zoom = 1.25;
  const cx = f.p.x;
  ctx.translate(x + w / 2, y + h - 34);
  ctx.scale(zoom, zoom);
  ctx.translate(-cx, -f.p.y);
  ctx.fillStyle = '#2a1d14';
  ctx.fillRect(cx - 200, f.p.y, 400, 60);
  for (const s of f.ss) {
    if (Math.abs(s.x - cx) > 170) continue;
    ctx.save();
    ctx.translate(s.x, f.p.y);
    drawStructure(ctx, { id: s.id, fuel: s.fuel, flare: 0, hitFlash: 0, hp: s.hp, maxHp: s.maxHp, drying: [] }, 0.3, t);
    if (s.fuel > 0 && (s.id === 'campfire' || s.id === 'brazier')) {
      const g = ctx.createRadialGradient(0, -20, 2, 0, -20, 90);
      g.addColorStop(0, 'rgba(255,150,60,0.35)');
      g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-90, -110, 180, 180);
    }
    ctx.restore();
  }
  for (const c of f.cs) {
    if (Math.abs(c.x - cx) > 170) continue;
    ctx.save();
    ctx.translate(c.x, c.kind === 'wisp' ? c.y : f.p.y);
    const pose = { facing: c.facing, state: c.state, anim: c.anim, timer: c.timer, hurtFlash: 0, phase: 0, vx: 0 };
    if (c.kind === 'hound') drawHound(ctx, pose, 0.2, t);
    else if (c.kind === 'hog') drawHog(ctx, pose, 0.2, t);
    else if (c.kind === 'wisp') drawWisp(ctx, pose, t);
    else if (c.kind === 'stalker') drawStalker(ctx, pose, 0.2, t);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(f.p.x, f.p.y);
  drawTamsin(ctx, { facing: f.p.facing, step: f.p.step, swing: f.p.swing, hurt: f.p.hurt, torch: f.p.torch, tool: f.p.torch ? 'torch' : null, alive: true }, 0.2, t);
  ctx.restore();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 6);
  ctx.strokeStyle = '#ffd27a';
  ctx.lineWidth = 2;
  ctx.stroke();
  outlinedText(ctx, `REPLAY · the final ${(frames.length / 15).toFixed(0)} s at 0.5×`, x + 10, y + 20, 13, '#ffd27a', '#0b0606', 'left', 3);
  const p = (i + 1) / frames.length;
  ctx.fillStyle = '#ffd27a';
  ctx.fillRect(x + 10, y + h - 10, (w - 20) * p, 4);
}

export function drawPause(ctx, hits) {
  ctx.fillStyle = 'rgba(10,6,4,0.6)';
  ctx.fillRect(0, 0, W, H);
  outlinedText(ctx, 'PAUSED', W / 2, H / 2 - 20, 54, '#ffe2a0', '#2a1208', 'center', 8);
  outlinedText(ctx, 'Esc resume · J journal · T title', W / 2, H / 2 + 20, 18, '#efe2c4', '#140c08', 'center', 4);
  hits.push({ x: 0, y: 0, w: W, h: H, action: { type: 'resume' } });
}

export { font };
