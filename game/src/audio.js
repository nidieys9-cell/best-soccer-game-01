// Sunset Cup Soccer — all sound is synthesised with WebAudio. No audio files.
// A whistle, a boot thump, a crowd swell and a UI click, each built from
// oscillators and filtered noise, so the game stays a handful of static files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    const t0 = now();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, type = 'bandpass') {
    if (!ensure() || muted) return;
    const t0 = now();
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (cheerNodes) this.stopCheer();
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** A short boot thump; harder kicks thump harder. */
    kick(power = 1) {
      tone(150 + 60 * power, 0.09, 'sine', 0.5 * power, 55);
      noise(0.06, 0.25 * power, 900, 'lowpass');
    },
    /** A soft trap tick when a player takes the ball. */
    trap() {
      tone(320, 0.05, 'triangle', 0.18, 180);
    },
    /** The referee's whistle: two short blasts, or one long one. */
    whistle(long = false) {
      if (!ensure() || muted) return;
      const blasts = long ? [[0, 0.9]] : [[0, 0.16], [0.22, 0.16]];
      for (const [at, dur] of blasts) {
        const t0 = now() + at;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(2350, t0);
        osc.frequency.setValueAtTime(2100, t0 + dur * 0.5);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
        gain.gain.setValueAtTime(0.22, t0 + dur - 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      }
    },
    /** The crowd rises after a goal and fades over a few seconds. */
    cheer() {
      if (!ensure() || muted) return;
      this.stopCheer();
      const t0 = now();
      const len = Math.floor(ctx.sampleRate * 3.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.4;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.5, t0 + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 3.2);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
      src.stop(t0 + 3.25);
      cheerNodes = { src, gain };
      // A little goal horn under the crowd.
      tone(196, 0.7, 'sawtooth', 0.12, 196);
      tone(294, 0.7, 'sawtooth', 0.1, 294);
    },
    stopCheer() {
      if (!cheerNodes) return;
      try { cheerNodes.src.stop(); } catch { /* already stopped */ }
      cheerNodes = null;
    },
    click() {
      tone(660, 0.05, 'triangle', 0.15, 520);
    },
  };
}
