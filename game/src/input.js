// Briarlight — input: the keyboard and the mouse, read as state the loop polls.
// Nothing here knows about the game; it only reports which keys are down, where the
// mouse is, and which one-shot presses happened since the last poll.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    // One-shot presses, consumed by the loop each step.
    pressed: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    mouseClicked: false,
    // True once the player has pressed anything: the title screen waits for it.
    used: false,
  };

  const KEY_ALIASES = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    KeyW: 'up',
    KeyS: 'down',
    KeyA: 'left',
    KeyD: 'right',
  };

  function onKeyDown(event) {
    const alias = KEY_ALIASES[event.code];
    const key = alias ?? event.code;
    if (!event.repeat) {
      input.pressed.add(key);
      input.used = true;
    }
    input.keys.add(key);
    // The game owns these keys: keep the page from scrolling on Space or arrows.
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    const alias = KEY_ALIASES[event.code];
    input.keys.delete(alias ?? event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    if (event.button !== 0) return;
    onMouseMove(event);
    input.mouseDown = true;
    input.mouseClicked = true;
    input.used = true;
  }

  function onMouseUp(event) {
    if (event.button !== 0) return;
    input.mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  // Losing the window must not leave a key stuck down: release everything on blur.
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouseDown = false;
  });
  return input;
}

/** The movement vector from the held keys, normalized so diagonals are not faster. */
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('left')) x -= 1;
  if (input.keys.has('right')) x += 1;
  if (input.keys.has('up')) y -= 1;
  if (input.keys.has('down')) y += 1;
  const len = Math.hypot(x, y);
  if (len > 0) {
    x /= len;
    y /= len;
  }
  return { x, y };
}

/** True once, the step the key went down; the loop clears it after reading. */
export function wasPressed(input, key) {
  return input.pressed.has(key);
}

/** Drop every one-shot press: called at the end of each fixed step. */
export function clearPressed(input) {
  input.pressed.clear();
  input.mouseClicked = false;
}
