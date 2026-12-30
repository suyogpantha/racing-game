// ===========================================================================
// home.js — landing page: 3D hero showroom + multiplayer room browser
// ===========================================================================
import * as THREE from "three";
import { createCar } from "./car.js";
import { fetchRooms, createRoom, lookupRoom, roomUrl } from "./net.js";

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------------
// toast
// ---------------------------------------------------------------------------
let toastTimer = null;
function toast(message, isError = false) {
  const el = $("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.toggle("is-error", isError);
  el.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2800);
}

// ---------------------------------------------------------------------------
// 3D hero showroom
// ---------------------------------------------------------------------------
function initHero() {
  const canvas = $("hero-canvas");
  if (!canvas) return;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  camera.position.set(8.5, 3.4, 9.5);

  scene.add(new THREE.HemisphereLight("#cfe4ff", "#14161f", 1.1));

  const key = new THREE.DirectionalLight("#fff3e2", 2.6);
  key.position.set(6, 10, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 40;
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -9;
  scene.add(key);

  const rimRed = new THREE.PointLight("#ff2e4d", 60, 40);
  rimRed.position.set(-6, 2.5, -5);
  scene.add(rimRed);

  const rimCyan = new THREE.PointLight("#00e5ff", 45, 40);
  rimCyan.position.set(7, 1.5, -6);
  scene.add(rimCyan);

  // showroom floor
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(7.4, 7.4, 0.4, 72),
    new THREE.MeshStandardMaterial({ color: "#0c0e16", roughness: 0.35, metalness: 0.65 })
  );
  floor.position.y = -0.2;
  floor.receiveShadow = true;
  scene.add(floor);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(7.4, 0.07, 10, 120),
    new THREE.MeshBasicMaterial({ color: "#ff2e4d" })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);

  const car = createCar("#ff2e4d", "#f5f7fa");
  car.position.y = 0.02;
  scene.add(car);

  let visible = true;
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
  observer.observe(canvas);

  const resize = () => {
    const w = canvas.clientWidth || canvas.parentElement.clientWidth;
    const h = canvas.clientHeight || canvas.parentElement.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);

  const clock = new THREE.Clock();
  const spin = { y: 0.4 };

  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    spin.y += dt * 0.32;
    car.rotation.y = spin.y;
    car.position.y = 0.02 + Math.sin(t * 1.1) * 0.05;
    car.rotation.z = Math.sin(t * 0.8) * 0.012;

    // idle wheels
    car.setWheelSpin?.(-dt * 0.6);
    car.setSteer?.(Math.sin(t * 0.7) * 0.18);

    camera.position.x = Math.cos(t * 0.16) * 11.5;
    camera.position.z = Math.sin(t * 0.16) * 11.5;
    camera.position.y = 3.6 + Math.sin(t * 0.3) * 0.5;
    camera.lookAt(0, 1.05, 0);

    ring.material.color.setHSL((t * 0.05) % 1, 0.8, 0.55);

    renderer.render(scene, camera);
  });
}

// ---------------------------------------------------------------------------
// multiplayer: create room
// ---------------------------------------------------------------------------
function initCreateRoom() {
  const picker = $("create-track-picker");
  const button = $("create-room-btn");
  const status = $("create-status");
  if (!picker || !button) return;

  let track = "coast";
  picker.addEventListener("click", (e) => {
    const chip = e.target.closest(".pick-chip");
    if (!chip) return;
    for (const c of picker.querySelectorAll(".pick-chip")) c.classList.remove("is-active");
    chip.classList.add("is-active");
    track = chip.dataset.track;
  });

  button.addEventListener("click", async () => {
    button.disabled = true;
    status.classList.remove("is-error", "is-ok");
    status.textContent = "Creating your race box…";
    try {
      const room = await createRoom(track);
      status.classList.add("is-ok");
      status.textContent = `Room ${room.code} created — opening the grid…`;
      setTimeout(() => { location.href = roomUrl(room.code); }, 450);
    } catch (err) {
      status.classList.add("is-error");
      status.textContent = "Could not create a room right now. Try again.";
      button.disabled = false;
    }
  });
}

// ---------------------------------------------------------------------------
// multiplayer: join room list
// ---------------------------------------------------------------------------
function roomItemHtml(room) {
  const label = room.track === "city" ? "Neon City GP"
    : room.track === "mountain" ? "Alpine Pass" : "Coastal Sprint";
  return `
    <div class="room-item">
      <div class="room-meta">
        <strong>${room.code}</strong>
        <span>${label} · ${room.players}/${room.max_players} racers</span>
      </div>
      <a class="btn btn-primary" href="${roomUrl(room.code)}">JOIN</a>
    </div>`;
}

function initJoinRoom() {
  const list = $("room-list");
  const refresh = $("refresh-rooms");
  const form = $("join-form");
  const input = $("join-code");
  const status = $("join-status");
  if (!list) return;

  const setStatus = (text, kind = "") => {
    if (!status) return;
    status.textContent = text;
    status.classList.toggle("is-error", kind === "error");
    status.classList.toggle("is-ok", kind === "ok");
  };

  async function loadRooms() {
    list.innerHTML = `<div class="room-loading">Loading rooms…</div>`;
    try {
      const rooms = await fetchRooms();
      if (!rooms.length) {
        list.innerHTML = `
          <div class="room-empty">
            <strong>NO ROOMS AVAILABLE</strong>
            Be the first — create a room and share the code.
          </div>`;
        return;
      }
      list.innerHTML = rooms.map(roomItemHtml).join("");
    } catch (_) {
      list.innerHTML = `
        <div class="room-empty">
          <strong>NO ROOMS AVAILABLE</strong>
          Could not reach the server — press refresh.
        </div>`;
    }
  }

  refresh?.addEventListener("click", () => {
    loadRooms();
    setStatus("Room list refreshed.");
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = (input?.value || "").trim().toUpperCase();
    if (!code) {
      setStatus("Type a room code first.", "error");
      return;
    }
    setStatus("Looking for the room…");
    try {
      const room = await lookupRoom(code);
      if (!room) {
        setStatus("No rooms available with that code.", "error");
        list.innerHTML = `
          <div class="room-empty">
            <strong>NO ROOMS AVAILABLE</strong>
            That room does not exist any more.
          </div>`;
        return;
      }
      setStatus(`Joining ${room.code}…`, "ok");
      location.href = roomUrl(room.code);
    } catch (_) {
      setStatus("Could not reach the server.", "error");
    }
  });

  loadRooms();
}

// ---------------------------------------------------------------------------
initHero();
initCreateRoom();
initJoinRoom();
