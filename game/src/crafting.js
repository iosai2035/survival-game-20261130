// Briarlight — crafting and building: the recipes, what they cost, and the things
// they put into the world. Every recipe is a fixed cost table, and the first tool
// (the stone axe) is two stones and a stick: a minute's gathering, by design.
import { FIRE } from './config.js';

// cost: what the recipe spends. place: where it goes ('hand' = the player carries it,
// 'ground' = it stands in the world in front of the player). effect: what it says.
export const RECIPES = [
  {
    id: 'axe',
    name: 'Stone Axe',
    key: '1',
    cost: { stone: 2, wood: 1 },
    place: 'hand',
    effect: 'Chop and fight twice as fast',
    blurb: 'A sharp stone bound to a stick. The first tool, within a minute.',
  },
  {
    id: 'campfire',
    name: 'Campfire',
    key: '2',
    cost: { wood: 5, stone: 3 },
    place: 'ground',
    effect: 'Light, warmth, and it cooks raw meat',
    blurb: 'The heart of a camp. Wolves will not cross its light.',
  },
  {
    id: 'torch',
    name: 'Torch',
    key: '3',
    cost: { wood: 1, fiber: 1 },
    place: 'hand',
    effect: 'Carry light with you into the dark',
    blurb: 'A pitch-dipped brand. Night stops being blind.',
  },
  {
    id: 'wall',
    name: 'Wooden Wall',
    key: '4',
    cost: { wood: 4 },
    place: 'ground',
    effect: 'A stout log wall. Wolves cannot pass it',
    blurb: 'Build a ring of these and the night knocks politely.',
  },
];

/** What the world holds that crafting built: fires to warm by, walls to hide behind. */
export function createStructures() {
  return { fires: [], walls: [] };
}

export function canAfford(player, cost) {
  return Object.entries(cost).every(([key, value]) => (player.inventory[key] ?? 0) >= value);
}

/** The cost as a readable line: "5 Wood + 3 Stone". The craft menu shows this. */
export function costText(recipe) {
  const labels = { wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berries: 'Berries', rawMeat: 'Raw meat', cookedMeat: 'Cooked meat' };
  return Object.entries(recipe.cost).map(([k, v]) => `${v} ${labels[k]}`).join(' + ');
}

export function spendCost(player, cost) {
  for (const [key, value] of Object.entries(cost)) player.inventory[key] -= value;
}

/**
 * Craft a recipe. Hand items apply at once; ground items are placed a step in front
 * of the player, facing where they face. Returns the recipe and what happened, or null.
 */
export function craftRecipe(player, structures, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe || !canAfford(player, recipe.cost)) return null;
  spendCost(player, recipe.cost);
  if (recipe.id === 'axe') {
    player.hasAxe = true;
    return { recipe, placed: null };
  }
  if (recipe.id === 'torch') {
    player.hasTorch = true;
    return { recipe, placed: null };
  }
  const px = player.x + player.faceX * 52;
  const py = player.y + player.faceY * 52;
  if (recipe.id === 'campfire') {
    const fire = { x: px, y: py, radius: 26, fuel: 9999, kind: 'fire' };
    structures.fires.push(fire);
    return { recipe, placed: fire };
  }
  if (recipe.id === 'wall') {
    const wall = { x: px, y: py, radius: 24, kind: 'wall' };
    structures.walls.push(wall);
    return { recipe, placed: wall };
  }
  return { recipe, placed: null };
}

/** How many of the recipe the player can afford right now (0 or 1: recipes are single). */
export function recipeAffordability(player) {
  return RECIPES.map((recipe) => ({ id: recipe.id, affordable: canAfford(player, recipe.cost) }));
}

/**
 * A campfire cooks what the player carries: one raw meat becomes cooked meat every
 * few seconds while the player stands close. Returns how many finished this step.
 */
export function cookNearFire(player, structures, dt, state) {
  state.cookTimer = (state.cookTimer ?? 0) + dt;
  let cooked = 0;
  const near = structures.fires.some(
    (fire) => Math.hypot(fire.x - player.x, fire.y - player.y) < FIRE.cookRadius,
  );
  if (!near || player.inventory.rawMeat <= 0) {
    state.cookTimer = 0;
    return 0;
  }
  while (state.cookTimer >= FIRE.cookSecondsPerMeat && player.inventory.rawMeat > 0) {
    state.cookTimer -= FIRE.cookSecondsPerMeat;
    player.inventory.rawMeat -= 1;
    player.inventory.cookedMeat += 1;
    cooked += 1;
  }
  return cooked;
}
