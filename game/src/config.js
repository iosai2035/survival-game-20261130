// Briarlight — tuning constants. One place holds every number the game balances on,
// so a balance change never means hunting through the systems that use the number.
export const GAME_TITLE = 'Briarlight';
export const GAME_SUBTITLE = 'a forager\'s first three nights';

// The island the game plays on, in world pixels.
export const WORLD = {
  width: 2600,
  height: 2000,
  // A day is 150 real seconds: long enough to gather and build, short enough that
  // night always feels near. Dawn 0.00-0.08, day 0.08-0.55, dusk 0.55-0.65,
  // night 0.65-0.95, last light 0.95-1.00.
  dayLengthSeconds: 150,
  // A new run starts just after dawn, in good light, with the whole day ahead.
  dayStartTime: 0.06,
  dawnEnd: 0.08,
  dayEnd: 0.55,
  duskEnd: 0.65,
  nightEnd: 0.95,
};

// Fixed-step simulation: the world advances in 1/60 s steps no matter the display.
export const STEP = 1 / 60;
export const MAX_FRAME_STEPS = 5;

export const PLAYER = {
  radius: 16,
  walkSpeed: 195,
  // A short dash on Space: a little burst of speed and a brief moment the wolves
  // cannot touch the player, on a cooldown so it is spent, not spammed.
  dodgeSpeed: 430,
  dodgeTime: 0.22,
  dodgeCooldown: 1.4,
  gatherRange: 78,
  attackRange: 72,
  attackCooldown: 0.38,
  // Fists are slow and weak; the stone axe (see crafting.js) doubles the yield.
  gatherHitsPerSecond: 2.2,
  fistDamage: 1,
  axeDamage: 2,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  // Hunger drains a full bar in about four minutes of play.
  hungerDrainPerSecond: 0.42,
  // An empty belly costs health; a full belly slowly heals it.
  starveDamagePerSecond: 2.0,
  wellFedHealPerSecond: 0.8,
  // Cold bites only at night and only away from a fire.
  warmthDrainPerSecondNight: 3.2,
  warmthGainPerSecondNearFire: 14,
  freezeDamagePerSecond: 1.5,
};

// How far a campfire's light and warmth reach, and how far a wolf keeps from it.
export const FIRE = {
  lightRadius: 270,
  warmthRadius: 190,
  wolfRepelRadius: 230,
  cookRadius: 150,
  cookSecondsPerMeat: 3,
};

export const TORCH = { lightRadius: 170 };

// Resource nodes: what each hit gives, how many hits it takes, what it drops when felled.
export const NODE = {
  tree: { hits: 3, perHit: { wood: 1 }, fellBonus: { wood: 2 }, regrowAtDawn: true },
  rock: { hits: 4, perHit: { stone: 1 }, fellBonus: { stone: 2 }, regrowAtDawn: false },
  bush: { hits: 1, perHit: { berries: 3 }, fellBonus: {}, regrowAtDawn: true },
  tuft: { hits: 1, perHit: { fiber: 2 }, fellBonus: {}, regrowAtDawn: true },
};

// What a rabbit is worth, and how a wolf fights.
export const CREATURE = {
  rabbit: { radius: 10, speed: 150, health: 2, meat: 2, fleeRadius: 130 },
  deer: { radius: 16, speed: 170, health: 99, fleeRadius: 170 },
  wolf: { radius: 15, speed: 168, health: 3, damage: 12, attackCooldown: 1.0, spawnPerNight: 2 },
};

// Eating: raw meat is a bad idea on an empty stomach, cooked meat is the good meal.
export const FOOD = {
  berries: { hunger: 25, health: 0 },
  rawMeat: { hunger: 12, health: -6 },
  cookedMeat: { hunger: 45, health: 6 },
};

// The camera never shows past the island's edge.
export const CAMERA = { lookAhead: 26 };

// Colours for the HUD bars, kept here so the HUD and the world agree on the palette.
export const PALETTE = {
  health: '#e4574a',
  hunger: '#e8a33d',
  warmth: '#5fb4d9',
  wood: '#8a5a2b',
  stone: '#9aa0a8',
  fiber: '#7fae5a',
  berry: '#c94f6d',
  meat: '#d97b6c',
};
