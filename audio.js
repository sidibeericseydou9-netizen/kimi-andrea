/* Musique douce générée (Web Audio) : nappes + clochettes + petits sons de jeu */
const Music = (() => {
  let ctx, master, reverb, on = false, muted = false;
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const chords = [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 61]];
  const bells = [74, 77, 79, 81, 84, 86];
  function impulse() {
    const len = ctx.sampleRate * 4.5, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    return b;
  }
  function pad(notes) {
    const t = ctx.currentTime, dur = 9;
    notes.forEach((n, i) => [-6, 6].forEach(det => {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = hz(n); o.detune.value = det;
      f.type = 'lowpass'; f.frequency.value = 900;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + 3 + i * .3); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(f); f.connect(g); g.connect(master); g.connect(reverb); o.start(t); o.stop(t + dur + .2);
    }));
  }
  function bell(note, vol) {
    const t = ctx.currentTime, n = note || bells[(Math.random() * bells.length) | 0];
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
    o.frequency.value = hz(n); o2.frequency.value = hz(n) * 2.76; g2.gain.value = .12;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .07, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 3.6);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(master); g.connect(reverb);
    o.start(t); o2.start(t); o.stop(t + 3.8); o2.stop(t + 3.8);
  }
  let ci = 0, timers = [];
  const loop = () => { if (!on) return; pad(chords[ci++ % chords.length]); timers.push(setTimeout(loop, 8200)); };
  const bellLoop = () => { if (!on) return; if (Math.random() < .75) bell(); timers.push(setTimeout(bellLoop, 1800 + Math.random() * 3200)); };
  return {
    start() {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
        reverb = ctx.createConvolver(); reverb.buffer = impulse();
        const rg = ctx.createGain(); rg.gain.value = .9; reverb.connect(rg); rg.connect(master);
        master.gain.linearRampToValueAtTime(.55, ctx.currentTime + 6);
        on = true; if (ctx.resume) ctx.resume(); loop(); setTimeout(bellLoop, 2500);
      } catch (e) {}
    },
    chime(note) { if (ctx && !muted) try { bell(note || 86, .12); setTimeout(() => bell((note || 86) - 5, .08), 140); } catch (e) {} },
    blip() {
      if (!ctx || muted) return;
      try {
        const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = 900 + Math.random() * 400;
        g.gain.setValueAtTime(.015, t); g.gain.exponentialRampToValueAtTime(.0001, t + .07);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + .08);
      } catch (e) {}
    },
    toggle() {
      if (!ctx) return muted;
      muted = !muted; master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(muted ? 0 : .55, ctx.currentTime + .6);
      return muted;
    }
  };
})();
