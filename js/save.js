// What this browser remembers: points, the best lap (with its ghost) per track, which
// tracks were finished, initials and the sound setting. Only in localStorage; nothing of
// it leaves the browser except a lap you choose to put on the board.
import { CARS } from './config.js?v=20261213190235';

const KEY = 'sunset-apex:v1';

const fresh = () => ({ points: 0, best: {}, done: {}, initials: '', sound: false, car: 'hatch', track: 'sunset-coast' });

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') return { ...fresh(), ...s };
  } catch { /* private mode or bad JSON: start fresh */ }
  return fresh();
}

export function store(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage full or blocked */ }
}

export const unlocked = (save, car) => save.points >= car.cost;

export const nextUnlock = (save) => CARS.find((c) => !unlocked(save, c)) || null;

export const trackOpen = (save, id) => id === 'sunset-coast' || Boolean(save.done['sunset-coast']);
