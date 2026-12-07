// Sunday Strikers — sound: every effect is synthesised with WebAudio.
// One job: kick thumps, whistles and crowd cheers, with no audio files.
// Nothing here loads anything; the game runs fully offline.

/**
 * Create the sound board. Sounds only start after the first user gesture
 * (the browser's autoplay rule), so `unlock()` is called on first input.
 * M toggles mute. All effects are short oscillator/noise envelopes.
 */
export function createAudio() {
  const board = {
    muted: false,
    ctx: null,
    _noiseBuffer: null,
  };

  board.unlock = function () {
    if (board.ctx) {
      if (board.ctx.state === 'suspended') board.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      board.ctx = new AC();
      // One second of white noise, reused by every noise-based effect.
      const len = board.ctx.sampleRate;
      board._noiseBuffer = board.ctx.createBuffer(1, len, board.ctx.sampleRate);
      const data = board._noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (err) {
      board.ctx = null; // no audio on this browser; the game plays silent
    }
  };

  board.toggleMute = function () {
    board.muted = !board.muted;
    return board.muted;
  };

  // A short filtered noise burst through a low-pass, pitched down: a boot
  // meeting the ball.
  board.kick = function (power) {
    if (!board.ctx || board.muted) return;
    const t = board.ctx.currentTime;
    const src = board.ctx.createBufferSource();
    src.buffer = board._noiseBuffer;
    const filter = board.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900 + 900 * power, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.12);
    const gain = board.ctx.createGain();
    gain.gain.setValueAtTime(0.35 + 0.4 * power, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(filter).connect(gain).connect(board.ctx.destination);
    src.start(t);
    src.stop(t + 0.16);
  };

  // A referee whistle: two close high tones, the classic pea-whistle wobble
  // faked with a fast tremolo on the gain.
  board.whistle = function (blasts) {
    if (!board.ctx || board.muted) return;
    const t0 = board.ctx.currentTime;
    for (let b = 0; b < blasts; b++) {
      const t = t0 + b * 0.28;
      const osc = board.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, t);
      osc.frequency.setValueAtTime(2150, t + 0.09);
      const gain = board.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      gain.gain.setValueAtTime(0.12, t + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(gain).connect(board.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    }
  };

  // The crowd: a swell of band-passed noise that rises and falls, plus a
  // rising three-note cheer underneath. Called when a goal goes in.
  board.cheer = function () {
    if (!board.ctx || board.muted) return;
    const t = board.ctx.currentTime;
    const src = board.ctx.createBufferSource();
    src.buffer = board._noiseBuffer;
    src.loop = true;
    const filter = board.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = board.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.08, t + 2.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    src.connect(filter).connect(gain).connect(board.ctx.destination);
    src.start(t);
    src.stop(t + 2.7);
    // Three rising notes under the noise.
    [523, 659, 784].forEach((freq, i) => {
      const osc = board.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = board.ctx.createGain();
      const start = t + 0.1 + i * 0.12;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.14, start + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
      osc.connect(g).connect(board.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.75);
    });
  };

  // A soft UI click for menu keys.
  board.click = function () {
    if (!board.ctx || board.muted) return;
    const t = board.ctx.currentTime;
    const osc = board.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 660;
    const gain = board.ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain).connect(board.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  };

  return board;
}
