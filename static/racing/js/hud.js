// ===========================================================================
// hud.js — DOM HUD, minimap, lobby, results and chat
// ===========================================================================

const $ = (id) => document.getElementById(id);

export function formatTime(ms) {
  if (ms == null || !isFinite(ms)) return "--:--.---";
  const total = Math.max(0, ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = Math.floor(total % 1000);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

export function formatClock(ms) {
  const total = Math.max(0, ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = Math.floor((total % 1000) / 10);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Minimap
// ---------------------------------------------------------------------------
export class Minimap {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.track = track;

    const bounds = track.mapBounds;
    const pad = 22;
    const w = bounds.max.x - bounds.min.x;
    const h = bounds.max.z - bounds.min.z;
    const scale = Math.min((canvas.width - pad * 2) / w, (canvas.height - pad * 2) / h);
    this.scale = scale;
    this.ox = (canvas.width - w * scale) / 2 - bounds.min.x * scale;
    this.oz = (canvas.height - h * scale) / 2 - bounds.min.z * scale;

    this.path = [];
    for (let i = 0; i < track.N; i += 6) {
      const p = track.samples[i];
      this.path.push([p.x * scale + this.ox, p.z * scale + this.oz]);
    }
  }

  toMap(x, z) {
    return [x * this.scale + this.ox, z * this.scale + this.oz];
  }

  draw(cars, myId) {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // track ribbon
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 9;
    ctx.beginPath();
    this.path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.42)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // start line
    const s = this.track.samples[0];
    const [sx, sy] = this.toMap(s.x, s.z);
    ctx.fillStyle = "#fff";
    ctx.fillRect(sx - 3, sy - 3, 6, 6);

    // cars
    for (const car of cars) {
      const [x, y] = this.toMap(car.pos.x, car.pos.z);
      const isMe = car.id === myId;
      ctx.beginPath();
      ctx.arc(x, y, isMe ? 6 : 4.6, 0, Math.PI * 2);
      ctx.fillStyle = car.color || "#fff";
      ctx.fill();
      ctx.lineWidth = isMe ? 2.4 : 1.4;
      ctx.strokeStyle = isMe ? "#ffffff" : "rgba(0,0,0,0.6)";
      ctx.stroke();
    }
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
export class HUD {
  constructor() {
    this.el = {
      root: $("hud"),
      speed: $("hud-speed"),
      arc: $("speed-arc"),
      gear: $("hud-gear"),
      lap: $("hud-lap"),
      time: $("hud-time"),
      lapTime: $("hud-laptime"),
      best: $("hud-best"),
      position: $("hud-position"),
      positionTotal: $("hud-position-total"),
      countdown: $("countdown"),
      wrongWay: $("wrong-way"),
      feed: $("event-feed"),
      loading: $("loading"),
      loadingFill: $("loading-fill"),
      loadingText: $("loading-text"),
    };
    this.arcLength = 251;
    this._countdownTimer = null;
    this._toastTimer = null;
  }

  setLoading(pct, text) {
    if (this.el.loadingFill) this.el.loadingFill.style.width = `${Math.round(pct)}%`;
    if (text && this.el.loadingText) this.el.loadingText.innerHTML = text;
  }

  hideLoading() {
    this.el.loading?.classList.add("hidden");
    this.el.root?.classList.remove("hidden");
  }

  setSpeed(kmh) {
    if (this.el.speed) this.el.speed.textContent = Math.round(kmh);
    const ratio = Math.max(0, Math.min(1, kmh / 340));
    if (this.el.arc) {
      this.el.arc.style.strokeDashoffset = String(this.arcLength * (1 - ratio));
      this.el.arc.style.stroke = ratio > 0.82 ? "#ffcf4d" : ratio > 0.55 ? "#ff6a3d" : "#ff2e4d";
    }
    if (this.el.gear) {
      const g = kmh < 3 ? "N" : String(Math.max(1, Math.min(8, Math.ceil(kmh / 44))));
      this.el.gear.textContent = g;
    }
  }

  setLap(current, total) {
    if (this.el.lap) this.el.lap.textContent = String(current);
    if (this.el.lapTotal) this.el.lapTotal.textContent = String(total);
  }

  setTime(ms) { if (this.el.time) this.el.time.textContent = formatClock(ms); }
  setLapTime(ms) { if (this.el.lapTime) this.el.lapTime.textContent = formatTime(ms); }
  setBest(ms) { if (this.el.best) this.el.best.textContent = formatTime(ms); }

  setPosition(pos, total) {
    if (this.el.position) this.el.position.textContent = String(pos);
    if (this.el.positionTotal) this.el.positionTotal.textContent = `/${total}`;
  }

  countdown(text) {
    const el = this.el.countdown;
    if (!el) return;
    if (text == null) {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    el.textContent = text;
    el.style.animation = "none";
    void el.offsetWidth;           // restart the pop animation
    el.style.animation = "";
  }

  wrongWay(show) {
    this.el.wrongWay?.classList.toggle("hidden", !show);
  }

  feed(text, color = "#ff2e4d") {
    if (!this.el.feed) return;
    const item = document.createElement("div");
    item.className = "feed-item";
    item.style.borderLeftColor = color;
    item.textContent = text;
    this.el.feed.appendChild(item);
    setTimeout(() => {
      item.style.transition = "opacity .4s, transform .4s";
      item.style.opacity = "0";
      item.style.transform = "translateX(-18px)";
      setTimeout(() => item.remove(), 420);
    }, 4200);
    while (this.el.feed.children.length > 5) this.el.feed.firstChild.remove();
  }

  toast(message, isError = false) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.toggle("is-error", isError);
    el.classList.add("is-visible");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2600);
  }

  // ---- multiplayer lobby -------------------------------------------------
  renderPlayers(container, players, hostId, myId) {
    const list = typeof container === "string" ? $(container) : container;
    if (!list) return;
    list.innerHTML = "";
    if (!players.length) {
      const li = document.createElement("li");
      li.innerHTML = `<i style="background:#555"></i>Waiting for racers…`;
      list.appendChild(li);
      return;
    }
    for (const p of players) {
      const li = document.createElement("li");
      if (p.id === myId) li.classList.add("is-you");
      const tag = p.id === hostId ? "HOST" : p.id === myId ? "YOU" : "READY";
      li.innerHTML = `<i style="background:${p.color}"></i>${escapeHtml(p.name)}<span>${tag}</span>`;
      list.appendChild(li);
    }
  }

  // ---- results -----------------------------------------------------------
  renderResults(container, results, myId) {
    const box = typeof container === "string" ? $(container) : container;
    if (!box) return;
    box.innerHTML = "";
    if (!results.length) {
      box.innerHTML = `<div class="result-row"><span class="name">No results yet</span></div>`;
      return;
    }
    results.forEach((r, i) => {
      const row = document.createElement("div");
      row.className = "result-row" + (r.id === myId ? " is-you" : "");
      const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`;
      row.innerHTML =
        `<span class="pos">${medal}</span>` +
        `<span class="name" style="color:${r.color || "#fff"}">${escapeHtml(r.name)}</span>` +
        `<span class="time">${r.time_ms == null ? "DNF" : formatTime(r.time_ms)}</span>`;
      box.appendChild(row);
    });
  }

  addChat(logId, name, text, color, isSystem = false) {
    const log = $(logId);
    if (!log) return;
    const line = document.createElement("div");
    if (isSystem) {
      line.className = "sys";
      line.textContent = text;
    } else {
      line.innerHTML = `<span class="who" style="color:${color}">${escapeHtml(name)}:</span> ${escapeHtml(text)}`;
    }
    log.appendChild(line);
    while (log.children.length > 40) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
