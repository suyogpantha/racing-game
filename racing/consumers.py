import json

from channels.generic.websocket import AsyncWebsocketConsumer

from . import rooms

MAX_CHAT = 140


def _num(value, low, high, default=0.0):
    try:
        value = float(value)
    except (TypeError, ValueError):
        return default
    if value != value:  # NaN
        return default
    return max(low, min(high, value))


class RoomConsumer(AsyncWebsocketConsumer):
    """WebSocket hub for one race room.

    Client -> server: join, state, start, lap, finished, chat
    Server -> client: roster, state, race_start, lap, player_finished,
                      chat, notice, room_closed
    """

    async def connect(self):
        self.code = (self.scope["url_route"]["kwargs"].get("room_code") or "").strip().upper()
        self.player_id = None
        self.group_name = f"room_{self.code}"
        self.joined = False

        room = rooms.get_room(self.code)
        if room is None:
            await self.close(code=4404)  # room does not exist
            return
        if len(room["players"]) >= room["max_players"]:
            await self.close(code=4430)  # room full
            return

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if not getattr(self, "joined", False):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)
            return

        await self.channel_layer.group_discard(self.group_name, self.channel_name)
        room = rooms.remove_player(self.code, self.player_id)
        if room is None:
            # Room became empty and was deleted.
            return
        await self.channel_layer.group_send(
            self.group_name, {"type": "roster", "notice": "A racer left the room."}
        )

    async def receive(self, text_data, bytes_data=None):
        try:
            data = json.loads(text_data)
        except (TypeError, json.JSONDecodeError):
            return
        if not isinstance(data, dict):
            return

        kind = data.get("type")
        if kind == "join":
            await self._handle_join(data)
        elif not self.joined:
            return
        elif kind == "state":
            await self._handle_state(data)
        elif kind == "start":
            await self._handle_start()
        elif kind == "lap":
            await self._handle_lap(data)
        elif kind == "finished":
            await self._handle_finished(data)
        elif kind == "chat":
            await self._handle_chat(data)

    # ---------------------------------------------------------------- join
    async def _handle_join(self, data):
        player_id = str(data.get("player_id") or "")[:64].strip()
        if not player_id:
            await self.close(code=4400)
            return

        name = str(data.get("name") or "Racer")[:18].strip() or "Racer"
        color = str(data.get("color") or "#55d6ff")[:24]

        room = rooms.add_player(self.code, player_id, name, color)
        if room is None:
            await self.close(code=4430)
            return

        self.player_id = player_id
        self.joined = True
        await self.channel_layer.group_send(
            self.group_name,
            {"type": "roster", "notice": f"{name} joined the room."},
        )

    # --------------------------------------------------------------- state
    async def _handle_state(self, data):
        payload = {
            "player_id": self.player_id,
            "x": _num(data.get("x"), -2000, 2000),
            "z": _num(data.get("z"), -2000, 2000),
            "ry": _num(data.get("ry"), -12, 12),
            "speed": _num(data.get("speed"), 0, 400),
            "lap": int(_num(data.get("lap"), 0, 99)),
            "progress": _num(data.get("progress"), -2, 2),
            "finished": bool(data.get("finished")),
        }
        await self.channel_layer.group_send(
            self.group_name, {"type": "relay_state", "payload": payload}
        )

    # --------------------------------------------------------------- start
    async def _handle_start(self):
        room = rooms.get_room(self.code)
        if room is None or room["host"] != self.player_id:
            return
        if room["status"] not in ("lobby", "finished"):
            return
        rooms.reset_race(self.code)
        await self.channel_layer.group_send(
            self.group_name, {"type": "race_start"}
        )

    # ----------------------------------------------------------------- lap
    async def _handle_lap(self, data):
        lap = int(_num(data.get("lap"), 0, 99))
        rooms.update_player(self.code, self.player_id, lap=lap)
        await self.channel_layer.group_send(
            self.group_name,
            {"type": "lap", "payload": {"player_id": self.player_id, "lap": lap}},
        )

    # ------------------------------------------------------------ finished
    async def _handle_finished(self, data):
        time_ms = _num(data.get("time_ms"), 0, 24 * 60 * 60 * 1000)
        outcome = rooms.add_result(self.code, self.player_id, time_ms)
        if outcome is None:
            return
        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "player_finished",
                "payload": {
                    "player_id": self.player_id,
                    "time_ms": int(time_ms),
                    "results": outcome["results"],
                    "all_finished": outcome["all_finished"],
                },
            },
        )

    # ---------------------------------------------------------------- chat
    async def _handle_chat(self, data):
        room = rooms.get_room(self.code)
        if room is None:
            return
        player = room["players"].get(self.player_id)
        if player is None:
            return
        text = str(data.get("text") or "").strip()[:MAX_CHAT]
        if not text:
            return
        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "chat",
                "payload": {
                    "player_id": self.player_id,
                    "name": player["name"],
                    "color": player["color"],
                    "text": text,
                },
            },
        )

    # ------------------------------------------------------- server events
    async def roster(self, event):
        room = rooms.get_room(self.code)
        if room is None:
            await self.send(text_data=json.dumps({"type": "room_closed"}))
            return
        await self.send(text_data=json.dumps({
            "type": "roster",
            "players": list(room["players"].values()),
            "host": room["host"],
            "status": room["status"],
            "results": room["results"],
            "track": room["track"],
            "notice": event.get("notice"),
        }))

    async def relay_state(self, event):
        payload = event["payload"]
        if payload.get("player_id") == self.player_id:
            return
        await self.send(text_data=json.dumps({"type": "state", **payload}))

    async def race_start(self, event):
        await self.send(text_data=json.dumps({"type": "race_start"}))

    async def lap(self, event):
        await self.send(text_data=json.dumps({"type": "lap", **event["payload"]}))

    async def player_finished(self, event):
        await self.send(text_data=json.dumps({"type": "finished", **event["payload"]}))

    async def chat(self, event):
        await self.send(text_data=json.dumps({"type": "chat", **event["payload"]}))

    async def room_closed(self, event):
        await self.send(text_data=json.dumps({"type": "room_closed"}))
