// Tiny synthesized sound effects (WebAudio, no assets, no network).
export function createAudio(isMuted) {
  let actx = null;
  let master = null;

  function ensure() {
    if (actx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = 0.35;
      master.connect(actx.destination);
    } catch {
      return false;
    }
    return true;
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (isMuted() || !ensure()) return;
    try {
      if (actx.state === 'suspended') void actx.resume();
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, actx.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), actx.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.2, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
      o.connect(g); g.connect(master);
      o.start(); o.stop(actx.currentTime + dur + 0.02);
    } catch { /* headless / no audio device: stay silent */ }
  }
  function noise(dur, vol, freq) {
    if (isMuted() || !ensure()) return;
    try {
      if (actx.state === 'suspended') void actx.resume();
      const len = Math.floor(actx.sampleRate * dur);
      const buf = actx.createBuffer(1, len, actx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = actx.createBufferSource();
      src.buffer = buf;
      const f = actx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = freq || 900;
      const g = actx.createGain();
      g.gain.value = vol || 0.25;
      src.connect(f); f.connect(g); g.connect(master);
      src.start();
    } catch { /* silent */ }
  }

  return {
    unlock() { ensure(); },
    chop() { noise(0.09, 0.3, 700); tone(140, 0.08, 'triangle', 0.18, 70); },
    pickup() { tone(660, 0.09, 'sine', 0.16, 990); },
    place() { tone(180, 0.12, 'triangle', 0.25, 90); noise(0.06, 0.18, 500); },
    hurt() { tone(220, 0.22, 'sawtooth', 0.2, 70); },
    eat() { tone(300, 0.07, 'square', 0.1, 420); tone(420, 0.07, 'square', 0.1, 560); },
    wolfDie() { tone(160, 0.4, 'sawtooth', 0.16, 50); noise(0.25, 0.12, 400); },
    chime() { tone(523, 0.35, 'sine', 0.14); setTimeout(() => tone(784, 0.4, 'sine', 0.12), 130); },
    gameOver() { tone(330, 0.5, 'triangle', 0.2, 110); setTimeout(() => tone(220, 0.8, 'triangle', 0.18, 70), 300); },
  };
}
