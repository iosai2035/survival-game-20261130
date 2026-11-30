// Briarlight — the forager: movement, the dodge, gathering and the axe, and the
// meters that make every decision cost something. The player owns no rendering here;
// render.js draws what this file decides.
import { FIRE, FOOD, PLAYER, WORLD } from './config.js';
import { nearestNode, strikeNode } from './world.js';

// The six things the hotbar counts. Keys 1-6 select one; 4-6 eat what they hold.
export const INVENTORY_SLOTS = ['wood', 'stone', 'fiber', 'berries', 'rawMeat', 'cookedMeat'];
export const SLOT_LABELS = {
  wood: 'Wood',
  stone: 'Stone',
  fiber: 'Fiber',
  berries: 'Berries',
  rawMeat: 'Raw meat',
  cookedMeat: 'Cooked meat',
};

/** A fresh forager in the middle of the island, pockets empty, belly full. */
export function createPlayer() {
  return {
    x: WORLD.width / 2,
    y: WORLD.height / 2 + 60,
    vx: 0,
    vy: 0,
    // Facing: the direction the last move or the mouse pointed.
    faceX: 0,
    faceY: 1,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth,
    inventory: { wood: 0, stone: 0, fiber: 0, berries: 0, rawMeat: 0, cookedMeat: 0 },
    selectedSlot: 0,
    hasAxe: false,
    hasTorch: false,
    // Timers the loop ticks down.
    gatherProgress: 0,
    gatherTarget: null,
    attackCooldown: 0,
    hurtCooldown: 0,
    dodgeTime: 0,
    dodgeCooldown: 0,
    // A short trail of what just happened, for the floating "+1 Wood" text.
    pickups: [],
  };
}

export function addToInventory(player, yieldOut) {
  for (const [key, value] of Object.entries(yieldOut)) {
    player.inventory[key] = (player.inventory[key] ?? 0) + value;
    player.pickups.push({ kind: key, amount: value, age: 0 });
  }
}

/** Eat from a hotbar slot: berries and cooked meat heal, raw meat is a gamble. */
export function eatSlot(player, slot) {
  const key = INVENTORY_SLOTS[slot];
  const food = FOOD[key];
  if (!food || player.inventory[key] <= 0) return null;
  player.inventory[key] -= 1;
  player.hunger = Math.min(PLAYER.maxHunger, player.hunger + food.hunger);
  player.health = Math.max(0, Math.min(PLAYER.maxHealth, player.health + food.health));
  return { key, ...food };
}

/**
 * Move the player one fixed step. `move` is a unit-ish {x, y} from the keys or zero;
 * `aim` is the mouse direction in world space, used for facing and the dodge.
 * Returns the events the step caused, so main.js can play sounds and toasts.
 */
export function updatePlayer(player, move, aim, dt, world, structures) {
  const events = [];
  player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  player.hurtCooldown = Math.max(0, player.hurtCooldown - dt);
  player.dodgeCooldown = Math.max(0, player.dodgeCooldown - dt);

  // The dodge is a burst in the current move direction (or facing when standing still).
  if (player.dodgeTime > 0) {
    player.dodgeTime -= dt;
    player.x += player.vx * PLAYER.dodgeSpeed * dt;
    player.y += player.vy * PLAYER.dodgeSpeed * dt;
  } else {
    const speed = PLAYER.walkSpeed;
    player.vx = move.x;
    player.vy = move.y;
    player.x += move.x * speed * dt;
    player.y += move.y * speed * dt;
  }

  // Face the mouse when it aims somewhere, else face the walk direction.
  if (aim && (aim.x !== 0 || aim.y !== 0)) {
    const len = Math.hypot(aim.x, aim.y) || 1;
    player.faceX = aim.x / len;
    player.faceY = aim.y / len;
  } else if (move.x !== 0 || move.y !== 0) {
    const len = Math.hypot(move.x, move.y) || 1;
    player.faceX = move.x / len;
    player.faceY = move.y / len;
  }

  // Stay on the island and out of the pond.
  player.x = Math.max(24, Math.min(WORLD.width - 24, player.x));
  player.y = Math.max(24, Math.min(WORLD.height - 24, player.y));

  // Walls are solid: push the player out of any wall circle they touch.
  for (const wall of structures.walls) {
    const dx = player.x - wall.x;
    const dy = player.y - wall.y;
    const d = Math.hypot(dx, dy);
    const min = PLAYER.radius + wall.radius;
    if (d > 0 && d < min) {
      player.x = wall.x + (dx / d) * min;
      player.y = wall.y + (dy / d) * min;
    }
  }

  // Floating "+1 Wood" labels drift up and fade.
  for (const pickup of player.pickups) pickup.age += dt;
  player.pickups = player.pickups.filter((p) => p.age < 1.1);

  // The meters tick: hunger always, health when the belly or the cold says so.
  player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrainPerSecond * dt);
  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - PLAYER.starveDamagePerSecond * dt);
    if (Math.floor(player.health) % 10 === 0) events.push({ type: 'starving' });
  } else if (player.hunger > 60 && player.health < PLAYER.maxHealth) {
    player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.wellFedHealPerSecond * dt);
  }
  return events;
}

/** Spend a dodge charge: called by main.js when Space is pressed. */
export function tryDodge(player) {
  if (player.dodgeCooldown > 0 || player.dodgeTime > 0) return false;
  player.dodgeTime = PLAYER.dodgeTime;
  player.dodgeCooldown = PLAYER.dodgeCooldown;
  return true;
}

/**
 * Work the nearest node for one step while the gather key is held. Returns the events
 * (a chop, a yield, a tree felled) so the caller can answer with sound and text.
 */
export function gatherStep(player, dt, world) {
  const events = [];
  const target = nearestNode(world, player.x, player.y, PLAYER.gatherRange);
  player.gatherTarget = target;
  if (!target) {
    player.gatherProgress = 0;
    return events;
  }
  const rate = PLAYER.gatherHitsPerSecond * (player.hasAxe ? 1.8 : 1);
  player.gatherProgress += rate * dt;
  if (player.gatherProgress >= 1) {
    player.gatherProgress = 0;
    const { yield: got, felled } = strikeNode(target);
    addToInventory(player, got);
    events.push({ type: 'chop', node: target, felled, yield: got });
  }
  return events;
}

/** Hurt the player once, respecting the brief invulnerability after a hit. */
export function hurtPlayer(player, amount) {
  if (player.hurtCooldown > 0 || player.dodgeTime > 0) return false;
  player.health = Math.max(0, player.health - amount);
  player.hurtCooldown = 0.9;
  return true;
}
