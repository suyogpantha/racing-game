import json

from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from . import rooms

TRACKS = [
    {
        "id": "coast",
        "name": "Coastal Sprint",
        "difficulty": "BEGINNER",
        "description": "A bright seaside circuit with long, flowing bends.",
        "theme": "coast",
        "laps": 3,
        "length": "2.1 KM",
        "top_speed": "320 KM/H",
        "svg": "M73.2 178.2 L124.5 174.6 L166.5 146.2 L182.0 97.5 L167.8 47.9 L123.9 22.2 L74.9 21.8 L38.1 52.9 L18.0 97.5 L35.1 144.2 Z",
    },
    {
        "id": "city",
        "name": "Neon City GP",
        "difficulty": "INTERMEDIATE",
        "description": "A fast night circuit surrounded by a glowing skyline.",
        "theme": "city",
        "laps": 3,
        "length": "2.6 KM",
        "top_speed": "335 KM/H",
        "svg": "M103.4 23.1 L65.6 40.1 L36.3 66.9 L18.0 105.6 L28.2 149.1 L64.2 173.6 L103.4 176.9 L140.5 169.9 L172.4 145.4 L182.0 105.6 L176.2 63.6 L147.1 30.1 Z",
    },
    {
        "id": "mountain",
        "name": "Alpine Pass",
        "difficulty": "ADVANCED",
        "description": "A challenging mountain route with sweeping turns.",
        "theme": "mountain",
        "laps": 3,
        "length": "2.4 KM",
        "top_speed": "310 KM/H",
        "svg": "M89.6 177.0 L134.7 171.8 L169.1 140.6 L182.0 99.4 L162.6 57.3 L126.2 35.4 L85.7 23.0 L42.4 37.9 L21.7 79.0 L18.0 125.3 L43.8 166.0 Z",
    },
    {
        "id": "marina",
        "name": "Marina Grand Prix",
        "difficulty": "EXPERT",
        "description": "A harbour-side street circuit traced from the official map.",
        "theme": "coast",
        "laps": 3,
        "length": "3.1 KM",
        "top_speed": "340 KM/H",
        "svg": "M181.3 93.9 L180.9 77.4 L177.9 70.1 L174.2 67.9 L159.5 72.8 L143.8 64.7 L82.5 62.2 L28.3 74.8 L19.9 91.7 L18.1 112.8 L26.0 132.4 L44.1 137.8 L66.9 132.7 L104.5 106.6 L123.2 109.3 L167.6 105.3 L180.6 94.8 Z",
    },
    {
        "id": "vertex",
        "name": "Vertex Raceway",
        "difficulty": "EXPERT",
        "description": "A technical temple of corners with a long back straight.",
        "theme": "city",
        "laps": 3,
        "length": "2.9 KM",
        "top_speed": "338 KM/H",
        "svg": "M144.6 27.4 L107.4 24.8 L64.1 27.3 L49.8 37.9 L32.2 45.7 L23.9 58.1 L18.0 104.0 L19.5 147.3 L24.6 173.4 L31.5 174.9 L43.7 169.3 L57.3 139.4 L63.3 135.6 L82.7 135.7 L112.3 146.2 L151.1 149.2 L165.8 163.9 L174.2 163.4 L182.0 139.4 L175.9 111.7 L166.1 95.0 L170.7 73.2 L162.1 47.7 L145.8 28.3 Z",
    },
]


def get_track(track_id):
    return next((track for track in TRACKS if track["id"] == track_id), TRACKS[0])


def home(request):
    open_rooms = rooms.list_rooms()
    return render(
        request,
        "racing/home.html",
        {"tracks": TRACKS, "rooms": open_rooms, "max_players": rooms.MAX_PLAYERS},
    )


def race(request):
    track_id = request.GET.get("track", "coast")
    room_code = (request.GET.get("room") or "").strip().upper()
    mode = "multiplayer" if room_code else "singleplayer"

    room = None
    if room_code:
        room = rooms.get_room(room_code)
        if room is None:
            return render(
                request,
                "racing/room_error.html",
                {"code": room_code, "tracks": TRACKS},
                status=404,
            )
        track_id = room["track"]

    selected_track = get_track(track_id)
    config = {
        "mode": mode,
        "track": selected_track["id"],
        "room": room_code,
        "laps": selected_track["laps"],
        "maxPlayers": rooms.MAX_PLAYERS,
    }
    return render(
        request,
        "racing/game.html",
        {
            "tracks": TRACKS,
            "selected_track": selected_track,
            "mode": mode,
            "room": room,
            "config_json": json.dumps(config),
        },
    )


@csrf_exempt
@require_http_methods(["GET", "POST"])
def api_rooms(request):
    """GET -> list of joinable rooms, POST -> create a room."""
    if request.method == "GET":
        return JsonResponse({"rooms": rooms.list_rooms()})

    try:
        payload = json.loads(request.body or b"{}")
    except json.JSONDecodeError:
        payload = {}
    track_id = payload.get("track", "coast")
    if not any(track["id"] == track_id for track in TRACKS):
        track_id = "coast"
    room = rooms.create_room(track_id)
    return JsonResponse({"room": room}, status=201)


@csrf_exempt
@require_http_methods(["GET"])
def api_room_detail(request, code):
    room = rooms.get_room(code)
    if room is None:
        return JsonResponse(
            {"error": "no_rooms", "message": "No rooms available."},
            status=404,
        )
    return JsonResponse({
        "room": {
            "code": room["code"],
            "track": room["track"],
            "players": len(room["players"]),
            "max_players": room["max_players"],
            "status": room["status"],
        }
    })
