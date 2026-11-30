// Tuning for the fen. Every number a rule reads lives here, so balance stays in one place.

export const STEP = 1 / 60;

/** The canvas the game draws at (scaled to the window), and the HUD bands that frame the scene. */
export const VIEW = { width: 1024, height: 640, topBand: 42, bottomBand: 120 };

export const WORLD = {
  width: 4400,
  campX: 2200,
  waterLevel: 18,
  gravity: 1600,
  edgeMargin: 60,
};

/** One day is DAY.seconds of game time; the phases are fractions of it. */
export const DAY = {
  seconds: 240,
  dawnEnd: 0.06,
  duskStart: 0.55,
  nightStart: 0.67,
  nightEnd: 0.96,
  restSpeed: 6,
};

export const PLAYER = {
  walk: 128,
  run: 220,
  jump: 470,
  reach: 62,
  height: 66,
  maxHealth: 100,
  hurtInvuln: 0.7,
  inventorySlots: 10,
  stackLimit: 20,
};

/** Vitals are 0..100. Rates are per second of game time. */
export const VITALS = {
  hungerDrain: 0.2,
  hungerRunFactor: 1.7,
  starveDamage: 0.9,
  warmthDay: 0.25,
  warmthNight: -0.42,
  warmthRainFactor: 1.6,
  warmthWading: -2.4,
  warmthFire: 2.6,
  warmthHut: 1.1,
  freezeDamage: 0.75,
  staminaRun: 20,
  staminaRegen: 15,
  healthRegen: 0.3,
};

export const COMBAT = {
  swingTime: 0.34,
  swingStamina: 7,
  handDamage: 6,
  knockback: 260,
};

export const FIRE = {
  baseRadius: 120,
  fuelRadius: 0.42,
  maxFuel: 300,
  burnRate: 1,
  rainBurnFactor: 1.45,
};

export const NIGHT = {
  houndBraveryPack: 3,
  spawnLead: 0.08,
};
