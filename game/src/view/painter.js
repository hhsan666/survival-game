// The fen's palette and brushwork: sky colours through the day, panel styles, and the item icons.

export const INK = {
  parchment: '#efe2c4',
  parchmentDark: '#d9c59b',
  ink: '#2a1d14',
  wood: '#5a3a22',
  woodLight: '#8a5b34',
  ember: '#ff9a3c',
  ember2: '#ffd27a',
  blood: '#d8433a',
  hunger: '#e0a23a',
  warmth: '#ff7a3a',
  cold: '#7fb3e0',
  stamina: '#8fc96a',
  night: '#0b1024',
  moss: '#7fae6a',
  wisp: '#9ff3ff',
};

export const SERIF = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

export function font(size, weight = 'bold') {
  return `${weight} ${size}px ${SERIF}`;
}

export function mix(a, b, t) {
  const pa = parse(a);
  const pb = parse(b);
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(pa[0] + (pb[0] - pa[0]) * k)},${Math.round(pa[1] + (pb[1] - pa[1]) * k)},${Math.round(pa[2] + (pb[2] - pa[2]) * k)})`;
}

export function alpha(color, a) {
  const p = parse(color);
  return `rgba(${p[0]},${p[1]},${p[2]},${a})`;
}

function parse(c) {
  if (c.startsWith('#')) {
    const n = c.length === 4 ? c.slice(1).split('').map((h) => h + h).join('') : c.slice(1);
    return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
  }
  const m = c.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0'];
  return [Number(m[0]), Number(m[1]), Number(m[2])];
}

/** Sky colours (top, middle, horizon) for a time of day, as keyframes through dawn, noon, dusk and night. */
const SKY_KEYS = [
  [0.0, ['#3b3a6e', '#b07a9a', '#f3b58a']],
  [0.06, ['#5d86b8', '#a8c4d8', '#f0d9b0']],
  [0.3, ['#4f8cc9', '#9cc7e3', '#dfeedf']],
  [0.5, ['#5b84b8', '#a9bfd0', '#f2d7a6']],
  [0.58, ['#3a2f6b', '#b0507a', '#ff9a52']],
  [0.66, ['#1d1840', '#5b2d5e', '#d0644a']],
  [0.72, ['#0b1024', '#15203f', '#2c3358']],
  [0.9, ['#070b1c', '#101a36', '#1f2a4e']],
  [0.96, ['#232651', '#5a4a78', '#b07a8a']],
  [1.0, ['#3b3a6e', '#b07a9a', '#f3b58a']],
];

export function skyColors(frac, weather) {
  let i = 1;
  while (i < SKY_KEYS.length - 1 && SKY_KEYS[i][0] < frac) i += 1;
  const [f0, c0] = SKY_KEYS[i - 1];
  const [f1, c1] = SKY_KEYS[i];
  const t = (frac - f0) / Math.max(0.0001, f1 - f0);
  let cols = c0.map((c, k) => mix(c, c1[k], t));
  if (weather === 'drizzle') cols = cols.map((c) => mix(c, '#5c6470', 0.45));
  if (weather === 'fog') cols = cols.map((c) => mix(c, '#9aa3a8', 0.35));
  if (weather === 'frost') cols = cols.map((c) => mix(c, '#c9dcef', 0.2));
  return cols;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A parchment card with a stitched wooden rim: the HUD's one panel style. */
export function panel(ctx, x, y, w, h, opts = {}) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = opts.dark ? 'rgba(28,20,16,0.88)' : opts.fill ?? INK.parchment;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = opts.rim ?? INK.wood;
  ctx.stroke();
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 5);
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = opts.dark ? 'rgba(239,226,196,0.25)' : 'rgba(90,58,34,0.45)';
  ctx.stroke();
  ctx.restore();
}

export function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.font = font(size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function outlinedText(ctx, str, x, y, size, color, outline = '#140c08', align = 'center', width = 5) {
  ctx.font = font(size);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = outline;
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

/** Draw a small icon for an item id, centred at (x, y), about `s` pixels across. */
export function drawIcon(ctx, id, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  const k = s / 32;
  ctx.scale(k, k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const f = (c) => { ctx.fillStyle = c; ctx.fill(); };
  const st = (c, w = 2) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); };
  ctx.beginPath();
  switch (id) {
    case 'wood':
      ctx.save(); ctx.rotate(-0.4); roundRect(ctx, -13, -5, 26, 10, 4); f('#a8743f'); st('#5a3a22'); ctx.beginPath(); ctx.arc(10, 0, 3, 0, 6.3); f('#d9a86a'); ctx.restore();
      ctx.save(); ctx.rotate(0.3); ctx.translate(0, 7); roundRect(ctx, -12, -4, 24, 8, 4); f('#8f6133'); st('#5a3a22'); ctx.restore();
      break;
    case 'reed':
      for (let i = -2; i <= 2; i += 1) { ctx.beginPath(); ctx.moveTo(i * 3, 13); ctx.quadraticCurveTo(i * 4, 0, i * 5 + 2, -13); st('#d8c06a', 2.5); }
      ctx.beginPath(); ctx.moveTo(-8, 3); ctx.lineTo(8, 3); st('#7a5a2a', 3);
      break;
    case 'peat':
      roundRect(ctx, -12, -8, 24, 16, 3); f('#6b4a33'); st('#3a281c');
      ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(6, -3); ctx.moveTo(-5, 3); ctx.lineTo(9, 2); st('#8a6447', 1.5);
      break;
    case 'stone':
      ctx.moveTo(-12, 8); ctx.lineTo(-9, -6); ctx.lineTo(2, -11); ctx.lineTo(12, -2); ctx.lineTo(9, 9); ctx.closePath(); f('#9aa0a6'); st('#4d5258');
      ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(2, -7); st('#d8dde2', 2);
      break;
    case 'flint':
      ctx.moveTo(-10, 10); ctx.lineTo(-4, -12); ctx.lineTo(10, -4); ctx.lineTo(4, 11); ctx.closePath(); f('#56606e'); st('#262c34');
      ctx.beginPath(); ctx.moveTo(-2, -6); ctx.lineTo(5, -2); st('#b9c6d6', 1.5);
      break;
    case 'resin':
      ctx.moveTo(0, -12); ctx.quadraticCurveTo(11, 4, 0, 12); ctx.quadraticCurveTo(-11, 4, 0, -12); f('#e0a23a'); st('#8a5a1a');
      ctx.beginPath(); ctx.arc(-3, 2, 3, 0, 6.3); f('#ffe0a0');
      break;
    case 'berries':
      for (const [bx, by] of [[-6, 2], [5, 3], [0, -5], [-1, 8], [7, -5]]) { ctx.beginPath(); ctx.arc(bx, by, 5.5, 0, 6.3); f('#8c2f5a'); st('#4a1530', 1.5); ctx.beginPath(); ctx.arc(bx - 2, by - 2, 1.5, 0, 6.3); f('#ffb0d0'); }
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(4, -15); st('#4f7a3a', 2);
      break;
    case 'eel':
    case 'driedEel':
      ctx.moveTo(-14, 4); ctx.bezierCurveTo(-6, -10, 4, 12, 14, -4); st(id === 'eel' ? '#5b7c72' : '#8a5a3c', 7);
      ctx.beginPath(); ctx.arc(12, -3, 1.6, 0, 6.3); f('#111');
      break;
    case 'mushroom':
      ctx.moveTo(-12, 0); ctx.quadraticCurveTo(0, -16, 12, 0); ctx.closePath(); f('#c9b48e'); st('#6a5434');
      roundRect(ctx, -3, 0, 6, 11, 2); f('#efe2c4'); st('#6a5434', 1.5);
      ctx.beginPath(); ctx.arc(-4, -5, 1.8, 0, 6.3); ctx.arc(4, -6, 1.5, 0, 6.3); f('#fff4dc');
      break;
    case 'hide':
      ctx.moveTo(-12, -9); ctx.lineTo(12, -9); ctx.lineTo(9, 10); ctx.lineTo(0, 6); ctx.lineTo(-9, 10); ctx.closePath(); f('#4b4552'); st('#221e28');
      ctx.beginPath(); ctx.moveTo(-6, -3); ctx.lineTo(6, -3); st('#6d6578', 1.5);
      break;
    case 'bone':
      ctx.moveTo(-9, 7); ctx.lineTo(9, -7); st('#e8e2d0', 5);
      for (const [bx, by] of [[-11, 6], [-8, 10], [11, -6], [8, -10]]) { ctx.beginPath(); ctx.arc(bx, by, 3.5, 0, 6.3); f('#e8e2d0'); }
      break;
    case 'clay':
      ctx.ellipse(0, 3, 13, 8, 0, 0, 6.3); f('#b0765a'); st('#6a3e2a');
      ctx.beginPath(); ctx.arc(-4, 0, 2.5, 0, 6.3); f('#d49a7c');
      break;
    case 'axe':
      ctx.moveTo(-9, 12); ctx.lineTo(7, -9); st('#8a5b34', 4);
      ctx.beginPath(); ctx.moveTo(2, -13); ctx.lineTo(14, -9); ctx.lineTo(10, 1); ctx.lineTo(2, -4); ctx.closePath(); f('#c7c2b8'); st('#55504a', 1.5);
      break;
    case 'spear':
      ctx.moveTo(-12, 12); ctx.lineTo(9, -9); st('#8a5b34', 3);
      ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(14, -14); ctx.lineTo(11, -5); ctx.closePath(); f('#56606e'); st('#262c34', 1.2);
      break;
    case 'torch':
      ctx.moveTo(-6, 13); ctx.lineTo(4, -4); st('#6a4426', 4);
      ctx.beginPath(); ctx.moveTo(4, -15); ctx.quadraticCurveTo(12, -6, 5, -2); ctx.quadraticCurveTo(-3, -6, 4, -15); f('#ffb347');
      ctx.beginPath(); ctx.arc(5, -6, 2.5, 0, 6.3); f('#fff2c0');
      break;
    case 'rope':
      for (let i = 0; i < 3; i += 1) { ctx.beginPath(); ctx.ellipse(0, -6 + i * 6, 11, 4, 0, 0, 6.3); st('#c9ab5b', 2.5); }
      break;
    case 'poultice':
      roundRect(ctx, -11, -8, 22, 16, 5); f('#7fae6a'); st('#3d5a2e');
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.moveTo(0, -5); ctx.lineTo(0, 5); st('#efe2c4', 2.5);
      break;
    case 'roastEel':
      ctx.moveTo(-14, 4); ctx.bezierCurveTo(-6, -10, 4, 12, 14, -4); st('#c9773d', 7);
      ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(14, 10); st('#6a4426', 2);
      break;
    case 'berryCake':
      ctx.ellipse(0, 4, 13, 7, 0, 0, 6.3); f('#b0466f'); st('#5a1a34');
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 6, 0, 0, 6.3); f('#e0b080'); st('#7a4a2a', 1.2);
      ctx.beginPath(); ctx.arc(-4, -1, 2.5, 0, 6.3); ctx.arc(4, 0, 2.5, 0, 6.3); f('#8c2f5a');
      break;
    case 'stew':
      ctx.moveTo(-13, -2); ctx.quadraticCurveTo(0, 18, 13, -2); ctx.closePath(); f('#5a3a22'); st('#2a1d14');
      ctx.beginPath(); ctx.ellipse(0, -2, 12, 4, 0, 0, 6.3); f('#a8653a');
      ctx.beginPath(); ctx.moveTo(-4, -9); ctx.quadraticCurveTo(-1, -13, -4, -16); st('rgba(255,255,255,0.6)', 1.5);
      break;
    case 'cloak':
      ctx.moveTo(-6, -12); ctx.lineTo(6, -12); ctx.lineTo(13, 12); ctx.lineTo(-13, 12); ctx.closePath(); f('#5d4b5e'); st('#2c2230');
      ctx.beginPath(); ctx.arc(0, -10, 3, 0, 6.3); f('#d9a86a');
      break;
    default:
      drawStructureIcon(ctx, id, f, st);
  }
  ctx.restore();
}

function drawStructureIcon(ctx, id, f, st) {
  switch (id) {
    case 'campfire':
      ctx.moveTo(-12, 10); ctx.lineTo(12, 4); ctx.moveTo(-12, 4); ctx.lineTo(12, 10); st('#6a4426', 4);
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.quadraticCurveTo(12, 2, 0, 6); ctx.quadraticCurveTo(-12, 2, 0, -14); f('#ff8a3a');
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(6, 2, 0, 5); ctx.quadraticCurveTo(-6, 2, 0, -6); f('#ffe08a');
      break;
    case 'brazier':
      ctx.moveTo(-12, -2); ctx.lineTo(12, -2); ctx.lineTo(7, 8); ctx.lineTo(-7, 8); ctx.closePath(); f('#7d8088'); st('#3a3c42');
      ctx.beginPath(); ctx.moveTo(-5, 8); ctx.lineTo(-8, 14); ctx.moveTo(5, 8); ctx.lineTo(8, 14); st('#3a3c42', 2);
      ctx.beginPath(); ctx.moveTo(0, -15); ctx.quadraticCurveTo(9, -6, 0, -2); ctx.quadraticCurveTo(-9, -6, 0, -15); f('#ff9f4a');
      break;
    case 'palisade':
      for (let i = -2; i <= 2; i += 1) { ctx.beginPath(); ctx.moveTo(i * 5, 13); ctx.lineTo(i * 5, -9); ctx.lineTo(i * 5 + 2, -13); st('#b8955a', 4); }
      ctx.beginPath(); ctx.moveTo(-13, -2); ctx.lineTo(13, -2); ctx.moveTo(-13, 6); ctx.lineTo(13, 6); st('#6a4426', 2);
      break;
    case 'stakes':
      for (let i = -1; i <= 1; i += 1) { ctx.beginPath(); ctx.moveTo(i * 8 - 4, 13); ctx.lineTo(i * 8 + 5, -13); st('#9b7347', 4); }
      ctx.beginPath(); ctx.moveTo(-13, 8); ctx.lineTo(13, 8); st('#5a3a22', 3);
      break;
    case 'snare':
      ctx.moveTo(-10, 13); ctx.lineTo(-10, -8); st('#8a5b34', 3);
      ctx.beginPath(); ctx.ellipse(3, 6, 9, 5, 0, 0, 6.3); st('#c9ab5b', 2);
      ctx.beginPath(); ctx.moveTo(-10, -8); ctx.quadraticCurveTo(0, -10, 3, 1); st('#c9ab5b', 1.5);
      break;
    case 'rack':
      ctx.moveTo(-12, 13); ctx.lineTo(-6, -12); ctx.lineTo(0, 13); ctx.moveTo(12, 13); ctx.lineTo(6, -12); ctx.lineTo(0, 13); ctx.moveTo(-9, -6); ctx.lineTo(9, -6); st('#a0784b', 2.5);
      for (const ex of [-5, 0, 5]) { ctx.beginPath(); ctx.moveTo(ex, -6); ctx.quadraticCurveTo(ex + 2, 0, ex, 6); st('#8a5a3c', 3); }
      break;
    case 'lantern':
      ctx.moveTo(-6, 14); ctx.lineTo(-6, -12); ctx.lineTo(6, -12); st('#6a4426', 3);
      roundRect(ctx, 2, -10, 9, 12, 2); f('#ffd27a'); st('#6a4426', 1.5);
      break;
    case 'hut':
      ctx.moveTo(-14, 12); ctx.quadraticCurveTo(-13, -14, 0, -15); ctx.quadraticCurveTo(13, -14, 14, 12); ctx.closePath(); f('#c4a35e'); st('#6a4a24');
      roundRect(ctx, -4, 2, 8, 10, 3); f('#3a2412');
      break;
    default:
      ctx.arc(0, 0, 8, 0, 6.3); f('#888');
  }
}
