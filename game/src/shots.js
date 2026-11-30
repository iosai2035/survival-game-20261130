// Briarlight — the staged scenes behind ?shot=day|night|craft|dawn. Each one sets the
// real game state to a fixed, seeded moment and freezes it: the frame a screenshot
// takes is what the game really looks like at that moment, and the same seed always
// gives the same frame. No clock runs, no unseeded roll is made.
import { spawnWolf } from './creatures.js';

export const SHOT_NAMES = ['day', 'night', 'craft', 'dawn'];

function placePlayerNearFire(game, fire) {
  game.player.x = fire.x + 120;
  game.player.y = fire.y + 40;
  game.player.faceX = -0.8;
  game.player.faceY = 0.4;
}

function giveStores(game) {
  game.player.inventory.wood = 14;
  game.player.inventory.stone = 9;
  game.player.inventory.fiber = 6;
  game.player.inventory.berries = 8;
  game.player.inventory.rawMeat = 3;
  game.player.inventory.cookedMeat = 2;
}

function buildCamp(game) {
  const fire = { x: game.player.x - 120, y: game.player.y - 40, radius: 26, fuel: 9999, kind: 'fire' };
  game.structures.fires.push(fire);
  return fire;
}

function ringOfWalls(game, cx, cy) {
  const spots = [
    [cx - 190, cy - 150], [cx - 60, cy - 190], [cx + 80, cy - 180],
    [cx + 200, cy - 120], [cx + 230, cy + 40], [cx + 150, cy + 170],
    [cx, cy + 190], [cx - 160, cy + 160],
  ];
  for (const [x, y] of spots) game.structures.walls.push({ x, y, radius: 24, kind: 'wall' });
}

/**
 * Stage the named scene on a fresh game and return the screen to draw. Unknown names
 * fall back to the day scene, so a bad query still shows the game.
 */
export function stageShot(name, game) {
  game.reset();
  game.screen = 'play';
  game.craftOpen = false;
  if (name === 'night') {
    game.day = 1;
    game.timeOfDay = 0.78;
    game.clock = 0;
    giveStores(game);
    const fire = buildCamp(game);
    placePlayerNearFire(game, fire);
    game.player.hasAxe = true;
    game.player.hasTorch = true;
    game.player.health = 82;
    game.player.hunger = 54;
    game.player.warmth = 88;
    game.objective = 'Hold the light — the wolves are circling';
    // Three wolves closing in from the dark, held at the fire's edge.
    const angles = [0.5, 2.2, 4.1];
    for (const angle of angles) {
      const wolf = spawnWolf(game.creatures, game.player);
      wolf.x = game.player.x + Math.cos(angle) * 300;
      wolf.y = game.player.y + Math.sin(angle) * 260;
      wolf.growled = true;
    }
    game.creatures.rabbits = game.creatures.rabbits.slice(0, 2);
    return;
  }
  if (name === 'craft') {
    game.day = 1;
    game.timeOfDay = 0.6;
    game.clock = 0;
    giveStores(game);
    const fire = buildCamp(game);
    placePlayerNearFire(game, fire);
    game.player.hasAxe = true;
    game.player.health = 94;
    game.player.hunger = 71;
    game.player.warmth = 96;
    game.objective = 'Raise a wall before the wolves come';
    game.craftOpen = true;
    // A wall already standing beside the fire, mid-build in spirit.
    game.structures.walls.push({ x: fire.x + 190, y: fire.y - 60, radius: 24, kind: 'wall' });
    game.structures.walls.push({ x: fire.x + 210, y: fire.y + 70, radius: 24, kind: 'wall' });
    // The craft menu covers the middle of the screen: shift the camera right, so the
    // player and the fire sit left of the menu, in the clear, instead of behind it.
    game.cameraShift = { x: 410, y: 0 };
    return;
  }
  if (name === 'dawn') {
    game.day = 2;
    game.timeOfDay = 0.03;
    game.clock = 0;
    giveStores(game);
    const fire = buildCamp(game);
    ringOfWalls(game, fire.x, fire.y);
    placePlayerNearFire(game, fire);
    game.player.hasAxe = true;
    game.player.hasTorch = true;
    game.player.health = 76;
    game.player.hunger = 48;
    game.player.warmth = 100;
    game.objective = 'Dawn of day 2 — you survived the night';
    game.toast = 'You survived the night';
    game.toastAge = 0.4;
    // A rabbit and a deer graze near the camp in the morning light.
    game.creatures.rabbits[0].x = fire.x + 260;
    game.creatures.rabbits[0].y = fire.y + 120;
    game.creatures.deer[0].x = fire.x - 320;
    game.creatures.deer[0].y = fire.y + 180;
    return;
  }
  // The day scene: the cover. Bright morning, the forager mid-chop at a tree,
  // a campfire already built beside them, stores in the hotbar, a rabbit nearby.
  game.day = 1;
  game.timeOfDay = 0.22;
  game.clock = 0;
  giveStores(game);
  game.player.hasAxe = true;
  game.player.health = 100;
  game.player.hunger = 86;
  game.player.warmth = 100;
  game.objective = 'Gather wood · Craft a campfire before night';
  // Stand the player at a living tree, mid-swing, so the chop reads in the frame —
  // then build the campfire beside them, so both read in the same frame.
  const tree = game.world.trees.find((t) => t.hitsLeft > 0 && Math.hypot(t.x - game.player.x, t.y - game.player.y) < 500);
  if (tree) {
    game.player.x = tree.x - 52;
    game.player.y = tree.y + 18;
    game.player.faceX = 1;
    game.player.faceY = 0;
    game.player.gatherTarget = tree;
    game.player.gatherProgress = 0.55;
    tree.hitsLeft = 2;
  }
  const fire = { x: game.player.x - 210, y: game.player.y - 90, radius: 26, fuel: 9999, kind: 'fire' };
  game.structures.fires.push(fire);
  game.creatures.rabbits[0].x = game.player.x + 190;
  game.creatures.rabbits[0].y = game.player.y - 90;
}
