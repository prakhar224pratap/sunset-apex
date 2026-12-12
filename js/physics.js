// One step of driving. Pure: the same inputs always give the same car, so it can be tested.
import { CENTRIFUGAL } from './config.js';

// input: { up, down, left, right, drift } as booleans
export function drive(car, state, input, curve, dt) {
  let { speed, x } = state;
  const pct = speed / car.top;
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const drifting = Boolean(input.drift && steer !== 0 && pct > 0.45);

  const turn = dt * 2 * pct * (drifting ? 1.45 * car.drift : car.grip);
  x += steer * turn;
  // bends push the car to their outside; a drift fights it harder
  x -= dt * 2 * pct * pct * curve * CENTRIFUGAL * (drifting ? 0.75 : 1);

  if (input.up) speed += car.accel * dt;
  else if (input.down) speed -= car.top * dt;
  else speed -= (car.top / 5) * dt;

  const offroad = Math.abs(x) > 1;
  if (offroad && speed > car.top / 4) speed -= (car.top / 2) * dt;
  if (drifting) speed -= car.top * 0.06 * dt; // tyres scrub a little speed

  x = Math.max(-2.2, Math.min(2.2, x));
  speed = Math.max(0, Math.min(car.top, speed));
  return { speed, x, steer, drifting, offroad };
}
