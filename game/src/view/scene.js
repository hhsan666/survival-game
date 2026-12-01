// Painting the fen: camera, sky and weather, parallax hills and willows, peat and pools, what grows there,
// what Tamsin built, and the night itself, cut back by every fire.
import { VIEW, WORLD } from '../sim/config.js';
import { groundY, NODE_KINDS } from '../sim/world.js';
import { lightSources } from '../sim/structures.js';
import { skyColors, mix, alpha, INK } from './painter.js';

export const GROUND_SY = Math.round(VIEW.topBand + (VIEW.height - VIEW.topBand - VIEW.bottomBand) * 0.8);

export function createCamera() {
  return { x: WORLD.campX, y: 0, zoom: 1.6, lead: 0 };
}

/**
 * Follow Tamsin and frame the hunters around her, so danger shows before it arrives: with hunters close the
 * camera closes in (up to 2.2×) but widens (down to 1.8×) to keep every one within 300 of her on screen.
 */
export function updateCamera(cam, run, dt, force) {
  const p = run.player;
  let lead = p.facing * 50;
  let nearest = null;
  let lo = p.x;
  let hi = p.x;
  for (const c of run.creatures) {
    if (c.kind === 'hog' && c.state === 'GRAZE') continue;
    const d = Math.abs(c.x - p.x);
    if (d < 520 && (!nearest || d < Math.abs(nearest.x - p.x))) nearest = c;
    if (d < 300) {
      lo = Math.min(lo, c.x);
      hi = Math.max(hi, c.x);
    }
  }
  if (nearest) lead = Math.max(-170, Math.min(170, (nearest.x - p.x) * 0.45));
  if (hi - lo > 40) lead = Math.max(-190, Math.min(190, (lo + hi) / 2 - p.x));
  const close = nearest && Math.abs(nearest.x - p.x) < 260;
  const framed = Math.max(1.8, Math.min(2.2, VIEW.width / (hi - lo + 340)));
  const zoom = force?.zoom ?? (close ? framed : p.resting ? 1.4 : 1.65);
  const k = force ? 1 : Math.min(1, dt * 2.6);
  cam.lead += (lead - cam.lead) * k;
  cam.x += (p.x + cam.lead - cam.x) * (force ? 1 : Math.min(1, dt * 4));
  cam.y += (p.y - cam.y) * (force ? 1 : Math.min(1, dt * 3));
  cam.zoom += (zoom - cam.zoom) * k;
  const half = VIEW.width / 2 / cam.zoom;
  cam.x = Math.max(half - 40, Math.min(run.fen.width - half + 40, cam.x));
}

export function worldToScreen(cam, x, y) {
  return [(x - cam.x) * cam.zoom + VIEW.width / 2, (y - cam.y) * cam.zoom + GROUND_SY];
}

// Deterministic sparkle for stars, grass and reeds.
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const STARS = Array.from({ length: 140 }, (_, i) => ({ x: hash(i) * VIEW.width, y: VIEW.topBand + hash(i + 500) * 300, r: 0.6 + hash(i + 900) * 1.4, tw: hash(i + 77) * 6.28 }));

/** Sky, sun or moon, stars and clouds: the scene's backdrop for this hour and weather. */
export function drawSky(ctx, run, cam, t) {
  const frac = run.clock.frac;
  const [top, mid, low] = skyColors(frac, run.weatherNow);
  const g = ctx.createLinearGradient(0, VIEW.topBand, 0, GROUND_SY + 20);
  g.addColorStop(0, top);
  g.addColorStop(0.55, mid);
  g.addColorStop(1, low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const night = 1 - run.clock.sun;
  if (night > 0.45 && run.weatherNow !== 'drizzle') {
    for (const s of STARS) {
      ctx.globalAlpha = Math.min(1, (night - 0.45) * 2.2) * (0.55 + 0.45 * Math.sin(t * 2 + s.tw));
      ctx.fillStyle = '#fff6e0';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }
  // Sun by day, a large moon by night.
  const dayT = (frac + 0.02) / 0.68;
  if (dayT > 0 && dayT < 1) {
    const sx = VIEW.width * (0.08 + 0.84 * dayT) - cam.x * 0.02;
    const sy = GROUND_SY - 30 - Math.sin(Math.PI * dayT) * 300;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 120);
    glow.addColorStop(0, 'rgba(255,240,200,0.95)');
    glow.addColorStop(0.18, frac > 0.5 ? 'rgba(255,150,80,0.7)' : 'rgba(255,235,180,0.55)');
    glow.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 120, sy - 120, 240, 240);
    ctx.beginPath();
    ctx.arc(sx, sy, 20, 0, Math.PI * 2);
    ctx.fillStyle = frac > 0.5 ? '#ffb070' : '#fff1c9';
    ctx.fill();
  }
  const moonT = ((frac - 0.6 + 1) % 1) / 0.42;
  if (moonT > 0 && moonT < 1) {
    const mx = VIEW.width * (0.15 + 0.7 * moonT) - cam.x * 0.015;
    const my = GROUND_SY - 70 - Math.sin(Math.PI * moonT) * 280;
    const halo = ctx.createRadialGradient(mx, my, 10, mx, my, 150);
    halo.addColorStop(0, 'rgba(220,235,255,0.5)');
    halo.addColorStop(1, 'rgba(160,190,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - 150, my - 150, 300, 300);
    ctx.beginPath();
    ctx.arc(mx, my, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#eef0f6';
    ctx.fill();
    ctx.fillStyle = 'rgba(160,170,195,0.55)';
    for (const [cx, cy, r] of [[-10, -8, 7], [9, 6, 9], [-4, 14, 4], [12, -12, 4]]) {
      ctx.beginPath();
      ctx.arc(mx + cx, my + cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Birds crossing the day sky in loose skeins.
  if (run.clock.sun > 0.55 && run.weatherNow !== 'drizzle') {
    ctx.strokeStyle = 'rgba(40,40,50,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 7; i += 1) {
      const bx = ((hash(i + 60) * 1400 + t * (18 + i * 2) - cam.x * 0.08) % 1300) - 140;
      const by = VIEW.topBand + 70 + hash(i + 61) * 110 + Math.sin(t * 0.7 + i) * 6;
      const flap = Math.sin(t * 7 + i * 1.3) * 3;
      const s = 5 + hash(i + 62) * 3;
      ctx.beginPath();
      ctx.moveTo(bx - s, by - flap);
      ctx.quadraticCurveTo(bx - s / 2, by - s / 2 - flap, bx, by);
      ctx.quadraticCurveTo(bx + s / 2, by - s / 2 - flap, bx + s, by - flap);
      ctx.stroke();
    }
  }
  // Slow clouds, tinted by the hour.
  const cloudColor = mix(low, '#ffffff', run.clock.sun * 0.5);
  for (let i = 0; i < 7; i += 1) {
    const w = 140 + hash(i + 40) * 160;
    const cx = ((hash(i + 10) * 1600 + t * (6 + i) - cam.x * 0.05) % 1600) - 300;
    const cy = VIEW.topBand + 30 + hash(i + 20) * 140;
    ctx.fillStyle = alpha(cloudColor, run.weatherNow === 'drizzle' ? 0.55 : 0.28);
    ctx.beginPath();
    ctx.ellipse(cx, cy, w / 2, 16 + hash(i) * 10, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.2, cy - 10, w / 3, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Far hills, a ruined mill and willow silhouettes, each layer slower than the last. */
export function drawBackdrop(ctx, run, cam) {
  const [, mid, low] = skyColors(run.clock.frac, run.weatherNow);
  const dark = 1 - run.clock.sun;
  const layers = [
    { par: 0.12, base: GROUND_SY - 150, amp: 60, col: mix(mix(mid, '#2c3a4a', 0.35), '#0c1222', dark * 0.6), seed: 1 },
    { par: 0.25, base: GROUND_SY - 95, amp: 45, col: mix(mix(low, '#2a3326', 0.55), '#0a0f1a', dark * 0.7), seed: 2 },
  ];
  for (const L of layers) {
    ctx.beginPath();
    ctx.moveTo(0, VIEW.height);
    for (let sx = 0; sx <= VIEW.width + 8; sx += 8) {
      const wx = sx + cam.x * L.par;
      const y = L.base - (Math.sin(wx * 0.004 + L.seed) * 0.6 + Math.sin(wx * 0.011 + L.seed * 3) * 0.3 + Math.sin(wx * 0.023) * 0.1) * L.amp;
      ctx.lineTo(sx, y);
    }
    ctx.lineTo(VIEW.width, VIEW.height);
    ctx.fillStyle = L.col;
    ctx.fill();
  }
  // The mid layer: willows and a drowned mill against the sky.
  const par = 0.5;
  const col = mix(mix(low, '#1f2a1e', 0.7), '#070b12', dark * 0.75);
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  const offset = cam.x * par;
  for (let i = Math.floor((offset - 200) / 170); i < (offset + VIEW.width + 200) / 170; i += 1) {
    const sx = i * 170 - offset + hash(i) * 90;
    const base = GROUND_SY - 40;
    if (hash(i + 3) < 0.12) drawMill(ctx, sx, base, col);
    else if (hash(i + 5) < 0.75) drawWillowSilhouette(ctx, sx, base, 0.6 + hash(i + 8) * 0.5);
    else drawDeadTree(ctx, sx, base, 0.7 + hash(i + 9) * 0.4);
  }
  // The gloam: after dusk a faint teal-violet glow breathes along the far bank, and far lights drift in it.
  if (dark > 0.45) {
    const k = Math.min(1, (dark - 0.45) * 2);
    const tt = run.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_SY + 6);
    for (let sx = 0; sx <= VIEW.width + 16; sx += 16) {
      const wx = sx + cam.x * 0.3;
      ctx.lineTo(sx, GROUND_SY - 58 - Math.sin(wx * 0.006 + tt * 0.2) * 14 - Math.sin(wx * 0.017 - tt * 0.3) * 6);
    }
    ctx.lineTo(VIEW.width, GROUND_SY + 6);
    const glow = ctx.createLinearGradient(0, GROUND_SY - 80, 0, GROUND_SY + 6);
    glow.addColorStop(0, 'rgba(120,90,200,0)');
    glow.addColorStop(0.5, `rgba(90,150,190,${0.16 * k})`);
    glow.addColorStop(1, `rgba(60,200,170,${0.24 * k})`);
    ctx.fillStyle = glow;
    ctx.fill();
    for (let i = 0; i < 9; i += 1) {
      const lx = ((hash(i + 333) * 1400 - cam.x * 0.3 + Math.sin(tt * 0.3 + i) * 30) % 1100 + 1100) % 1100 - 40;
      const ly = GROUND_SY - 34 - hash(i + 444) * 26 + Math.sin(tt * 0.8 + i) * 4;
      const a = k * (0.35 + 0.35 * Math.sin(tt * 2 + i * 1.9));
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 9);
      g.addColorStop(0, `rgba(170,255,240,${a})`);
      g.addColorStop(1, 'rgba(170,255,240,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - 9, ly - 9, 18, 18);
    }
    ctx.restore();
  }
  // Ground mist hugging the far bank.
  const mist = ctx.createLinearGradient(0, GROUND_SY - 70, 0, GROUND_SY + 10);
  mist.addColorStop(0, alpha(low, 0));
  mist.addColorStop(1, alpha(mix(low, '#dfe8ef', 0.3), run.weatherNow === 'fog' ? 0.75 : 0.35));
  ctx.fillStyle = mist;
  ctx.fillRect(0, GROUND_SY - 70, VIEW.width, 80);
}

function drawWillowSilhouette(ctx, x, base, s) {
  ctx.beginPath();
  ctx.moveTo(x - 4 * s, base);
  ctx.lineTo(x - 2 * s, base - 50 * s);
  ctx.lineTo(x + 3 * s, base - 50 * s);
  ctx.lineTo(x + 5 * s, base);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, base - 62 * s, 42 * s, 30 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  for (let k = -4; k <= 4; k += 1) {
    ctx.beginPath();
    ctx.moveTo(x + k * 9 * s, base - 55 * s);
    ctx.quadraticCurveTo(x + k * 11 * s, base - 30 * s, x + k * 10 * s, base - 12 * s);
    ctx.stroke();
  }
}

function drawDeadTree(ctx, x, base, s) {
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(x, base);
  ctx.lineTo(x + 2, base - 80 * s);
  ctx.moveTo(x + 1, base - 50 * s);
  ctx.lineTo(x + 24 * s, base - 78 * s);
  ctx.moveTo(x + 1, base - 62 * s);
  ctx.lineTo(x - 20 * s, base - 90 * s);
  ctx.stroke();
}

function drawMill(ctx, x, base, col) {
  ctx.beginPath();
  ctx.moveTo(x - 18, base);
  ctx.lineTo(x - 12, base - 70);
  ctx.lineTo(x + 12, base - 70);
  ctx.lineTo(x + 18, base);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 15, base - 70);
  ctx.lineTo(x, base - 86);
  ctx.lineTo(x + 15, base - 70);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = col;
  for (let k = 0; k < 4; k += 1) {
    const a = 0.5 + k * (Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(x, base - 74);
    ctx.lineTo(x + Math.cos(a) * 46, base - 74 + Math.sin(a) * 46);
    ctx.stroke();
  }
}

/** Peat, grass and the pools, in world space (the caller has applied the camera transform). */
export function drawGround(ctx, run, cam, t) {
  const fen = run.fen;
  const half = VIEW.width / 2 / cam.zoom + 40;
  const x0 = Math.max(0, cam.x - half);
  const x1 = Math.min(fen.width, cam.x + half);
  const bottom = cam.y + (VIEW.height - GROUND_SY) / cam.zoom + 20;
  const dark = 1 - run.clock.sun;
  const season = run.season.id;
  const grass = { thaw: '#6f8f4a', light: '#9a9a48', rot: '#8a6a38', rime: '#a8b8bf' }[season] ?? '#6f8f4a';
  // Water first, so the banks sit over it.
  for (const pool of fen.pools) {
    if (pool.x1 < x0 || pool.x0 > x1) continue;
    const [, , low] = skyColors(run.clock.frac, run.weatherNow);
    const wg = ctx.createLinearGradient(0, WORLD.waterLevel, 0, WORLD.waterLevel + 50);
    wg.addColorStop(0, mix(low, '#3f6f7a', 0.55));
    wg.addColorStop(1, mix('#12303a', '#050a12', dark));
    ctx.fillStyle = wg;
    ctx.fillRect(pool.x0 - 40, WORLD.waterLevel, pool.x1 - pool.x0 + 80, 60);
    ctx.strokeStyle = alpha('#e8f4ff', 0.35 + 0.2 * Math.sin(t * 2));
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 5; k += 1) {
      const rx = pool.x0 + ((k * 53 + t * 14) % (pool.x1 - pool.x0));
      ctx.beginPath();
      ctx.moveTo(rx, WORLD.waterLevel + 3 + k * 4);
      ctx.lineTo(rx + 18, WORLD.waterLevel + 3 + k * 4);
      ctx.stroke();
    }
    // Rain rings on the water while it drizzles.
    if (run.weatherNow === 'drizzle') {
      ctx.lineWidth = 1;
      for (let k = 0; k < 10; k += 1) {
        const life = (t * 0.9 + hash(k + pool.x0) * 7) % 1;
        const rx = pool.x0 + hash(k * 3 + pool.x0 + Math.floor(t * 0.9 + hash(k + pool.x0) * 7)) * (pool.x1 - pool.x0);
        ctx.strokeStyle = alpha('#dfeaff', 0.55 * (1 - life));
        ctx.beginPath();
        ctx.ellipse(rx, WORLD.waterLevel + 3, 3 + life * 12, 1 + life * 2.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Moonlight glints on the water after dark.
    if (dark > 0.5) {
      const mid = (pool.x0 + pool.x1) / 2;
      for (let k = 0; k < 9; k += 1) {
        const w = 26 - k * 2.4;
        ctx.strokeStyle = alpha('#dfe9ff', (dark - 0.5) * (0.9 - k * 0.08) * (0.7 + 0.3 * Math.sin(t * 3 + k)));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mid - w + Math.sin(t * 1.7 + k) * 4, WORLD.waterLevel + 2 + k * 3);
        ctx.lineTo(mid + w + Math.sin(t * 1.7 + k) * 4, WORLD.waterLevel + 2 + k * 3);
        ctx.stroke();
      }
    }
  }
  // By day a heron fishes at the near edge of each pool; it leaves at dusk.
  if (run.clock.sun > 0.5) {
    for (const pool of fen.pools) {
      const hx = pool.x0 + 24;
      if (hx < x0 || hx > x1) continue;
      const hy = WORLD.waterLevel + 4;
      const bob = Math.sin(t * 0.8 + pool.x0) * 1.5;
      ctx.strokeStyle = '#4a4a52';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy);
      ctx.lineTo(hx - 3, hy - 22);
      ctx.moveTo(hx + 3, hy);
      ctx.lineTo(hx + 2, hy - 22);
      ctx.stroke();
      ctx.fillStyle = '#8d96a3';
      ctx.beginPath();
      ctx.ellipse(hx, hy - 30 + bob, 11, 7, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8d96a3';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(hx + 7, hy - 33 + bob);
      ctx.quadraticCurveTo(hx + 4, hy - 46 + bob, hx + 10, hy - 52 + bob);
      ctx.stroke();
      ctx.fillStyle = '#e0b04a';
      ctx.beginPath();
      ctx.moveTo(hx + 10, hy - 54 + bob);
      ctx.lineTo(hx + 22, hy - 51 + bob);
      ctx.lineTo(hx + 10, hy - 50 + bob);
      ctx.fill();
      ctx.fillStyle = '#20242a';
      ctx.fillRect(hx + 5, hy - 57 + bob, 7, 2);
    }
  }
  const g = ctx.createLinearGradient(0, -20, 0, bottom);
  g.addColorStop(0, mix('#5a4030', '#1a120c', dark * 0.8));
  g.addColorStop(0.4, mix('#3a281c', '#100a07', dark * 0.8));
  g.addColorStop(1, '#0c0806');
  ctx.beginPath();
  ctx.moveTo(x0, bottom);
  for (let x = x0; x <= x1 + 8; x += 8) ctx.lineTo(x, groundY(fen, x));
  ctx.lineTo(x1, bottom);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  // A grassy lip and tufts along the top.
  ctx.lineWidth = 5;
  ctx.strokeStyle = mix(grass, '#0e1410', dark * 0.75);
  ctx.beginPath();
  for (let x = x0; x <= x1 + 8; x += 8) {
    const y = groundY(fen, x);
    if (y > WORLD.waterLevel + 4) ctx.moveTo(x + 8, groundY(fen, x + 8));
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.lineWidth = 1.5;
  for (let x = Math.floor(x0 / 7) * 7; x < x1; x += 7) {
    const y = groundY(fen, x);
    if (y > WORLD.waterLevel) continue;
    const h = 5 + hash(x) * 9;
    const sway = Math.sin(t * 1.6 + x * 0.05) * 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 1);
    ctx.quadraticCurveTo(x + sway, y - h / 2, x + sway * 1.5 + (hash(x + 1) - 0.5) * 6, y - h);
    ctx.stroke();
  }
  // Strata lines in the peat.
  ctx.strokeStyle = alpha('#000000', 0.18);
  ctx.lineWidth = 2;
  for (let k = 1; k < 4; k += 1) {
    ctx.beginPath();
    for (let x = x0; x <= x1 + 16; x += 16) ctx.lineTo(x, groundY(fen, x) + k * 16 + Math.sin(x * 0.03 + k) * 3);
    ctx.stroke();
  }
}

/** Everything that can be gathered: willows, reeds, peat banks, stones, brambles, caps, clay and eel holes. */
export function drawNodes(ctx, run, cam, t) {
  const half = VIEW.width / 2 / cam.zoom + 80;
  const dark = 1 - run.clock.sun;
  for (const node of run.fen.nodes) {
    if (Math.abs(node.x - cam.x) > half) continue;
    const y = groundY(run.fen, node.x);
    const shake = node.shake ? Math.sin(t * 60) * 2 * node.shake : 0;
    node.shake = Math.max(0, (node.shake ?? 0) - 0.08);
    const fill = node.amount / node.max;
    node.groundY = y;
    ctx.save();
    ctx.translate(node.x + shake, y);
    drawNode(ctx, node, fill, dark, t);
    ctx.restore();
  }
}

function shade(c, dark) {
  return mix(c, '#05070d', dark * 0.72);
}

function drawNode(ctx, node, fill, dark, t) {
  const v = node.variant;
  switch (node.kind) {
    case 'willow': {
      ctx.fillStyle = shade('#5a3a22', dark);
      ctx.beginPath();
      const trunk = fill > 0 ? 96 : 16;
      ctx.moveTo(-9, 0);
      ctx.quadraticCurveTo(-5, -trunk / 2, -2, -trunk);
      ctx.lineTo(5, -trunk);
      ctx.quadraticCurveTo(8, -trunk / 2, 11, 0);
      ctx.fill();
      if (fill > 0) {
        const r = 30 + 26 * fill;
        ctx.fillStyle = shade(v > 0.5 ? '#7d9a4a' : '#8fa356', dark);
        ctx.beginPath();
        ctx.ellipse(0, -100, r * 1.15, r * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = shade('#a7b866', dark);
        ctx.lineWidth = 2;
        for (let k = -6; k <= 6; k += 1) {
          const sway = Math.sin(t * 1.4 + k) * 3;
          ctx.beginPath();
          ctx.moveTo(k * r * 0.17, -100 + r * 0.4);
          ctx.quadraticCurveTo(k * r * 0.19 + sway, -60, k * r * 0.18 + sway * 1.5, -40 + Math.abs(k) * 4);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = shade('#d8b080', dark);
        ctx.beginPath();
        ctx.ellipse(1, -16, 10, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = shade('#8a6a44', dark);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(1, -16, 5, 1.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'deadfall':
      ctx.fillStyle = shade('#6b4a2e', dark);
      ctx.save();
      ctx.rotate(-0.08);
      ctx.fillRect(-34 * Math.max(0.3, fill), -12, 68 * Math.max(0.3, fill), 12);
      ctx.restore();
      ctx.fillStyle = shade('#c69a62', dark);
      ctx.beginPath();
      ctx.arc(34 * Math.max(0.3, fill), -7, 6, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'reeds': {
      const n = 4 + Math.round(8 * fill);
      for (let k = 0; k < n; k += 1) {
        const x = -18 + (k / Math.max(1, n - 1)) * 36;
        const h = 46 + ((k * 37) % 23);
        const sway = Math.sin(t * 1.8 + k * 0.7) * 5;
        ctx.strokeStyle = shade(k % 2 ? '#c8b060' : '#a79a50', dark);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.quadraticCurveTo(x + sway / 2, -h / 2, x + sway, -h);
        ctx.stroke();
        if (k % 2 === 0) {
          ctx.fillStyle = shade('#6b4226', dark);
          ctx.beginPath();
          ctx.ellipse(x + sway, -h - 6, 3, 8, 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'peat': {
      const hgt = 14 + 26 * fill;
      ctx.fillStyle = shade('#4a3222', dark);
      ctx.beginPath();
      ctx.moveTo(-36, 0);
      ctx.lineTo(-30, -hgt);
      ctx.quadraticCurveTo(0, -hgt - 6, 30, -hgt + 2);
      ctx.lineTo(36, 0);
      ctx.fill();
      ctx.strokeStyle = shade('#6a4a33', dark);
      ctx.lineWidth = 1.5;
      for (let k = 1; k < 4; k += 1) {
        ctx.beginPath();
        ctx.moveTo(-32, -hgt + k * (hgt / 4));
        ctx.quadraticCurveTo(0, -hgt + k * (hgt / 4) - 3, 33, -hgt + k * (hgt / 4) + 1);
        ctx.stroke();
      }
      ctx.fillStyle = shade('#6f8f4a', dark);
      ctx.beginPath();
      ctx.ellipse(-2, -hgt - 2, 33, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let k = 0; k < Math.round(node.amount); k += 1) {
        ctx.fillStyle = shade(k % 2 ? '#5a3c28' : '#6b4a33', dark);
        ctx.save();
        ctx.translate(40 + (k % 3) * 9, -5 - Math.floor(k / 3) * 7);
        ctx.rotate(-0.15);
        ctx.fillRect(-5, -3, 10, 6);
        ctx.restore();
      }
      break;
    }
    case 'rock': {
      const s = 0.6 + 0.4 * fill;
      ctx.fillStyle = shade('#8d939a', dark);
      ctx.beginPath();
      ctx.moveTo(-28 * s, 0);
      ctx.lineTo(-22 * s, -24 * s);
      ctx.lineTo(-2 * s, -38 * s);
      ctx.lineTo(20 * s, -26 * s);
      ctx.lineTo(28 * s, 0);
      ctx.fill();
      ctx.fillStyle = shade('#c3c8cc', dark);
      ctx.beginPath();
      ctx.moveTo(-18 * s, -22 * s);
      ctx.lineTo(-2 * s, -34 * s);
      ctx.lineTo(4 * s, -24 * s);
      ctx.fill();
      ctx.fillStyle = shade('#3e4650', dark);
      ctx.beginPath();
      ctx.arc(10 * s, -8 * s, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bramble': {
      ctx.fillStyle = shade('#3f5a2e', dark);
      ctx.beginPath();
      ctx.ellipse(0, -18, 30, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(-16, -10, 16, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(16, -10, 16, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = shade('#6a3a2a', dark);
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 6; k += 1) {
        ctx.beginPath();
        ctx.arc(-20 + k * 8, -14, 10, 3.6, 5.2);
        ctx.stroke();
      }
      const berries = Math.round(node.amount * 3);
      for (let k = 0; k < berries; k += 1) {
        ctx.fillStyle = shade('#9a2f66', dark * 0.6);
        ctx.beginPath();
        ctx.arc(-20 + ((k * 13) % 40), -26 + ((k * 7) % 18), 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'mushrooms':
      for (let k = 0; k < node.amount; k += 1) {
        const x = -14 + k * 12;
        ctx.fillStyle = shade('#efe2c4', dark);
        ctx.fillRect(x - 2, -10, 4, 10);
        ctx.fillStyle = shade('#c9734e', dark * 0.8);
        ctx.beginPath();
        ctx.ellipse(x, -10, 8, 6, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = shade('#fff4dc', dark);
        ctx.fillRect(x - 3, -13, 2, 2);
      }
      break;
    case 'claybank':
      ctx.fillStyle = shade('#a8694c', dark);
      ctx.beginPath();
      ctx.ellipse(0, -4, 30 * (0.5 + fill / 2), 12, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = shade('#d49a7c', dark);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-6, -6, 8, 3.4, 5.6);
      ctx.stroke();
      break;
    case 'eels': {
      const wy = WORLD.waterLevel - groundYOffset(node);
      ctx.strokeStyle = alpha('#d8f0ff', 0.55);
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 3; k += 1) {
        const r = ((t * 14 + k * 9) % 26) + 4;
        ctx.beginPath();
        ctx.ellipse(0, wy, r * 1.8, r * 0.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (node.amount > 0 && Math.sin(t * 1.3 + v * 9) > 0.6) {
        ctx.strokeStyle = shade('#46695e', dark * 0.5);
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(6, wy + 4, 12, 3.6, 5.8);
        ctx.stroke();
      }
      break;
    }
    default:
      break;
  }
}

function groundYOffset(node) {
  return node.groundY ?? 0;
}

/** Everything built at camp: fires, walls, snares, racks, lanterns and the hut, with wear showing. */
export function drawStructures(ctx, run, cam, t) {
  const dark = 1 - run.clock.sun;
  for (const s of run.structures) {
    if (Math.abs(s.x - cam.x) > VIEW.width / cam.zoom) continue;
    const y = groundY(run.fen, s.x);
    ctx.save();
    ctx.translate(s.x, y);
    drawStructure(ctx, s, dark, t);
    if (s.hp < s.maxHp && s.maxHp > 1 && ['palisade', 'stakes', 'hut'].includes(s.id)) {
      const w = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(-w / 2, -96, w, 6);
      ctx.fillStyle = s.hp / s.maxHp > 0.4 ? '#e8c06a' : '#e0503a';
      ctx.fillRect(-w / 2, -96, w * (s.hp / s.maxHp), 6);
    }
    ctx.restore();
  }
}

export function drawStructure(ctx, s, dark, t) {
  const hit = s.hitFlash > 0 ? s.hitFlash : 0;
  switch (s.id) {
    case 'campfire':
    case 'brazier': {
      if (s.id === 'campfire') {
        ctx.fillStyle = shade('#7a7f86', dark * 0.6);
        for (let k = -2; k <= 2; k += 1) {
          ctx.beginPath();
          ctx.ellipse(k * 9, -3, 6, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = shade('#5a3a22', dark * 0.5);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-16, -2);
        ctx.lineTo(14, -12);
        ctx.moveTo(16, -2);
        ctx.lineTo(-14, -12);
        ctx.stroke();
      } else {
        ctx.fillStyle = shade('#6d7078', dark * 0.5);
        ctx.beginPath();
        ctx.moveTo(-20, -30);
        ctx.lineTo(20, -30);
        ctx.lineTo(13, -16);
        ctx.lineTo(-13, -16);
        ctx.fill();
        ctx.strokeStyle = shade('#3a3c42', dark * 0.5);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-10, -16);
        ctx.lineTo(-15, 0);
        ctx.moveTo(10, -16);
        ctx.lineTo(15, 0);
        ctx.stroke();
      }
      if (s.fuel > 0) {
        const base = s.id === 'brazier' ? -30 : -8;
        const power = Math.min(1, s.fuel / 200) * 0.6 + 0.4 + s.flare * 0.5;
        for (let k = 0; k < 3; k += 1) {
          const h = (34 + k * 6) * power * (0.85 + 0.15 * Math.sin(t * (9 + k) + k));
          const w = (16 - k * 4) * power;
          ctx.fillStyle = ['#ff6a1f', '#ffa83a', '#fff0a0'][k];
          ctx.beginPath();
          ctx.moveTo(-w, base);
          ctx.quadraticCurveTo(-w * 0.8, base - h * 0.6, Math.sin(t * 7 + k) * 3, base - h);
          ctx.quadraticCurveTo(w * 0.8, base - h * 0.6, w, base);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = 'rgba(120,120,120,0.5)';
        ctx.beginPath();
        ctx.arc(Math.sin(t) * 3, -24 - (t * 10) % 20, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'palisade':
    case 'stakes': {
      const n = s.id === 'palisade' ? 5 : 4;
      const health = s.hp / s.maxHp;
      for (let k = 0; k < n; k += 1) {
        const x = -12 + k * (24 / (n - 1));
        const h = (s.id === 'palisade' ? 70 : 58) - (k % 2) * 6 - (health < 0.5 && k === 1 ? 22 : 0);
        ctx.strokeStyle = mix(shade(s.id === 'palisade' ? '#b8955a' : '#9b7347', dark * 0.85), '#ffffff', hit * 0.6);
        ctx.lineWidth = 7;
        ctx.beginPath();
        if (s.id === 'stakes') {
          ctx.moveTo(x - 6, 0);
          ctx.lineTo(x + 8 * (k % 2 ? -1 : 1), -h);
        } else {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, -h);
        }
        ctx.stroke();
        ctx.fillStyle = shade('#e8d2a0', dark * 0.8);
        ctx.beginPath();
        const tipX = s.id === 'stakes' ? x + 8 * (k % 2 ? -1 : 1) : x;
        ctx.moveTo(tipX - 3.5, -h);
        ctx.lineTo(tipX, -h - 9);
        ctx.lineTo(tipX + 3.5, -h);
        ctx.fill();
      }
      ctx.strokeStyle = shade('#5a3a22', dark * 0.8);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-16, -22);
      ctx.lineTo(16, -26);
      ctx.moveTo(-16, -46);
      ctx.lineTo(16, -48);
      ctx.stroke();
      break;
    }
    case 'snare':
      ctx.strokeStyle = shade('#8a5b34', dark * 0.8);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(-12, -26);
      ctx.stroke();
      ctx.strokeStyle = shade('#c9ab5b', dark * 0.7);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, -26);
      ctx.quadraticCurveTo(0, -28, 4, -4);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(4, -2, 12, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'rack': {
      ctx.strokeStyle = shade('#a0784b', dark * 0.8);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-14, -58);
      ctx.lineTo(-4, 0);
      ctx.moveTo(24, 0);
      ctx.lineTo(14, -58);
      ctx.lineTo(4, 0);
      ctx.moveTo(-20, -54);
      ctx.lineTo(20, -54);
      ctx.stroke();
      s.drying.forEach((d, k) => {
        const x = -14 + k * 9;
        ctx.strokeStyle = shade(d.t >= 40 ? '#8a5a3c' : '#5b7c72', dark * 0.7);
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x, -54);
        ctx.quadraticCurveTo(x + 4, -40, x, -26);
        ctx.stroke();
      });
      break;
    }
    case 'lantern':
      ctx.strokeStyle = shade('#6a4426', dark * 0.7);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -84);
      ctx.lineTo(16, -84);
      ctx.stroke();
      ctx.fillStyle = s.fuel > 0 ? '#ffd27a' : '#555';
      ctx.fillRect(10, -80, 12, 16);
      ctx.strokeStyle = '#3a2412';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, -80, 12, 16);
      break;
    case 'hut': {
      ctx.fillStyle = mix(shade('#c4a35e', dark * 0.85), '#ffffff', hit * 0.5);
      ctx.beginPath();
      ctx.moveTo(-48, 0);
      ctx.quadraticCurveTo(-46, -78, 0, -84);
      ctx.quadraticCurveTo(46, -78, 48, 0);
      ctx.fill();
      ctx.strokeStyle = shade('#8a6a34', dark * 0.85);
      ctx.lineWidth = 2;
      for (let k = 1; k < 6; k += 1) {
        ctx.beginPath();
        ctx.moveTo(-46 + k * 2, -k * 13);
        ctx.quadraticCurveTo(0, -k * 13 - 10, 46 - k * 2, -k * 13);
        ctx.stroke();
      }
      ctx.fillStyle = dark > 0.5 ? '#ffb45a' : '#3a2412';
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.quadraticCurveTo(-11, -34, 0, -36);
      ctx.quadraticCurveTo(11, -34, 11, 0);
      ctx.fill();
      break;
    }
    default:
      break;
  }
}

/** Night: darkness over the scene with every light cut out of it, then the warm glow added back. */
export function drawLighting(ctx, darkCanvas, run, cam, t) {
  const night = Math.max(0, 1 - run.clock.sun);
  let strength = Math.min(0.74, night * 0.85);
  if (run.weatherNow === 'fog') strength = Math.min(0.8, strength + 0.05);
  if (strength < 0.04) return;
  const d = darkCanvas.getContext('2d');
  d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, VIEW.width, VIEW.height);
  d.fillStyle = `rgba(6,9,26,${strength})`;
  d.fillRect(0, 0, VIEW.width, VIEW.height);
  d.globalCompositeOperation = 'destination-out';
  const lights = lightSources(run);
  for (const l of lights) {
    const [sx, sy] = worldToScreen(cam, l.x, groundY(run.fen, l.x) - 30);
    const r = l.r * cam.zoom * (1 + 0.03 * Math.sin(t * 11 + l.x));
    const g = d.createRadialGradient(sx, sy, r * 0.1, sx, sy, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  for (const c of run.creatures) {
    if (c.kind !== 'wisp') continue;
    const [sx, sy] = worldToScreen(cam, c.x, c.y);
    const r = 60 * cam.zoom;
    const g = d.createRadialGradient(sx, sy, 2, sx, sy, r);
    g.addColorStop(0, 'rgba(0,0,0,0.8)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  // The moon keeps the sky a little readable.
  d.globalCompositeOperation = 'destination-out';
  const sky = d.createLinearGradient(0, 0, 0, GROUND_SY);
  sky.addColorStop(0, 'rgba(0,0,0,0.55)');
  sky.addColorStop(1, 'rgba(0,0,0,0.1)');
  d.fillStyle = sky;
  d.fillRect(0, 0, VIEW.width, GROUND_SY);
  ctx.drawImage(darkCanvas, 0, 0, VIEW.width, VIEW.height);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    const [sx, sy] = worldToScreen(cam, l.x, groundY(run.fen, l.x) - 26);
    const r = l.r * cam.zoom * 0.9;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, r);
    const warm = l.kind === 'lantern' ? '255,220,140' : '255,140,60';
    g.addColorStop(0, `rgba(${warm},${0.42 * Math.min(1, night * 1.3)})`);
    g.addColorStop(1, `rgba(${warm},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  // On wet ground each light lies in a long broken streak under itself.
  if (run.weatherNow === 'drizzle') {
    for (const l of lights) {
      if (l.kind === 'torch') continue;
      const [sx, sy] = worldToScreen(cam, l.x, groundY(run.fen, l.x) + 6);
      const warm = l.kind === 'lantern' ? '255,220,140' : '255,150,70';
      for (let k = 0; k < 7; k += 1) {
        const y = sy + k * 4.5 * cam.zoom;
        const half = (l.r * 0.42 - k * 6) * cam.zoom * (0.85 + 0.15 * Math.sin(t * 3 + k * 1.7 + l.x));
        if (half <= 2) continue;
        const a = 0.34 * Math.min(1, night * 1.3) * (1 - k / 7);
        const g = ctx.createLinearGradient(sx - half, 0, sx + half, 0);
        g.addColorStop(0, `rgba(${warm},0)`);
        g.addColorStop(0.5, `rgba(${warm},${a})`);
        g.addColorStop(1, `rgba(${warm},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(sx - half + Math.sin(t * 2 + k) * 3, y, half * 2, 1.6 * cam.zoom);
      }
    }
  }
  // A warm halo on Tamsin herself, so she reads in front of anything that crowds her at night.
  const p = run.player;
  if (p.alive) {
    const [px, py] = worldToScreen(cam, p.x, p.y - 40);
    const r = 62 * cam.zoom;
    const g = ctx.createRadialGradient(px, py, 4, px, py, r);
    g.addColorStop(0, `rgba(255,190,120,${0.22 * Math.min(1, night * 1.4)})`);
    g.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }
  ctx.restore();
}

/** Rain, fog and frost over the scene. */
export function drawWeather(ctx, run, t) {
  const w = run.weatherNow;
  if (w === 'drizzle') {
    // Two sheets of rain, the near one longer and brighter, then splashes where it meets the ground.
    const dark = 1 - run.clock.sun;
    const tone = dark > 0.5 ? '205,220,240' : '120,135,160';
    for (const [n, len, a, speed, width] of [[110, 12, 0.3, 480, 1], [70, 20, 0.5, 640, 1.4]]) {
      ctx.strokeStyle = `rgba(${tone},${a})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i < n; i += 1) {
        const x = (hash(i + len) * (VIEW.width + 60) + t * speed * 0.18) % (VIEW.width + 60) - 30;
        const y = VIEW.topBand + ((hash(i + 300 + len) * 500 + t * speed) % 500);
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.35, y + len);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(${tone},0.55)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 26; i += 1) {
      const life = (t * 2.2 + hash(i + 500) * 5) % 1;
      const x = hash(i + 600 + Math.floor(t * 2.2 + hash(i + 500) * 5)) * VIEW.width;
      const y = GROUND_SY + 2 + hash(i + 640) * 8;
      const r = 2 + life * 5;
      ctx.moveTo(x - r, y - life * 3);
      ctx.lineTo(x - r * 0.4, y - 3 - life * 5);
      ctx.moveTo(x + r, y - life * 3);
      ctx.lineTo(x + r * 0.4, y - 3 - life * 5);
    }
    ctx.stroke();
  } else if (w === 'fog') {
    for (let k = 0; k < 4; k += 1) {
      const y = GROUND_SY - 120 + k * 40;
      const g = ctx.createLinearGradient(0, y - 30, 0, y + 30);
      g.addColorStop(0, 'rgba(200,210,215,0)');
      g.addColorStop(0.5, `rgba(200,210,215,${0.16 + k * 0.03})`);
      g.addColorStop(1, 'rgba(200,210,215,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-50 + Math.sin(t * 0.2 + k) * 40, y - 30, VIEW.width + 100, 60);
    }
  } else if (w === 'frost') {
    ctx.fillStyle = 'rgba(230,240,255,0.7)';
    for (let i = 0; i < 60; i += 1) {
      const x = (hash(i + 7) * VIEW.width + t * 12) % VIEW.width;
      const y = VIEW.topBand + ((hash(i + 70) * 480 + t * 40) % 480);
      ctx.fillRect(x, y, 2, 2);
    }
  }
}

/** Foreground reeds in front of everything, the nearest layer of the parallax, and fireflies after dusk. */
export function drawForeground(ctx, run, cam, t) {
  const dark = 1 - run.clock.sun;
  if (dark > 0.4 && run.weatherNow !== 'drizzle') {
    for (let i = 0; i < 22; i += 1) {
      const fx = ((hash(i + 900) * VIEW.width * 1.6 - cam.x * 0.9 + Math.sin(t * 0.4 + i) * 40) % (VIEW.width + 40) + VIEW.width + 40) % (VIEW.width + 40) - 20;
      const fy = GROUND_SY - 20 - hash(i + 950) * 150 + Math.sin(t * 0.9 + i * 2) * 12;
      const glow = (dark - 0.4) * (0.5 + 0.5 * Math.sin(t * 4 + i * 1.7));
      ctx.fillStyle = `rgba(220,255,140,${glow * 0.35})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(240,255,190,${glow})`;
      ctx.fillRect(fx - 1, fy - 1, 2.4, 2.4);
    }
  }
  ctx.strokeStyle = mix('#2a2a14', '#020306', dark * 0.8);
  ctx.lineWidth = 4;
  const off = cam.x * 1.3;
  for (let i = Math.floor(off / 26) - 1; i < (off + VIEW.width) / 26 + 1; i += 1) {
    if (hash(i + 0.5) < 0.55) continue;
    const x = i * 26 - off;
    const h = 40 + hash(i + 2) * 60;
    const base = VIEW.height - VIEW.bottomBand + 8;
    const sway = Math.sin(t * 1.5 + i) * 6;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + sway / 2, base - h / 2, x + sway, base - h);
    ctx.stroke();
  }
}

export { INK };
