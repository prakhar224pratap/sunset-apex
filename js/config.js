// Everything the game is tuned by. Car top speeds and track lengths are also known to the
// hub (internal/game/game.go in vending-machine), which checks replays against them;
// test/lap.test.js fails if the two disagree.

export const W = 480;
export const H = 270;

export const SEG_LEN = 200; // road units per segment
export const ROAD_W = 2000; // half the road's width, in road units
export const CAM_H = 1000;
export const FOV = 100;
export const CAM_D = 1 / Math.tan(((FOV / 2) * Math.PI) / 180);
export const PLAYER_Z = CAM_H * CAM_D; // how far ahead of the camera the player's car sits
export const DRAW_DIST = 200; // segments drawn ahead
export const LAPS = 3;
export const SAMPLE_HZ = 10; // ghost samples a second
export const STEP = 1 / 60; // physics runs in fixed steps, whatever the screen's frame rate
export const RUNUP = 120 * SEG_LEN; // a rolling start: the timer starts at the line, already near top speed
export const DRIFT_CAP = 0.92; // holding a drift bleeds speed down to this share of top speed

export const CENTRIFUGAL = 0.3;

// stats are 1..10 bars on the garage screen
export const CARS = [
  {
    id: 'hatch', name: 'STARTER HATCH', cls: 'HATCHBACK', cost: 0, engine: '1.6L FOUR',
    top: 11000, accel: 2600, grip: 1.0, drift: 0.9,
    stats: { speed: 4, accel: 5, grip: 7, drift: 4 },
    paint: ['#f2c230', '#c99716', '#7a5a0c'],
  },
  {
    id: 'rally', name: 'RALLY COUPE', cls: 'RALLY', cost: 600, engine: '2.0L TURBO FOUR',
    top: 12000, accel: 3000, grip: 1.12, drift: 1.0,
    stats: { speed: 5, accel: 7, grip: 8, drift: 6 },
    paint: ['#2f6fe0', '#1f4fa8', '#122f66'],
  },
  {
    id: 'gt', name: 'TURBO GT', cls: 'SUPERCAR', cost: 1500, engine: '4.2L TWIN TURBO V8',
    top: 13000, accel: 3300, grip: 1.05, drift: 1.12,
    stats: { speed: 7, accel: 8, grip: 6, drift: 7 },
    paint: ['#e0302f', '#a81f22', '#5e1014'],
  },
  {
    id: 'aero', name: 'APEX AERO', cls: 'TRACK RACER', cost: 2500, engine: '5.0L V10',
    top: 14000, accel: 3700, grip: 1.25, drift: 1.05,
    stats: { speed: 9, accel: 9, grip: 9, drift: 6 },
    paint: ['#2fae5a', '#1f7d3e', '#0f4a24'],
  },
];

export const carById = (id) => CARS.find((c) => c.id === id) || CARS[0];

// km/h shown on the dial: the fastest car tops out at 320
export const kmh = (speed) => Math.round((speed / 14000) * 320);

export const POINTS = {
  finish: 250, // finishing a race
  beatGhost: 200, // a best lap faster than the ghost you raced
  personalBest: 150, // a new best lap on this track
  board: 250, // a lap that makes the global top 10
};
