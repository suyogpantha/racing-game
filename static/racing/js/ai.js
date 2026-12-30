// ===========================================================================
// ai.js — computer controlled rivals
// ===========================================================================

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function wrapAngle(a) {
  return ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
}

const AI_COLORS = [
  ["#00e5ff", "#062b33"],
  ["#b6ff3d", "#1d2b06"],
  ["#ffcf4d", "#332406"],
  ["#b06bff", "#22103a"],
];

export function aiColor(index) {
  return AI_COLORS[index % AI_COLORS.length];
}

export class AIDriver {
  constructor(vehicle, opts = {}) {
    this.v = vehicle;
    this.skill = opts.skill ?? 0.92;          // 0..1 top speed multiplier
    this.lane = opts.lane ?? 0;               // lateral offset from the racing line
    this.latAccel = opts.latAccel ?? 46;      // cornering capability
    this.aggression = opts.aggression ?? 0.5;
    this.seed = Math.random() * 100;
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
  }

  update(dt, elapsed, vehicles) {
    const v = this.v;
    const track = v.track;

    // -- pure pursuit steering ---------------------------------------------
    const speedRatio = clamp(v.speed / v.topSpeed, 0, 1);
    const lookahead = 0.010 + speedRatio * 0.014;
    const wobble = Math.sin(elapsed * 0.7 + this.seed) * 0.6;
    const aim = track.pointAt(v.progress + lookahead, this.lane + wobble);
    const dx = aim.x - v.pos.x;
    const dz = aim.z - v.pos.z;
    const desired = Math.atan2(dx, dz);
    const error = wrapAngle(desired - v.heading);
    this.steer = clamp(error * 3.0, -1, 1);

    // -- corner speed -------------------------------------------------------
    let worst = 0;
    for (let k = 1; k <= 26; k += 4) {
      worst = Math.max(worst, track.curvatureAt(v.progress + k * 0.0016));
    }
    const targetSpeed = clamp(
      Math.sqrt(this.latAccel / Math.max(worst, 1e-4)),
      24,
      v.topSpeed * this.skill
    );

    this.throttle = 0;
    this.brake = 0;
    if (v.longSpeed < targetSpeed) {
      this.throttle = 1;
    } else if (v.longSpeed > targetSpeed * 1.03) {
      this.brake = clamp((v.longSpeed - targetSpeed) / 14, 0.25, 1);
    }

    // -- traffic avoidance --------------------------------------------------
    if (vehicles) {
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      for (const other of vehicles) {
        if (other === v) continue;
        const ox = other.pos.x - v.pos.x;
        const oz = other.pos.z - v.pos.z;
        const ahead = ox * fx + oz * fz;
        if (ahead <= 0 || ahead > 22) continue;
        const side = ox * -Math.cos(v.heading) + oz * Math.sin(v.heading);
        if (Math.abs(side) > 3.4) continue;
        // car ahead -> ease off and steer around
        this.throttle *= 0.55;
        if (ahead < 11) this.brake = Math.max(this.brake, 0.55);
        const dir = side >= 0 ? -1 : 1;
        this.steer = clamp(this.steer + dir * (1 - ahead / 22) * 0.9, -1, 1);
      }
    }

    // occasional small lift for character
    if (Math.sin(elapsed * 0.25 + this.seed * 3) > 0.995) {
      this.throttle *= 0.4;
    }

    return {
      throttle: this.throttle,
      brake: this.brake,
      steer: this.steer,
      handbrake: false,
    };
  }
}
