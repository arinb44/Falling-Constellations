/* ---------- cursor: a gravity lens that bends the constellations around the pointer (pure) ---------- */
import { clamp01 } from './util.js';

export const LENS = {
  REACH: 190,        // px; space beyond this is untouched
  REST: 34,          // px, strongest push with a resting cursor
  SWEEP: 26,         // px more at full speed; REST + SWEEP must stay under 0.35 * REACH or space folds over itself
  SPEED: 900,        // px/s of the lens that counts as full speed
  FOLLOW: 15,        // 1/s, how tightly the lens trails the pointer (critically damped spring)
  EASE: 8,           // 1/s, how fast the lens forms on entering and fades on leaving
  SETTLE: 0.25,      // s, how long the extra strength lingers after a sweep
  PARALLAX: 0.3      // s, how slowly the figures' sideways parallax follows the pointer
};

// The push is r * (1 - (r/REACH)^2)^2, scaled so that its peak (at r = REACH/√5) is 1 px per unit of strength.
const PEAK = 1 / (0.64 * LENS.REACH / Math.sqrt(5));
const INV_R2 = 1 / (LENS.REACH * LENS.REACH);

// tx, ty: pointer. x, y, vx, vy: the lens trailing it. on, von: presence 0–1 and its rate.
// px: parallax, -1 to 1 across the window. gain: current field strength, 0 when idle.
export const createCursor = () => ({ inside: false, tx: 0, ty: 0, tpx: 0, x: 0, y: 0, vx: 0, vy: 0, on: 0, von: 0, heat: 0, px: 0, gain: 0 });

export function moveCursor(cur, x, y, W) {
  cur.tx = x; cur.ty = y; cur.tpx = (x / W - 0.5) * 2;
  cur.inside = true;
}

export function releaseCursor(cur) { cur.inside = false; cur.tpx = 0; }

// One step per frame. The springs are solved exactly, so any dt is stable.
export function updateCursor(cur, dt) {
  // a faded lens re-forms under the pointer instead of flying in from where it was last seen
  if (cur.inside && cur.on < 0.002) { cur.x = cur.tx; cur.y = cur.ty; cur.vx = cur.vy = 0; }

  const f = Math.exp(-LENS.FOLLOW * dt);
  const ox = cur.x - cur.tx, oy = cur.y - cur.ty;
  const jx = (cur.vx + LENS.FOLLOW * ox) * dt, jy = (cur.vy + LENS.FOLLOW * oy) * dt;
  cur.x = cur.tx + (ox + jx) * f; cur.vx = (cur.vx - LENS.FOLLOW * jx) * f;
  cur.y = cur.ty + (oy + jy) * f; cur.vy = (cur.vy - LENS.FOLLOW * jy) * f;

  const goal = cur.inside ? 1 : 0;
  const g = Math.exp(-LENS.EASE * dt), oo = cur.on - goal, jo = (cur.von + LENS.EASE * oo) * dt;
  cur.on = goal + (oo + jo) * g; cur.von = (cur.von - LENS.EASE * jo) * g;

  const speed = clamp01(Math.sqrt(cur.vx * cur.vx + cur.vy * cur.vy) / LENS.SPEED);
  cur.heat += (speed - cur.heat) * (1 - Math.exp(-dt / LENS.SETTLE));
  cur.px += (cur.tpx - cur.px) * (1 - Math.exp(-dt / LENS.PARALLAX));
  cur.gain = clamp01(cur.on) * (LENS.REST + LENS.SWEEP * cur.heat) * PEAK;
  if (cur.gain < 1e-6) cur.gain = 0;      // idle: let the drawing skip the lens entirely
}

// Push at a point, as a share of its offset from the lens: x moves by (x - cur.x) * bendAt(cur, x, y).
// Zero at the centre and beyond REACH, with no kink at either.
export function bendAt(cur, x, y) {
  const dx = x - cur.x, dy = y - cur.y, k = 1 - (dx * dx + dy * dy) * INV_R2;
  return k > 0 ? cur.gain * k * k : 0;
}

// True when the segment a–b passes within reach of an active lens.
export function lensTouches(cur, ax, ay, bx, by) {
  if (!(cur.gain > 0)) return false;
  const ex = bx - ax, ey = by - ay;
  const s = clamp01(((cur.x - ax) * ex + (cur.y - ay) * ey) / (ex * ex + ey * ey || 1));
  const dx = ax + ex * s - cur.x, dy = ay + ey * s - cur.y;
  return (dx * dx + dy * dy) * INV_R2 < 1;
}
