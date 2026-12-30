// ===========================================================================
// net.js — room REST API + WebSocket connection
// ===========================================================================

async function jsonFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  let data = null;
  try { data = await res.json(); } catch (_) { /* no body */ }
  return { ok: res.ok, status: res.status, data };
}

/** Rooms that can be joined right now. */
export async function fetchRooms() {
  const { ok, data } = await jsonFetch("/api/rooms/");
  if (!ok) throw new Error("rooms_unavailable");
  return data.rooms || [];
}

/** Create a brand new room, returns its code. */
export async function createRoom(track) {
  const { ok, status, data } = await jsonFetch("/api/rooms/", {
    method: "POST",
    body: JSON.stringify({ track }),
  });
  if (!ok || !data || !data.room) {
    throw new Error(status === 429 ? "too_many_rooms" : "create_failed");
  }
  return data.room;
}

/** Check a room code exists (used by the manual join box). */
export async function lookupRoom(code) {
  const { ok, status, data } = await jsonFetch(`/api/rooms/${encodeURIComponent(code)}/`);
  if (status === 404) return null;
  if (!ok) throw new Error("lookup_failed");
  return data.room;
}

export function roomUrl(code) {
  return `/race/?room=${encodeURIComponent(code)}`;
}

/**
 * WebSocket wrapper for a single race room.
 *
 * handlers: onRoster, onState, onStart, onLap, onFinish, onChat, onNotice,
 *           onClose(code), onOpen
 */
export class RoomSocket {
  constructor(code, handlers = {}) {
    this.code = code;
    this.handlers = handlers;
    this.ws = null;
    this.closedByUser = false;
  }

  connect() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const url = `${proto}://${location.host}/ws/room/${encodeURIComponent(this.code)}/`;
    this.ws = new WebSocket(url);

    this.ws.onopen = () => this.handlers.onOpen?.();

    this.ws.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch (_) { return; }
      switch (msg.type) {
        case "roster": this.handlers.onRoster?.(msg); break;
        case "state": this.handlers.onState?.(msg); break;
        case "race_start": this.handlers.onStart?.(msg); break;
        case "lap": this.handlers.onLap?.(msg); break;
        case "finished": this.handlers.onFinish?.(msg); break;
        case "chat": this.handlers.onChat?.(msg); break;
        case "notice": this.handlers.onNotice?.(msg); break;
        case "room_closed": this.handlers.onClose?.(4404); break;
        default: break;
      }
    };

    this.ws.onerror = () => { /* handled by onclose */ };

    this.ws.onclose = (event) => {
      if (!this.closedByUser) this.handlers.onClose?.(event.code || 1006);
    };
  }

  get ready() {
    return this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  send(payload) {
    if (this.ready) this.ws.send(JSON.stringify(payload));
  }

  join(player) {
    this.send({ type: "join", ...player });
  }

  close() {
    this.closedByUser = true;
    try { this.ws?.close(); } catch (_) { /* ignore */ }
  }
}

export function randomPlayerId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `p-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const RACER_NAMES = [
  "Blaze", "Nitro", "Vortex", "Comet", "Turbo", "Phantom", "Rocket",
  "Drift", "Ace", "Storm", "Falcon", "Nova",
];

export function randomRacerName() {
  const name = RACER_NAMES[Math.floor(Math.random() * RACER_NAMES.length)];
  return `${name}-${Math.floor(10 + Math.random() * 89)}`;
}

const PLAYER_COLORS = ["#ff2e4d", "#00e5ff", "#b6ff3d", "#ffcf4d", "#b06bff", "#ff7a3d", "#4dd4ff", "#ff5fa2"];
export function colorForIndex(i) {
  return PLAYER_COLORS[i % PLAYER_COLORS.length];
}
