# SUYOG Formula — 3D Racing Game

A modern **3D formula racing game** built with **Python, Django, Django Channels, and Three.js (WebGL)**.
Race solo against AI drivers, or create a room and race friends over WebSockets.

---

## 1. What is included

- **Full 3D rendering** — Three.js r160 with PBR materials, image-based lighting, real-time shadows, bloom, colour grading, fog and a particle system.
- **Five circuits**, each with its own theme and scenery:
  | Circuit | Theme | Length |
  |---|---|---|
  | Coastal Sprint | Sunshine coast, palms, beach | ~1353 m |
  | Neon City GP | Night city, neon towers, street lamps | ~1401 m |
  | Alpine Pass | Mountains, pines, snow peaks | ~1388 m |
  | Marina Grand Prix | Traced from an official circuit map | ~1289 m |
  | Vertex Raceway | Traced from an official circuit map | ~1360 m |
- **Single player** — 3–5 AI drivers with different skill levels and racing lines.
- **Multiplayer rooms** — Create Room (shareable 6-digit code) or Join Room from a live rooms list.
- **Formula car engine sound** — fully procedural WebAudio synthesis (no audio files): RPM-driven engine note, intake roar, wind rush, tyre-skip and collision impacts.
- **Trackside lighting** — lamp posts, glowing light pools on the tarmac and real point lights on night circuits.
- **F1-style furniture** — gravel run-off, red/white kerbs, tyre stacks, advertising boards, grandstands, start lights.
- **HUD** — position, lap, lap time, best lap, speedometer with gear, minimap, race feed and results screen.
- **Reset / Respawn** — returns the car to the track *at the spot where it got stuck*, keeping all lap stats.

## 2. Project structure

```text
formula game/
│
├── manage.py
├── requirements.txt
├── README.md
│
├── config/                 # Django project (settings, urls, ASGI)
│   ├── settings.py
│   ├── urls.py
│   └── asgi.py
│
├── racing/                 # App
│   ├── views.py            # pages + room API + track metadata
│   ├── rooms.py            # in-memory live room registry
│   ├── consumers.py        # WebSocket room handler
│   └── routing.py
│
├── templates/racing/
│   ├── home.html           # track selection / room lobby
│   ├── game.html           # the race page
│   └── room_error.html
│
└── static/racing/
    ├── vendor/             # three.module.js + postprocessing addons
    ├── css/style.css
    └── js/
        ├── game.js         # main loop, camera, race state
        ├── track.js        # circuit geometry + scenery + lighting
        ├── physics.js      # car physics
        ├── car.js          # car mesh
        ├── ai.js           # AI drivers
        ├── audio.js        # procedural engine/tyre sound
        ├── fx.js           # post-processing, IBL, particles, haze
        ├── hud.js          # HUD + minimap
        ├── net.js          # WebSocket client
        └── home.js         # home page
```

## 3. Requirements

- Python 3.10 or newer
- A browser with WebGL2 support
- Internet connection for the first `pip install`

## 4. Setup and run (Windows)

Open a terminal in the project folder and run each command separately:

```powershell
python -m venv venv
venv\Scripts\activate
python -m pip install -r requirements.txt
python manage.py migrate
```

### Start the server

The game is served over ASGI (needed for WebSockets), so start **daphne**:

```powershell
python -m daphne -b 127.0.0.1 -p 8000 config.asgi:application
```

> `python manage.py runserver` also works for the pages, but WebSockets need the ASGI server.
> daphne has **no auto-reload** — restart it after changing Python code.

Then open:

http://127.0.0.1:8000/

## 5. Controls

| Key | Action |
|---|---|
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake |
| `A` / `←` | Steer left |
| `D` / `→` | Steer right |
| `Space` | Drift / handbrake |
| `C` | Cycle camera (chase / cockpit / wide) |
| `R` | Respawn at the stuck location |
| `Esc` | Pause |

Touch controls appear automatically on phones and tablets.

## 6. Multiplayer

1. Start the daphne server.
2. Open the game in two browser tabs.
3. In the first tab press **CREATE ROOM** — you get a shareable room code.
4. In the second tab press **JOIN ROOM** and pick the room from the live list (or enter the code).
5. The host starts the race; everyone drives.

Rooms exist only in memory and only while they are live and joinable — nothing is written to the database, and empty rooms expire automatically.

> This is a local-development setup: the room registry is per-process, so run everything on one machine.
> A public deployment needs a shared channel layer (e.g. Redis) and server-authoritative physics.

## 7. Notes and limitations

- Physics are client-side and arcade-flavoured, not a simulator-grade tyre model.
- Lap counting uses track progress along the circuit centreline.
- Multiplayer sends position/heading snapshots and interpolates them on the other clients; collisions between remote cars are approximate.
- Track geometry is generated procedurally: control points are filleted to guarantee a minimum corner radius well above the car's minimum turning radius, so every circuit is genuinely drivable.
- Audio starts after the first key press or click (browser autoplay policy).

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| Static files 404 | Run through daphne with `DEBUG=True` (default), which serves `static/` explicitly. |
| WebSockets fail | Make sure you are on the daphne ASGI server, not `runserver`. |
| No sound | Click or press a key once — browsers block audio until a user gesture. |
| Rooms not listed | Rooms only appear while live and non-empty; refresh both tabs. |
