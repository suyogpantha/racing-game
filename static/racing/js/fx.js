// ===========================================================================
// fx.js — post-processing, HDRI-style IBL, particles, volumetric haze
// ===========================================================================
import * as THREE from "three";
import { EffectComposer } from "../vendor/postprocessing/EffectComposer.js";
import { RenderPass } from "../vendor/postprocessing/RenderPass.js";
import { ShaderPass } from "../vendor/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "../vendor/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "../vendor/postprocessing/OutputPass.js";

// --- colour grading ---------------------------------------------------------
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.02 },
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uVignette: { value: 0.3 },
    uAberration: { value: 0.0016 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uSaturation, uContrast, uVignette, uAberration;
    uniform vec3 uLift, uGain;
    varying vec2 vUv;

    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);

      // subtle chromatic aberration, stronger at the edges
      vec2 off = c * r2 * uAberration * 40.0;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;

      // lift / gain
      col = col * uGain + uLift * (1.0 - col);

      // contrast around mid grey
      col = (col - 0.5) * uContrast + 0.5;

      // saturation
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // vignette
      col *= 1.0 - uVignette * smoothstep(0.18, 0.72, r2);

      gl_FragColor = vec4(col, 1.0);
    }`,
};

/**
 * Full post chain: HDR render -> bloom -> colour grade -> tone map + sRGB.
 */
export function createComposer(renderer, scene, camera, theme = {}) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    theme.neon ? 0.55 : 0.32,   // strength — neon city glows more
    0.75,                        // radius
    0.82                         // threshold
  );
  composer.addPass(bloom);

  const grade = new ShaderPass(GradeShader);
  grade.uniforms.uSaturation.value = theme.neon ? 1.22 : 1.2;
  grade.uniforms.uContrast.value = theme.neon ? 1.06 : 1.12;
  grade.uniforms.uVignette.value = theme.neon ? 0.32 : 0.26;
  grade.uniforms.uLift.value.set(theme.neon ? 0.035 : 0.008, theme.neon ? 0.03 : 0.008, theme.neon ? 0.06 : 0.014);
  if (theme.gradeGain) grade.uniforms.uGain.value.set(...theme.gradeGain);
  composer.addPass(grade);

  composer.addPass(new OutputPass());
  return composer;
}

// --- HDRI-style image based lighting ---------------------------------------
/**
 * Builds a PMREM environment from the theme's sky gradient so every PBR
 * material gets real image-based reflections (no HDR file needed).
 */
export function buildEnvironment(renderer, theme) {
  const w = 128, h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(0.5, theme.skyBottom);
  grad.addColorStop(0.52, theme.ground || "#20242c");
  grad.addColorStop(1, theme.groundFar || "#14171c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // warm sun disc for a bright specular kick
  const sun = ctx.createRadialGradient(w * 0.7, h * 0.22, 1, w * 0.7, h * 0.22, h * 0.2);
  sun.addColorStop(0, "#ffffff");
  sun.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  pmrem.dispose();
  tex.dispose();
  return env;
}

// --- particle system --------------------------------------------------------
const PARTICLE_VERT = /* glsl */`
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (320.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }`;

const PARTICLE_FRAG = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float m = smoothstep(0.5, 0.05, length(d));
    gl_FragColor = vec4(vColor, vAlpha * m);
  }`;

/**
 * Ambient drift particles (dust / embers / sea spray) plus burst effects
 * (tyre smoke, sparks). One draw call per layer.
 */
export class ParticleSystem {
  constructor(scene, theme = {}, count = 420) {
    this.theme = theme;
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.color = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.mode = new Uint8Array(count);        // 0 = ambient, 1 = burst
    this.cursor = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1));
    geo.setAttribute("aColor", new THREE.BufferAttribute(this.color, 3));
    geo.setDrawRange(0, count);

    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: theme.neon ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);

    const base = new THREE.Color(theme.neon ? "#7de9ff" : "#ffffff");
    for (let i = 0; i < count; i++) this._spawnAmbient(i, base);
  }

  _spawnAmbient(i, base) {
    const t = this.theme;
    const r = 40 + Math.random() * 120;
    const a = Math.random() * Math.PI * 2;
    this.pos[i * 3] = Math.cos(a) * r;
    this.pos[i * 3 + 1] = 0.5 + Math.random() * (t.neon ? 26 : 14);
    this.pos[i * 3 + 2] = Math.sin(a) * r;
    this.vel[i * 3] = (Math.random() - 0.5) * 1.6;
    this.vel[i * 3 + 1] = 0.2 + Math.random() * 0.7;
    this.vel[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
    this.size[i] = 0.35 + Math.random() * (t.neon ? 0.9 : 0.6);
    this.maxLife[i] = this.life[i] = 6 + Math.random() * 8;
    this.mode[i] = 0;
    const c = base.clone().lerp(new THREE.Color(t.neon ? "#00e5ff" : t.fog || "#ffffff"), Math.random() * 0.6);
    this.color[i * 3] = c.r; this.color[i * 3 + 1] = c.g; this.color[i * 3 + 2] = c.b;
    this.alpha[i] = 0.15 + Math.random() * 0.3;
  }

  /** Smoke puff at a car's rear wheels (grey) or sparks on wall contact. */
  burst(x, y, z, vx, vz, kind = "smoke") {
    const n = kind === "spark" ? 6 : 4;
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      this.mode[i] = 1;
      this.pos[i * 3] = x + (Math.random() - 0.5) * 1.4;
      this.pos[i * 3 + 1] = y + 0.3 + Math.random() * 0.6;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 1.4;
      this.vel[i * 3] = vx * 0.3 + (Math.random() - 0.5) * 3;
      this.vel[i * 3 + 1] = 1.2 + Math.random() * 2.4;
      this.vel[i * 3 + 2] = vz * 0.3 + (Math.random() - 0.5) * 3;
      this.size[i] = kind === "spark" ? 0.5 : 1.6 + Math.random() * 1.8;
      this.maxLife[i] = this.life[i] = kind === "spark" ? 0.5 : 1.1 + Math.random() * 0.7;
      const c = kind === "spark"
        ? new THREE.Color(Math.random() > 0.5 ? "#ffd257" : "#ff8a3c")
        : new THREE.Color("#9aa0ad");
      this.color[i * 3] = c.r; this.color[i * 3 + 1] = c.g; this.color[i * 3 + 2] = c.b;
      this.alpha[i] = kind === "spark" ? 0.95 : 0.5;
    }
  }

  update(dt, camera) {
    if (dt <= 0) return;
    const cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        if (this.mode[i] === 0) this._spawnAmbient(i, new THREE.Color("#ffffff"));
        else this.alpha[i] = 0;
        continue;
      }
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.mode[i] === 1) {
        this.vel[i3 + 1] -= 3.5 * dt;             // gravity on bursts
        this.alpha[i] *= 1 - dt * 1.6;
      } else {
        // keep ambient drifters near the camera
        const dx = this.pos[i3] - cx, dz = this.pos[i3 + 2] - cz;
        if (dx * dx + dz * dz > 170 * 170) {
          const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 90;
          this.pos[i3] = cx + Math.cos(a) * r;
          this.pos[i3 + 2] = cz + Math.sin(a) * r;
          this.pos[i3 + 1] = 0.5 + Math.random() * 14;
        }
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aAlpha.needsUpdate = true;
    this.points.geometry.attributes.aColor.needsUpdate = true;
    this.points.geometry.attributes.aSize.needsUpdate = true;
  }
}

// --- volumetric haze --------------------------------------------------------
/**
 * Cheap "volumetric fog": exponential distance fog plus soft additive haze
 * slabs hovering just above the ground that catch the sun.
 */
export function addVolumetricFog(scene, theme) {
  const density = 1.7 / (theme.fogFar || 900);
  scene.fog = new THREE.FogExp2(theme.fog, density);

  const makeSlab = (color, opacity) => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, color, transparent: true, opacity,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  };

  const slabs = new THREE.Group();
  const hazeColor = new THREE.Color(theme.neon ? "#2a1e5e" : theme.fog);
  for (let i = 0; i < 7; i++) {
    const slab = makeSlab(hazeColor, theme.neon ? 0.16 : 0.06);
    const a = (i / 7) * Math.PI * 2;
    const r = 260 + Math.random() * 220;
    slab.position.set(Math.cos(a) * r, 8 + Math.random() * 16, Math.sin(a) * r);
    slab.scale.set(320 + Math.random() * 260, 60 + Math.random() * 50, 1);
    slab.userData.baseY = slab.position.y;
    slab.userData.phase = Math.random() * Math.PI * 2;
    slabs.add(slab);
  }
  slabs.name = "haze";
  scene.add(slabs);
  return slabs;
}

/** Gentle drift for the haze slabs — call each frame. */
export function updateHaze(slabs, elapsed) {
  if (!slabs) return;
  for (const slab of slabs.children) {
    slab.position.y = slab.userData.baseY + Math.sin(elapsed * 0.25 + slab.userData.phase) * 3;
    slab.rotation.z = Math.sin(elapsed * 0.1 + slab.userData.phase) * 0.05;
  }
}
