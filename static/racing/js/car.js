// ===========================================================================
// car.js — procedural formula car model
// ===========================================================================
import * as THREE from "three";

const TIRE_MAT = new THREE.MeshStandardMaterial({ color: "#101114", roughness: 0.92, metalness: 0.05 });
const CARBON_MAT = new THREE.MeshStandardMaterial({ color: "#15171d", roughness: 0.45, metalness: 0.55 });
const RIM_MAT = new THREE.MeshStandardMaterial({ color: "#c9ced8", roughness: 0.3, metalness: 0.85 });
const GLASS_MAT = new THREE.MeshStandardMaterial({ color: "#05070c", roughness: 0.15, metalness: 0.9 });

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build a formula car.
 * The model faces +Z, wheels are 0.55 units in radius (ground level = y 0).
 */
export function createCar(color = "#ff2e4d", accent = "#ffffff") {
  const group = new THREE.Group();

  // PBR car paint: metallic base + clearcoat lacquer
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.3, metalness: 0.7,
    clearcoat: 1.0, clearcoatRoughness: 0.08,
    envMapIntensity: 1.2,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accent, roughness: 0.34, metalness: 0.55,
    clearcoat: 0.9, clearcoatRoughness: 0.12,
    envMapIntensity: 1.1,
  });

  const car = new THREE.Group();
  group.add(car);

  // floor plank
  car.add(box(1.7, 0.14, 4.5, CARBON_MAT, 0, 0.24, 0));

  // survival cell / monocoque
  const cell = box(1.05, 0.55, 2.4, bodyMat, 0, 0.58, -0.25);
  car.add(cell);

  // nose cone
  const nose = box(0.52, 0.34, 1.7, bodyMat, 0, 0.5, 1.75);
  car.add(nose);
  const noseTip = box(0.34, 0.2, 0.7, accentMat, 0, 0.44, 2.55);
  car.add(noseTip);

  // sidepods
  for (const side of [-1, 1]) {
    const pod = box(0.5, 0.5, 1.9, bodyMat, side * 0.75, 0.55, -0.35);
    car.add(pod);
    const inlet = box(0.12, 0.36, 0.5, CARBON_MAT, side * 1.0, 0.58, 0.5);
    car.add(inlet);
    // floor edge
    car.add(box(0.16, 0.1, 3.6, CARBON_MAT, side * 0.92, 0.3, -0.2));
  }

  // engine cover + taper
  car.add(box(0.66, 0.5, 1.7, bodyMat, 0, 0.86, -1.05));
  const taper = box(0.4, 0.34, 1.1, bodyMat, 0, 0.74, -1.95);
  car.add(taper);
  // airbox
  car.add(box(0.4, 0.36, 0.7, accentMat, 0, 1.12, -0.65));

  // cockpit + driver
  car.add(box(0.7, 0.2, 0.9, GLASS_MAT, 0, 0.84, 0.15));
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14), accentMat);
  helmet.position.set(0, 1.0, 0.05);
  helmet.castShadow = true;
  car.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.262, 18, 10, 0, Math.PI * 2, 0.6, 0.5), GLASS_MAT);
  visor.position.copy(helmet.position);
  visor.rotation.x = -0.35;
  car.add(visor);

  // halo
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.05, 8, 22, Math.PI),
    CARBON_MAT
  );
  halo.position.set(0, 1.0, 0.28);
  halo.rotation.x = Math.PI / 2;
  halo.rotation.z = Math.PI;
  car.add(halo);
  const haloPost = box(0.07, 0.3, 0.07, CARBON_MAT, 0, 1.06, 0.62);
  car.add(haloPost);

  // front wing
  const fw = box(2.0, 0.08, 0.6, accentMat, 0, 0.22, 2.45);
  car.add(fw);
  car.add(box(1.85, 0.07, 0.4, CARBON_MAT, 0, 0.36, 2.32));
  for (const side of [-1, 1]) {
    car.add(box(0.07, 0.3, 0.7, bodyMat, side * 1.0, 0.36, 2.4));
  }

  // rear wing
  const rw = box(1.7, 0.09, 0.5, accentMat, 0, 1.16, -2.15);
  car.add(rw);
  car.add(box(1.55, 0.08, 0.4, CARBON_MAT, 0, 0.96, -2.2));
  for (const side of [-1, 1]) {
    car.add(box(0.07, 0.5, 0.75, bodyMat, side * 0.86, 1.04, -2.15));
  }
  // wing supports
  car.add(box(0.1, 0.5, 0.1, CARBON_MAT, -0.3, 0.85, -2.1));
  car.add(box(0.1, 0.5, 0.1, CARBON_MAT, 0.3, 0.85, -2.1));

  // diffuser + rain light
  car.add(box(1.5, 0.22, 0.5, CARBON_MAT, 0, 0.3, -2.2));
  const light = box(0.16, 0.16, 0.08, new THREE.MeshStandardMaterial({
    color: "#ff2e4d", emissive: "#ff2e4d", emissiveIntensity: 2,
  }), 0, 0.7, -2.3);
  car.add(light);

  // ---- wheels ------------------------------------------------------------
  const wheels = [];
  const frontWheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.44, 22);
  const rimGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.46, 16);

  const makeWheel = (x, z, isFront) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.56, z);
    const spinner = new THREE.Group();
    pivot.add(spinner);

    const tire = new THREE.Mesh(wheelGeo, TIRE_MAT);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    spinner.add(tire);

    const rim = new THREE.Mesh(rimGeo, RIM_MAT);
    rim.rotation.z = Math.PI / 2;
    spinner.add(rim);

    // sidewall lettering hint
    const wall = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.05, 6, 20),
      new THREE.MeshStandardMaterial({ color: "#2a2d34", roughness: 0.8 })
    );
    wall.rotation.y = Math.PI / 2;
    wall.position.x = x > 0 ? 0.2 : -0.2;
    spinner.add(wall);

    group.add(pivot);
    const entry = { pivot, spinner, isFront };
    wheels.push(entry);
    if (isFront) frontWheels.push(entry);
    return entry;
  };

  makeWheel(-1.0, 1.5, true);
  makeWheel(1.0, 1.5, true);
  makeWheel(-1.05, -1.55, false);
  makeWheel(1.05, -1.55, false);

  group.userData.wheels = wheels;
  group.userData.frontWheels = frontWheels;
  group.userData.body = car;
  group.userData.setColor = (c) => bodyMat.color.set(c);

  group.setSteer = (angle) => {
    for (const w of frontWheels) w.pivot.rotation.y = angle;
  };
  group.setWheelSpin = (delta) => {
    for (const w of wheels) w.spinner.rotation.x += delta;
  };
  group.setLean = (pitch, roll) => {
    car.rotation.x = pitch;
    car.rotation.z = roll;
  };
  group.setBodyTilt = (pitch, roll) => {
    group.rotation.set(pitch, group.rotation.y, roll, "YXZ");
  };

  return group;
}

/** Simple dark blob used under cars when real-time shadows are unavailable. */
export function createBlobShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 7),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}
