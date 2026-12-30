"""In-memory multiplayer room registry.

Rooms are created over HTTP (Create Room) and then joined over WebSocket.
The registry lives in process memory, which matches the InMemoryChannelLayer
used for local development. Swap this module for Redis if you deploy more
than one worker process.
"""

import secrets
import string
import time
from threading import Lock

MAX_PLAYERS = 8
ROOM_TTL_SECONDS = 60 * 60 * 3  # drop idle rooms after 3 hours
EMPTY_ROOM_TTL_SECONDS = 90      # a room nobody ever joined disappears fast
CODE_LENGTH = 6
# No confusing characters (0/O, 1/I/L).
ALPHABET = string.ascii_uppercase + "23456789"

_lock = Lock()
_rooms: dict = {}


def _public(room):
    return {
        "code": room["code"],
        "track": room["track"],
        "players": len(room["players"]),
        "max_players": room["max_players"],
        "status": room["status"],
        "created": room["created"],
    }


def _cleanup(now=None):
    """Remove expired / abandoned rooms. Caller must hold the lock."""
    now = time.time() if now is None else now
    stale = [
        code
        for code, room in _rooms.items()
        if now - room["created"] > ROOM_TTL_SECONDS
        or (not room["players"] and now - room["created"] > EMPTY_ROOM_TTL_SECONDS)
    ]
    for code in stale:
        _rooms.pop(code, None)


def _new_code():
    while True:
        code = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
        if code not in _rooms:
            return code


def create_room(track):
    with _lock:
        _cleanup()
        code = _new_code()
        room = {
            "code": code,
            "track": track,
            "players": {},   # player_id -> {id, name, color, lap, finished, time_ms}
            "max_players": MAX_PLAYERS,
            "status": "lobby",   # lobby -> racing -> finished
            "host": None,
            "results": [],
            "created": time.time(),
        }
        _rooms[code] = room
        return _public(room)


def list_rooms():
    """Rooms a player can actually join right now.

    Empty, racing or finished rooms are never listed, and rooms are only
    kept in memory for this process — nothing is written to the database.
    """
    with _lock:
        _cleanup()
        return [
            _public(room)
            for room in _rooms.values()
            if room["status"] == "lobby"
            and 0 < len(room["players"]) < room["max_players"]
        ]


def get_room(code):
    if not code:
        return None
    with _lock:
        room = _rooms.get(str(code).strip().upper())
        return dict(room) if room else None


def room_exists(code):
    return get_room(code) is not None


def add_player(code, player_id, name, color):
    with _lock:
        room = _rooms.get(code)
        if room is None:
            return None
        if len(room["players"]) >= room["max_players"]:
            return None
        room["players"][player_id] = {
            "id": player_id,
            "name": name,
            "color": color,
            "lap": 0,
            "finished": False,
            "time_ms": None,
        }
        if room["host"] is None:
            room["host"] = player_id
        return dict(room)


def remove_player(code, player_id):
    with _lock:
        room = _rooms.get(code)
        if room is None:
            return None
        room["players"].pop(player_id, None)
        if room["host"] == player_id:
            room["host"] = next(iter(room["players"]), None)
        if not room["players"]:
            _rooms.pop(code, None)
            return None
        return dict(room)


def set_status(code, status):
    with _lock:
        room = _rooms.get(code)
        if room is None:
            return None
        room["status"] = status
        return dict(room)


def reset_race(code):
    """Clear the previous results and open the grid for a new race."""
    with _lock:
        room = _rooms.get(code)
        if room is None:
            return None
        room["results"] = []
        room["status"] = "racing"
        for player in room["players"].values():
            player.update({"lap": 0, "finished": False, "time_ms": None})
        return dict(room)


def update_player(code, player_id, **fields):
    with _lock:
        room = _rooms.get(code)
        if room is None:
            return None
        player = room["players"].get(player_id)
        if player is None:
            return None
        player.update(fields)
        return dict(room)


def add_result(code, player_id, time_ms):
    with _lock:
        room = _rooms.get(code)
        if room is None:
            return None
        player = room["players"].get(player_id)
        if player is None:
            return None
        if not player.get("finished"):
            player["finished"] = True
            player["time_ms"] = int(time_ms)
            room["results"].append({"id": player_id, "name": player["name"],
                                    "color": player["color"], "time_ms": int(time_ms)})
            room["results"].sort(key=lambda item: item["time_ms"])
        results = list(room["results"])
        finished = all(p.get("finished") for p in room["players"].values())
        if finished:
            room["status"] = "finished"
        return {"results": results, "all_finished": finished}


def get_results(code):
    with _lock:
        room = _rooms.get(code)
        if room is None:
            return None
        return list(room["results"])


def delete_room(code):
    with _lock:
        return _rooms.pop(code, None) is not None
