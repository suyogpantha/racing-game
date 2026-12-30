// Procedural formula-car audio — no asset files, everything synthesised.
//
//   engine  : detuned saw/square stack through a low-pass, pitch tracks RPM
//   intake   : filtered noise that opens up with throttle
//   wind     : quiet noise bed scaled by speed
//   skid     : band-passed noise gated by tyre slip / off-road
//   impact   : short noise burst with a fast decay
//
// Browsers block audio until a gesture, so the context is created lazily and
// resumed on the first key/pointer event.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// gear ratios (speed window in m/s where each gear sits)
const GEARS = [
  [0, 16],
  [14, 30],
  [27, 45],
  [42, 62],
  [58, 78],
  [74, 100],
];

export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.enabled = true;
    this._rpm = 1200;
    this._lastUnlock = 0;
    this._skidGain = 0;
    this._bound = false;
  }

  // call once at startup; safe to call repeatedly
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      this.enabled = false;
      return;
    }
    try {
      this._build(new AC());
    } catch (e) {
      this.enabled = false;
      console.warn("audio init failed", e);
    }
  }

  // attach global gesture listeners (first keydown / click / touch)
  attach() {
    if (this._bound) return;
    this._bound = true;
    const go = () => {
      this.unlock();
      if (this.ctx && this.ctx.state === "running") {
        window.removeEventListener("keydown", go);
        window.removeEventListener("pointerdown", go);
      }
    };
    window.addEventListener("keydown", go);
    window.addEventListener("pointerdown", go);
  }

  _build(ctx) {
    this.ctx = ctx;
    const now = ctx.currentTime;

    // master -------------------------------------------------------------
    this.master = ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(ctx.destination);

    // a gentle limiter so stacked layers never clip
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.knee.value = 20;
    this.comp.ratio.value = 6;
    this.comp.attack.value = 0.003;
    this.comp.release.value = 0.25;
    this.comp.connect(this.master);

    // engine: two detuned saws + a square an octave down ------------------
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineGain.connect(this.comp);

    this.engineLP = ctx.createBiquadFilter();
    this.engineLP.type = "lowpass";
    this.engineLP.frequency.value = 900;
    this.engineLP.Q.value = 1.4;
    this.engineLP.connect(this.engineGain);

    const mk = (type, detune, gain) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = 80;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = gain;
      o.connect(g);
      g.connect(this.engineLP);
      o.start(now);
      return o;
    };
    this.oscA = mk("sawtooth", -7, 0.5);
    this.oscB = mk("sawtooth", +9, 0.5);
    this.oscC = mk("square", 0, 0.28); // sub / body
    this.oscD = mk("square", +1200, 0.12); // edge / exhaust bite

    // exhaust rasp: a fifth-ish higher saw, quieter, opens with rpm
    this.oscE = mk("sawtooth", +702, 0.10);

    // intake + wind noise ------------------------------------------------
    const noiseBuf = this._noise(2.0);
    const mkNoise = (type, freq, q, gain) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(f);
      f.connect(g);
      g.connect(this.comp);
      src.start(now);
      return { src, f, g };
    };
    this.intake = mkNoise("bandpass", 700, 1.1, 0.0); // revving induction
    this.wind = mkNoise("highpass", 2200, 0.7, 0.0); // speed rush
    this.skid = mkNoise("bandpass", 1400, 2.2, 0.0); // tyre scrub

    // impact one-shot ----------------------------------------------------
    this.impactSrc = ctx.createBufferSource();
    this.impactSrc.buffer = this._noise(0.5);
    this.impactSrc.loop = false;
    this.impactLP = ctx.createBiquadFilter();
    this.impactLP.type = "lowpass";
    this.impactLP.frequency.value = 1200;
    this.impactGain = ctx.createGain();
    this.impactGain.gain.value = 0;
    this.impactSrc.connect(this.impactLP);
    this.impactLP.connect(this.impactGain);
    this.impactGain.connect(this.comp);
    this.impactSrc.start(now);

    this.ready = true;
    // fade the master in
    this.master.gain.setTargetAtTime(0.9, now, 0.4);
  }

  _noise(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ------------------------------------------------------------- one-shots
  playImpact(strength = 1) {
    if (!this.ready || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = clamp(strength, 0.15, 1);
    this.impactLP.frequency.cancelScheduledValues(t);
    this.impactLP.frequency.setValueAtTime(400 + 2600 * s, t);
    this.impactLP.frequency.exponentialRampToValueAtTime(180, t + 0.3);
    this.impactGain.gain.cancelScheduledValues(t);
    this.impactGain.gain.setValueAtTime(0.0001, t);
    this.impactGain.gain.linearRampToValueAtTime(0.9 * s, t + 0.005);
    this.impactGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    try {
      this.impactSrc.stop(t + 0.5);
      this.impactSrc.start(t);
    } catch (e) {
      /* already scheduled */
    }
  }

  // ---------------------------------------------------------------- update
  /**
   * @param {object} s
   *   speed    m/s
   *   throttle 0..1
   *   brake    0..1
   *   slip     |slipAngle| rad
   *   onRoad   bool
   *   drifting bool (handbrake)
   *   rolling  bool — car is free to move (not in countdown/lobby)
   */
  update(s) {
    if (!this.ready || !this.enabled) return;
    const ctx = this.ctx;
    if (ctx.state !== "running") return;
    const t = ctx.currentTime;

    const speed = Math.max(0, s.speed || 0);
    const throttle = clamp(s.throttle || 0, 0, 1);
    const brake = clamp(s.brake || 0, 0, 1);
    const rolling = s.rolling !== false;

    // --- gear + rpm ------------------------------------------------------
    let gear = 0;
    for (let i = 0; i < GEARS.length; i++) {
      if (speed >= GEARS[i][0]) gear = i;
    }
    const [lo, hi] = GEARS[gear];
    const inGear = clamp((speed - lo) / Math.max(1, hi - lo), 0, 1);
    // idle ~ 4000 rpm, redline ~ 13500; short-shift feel between gears
    let targetRpm = 3800 + inGear * 9600 + throttle * 900;
    if (!rolling) targetRpm = 3800 + throttle * 5200;
    // rev on downshift / braking blip
    targetRpm += brake * 1400;
    // rpm falls quickly when coasting
    if (!throttle && speed > 1) targetRpm *= 0.82;
    this._rpm += (targetRpm - this._rpm) * 0.14;
    const rpm = clamp(this._rpm, 700, 14000);

    // engine fundamental: ~2.2 Hz per rpm → 15.4 Hz at idle .. 308 Hz at
    // redline (V8-ish firing frequency), plus the square layer an octave down
    const f = (rpm / 60) * 2.2;
    const set = (o, mul, det) => {
      o.frequency.setTargetAtTime(f * mul, t, 0.03);
      if (det != null) o.detune.setTargetAtTime(det, t, 0.05);
    };
    set(this.oscA, 1);
    set(this.oscB, 1);
    set(this.oscC, 0.5);
    set(this.oscD, 2);
    set(this.oscE, 1.5);

    // low-pass opens with rpm + throttle (that "engine note brightens" feel)
    this.engineLP.frequency.setTargetAtTime(
      500 + (rpm / 14000) * 4200 + throttle * 900,
      t,
      0.06
    );

    // engine volume: load-dependent — louder on throttle, dips on shift
    const load = 0.35 + throttle * 0.65;
    const revShape = 0.5 + (rpm / 14000) * 0.5;
    this.engineGain.gain.setTargetAtTime(
      rolling ? 0.34 * load * revShape : 0.18,
      t,
      0.05
    );

    // intake roar scales with throttle + rpm
    this.intake.g.gain.setTargetAtTime(throttle * 0.10 * (rpm / 12000), t, 0.08);
    this.intake.f.frequency.setTargetAtTime(500 + rpm * 0.11, t, 0.08);

    // wind rush
    this.wind.g.gain.setTargetAtTime(clamp(speed / 95, 0, 1) * 0.05, t, 0.15);

    // --- tyres -----------------------------------------------------------
    const slip = Math.abs(s.slip || 0);
    const scrub =
      (s.onRoad === false ? 0.55 : 0) +
      clamp((slip - 0.10) * 2.4, 0, 1) * 0.9 +
      (s.drifting ? 0.5 : 0);
    const skidTarget = clamp(scrub, 0, 1) * clamp(speed / 12, 0, 1) * 0.5;
    this._skidGain += (skidTarget - this._skidGain) * 0.12;
    this.skid.g.gain.setTargetAtTime(this._skidGain, t, 0.05);
    this.skid.f.frequency.setTargetAtTime(1100 + slip * 2600, t, 0.08);

    // master: duck while the countdown holds the cars
    this.master.gain.setTargetAtTime(rolling ? 0.9 : 0.55, t, 0.2);
  }

  // silence everything (tab hidden / race over)
  duck(on) {
    if (!this.ready) return;
    this.master.gain.setTargetAtTime(on ? 0.0 : 0.9, this.ctx.currentTime, 0.3);
  }

  setMuted(muted) {
    if (!this.ready) return;
    this.master.gain.setTargetAtTime(
      muted ? 0.0 : 0.9,
      this.ctx.currentTime,
      0.1
    );
  }
}

export const raceAudio = new RaceAudio();
