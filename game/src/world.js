// Briarlight — the island: what grows on it, where the water is, and how a resource
// node gives up its yield. The world is generated once from a seed, then lives: trees
// fall and regrow at dawn, bushes refill, rocks stay mined.
import { NODE, WORLD } from './config.js';
import { makeRng } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_TUFT = 'tuft';

// Keep the middle of the island clear so the player spawns in a readable clearing.
const SPAWN_CLEAR_RADIUS = 170;
const POND = { x: 1850, y: 480, rx: 300, ry: 190 };

function farFromSpawn(x, y) {
  const dx = x - WORLD.width / 2;
  const dy = y - WORLD.height / 2;
  return dx * dx + dy * dy > SPAWN_CLEAR_RADIUS * SPAWN_CLEAR_RADIUS;
}

function insidePond(x, y) {
  const dx = (x - POND.x) / POND.rx;
  const dy = (y - POND.y) / POND.ry;
  return dx * dx + dy * dy < 1.15;
}

function scatter(rng, count, margin, place, minGap = 0) {
  const placedPoints = [];
  let placed = 0;
  let tries = 0;
  while (placed < count && tries < count * 30) {
    tries += 1;
    const x = rng.range(margin, WORLD.width - margin);
    const y = rng.range(margin, WORLD.height - margin);
    if (!farFromSpawn(x, y) || insidePond(x, y)) continue;
    // Keep nodes of one kind from stacking on each other: a forest, not a pile.
    if (minGap > 0 && placedPoints.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < minGap * minGap)) continue;
    placedPoints.push({ x, y });
    place(x, y);
    placed += 1;
  }
}

/** Grow the island from a seed: nodes, flowers, grass detail and the pond. */
export function generateWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    pond: POND,
    trees: [],
    rocks: [],
    bushes: [],
    tufts: [],
    flowers: [],
    grassBlades: [],
    // Ambient decoration the renderer draws under everything else.
    groundPatches: [],
  };

  // Soft patches of darker and lighter grass, so the ground is never flat colour.
  for (let i = 0; i < 90; i += 1) {
    world.groundPatches.push({
      x: rng.range(0, WORLD.width),
      y: rng.range(0, WORLD.height),
      r: rng.range(60, 190),
      shade: rng.pick(['#5d7a3f', '#6d8a46', '#54703a', '#75904c']),
    });
  }

  scatter(rng, 110, 70, (x, y) => {
    world.trees.push({ kind: KIND_TREE, x, y, hitsLeft: NODE.tree.hits, maxHits: NODE.tree.hits, sway: rng.range(0, Math.PI * 2), size: rng.range(0.85, 1.25) });
  }, 46);
  scatter(rng, 46, 70, (x, y) => {
    world.rocks.push({ kind: KIND_ROCK, x, y, hitsLeft: NODE.rock.hits, maxHits: NODE.rock.hits, size: rng.range(0.8, 1.3), rot: rng.range(0, Math.PI * 2) });
  }, 52);
  scatter(rng, 34, 70, (x, y) => {
    world.bushes.push({ kind: KIND_BUSH, x, y, hitsLeft: NODE.bush.hits, maxHits: NODE.bush.hits, berries: 3 });
  });
  scatter(rng, 60, 60, (x, y) => {
    world.tufts.push({ kind: KIND_TUFT, x, y, hitsLeft: NODE.tuft.hits, maxHits: NODE.tuft.hits });
  });
  scatter(rng, 130, 40, (x, y) => {
    world.flowers.push({ x, y, color: rng.pick(['#e8e4f2', '#f2d16b', '#e58aa5', '#c9a7e8']), phase: rng.range(0, Math.PI * 2) });
  });
  for (let i = 0; i < 420; i += 1) {
    world.grassBlades.push({
      x: rng.range(0, WORLD.width),
      y: rng.range(0, WORLD.height),
      lean: rng.range(-0.4, 0.4),
      len: rng.range(5, 11),
    });
  }
  return world;
}

/** All nodes in one list, in a stable order, for the gather and render passes. */
export function allNodes(world) {
  return [...world.trees, ...world.rocks, ...world.bushes, ...world.tufts];
}

/** The nearest living node to (x, y) inside `range`, or null. */
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestD = range * range;
  for (const node of allNodes(world)) {
    if (node.hitsLeft <= 0) continue;
    const dx = node.x - x;
    const dy = node.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/**
 * Strike a node once. Returns the yield ({wood: 1} etc.) and whether the node fell.
 * A felled tree or rock pays its bonus and stays a stump until dawn regrows it.
 */
export function strikeNode(node) {
  if (node.hitsLeft <= 0) return { yield: {}, felled: false };
  node.hitsLeft -= 1;
  const spec = NODE[node.kind];
  const yieldOut = { ...spec.perHit };
  let felled = false;
  if (node.hitsLeft <= 0) {
    felled = true;
    for (const [key, value] of Object.entries(spec.fellBonus)) {
      yieldOut[key] = (yieldOut[key] ?? 0) + value;
    }
    if (node.kind === KIND_BUSH) node.berries = 0;
  }
  return { yield: yieldOut, felled };
}

/** At dawn, fallen trees and picked bushes grow back; mined rocks do not. */
export function regrowAtDawn(world) {
  for (const tree of world.trees) {
    if (NODE.tree.regrowAtDawn) tree.hitsLeft = tree.maxHits;
  }
  for (const bush of world.bushes) {
    if (NODE.bush.regrowAtDawn) {
      bush.hitsLeft = bush.maxHits;
      bush.berries = 3;
    }
  }
  for (const tuft of world.tufts) {
    if (NODE.tuft.regrowAtDawn) tuft.hitsLeft = tuft.maxHits;
  }
}

/** True when (x, y) is in the pond: nothing gathers or builds there. */
export function inPond(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}
