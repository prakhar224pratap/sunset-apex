# Sunset Apex

A small pseudo-3D arcade racer in the browser: three laps on a coast road, against the ghost of the fastest lap on the board.

Play it at **[prakhar224pratap.github.io/sunset-apex](https://prakhar224pratap.github.io/sunset-apex/)**.

## Playing

| | Keyboard | Touch |
|---|---|---|
| Drive | Up or W | accelerates by itself |
| Brake | Down or S | BRAKE |
| Steer | Left/Right or A/D | hold the left or right half |
| Drift | Space or Shift (while steering) | DRIFT |
| Pause | Esc or P | II |
| Sound | M (off until you turn it on) | the sound tag |

Every race earns points: 250 for finishing, 200 for beating the ghost, 150 for a personal best and 250 for a lap in the global top 10. Points unlock the faster cars (700, 1,800 and 3,500). Finishing Sunset Coast opens Neon Coast.

## Ghosts and the board

A lap is recorded as the car's position ten times a second. Your best lap per track is kept in this browser as your own ghost. A new best can go on the global board with three initials; the board keeps the 50 fastest laps per track, each with its initials, car, time and ghost, and nothing else about the player.

You race, in this order: a ghost you picked from the board, the board's fastest, your own best, or no one. There are no made-up ghosts or entries.

The board lives in the hub in [vending-machine](https://github.com/prakhar224pratap/vending-machine) (`internal/game`), at `https://prakhar.alwaysdata.net/game`. It checks a replay against the track's length and the car's top speed before keeping it. If the hub is asleep or offline the game carries on with your own ghost.

## How it is made

No build step, no dependencies, no image files. Everything is drawn on a 480x270 canvas, scaled up with crisp pixels:

- `js/track.js`: the two tracks as loops of road segments with bends and hills, built the same way every time so a ghost always fits its road.
- `js/physics.js`, `js/race.js`: driving, laps and recording. Pure, so the tests drive the same code the game runs.
- `js/render.js`: segment-by-segment road projection, parallax sky, props and cars from far to near.
- `js/sprites.js`, `js/font.js`: the cars (original designs, no badges), palms, lamps, signs and a 5x7 pixel font, all drawn in code at start-up.
- `js/hud.js`, `js/screens.js`, `js/ui.js`: the HUD and menus.
- `js/audio.js`: engine and tyre sounds made with Web Audio.

## Running it locally

```bash
python3 -m http.server 8420 --bind 127.0.0.1
```

On localhost the game talks to a hub on `127.0.0.1:8080`; start it from `vending-machine` with `http://127.0.0.1:8420` in `ALLOWED_ORIGINS`.

```bash
node --test test/
```

The tests lap every track in every car with a bot, check the hub would accept each replay, and check the hub's track lengths and top speeds match the game's.
