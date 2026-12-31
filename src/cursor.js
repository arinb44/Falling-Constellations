/* ---------- cursor wake: stars on damped springs, shoved by the pointer (pure) ---------- */
// Every star is a small mass tied by a spring to its undisturbed ("home") position. A moving cursor
// shoves the stars near its path outward and along the swipe, like a hand through water; a resting
// one holds a gentle push. All distances are px, measured from home, so the springs cannot feed back.
import { clamp01 } from './util.js';

export const WAKE = {
  RADIUS: 170,      // reach of the cursor
  SOFT: 20,         // the outward push fades to nothing this close to the cursor, so it has no singular centre
  REST: 18,         // offset held by a resting cursor
  PUSH: 3.6,        // outward shove, px/s per px the cursor travels
  DRAG: 2.6,        // shove along the swipe, same unit
  FREQ: 7,          // spring, rad/s (about 0.9 s per swing)
  DAMP: 0.32,       // damping ratio: under 1, so stars overshoot and wobble a little
  MAX_SPEED: 900,   // cap on a star's speed, px/s
  MAX: 90,          // drawn offsets level off below this
  EASE_IN: 0.12, EASE_OUT: 0.25   // time constants of the resting push as the cursor enters and leaves, s
};
const SAMPLES = 4;  // points along the swept path where the shove is evaluated, per star and frame

export function createCursor() {
  return {
    on: false, id: -1, x: 0, y: 0,            // latest pointer position, written by the events
    toX: 0, toY: 0,                           // position at the last step
    fromX: 0, fromY: 0, ux: 0, uy: 0, len: 0, // path swept since the step before, as start, direction, length
    presence: 0,                              // 0–1, eases the resting push in and out
    xx: 1, xv: 0, vx: 0, vv: 1                // exact spring step for this frame's dt
  };
}

// A pointer that has just arrived, or a different one, starts a new path instead of sweeping across.
export function moveCursor(cur, x, y, id = 0) {
  if (!cur.on || cur.id !== id) { cur.toX = x; cur.toY = y; }
  cur.on = true; cur.id = id;
  cur.x = x; cur.y = y;
}

export function releaseCursor(cur, id = cur.id) { if (id === cur.id) cur.on = false; }

// Once per frame, before any star: take the path since the last frame and solve the spring for dt.
export function stepCursor(cur, dt) {
  cur.fromX = cur.toX; cur.fromY = cur.toY;
  cur.toX = cur.x; cur.toY = cur.y;
  const dx = cur.toX - cur.fromX, dy = cur.toY - cur.fromY;
  cur.len = Math.hypot(dx, dy);
  cur.ux = cur.len > 0 ? dx / cur.len : 0;
  cur.uy = cur.len > 0 ? dy / cur.len : 0;
  cur.presence += ((cur.on ? 1 : 0) - cur.presence) * (1 - Math.exp(-dt / (cur.on ? WAKE.EASE_IN : WAKE.EASE_OUT)));

  // closed-form damped spring, so any dt is stable
  const g = WAKE.DAMP * WAKE.FREQ, w = WAKE.FREQ * Math.sqrt(1 - WAKE.DAMP * WAKE.DAMP);
  const k = Math.exp(-g * dt), c = Math.cos(w * dt), s = Math.sin(w * dt) / w;
  cur.xx = k * (c + g * s); cur.xv = k * s;
  cur.vx = -k * s * WAKE.FREQ * WAKE.FREQ; cur.vv = k * (c - g * s);
}

// 1 at the cursor, easing to 0 at RADIUS.
export function falloff(d2) {
  const k = clamp01(1 - d2 / (WAKE.RADIUS * WAKE.RADIUS));
  return k * k;
}

// Move star q (x, y at home; ox, oy, vx, vy its spring state) by one step and shift x, y to where it is drawn.
export function pushStar(cur, q) {
  // shove: integrate over the part of the path within reach, so a fast swipe skips nobody
  if (cur.len > 0) {
    const rx = q.x - cur.fromX, ry = q.y - cur.fromY;
    const along = rx * cur.ux + ry * cur.uy, off = rx * cur.uy - ry * cur.ux;
    const half2 = WAKE.RADIUS * WAKE.RADIUS - off * off;
    if (half2 > 0) {
      const half = Math.sqrt(half2), a = Math.max(0, along - half), b = Math.min(cur.len, along + half);
      const ds = (b - a) / SAMPLES;
      for (let i = 0; ds > 0 && i < SAMPLES; i++) {
        const s = a + (i + 0.5) * ds, dx = rx - cur.ux * s, dy = ry - cur.uy * s;
        const d2 = dx * dx + dy * dy, f = falloff(d2) * ds;
        const out = WAKE.PUSH * f / Math.sqrt(d2 + WAKE.SOFT * WAKE.SOFT);
        q.vx += dx * out + cur.ux * WAKE.DRAG * f;
        q.vy += dy * out + cur.uy * WAKE.DRAG * f;
      }
      const v = Math.hypot(q.vx, q.vy);
      if (v > WAKE.MAX_SPEED) { q.vx *= WAKE.MAX_SPEED / v; q.vy *= WAKE.MAX_SPEED / v; }
    }
  }

  // spring towards home, or towards the offset a resting cursor holds
  const dx = q.x - cur.toX, dy = q.y - cur.toY, d2 = dx * dx + dy * dy;
  const rest = WAKE.REST * cur.presence * falloff(d2) / Math.sqrt(d2 + WAKE.SOFT * WAKE.SOFT);
  const tx = dx * rest, ty = dy * rest;
  const ex = q.ox - tx, ey = q.oy - ty, vx = q.vx, vy = q.vy;
  q.ox = tx + ex * cur.xx + vx * cur.xv; q.vx = ex * cur.vx + vx * cur.vv;
  q.oy = ty + ey * cur.xx + vy * cur.xv; q.vy = ey * cur.vx + vy * cur.vv;

  const lim = 1 / Math.sqrt(1 + (q.ox * q.ox + q.oy * q.oy) / (WAKE.MAX * WAKE.MAX));
  q.x += q.ox * lim; q.y += q.oy * lim;
}
