// The fen's clock: dawn, day, dusk and night, the sun's light, and each day's weather.
import { DAY } from './config.js';

export const PHASES = ['dawn', 'day', 'dusk', 'night'];

/** Everything the rules and the HUD ask of the clock at game time `time` (seconds). */
export function clockOf(time) {
  const total = time / DAY.seconds;
  const day = Math.floor(total) + 1;
  const frac = total - Math.floor(total);
  let phase = 'day';
  if (frac < DAY.dawnEnd || frac >= DAY.nightEnd) phase = 'dawn';
  else if (frac >= DAY.nightStart) phase = 'night';
  else if (frac >= DAY.duskStart) phase = 'dusk';
  const isNight = phase === 'night';
  const toDusk = frac < DAY.duskStart ? (DAY.duskStart - frac) * DAY.seconds : 0;
  const toNight = frac < DAY.nightStart ? (DAY.nightStart - frac) * DAY.seconds : 0;
  const toDawn = frac >= DAY.nightStart && frac < DAY.nightEnd ? (DAY.nightEnd - frac) * DAY.seconds : 0;
  // The night that a time belongs to: night N runs from day N's nightStart to day N+1's dawn.
  const night = frac >= DAY.nightStart ? day : frac < DAY.dawnEnd ? day - 1 : 0;
  const minutes = Math.floor(((5 * 60) + frac * 24 * 60) % (24 * 60));
  const label = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return { day, frac, phase, isNight, night, toDusk, toNight, toDawn, label, sun: sunlight(frac) };
}

/** 0 at deep night, 1 at noon: drives warmth, sight ranges and the renderer's darkness. */
export function sunlight(frac) {
  const keys = [
    [0, 0.35], [DAY.dawnEnd, 0.8], [0.3, 1], [DAY.duskStart, 0.85],
    [DAY.nightStart, 0.25], [0.8, 0.05], [DAY.nightEnd, 0.12], [1, 0.35],
  ];
  for (let i = 1; i < keys.length; i += 1) {
    const [x1, y1] = keys[i];
    const [x0, y0] = keys[i - 1];
    if (frac <= x1) return y0 + (y1 - y0) * ((frac - x0) / (x1 - x0));
  }
  return 0.35;
}

/** Roll the weather for every day of a camp from its season's table. */
export function rollWeather(rng, table, days) {
  const out = [];
  for (let d = 0; d < days + 2; d += 1) {
    let roll = rng.next();
    let pick = 'clear';
    for (const [kind, p] of Object.entries(table)) {
      if (roll < p) {
        pick = kind;
        break;
      }
      roll -= p;
    }
    out.push(d === 0 ? 'clear' : pick);
  }
  return out;
}

export function weatherOn(run, day) {
  return run.weather[Math.min(run.weather.length - 1, Math.max(0, day - 1))];
}
