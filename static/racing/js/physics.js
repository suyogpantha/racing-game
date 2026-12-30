// ===========================================================================
// physics.js — arcade-realistic formula car physics
// ===========================================================================
import * as THREE from "three";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Vehicle {
  constructor(track, opts = {}) {
    this.track = track;
    this.topSpeed = opts.topSpeed ?? 96;      // units / second
    this.accelPower = opts.accelPower ?? 52;
    this.brakePower = opts.brakePower ?? 78;
    this.maxSteerRate = opts.maxSteerRate ?? 1.85; // rad / second
    this.name = opts.name ?? "Racer";
    this.color = opts.color ?? "#ff2e4d";

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector2(0, 0);       // world velocity (x, z)
    this.heading = 0;
    this.steerVis = 0;
    this.pitch = 0;
    this.roll = 0;

    this.progress = 0;
    this.prevProgress = 0;
    this.lateral = 0;
    this.hint = 0;
    this.onRoad = true;
    this.wrongWay = false;

    this.lap = 0;
    this.finished = false;
    this.finishTime = 0;
    this.lapStartedAt = 0;
    this.bestLap = null;
    this.lastLap = null;

    this.speed = 0;
    this.wheelSpin = 0;
    this.slipAngle = 0;
  }

  reset(progress, lateral, heading) {
    const p = this.track.pointAt(progress, lateral);
    this.pos.set(p.x, 0, p.z);
    this.heading = heading ?? this.trackAngle(progress);
    this.vel.set(0, 0);
    this.speed = 0;
    this.progress = progress;
    this.prevProgress = progress;
    this.lateral = lateral;
    this.hint = this.track.nearest(this.pos, 0).index;
    this.lap = 0;
    this.finished = false;
    this.finishTime = 0;
    this.bestLap = null;
    this.lastLap = null;
    this.lapStartedAt = 0;
    this.wrongWay = false;
    this.steerVis = 0;
    this.pitch = 0;
    this.roll = 0;
  }

  /** Heading (radians) that points along the racing line at `progress`. */
  trackAngle(progress) {
    const t = this.track.tangentAt(progress);
    return Math.atan2(t.x, t.z);
  }

  get lapDisplay() {
    return Math.min(this.track.laps, this.lap + 1);
  }

  /**
   * input = { throttle: 0..1, brake: 0..1, steer: -1..1 (+ = left), handbrake: bool }
   */
  update(input, dt) {
    const track = this.track;

    // --- decompose current world velocity into car space -------------------
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = -Math.cos(this.heading), rz = Math.sin(this.heading);
    let long = this.vel.x * fx + this.vel.y * fz;
    let lat = this.vel.x * rx + this.vel.y * rz;

    // --- surface grip -------------------------------------------------------
    const absLat = Math.abs(this.lateral);
    const half = track.halfWidth;
    this.onRoad = absLat <= half + 1.0;
    const onGrass = absLat > half + 1.6;
    const onWall = absLat > track.wallOffset - 1.0;

    let vmax = this.topSpeed;
    let power = this.accelPower;
    if (onGrass) { vmax *= 0.5; power *= 0.5; }
    else if (!this.onRoad) { vmax *= 0.66; power *= 0.66; }

    // --- longitudinal forces ------------------------------------------------
    let a = 0;
    const throttle = input.throttle ?? 0;
    const brake = input.brake ?? 0;
    if (throttle > 0) {
      const remaining = clamp(1 - Math.abs(long) / vmax, 0.08, 1);
      a += power * throttle * remaining;
    }
    if (brake > 0) {
      if (long > 0.4) a -= this.brakePower * brake;
      else a -= power * 0.5 * brake;              // reverse
    }
    if (!throttle && !brake) {
      const drag = 6.5 + Math.abs(long) * (onGrass ? 0.2 : 0.075);
      a -= Math.sign(long) * drag;
      if (Math.abs(long) < 0.6) a = -long / Math.max(dt, 0.0001) * 0.5;
    }
    if (input.handbrake) a -= Math.sign(long) * 34;
    long = clamp(long + a * dt, -14, vmax * 1.06);

    // --- steering -----------------------------------------------------------
    const speedFactor = clamp(Math.abs(long) / 14, 0, 1) *
                        (1 - 0.42 * clamp(Math.abs(long) / this.topSpeed, 0, 1));
    let steerRate = this.maxSteerRate * speedFactor;
    if (input.handbrake) steerRate *= 1.4;
    if (long < 0) steerRate *= -1;
    this.heading += (input.steer ?? 0) * steerRate * dt;

    // --- lateral grip (drift) ---------------------------------------------
    let grip = this.onRoad ? 12.5 : 7.0;
    if (onGrass) grip = 5.0;
    if (input.handbrake) grip = 2.4;
    lat *= Math.exp(-grip * dt);

    // --- recompose with the new heading ------------------------------------
    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    const nrx = -Math.cos(this.heading), nrz = Math.sin(this.heading);
    this.vel.set(nfx * long + nrx * lat, nfz * long + nrz * lat);

    // --- integrate ----------------------------------------------------------
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.y * dt;

    // --- keep the car inside the barriers ----------------------------------
    const near = track.nearest(this.pos, this.hint);
    this.hint = near.index;
    this.lateral = near.lateral;
    this.progress = near.progress;

    const limit = track.wallOffset - 1.0;
    if (Math.abs(this.lateral) > limit) {
      const sign = Math.sign(this.lateral);
      const over = Math.abs(this.lateral) - limit;
      this.pos.x -= near.right.x * sign * over;
      this.pos.z -= near.right.z * sign * over;

      const inward = this.vel.x * near.right.x + this.vel.y * near.right.z;
      if (Math.sign(inward) === sign) {           // bounce off the wall
        this.vel.x -= near.right.x * inward * 1.35;
        this.vel.y -= near.right.z * inward * 1.35;
      }
      this.vel.multiplyScalar(0.72);              // scrape energy loss
      this.lateral = sign * limit;
    }

    // --- lap counting -------------------------------------------------------
    const prev = this.prevProgress;
    if (prev > 0.75 && this.progress < 0.25) {
      this.lap += 1;
      this.onLapCompleted?.();
    } else if (prev < 0.25 && this.progress > 0.75) {
      this.lap = Math.max(0, this.lap - 1);
    }
    this.prevProgress = this.progress;

    // --- telemetry ----------------------------------------------------------
    this.speed = Math.hypot(this.vel.x, this.vel.y);
    const fx2 = Math.sin(this.heading), fz2 = Math.cos(this.heading);
    const along = this.vel.x * fx2 + this.vel.y * fz2;
    this.longSpeed = along;
    const lateralSpeed = this.vel.x * -Math.cos(this.heading) + this.vel.y * Math.sin(this.heading);
    this.slipAngle = this.speed > 4 ? Math.atan2(lateralSpeed, Math.abs(along) + 0.001) : 0;

    const t = track.tangentAt(this.progress);
    this.wrongWay = this.speed > 8 && (fx2 * t.x + fz2 * t.z) < -0.35;

    this.wheelSpin += (along / 0.56) * dt;

    // --- visual lean --------------------------------------------------------
    const targetRoll = clamp(-this.slipAngle * 0.55, -0.16, 0.16);
    const targetPitch = clamp(-(a / 900), -0.06, 0.06) + clamp(long / this.topSpeed, 0, 1) * 0.012;
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 8);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 8);
    this.steerVis += ((input.steer ?? 0) * 0.42 - this.steerVis) * Math.min(1, dt * 12);
  }

  /** Fraction of the lap already driven — used for race standings. */
  get raceProgress() {
    return this.lap + this.progress;
  }
}

/** Simple overlap resolution so cars never occupy the same space. */
export function separateCars(vehicles, minDist = 4.4) {
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      const a = vehicles[i], b = vehicles[j];
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > minDist * minDist || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const overlap = (minDist - d) / 2;
      const nx = dx / d, nz = dz / d;
      a.pos.x -= nx * overlap; a.pos.z -= nz * overlap;
      b.pos.x += nx * overlap; b.pos.z += nz * overlap;
      a.vel.x -= nx * overlap * 1.4; a.vel.y -= nz * overlap * 1.4;
      b.vel.x += nx * overlap * 1.4; b.vel.y += nz * overlap * 1.4;
    }
  }
}
