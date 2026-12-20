// Signal tones via Web Audio. 'ambient' session mixes with Spotify instead of pausing it.

let ctx;

// Must be called from a user tap (iOS audio unlock).
export function unlock() {
  if (navigator.audioSession) navigator.audioSession.type = 'ambient';
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') ctx.resume();
}

function tone(freq, sec) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.8, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + sec);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + sec);
}

export const tick = () => tone(880, 0.15);
export const phaseChange = () => tone(1320, 0.7);
