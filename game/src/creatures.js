// Briarlight — the creatures: rabbits to hunt, deer that watch from the treeline,
// and the wolves that come out when the sun goes down. Each one is a small state
// machine: wander, flee, chase, circle a fire, attack.
import { CREATURE, FIRE, PLAYER, WORLD } from './config.js';
import { makeRng } from './random.js';

export const KIND_RABBIT = 'rabbit';
export const KIND_DEER = 'deer';
export const KIND_WOLF = 'wolf';

/** The creature lists a fresh world starts with: rabbits near the clearing, deer far off. */
export function createCreatures(seed) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const rabbits = [];
  const deer = [];
  for (let i = 0; i < 9; i += 1) {
    rabbits.push(spawnAnimal(rng, KIND_RABBIT, WORLD.width / 2, WORLD.height / 2, 700));
  }
  for (let i = 0; i < 4; i += 1) {
    deer.push(spawnAnimal(rng, KIND_DEER, WORLD.width / 2, WORLD.height / 2, 1100));
  }
  return { rabbits, deer, wolves: [], rng, wolfSpawnedTonight: 0, nightCount: 0 };
}

function spawnAnimal(rng, kind, cx, cy, spread) {
  const spec = CREATURE[kind];
  return {
    kind,
    x: Math.max(60, Math.min(WORLD.width - 60, cx + rng.range(-spread, spread))),
    y: Math.max(60, Math.min(WORLD.height - 60, cy + rng.range(-spread, spread))),
    vx: 0,
    vy: 0,
    health: spec.health,
    // A wander target the animal drifts toward, re-picked when it arrives.
    tx: 0,
    ty: 0,
    hasTarget: false,
    state: 'wander',
    // Hit flash and the pause after being struck.
    flash: 0,
    stagger: 0,
    hopPhase: rng.range(0, Math.PI * 2),
  };
}

/** A wolf slips in from the island's edge, at a random bearing from the player. */
export function spawnWolf(creatures, player) {
  const angle = creatures.rng.range(0, Math.PI * 2);
  const dist = 620;
  const wolf = {
    kind: KIND_WOLF,
    x: Math.max(40, Math.min(WORLD.width - 40, player.x + Math.cos(angle) * dist)),
    y: Math.max(40, Math.min(WORLD.height - 40, player.y + Math.sin(angle) * dist)),
    vx: 0,
    vy: 0,
    health: CREATURE.wolf.health,
    tx: 0,
    ty: 0,
    hasTarget: false,
    state: 'chase',
    flash: 0,
    stagger: 0,
    hopPhase: 0,
    attackCooldown: 0,
    growled: false,
  };
  creatures.wolves.push(wolf);
  return wolf;
}

/**
 * At dusk the pack grows: two wolves the first night, one more each night after,
 * never more than six at once. Returns the wolves that arrived.
 */
export function spawnNightWolves(creatures, player, day) {
  const want = Math.min(6, CREATURE.wolf.spawnPerNight + day - 1);
  const arrived = [];
  while (creatures.wolves.length < want) {
    arrived.push(spawnWolf(creatures, player));
  }
  return arrived;
}

function steerToward(animal, tx, ty, speed, dt) {
  const dx = tx - animal.x;
  const dy = ty - animal.y;
  const d = Math.hypot(dx, dy) || 1;
  animal.vx = (dx / d) * speed;
  animal.vy = (dy / d) * speed;
  animal.x += animal.vx * dt;
  animal.y += animal.vy * dt;
  return d;
}

function wander(animal, rng, speed, dt) {
  if (!animal.hasTarget || Math.hypot(animal.tx - animal.x, animal.ty - animal.y) < 24) {
    animal.tx = Math.max(50, Math.min(WORLD.width - 50, animal.x + rng.range(-260, 260)));
    animal.ty = Math.max(50, Math.min(WORLD.height - 50, animal.y + rng.range(-260, 260)));
    animal.hasTarget = true;
  }
  steerToward(animal, animal.tx, animal.ty, speed * 0.45, dt);
}

/** A rabbit or deer, updated one step: graze, flee what comes close, hop away. */
export function updatePrey(animal, player, rng, dt) {
  animal.flash = Math.max(0, animal.flash - dt);
  animal.stagger = Math.max(0, animal.stagger - dt);
  animal.hopPhase += dt * 6;
  const spec = CREATURE[animal.kind];
  const dx = animal.x - player.x;
  const dy = animal.y - player.y;
  const d = Math.hypot(dx, dy);
  if (animal.stagger > 0) return; // Struck: it stands still a beat before it bolts.
  if (d < spec.fleeRadius) {
    animal.state = 'flee';
    steerToward(animal, animal.x + dx, animal.y + dy, spec.speed, dt);
  } else {
    animal.state = 'wander';
    wander(animal, rng, spec.speed, dt);
  }
  animal.x = Math.max(30, Math.min(WORLD.width - 30, animal.x));
  animal.y = Math.max(30, Math.min(WORLD.height - 30, animal.y));
}

/**
 * A wolf, updated one step. It chases the player, but a campfire's light holds it at
 * the edge: it circles there, waiting for the fire to die or the player to step out.
 * Returns 'attack' when it lands a bite, 'growl' the first time it closes in.
 */
export function updateWolf(wolf, player, structures, dt) {
  wolf.flash = Math.max(0, wolf.flash - dt);
  wolf.stagger = Math.max(0, wolf.stagger - dt);
  wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);
  const events = [];
  if (wolf.stagger > 0) return events;

  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const d = Math.hypot(dx, dy) || 1;

  // A fire between the wolf and its meal: hold at the light's edge and circle.
  let repelled = false;
  for (const fire of structures.fires) {
    const fd = Math.hypot(fire.x - wolf.x, fire.y - wolf.y);
    if (fd < FIRE.wolfRepelRadius) {
      repelled = true;
      const tangent = Math.atan2(wolf.y - fire.y, wolf.x - fire.x) + Math.PI / 2;
      steerToward(wolf, wolf.x + Math.cos(tangent) * 40, wolf.y + Math.sin(tangent) * 40, CREATURE.wolf.speed * 0.7, dt);
    }
  }
  // A wooden wall is solid ground to a wolf: it cannot pass through one.
  for (const wall of structures.walls) {
    const wx = wolf.x - wall.x;
    const wy = wolf.y - wall.y;
    const wd = Math.hypot(wx, wy);
    const min = CREATURE.wolf.radius + wall.radius;
    if (wd > 0 && wd < min) {
      wolf.x = wall.x + (wx / wd) * min;
      wolf.y = wall.y + (wy / wd) * min;
    }
  }

  if (!repelled) {
    if (d < 260 && !wolf.growled) {
      wolf.growled = true;
      events.push({ type: 'growl', wolf });
    }
    steerToward(wolf, player.x, player.y, CREATURE.wolf.speed, dt);
    if (d < CREATURE.wolf.radius + PLAYER.radius + 4 && wolf.attackCooldown <= 0) {
      wolf.attackCooldown = CREATURE.wolf.attackCooldown;
      events.push({ type: 'attack', wolf });
    }
  }
  // Wolves swim badly: one that ends up in the pond is pushed back to the bank.
  const pondDx = (wolf.x - 1850) / 300;
  const pondDy = (wolf.y - 480) / 190;
  const pondD = pondDx * pondDx + pondDy * pondDy;
  if (pondD < 1 && pondD > 0.001) {
    const scale = 1.05 / Math.sqrt(pondD);
    wolf.x = 1850 + pondDx * 300 * scale;
    wolf.y = 480 + pondDy * 190 * scale;
  }
  wolf.x = Math.max(30, Math.min(WORLD.width - 30, wolf.x));
  wolf.y = Math.max(30, Math.min(WORLD.height - 30, wolf.y));
  return events;
}

/**
 * The player's swing: everything living inside the arc in front of the player takes
 * the blow. Returns what was hit, so the caller can answer with sound and text.
 */
export function playerAttack(player, creatures, structures) {
  const damage = player.hasAxe ? PLAYER.axeDamage : PLAYER.fistDamage;
  const hits = [];
  const reach = PLAYER.attackRange + 14;
  const arc = (list) => {
    for (const animal of list) {
      const dx = animal.x - player.x;
      const dy = animal.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > reach + (animal.kind === KIND_DEER ? 10 : 0)) continue;
      // Only what is roughly in front of the swing counts.
      const dot = (dx * player.faceX + dy * player.faceY) / (d || 1);
      if (dot < -0.2) continue;
      animal.health -= damage;
      animal.flash = 0.18;
      animal.stagger = 0.25;
      hits.push({ animal, damage, died: animal.health <= 0 });
    }
  };
  arc(creatures.rabbits);
  arc(creatures.wolves);
  arc(creatures.deer);
  creatures.rabbits = creatures.rabbits.filter((r) => r.health > 0);
  creatures.wolves = creatures.wolves.filter((w) => w.health > 0);
  return hits;
}
