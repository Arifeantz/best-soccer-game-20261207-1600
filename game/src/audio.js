// Every sound in Harbour Cup is synthesised with WebAudio — no audio files,
// no network. A kick is a filtered thump, a whistle is two square tones, and
// a goal is a swell of filtered noise: the crowd roaring.
export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // A low looped noise bed for the crowd murmur, kept very quiet.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.012;
      src.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(master);
      src.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function thump(power) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.5 * power, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  function blip(freq) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  function whistle(blasts) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime;
    blasts.forEach((dur, i) => {
      const t = t0 + i * (dur + 0.18);
      const osc = c.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 2350;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.02);
      gain.gain.setValueAtTime(0.09, t + dur - 0.03);
      gain.gain.linearRampToValueAtTime(0.0001, t + dur);
      // A tremolo makes it sound like a pea whistle, not a beep.
      const lfo = c.createOscillator();
      lfo.frequency.value = 32;
      const lfoGain = c.createGain();
      lfoGain.gain.value = 0.04;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      lfo.start(t);
      lfo.stop(t + dur + 0.02);
    });
  }

  // The crowd roar on a goal: noise swells, holds, then falls away.
  function cheer() {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    if (crowdGain) {
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
      crowdGain.gain.linearRampToValueAtTime(0.22, t + 0.25);
      crowdGain.gain.linearRampToValueAtTime(0.05, t + 1.6);
      crowdGain.gain.linearRampToValueAtTime(0.012, t + 3.2);
    }
    // A rising whistle of delight layered over the noise.
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.linearRampToValueAtTime(940, t + 0.5);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.05, t + 0.3);
    gain.gain.linearRampToValueAtTime(0.0001, t + 1.1);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 1.2);
  }

  return {
    unlock,
    kick(power) { thump(Math.min(1, 0.35 + power * 0.65)); },
    pass() { thump(0.45); },
    bounce() { thump(0.3); },
    ui() { blip(660); },
    whistle,
    cheer,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
}
