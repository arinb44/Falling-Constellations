/* ---------- the cursor as a whirlpool: twirls nearby stars, spins figures it swipes past (pure) ---------- */
import { clamp01 } from './util.js';

export const VORTEX = {
  REACH: 210,          // px, no star further from the cursor than this is touched
  TWIST: 0.95,         // rad, twirl right at a fast-moving cursor (falls to 0 at REACH)
  REST: 0.16,          // share of the twirl left while the cursor rests
  FULL_SPEED: 450,     // px/s that gives the full twirl
  ENTER: 0.18, LEAVE: 0.28,       // s, easing as the cursor enters and leaves the window
  RISE: 0.07, CALM: 0.45,         // s, how fast the twirl builds with movement and settles at rest
  SPRING: 9, DAMPING: 0.72        // rad/s and damping ratio of each star's pull to its place
};
export const TORQUE = {
  REACH: 240,          // px from the figure's centre
  GAIN: 1.3e-4,        // rad/s of spin per px of lever arm and px of travel
  MAX: 1.8,            // rad/s, cap on the extra spin
  DECAY: 0.5,          // s, time constant back to the figure's own rotSpeed
  STILL: 0.008         // rad/s, extra spin too slow to see, dropped to 0
};
// The whirlpool turns the way the cursor last circled: 1 rad of recent turning sets it.
const TURN_MEMORY = 0.5, TURN_FLIP = 1, TURN_MIN_SPEED = 60, HAND_EASE = 0.2;
const VELOCITY_EASE = 0.05, PARALLAX_EASE = 0.12;

const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

export function createCursor() {
  return {
    inside: false, tx: 0, ty: 0, aim: 0,       // set by input events
    x: 0, y: 0, dx: 0, dy: 0,                  // position, and travel during this frame
    vx: 0, vy: 0, stir: 0, presence: 0,
    turn: 0, way: 1, hand: 1,                  // recent turning, chosen direction (±1), eased direction
    twist: 0,                                  // rad, signed twirl at the cursor this frame
    px: 0                                      // eased parallax, -1 to 1
  };
}

// Input events only record where the cursor is; updateCursor does the rest once per frame.
export function moveCursor(cur, x, y, W = 0) {
  cur.tx = x; cur.ty = y;
  if (W > 0) cur.aim = (x / W - 0.5) * 2;
  // coming in is not a swipe: start at the entry point with no travel
  if (!cur.inside) { cur.inside = true; cur.x = x; cur.y = y; cur.vx = cur.vy = 0; }
}
export function releaseCursor(cur) { cur.inside = false; }

export function updateCursor(cur, dt) {
  cur.dx = cur.dy = 0;
  if (!(dt > 0)) return;
  if (cur.inside) {
    cur.dx = cur.tx - cur.x; cur.dy = cur.ty - cur.y;
    cur.x = cur.tx; cur.y = cur.ty;
  }
  cur.presence += ((cur.inside ? 1 : 0) - cur.presence) * ease(dt, cur.inside ? VORTEX.ENTER : VORTEX.LEAVE);
  if (!cur.inside && cur.presence < 1e-3) cur.presence = 0;
  cur.px += (cur.aim - cur.px) * ease(dt, PARALLAX_EASE);

  const ox = cur.vx, oy = cur.vy, kv = ease(dt, VELOCITY_EASE);
  cur.vx += (cur.dx / dt - ox) * kv;
  cur.vy += (cur.dy / dt - oy) * kv;
  const was = Math.hypot(ox, oy), speed = Math.hypot(cur.vx, cur.vy);

  const stir = clamp01(speed / VORTEX.FULL_SPEED);
  cur.stir += (stir - cur.stir) * ease(dt, stir > cur.stir ? VORTEX.RISE : VORTEX.CALM);

  cur.turn *= Math.exp(-dt / TURN_MEMORY);
  if (was > TURN_MIN_SPEED && speed > TURN_MIN_SPEED) cur.turn += (ox * cur.vy - oy * cur.vx) / (was * speed);
  if (Math.abs(cur.turn) > TURN_FLIP) cur.way = Math.sign(cur.turn);
  cur.hand += (cur.way - cur.hand) * ease(dt, HAND_EASE);

  cur.twist = VORTEX.TWIST * (VORTEX.REST + (1 - VORTEX.REST) * cur.stir) * cur.hand * cur.presence;
}

// 1 at the cursor, easing to exactly 0 at the reach.
export function falloff(r2, reach) {
  const k = 1 - r2 / (reach * reach);
  return k > 0 ? k * k : 0;
}

// How far along this frame's travel (0–1) the cursor came closest to a point, so fast swipes skip nothing.
function closest(cur, x, y) {
  const L2 = cur.dx * cur.dx + cur.dy * cur.dy;
  return L2 > 0 ? clamp01(1 + ((x - cur.x) * cur.dx + (y - cur.y) * cur.dy) / L2) : 1;
}

// A swipe past the figure's centre drags it round: torque = lever arm × travel.
export function spinFigure(c, cur, dt) {
  c.spin *= Math.exp(-dt / TORQUE.DECAY);
  if (cur.presence > 0 && (cur.dx || cur.dy)) {
    const back = 1 - closest(cur, c.x, c.y);
    const rx = cur.x - cur.dx * back - c.x, ry = cur.y - cur.dy * back - c.y;
    const push = (rx * cur.dy - ry * cur.dx) * falloff(rx * rx + ry * ry, TORQUE.REACH);
    c.spin = Math.min(TORQUE.MAX, Math.max(-TORQUE.MAX, c.spin + push * TORQUE.GAIN * cur.presence));
  }
  if (Math.abs(c.spin) < TORQUE.STILL) c.spin = 0;
}

// Spring a star's offset (q.ox, q.oy) towards its undisturbed place (hx, hy) turned about the cursor.
export function twirlStar(q, hx, hy, cur, dt) {
  let gx = 0, gy = 0;
  if (cur.twist) {
    const back = 1 - closest(cur, hx, hy);
    const rx = hx - cur.x + cur.dx * back, ry = hy - cur.y + cur.dy * back;
    const a = cur.twist * falloff(rx * rx + ry * ry, VORTEX.REACH);
    if (a) {
      const cos = Math.cos(a) - 1, sin = Math.sin(a);
      gx = rx * cos - ry * sin; gy = rx * sin + ry * cos;
    }
  }
  const k = VORTEX.SPRING * VORTEX.SPRING, d = 2 * VORTEX.DAMPING * VORTEX.SPRING;
  q.vx += ((gx - q.ox) * k - q.vx * d) * dt;
  q.vy += ((gy - q.oy) * k - q.vy * d) * dt;
  q.ox += q.vx * dt; q.oy += q.vy * dt;
}
