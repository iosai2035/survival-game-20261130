// Briarlight — sound, synthesized, no files: every effect is a few WebAudio
// oscillators or a burst of filtered noise, and the fire crackles from a looped
// noise buffer whose gain follows how close the player stands to a flame.
let ctx = null;
let master = null;
let fireGain = null;
let fireSource = null;
let muted = false;

function ensureContext() {
  if (ctx) return ctx;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

/** Start audio on the first gesture (browsers refuse sound before one). */
export function unlockAudio() {
  const audio = ensureContext();
  if (audio && audio.state === 'suspended') audio.resume();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const audio = ensureContext();
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audio.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), audio.currentTime + dur);
  gain.gain.setValueAtTime(vol, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start();
  osc.stop(audio.currentTime + dur);
}

function noiseBurst(dur, vol, lowFreq) {
  if (muted) return;
  const audio = ensureContext();
  if (!audio) return;
  const len = Math.floor(audio.sampleRate * dur);
  const buffer = audio.createBuffer(1, len, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowFreq;
  const gain = audio.createGain();
  gain.gain.value = vol;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start();
}

// --- The game's voice, one small function per sound. ---

export function playChop() {
  noiseBurst(0.09, 0.5, 900);
  tone(140, 0.08, 'triangle', 0.25, 70);
}

export function playPickup() {
  tone(660, 0.09, 'sine', 0.22, 990);
}

export function playCraft() {
  tone(523, 0.12, 'triangle', 0.22);
  setTimeout(() => tone(784, 0.16, 'triangle', 0.22), 90);
}

export function playEat() {
  tone(300, 0.07, 'square', 0.12, 180);
  setTimeout(() => tone(260, 0.07, 'square', 0.12, 160), 80);
}

export function playHurt() {
  tone(180, 0.22, 'sawtooth', 0.3, 60);
  noiseBurst(0.12, 0.3, 500);
}

export function playWolfGrowl() {
  tone(90, 0.7, 'sawtooth', 0.22, 55);
  tone(120, 0.5, 'square', 0.08, 70);
}

export function playWolfDie() {
  tone(220, 0.25, 'sawtooth', 0.2, 50);
}

export function playRabbitSqueak() {
  tone(900, 0.12, 'sine', 0.18, 1400);
}

export function playDaybreak() {
  tone(392, 0.18, 'triangle', 0.2);
  setTimeout(() => tone(523, 0.18, 'triangle', 0.2), 140);
  setTimeout(() => tone(659, 0.3, 'triangle', 0.2), 280);
}

export function playDusk() {
  tone(330, 0.25, 'triangle', 0.2, 220);
  setTimeout(() => tone(220, 0.4, 'triangle', 0.18, 165), 200);
}

export function playGameOver() {
  tone(262, 0.4, 'triangle', 0.22, 196);
  setTimeout(() => tone(196, 0.6, 'triangle', 0.22, 131), 350);
}

/** A campfire catching: a soft whoosh of flame, then the crackle takes over. */
export function playFireIgnite() {
  noiseBurst(0.35, 0.35, 1400);
  tone(180, 0.3, 'sine', 0.15, 320);
}

/** The fire's crackle: a looping noise bed whose loudness follows the nearest flame. */
export function setFireLevel(level) {
  if (muted) level = 0;
  const audio = ensureContext();
  if (!audio) return;
  if (!fireSource) {
    const len = audio.sampleRate * 2;
    const buffer = audio.createBuffer(1, len, audio.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      // Brown-ish noise: each sample leans on the last, so it rumbles, not hisses.
      last = (last + (Math.random() * 2 - 1) * 0.02) * 0.98;
      data[i] = last * 3;
    }
    fireSource = audio.createBufferSource();
    fireSource.buffer = buffer;
    fireSource.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    fireGain = audio.createGain();
    fireGain.gain.value = 0;
    fireSource.connect(filter);
    filter.connect(fireGain);
    fireGain.connect(master);
    fireSource.start();
  }
  fireGain.gain.setTargetAtTime(Math.min(0.16, level * 0.16), audio.currentTime, 0.2);
}
