// ===========================================================================
// game.js — SUYOG Formula 3D (single player + multiplayer)
// ===========================================================================
import * as THREE from "three";
import { Track, TRACK_DEFS, buildTrackScene } from "./track.js";
import { createCar } from "./car.js";
import { Vehicle, separateCars } from "./physics.js";
import { AIDriver, aiColor } from "./ai.js";
import { HUD, Minimap, formatTime, formatClock } from "./hud.js";
import { RoomSocket, randomPlayerId, randomRacerName, colorForIndex } from "./net.js";
import { createComposer, buildEnvironment, ParticleSystem, addVolumetricFog, updateHaze } from "./fx.js";
import { raceAudio } from "./audio.js";

const config = JSON.parse(document.getElementById("game-config").textContent);
const hud = new HUD();

const IDLE_INPUT = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const AI_SETUP = [
  { name: "Nova", skill: 0.955, lane: -3.4 },
  { name: "Comet", skill: 0.93, lane: 3.2 },
  { name: "Turbo", skill: 0.905, lane: -1.2 },
  { name: "Vortex", skill: 0.88, lane: 4.4 },
  { name: "Phantom", skill: 0.86, lane: -4.6 },
];

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

class Game {
  constructor(cfg) {
    this.cfg = cfg;
    this.mode = cfg.mode;                     // singleplayer | multiplayer
    this.isMulti = this.mode === "multiplayer";
    this.trackId = cfg.track;
    this.laps = cfg.laps || 3;

    this.vehicles = [];
    this.ais = [];
    this.remote = new Map();                  // player_id -> Vehicle
    this.phase = "loading";                   // loading | lobby | countdown | racing | finished
    this.elapsed = 0;
    this.raceStart = 0;
    this.lapStart = 0;
    this.lastTime = performance.now();
    this.countdownEnd = 0;
    this.cameraMode = 0;
    this.cameraModes = ["CHASE", "COCKPIT", "WIDE"];
    this.keys = {};
    this.touch = { throttle: 0, brake: 0, steer: 0 };
    this.paused = false;
    this.finishedShown = false;
    this.lastSend = 0;
    this.playerId = randomPlayerId();
    this.playerName = randomRacerName();
    this.playerColor = colorForIndex(Math.floor(Math.random() * 8));
    this.results = [];
    this.hostId = null;
    this.standingsPos = 1;
    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();

    // procedural engine / tyre audio (unlocked on first key or pointer)
    this.audio = raceAudio;
    this.audio.attach();
    this._lastImpact = 0;
    this._prevSpeed = 0;
  }

  // ---------------------------------------------------------------- set-up
  async init() {
    const canvas = document.getElementById("race-canvas");
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.5, 4200);
    this.camera.position.set(0, 40, 90);

    hud.setLoading(15, "BUILDING THE CIRCUIT&hellip;");
    await nextFrame();

    this.track = new Track(TRACK_DEFS[this.trackId] || TRACK_DEFS.coast);
    this.trackBits = buildTrackScene(this.scene, this.track);

    // --- graphics upgrade: HDRI IBL, volumetric fog, post-processing -------
    this.scene.environment = buildEnvironment(this.renderer, this.track.theme);
    this.scene.environmentIntensity = 0.9;
    addVolumetricFog(this.scene, this.track.theme);
    this.haze = this.scene.getObjectByName("haze");
    this.particles = new ParticleSystem(this.scene, this.track.theme);
    this.composer = createComposer(this.renderer, this.scene, this.camera, this.track.theme);

    hud.setLoading(45, "ASSEMBLING THE CARS&hellip;");
    await nextFrame();

    this.setupCars();

    hud.setLoading(75, "WARMING THE TYRES&hellip;");
    await nextFrame();

    this.hudMap = new Minimap(document.getElementById("minimap"), this.track);
    this.bindInput();
    this.bindUi();
    window.addEventListener("resize", () => this.onResize());

    if (this.isMulti) this.connectRoom();

    hud.setLoading(100, "READY");
    await nextFrame();
    hud.hideLoading();

    if (this.isMulti) {
      this.enterLobby();
    } else {
      this.startRace();
    }

    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  setupCars() {
    const total = this.isMulti ? 1 : 4;          // single player: you + 3 AI
    const playerSlot = this.isMulti ? 0 : total - 1;

    // player car
    const playerCar = createCar(this.playerColor, "#f5f7fa");
    this.scene.add(playerCar);
    const player = new Vehicle(this.track, {
      name: this.playerName,
      color: this.playerColor,
      topSpeed: 96,
      accelPower: 54,
    });
    player.mesh = playerCar;
    player.id = this.playerId;
    player.isLocal = true;
    player.onLapCompleted = () => this.onLapEvent(player);
    this.player = player;
    this.vehicles.push(player);

    if (!this.isMulti) {
      AI_SETUP.slice(0, total - 1).forEach((setup, i) => {
        const [color, accent] = aiColor(i);
        const mesh = createCar(color, accent);
        this.scene.add(mesh);
        const ai = new Vehicle(this.track, {
          name: setup.name,
          color,
          topSpeed: 96,
          accelPower: 54,
        });
        ai.mesh = mesh;
        ai.id = `ai-${i}`;
        ai.driver = new AIDriver(ai, { skill: setup.skill, lane: setup.lane });
        ai.onLapCompleted = () => this.onLapEvent(ai);
        this.ais.push(ai);
        this.vehicles.push(ai);
      });
    }

    this.placeOnGrid();
  }

  gridSlot(index) {
    const row = Math.floor(index / 2);
    const col = index % 2;
    return {
      progress: 0.014 + row * 0.011,
      lateral: col === 0 ? -4.3 : 4.3,
    };
  }

  placeOnGrid() {
    const order = [this.player, ...this.ais];
    order.forEach((v, i) => {
      const slot = this.gridSlot(this.isMulti ? 0 : i);
      v.reset(slot.progress, slot.lateral);
      this.syncMesh(v);
    });
    // remote cars line up on the grid too (their owner resets at the same moment)
    for (const v of this.remote.values()) {
      const slot = this.gridSlot(v.gridIndex ?? 1);
      v.reset(slot.progress, slot.lateral);
      v.netX = v.pos.x;
      v.netZ = v.pos.z;
      v.netHeading = v.heading;
      v.netSpeed = 0;
      this.syncMesh(v);
    }
  }

  // ------------------------------------------------------------- multiplayer
  connectRoom() {
    this.socket = new RoomSocket(this.cfg.room, {
      onOpen: () => {
        this.socket.join({
          player_id: this.playerId,
          name: this.playerName,
          color: this.playerColor,
        });
      },
      onRoster: (msg) => this.onRoster(msg),
      onState: (msg) => this.onRemoteState(msg),
      onStart: () => this.onRaceStart(),
      onLap: (msg) => this.onRemoteLap(msg),
      onFinish: (msg) => this.onRemoteFinished(msg),
      onChat: (msg) => {
        hud.addChat("chat-log", msg.name, msg.text, msg.color);
      },
      onClose: (code) => this.onSocketClose(code),
    });
    this.socket.connect();
  }

  onSocketClose(code) {
    if (code === 4404) {
      hud.toast("No rooms available — this room was closed.", true);
      setTimeout(() => (location.href = "/#multiplayer"), 1800);
    } else if (code === 4430) {
      hud.toast("This room is full (8 racers max).", true);
      setTimeout(() => (location.href = "/#multiplayer"), 1800);
    } else if (code === 4400) {
      hud.toast("Could not join the room.", true);
    } else if (this.phase !== "loading") {
      hud.toast("Connection lost.", true);
      const status = document.getElementById("lobby-status");
      if (status) {
        status.textContent = "Connection lost — go back and rejoin.";
        status.classList.add("is-error");
      }
    }
  }

  onRoster(msg) {
    const players = msg.players || [];
    this.hostId = msg.host;
    this.rosterStatus = msg.status;
    if (msg.notice) hud.addChat("chat-log", "", msg.notice, "", true);

    // create / remove remote cars
    const seen = new Set();
    players.forEach((p, index) => {
      if (p.id === this.playerId) return;
      seen.add(p.id);
      if (!this.remote.has(p.id)) {
        const mesh = createCar(p.color || colorForIndex(index), "#f5f7fa");
        this.scene.add(mesh);
        const v = new Vehicle(this.track, { name: p.name, color: p.color });
        v.mesh = mesh;
        v.id = p.id;
        v.gridIndex = index + 1;
        const slot = this.gridSlot(v.gridIndex);
        v.reset(slot.progress, slot.lateral);
        v.netX = v.pos.x;
        v.netZ = v.pos.z;
        v.netHeading = v.heading;
        v.remote = true;
        this.remote.set(p.id, v);
        this.vehicles.push(v);
        hud.feed(`${p.name} joined the room`, p.color || "#00e5ff");
      }
    });
    for (const [id, v] of this.remote) {
      if (!seen.has(id)) {
        this.scene.remove(v.mesh);
        this.vehicles = this.vehicles.filter((x) => x !== v);
        this.remote.delete(id);
        hud.feed(`${v.name} left the room`, "#8d94a8");
      }
    }

    this.renderLobby(players);

    // first roster decides whether we wait in the lobby or jump in
    if (!this.rosterBooted) {
      this.rosterBooted = true;
      if (msg.status === "racing") {
        hud.toast("Race in progress — joining now");
        this.hideLobby();
        this.startRace(true);
      }
    }
  }

  renderLobby(players) {
    const count = document.getElementById("lobby-count");
    if (count) count.textContent = `${players.length}/${this.cfg.maxPlayers || 8}`;
    hud.renderPlayers("lobby-players", players, this.hostId, this.playerId);

    const startBtn = document.getElementById("btn-start-race");
    const status = document.getElementById("lobby-status");
    if (startBtn && status) {
      const isHost = this.hostId === this.playerId;
      startBtn.disabled = !isHost;
      if (players.length < 2) {
        status.textContent = isHost
          ? "Share the room code — you can also start against AI-less practice."
          : "Waiting for the host to start…";
      } else {
        status.textContent = isHost
          ? `${players.length} racers ready — hit START RACE.`
          : "Waiting for the host to start the race…";
      }
      status.classList.remove("is-error");
    }
  }

  enterLobby() {
    this.phase = "lobby";
    document.getElementById("lobby")?.classList.remove("hidden");
    document.getElementById("hud")?.classList.remove("hidden");
    hud.setSpeed(0);
    hud.setPosition(1, 1);
  }

  hideLobby() {
    document.getElementById("lobby")?.classList.add("hidden");
  }

  onRaceStart() {
    this.hideLobby();
    this.startRace();
  }

  onRemoteState(msg) {
    const v = this.remote.get(msg.player_id);
    if (!v) return;
    v.netX = msg.x;
    v.netZ = msg.z;
    v.netHeading = msg.ry;
    v.netSpeed = msg.speed;
    v.lap = msg.lap ?? v.lap;
    v.progress = msg.progress ?? v.progress;
    v.prevProgress = v.progress;
    v.lateral = 0;
    if (msg.finished) v.finished = true;
  }

  onRemoteLap(msg) {
    const v = this.remote.get(msg.player_id);
    if (!v) return;
    if (msg.lap > (v.lap || 0)) hud.feed(`${v.name} started lap ${msg.lap + 1}`, v.color);
    v.lap = msg.lap;
  }

  onRemoteFinished(msg) {
    this.results = msg.results || [];
    for (const r of this.results) {
      const v = this.remote.get(r.id);
      if (v) v.finished = true;
    }
    const mine = this.results.find((r) => r.id === this.playerId);
    if (msg.player_id === this.playerId) return;
    const name = this.remote.get(msg.player_id)?.name || "A rival";
    const place = this.results.findIndex((r) => r.id === msg.player_id) + 1;
    hud.feed(`${name} finished P${place} — ${formatTime(msg.time_ms)}`, "#ffcf4d");

    if (mine && !this.finishedShown) this.showResults();
  }

  // ------------------------------------------------------------------ race
  startRace(lateJoin = false) {
    this.placeOnGrid();
    this.results = [];
    this.finishedShown = false;
    this.raceStart = 0;
    this.lapStart = 0;
    this.player.lap = 0;
    this.phase = "countdown";
    this.countdownEnd = performance.now() + (lateJoin ? 2600 : 3000);
    this.countdownLast = null;
    document.getElementById("results")?.classList.add("hidden");
    hud.setPosition(this.standingsPos, this.vehicles.length);
    hud.setLap(1, this.laps);
    hud.setBest(null);
    hud.setTime(0);
    hud.feed(this.isMulti ? "RACE STARTING" : `${this.track.def.name.toUpperCase()} — ${this.laps} LAPS`, "#ff2e4d");
  }

  // Put the car back on the racing line exactly where it got stuck — the lap
  // counter, lap timer and race position are all kept (never back to start).
  respawn() {
    const p = this.player;
    if (this.phase !== "racing" || p.finished) return;
    const keep = {
      lap: p.lap, bestLap: p.bestLap, lastLap: p.lastLap,
      finished: p.finished, finishTime: p.finishTime, lapStartedAt: p.lapStartedAt,
    };
    const near = this.track.nearest(p.pos, p.hint);
    p.reset(near.progress, 0, p.trackAngle(near.progress));
    Object.assign(p, keep);
    p.wrongWay = false;
    this.syncMesh(p);
    hud.toast("Back on track");
  }

  restart() {
    if (this.isMulti) {
      this.respawn();
      return;
    }
    this.startRace();
  }

  finishRace() {
    if (this.phase === "finished") return;
    this.phase = "finished";
    this.player.finished = true;
    this.player.finishTime = performance.now() - this.raceStart;

    if (this.isMulti) {
      this.socket?.send({ type: "finished", time_ms: this.player.finishTime });
      this.results = [{ id: this.playerId, name: this.playerName, color: this.playerColor, time_ms: this.player.finishTime }];
      setTimeout(() => this.showResults(), 900);
    } else {
      this.results = this.buildSingleResults();
      hud.feed(`FINISHED — ${formatTime(this.player.finishTime)}`, "#b6ff3d");
      setTimeout(() => this.showResults(), 1100);
    }
  }

  buildSingleResults() {
    const list = [this.player, ...this.ais].map((v) => ({
      id: v.id,
      name: v.name,
      color: v.color,
      time_ms: v.finished ? Math.round(v.finishTime) : null,
      progress: v.raceProgress,
    }));
    list.sort((a, b) => {
      if (a.time_ms != null && b.time_ms != null) return a.time_ms - b.time_ms;
      if (a.time_ms != null) return -1;
      if (b.time_ms != null) return 1;
      return (b.progress || 0) - (a.progress || 0);
    });
    return list;
  }

  showResults() {
    if (this.finishedShown) return;
    this.finishedShown = true;
    const box = document.getElementById("results");
    if (!box) return;

    let results = this.results;
    if (this.isMulti) {
      // merge anything we know locally with the server standings
      const known = new Map(results.map((r) => [r.id, r]));
      for (const [id, v] of this.remote) {
        if (!known.has(id) && v.finished) {
          known.set(id, { id, name: v.name, color: v.color, time_ms: null, progress: v.raceProgress });
        }
      }
      if (!known.has(this.playerId)) {
        known.set(this.playerId, {
          id: this.playerId, name: this.playerName, color: this.playerColor,
          time_ms: Math.round(this.player.finishTime), progress: this.player.raceProgress,
        });
      }
      results = [...known.values()].sort((a, b) => {
        if (a.time_ms != null && b.time_ms != null) return a.time_ms - b.time_ms;
        if (a.time_ms != null) return -1;
        if (b.time_ms != null) return 1;
        return (b.progress || 0) - (a.progress || 0);
      });
      this.results = results;
    }

    const pos = results.findIndex((r) => r.id === this.playerId) + 1;
    document.getElementById("results-eyebrow").textContent =
      this.isMulti ? "MULTIPLAYER RESULT" : "RACE COMPLETE";
    document.getElementById("results-title").textContent =
      pos === 1 ? "VICTORY!" : pos > 0 ? `P${pos} FINISH` : "FINISH!";
    hud.renderResults("results-list", results, this.playerId);

    const again = document.getElementById("btn-race-again");
    if (again) {
      const isHost = !this.isMulti || this.hostId === this.playerId;
      again.disabled = !isHost;
      again.innerHTML = isHost ? "RACE AGAIN <span>&rarr;</span>" : "WAITING FOR HOST…";
    }
    box.classList.remove("hidden");
    this.phase = "results";
  }

  // ----------------------------------------------------------------- input
  bindInput() {
    window.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      this.keys[e.code] = true;

      if (e.code === "KeyC") this.cycleCamera();
      if (e.code === "KeyR") this.respawn();
      if (e.code === "Escape") this.togglePause();
      if (e.code === "Enter" && this.phase === "lobby" && this.hostId === this.playerId) {
        this.socket?.send({ type: "start" });
      }
    });
    window.addEventListener("keyup", (e) => { this.keys[e.code] = false; });
    window.addEventListener("blur", () => { this.keys = {}; });

    for (const btn of document.querySelectorAll(".touch-btn")) {
      const key = btn.dataset.key;
      const set = (on) => {
        btn.classList.toggle("is-down", on);
        if (key === "throttle") this.touch.throttle = on ? 1 : 0;
        if (key === "brake") this.touch.brake = on ? 1 : 0;
        if (key === "left") this.touch.steer = on ? 1 : 0;
        if (key === "right") this.touch.steer = on ? -1 : 0;
      };
      btn.addEventListener("pointerdown", (e) => { e.preventDefault(); set(true); });
      btn.addEventListener("pointerup", () => set(false));
      btn.addEventListener("pointerleave", () => set(false));
      btn.addEventListener("pointercancel", () => set(false));
    }
    if (matchMedia("(hover: none) and (pointer: coarse)").matches) {
      document.getElementById("touch-controls")?.classList.remove("hidden");
    }
  }

  readInput() {
    const k = this.keys;
    const throttle = (k.KeyW || k.ArrowUp ? 1 : 0) || this.touch.throttle;
    const brake = (k.KeyS || k.ArrowDown ? 1 : 0) || this.touch.brake;
    let steer = 0;
    if (k.KeyA || k.ArrowLeft) steer += 1;
    if (k.KeyD || k.ArrowRight) steer -= 1;
    if (this.touch.steer) steer = this.touch.steer;
    return { throttle, brake, steer, handbrake: !!k.Space };
  }

  cycleCamera() {
    this.cameraMode = (this.cameraMode + 1) % this.cameraModes.length;
    hud.toast(`CAMERA: ${this.cameraModes[this.cameraMode]}`);
  }

  togglePause() {
    if (this.phase === "lobby" || this.phase === "loading") return;
    this.paused = !this.paused;
    document.getElementById("pause")?.classList.toggle("hidden", !this.paused);
    this.audio?.duck(this.paused);
  }

  bindUi() {
    document.getElementById("btn-camera")?.addEventListener("click", () => this.cycleCamera());
    document.getElementById("btn-restart")?.addEventListener("click", () => this.respawn());
    document.getElementById("btn-leave")?.addEventListener("click", () => this.leave());
    document.getElementById("btn-resume")?.addEventListener("click", () => this.togglePause());
    document.getElementById("btn-pause-restart")?.addEventListener("click", () => {
      this.togglePause(); this.restart();
    });
    document.getElementById("btn-pause-leave")?.addEventListener("click", () => this.leave());

    // silence the engine when the tab is backgrounded
    document.addEventListener("visibilitychange", () => {
      this.audio?.duck(document.hidden);
    });

    document.getElementById("btn-copy-code")?.addEventListener("click", async () => {
      const code = document.getElementById("lobby-code")?.textContent?.trim() || this.cfg.room;
      try {
        await navigator.clipboard.writeText(code);
        hud.toast("Room code copied");
      } catch (_) {
        hud.toast(`Room code: ${code}`);
      }
    });

    document.getElementById("btn-start-race")?.addEventListener("click", () => {
      this.socket?.send({ type: "start" });
    });
    document.getElementById("btn-leave-lobby")?.addEventListener("click", () => this.leave());
    document.getElementById("btn-results-leave")?.addEventListener("click", () => this.leave());

    document.getElementById("btn-race-again")?.addEventListener("click", () => {
      if (this.isMulti) {
        this.socket?.send({ type: "start" });
        hud.toast("Waiting for the race to restart…");
      } else {
        this.startRace();
      }
    });

    document.getElementById("chat-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("chat-input");
      const text = (input?.value || "").trim();
      if (!text) return;
      this.socket?.send({ type: "chat", text });
      input.value = "";
    });

    // show the restart button as a respawn inside multiplayer rooms
    const restartBtn = document.getElementById("btn-restart");
    if (restartBtn && this.isMulti) restartBtn.textContent = "RESPAWN";
  }

  leave() {
    this.socket?.close();
    location.href = "/";
  }

  // --------------------------------------------------------------- loop
  frame(now) {
    const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const dt = this.paused ? 0 : rawDt;
    this.elapsed += dt;

    if (this.phase === "countdown") this.tickCountdown(now);
    const locked = this.phase === "countdown" || this.phase === "finished" || this.phase === "results";

    if (!this.paused) {
      // --- local car -------------------------------------------------------
      const lockedNow = locked || this.phase === "lobby";
      const input = lockedNow ? IDLE_INPUT : this.readInput();
      this.player.update(input, dt);

      // --- AI --------------------------------------------------------------
      const aiLocked = this.phase === "countdown" || this.phase === "results" || this.phase === "lobby";
      if (!this.isMulti && this.phase !== "finished") {
        for (const ai of this.ais) {
          const aiInput = aiLocked ? IDLE_INPUT : ai.driver.update(dt, this.elapsed, this.vehicles);
          ai.update(aiInput, dt);
          if (this.phase === "racing" && ai.lap >= this.laps) {
            ai.finished = true;
            ai.finishTime = performance.now() - this.raceStart;
            hud.feed(`${ai.name} finished`, ai.color);
          }
        }
      }

      // --- remote cars -----------------------------------------------------
      for (const v of this.remote.values()) this.interpolateRemote(v, dt);

      // --- collisions ------------------------------------------------------
      separateCars(this.vehicles);

      // --- wheel dust / wall sparks ---------------------------------------
      const p = this.player;
      if (this.particles && p.speed > 6) {
        if (Math.abs(p.lateral) > this.track.wallOffset - 1.3) {
          this.particles.burst(p.pos.x, 0, p.pos.z, p.vel.x, p.vel.y, "spark");
        } else if (!p.onRoad) {
          this.particles.burst(p.pos.x, 0, p.pos.z, p.vel.x, p.vel.y, "smoke");
        }
      }

      // --- audio ----------------------------------------------------------
      this.updateAudio(input);

      // --- race bookkeeping ------------------------------------------------
      if (this.phase === "racing") {
        if (!this.raceStart) {
          this.raceStart = performance.now();
          this.lapStart = this.raceStart;
        }
        const elapsedMs = performance.now() - this.raceStart;
        hud.setTime(elapsedMs);
        hud.setLapTime(performance.now() - this.lapStart);

        if (!this.player.finished && this.player.lap >= this.laps) this.finishRace();
        this.updateStandings();
      }

      this.syncMeshes();
      this.sendState(now);
    }

    this.updateCamera(dt);
    this.updateHud();
    this.particles?.update(dt, this.camera);
    updateHaze(this.haze, this.elapsed);
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  // feed the player's state to the procedural engine synth
  updateAudio(input) {
    const p = this.player;
    if (!p) return;
    const rolling =
      this.phase === "racing" || (this.phase === "finished" && !this.paused);

    this.audio.update({
      speed: p.speed,
      throttle: input.throttle,
      brake: input.brake,
      slip: p.slipAngle,
      onRoad: p.onRoad,
      drifting: !!input.handbrake,
      rolling: rolling && !this.paused,
    });

    // impact: hard wall scrape or a big speed drop from a collision
    const now = performance.now();
    const wallHit =
      p.speed > 7 && Math.abs(p.lateral) > this.track.wallOffset - 0.7;
    const slam = this._prevSpeed - p.speed > 4.5;
    if (now - this._lastImpact > 260 && (wallHit || slam)) {
      this._lastImpact = now;
      this.audio.playImpact(clamp(Math.max(p.speed / 45, slam ? 0.55 : 0.3), 0.2, 1));
    }
    this._prevSpeed = p.speed;
  }

  tickCountdown(now) {
    const remaining = Math.ceil((this.countdownEnd - now) / 1000);
    const label = remaining > 0 ? String(Math.min(3, remaining)) : "GO!";
    if (label !== this.countdownLast) {
      this.countdownLast = label;
      hud.countdown(label);
      if (label === "GO!") {
        setTimeout(() => hud.countdown(null), 700);
      }
    }
    if (now >= this.countdownEnd) {
      this.phase = "racing";
      if (!this.raceStart) {
        this.raceStart = performance.now();
        this.lapStart = this.raceStart;
      }
      hud.feed("LIGHTS OUT — GO!", "#b6ff3d");
    }
  }

  interpolateRemote(v, dt) {
    if (v.netX === undefined) return;
    const k = 1 - Math.exp(-dt * 11);
    v.pos.x += (v.netX - v.pos.x) * k;
    v.pos.z += (v.netZ - v.pos.z) * k;
    const diff = wrapAngle(v.netHeading - v.heading);
    v.heading += diff * k;
    v.speed = v.netSpeed || 0;
    v.longSpeed = v.speed;
    v.wheelSpin += (v.speed / 0.56) * dt;
    v.steerVis += (clamp(-diff * 3, -1, 1) - v.steerVis) * k;
    v.roll += (0 - v.roll) * k;
    v.pitch += (0 - v.pitch) * k;
  }

  updateStandings() {
    const all = this.vehicles;
    const sorted = all.slice().sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.raceProgress - a.raceProgress;
    });
    const pos = sorted.indexOf(this.player) + 1;
    if (pos && pos !== this.standingsPos) {
      if (this.phase === "racing" && pos < this.standingsPos) {
        hud.feed(`POSITION ${pos}`, "#00e5ff");
      }
      this.standingsPos = pos;
    }
    hud.setPosition(pos || 1, all.length);
  }

  syncMesh(v) {
    if (!v.mesh) return;
    v.mesh.position.set(v.pos.x, 0, v.pos.z);
    v.mesh.rotation.set(v.pitch, v.heading, v.roll, "YXZ");
    v.mesh.setSteer?.(v.steerVis);
    v.mesh.setWheelSpin?.(v.wheelSpin);
  }

  syncMeshes() {
    for (const v of this.vehicles) this.syncMesh(v);
  }

  sendState(now) {
    if (!this.isMulti || !this.socket?.ready) return;
    if (now - this.lastSend < 55) return;             // ~18 Hz
    this.lastSend = now;
    const p = this.player;
    this.socket.send({
      type: "state",
      x: +p.pos.x.toFixed(2),
      z: +p.pos.z.toFixed(2),
      ry: +p.heading.toFixed(3),
      speed: +p.speed.toFixed(1),
      lap: p.lap,
      progress: +p.progress.toFixed(4),
      finished: p.finished,
    });
  }

  // ------------------------------------------------------------- camera
  updateCamera(dt) {
    const p = this.player;
    const speedRatio = clamp(p.speed / p.topSpeed, 0, 1);
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const rx = -Math.cos(p.heading), rz = Math.sin(p.heading);

    const target = new THREE.Vector3();
    const look = new THREE.Vector3();

    if (this.phase === "finished" || this.phase === "results") {
      const a = this.elapsed * 0.5;
      target.set(p.pos.x + Math.sin(a) * 16, 6.5, p.pos.z + Math.cos(a) * 16);
      look.set(p.pos.x, 1.1, p.pos.z);
    } else if (this.cameraMode === 1) {
      target.set(p.pos.x + fx * 0.4, 1.45, p.pos.z + fz * 0.4);
      look.set(p.pos.x + fx * 40, 1.7, p.pos.z + fz * 40);
    } else if (this.cameraMode === 2) {
      const back = 20 + speedRatio * 6;
      target.set(p.pos.x - fx * back, 8.5, p.pos.z - fz * back);
      look.set(p.pos.x + fx * 10, 1.4, p.pos.z + fz * 10);
    } else {
      const back = 11.5 + speedRatio * 3.5;
      const drift = clamp(p.slipAngle, -0.5, 0.5) * 6;
      target.set(
        p.pos.x - fx * back + rx * drift,
        4.4 + speedRatio * 0.7,
        p.pos.z - fz * back + rz * drift
      );
      look.set(p.pos.x + fx * 9, 1.5, p.pos.z + fz * 9);
    }

    const snap = this.cameraMode === 1 || this.phase === "countdown" || !this._camInit;
    const k = snap ? 1 : 1 - Math.exp(-dt * (this.cameraMode === 0 ? 7.5 : 9));
    this._camPos.lerp(target, k);
    this._camLook.lerp(look, snap ? 1 : 1 - Math.exp(-dt * 12));
    if (!this._camInit) {
      this._camPos.copy(target);
      this._camLook.copy(look);
      this._camInit = true;
    }
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);

    const targetFov = this.cameraMode === 1
      ? 72 + speedRatio * 16
      : 60 + speedRatio * 16;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5);
    this.camera.updateProjectionMatrix();

    // keep the shadow frustum around the player
    const sun = this.trackBits.sun;
    if (sun) {
      sun.position.set(p.pos.x + 190, 300, p.pos.z + 150);
      sun.target.position.set(p.pos.x, 0, p.pos.z);
      sun.target.updateMatrixWorld();
    }
    const sky = this.trackBits.sky;
    if (sky) sky.position.copy(this.camera.position);
  }

  // ---------------------------------------------------------------- hud
  updateHud() {
    const p = this.player;
    hud.setSpeed(p.speed * 3.6);
    hud.setLap(Math.min(this.laps, p.lap + 1), this.laps);
    if (p.bestLap != null) hud.setBest(p.bestLap);
    hud.wrongWay(this.phase === "racing" && p.wrongWay);

    const cars = this.vehicles.map((v) => ({ pos: v.pos, color: v.color, id: v.id }));
    this.hudMap?.draw(cars, this.playerId);
  }

  onLapEvent(vehicle) {
    const now = performance.now();
    if (vehicle === this.player) {
      if (this.phase === "racing" && this.raceStart) {
        const lapTime = now - this.lapStart;
        vehicle.lastLap = lapTime;
        if (vehicle.bestLap == null || lapTime < vehicle.bestLap) {
          vehicle.bestLap = lapTime;
          hud.feed(`BEST LAP ${formatTime(lapTime)}`, "#b6ff3d");
        } else {
          hud.feed(`LAP ${vehicle.lap + 1}/${this.laps} — ${formatTime(lapTime)}`, "#00e5ff");
        }
        this.lapStart = now;
        if (this.isMulti) this.socket?.send({ type: "lap", lap: vehicle.lap });
      }
    }
  }

  onResize() {
    this.composer?.setSize(window.innerWidth, window.innerHeight);
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------
const game = new Game(config);
window.__game = game;          // handy for debugging in the console

game.init().catch((err) => {
  console.error(err);
  hud.setLoading(100, "FAILED TO START — SEE CONSOLE");
  hud.toast("Failed to start the race.", true);
});
