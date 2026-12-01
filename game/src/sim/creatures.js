// The things that hunt the fen, each a small state machine: what it does in each state, and what makes it change.
import { NIGHT } from './config.js';
import { fireLightAt, lightSources, wallBetween, damageStructure } from './structures.js';
import { groundY, isWater } from './world.js';

/** The bestiary the journal shows: states in the order a creature usually moves through them. */
export const BESTIARY = {
  hound: {
    name: 'Gloamhound', hp: 34, walk: 78, run: 215, damage: 12, drops: { hide: 1, bone: 1 },
    states: ['PROWL', 'STALK', 'CHARGE', 'LUNGE', 'GNAW', 'FLEE'],
    note: 'Hunts in packs after dark. Alone it fears firelight; three or more charge through it.',
    weak: 'Torch swing sends it fleeing · stakes bleed it',
  },
  hog: {
    name: 'Bramblehog', hp: 64, walk: 40, run: 265, damage: 18, drops: { hide: 2, bone: 1 },
    states: ['GRAZE', 'ALERT', 'CHARGE', 'STUNNED', 'FLEE'],
    note: 'Roots in the Bramble Bank day and night. Charges in a straight line at anything close.',
    weak: 'Sidestep the charge · a wall stuns it',
  },
  wisp: {
    name: 'Mirewisp', hp: 1, walk: 46, run: 160, damage: 0, drops: {},
    states: ['DRIFT', 'LURE', 'DRAIN', 'SCATTER'],
    note: 'A cold light over the pools. Clings to the warm and drinks their warmth.',
    weak: 'Any lantern or torch scatters it',
  },
  stalker: {
    name: 'Reedstalker', hp: 120, walk: 46, run: 120, damage: 24, drops: { bone: 3 },
    states: ['STALK', 'RAKE', 'STRIKE', 'RECOIL', 'FADE'],
    note: 'Tall as the reeds, from the third night on. Tears down walls when the fire burns low.',
    weak: 'A flaring fire or torch drives it back',
  },
  leech: {
    name: 'Peat Leech', hp: 0, walk: 0, run: 0, damage: 2, drops: {},
    states: ['LURK', 'BITE'],
    note: 'Waits in every pool at night. Wading after dark costs blood and warmth.',
    weak: 'Stay out of the water after dusk',
  },
};

export function spawnCreature(run, kind, x) {
  const def = BESTIARY[kind];
  const c = {
    id: nextCreatureId++, kind, x, y: groundY(run.fen, x), vx: 0, hp: def.hp, maxHp: def.hp,
    state: kind === 'hog' ? 'GRAZE' : kind === 'wisp' ? 'DRIFT' : kind === 'stalker' ? 'STALK' : 'PROWL',
    timer: 0, cool: 0, facing: x < run.player.x ? 1 : -1, home: x, hurtFlash: 0, phase: run.rng.range(0, 6.28),
    lungeDir: 0, gone: false, anim: 0,
  };
  run.creatures.push(c);
  return c;
}

/** Advance every creature one step; hits on the player come back through run.hitPlayer. */
export function tickCreatures(run, dt) {
  const clock = run.clock;
  for (const c of run.creatures) {
    if (c.gone) continue;
    c.timer += dt;
    c.cool = Math.max(0, c.cool - dt);
    c.hurtFlash = Math.max(0, c.hurtFlash - dt * 1.6);
    c.anim += dt * (Math.abs(c.vx) / 60 + 1);
    if (c.kind === 'hound') tickHound(run, c, dt, clock);
    else if (c.kind === 'hog') tickHog(run, c, dt);
    else if (c.kind === 'wisp') tickWisp(run, c, dt, clock);
    else if (c.kind === 'stalker') tickStalker(run, c, dt, clock);
    if (c.kind !== 'wisp') c.y = groundY(run.fen, c.x);
    c.x = Math.max(-80, Math.min(run.fen.width + 80, c.x));
    if (c.x <= -60 || c.x >= run.fen.width + 60) {
      if (c.state === 'FLEE' || c.state === 'FADE') c.gone = true;
    }
  }
  run.creatures = run.creatures.filter((c) => !c.gone);
}

function tickHound(run, c, dt, clock) {
  const p = run.player;
  const def = BESTIARY.hound;
  const dx = p.x - c.x;
  const dist = Math.abs(dx);
  const sight = run.weatherNow === 'fog' ? 240 : 420;
  if (!clock.isNight && c.state !== 'FLEE') setState(c, 'FLEE');
  switch (c.state) {
    case 'PROWL': {
      const goal = p.x + Math.sin(c.phase + c.timer * 0.4) * 320;
      moveToward(c, goal, def.walk, dt);
      if (dist < sight && p.alive) setState(c, 'STALK');
      break;
    }
    case 'STALK': {
      // Pace at the edge of the light that covers the player, or close in the dark.
      let edge = 150;
      for (const l of lightSources(run)) if (Math.abs(l.x - p.x) < l.r) edge = Math.max(edge, l.r - Math.abs(l.x - p.x) + 26);
      const side = Math.sign(c.x - p.x) || 1;
      const goal = p.x + side * (edge + Math.sin(c.timer * 1.7 + c.phase) * 24);
      moveToward(c, goal, def.walk * 1.2, dt);
      c.facing = -side;
      const brave = packSize(run) >= NIGHT.houndBraveryPack + (run.mods.packPlus ?? 0);
      const lit = fireLightAt(run, p.x) > 0.05;
      if (c.timer > 2.2 + c.phase * 0.3 && c.cool <= 0 && (brave || !lit)) setState(c, 'CHARGE');
      break;
    }
    case 'CHARGE': {
      const wall = wallBetween(run, c.x, p.x);
      if (wall && Math.abs(wall.x - c.x) < 22) {
        setState(c, 'GNAW');
        c.target = wall;
        break;
      }
      moveToward(c, p.x, def.run, dt);
      if (dist < 50) {
        setState(c, 'LUNGE');
        c.lungeDir = Math.sign(dx) || c.facing;
      }
      if (c.timer > 4) setState(c, 'STALK');
      break;
    }
    case 'LUNGE': {
      c.vx = c.timer < 0.22 ? -c.lungeDir * 30 : c.lungeDir * 330;
      c.x += c.vx * dt;
      if (c.timer >= 0.22 && c.timer < 0.5 && Math.abs(p.x - c.x) < 30 && c.cool <= 0) {
        run.hitPlayer(def.damage, 'hound', c);
        c.cool = 1.4;
      }
      if (c.timer > 0.6) {
        setState(c, 'STALK');
        c.cool = Math.max(c.cool, 1.2);
      }
      break;
    }
    case 'GNAW': {
      const wall = c.target;
      c.vx = 0;
      if (!wall || wall.hp <= 0 || !run.structures.includes(wall)) {
        setState(c, 'CHARGE');
        break;
      }
      damageStructure(run, wall, 9 * dt, 'Gloamhounds');
      if (wall.id === 'stakes') hurtCreature(run, c, 8 * dt, null);
      break;
    }
    case 'FLEE': {
      const away = c.x < p.x ? -1 : 1;
      moveToward(c, c.x + away * 400, def.run, dt);
      if (clock.isNight && c.timer > 3.2 && c.hp > def.hp * 0.3) setState(c, 'PROWL');
      if (!clock.isNight && (c.x < 0 || c.x > run.fen.width)) c.gone = true;
      break;
    }
    case 'SNARED': {
      c.vx = 0;
      if (c.timer > 3) setState(c, 'STALK');
      break;
    }
    default:
      setState(c, 'PROWL');
  }
  if (c.hp < def.hp * 0.3 && c.state !== 'FLEE' && c.state !== 'SNARED') setState(c, 'FLEE');
  springSnare(run, c);
}

function tickHog(run, c, dt) {
  const p = run.player;
  const def = BESTIARY.hog;
  const dist = Math.abs(p.x - c.x);
  switch (c.state) {
    case 'GRAZE': {
      moveToward(c, c.home + Math.sin(c.timer * 0.3 + c.phase) * 90, def.walk, dt);
      if (dist < 170 && p.alive && c.cool <= 0) setState(c, 'ALERT');
      break;
    }
    case 'ALERT': {
      c.vx = 0;
      c.facing = Math.sign(p.x - c.x) || c.facing;
      if (c.timer > 0.9) {
        setState(c, 'CHARGE');
        c.lungeDir = c.facing;
      }
      break;
    }
    case 'CHARGE': {
      c.vx = c.lungeDir * def.run;
      const wall = wallBetween(run, c.x, c.x + c.vx * dt * 4);
      if (wall) {
        damageStructure(run, wall, 34, 'a Bramblehog');
        if (wall.id === 'stakes') hurtCreature(run, c, 16, null);
        setState(c, 'STUNNED');
        break;
      }
      c.x += c.vx * dt;
      if (Math.abs(p.x - c.x) < 34 && c.cool <= 0) {
        run.hitPlayer(def.damage, 'hog', c);
        c.cool = 2.5;
      }
      if (c.timer > 1.5 || isWater(run.fen, c.x)) {
        setState(c, 'GRAZE');
        c.cool = 2.5;
      }
      break;
    }
    case 'STUNNED': {
      c.vx = 0;
      if (c.timer > 2.2) setState(c, 'GRAZE');
      break;
    }
    case 'FLEE': {
      moveToward(c, c.home + (c.x < p.x ? -500 : 500), def.run * 0.7, dt);
      if (c.timer > 4) setState(c, 'GRAZE');
      break;
    }
    case 'SNARED': {
      c.vx = 0;
      if (c.timer > 3) setState(c, 'GRAZE');
      break;
    }
    default:
      setState(c, 'GRAZE');
  }
  if (c.hp < def.hp * 0.25 && c.state !== 'FLEE' && c.state !== 'SNARED') setState(c, 'FLEE');
  springSnare(run, c);
}

function tickWisp(run, c, dt, clock) {
  const p = run.player;
  const def = BESTIARY.wisp;
  const dist = Math.hypot(p.x - c.x, (p.y - 40) - c.y);
  const baseY = groundY(run.fen, c.x) - 70 + Math.sin(c.timer * 2 + c.phase) * 14;
  const warded = lightSources(run).some((l) => (l.kind === 'lantern' || l.kind === 'brazier' || l.kind === 'torch') && Math.abs(l.x - c.x) < l.r * 0.9);
  if (!clock.isNight && c.state !== 'SCATTER') setState(c, 'SCATTER');
  switch (c.state) {
    case 'DRIFT':
      moveToward(c, c.home + Math.sin(c.timer * 0.5 + c.phase) * 140, def.walk, dt);
      c.y += (baseY - c.y) * Math.min(1, dt * 2);
      if (dist < 280 && !warded) setState(c, 'LURE');
      break;
    case 'LURE':
      moveToward(c, p.x, def.walk * 1.3, dt);
      c.y += ((p.y - 52) - c.y) * Math.min(1, dt * 1.5);
      if (dist < 64) setState(c, 'DRAIN');
      if (warded) setState(c, 'SCATTER');
      break;
    case 'DRAIN':
      c.x += (p.x - c.x) * Math.min(1, dt * 4);
      c.y += ((p.y - 48) - c.y) * Math.min(1, dt * 4);
      run.wispDrain += 7;
      if (warded) setState(c, 'SCATTER');
      break;
    case 'SCATTER': {
      const away = c.x < p.x ? -1 : 1;
      c.x += away * def.run * dt;
      c.y -= 30 * dt;
      if (!clock.isNight && c.timer > 1.5) c.gone = true;
      if (clock.isNight && c.timer > 2.6) {
        setState(c, 'DRIFT');
        c.home = c.x;
      }
      break;
    }
    default:
      setState(c, 'DRIFT');
  }
}

function tickStalker(run, c, dt, clock) {
  const p = run.player;
  const def = BESTIARY.stalker;
  const dist = Math.abs(p.x - c.x);
  if (!clock.isNight && c.state !== 'FADE') setState(c, 'FADE');
  switch (c.state) {
    case 'STALK': {
      const light = fireLightAt(run, c.x);
      const fireLow = run.structures.every((s) => !(s.id === 'campfire' || s.id === 'brazier') || s.fuel < 60);
      const wall = wallBetween(run, c.x, p.x);
      if (wall && Math.abs(wall.x - c.x) < 30) {
        setState(c, 'RAKE');
        c.target = wall;
        break;
      }
      if (light > 0.25 && !fireLow) {
        moveToward(c, c.x + (c.x < p.x ? -60 : 60), def.walk, dt);
      } else moveToward(c, p.x, def.walk, dt);
      if (dist < 76 && c.cool <= 0) setState(c, 'STRIKE');
      break;
    }
    case 'RAKE': {
      c.vx = 0;
      const wall = c.target;
      if (!wall || wall.hp <= 0 || !run.structures.includes(wall)) {
        setState(c, 'STALK');
        break;
      }
      damageStructure(run, wall, 16 * dt, 'the Reedstalker');
      if (wall.id === 'stakes') hurtCreature(run, c, 6 * dt, null);
      break;
    }
    case 'STRIKE': {
      c.vx = 0;
      c.facing = Math.sign(p.x - c.x) || c.facing;
      if (c.timer > 0.55 && c.cool <= 0) {
        if (Math.abs(p.x - c.x) < 92) run.hitPlayer(def.damage, 'stalker', c);
        c.cool = 2;
      }
      if (c.timer > 0.9) setState(c, 'STALK');
      break;
    }
    case 'RECOIL': {
      moveToward(c, c.x + (c.x < p.x ? -200 : 200), def.run, dt);
      if (c.timer > 2.2) setState(c, 'STALK');
      break;
    }
    case 'FADE':
      moveToward(c, c.x < run.fen.width / 2 ? -100 : run.fen.width + 100, def.run, dt);
      break;
    default:
      setState(c, 'STALK');
  }
}

/** A snare in the creature's path snaps shut: 20 damage and three seconds held. */
function springSnare(run, c) {
  if (c.state === 'SNARED' || c.state === 'FLEE') return;
  for (const s of run.structures) {
    if (s.id === 'snare' && s.armed && Math.abs(s.x - c.x) < 16) {
      s.armed = false;
      s.hp = 0;
      hurtCreature(run, c, 20, null);
      setState(c, 'SNARED');
      run.events.push({ t: run.time, kind: 'snare', text: `Snare caught a ${BESTIARY[c.kind].name}`, x: c.x });
      return;
    }
  }
}

/** Damage a creature; `byPlayer` (the swing's tool) can also scare it. Returns true when it falls. */
export function hurtCreature(run, c, amount, byPlayer) {
  if (c.kind === 'wisp') {
    setState(c, 'SCATTER');
    return false;
  }
  c.hp -= amount;
  c.hurtFlash = 1;
  if (byPlayer?.scare) {
    if (c.kind === 'hound') setState(c, 'FLEE');
    if (c.kind === 'stalker') setState(c, 'RECOIL');
  }
  if (c.hp <= 0) {
    c.gone = true;
    run.onCreatureFell(c);
    return true;
  }
  return false;
}

function setState(c, state, timer = 0) {
  if (c.state !== state) {
    c.state = state;
    c.timer = timer;
  }
}

function moveToward(c, target, speed, dt) {
  const dir = Math.sign(target - c.x);
  c.vx = dir * speed;
  if (dir !== 0) c.facing = dir;
  c.x += c.vx * dt;
}

/** A pack is brave when this many hounds are hunting the player at once. */
function packSize(run) {
  return run.creatures.filter((o) => o.kind === 'hound' && !o.gone && ['STALK', 'CHARGE', 'LUNGE', 'GNAW'].includes(o.state)).length;
}

let nextCreatureId = 1;
