// The living things of the fen: Tamsin the peat-cutter, Pip her crow, the four hunters, and the sparks,
// chips and blood that make a hit or a pull read at a glance.
import { BESTIARY } from '../sim/creatures.js';
import { ITEMS } from '../sim/items.js';
import { mix, alpha, font } from './painter.js';
import { worldToScreen } from './scene.js';

const SKIN = '#f1c9a0';

/** Tamsin, drawn in world space with her feet at (0, 0). */
export function drawTamsin(ctx, pose, dark, t) {
  const { facing, step, swing, hurt, torch, tool, resting, cloak, alive, gather } = pose;
  ctx.save();
  ctx.scale(facing, 1);
  const shadeC = (c) => mix(c, '#0a0c18', dark * 0.55);
  if (!alive) {
    ctx.rotate(-1.35);
    ctx.translate(-10, 6);
  }
  const walk = Math.sin(step * 0.09);
  const bob = Math.abs(walk) * 2 + (resting ? 3 : 0);
  // Cloak tail behind her.
  ctx.fillStyle = shadeC(cloak ? '#5d4b5e' : '#a8432c');
  ctx.beginPath();
  ctx.moveTo(-6, -54 + bob);
  ctx.quadraticCurveTo(-26 - Math.abs(walk) * 6, -30, -20 - walk * 4, -10);
  ctx.lineTo(-4, -16);
  ctx.fill();
  // Legs and boots.
  ctx.strokeStyle = shadeC('#3a2c26');
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 3, -24 + bob);
    ctx.lineTo(s * 3 + walk * s * 9, -4);
    ctx.stroke();
    ctx.fillStyle = shadeC('#2a1d14');
    ctx.beginPath();
    ctx.ellipse(s * 3 + walk * s * 9 + 3, -3, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tunic and belt.
  ctx.fillStyle = shadeC('#7a5232');
  ctx.beginPath();
  ctx.moveTo(-11, -50 + bob);
  ctx.lineTo(11, -50 + bob);
  ctx.lineTo(14, -22 + bob);
  ctx.lineTo(-14, -22 + bob);
  ctx.fill();
  ctx.fillStyle = shadeC('#3a2414');
  ctx.fillRect(-13, -31 + bob, 26, 4);
  ctx.fillStyle = shadeC('#d9a84a');
  ctx.fillRect(2, -31 + bob, 5, 4);
  // Scarf.
  ctx.fillStyle = shadeC('#3f8f8a');
  ctx.beginPath();
  ctx.ellipse(0, -50 + bob, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-6, -50 + bob);
  ctx.quadraticCurveTo(-18, -44 + Math.sin(t * 6) * 3, -22, -38 + Math.sin(t * 5) * 4);
  ctx.lineTo(-14, -40);
  ctx.fill();
  // Head under a hood.
  const hy = -64 + bob;
  ctx.fillStyle = shadeC(cloak ? '#5d4b5e' : '#b5452f');
  ctx.beginPath();
  ctx.ellipse(-2, hy - 1, 16, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shadeC(SKIN);
  ctx.beginPath();
  ctx.ellipse(3, hy + 2, 11, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shadeC('#6a2e1e');
  ctx.beginPath();
  ctx.ellipse(1, hy - 7, 11, 5, -0.2, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1410';
  const blink = Math.sin(t * 0.9) > 0.97 ? 0.3 : 1;
  ctx.beginPath();
  ctx.ellipse(8, hy + 1, 1.8, 2.6 * blink, 0, 0, Math.PI * 2);
  ctx.ellipse(1.5, hy + 1, 1.6, 2.4 * blink, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = alpha('#e07060', 0.6);
  ctx.beginPath();
  ctx.ellipse(9, hy + 6, 2.5, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a2a1a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (hurt > 0.3) ctx.arc(6, hy + 9, 2.5, Math.PI, 0);
  else ctx.arc(6, hy + 6, 2.5, 0.2, Math.PI - 0.2);
  ctx.stroke();
  // Arm and whatever she holds; a swing sweeps it forward.
  const swingT = swing > 0 ? 1 - swing / 0.34 : 0;
  const chop = gather ? Math.sin(t * 14) * 0.9 : 0;
  const armAngle = swing > 0 ? -2.3 + swingT * 3.1 : -0.5 + chop + walk * 0.25;
  ctx.save();
  ctx.translate(4, -46 + bob);
  ctx.rotate(armAngle + Math.PI / 2);
  ctx.strokeStyle = shadeC('#7a5232');
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 20);
  ctx.stroke();
  ctx.fillStyle = shadeC(SKIN);
  ctx.beginPath();
  ctx.arc(0, 21, 3.6, 0, Math.PI * 2);
  ctx.fill();
  if (tool) drawHeldTool(ctx, tool, torch, t);
  ctx.restore();
  if (swing > 0) {
    ctx.strokeStyle = torch ? 'rgba(255,190,90,0.85)' : 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(4, -46, 42, -2.1 + swingT * 0.5, -2.1 + swingT * 3.0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeldTool(ctx, tool, torch, t) {
  ctx.translate(0, 22);
  ctx.strokeStyle = '#6a4426';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(0, 26);
  ctx.stroke();
  if (tool === 'axe') {
    ctx.fillStyle = '#c7c2b8';
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.lineTo(12, 22);
    ctx.lineTo(10, 30);
    ctx.lineTo(0, 26);
    ctx.fill();
  } else if (tool === 'spear') {
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(0, 46);
    ctx.stroke();
    ctx.fillStyle = '#9aa4b4';
    ctx.beginPath();
    ctx.moveTo(-4, 44);
    ctx.lineTo(0, 56);
    ctx.lineTo(4, 44);
    ctx.fill();
  } else if (tool === 'torch') {
    const fl = 1 + 0.15 * Math.sin(t * 13);
    ctx.fillStyle = torch ? '#ff8a2a' : '#6a4426';
    ctx.beginPath();
    ctx.ellipse(0, 30, 6 * fl, 10 * fl, 0, 0, Math.PI * 2);
    ctx.fill();
    if (torch) {
      ctx.fillStyle = '#fff0a0';
      ctx.beginPath();
      ctx.ellipse(0, 31, 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Pip the crow, perched on Tamsin's shoulder or flapping when something hunts close. */
export function drawPip(ctx, x, y, facing, alarmed, dark, t) {
  ctx.save();
  ctx.translate(x - facing * 12, y - 74 - (alarmed ? 16 + Math.sin(t * 9) * 6 : 0));
  ctx.scale(-facing, 1);
  const body = mix('#20202a', '#000000', dark * 0.3);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, 9, 6.5, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-7, -5, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b84a';
  ctx.beginPath();
  ctx.moveTo(-11, -6);
  ctx.lineTo(-17, -4);
  ctx.lineTo(-11, -3);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-8, -6, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = body;
  const flap = alarmed ? Math.sin(t * 22) * 9 : 0;
  ctx.beginPath();
  ctx.moveTo(-1, -2);
  ctx.lineTo(9, -10 - flap);
  ctx.lineTo(10, 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, 1);
  ctx.lineTo(16, 4);
  ctx.lineTo(8, 4);
  ctx.fill();
  ctx.restore();
}

const DANGER = { CHARGE: '#ff5a3a', LUNGE: '#ff3a2a', STRIKE: '#ff3a2a', GNAW: '#ff8a3a', RAKE: '#ff8a3a', DRAIN: '#7ff0ff', STALK: '#ffd25a', LURE: '#9fe8ff', ALERT: '#ffd25a' };

/** Every hunter in view, with a state tag over it; the protagonist never gets one. */
export function drawCreatures(ctx, run, cam, t, opts = {}) {
  const dark = 1 - run.clock.sun;
  for (const c of opts.bodies === false ? [] : run.creatures) {
    if (Math.abs(c.x - cam.x) > 1100 / cam.zoom) continue;
    ctx.save();
    ctx.translate(c.x, c.y);
    if (c.kind === 'hound') drawHound(ctx, c, dark, t);
    else if (c.kind === 'hog') drawHog(ctx, c, dark, t);
    else if (c.kind === 'wisp') drawWisp(ctx, c, t);
    else if (c.kind === 'stalker') drawStalker(ctx, c, dark, t);
    ctx.restore();
  }
  if (opts.tags === false) return;
  // Tags never sit on Tamsin: one that would is lifted above her head, toward its creature's side.
  const p = opts.avoid;
  const [px, pHead] = p ? worldToScreen(cam, p.x, p.y - 96) : [0, 0];
  const [, pFeet] = p ? worldToScreen(cam, p.x, p.y) : [0, 0];
  const halfW = 34 * cam.zoom;
  const tags = [];
  for (const c of run.creatures) {
    if (c.kind === 'hog' && c.state === 'GRAZE' && !opts.allTags) continue;
    const top = c.kind === 'stalker' ? 160 : c.kind === 'wisp' ? 30 : c.kind === 'hog' ? 58 : 52;
    let [sx, sy] = worldToScreen(cam, c.x, c.y - top);
    if (sx < -40 || sx > 1064) continue;
    if (p && Math.abs(sx - px) < halfW + 34 && sy > pHead - 24 && sy < pFeet) {
      sx = px + (c.x >= p.x ? 1 : -1) * (halfW + 46);
      sy = Math.min(sy, pHead - 8);
    }
    // While a banner is up, a tag under it drops just below its last line.
    if (opts.below && sy < opts.below && Math.abs(sx - 512) < 380) sy = opts.below;
    // A tag never sits on the label of something Tamsin built: it rises above it.
    ctx.font = font(12);
    const tw = ctx.measureText(c.state).width + 12;
    for (const q of opts.labels ?? []) if (Math.abs(q.x - sx) < (q.w + tw) / 2 && sy > q.y - 18 && sy < q.y + 18) sy = q.y - 20;
    // Nor on another tag, wherever the screen's edge has pushed them: the later one stacks above.
    sx = Math.max(tw / 2 + 2, Math.min(1022 - tw / 2, sx));
    for (let pass = 0; pass < 3; pass += 1) {
      for (const q of tags) if (Math.abs(q.x - sx) < (q.w + tw) / 2 + 2 && Math.abs(q.y - sy) < 18) sy = q.y - 19;
    }
    tags.push({ x: sx, y: sy, w: tw });
    stateTag(ctx, sx, sy, c.state, DANGER[c.state] ?? '#d8d0c0');
  }
}

export function stateTag(ctx, x0, y, label, color) {
  ctx.font = font(12);
  const w = ctx.measureText(label).width + 12;
  const x = Math.max(w / 2 + 2, Math.min(1022 - w / 2, x0));
  ctx.fillStyle = 'rgba(16,10,8,0.82)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 16, w, 17, 5);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - 3);
}

export function drawHound(ctx, c, dark, t) {
  ctx.scale(c.facing, 1);
  const run = ['CHARGE', 'LUNGE', 'FLEE'].includes(c.state);
  const gait = Math.sin(c.anim * (run ? 2.4 : 1.4));
  const body = mix(mix('#2e2b45', '#ffffff', Math.min(1, c.hurtFlash * 1.5)), '#090912', dark * 0.25 * (1 - c.hurtFlash));
  const lunge = c.state === 'LUNGE' && c.timer > 0.22;
  ctx.rotate(lunge ? -0.18 : 0);
  if (run) {
    ctx.strokeStyle = 'rgba(160,150,220,0.35)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 3; k += 1) {
      ctx.beginPath();
      ctx.moveTo(-40 - k * 10, -26 + k * 7);
      ctx.lineTo(-70 - k * 14, -26 + k * 7);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = body;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const [lx, ph] of [[-20, 0], [-12, 2], [14, 1], [22, 3]]) {
    const sw = Math.sin(c.anim * (run ? 2.4 : 1.4) + ph) * (run ? 12 : 6);
    ctx.beginPath();
    ctx.moveTo(lx, -22);
    ctx.lineTo(lx + sw, -2);
    ctx.stroke();
  }
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, -28 + gait, 30, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mix('#5a5478', '#151520', dark * 0.3);
  for (let k = 0; k < 6; k += 1) {
    ctx.beginPath();
    ctx.moveTo(-22 + k * 8, -37 + gait);
    ctx.lineTo(-19 + k * 8, -48 + gait + (k % 2) * 3);
    ctx.lineTo(-15 + k * 8, -37 + gait);
    ctx.fill();
  }
  ctx.strokeStyle = body;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-28, -30);
  ctx.quadraticCurveTo(-44, -40 + gait * 3, -50, -30);
  ctx.stroke();
  // Head and jaws.
  ctx.save();
  ctx.translate(30, -34 + gait);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(18, -2);
  ctx.lineTo(20, 4);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-6, -6);
  ctx.lineTo(-12, -18);
  ctx.lineTo(0, -8);
  ctx.fill();
  const open = run ? 0.35 + Math.sin(t * 20) * 0.1 : 0.05;
  ctx.fillStyle = '#9a1e1e';
  ctx.beginPath();
  ctx.moveTo(2, 4);
  ctx.lineTo(20, 4);
  ctx.lineTo(18, 4 + open * 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4f0e0';
  for (let k = 0; k < 3; k += 1) {
    ctx.beginPath();
    ctx.moveTo(8 + k * 4, 4);
    ctx.lineTo(9 + k * 4, 8);
    ctx.lineTo(10 + k * 4, 4);
    ctx.fill();
  }
  const eye = ctx.createRadialGradient(6, -2, 0, 6, -2, 9);
  eye.addColorStop(0, 'rgba(230,255,120,1)');
  eye.addColorStop(1, 'rgba(230,255,120,0)');
  ctx.fillStyle = eye;
  ctx.fillRect(-4, -12, 20, 20);
  ctx.fillStyle = '#f4ff9a';
  ctx.beginPath();
  ctx.ellipse(6, -2, 3, 2, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawHog(ctx, c, dark, t) {
  ctx.scale(c.facing, 1);
  const charging = c.state === 'CHARGE';
  const body = mix(mix('#5e4636', '#ffffff', Math.min(1, c.hurtFlash * 1.5)), '#0a0a10', dark * 0.5 * (1 - c.hurtFlash));
  const step = Math.sin(c.anim * (charging ? 3 : 1));
  ctx.strokeStyle = body;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const [lx, ph] of [[-20, 0], [-8, 2], [12, 1], [22, 3]]) {
    ctx.beginPath();
    ctx.moveTo(lx, -18);
    ctx.lineTo(lx + Math.sin(c.anim * (charging ? 3 : 1) + ph) * (charging ? 8 : 3), -2);
    ctx.stroke();
  }
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, -28 + step, 34, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mix('#36502a', '#05080a', dark * 0.5);
  for (let k = 0; k < 5; k += 1) {
    ctx.beginPath();
    ctx.arc(-20 + k * 10, -44 + step + (k % 2) * 3, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = mix('#c8b080', '#202020', dark * 0.5);
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 7; k += 1) {
    ctx.beginPath();
    ctx.moveTo(-24 + k * 8, -46 + step);
    ctx.lineTo(-22 + k * 8, -54 + step);
    ctx.stroke();
  }
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(32, -24 + step, 14, 12, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mix('#c98a7a', '#202020', dark * 0.5);
  ctx.beginPath();
  ctx.ellipse(44, -20 + step, 5, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f4ecd8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, -14 + step);
  ctx.quadraticCurveTo(46, -20, 44, -30);
  ctx.stroke();
  ctx.fillStyle = charging || c.state === 'ALERT' ? '#ff4a3a' : '#201010';
  ctx.beginPath();
  ctx.arc(34, -30 + step, 2.5, 0, Math.PI * 2);
  ctx.fill();
  if (c.state === 'STUNNED') {
    ctx.fillStyle = '#ffe28a';
    for (let k = 0; k < 3; k += 1) {
      const a = t * 4 + k * 2.1;
      ctx.beginPath();
      ctx.arc(30 + Math.cos(a) * 14, -52 + Math.sin(a) * 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawWisp(ctx, c, t) {
  const flick = 0.8 + 0.2 * Math.sin(t * 12 + c.phase);
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 34 * flick);
  g.addColorStop(0, 'rgba(240,255,255,0.95)');
  g.addColorStop(0.3, 'rgba(140,240,255,0.6)');
  g.addColorStop(1, 'rgba(80,200,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-36, -36, 72, 72);
  ctx.strokeStyle = 'rgba(160,240,255,0.45)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 3; k += 1) {
    ctx.beginPath();
    ctx.moveTo(0, 6);
    for (let s = 0; s < 6; s += 1) ctx.lineTo(Math.sin(t * 3 + s + k * 2) * 6 - c.vx * 0.06 * s, 6 + s * 7);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(10,40,60,0.8)';
  ctx.beginPath();
  ctx.arc(-4, -2, 2, 0, Math.PI * 2);
  ctx.arc(4, -2, 2, 0, Math.PI * 2);
  ctx.fill();
}

export function drawStalker(ctx, c, dark, t) {
  ctx.scale(c.facing, 1);
  const body = mix(mix('#1d2a22', '#ffffff', Math.min(1, c.hurtFlash * 1.5)), '#020304', dark * 0.3 * (1 - c.hurtFlash));
  const reach = ['RAKE', 'STRIKE'].includes(c.state) ? 1 : 0;
  const sway = Math.sin(t * 1.3 + c.phase) * 4;
  // A moonlit rim so the tall dark shape reads against the night sky.
  ctx.fillStyle = `rgba(170,190,235,${0.18 + dark * 0.25})`;
  ctx.beginPath();
  ctx.moveTo(-15 + sway, -58);
  ctx.lineTo(15 + sway, -58);
  ctx.lineTo(11 + sway, -130);
  ctx.lineTo(-11 + sway, -130);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(sway, -140, 14, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = body;
  ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(-4 + sway / 2, -62);
  ctx.moveTo(8, 0);
  ctx.lineTo(4 + sway / 2, -62);
  ctx.stroke();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-12 + sway, -60);
  ctx.lineTo(12 + sway, -60);
  ctx.lineTo(8 + sway, -128);
  ctx.lineTo(-8 + sway, -128);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(6 + sway, -118);
  if (reach) ctx.quadraticCurveTo(40, -150 + Math.sin(t * 10) * 10, 58, -96);
  else ctx.quadraticCurveTo(24, -100, 20, -60);
  ctx.moveTo(-6 + sway, -118);
  ctx.quadraticCurveTo(-22, -96, -18, -58);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(sway, -140, 11, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  for (let k = -3; k <= 3; k += 1) {
    ctx.beginPath();
    ctx.moveTo(sway + k * 3, -150);
    ctx.lineTo(sway + k * 7, -176 - Math.abs(k) * -2);
    ctx.stroke();
  }
  const eye = ctx.createRadialGradient(sway + 5, -142, 0, sway + 5, -142, 13);
  eye.addColorStop(0, 'rgba(255,90,60,0.95)');
  eye.addColorStop(0.5, 'rgba(255,60,30,0.35)');
  eye.addColorStop(1, 'rgba(255,90,60,0)');
  ctx.fillStyle = eye;
  ctx.fillRect(sway - 9, -156, 28, 28);
  ctx.fillStyle = '#ffb090';
  ctx.fillRect(sway + 1, -143, 9, 2.5);
}

/** Particles: spawned from the run's fx events, then drifting and fading on their own. */
export function spawnFx(particles, run) {
  for (const e of run.fx) {
    const burst = (n, color, speed, life, size, up = 0) => {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * speed * Math.random(), vy: Math.sin(a) * speed * Math.random() - up, life, max: life, color, size: size * (0.6 + Math.random() * 0.8) });
      }
    };
    if (e.type === 'chips') burst(6, ITEMS[{ willow: 'wood', deadfall: 'wood', reeds: 'reed', peat: 'peat', rock: 'stone', bramble: 'berries', mushrooms: 'mushroom', claybank: 'clay', eels: 'eel' }[e.kind] ?? 'wood'].color, 160, 0.7, 4, 120);
    else if (e.type === 'hit') burst(e.big ? 16 : 10, '#fff4d0', 260, 0.35, 4);
    else if (e.type === 'blood') burst(14, '#c8332a', 200, 0.6, 4, 60);
    else if (e.type === 'flare') burst(26, '#ffb347', 240, 0.9, 3.5, 160);
    else if (e.type === 'build') burst(18, '#cbb68a', 150, 0.8, 6, 40);
    else if (e.type === 'pickup') burst(8, '#fff2b0', 60, 0.8, 3, 90);
    else if (e.type === 'fell') burst(24, '#3a3550', 180, 1, 7, 50);
    else if (e.type === 'swing' && e.torch) burst(12, '#ffc060', 180, 0.5, 3.5, 30);
  }
  run.fx.length = 0;
}

export function drawParticles(ctx, particles, dt) {
  for (const p of particles) {
    p.life -= dt;
    p.vy += (p.ember ? -40 : 420) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  for (let i = particles.length - 1; i >= 0; i -= 1) if (particles[i].life <= 0) particles.splice(i, 1);
}

/** Embers rising from every lit fire. */
export function emitEmbers(particles, run) {
  for (const s of run.structures) {
    if (!(s.id === 'campfire' || s.id === 'brazier') || !(s.fuel > 0)) continue;
    if (Math.random() < 0.35 + s.flare) {
      particles.push({ x: s.x + (Math.random() - 0.5) * 16, y: (s.id === 'brazier' ? -40 : -20) + run.fen.samples[Math.floor(s.x / run.fen.step)], vx: (Math.random() - 0.5) * 40, vy: -120 - Math.random() * 80, life: 1.2, max: 1.2, color: Math.random() < 0.5 ? '#ffb347' : '#ffe08a', size: 2.5, ember: true });
    }
  }
}

export { BESTIARY };
