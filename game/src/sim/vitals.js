// Tamsin's body: health, hunger, warmth and stamina, how fast each moves and what hurts.
import { VITALS } from './config.js';
import { ITEMS } from './items.js';

export function createVitals() {
  return { health: 100, hunger: 92, warmth: 85, stamina: 100, lastHurtBy: null, coldFor: 0, starvingFor: 0 };
}

/**
 * Per-second rates for the situation `ctx` ({running, night, sun, raining, frost, fireHeat, inHut, wading,
 * cloak, mods}). The rules and the HUD read the same numbers, so what the bars say is what happens.
 */
export function vitalRates(v, ctx) {
  const mods = ctx.mods ?? {};
  let hunger = -VITALS.hungerDrain * (ctx.running ? VITALS.hungerRunFactor : 1) * (mods.hungerFactor ?? 1);
  let warmth = ctx.night ? VITALS.warmthNight : VITALS.warmthDay * ctx.sun;
  if (!ctx.night && ctx.sun < 0.5) warmth = VITALS.warmthNight * 0.4;
  if (ctx.raining) warmth = Math.min(warmth, 0) * VITALS.warmthRainFactor - (ctx.night ? 0 : 0.15);
  if (ctx.frost) warmth -= 0.3;
  if (ctx.cloak) warmth = warmth < 0 ? warmth * 0.55 : warmth;
  if (ctx.wading) warmth += VITALS.warmthWading * (mods.wadeFactor ?? 1);
  if (ctx.fireHeat > 0) warmth += VITALS.warmthFire * ctx.fireHeat;
  if (ctx.inHut) warmth += VITALS.warmthHut;
  if (ctx.wispDrain) warmth -= ctx.wispDrain;
  let stamina = ctx.running ? -VITALS.staminaRun : VITALS.staminaRegen * (v.hunger < 20 ? 0.5 : 1);
  let health = 0;
  if (v.hunger <= 0) health -= VITALS.starveDamage;
  if (v.warmth <= 0) health -= VITALS.freezeDamage;
  if (v.hunger > 55 && v.warmth > 45 && health === 0) health = VITALS.healthRegen * (mods.regenFactor ?? 1);
  if (ctx.leech) health -= ctx.leech;
  return { hunger, warmth, stamina, health };
}

/** Advance the body by dt; returns the damage taken this step with its cause, or null. */
export function tickVitals(v, ctx, dt) {
  const r = vitalRates(v, ctx);
  v.hunger = clamp(v.hunger + r.hunger * dt);
  v.warmth = clamp(v.warmth + r.warmth * dt);
  v.stamina = clamp(v.stamina + r.stamina * dt);
  v.starvingFor = v.hunger <= 0 ? v.starvingFor + dt : 0;
  v.coldFor = v.warmth <= 0 ? v.coldFor + dt : 0;
  if (r.health < 0) {
    const cause = ctx.leech && v.hunger > 0 && v.warmth > 0 ? 'leech' : v.hunger <= 0 ? 'starve' : 'cold';
    hurt(v, -r.health * dt, cause);
    return cause;
  }
  v.health = clamp(v.health + r.health * dt);
  return null;
}

export function hurt(v, amount, cause) {
  v.health = clamp(v.health - amount);
  v.lastHurtBy = cause;
  return v.health <= 0;
}

/** Eat or use one item; returns a short line for the log, or null when it cannot be used. */
export function consume(v, id) {
  const item = ITEMS[id];
  if (!item) return null;
  if (item.food) {
    v.hunger = clamp(v.hunger + item.food);
    if (item.warmth) v.warmth = clamp(v.warmth + item.warmth);
    if (item.sour) hurt(v, item.sour, 'sour');
    return `${item.name} +${item.food} hunger${item.sour ? ` · −${item.sour} health (raw)` : ''}`;
  }
  if (item.heal) {
    v.health = clamp(v.health + item.heal);
    return `${item.name} +${item.heal} health`;
  }
  return null;
}

function clamp(x) {
  return Math.max(0, Math.min(100, x));
}
