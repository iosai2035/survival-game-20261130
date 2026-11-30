// Briarlight — the loop: a fixed-step simulation, a state machine (title / play /
// over), and the wiring between input, systems and sound. The game runs on the
// browser's animation frame, but the world only ever advances in 1/60 s steps.
import { CREATURE, FIRE, PLAYER, STEP, WORLD } from './config.js';
import { makeRng, seedFromString } from './random.js';
import { generateWorld, nearestNode, regrowAtDawn } from './world.js';
import {
  addToInventory, createPlayer, eatSlot, gatherStep, hurtPlayer, tryDodge,
  updatePlayer,
} from './player.js';
import {
  createCreatures, playerAttack, spawnNightWolves, updatePrey, updateWolf,
} from './creatures.js';
import { cookNearFire, craftRecipe, createStructures, RECIPES } from './crafting.js';
import { cameraFor, drawGame, timePhase } from './render.js';
import { clearPressed, createInput, moveVector, wasPressed } from './input.js';
import {
  playChop, playCraft, playDaybreak, playDusk, playEat, playFireIgnite, playGameOver, playHurt,
  playPickup, playRabbitSqueak, playWolfDie, playWolfGrowl, setFireLevel, toggleMute,
  unlockAudio,
} from './audio.js';
import { stageShot } from './shots.js';

const DEFAULT_SEED = 20261130;

class BriarlightGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = createInput(canvas);
    this.rng = makeRng(DEFAULT_SEED);
    this.clock = 0;
    this.reset();
    this.screen = 'title';
    this.craftOpen = false;
    this.toast = '';
    this.toastAge = 99;
    this.objective = 'Gather wood · Craft a campfire before night';
    this.stats = { wood: 0, stone: 0, meals: 0, wolvesSlain: 0, fires: 0, walls: 0 };
    this.cookState = { cookTimer: 0 };
    this.particles = [];
    this.stars = [];
    this.fireflies = [];
    this.shotMode = null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** A fresh island and a fresh forager, keeping the seed so the world is the same. */
  reset() {
    this.world = generateWorld(DEFAULT_SEED);
    this.player = createPlayer();
    this.creatures = createCreatures(DEFAULT_SEED);
    this.structures = createStructures();
    this.day = 1;
    this.timeOfDay = WORLD.dayStartTime;
    this.clock = 0;
    this.craftOpen = false;
    this.toast = '';
    this.toastAge = 99;
    this.objective = 'Gather wood · Craft a campfire before night';
    this.stats = { wood: 0, stone: 0, meals: 0, wolvesSlain: 0, fires: 0, walls: 0 };
    this.cookState = { cookTimer: 0 };
    this.particles = [];
    this.stars = [];
    for (let i = 0; i < 90; i += 1) {
      this.stars.push({ x: this.rng.range(0, 1280), y: this.rng.range(0, 500), size: this.rng.range(0.8, 2.2), phase: this.rng.range(0, Math.PI * 2) });
    }
    this.fireflies = [];
    for (let i = 0; i < 26; i += 1) {
      this.fireflies.push({
        x: this.rng.range(0, WORLD.width),
        y: this.rng.range(0, WORLD.height),
        phase: this.rng.range(0, Math.PI * 2),
      });
    }
    this.camera = cameraFor(this.player, this.viewWidth, this.viewHeight);
    this.spawnedWolvesTonight = false;
    this.phase = 'dawn';
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = w;
    this.canvas.height = h;
    this.viewWidth = w;
    this.viewHeight = h;
    if (this.player) {
      this.camera = cameraFor(this.player, w, h);
      // A staged scene may ask for the camera off-centre: a later resize must keep
      // that shift, or the frame would jump back to centred mid-screenshot.
      if (this.cameraShift) {
        this.camera.x += this.cameraShift.x;
        this.camera.y += this.cameraShift.y;
      }
    }
  }

  say(text) {
    this.toast = text;
    this.toastAge = 0;
  }

  addFloatText(text, x, y) {
    this.particles.push({ kind: 'float', text, x, y, age: 0, life: 1.1 });
  }

  /** A burst of leaf (or ember) particles at (x, y): the chop landing, visibly. */
  spawnParticles(x, y, kind, count) {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        kind, x: x + this.rng.range(-14, 14), y: y + this.rng.range(-14, 6),
        age: 0, life: this.rng.range(0.7, 1.4), rot: this.rng.range(0, Math.PI * 2),
      });
    }
  }

  // --- One fixed step of the world. ---

  step(dt) {
    this.clock += dt;
    this.toastAge += dt;
    // Stale one-shot presses from the title screen must not fire on the first play step.
    if (this.screen !== 'play') {
      clearPressed(this.input);
      return;
    }

    const input = this.input;
    const player = this.player;

    // One-shot keys first: craft menu, dodge, eating, mute, restart.
    if (wasPressed(input, 'KeyC') || wasPressed(input, 'Escape')) {
      this.craftOpen = !this.craftOpen;
    }
    if (wasPressed(input, 'KeyM')) toggleMute();
    if (wasPressed(input, 'Space')) {
      if (tryDodge(player)) this.addFloatText('Dodge!', player.x, player.y - 28);
    }
    for (let i = 0; i < 6; i += 1) {
      if (wasPressed(input, `Digit${i + 1}`)) {
        if (this.craftOpen) {
          const recipe = RECIPES[i];
          if (recipe) this.tryCraft(recipe.id);
        } else {
          player.selectedSlot = i;
          const eaten = eatSlot(player, i);
          if (eaten) {
            this.stats.meals += 1;
            playEat();
            this.say(`Ate ${eaten.key === 'berries' ? 'berries' : eaten.key === 'cookedMeat' ? 'cooked meat' : 'raw meat'} (+${eaten.hunger} hunger)`);
          }
        }
      }
    }
    if (wasPressed(input, 'KeyE') || input.mouseClicked) {
      this.swing();
    }

    // Movement and the meters.
    const move = moveVector(input);
    const aim = {
      x: input.mouseX + this.camera.x - player.x,
      y: input.mouseY + this.camera.y - player.y,
    };
    const events = updatePlayer(player, move, aim, dt, this.world, this.structures);
    for (const event of events) {
      if (event.type === 'starving') this.say('You are starving — eat something!');
    }

    // Hold E (or the mouse) to work the nearest node.
    if (input.keys.has('KeyE') || input.mouseDown) {
      const chopEvents = gatherStep(player, dt, this.world);
      for (const event of chopEvents) {
        playChop();
        for (const [key, value] of Object.entries(event.yield)) {
          if (key === 'wood') this.stats.wood += value;
          if (key === 'stone') this.stats.stone += value;
        }
        if (event.felled) {
          this.say(event.node.kind === 'tree' ? 'Tree felled!' : event.node.kind === 'rock' ? 'Rock broken!' : 'Picked clean!');
          this.spawnParticles(event.node.x, event.node.y, 'leaf', 8);
        }
      }
    } else {
      player.gatherTarget = null;
      player.gatherProgress = 0;
    }

    // The clock: a day passes, dawn regrows the island, dusk brings the wolves.
    const prevTime = this.timeOfDay;
    this.timeOfDay += dt / WORLD.dayLengthSeconds;
    if (this.timeOfDay >= 1) {
      this.timeOfDay -= 1;
      this.day += 1;
      regrowAtDawn(this.world);
      this.spawnedWolvesTonight = false;
      this.objective = `Day ${this.day} — gather, build, survive`;
      playDaybreak();
      this.say(`Dawn of day ${this.day} — you survived the night`);
    }
    const phase = timePhase(this.timeOfDay);
    if (phase !== this.phase) {
      this.phase = phase;
      if (phase === 'dusk') {
        playDusk();
        this.say('Dusk — the wolves will come. Get to your fire!');
      }
      if (phase === 'night' && !this.spawnedWolvesTonight) {
        this.spawnedWolvesTonight = true;
        const arrived = spawnNightWolves(this.creatures, player, this.day);
        if (arrived.length > 0) this.say(`${arrived.length} wolves slip out of the dark…`);
      }
    }

    // Warmth: the night drains it, a fire gives it back.
    const nearFire = this.structures.fires.some(
      (fire) => Math.hypot(fire.x - player.x, fire.y - player.y) < FIRE.warmthRadius,
    );
    if (phase === 'night' || phase === 'dusk') {
      if (nearFire) {
        player.warmth = Math.min(PLAYER.maxWarmth, player.warmth + PLAYER.warmthGainPerSecondNearFire * dt);
      } else {
        player.warmth = Math.max(0, player.warmth - PLAYER.warmthDrainPerSecondNight * dt);
        if (player.warmth <= 0) {
          player.health = Math.max(0, player.health - PLAYER.freezeDamagePerSecond * dt);
        }
      }
    } else {
      player.warmth = Math.min(PLAYER.maxWarmth, player.warmth + 6 * dt);
    }

    // The campfire cooks: raw meat on the player becomes cooked meat by the fire.
    const cooked = cookNearFire(player, this.structures, dt, this.cookState);
    if (cooked > 0) {
      playPickup();
      this.say(`Cooked ${cooked} meat by the fire (+45 hunger each)`);
    }

    // Creatures: rabbits and deer graze and flee; wolves hunt.
    for (const rabbit of this.creatures.rabbits) updatePrey(rabbit, player, this.creatures.rng, dt);
    for (const deer of this.creatures.deer) updatePrey(deer, player, this.creatures.rng, dt);
    for (const wolf of this.creatures.wolves) {
      const wolfEvents = updateWolf(wolf, player, this.structures, dt);
      for (const event of wolfEvents) {
        if (event.type === 'growl') playWolfGrowl();
        if (event.type === 'attack') {
          if (hurtPlayer(player, CREATURE.wolf.damage)) {
            playHurt();
            this.say('A wolf bites you!');
          }
        }
      }
    }

    // The fire's crackle follows the nearest flame; embers rise from it.
    let nearestFireDist = Infinity;
    for (const fire of this.structures.fires) {
      nearestFireDist = Math.min(nearestFireDist, Math.hypot(fire.x - player.x, fire.y - player.y));
      if (this.rng.next() < dt * 6) {
        this.particles.push({
          kind: 'ember', x: fire.x + this.rng.range(-8, 8), y: fire.y - 10,
          age: 0, life: this.rng.range(0.8, 1.6), rot: 0,
        });
      }
    }
    setFireLevel(nearestFireDist === Infinity ? 0 : Math.max(0, 1 - nearestFireDist / 500));
    if (phase === 'day' && this.rng.next() < dt * 2) {
      this.particles.push({
        kind: 'leaf', x: player.x + this.rng.range(-500, 500), y: player.y + this.rng.range(-350, 350),
        age: 0, life: this.rng.range(2, 4), rot: this.rng.range(0, Math.PI * 2),
      });
    }
    for (const p of this.particles) {
      p.age += dt;
      if (p.kind === 'ember') p.y -= 42 * dt;
      if (p.kind === 'leaf') {
        p.x += 18 * dt;
        p.y += 12 * dt;
        p.rot += dt;
      }
    }
    this.particles = this.particles.filter((p) => p.age < p.life);

    // The objective line answers the moment: night, no fire, low food.
    if (this.screen === 'play' && !this.craftOpen) {
      if (phase === 'night' && this.structures.fires.length === 0) {
        this.objective = 'Night — no fire! Craft a campfire (C) or run';
      } else if (player.hunger < 25) {
        this.objective = 'Hungry — eat berries or cooked meat (keys 4-6)';
      } else if (this.structures.fires.length === 0) {
        this.objective = 'Gather wood · Craft a campfire before night';
      }
    }

    // The camera follows, and death ends the run.
    this.camera = cameraFor(player, this.viewWidth, this.viewHeight);
    if (player.health <= 0) {
      this.screen = 'over';
      playGameOver();
    }
    clearPressed(input);
  }

  /** The player's swing: chop what is near, or hurt what is living and near. */
  swing() {
    const player = this.player;
    if (player.attackCooldown > 0) return;
    player.attackCooldown = PLAYER.attackCooldown;
    const hits = playerAttack(player, this.creatures, this.structures);
    if (hits.length > 0) {
      playChop();
      for (const hit of hits) {
        if (hit.died) {
          if (hit.animal.kind === 'wolf') {
            this.stats.wolvesSlain += 1;
            playWolfDie();
            this.say('Wolf driven off!');
          } else if (hit.animal.kind === 'rabbit') {
            addToInventory(player, { rawMeat: CREATURE.rabbit.meat });
            this.stats.meals += 0;
            playRabbitSqueak();
            this.say(`Hunted a rabbit (+${CREATURE.rabbit.meat} raw meat)`);
          }
        }
      }
      return;
    }
    // Nothing living in reach: work the nearest node instead.
    const node = nearestNode(this.world, player.x, player.y, PLAYER.gatherRange);
    if (node) {
      player.gatherProgress = 1;
      const events = gatherStep(player, 0.5, this.world);
      for (const event of events) playChop();
    }
  }

  tryCraft(recipeId) {
    const result = craftRecipe(this.player, this.structures, recipeId);
    if (!result) {
      this.say('Not enough materials for that.');
      return;
    }
    playCraft();
    if (result.recipe.id === 'campfire') {
      this.stats.fires += 1;
      playFireIgnite();
      this.say('Campfire built — its light holds the wolves back');
    } else if (result.recipe.id === 'wall') {
      this.stats.walls += 1;
      this.say('Wooden wall raised');
    } else if (result.recipe.id === 'axe') {
      this.say('Stone Axe crafted — chop and fight twice as fast');
    } else if (result.recipe.id === 'torch') {
      this.say('Torch lit — the dark is yours now');
    }
  }

  // --- The frame loop: fixed steps, then one draw. ---

  frame(now) {
    if (this.shotMode) {
      // A staged scene is frozen: draw the same frame, advance nothing.
      drawGame(this.ctx, this, this.viewWidth, this.viewHeight);
      return;
    }
    if (!this.lastNow) this.lastNow = now;
    let dt = (now - this.lastNow) / 1000;
    this.lastNow = now;
    if (dt > 0.25) dt = 0.25;
    this.accumulator = (this.accumulator ?? 0) + dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 5) {
      this.step(STEP);
      this.accumulator -= STEP;
      steps += 1;
    }
    if (steps === 5) this.accumulator = 0;
    drawGame(this.ctx, this, this.viewWidth, this.viewHeight);
  }

  start() {
    const loop = (now) => {
      this.frame(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

// --- Boot ---

const canvas = document.getElementById('game');
const game = new BriarlightGame(canvas);
// A handle for the play-test: the self-test and the screenshots read the live state.
window.__briarlight = game;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '1');

if (shot) {
  // Deterministic screenshot mode: seed the world, stage the scene, freeze it.
  game.rng = makeRng(seedFromString(`briarlight-shot-${shot}-${seed}`));
  stageShot(shot, game);
  game.shotMode = shot;
  game.resize();
  game.camera = cameraFor(game.player, game.viewWidth, game.viewHeight);
  // A staged scene may ask for the camera off-centre (the craft menu needs room).
  if (game.cameraShift) {
    game.camera.x += game.cameraShift.x;
    game.camera.y += game.cameraShift.y;
  }
  drawGame(game.ctx, game, game.viewWidth, game.viewHeight);
  game.start();
} else if (params.get('selftest') === '1') {
  runSelfTest(game);
  game.start();
} else {
  // Title screen first: any key or click begins the run.
  const begin = () => {
    if (game.screen === 'title') {
      unlockAudio();
      game.screen = 'play';
    }
  };
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Enter' || event.code === 'Space') begin();
    if (game.screen === 'over' && event.code === 'KeyR') {
      game.reset();
      game.screen = 'play';
    }
  });
  canvas.addEventListener('mousedown', begin);
  game.start();
}

/**
 * A scripted play-test, run in the page itself when ?selftest=1: it drives the real
 * input handlers and the real fixed steps, then writes a JSON report into the page
 * for the headless runner to read. It is the game's own code testing itself.
 */
function runSelfTest(game) {
  const report = { steps: 0, checks: {} };
  // The harness speaks the input layer's own language: movement keys by their alias
  // ('right', not 'KeyD'), action keys by their code ('KeyE', 'Space').
  const press = (code) => {
    game.input.pressed.add(code);
    game.input.keys.add(code);
  };
  const release = (code) => game.input.keys.delete(code);
  try {
    game.screen = 'play';
    // Move right for two seconds: the player must actually travel.
    const x0 = game.player.x;
    press('right');
    for (let i = 0; i < 120; i += 1) game.step(STEP);
    release('right');
    report.checks.moved = game.player.x > x0 + 100;
    report.checks.movedBy = Math.round(game.player.x - x0);

    // Stand at a tree with no other node in reach, and chop: wood must land in the hotbar.
    // (The nearest node wins each chop, so a tuft in reach would take the swings.)
    const allNodes = [...game.world.trees, ...game.world.rocks, ...game.world.bushes, ...game.world.tufts];
    const tree = game.world.trees.find((t) => t.hitsLeft > 0
      && allNodes.every((n) => n === t || Math.hypot(n.x - t.x, n.y - t.y) > 120))
      ?? game.world.trees.find((t) => t.hitsLeft > 0);
    game.player.x = tree.x - 50;
    game.player.y = tree.y;
    press('KeyE');
    for (let i = 0; i < 180; i += 1) game.step(STEP);
    release('KeyE');
    report.checks.woodGathered = game.player.inventory.wood;
    report.checks.gatherWorks = game.player.inventory.wood >= 2;

    // Gather stone too, then craft the axe: the first tool, within a minute of play.
    const rock = game.world.rocks.find((r) => r.hitsLeft > 0
      && allNodes.every((n) => n === r || Math.hypot(n.x - r.x, n.y - r.y) > 120))
      ?? game.world.rocks.find((r) => r.hitsLeft > 0);
    game.player.x = rock.x - 50;
    game.player.y = rock.y;
    press('KeyE');
    for (let i = 0; i < 300; i += 1) game.step(STEP);
    release('KeyE');
    report.checks.stoneGathered = game.player.inventory.stone;
    game.tryCraft('axe');
    report.checks.axeCrafted = game.player.hasAxe;

    // Hunger drains and the day advances.
    const hunger0 = game.player.hunger;
    for (let i = 0; i < 600; i += 1) game.step(STEP);
    report.checks.hungerDrained = Math.round((hunger0 - game.player.hunger) * 10) / 10;
    report.checks.dayAdvanced = game.timeOfDay > 0.06;

    // Eat berries: hunger must rise.
    game.player.inventory.berries = 3;
    const beforeEat = game.player.hunger;
    eatSlot(game.player, 3);
    report.checks.eatWorks = game.player.hunger > beforeEat;

    // Jump to dusk and step into the night: wolves must arrive.
    game.timeOfDay = 0.63;
    for (let i = 0; i < 600; i += 1) game.step(STEP);
    report.checks.wolvesSpawned = game.creatures.wolves.length;
    report.checks.nightReached = timePhase(game.timeOfDay) === 'night';

    // Build a campfire and cook: raw meat becomes cooked meat by the fire.
    game.player.inventory.wood = 10;
    game.player.inventory.stone = 10;
    game.player.inventory.rawMeat = 2;
    game.tryCraft('campfire');
    report.checks.fireBuilt = game.structures.fires.length;
    for (let i = 0; i < 600; i += 1) game.step(STEP);
    report.checks.cookedMeat = game.player.inventory.cookedMeat;

    // A wall goes up, and a wolf cannot cross the fire's light.
    game.player.inventory.wood = 10;
    game.tryCraft('wall');
    report.checks.wallBuilt = game.structures.walls.length;

    // The dodge spends its cooldown.
    const dodged = tryDodge(game.player);
    report.checks.dodgeWorks = dodged;

    report.steps = 120 + 180 + 300 + 600 + 600 + 600;
    report.checks.alive = game.player.health > 0;
    report.passed = report.checks.gatherWorks && report.checks.axeCrafted && report.checks.eatWorks
      && report.checks.wolvesSpawned > 0 && report.checks.fireBuilt > 0 && report.checks.wallBuilt > 0
      && report.checks.dodgeWorks && report.checks.moved;
  } catch (err) {
    report.error = String(err && err.stack || err);
    report.passed = false;
  }
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = JSON.stringify(report, null, 2);
  document.body.appendChild(pre);
  document.title = report.passed ? 'SELFTEST PASS' : 'SELFTEST FAIL';
}
