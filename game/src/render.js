// Briarlight — drawing: every pixel the game shows, from the grass underfoot to the
// moonlight. The world is drawn in camera space; the HUD is drawn in screen space,
// in the same palette, so the interface reads as part of the island, not pasted on.
import { CAMERA, FIRE, GAME_TITLE, GAME_SUBTITLE, PALETTE, TORCH, WORLD } from './config.js';
import { INVENTORY_SLOTS, SLOT_LABELS } from './player.js';
import { RECIPES, costText } from './crafting.js';

/** Which part of the day `t` (0-1) is, and how much light the sky gives (1 = noon). */
export function timePhase(t) {
  if (t < WORLD.dawnEnd) return 'dawn';
  if (t < WORLD.dayEnd) return 'day';
  if (t < WORLD.duskEnd) return 'dusk';
  if (t < WORLD.nightEnd) return 'night';
  return 'dawn';
}

export function daylight(t) {
  const phase = timePhase(t);
  if (phase === 'day') return 1;
  if (phase === 'dawn') return 0.55 + 0.45 * (t / WORLD.dawnEnd);
  if (phase === 'dusk') return 1 - 0.7 * ((t - WORLD.dayEnd) / (WORLD.duskEnd - WORLD.dayEnd));
  if (phase === 'night') return 0.12;
  return 0.3 + 0.25 * ((t - WORLD.nightEnd) / (1 - WORLD.nightEnd));
}

/** The camera follows the player, a little ahead of where they walk, clamped to the island. */
export function cameraFor(player, viewWidth, viewHeight) {
  const cx = player.x + player.faceX * CAMERA.lookAhead;
  const cy = player.y + player.faceY * CAMERA.lookAhead;
  return {
    x: Math.max(0, Math.min(WORLD.width - viewWidth, cx - viewWidth / 2)),
    y: Math.max(0, Math.min(WORLD.height - viewHeight, cy - viewHeight / 2)),
  };
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(20, 26, 18, 0.72)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#2a3324';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, w * Math.min(1, Math.max(0, frac))), h);
  if (label) {
    ctx.fillStyle = '#f4ecd8';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  }
}

// --- The world ---

function drawGround(ctx, world, cam, vw, vh, time) {
  ctx.fillStyle = '#66854a';
  ctx.fillRect(cam.x - 20, cam.y - 20, vw + 40, vh + 40);
  for (const patch of world.groundPatches) {
    if (patch.x + patch.r < cam.x || patch.x - patch.r > cam.x + vw) continue;
    if (patch.y + patch.r < cam.y || patch.y - patch.r > cam.y + vh) continue;
    ctx.fillStyle = patch.shade;
    ctx.globalAlpha = 0.5;
    ellipse(ctx, patch.x, patch.y, patch.r, patch.r * 0.7);
    ctx.globalAlpha = 1;
  }
  // The pond: deep blue-green with a slow shimmer that follows the clock.
  const pond = world.pond;
  ctx.fillStyle = '#3f6d7a';
  ellipse(ctx, pond.x, pond.y, pond.rx, pond.ry);
  ctx.fillStyle = '#4d8290';
  ellipse(ctx, pond.x - 20, pond.y - 12, pond.rx * 0.8, pond.ry * 0.72);
  ctx.strokeStyle = `rgba(220, 240, 245, ${0.25 + 0.15 * Math.sin(time * 2)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx * 0.55, pond.ry * 0.5, 0.3, 0.4, 2.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(pond.x + 40, pond.y + 30, pond.rx * 0.3, pond.ry * 0.28, -0.4, 1.2, 3.4);
  ctx.stroke();

  // Grass blades and flowers, drawn sparsely: only the ones on screen.
  ctx.strokeStyle = '#557038';
  ctx.lineWidth = 1.5;
  for (const blade of world.grassBlades) {
    if (blade.x < cam.x || blade.x > cam.x + vw || blade.y < cam.y || blade.y > cam.y + vh) continue;
    ctx.beginPath();
    ctx.moveTo(blade.x, blade.y);
    ctx.lineTo(blade.x + blade.lean * 6, blade.y - blade.len);
    ctx.stroke();
  }
  for (const flower of world.flowers) {
    if (flower.x < cam.x || flower.x > cam.x + vw || flower.y < cam.y || flower.y > cam.y + vh) continue;
    ctx.fillStyle = flower.color;
    circle(ctx, flower.x, flower.y, 3);
    ctx.fillStyle = '#f7e9a0';
    circle(ctx, flower.x, flower.y, 1.3);
  }
}

function drawNode(ctx, node, time) {
  if (node.kind === 'tree') {
    const sway = Math.sin(time * 0.8 + node.sway) * 2;
    if (node.hitsLeft <= 0) {
      // A stump, waiting for dawn.
      ctx.fillStyle = '#6d4c2a';
      circle(ctx, node.x, node.y, 12 * node.size);
      ctx.fillStyle = '#a9804f';
      circle(ctx, node.x, node.y, 8 * node.size);
      return;
    }
    ctx.fillStyle = '#6d4c2a';
    ctx.fillRect(node.x - 5 * node.size, node.y - 6, 10 * node.size, 18);
    ctx.fillStyle = '#3f6b2f';
    circle(ctx, node.x + sway, node.y - 26 * node.size, 26 * node.size);
    ctx.fillStyle = '#4d7d38';
    circle(ctx, node.x - 12 * node.size + sway, node.y - 14 * node.size, 18 * node.size);
    circle(ctx, node.x + 13 * node.size + sway, node.y - 16 * node.size, 17 * node.size);
    ctx.fillStyle = '#5d9046';
    circle(ctx, node.x + sway * 0.5, node.y - 34 * node.size, 14 * node.size);
    if (node.hitsLeft < node.maxHits) {
      // The gathering progress ring: the player sees the tree wearing down.
      ctx.strokeStyle = '#f4ecd8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(node.x, node.y - 26 * node.size, 30 * node.size, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - node.hitsLeft / node.maxHits));
      ctx.stroke();
    }
    return;
  }
  if (node.kind === 'rock') {
    if (node.hitsLeft <= 0) {
      ctx.fillStyle = '#7d838c';
      ellipse(ctx, node.x, node.y, 12 * node.size, 7 * node.size);
      return;
    }
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.rotate(node.rot);
    ctx.fillStyle = '#8b9098';
    ctx.beginPath();
    ctx.moveTo(-18 * node.size, 8);
    ctx.lineTo(-10 * node.size, -14 * node.size);
    ctx.lineTo(8 * node.size, -16 * node.size);
    ctx.lineTo(18 * node.size, 4);
    ctx.lineTo(10 * node.size, 12);
    ctx.lineTo(-8 * node.size, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8adb5';
    ctx.beginPath();
    ctx.moveTo(-10 * node.size, -14 * node.size);
    ctx.lineTo(8 * node.size, -16 * node.size);
    ctx.lineTo(2 * node.size, -4);
    ctx.lineTo(-8 * node.size, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (node.hitsLeft < node.maxHits) {
      ctx.strokeStyle = '#f4ecd8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(node.x, node.y, 24 * node.size, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - node.hitsLeft / node.maxHits));
      ctx.stroke();
    }
    return;
  }
  if (node.kind === 'bush') {
    ctx.fillStyle = '#2f5d2a';
    circle(ctx, node.x - 10, node.y, 13);
    circle(ctx, node.x + 10, node.y, 13);
    circle(ctx, node.x, node.y - 8, 15);
    if (node.berries > 0) {
      ctx.fillStyle = PALETTE.berry;
      circle(ctx, node.x - 8, node.y - 6, 3.5);
      circle(ctx, node.x + 6, node.y - 10, 3.5);
      circle(ctx, node.x + 10, node.y + 2, 3.5);
    }
    return;
  }
  // Fiber tuft: tall pale grass, easy to spot.
  ctx.strokeStyle = '#c9c27a';
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(node.x + i * 4, node.y + 6);
    ctx.quadraticCurveTo(node.x + i * 6, node.y - 8, node.x + i * 8, node.y - 14);
    ctx.stroke();
  }
}

function drawFire(ctx, fire, time) {
  const flicker = 1 + 0.12 * Math.sin(time * 9 + fire.x) + 0.08 * Math.sin(time * 13.7);
  // Stone ring.
  ctx.fillStyle = '#8b9098';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    circle(ctx, fire.x + Math.cos(a) * 24, fire.y + Math.sin(a) * 24, 6);
  }
  // Logs and the flame, layered so the fire reads at a glance.
  ctx.fillStyle = '#6d4c2a';
  ctx.save();
  ctx.translate(fire.x, fire.y);
  ctx.rotate(0.5);
  ctx.fillRect(-14, -3, 28, 6);
  ctx.rotate(-1);
  ctx.fillRect(-14, -3, 28, 6);
  ctx.restore();
  ctx.fillStyle = '#e86a1c';
  ctx.beginPath();
  ctx.moveTo(fire.x - 12, fire.y + 4);
  ctx.quadraticCurveTo(fire.x - 10 * flicker, fire.y - 22 * flicker, fire.x, fire.y - 26 * flicker);
  ctx.quadraticCurveTo(fire.x + 10 * flicker, fire.y - 22 * flicker, fire.x + 12, fire.y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.moveTo(fire.x - 7, fire.y + 4);
  ctx.quadraticCurveTo(fire.x - 5, fire.y - 12 * flicker, fire.x, fire.y - 15 * flicker);
  ctx.quadraticCurveTo(fire.x + 5, fire.y - 12 * flicker, fire.x + 7, fire.y + 4);
  ctx.closePath();
  ctx.fill();
}

function drawWall(ctx, wall) {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(wall.x - 22, wall.y - 12, 44, 24);
  ctx.fillStyle = '#8f6238';
  ctx.fillRect(wall.x - 22, wall.y - 12, 44, 8);
  ctx.fillStyle = '#5d3d20';
  for (let i = -1; i <= 1; i += 1) {
    ctx.fillRect(wall.x + i * 14 - 1, wall.y - 12, 2, 24);
  }
  ctx.fillStyle = '#a9804f';
  circle(ctx, wall.x - 22, wall.y - 12, 3);
  circle(ctx, wall.x + 22, wall.y - 12, 3);
}

function drawPlayer(ctx, player, time) {
  const bob = Math.sin(time * 10) * 1.5;
  const dodge = player.dodgeTime > 0;
  ctx.save();
  ctx.translate(player.x, player.y + bob * 0.4);
  if (dodge) ctx.globalAlpha = 0.75;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ellipse(ctx, 0, 12, 16, 6);
  // Cloak: deep moss green, flared at the hem.
  ctx.fillStyle = '#3d5a34';
  ctx.beginPath();
  ctx.moveTo(-13, 12);
  ctx.quadraticCurveTo(-15, -4, -8, -10);
  ctx.lineTo(8, -10);
  ctx.quadraticCurveTo(15, -4, 13, 12);
  ctx.quadraticCurveTo(0, 16, -13, 12);
  ctx.closePath();
  ctx.fill();
  // Belt and satchel.
  ctx.fillStyle = '#6d4c2a';
  ctx.fillRect(-11, 2, 22, 4);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(6, 0, 8, 9);
  // Hood: darker, with the face a shadow under it.
  ctx.fillStyle = '#2c4426';
  circle(ctx, 0, -14, 11);
  ctx.fillStyle = '#1d2c18';
  circle(ctx, player.faceX * 2, -13, 7);
  // The lantern, held out in the facing hand, swinging gently.
  const swing = Math.sin(time * 2.2) * 0.15;
  const lx = player.faceX * 20 + Math.cos(swing) * 2;
  const ly = -2 + Math.sin(swing) * 2;
  ctx.strokeStyle = '#3a2c18';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(player.faceX * 10, 0);
  ctx.lineTo(lx, ly);
  ctx.stroke();
  ctx.fillStyle = '#2c2113';
  ctx.fillRect(lx - 4, ly - 6, 8, 11);
  ctx.fillStyle = '#ffd977';
  ctx.fillRect(lx - 2.5, ly - 4, 5, 7);
  // The axe, when carried, rests on the shoulder.
  if (player.hasAxe) {
    ctx.strokeStyle = '#6d4c2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-player.faceX * 8, -8);
    ctx.lineTo(-player.faceX * 16, -20);
    ctx.stroke();
    ctx.fillStyle = '#b9bec6';
    ctx.beginPath();
    ctx.arc(-player.faceX * 16, -20, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // The gather ring: the player sees the chop landing.
  if (player.gatherTarget && player.gatherProgress > 0) {
    ctx.strokeStyle = '#f4ecd8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.gatherTarget.x, player.gatherTarget.y - 10, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * player.gatherProgress);
    ctx.stroke();
  }
}

function drawAnimal(ctx, animal, time) {
  ctx.save();
  ctx.translate(animal.x, animal.y);
  if (animal.flash > 0) ctx.globalAlpha = 0.6;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ellipse(ctx, 0, 8, 12, 4);
  if (animal.kind === 'rabbit') {
    const hop = Math.abs(Math.sin(animal.hopPhase)) * 3;
    ctx.translate(0, -hop);
    ctx.fillStyle = '#a98a68';
    ellipse(ctx, 0, 0, 11, 8);
    circle(ctx, 9, -4, 6);
    ctx.fillStyle = '#c4a882';
    ctx.fillRect(-3, -14, 3, 10);
    ctx.fillRect(2, -14, 3, 10);
    ctx.fillStyle = '#2c2113';
    circle(ctx, 11, -5, 1.5);
  } else if (animal.kind === 'deer') {
    ctx.fillStyle = '#b08a5a';
    ellipse(ctx, 0, 0, 18, 11);
    circle(ctx, 15, -8, 8);
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, -14);
    ctx.lineTo(10, -24);
    ctx.moveTo(16, -14);
    ctx.lineTo(20, -24);
    ctx.stroke();
    ctx.strokeStyle = '#b08a5a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, 6);
    ctx.lineTo(-12, 14);
    ctx.moveTo(10, 6);
    ctx.lineTo(12, 14);
    ctx.stroke();
  } else {
    // Wolf: slate grey, ears up, tail low, and eyes that catch the light — at night
    // the eyes are what gives it away first.
    const run = Math.abs(Math.sin(time * 8)) * 2;
    ctx.fillStyle = '#767e88';
    ellipse(ctx, 0, -run, 20, 11);
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.lineTo(-28, -10 - run);
    ctx.lineTo(-24, 2);
    ctx.closePath();
    ctx.fill();
    circle(ctx, 16, -8, 9);
    ctx.fillStyle = '#5a616a';
    ctx.beginPath();
    ctx.moveTo(11, -15);
    ctx.lineTo(13, -23);
    ctx.lineTo(17, -15);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, -15);
    ctx.lineTo(21, -22);
    ctx.lineTo(24, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd977';
    circle(ctx, 18, -10, 2.2);
    circle(ctx, 21, -7, 2.2);
    ctx.fillStyle = 'rgba(255, 217, 119, 0.3)';
    circle(ctx, 18, -10, 4.5);
    circle(ctx, 21, -7, 4.5);
    ctx.fillStyle = '#e8e4da';
    ellipse(ctx, 24, -4, 4, 3);
  }
  ctx.restore();
}

// --- Light, weather and the night ---

// The night is painted on an offscreen canvas and then laid over the world: the
// dark is a solid sheet, the lights are holes cut in it, and the warm glow is added
// on top. Painting the holes straight onto the main canvas would erase the world.
let lightCanvas = null;
let lightCtx = null;

function lightSheet(vw, vh) {
  if (!lightCanvas || lightCanvas.width !== vw || lightCanvas.height !== vh) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = vw;
    lightCanvas.height = vh;
    lightCtx = lightCanvas.getContext('2d');
  }
  return lightCtx;
}

function drawLighting(ctx, game, vw, vh, cam) {
  const phase = timePhase(game.timeOfDay);
  if (phase === 'day') return;
  const darkness = phase === 'night' ? 0.62 : phase === 'dusk' ? 0.38 : 0.22;
  const sheet = lightSheet(vw, vh);
  sheet.clearRect(0, 0, vw, vh);
  sheet.fillStyle = `rgba(8, 14, 38, ${darkness})`;
  sheet.fillRect(0, 0, vw, vh);
  // Cut holes of warm light around every flame and the lantern.
  sheet.globalCompositeOperation = 'destination-out';
  const holes = [];
  for (const fire of game.structures.fires) holes.push({ x: fire.x - cam.x, y: fire.y - cam.y, r: FIRE.lightRadius });
  const lampR = game.player.hasTorch ? TORCH.lightRadius : 130;
  holes.push({ x: game.player.x - cam.x, y: game.player.y - cam.y, r: lampR });
  for (const hole of holes) {
    const grad = sheet.createRadialGradient(hole.x, hole.y, 10, hole.x, hole.y, hole.r);
    grad.addColorStop(0, 'rgba(0,0,0,0.95)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sheet.fillStyle = grad;
    sheet.beginPath();
    sheet.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
    sheet.fill();
  }
  sheet.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm glow drawn additively over the holes, so firelight feels warm, not just less dark.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const fire of game.structures.fires) {
    const fx = fire.x - cam.x;
    const fy = fire.y - cam.y;
    const flicker = 0.85 + 0.15 * Math.sin(game.clock * 9 + fire.x);
    const grad = ctx.createRadialGradient(fx, fy, 8, fx, fy, FIRE.lightRadius * flicker);
    grad.addColorStop(0, 'rgba(255, 170, 60, 0.20)');
    grad.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = grad;
    circle(ctx, fx, fy, FIRE.lightRadius * flicker);
  }
  ctx.restore();

  // Stars and fireflies, only when the sky is dark enough to hold them.
  if (phase === 'night' || phase === 'dusk') {
    const starAlpha = phase === 'night' ? 0.9 : 0.35;
    ctx.fillStyle = `rgba(240, 244, 255, ${starAlpha})`;
    for (const star of game.stars) {
      const sx = ((star.x - cam.x * 0.3) % vw + vw) % vw;
      const sy = ((star.y - cam.y * 0.3) % vh + vh) % vh;
      const twinkle = 0.6 + 0.4 * Math.sin(game.clock * 2 + star.phase);
      ctx.globalAlpha = starAlpha * twinkle;
      circle(ctx, sx, sy, star.size);
    }
    ctx.globalAlpha = 1;
    if (phase === 'night') {
      for (const fly of game.fireflies) {
        const fx = fly.x - cam.x + Math.sin(game.clock * 1.3 + fly.phase) * 14;
        const fy = fly.y - cam.y + Math.cos(game.clock * 1.1 + fly.phase) * 10;
        ctx.fillStyle = `rgba(190, 255, 120, ${0.35 + 0.45 * Math.sin(game.clock * 3 + fly.phase)})`;
        circle(ctx, fx, fy, 2.2);
      }
    }
  }
}

function drawParticles(ctx, game, cam) {
  // Embers rise from every fire; leaves drift by day.
  for (const p of game.particles) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    if (p.kind === 'ember') {
      ctx.fillStyle = `rgba(255, ${140 + Math.floor(p.age * 40)}, 40, ${1 - p.age / p.life})`;
      circle(ctx, x, y, 2);
    } else if (p.kind === 'leaf') {
      ctx.fillStyle = `rgba(122, 158, 74, ${0.8 * (1 - p.age / p.life)})`;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.rot);
      ctx.fillRect(-3, -1.5, 6, 3);
      ctx.restore();
    } else if (p.kind === 'float') {
      ctx.fillStyle = `rgba(244, 236, 216, ${0.9 * (1 - p.age / p.life)})`;
      ctx.font = 'bold 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.text, x, y);
    }
  }
}

// --- The HUD, in the island's own palette ---

function drawHud(ctx, game, vw, vh) {
  const player = game.player;
  const pad = 14;
  // Top-left: the three meters, with their names on the bars.
  bar(ctx, pad, pad, 210, 18, player.health / 100, PALETTE.health, `Health ${Math.ceil(player.health)}`);
  bar(ctx, pad, pad + 24, 210, 18, player.hunger / 100, PALETTE.hunger, `Hunger ${Math.ceil(player.hunger)}`);
  bar(ctx, pad, pad + 48, 210, 18, player.warmth / 100, PALETTE.warmth, `Warmth ${Math.ceil(player.warmth)}`);

  // Top-centre: the day and the sun-moon dial. The dial sits below the text, never
  // through it: the arc's top is well under the label's baseline.
  const phase = timePhase(game.timeOfDay);
  ctx.fillStyle = 'rgba(20, 26, 18, 0.72)';
  ctx.fillRect(vw / 2 - 110, pad - 2, 220, 58);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Day ${game.day} — ${phase[0].toUpperCase() + phase.slice(1)}`, vw / 2, pad + 11);
  // The dial: a sun or moon travelling an arc across the day.
  ctx.strokeStyle = '#f4ecd8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(vw / 2, pad + 50, 18, Math.PI, 0);
  ctx.stroke();
  const dialAngle = Math.PI + game.timeOfDay * Math.PI;
  const dx = vw / 2 + Math.cos(dialAngle) * 18;
  const dy = pad + 50 - Math.sin(dialAngle) * 18;
  ctx.fillStyle = phase === 'night' ? '#e8e4f2' : '#f2c14e';
  circle(ctx, dx, dy, 6);
  if (phase === 'night') {
    ctx.fillStyle = '#8a8fa8';
    circle(ctx, dx - 2, dy - 1, 1.8);
  }

  // Top-right: the objective, always telling the player what matters now.
  ctx.fillStyle = 'rgba(20, 26, 18, 0.72)';
  const objective = game.objective;
  ctx.font = '14px Georgia, serif';
  const ow = ctx.measureText(objective).width + 24;
  ctx.fillRect(vw - pad - ow, pad - 2, ow, 26);
  ctx.fillStyle = '#f4ecd8';
  ctx.textAlign = 'right';
  ctx.fillText(objective, vw - pad - 12, pad + 11);

  // Bottom: the hotbar, six slots with counts, the selected one raised.
  const slotW = 54;
  const slotH = 52;
  const totalW = INVENTORY_SLOTS.length * slotW + (INVENTORY_SLOTS.length - 1) * 6;
  const startX = (vw - totalW) / 2;
  const y = vh - slotH - 12;
  const colors = { wood: PALETTE.wood, stone: PALETTE.stone, fiber: PALETTE.fiber, berries: PALETTE.berry, rawMeat: PALETTE.meat, cookedMeat: '#e8a33d' };
  INVENTORY_SLOTS.forEach((key, i) => {
    const x = startX + i * (slotW + 6);
    const selected = player.selectedSlot === i;
    ctx.fillStyle = selected ? 'rgba(242, 193, 78, 0.9)' : 'rgba(20, 26, 18, 0.72)';
    ctx.fillRect(x - 2, y - (selected ? 6 : 0) - 2, slotW + 4, slotH + 4);
    ctx.fillStyle = '#2a3324';
    ctx.fillRect(x, y - (selected ? 6 : 0), slotW, slotH);
    ctx.fillStyle = colors[key];
    circle(ctx, x + slotW / 2, y + 16 - (selected ? 6 : 0), 10);
    ctx.fillStyle = '#f4ecd8';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(player.inventory[key]), x + slotW / 2, y + 38 - (selected ? 6 : 0));
    ctx.font = '10px Georgia, serif';
    ctx.fillStyle = '#cfc4a4';
    ctx.fillText(SLOT_LABELS[key], x + slotW / 2, y + 48 - (selected ? 6 : 0));
    ctx.fillStyle = '#8a8fa8';
    ctx.font = '10px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(i + 1), x + 4, y + 10 - (selected ? 6 : 0));
  });

  // Bottom-left: the crafted kit — axe, torch — and the wolves left tonight.
  ctx.fillStyle = 'rgba(20, 26, 18, 0.72)';
  ctx.fillRect(pad - 2, vh - 66, 150, 54);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(player.hasAxe ? '🪓 Stone Axe' : 'Axe: not crafted', pad + 6, vh - 48);
  ctx.fillText(player.hasTorch ? '🔥 Torch lit' : 'Torch: not crafted', pad + 6, vh - 30);
  ctx.fillStyle = '#cfc4a4';
  ctx.font = '12px Georgia, serif';
  ctx.fillText(`Wolves tonight: ${game.creatures.wolves.length}`, pad + 6, vh - 16);

  // Toasts: one line of news at a time, fading.
  if (game.toast && game.toastAge < 3.2) {
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, game.toastAge - 2.2));
    ctx.fillStyle = 'rgba(20, 26, 18, 0.8)';
    ctx.font = '15px Georgia, serif';
    const tw = ctx.measureText(game.toast).width + 28;
    ctx.fillRect(vw / 2 - tw / 2, vh - 130, tw, 30);
    ctx.fillStyle = '#f4ecd8';
    ctx.textAlign = 'center';
    ctx.fillText(game.toast, vw / 2, vh - 114);
    ctx.globalAlpha = 1;
  }

  // Floating pickup labels, drawn over the world in screen space.
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  for (const pickup of player.pickups) {
    const alpha = 1 - pickup.age / 1.1;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#f4ecd8';
    ctx.fillText(`+${pickup.amount} ${SLOT_LABELS[pickup.kind]}`, player.x - game.camera.x, player.y - 30 - pickup.age * 34 - game.camera.y);
  }
  ctx.globalAlpha = 1;

  // The controls hint, small, bottom-right, always there for a new player.
  ctx.fillStyle = 'rgba(20, 26, 18, 0.55)';
  ctx.font = '12px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD move · E gather/attack · C craft · Space dodge · 1-6 eat · M mute', vw - pad, vh - 76);
}

function drawCraftMenu(ctx, game, vw, vh) {
  ctx.fillStyle = 'rgba(10, 14, 8, 0.66)';
  ctx.fillRect(0, 0, vw, vh);
  const w = 460;
  const h = 300;
  const x = (vw - w) / 2;
  const y = (vh - h) / 2;
  ctx.fillStyle = '#2a3324';
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = '#3d4a33';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Crafting — what will you make?', x + 20, y + 34);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = '#cfc4a4';
  ctx.fillText('Press 1-4 to craft, C or Esc to close.', x + 20, y + 56);
  RECIPES.forEach((recipe, i) => {
    const ry = y + 76 + i * 52;
    const affordable = Object.entries(recipe.cost).every(([k, v]) => (game.player.inventory[k] ?? 0) >= v);
    ctx.fillStyle = affordable ? '#4d5d40' : '#333d2c';
    ctx.fillRect(x + 14, ry, w - 28, 44);
    ctx.fillStyle = affordable ? '#f4ecd8' : '#8a8fa8';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(`${recipe.key}. ${recipe.name}`, x + 26, ry + 18);
    ctx.font = '13px Georgia, serif';
    ctx.fillStyle = affordable ? '#cfc4a4' : '#6d7480';
    ctx.fillText(recipe.effect, x + 26, ry + 36);
    const cost = costText(recipe);
    ctx.textAlign = 'right';
    ctx.fillText(cost, x + w - 26, ry + 18);
    ctx.textAlign = 'left';
  });
  ctx.font = '12px Georgia, serif';
  ctx.fillStyle = '#8a8fa8';
  ctx.fillText('Your stores: ' + INVENTORY_SLOTS.map((k) => `${game.player.inventory[k]} ${SLOT_LABELS[k]}`).join(' · '), x + 20, y + h - 14);
}

// --- Screens ---

function drawTitle(ctx, game, vw, vh) {
  const grad = ctx.createLinearGradient(0, 0, 0, vh);
  grad.addColorStop(0, '#2c4426');
  grad.addColorStop(0.55, '#66854a');
  grad.addColorStop(1, '#3d5a34');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, vw, vh);
  // A few painted trees frame the title.
  for (let i = 0; i < 9; i += 1) {
    const tx = 60 + i * 140 + (i % 2) * 40;
    ctx.fillStyle = '#2c4426';
    ctx.fillRect(tx - 6, vh - 150, 12, 150);
    ctx.fillStyle = '#3f6b2f';
    circle(ctx, tx, vh - 190, 60);
    circle(ctx, tx - 30, vh - 150, 40);
    circle(ctx, tx + 30, vh - 150, 42);
  }
  ctx.fillStyle = '#f2c14e';
  circle(ctx, vw - 160, 120, 46);
  ctx.fillStyle = 'rgba(242, 193, 78, 0.25)';
  circle(ctx, vw - 160, 120, 70);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4ecd8';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText(GAME_TITLE, vw / 2, vh / 2 - 110);
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillStyle = '#e8dcc0';
  ctx.fillText(GAME_SUBTITLE, vw / 2, vh / 2 - 70);
  ctx.font = '16px Georgia, serif';
  ctx.fillText('Gather by day. Build before dark. Survive the wolves of the night.', vw / 2, vh / 2 - 30);
  ctx.fillStyle = 'rgba(20, 26, 18, 0.72)';
  const lines = [
    'WASD / arrows — move        E or click — gather, chop, attack',
    'C — crafting        Space — dodge        1-6 — use the hotbar',
    'Eat berries and cooked meat to stay fed. A campfire keeps you warm',
    'and its light holds the wolves back. Walls hold them out.',
  ];
  const boxW = 560;
  const boxH = 130;
  ctx.fillRect(vw / 2 - boxW / 2, vh / 2 + 10, boxW, boxH);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '15px Georgia, serif';
  lines.forEach((line, i) => ctx.fillText(line, vw / 2, vh / 2 + 38 + i * 26));
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillStyle = '#f2c14e';
  const pulse = 0.7 + 0.3 * Math.sin(game.clock * 3);
  ctx.globalAlpha = pulse;
  ctx.fillText('Press Enter or click to begin', vw / 2, vh / 2 + 180);
  ctx.globalAlpha = 1;
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = '#cfc4a4';
  ctx.fillText('An original game: no borrowed names, art or music. Sounds are synthesized live.', vw / 2, vh - 24);
}

function drawGameOver(ctx, game, vw, vh) {
  ctx.fillStyle = 'rgba(12, 10, 16, 0.78)';
  ctx.fillRect(0, 0, vw, vh);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e4574a';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('The island keeps you', vw / 2, vh / 2 - 90);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '20px Georgia, serif';
  ctx.fillText(`You survived ${game.day - 1} ${game.day - 1 === 1 ? 'night' : 'nights'} on the island.`, vw / 2, vh / 2 - 40);
  const stats = [
    `Wood gathered: ${game.stats.wood}`,
    `Stone gathered: ${game.stats.stone}`,
    `Meals eaten: ${game.stats.meals}`,
    `Wolves driven off: ${game.stats.wolvesSlain}`,
    `Campfires built: ${game.stats.fires}`,
    `Walls raised: ${game.stats.walls}`,
  ];
  ctx.font = '16px Georgia, serif';
  stats.forEach((line, i) => ctx.fillText(line, vw / 2, vh / 2 + 4 + i * 28));
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 20px Georgia, serif';
  const pulse = 0.7 + 0.3 * Math.sin(game.clock * 3);
  ctx.globalAlpha = pulse;
  ctx.fillText('Press R to forage again', vw / 2, vh / 2 + 200);
  ctx.globalAlpha = 1;
}

/** Draw one frame of the game, whatever screen it is on. */
export function drawGame(ctx, game, vw, vh) {
  ctx.clearRect(0, 0, vw, vh);
  if (game.screen === 'title') {
    drawTitle(ctx, game, vw, vh);
    return;
  }
  const cam = game.camera;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, game.world, cam, vw, vh, game.clock);
  // Depth order: walls and fires first, then nodes, then creatures, then the player.
  for (const wall of game.structures.walls) drawWall(ctx, wall);
  for (const fire of game.structures.fires) drawFire(ctx, fire, game.clock);
  const nodes = [...game.world.trees, ...game.world.rocks, ...game.world.bushes, ...game.world.tufts];
  nodes.sort((a, b) => a.y - b.y);
  for (const node of nodes) drawNode(ctx, node, game.clock);
  for (const deer of game.creatures.deer) drawAnimal(ctx, deer, game.clock);
  for (const rabbit of game.creatures.rabbits) drawAnimal(ctx, rabbit, game.clock);
  for (const wolf of game.creatures.wolves) drawAnimal(ctx, wolf, game.clock);
  drawPlayer(ctx, game.player, game.clock);
  drawParticles(ctx, game, cam);
  ctx.restore();
  drawLighting(ctx, game, vw, vh, cam);
  drawHud(ctx, game, vw, vh);
  if (game.craftOpen) drawCraftMenu(ctx, game, vw, vh);
  if (game.screen === 'over') drawGameOver(ctx, game, vw, vh);
}
