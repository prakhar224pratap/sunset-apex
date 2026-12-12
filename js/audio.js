// Sound, made in the browser: an engine that follows the revs, tyre screech in drifts and
// a few beeps. Off until you press M, so the page never makes noise unasked.
let ctx = null, master, engine, engine2, filter, engineGain, screechGain;

function start() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  filter.connect(engineGain).connect(master);
  engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  engine2 = ctx.createOscillator();
  engine2.type = 'square';
  const g2 = ctx.createGain();
  g2.gain.value = 0.4;
  engine.connect(filter);
  engine2.connect(g2).connect(filter);
  engine.start();
  engine2.start();

  // a second of noise, looped, through a band-pass: tyres
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1900;
  band.Q.value = 4;
  screechGain = ctx.createGain();
  screechGain.gain.value = 0;
  noise.connect(band).connect(screechGain).connect(master);
  noise.start();
}

export const sound = {
  on: false,
  set(on) {
    this.on = on;
    if (on && !ctx) start();
    if (!ctx) return;
    if (on) ctx.resume(); else ctx.suspend();
  },
  // rpm 0..8, how loud the engine is (0 in menus)
  engine(rpm, load, drifting) {
    if (!this.on || !ctx) return;
    const t = ctx.currentTime;
    const f = 38 + rpm * 17;
    engine.frequency.setTargetAtTime(f, t, 0.05);
    engine2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    filter.frequency.setTargetAtTime(500 + rpm * 160, t, 0.08);
    engineGain.gain.setTargetAtTime(load ? 0.09 : 0, t, 0.1);
    screechGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.04);
  },
  beep(freq = 660, dur = 0.12, type = 'square') {
    if (!this.on || !ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(master);
    o.start();
    o.stop(ctx.currentTime + dur);
  },
};
