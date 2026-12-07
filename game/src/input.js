// Sunday Strikers — input: keyboard and mouse, nothing else.
// One job: turn raw DOM events into one plain state object the game reads.

// Keys that move the player. Both WASD and the arrow keys work.
const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

/**
 * Create the input state and wire it to a canvas. Call `update()` once per
 * frame so edge-triggered actions (pass, shoot, restart) fire exactly once.
 */
export function createInput(canvas) {
  const state = {
    // Held movement, as a -1..1 pair, normalised by the game.
    moveX: 0,
    moveY: 0,
    sprint: false,
    // Edge-triggered actions, set by events, consumed by update().
    passPressed: false,
    shootPressed: false,
    restartPressed: false,
    pausePressed: false,
    mutePressed: false,
    lungePressed: false,
    // Mouse position in canvas coordinates, and whether it moved recently.
    mouseX: 0,
    mouseY: 0,
    mouseActive: false,
    // Queued edges, filled by event handlers, drained by update().
    _queued: { pass: false, shoot: false, restart: false, pause: false, mute: false },
    _keys: new Set(),
  };

  function recomputeMove() {
    let x = 0;
    let y = 0;
    for (const key of state._keys) {
      const dir = MOVE_KEYS[key];
      if (dir === 'up') y -= 1;
      else if (dir === 'down') y += 1;
      else if (dir === 'left') x -= 1;
      else if (dir === 'right') x += 1;
    }
    state.moveX = x;
    state.moveY = y;
    state.sprint = state._keys.has('ShiftLeft') || state._keys.has('ShiftRight');
  }

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (e) => {
    if (MOVE_KEYS[e.code] || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    state._keys.add(e.code);
    if (e.code === 'Space') state._queued.pass = true;
    if (e.code === 'KeyK') state._queued.shoot = true;
    if (e.code === 'KeyR') state._queued.restart = true;
    if (e.code === 'KeyP') state._queued.pause = true;
    if (e.code === 'KeyM') state._queued.mute = true;
    recomputeMove();
  });
  window.addEventListener('keyup', (e) => {
    state._keys.delete(e.code);
    recomputeMove();
  });
  window.addEventListener('blur', () => {
    state._keys.clear();
    recomputeMove();
  });

  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPoint(e.clientX, e.clientY);
    state.mouseX = p.x;
    state.mouseY = p.y;
    state.mouseActive = true;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPoint(e.clientX, e.clientY);
    state.mouseX = p.x;
    state.mouseY = p.y;
    state.mouseActive = true;
    if (e.button === 0) state._queued.shoot = true;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Drain the queue into the public edge flags. The game reads the flags,
  // acts on them, and they clear here on the next frame.
  state.update = function () {
    state.passPressed = state._queued.pass;
    state.shootPressed = state._queued.shoot;
    state.restartPressed = state._queued.restart;
    state.pausePressed = state._queued.pause;
    state.mutePressed = state._queued.mute;
    // Space doubles as the tackle lunge while defending; the game decides
    // which meaning applies from who has the ball.
    state.lungePressed = state._queued.pass;
    state._queued.pass = false;
    state._queued.shoot = false;
    state._queued.restart = false;
    state._queued.pause = false;
    state._queued.mute = false;
  };

  return state;
}
