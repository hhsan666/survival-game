// The HUD, painted like the journal Tamsin carries: a thin top band (clock, body, weather, goal) and a
// bottom band (the 10-slot satchel and three cards that explain the moment, the hunters, and who speaks).
import { VIEW, DAY } from '../sim/config.js';
import { ITEMS, BUILDS, RECIPES, countItem, hasAll } from '../sim/items.js';
import { vitalRates } from '../sim/vitals.js';
import { BESTIARY } from '../sim/creatures.js';
import { goalProgress } from '../sim/campaign.js';
import { nodeInReach, NODE_KINDS, gatherTime, ZONES } from '../sim/world.js';
import { nearestLitFire, isLit } from '../sim/structures.js';
import { selectedItem, buildSpot } from '../sim/game.js';
import { panel, text, outlinedText, drawIcon, INK, font, alpha, roundRect } from './painter.js';
import { worldToScreen, GROUND_SY } from './scene.js';

const H = VIEW.height;
const W = VIEW.width;
const BOTTOM = H - VIEW.bottomBand;

function fmtTime(s) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function rate(r) {
  if (Math.abs(r) < 0.05) return '±0';
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(1)}/s`;
}

/** The top band: day dial and clock, four vitals with their live rates, weather and the camp goal. */
export function drawTopBand(ctx, run) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.topBand);
  g.addColorStop(0, '#3a2616');
  g.addColorStop(1, '#24170e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, VIEW.topBand);
  ctx.fillStyle = '#8a5b34';
  ctx.fillRect(0, VIEW.topBand - 3, W, 3);
  const c = run.clock;
  // Day dial: a disc that turns from sun to moon, the arc filled by the day's progress.
  const dx = 24, dy = 21;
  ctx.beginPath();
  ctx.arc(dx, dy, 17, 0, Math.PI * 2);
  ctx.fillStyle = c.isNight ? '#18204a' : c.phase === 'dusk' ? '#8a3a4a' : '#6fa8d8';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dx, dy, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * c.frac);
  ctx.strokeStyle = '#ffd27a';
  ctx.lineWidth = 3;
  ctx.stroke();
  if (c.isNight || c.phase === 'dusk') {
    ctx.beginPath();
    ctx.arc(dx, dy, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#eef0f6';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dx + 4, dy - 3, 7, 0, Math.PI * 2);
    ctx.fillStyle = c.isNight ? '#18204a' : '#8a3a4a';
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(dx, dy, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe08a';
    ctx.fill();
  }
  const phaseLabel = c.isNight ? `NIGHT ${c.day}` : `DAY ${c.day}`;
  text(ctx, phaseLabel, 48, 19, 17, c.isNight ? '#a8c0ff' : '#ffe2a0');
  const next = c.isNight ? `dawn in ${fmtTime(c.toDawn)}` : c.phase === 'dusk' ? `dark in ${fmtTime(c.toNight)}` : `dusk in ${fmtTime(c.toDusk)}`;
  text(ctx, `${c.label} · ${next}`, 48, 35, 12, '#d9c59b', 'left', 'normal');
  // Vitals: value, bar and the rate it is moving at right now.
  const rates = run.ctx ? vitalRates(run.vitals, run.ctx) : { health: 0, hunger: 0, warmth: 0, stamina: 0 };
  const v = run.vitals;
  const bars = [
    ['HEALTH', v.health, rates.health, INK.blood],
    ['HUNGER', v.hunger, rates.hunger, INK.hunger],
    ['WARMTH', v.warmth, rates.warmth, v.warmth < 30 ? INK.cold : INK.warmth],
    ['STAMINA', v.stamina, rates.stamina, INK.stamina],
  ];
  bars.forEach(([label, value, r, color], i) => {
    const x = 188 + i * 158;
    text(ctx, label, x, 16, 13, '#e9d5ab');
    text(ctx, `${Math.round(value)}`, x + 104, 16, 15, '#fff4dc', 'right');
    text(ctx, rate(r), x + 150, 16, 12, r < -0.05 ? '#ff9a80' : r > 0.05 ? '#b8f08a' : '#c9b89a', 'right', 'normal');
    roundRect(ctx, x, 21, 150, 12, 5);
    ctx.fillStyle = '#120a06';
    ctx.fill();
    roundRect(ctx, x + 1, 22, Math.max(0, 148 * value / 100), 10, 4);
    ctx.fillStyle = color;
    ctx.fill();
    if (value < 25) {
      ctx.strokeStyle = alpha('#ff5a4a', 0.6 + 0.4 * Math.sin(run.time * 8));
      ctx.lineWidth = 2;
      roundRect(ctx, x, 21, 150, 12, 5);
      ctx.stroke();
    }
  });
  // Weather and the camp's goal.
  const goal = goalProgress(run);
  text(ctx, run.weatherNow.toUpperCase(), W - 12, 17, 12, '#bcd2e6', 'right');
  ctx.font = font(12);
  drawWeatherIcon(ctx, run.weatherNow, W - 26 - ctx.measureText(run.weatherNow.toUpperCase()).width, 11, c.isNight);
  const goalText = run.camp.id === 'endless' ? `Endless Fen · nights survived ${run.stats.nightsSurvived}` : `${goal.done ? '★ ' : ''}${run.camp.goal.label} ${goal.have}/${goal.need}`;
  text(ctx, goalText, W - 12, 34, 12, goal.done ? '#ffd27a' : '#efe2c4', 'right', 'normal');
}

const ZONE_TINT = { hummock: '#77705e', carr: '#5f7a46', cut: '#6e5338', marsh: '#86823f', bank: '#77503d' };
const HUNTER_DOT = { hound: '#e0483a', stalker: '#ff7a4a', wisp: '#9fefff', hog: '#c08a5a', leech: '#8a6a6a' };

/** The whole fen as one strip under the top band: its zones and pools, what Tamsin built, every hunter abroad and
 * the stretch the camera shows, so a pack on its way is seen long before it reaches the screen. */
export function drawFenMap(ctx, run, cam, t) {
  const fen = run.fen;
  const w = 540, h = 16, x0 = (W - w) / 2, y0 = VIEW.topBand + 7;
  const sx = (x) => x0 + (Math.max(0, Math.min(fen.width, x)) / fen.width) * w;
  ctx.save();
  roundRect(ctx, x0 - 8, y0 - 5, w + 16, h + 10, 6);
  ctx.fillStyle = 'rgba(24,15,9,0.66)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(138,91,52,0.95)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // The ground: each zone in its own tint, the pools in water blue.
  for (const z of ZONES) {
    ctx.fillStyle = alpha(ZONE_TINT[z.id], 0.75);
    ctx.fillRect(sx(z.from * fen.width), y0 + h - 4, (z.to - z.from) * w, 4);
  }
  ctx.fillStyle = '#5f9db0';
  for (const p of fen.pools) ctx.fillRect(sx(p.x0), y0 + h - 4, Math.max(2, sx(p.x1) - sx(p.x0)), 4);
  // What the camera shows now.
  const half = VIEW.width / 2 / cam.zoom;
  ctx.strokeStyle = 'rgba(239,226,196,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx(cam.x - half), y0 - 2, Math.max(4, sx(cam.x + half) - sx(cam.x - half)), h + 3);
  // What Tamsin built: lit fires and lanterns glow, walls stand as posts.
  for (const s of run.structures) {
    const x = sx(s.x);
    if ((s.id === 'campfire' || s.id === 'brazier' || s.id === 'lantern') && isLit(s)) {
      const g = ctx.createRadialGradient(x, y0 + 7, 0, x, y0 + 7, s.id === 'lantern' ? 7 : 11);
      g.addColorStop(0, s.id === 'lantern' ? 'rgba(255,226,140,0.95)' : 'rgba(255,170,80,0.95)');
      g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 10, y0 - 3, 20, 20);
    } else if (s.id === 'palisade' || s.id === 'stakes' || s.id === 'hut') {
      ctx.fillStyle = '#d9c59b';
      ctx.fillRect(x - 1, y0 + 2, 2, h - 6);
    }
  }
  // Every hunter abroad, the Reedstalker tallest.
  for (const c of run.creatures) {
    const color = HUNTER_DOT[c.kind];
    if (!color) continue;
    const x = sx(c.x);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#1a0e08';
    ctx.lineWidth = 1;
    if (c.kind === 'stalker') {
      ctx.fillRect(x - 2, y0 - 2, 4, h);
      ctx.strokeRect(x - 2, y0 - 2, 4, h);
    } else {
      ctx.beginPath();
      ctx.arc(x, c.kind === 'wisp' ? y0 + 4 : y0 + 8, c.kind === 'wisp' ? 2.8 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  // Tamsin: a pale marker with a dark rim.
  const px = sx(run.player.x);
  ctx.beginPath();
  ctx.moveTo(px, y0);
  ctx.lineTo(px + 5, y0 + 7);
  ctx.lineTo(px, y0 + 14);
  ctx.lineTo(px - 5, y0 + 7);
  ctx.closePath();
  ctx.fillStyle = '#fff1d0';
  ctx.fill();
  ctx.strokeStyle = '#2a1a10';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** A small picture of the weather beside its name: rain cloud, fog, frost, or sun and moon when clear. */
function drawWeatherIcon(ctx, kind, x, y, night) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  if (kind === 'drizzle' || kind === 'fog') {
    ctx.fillStyle = '#bcd2e6';
    ctx.beginPath();
    ctx.arc(-5, 1, 4.5, 0, Math.PI * 2);
    ctx.arc(1, -2, 6, 0, Math.PI * 2);
    ctx.arc(7, 1, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-5, 1, 12, 4.5);
    ctx.strokeStyle = kind === 'drizzle' ? '#8fc0ff' : '#d9e2ea';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      if (kind === 'drizzle') {
        ctx.moveTo(-4 + i * 5, 8);
        ctx.lineTo(-6 + i * 5, 13);
      } else {
        ctx.moveTo(-8 + (i % 2) * 3, 8 + i * 3);
        ctx.lineTo(8 + (i % 2) * 3, 8 + i * 3);
      }
    }
    ctx.stroke();
  } else if (kind === 'frost') {
    ctx.strokeStyle = '#e6f2ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI) / 3;
      ctx.moveTo(Math.cos(a) * -7, 4 + Math.sin(a) * -7);
      ctx.lineTo(Math.cos(a) * 7, 4 + Math.sin(a) * 7);
    }
    ctx.stroke();
  } else if (night) {
    ctx.fillStyle = '#eef0f6';
    ctx.beginPath();
    ctx.arc(0, 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c1d12';
    ctx.beginPath();
    ctx.arc(3, 2, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffe08a';
    ctx.strokeStyle = '#ffe08a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      ctx.moveTo(Math.cos(a) * 6.5, 4 + Math.sin(a) * 6.5);
      ctx.lineTo(Math.cos(a) * 9, 4 + Math.sin(a) * 9);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** The bottom band: satchel on the left, then three explanation cards. Clickable regions go into hits. */
export function drawBottomBand(ctx, run, hits, t) {
  const g = ctx.createLinearGradient(0, BOTTOM, 0, H);
  g.addColorStop(0, '#2a1a0f');
  g.addColorStop(1, '#1a100a');
  ctx.fillStyle = g;
  ctx.fillRect(0, BOTTOM, W, VIEW.bottomBand);
  ctx.fillStyle = '#8a5b34';
  ctx.fillRect(0, BOTTOM, W, 3);
  drawSatchel(ctx, run, hits);
  const cards = momentCards(run);
  const x0 = 252;
  const cw = (W - x0 - 10) / 3;
  cards.forEach((card, i) => drawCard(ctx, x0 + i * cw + 2, BOTTOM + 8, cw - 6, VIEW.bottomBand - 14, card, t));
}

function drawSatchel(ctx, run, hits) {
  const used = run.satchel.filter(Boolean).length;
  text(ctx, `SATCHEL ${used}/${run.satchel.length}`, 10, BOTTOM + 20, 12, '#d9c59b');
  const held = selectedItem(run);
  text(ctx, held ? ITEMS[held].name : 'empty hand', 240, BOTTOM + 20, 11, '#ffd27a', 'right', 'normal');
  const cols = 5;
  const size = 44;
  run.satchel.forEach((slot, i) => {
    if (i >= 10) return;
    const x = 10 + (i % cols) * (size + 2);
    const y = BOTTOM + 27 + Math.floor(i / cols) * (size + 2);
    roundRect(ctx, x, y, size, size, 6);
    ctx.fillStyle = i === run.player.selected ? '#6a4426' : '#3a2616';
    ctx.fill();
    ctx.lineWidth = i === run.player.selected ? 3 : 1.5;
    ctx.strokeStyle = i === run.player.selected ? '#ffd27a' : '#7a5232';
    ctx.stroke();
    text(ctx, `${(i + 1) % 10}`, x + 4, y + 11, 9, '#a88a64', 'left', 'normal');
    if (slot) {
      drawIcon(ctx, slot.id, x + size / 2, y + size / 2 + 1, 30);
      if (slot.n > 1) outlinedText(ctx, `${slot.n}`, x + size - 4, y + size - 4, 13, '#fff4dc', '#120a06', 'right', 3);
    }
    hits.push({ x, y, w: size, h: size, action: { type: 'slot', index: i } });
  });
}

function drawCard(ctx, x, y, w, h, card, t) {
  panel(ctx, x, y, w, h, { dark: card.dark });
  const ink = card.dark ? '#efe2c4' : INK.ink;
  let tx = x + 12;
  if (card.portrait) {
    drawPortrait(ctx, card.portrait, x + 38, y + h / 2 + 2, t);
    tx = x + 74;
  }
  text(ctx, fit(ctx, card.title, w - (tx - x) - 10, 16, 'bold'), tx, y + 23, 16, card.titleColor ?? (card.dark ? '#ffd27a' : '#7a2e1a'));
  let ly = y + 43;
  for (const line of card.lines) {
    if (typeof line === 'object' && line.chain) {
      drawChain(ctx, tx, ly - 11, w - (tx - x) - 10, line);
      ly += 18;
      continue;
    }
    const str = typeof line === 'string' ? line : line.text;
    const color = typeof line === 'string' ? ink : line.color;
    text(ctx, fit(ctx, str, w - (tx - x) - 10, 13), tx, ly, 13, color ?? ink, 'left', 'normal');
    ly += 18;
  }
}

function fit(ctx, str, width, size, weight = 'normal') {
  ctx.font = font(size, weight);
  if (ctx.measureText(str).width <= width) return str;
  let s = str;
  while (s.length > 4 && ctx.measureText(`${s}…`).width > width) s = s.slice(0, -1);
  return `${s}…`;
}

/** A threat's states in order, the current one lit: "PROWL › STALK › [CHARGE] › LUNGE". */
function drawChain(ctx, x, y, width, line) {
  ctx.font = font(10);
  text(ctx, line.label, x, y + 9, 10, '#efe2c4');
  let cx = x + 86;
  for (const s of line.chain) {
    ctx.font = font(9);
    const wv = ctx.measureText(s).width + 6;
    if (cx + wv > x + width) break;
    const on = s === line.state;
    roundRect(ctx, cx, y, wv, 13, 3);
    ctx.fillStyle = on ? (line.hot ? '#d8433a' : '#c9a35a') : 'rgba(239,226,196,0.12)';
    ctx.fill();
    ctx.fillStyle = on ? '#fff' : '#b8a888';
    ctx.textAlign = 'left';
    ctx.fillText(s, cx + 3, y + 10);
    cx += wv + 2;
  }
}

export function drawPortrait(ctx, who, x, y, t) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 26, 0, Math.PI * 2);
  ctx.fillStyle = who === 'pip' ? '#c9d8e0' : '#e8c9a0';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#5a3a22';
  ctx.stroke();
  ctx.clip();
  if (who === 'pip') {
    ctx.fillStyle = '#20202a';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 16, 18, 14, 0, 0, Math.PI * 2);
    ctx.arc(x - 2, y - 2, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b84a';
    ctx.beginPath();
    ctx.moveTo(x - 12, y);
    ctx.lineTo(x - 26, y + 4);
    ctx.lineTo(x - 12, y + 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x - 5, y - 4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(x - 6, y - 4, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#b5452f';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 22, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f1c9a0';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 6, 14, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6a2e1e';
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 15, 7, -0.1, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1410';
    const blink = Math.sin(t * 0.9) > 0.97 ? 0.3 : 1;
    ctx.beginPath();
    ctx.ellipse(x - 3, y + 5, 2, 3 * blink, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 7, y + 5, 2, 3 * blink, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(224,112,96,0.6)';
    ctx.beginPath();
    ctx.ellipse(x + 10, y + 11, 3, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8f8a';
    ctx.fillRect(x - 20, y + 20, 40, 8);
  }
  ctx.restore();
}

/** The three cards for this moment: what is happening (in the fen's own terms and numbers), the hunters, and a voice. */
export function momentCards(run) {
  return [nowCard(run), threatCard(run), voiceCard(run)];
}

function nowCard(run) {
  const p = run.player;
  const c = run.clock;
  const near = run.creatures.filter((x) => Math.abs(x.x - p.x) < 300);
  const lunging = near.filter((x) => x.kind === 'hound' && ['CHARGE', 'LUNGE'].includes(x.state));
  const pack = run.creatures.filter((x) => x.kind === 'hound' && ['STALK', 'CHARGE', 'LUNGE', 'GNAW'].includes(x.state)).length;
  const fire = run.structures.find((s) => s.id === 'campfire' || s.id === 'brazier');
  if (run.buildMode) {
    const b = BUILDS[run.buildIndex];
    const lines = Object.entries(b.needs).map(([id, n]) => ({ text: `${ITEMS[id].name} ${countItem(run.satchel, id)}/${n} ${countItem(run.satchel, id) >= n ? '✓' : '✗'}`, color: countItem(run.satchel, id) >= n ? '#2f6a2a' : '#a8321e' }));
    return { title: `BUILD · ${ITEMS[b.id].name.toUpperCase()}`, lines: [...lines, b.why] };
  }
  if (lunging.length) {
    return {
      title: pack >= 3 ? `PACK CHARGE ×${pack}` : 'HOUND CHARGE', titleColor: '#b02a1a',
      lines: [
        pack >= 3 ? `Pack of ${pack}: charges through firelight` : 'Lone hound: charges only in the dark',
        'Lunge 12 dmg · torch swing → FLEE 3 s',
        fire ? `Fire ${Math.round(fire.fuel)} s · F stoke = flare, scares` : 'No fire! Campfire: Wood 3, Stone 2',
      ],
    };
  }
  const gnaw = run.creatures.find((x) => (x.state === 'GNAW' || x.state === 'RAKE') && x.target);
  if (gnaw) {
    const wall = gnaw.target;
    return { title: 'WALL UNDER ATTACK', titleColor: '#b02a1a', lines: [`${ITEMS[wall.id].name} ${Math.round(wall.hp)}/${wall.maxHp} HP`, `${BESTIARY[gnaw.kind].name}: −${gnaw.kind === 'hound' ? 9 : 16} HP/s`, wall.id === 'stakes' ? 'Stakes bleed it: −8 HP/s back' : 'Stakes would bleed it (Wood 4, Flint 1)'] };
  }
  if (p.wading && c.isNight) return { title: 'LEECHES IN THE POOL', titleColor: '#b02a1a', lines: ['−2.2 health/s while wading after dark', '−2.4 warmth/s from the cold water', 'Get to dry ground'] };
  const drain = run.creatures.find((x) => x.kind === 'wisp' && x.state === 'DRAIN');
  if (drain) return { title: 'WISP DRAIN', titleColor: '#1a6a8a', lines: ['A Mirewisp drinks 7 warmth/s', 'A torch swing or a lantern scatters it', `Warmth ${Math.round(run.vitals.warmth)} — fire gives +2.6/s`] };
  if (p.action?.kind === 'gather') {
    const node = p.action.node;
    const def = NODE_KINDS[node.kind];
    const tool = selectedItem(run);
    return {
      title: `GATHERING · ${def.name.toUpperCase()}`,
      lines: [
        `${gatherTime(node.kind, tool).toFixed(1)} s per pull${def.tool ? ` · ${ITEMS[def.tool].name.replace('Stone ', '')} ${def.toolTime} s` : ''}`,
        `+1 ${ITEMS[def.gives].name}${def.extra ? ` · ${Math.round(def.extra[1] * 100)}% ${ITEMS[def.extra[0]].name.replace('Willow ', '')}` : ''}${def.odds ? ` · ${Math.round((def.tool === tool ? def.toolOdds : def.odds) * 100)}% catch` : ''}`,
        `${node.amount} left · regrows ${def.regrow} at dawn`,
      ],
    };
  }
  if (c.phase === 'dusk' || (!c.isNight && c.toDusk < 40)) {
    return { title: `NIGHT ${c.day} IN ${fmtTime(c.isNight ? 0 : c.toNight)}`, titleColor: '#7a2e1a', lines: [run.dusk?.forecast ?? 'Hounds come with the dark', fire ? `Fire ${Math.round(fire.fuel)} s of fuel (peat +150 s)` : 'No fire built — Wood 3, Stone 2', `Warmth ${Math.round(run.vitals.warmth)} · Hunger ${Math.round(run.vitals.hunger)}`] };
  }
  if (c.isNight) {
    return { title: `NIGHT ${c.day} · ${fmtTime(c.toDawn)} TO DAWN`, lines: [`Fire ${fire ? Math.round(fire.fuel) : 0} s · light ${fire ? 'holds lone hounds out' : 'NONE'}`, `Walls: ${run.structures.filter((s) => ['palisade', 'stakes'].includes(s.id)).length} · snares: ${run.structures.filter((s) => s.id === 'snare' && s.armed).length}`, 'Hold R by the fire to rest when no hunter is near'] };
  }
  const node = nodeInReach(run.fen, p.x, p.facing, 72);
  return {
    title: `DAY ${c.day} · ${fmtTime(c.toDusk)} TO DUSK`,
    lines: [
      node ? `E: gather ${NODE_KINDS[node.kind].name} (${node.amount} left)` : 'Gather wood, reed, peat and eels by day',
      fire ? `Fire ${Math.round(fire.fuel)} s · F adds peat (+150 s)` : 'B: build a Campfire (Wood 3, Stone 2)',
      `Meals ${run.stats.meals} · Q eats the best food carried`,
    ],
  };
}

function threatCard(run) {
  const p = run.player;
  const groups = {};
  for (const c of run.creatures) {
    if (Math.abs(c.x - p.x) > 1200) continue;
    const g = groups[c.kind] ?? (groups[c.kind] = { n: 0, nearest: c });
    g.n += 1;
    if (Math.abs(c.x - p.x) < Math.abs(g.nearest.x - p.x)) g.nearest = c;
  }
  const entries = Object.entries(groups).sort((a, b) => Math.abs(a[1].nearest.x - p.x) - Math.abs(b[1].nearest.x - p.x));
  if (!entries.length) {
    const c = run.clock;
    return { title: 'HUNTERS · NONE IN SIGHT', dark: true, lines: [c.isNight ? 'They come in waves through the night' : `Night ${c.day} in ${fmtTime(c.toNight)}`, run.dusk?.forecast ?? 'Packs grow each night; stalkers from night 3', 'Hog den at the Bramble Bank (east)'] };
  }
  const lines = entries.slice(0, 3).map(([kind, g]) => {
    const def = BESTIARY[kind];
    const d = Math.round(Math.abs(g.nearest.x - p.x) / 10);
    const short = { hound: 'HOUND', hog: 'HOG', wisp: 'WISP', stalker: 'STALKER', leech: 'LEECH' }[kind];
    return { chain: def.states, state: g.nearest.state, label: `${short} ×${g.n} ${d}m`, hot: ['CHARGE', 'LUNGE', 'STRIKE', 'GNAW', 'RAKE', 'DRAIN'].includes(g.nearest.state) };
  });
  return { title: `HUNTERS · ${run.creatures.length} ABROAD`, dark: true, lines };
}

function voiceCard(run) {
  // At night the card recalls what the last light was spent on: the cost paid, what it bought, the risk taken.
  // While a banner holds the screen it keeps to that; a voice waits for the banner to pass.
  const choice = run.lastChoice;
  const tonight = choice && run.clock.isNight && choice.night === run.clock.day;
  if (run.say && !(run.banner && tonight)) return { title: run.say.who === 'pip' ? 'PIP THE CROW' : 'TAMSIN', portrait: run.say.who, lines: wrap(`“${run.say.text}”`, 24) };
  if (tonight) {
    const cost = Object.entries(choice.cost).map(([k, n]) => `${k[0].toUpperCase()}${k.slice(1)} −${n}`).join(', ');
    return { title: `DUSK CHOICE · ${choice.risk}`, titleColor: choice.risk === 'SAFE' ? '#2f6a2a' : choice.risk === 'RISKY' ? '#a8701a' : '#b02a1a', lines: [`${choice.title} (${cost})`, `→ ${choice.gain}`, `Risk: ${choice.odds}`] };
  }
  const g = goalProgress(run);
  if (run.camp.id === 'endless') return { title: 'THE ENDLESS FEN', portrait: 'tamsin', lines: ['Packs grow every night.', `Night ${run.clock.day} · ${run.stats.nightsSurvived} survived so far`] };
  return { title: g.done ? 'GOAL ★ DONE' : 'CAMP GOAL', portrait: 'tamsin', lines: [...wrap(run.camp.goal.label, 30), `${g.have}/${g.need} · ${run.camp.nights - run.stats.nightsSurvived} night(s) left`] };
}

function wrap(str, n) {
  const words = str.split(' ');
  const out = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > n) {
      out.push(line.trim());
      line = w;
    } else line += ` ${w}`;
  }
  if (line.trim()) out.push(line.trim());
  return out.slice(0, 3);
}

/** Hunters beyond the screen edge show as arrows with their distance, so danger is seen before it arrives. */
export function drawEdgeWarnings(ctx, run, cam, t) {
  // Off-screen hunters, nearest first on each side, stacked so no two labels share a line.
  const off = run.creatures
    .filter((c) => !(c.kind === 'hog' && c.state === 'GRAZE') && Math.abs(c.x - run.player.x) <= 1000)
    .map((c) => ({ c, sx: worldToScreen(cam, c.x, c.y)[0] }))
    .filter((o) => o.sx <= 0 || o.sx >= W)
    .sort((a, b) => Math.abs(a.c.x - run.player.x) - Math.abs(b.c.x - run.player.x));
  // A red glow on an edge with hunters close behind it, stronger the nearer they are (full at 15 m, none past 80 m).
  for (const left of [true, false]) {
    const near = off.filter((o) => (o.sx <= 0) === left).map((o) => Math.abs(o.c.x - run.player.x));
    const k = near.length ? Math.max(0, Math.min(1, 1 - (Math.min(...near) - 150) / 650)) : 0;
    if (k <= 0) continue;
    const g = ctx.createLinearGradient(left ? 0 : W, 0, left ? 80 : W - 80, 0);
    g.addColorStop(0, `rgba(216,67,58,${0.34 * k * (0.85 + 0.15 * Math.sin(t * 4))})`);
    g.addColorStop(1, 'rgba(216,67,58,0)');
    ctx.fillStyle = g;
    ctx.fillRect(left ? 0 : W - 80, VIEW.topBand, 80, VIEW.height - VIEW.topBand - VIEW.bottomBand);
  }
  const rows = { left: 0, right: 0 };
  for (const { c, sx } of off) {
    const d = Math.abs(c.x - run.player.x);
    const left = sx <= 0;
    const row = rows[left ? 'left' : 'right']++;
    if (row > 3) continue;
    const x = left ? 18 : W - 18;
    const y = GROUND_SY - 60 + row * 26;
    const pulse = 0.6 + 0.4 * Math.sin(t * 6);
    ctx.fillStyle = alpha('#d8433a', pulse);
    ctx.beginPath();
    ctx.moveTo(left ? x - 10 : x + 10, y);
    ctx.lineTo(left ? x + 6 : x - 6, y - 11);
    ctx.lineTo(left ? x + 6 : x - 6, y + 11);
    ctx.fill();
    outlinedText(ctx, `${BESTIARY[c.kind].name.toUpperCase()} ${Math.round(d / 10)}m`, left ? x + 12 : x - 12, y + 5, 13, '#ffd2c0', '#140c08', left ? 'left' : 'right', 3);
  }
}

const BUILT_HEIGHT = { campfire: 58, brazier: 62, palisade: 96, stakes: 82, snare: 34, rack: 66, lantern: 92, hut: 100 };

/** Labels over what Tamsin built ("YOUR PALISADE 62/80"), kept off Tamsin herself and off each other,
 * and her own name plate on the ground under her feet. */
export function drawBuiltLabels(ctx, run, cam) {
  const p = run.player;
  if (p.alive) {
    const [nx, ny] = worldToScreen(cam, p.x, p.y + 14);
    ctx.font = font(11);
    const nw = ctx.measureText('TAMSIN · YOU').width + 12;
    roundRect(ctx, nx - nw / 2, ny - 12, nw, 16, 5);
    ctx.fillStyle = 'rgba(20,12,8,0.75)';
    ctx.fill();
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, 'TAMSIN · YOU', nx, ny, 11, '#ffd27a', 'center');
  }
  const [px, pHead] = worldToScreen(cam, p.x, p.y - 96);
  const placed = [];
  for (const s of run.structures) {
    const [sx0, sy0] = worldToScreen(cam, s.x, (run.fen.samples[Math.floor(s.x / run.fen.step)] ?? 0) - BUILT_HEIGHT[s.id] - 10);
    if (sx0 < 30 || sx0 > W - 30) continue;
    let label;
    if (s.id === 'campfire' || s.id === 'brazier') label = `YOUR ${ITEMS[s.id].name.toUpperCase()} · ${s.fuel > 0 ? `${Math.round(s.fuel)}s` : 'OUT'}`;
    else if (s.id === 'rack') label = s.drying.length ? `YOUR DRYING RACK · ${s.drying.length} eel${s.drying.length === 1 ? '' : 's'}` : 'YOUR DRYING RACK';
    else if (s.id === 'snare') label = `SNARE · ${s.armed ? 'SET' : 'SPRUNG'}`;
    else if (s.id === 'lantern') label = s.fuel > 0 ? `YOUR LANTERN · ${Math.round(s.fuel)}s` : 'YOUR LANTERN · OUT';
    else label = `YOUR ${ITEMS[s.id].name.replace('Reed ', '').toUpperCase()} ${Math.round(s.hp)}/${s.maxHp}`;
    ctx.font = font(11);
    const w = ctx.measureText(label).width + 12;
    const sx = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, sx0));
    let sy = sy0;
    if (Math.abs(sx - px) < w / 2 + 36 * cam.zoom && sy > pHead - 20) sy = pHead - 22;
    for (const q of placed) if (Math.abs(q.x - sx) < (q.w + w) / 2 && Math.abs(q.y - sy) < 18) sy = q.y - 19;
    placed.push({ x: sx, y: sy, w });
    const hurt = s.maxHp > 1 && s.hp / s.maxHp < 0.4;
    roundRect(ctx, sx - w / 2, sy - 13, w, 17, 5);
    ctx.fillStyle = 'rgba(239,226,196,0.9)';
    ctx.fill();
    ctx.strokeStyle = hurt ? '#d8433a' : '#8a5b34';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, label, sx, sy, 11, hurt ? '#a8221a' : '#3a2412', 'center');
  }
  return placed;
}

/** The big headline: night falls, a goal is done, a pack charges. */
export function drawBanner(ctx, run) {
  const b = run.banner;
  if (!b) return;
  const a = Math.min(1, b.t * 2, (3.5 - Math.max(0, 3.5 - b.t)) * 2);
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  const y = VIEW.topBand + 70;
  ctx.save();
  ctx.shadowColor = 'rgba(255,140,60,0.8)';
  ctx.shadowBlur = 22;
  outlinedText(ctx, b.text, W / 2, y, 50, '#ffe2a0', '#2a1208', 'center', 8);
  ctx.restore();
  if (b.sub) outlinedText(ctx, b.sub, W / 2, y + 30, 18, '#efe2c4', '#140c08', 'center', 4);
  ctx.globalAlpha = 1;
}

/** Floating numbers and pickups; those about Tamsin float beside her, never over her. */
export function drawFloaters(ctx, run, cam, labels = []) {
  const placed = [];
  for (const f of run.floaters) {
    const nearPlayer = Math.abs(f.x - run.player.x) < 8;
    const fx = nearPlayer ? f.x + (run.player.facing > 0 ? -60 : 60) : f.x;
    let [sx, sy] = worldToScreen(cam, fx, f.y - f.t * 30);
    // A floater never sits on a building's label: it rises clear of it.
    ctx.font = font(17);
    const w = ctx.measureText(f.text).width;
    sx = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, sx));
    for (const q of labels) if (Math.abs(q.x - sx) < (q.w + w) / 2 && sy > q.y - 30 && sy < q.y + 22) sy = q.y - 30;
    // Nor on another floater: it stacks above the one already there.
    for (let pass = 0; pass < 3; pass += 1) {
      for (const q of placed) if (Math.abs(q.x - sx) < (q.w + w) / 2 && Math.abs(q.y - sy) < 21) sy = q.y - 22;
    }
    placed.push({ x: sx, y: sy, w });
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.6);
    outlinedText(ctx, f.text, sx, sy, 17, f.color, '#120804', 'center', 5);
  }
  ctx.globalAlpha = 1;
}

/** The build bar above the bottom band, and the ghost of the chosen build where it would stand. */
export function drawBuildBar(ctx, run, cam, hits) {
  if (!run.buildMode) return;
  const y = BOTTOM - 62;
  const w = 118;
  const x0 = (W - BUILDS.length * (w + 4)) / 2;
  BUILDS.forEach((b, i) => {
    const x = x0 + i * (w + 4);
    const ok = hasAll(run.satchel, b.needs);
    panel(ctx, x, y, w, 56, { dark: i !== run.buildIndex, rim: i === run.buildIndex ? '#ffd27a' : INK.wood });
    drawIcon(ctx, b.id, x + 20, y + 26, 28);
    text(ctx, `${i + 1} ${ITEMS[b.id].name}`, x + 38, y + 18, 10, i === run.buildIndex ? INK.ink : '#efe2c4');
    text(ctx, Object.entries(b.needs).map(([id, n]) => `${n} ${id}`).join(' '), x + 38, y + 33, 9, ok ? (i === run.buildIndex ? '#2f6a2a' : '#b8f08a') : '#ff9a80', 'left', 'normal');
    text(ctx, ok ? 'ready' : 'missing', x + 38, y + 47, 9, ok ? '#8fc96a' : '#ff9a80', 'left', 'normal');
    hits.push({ x, y, w, h: 56, action: { type: 'buildPick', index: i } });
  });
}

/** The craft list (C): every recipe with what it needs and what you have. */
export function drawCraftPanel(ctx, run, hits) {
  const x = 252, y = 60, w = 520, h = 400;
  panel(ctx, x, y, w, h);
  text(ctx, 'CRAFTING · keys 1–9 or click', x + 16, y + 28, 17, '#7a2e1a');
  const fire = nearestLitFire(run, run.player.x, 90);
  text(ctx, fire ? 'By a lit fire: cooking allowed' : 'Cooking needs a lit fire within reach', x + w - 16, y + 28, 12, fire ? '#2f6a2a' : '#a8321e', 'right', 'normal');
  RECIPES.forEach((r, i) => {
    const ry = y + 46 + i * 38;
    const ok = hasAll(run.satchel, r.needs) && (r.at !== 'fire' || fire);
    roundRect(ctx, x + 12, ry, w - 24, 34, 6);
    ctx.fillStyle = ok ? 'rgba(127,174,106,0.25)' : 'rgba(90,58,34,0.12)';
    ctx.fill();
    drawIcon(ctx, r.id, x + 32, ry + 17, 26);
    text(ctx, `${i + 1}  ${ITEMS[r.id].name}${r.at === 'fire' ? '  (at fire)' : ''}`, x + 52, ry + 15, 13, INK.ink);
    const needs = Object.entries(r.needs).map(([id, n]) => `${ITEMS[id].name} ${countItem(run.satchel, id)}/${n}`).join('  ·  ');
    text(ctx, needs, x + 52, ry + 29, 11, ok ? '#2f6a2a' : '#7a4a2a', 'left', 'normal');
    const item = ITEMS[r.id];
    const what = item.food ? `+${item.food} hunger${item.warmth ? `, +${item.warmth} warmth` : ''}` : item.heal ? `+${item.heal} health` : item.kind === 'tool' ? `tool · ${item.damage} dmg` : item.wear ? 'wear: cold −45%' : 'material';
    text(ctx, what, x + w - 22, ry + 22, 11, '#5a3a22', 'right', 'normal');
    hits.push({ x: x + 12, y: ry, w: w - 24, h: 34, action: { type: 'craft', id: r.id } });
  });
}

/** The prompt line under the scene: what E, F, R would do right here. */
export function drawHint(ctx, str) {
  if (!str) return;
  ctx.font = font(13, 'normal');
  const w = ctx.measureText(str).width + 20;
  roundRect(ctx, W / 2 - w / 2, BOTTOM - 28, w, 22, 8);
  ctx.fillStyle = 'rgba(20,12,8,0.72)';
  ctx.fill();
  text(ctx, str, W / 2, BOTTOM - 12, 13, '#efe2c4', 'center', 'normal');
}

export function drawBuildGhost(ctx, run) {
  if (!run.buildMode) return;
  const b = BUILDS[run.buildIndex];
  const x = buildSpot(run, b.id);
  ctx.save();
  ctx.globalAlpha = 0.45 + 0.15 * Math.sin(run.time * 6);
  ctx.translate(x, run.fen.samples[Math.floor(x / run.fen.step)] ?? 0);
  ctx.fillStyle = hasAll(run.satchel, b.needs) ? '#8fe07a' : '#ff6a5a';
  ctx.fillRect(-b.width / 2, -6, b.width, 6);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(-b.width / 2, -(b.id === 'hut' ? 86 : 70), b.width, b.id === 'hut' ? 86 : 70);
  ctx.restore();
}

export { DAY };
