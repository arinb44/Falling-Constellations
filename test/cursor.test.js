import { test, expect } from 'bun:test';
import { VORTEX, TORQUE, createCursor, moveCursor, releaseCursor, updateCursor, falloff } from '../src/cursor.js';
import { makeConstellation, drawConstellation, gapFor } from '../src/constellation.js';
import { fakeCtx, fakeSprites } from './fakes.js';

const view = { W: 1280, H: 800, DPR: 1 };
const look = { sprites: fakeSprites() };
const DT = 1 / 60;

// A figure of chosen stars, held in place unless told otherwise.
function figure(x, y, stars, over = {}) {
  const c = makeConstellation(x, y, false, -100);
  c.pts = stars.map(([px, py]) => ({ x: px, y: py, cls: 1, ph: 0 }));
  c.P = c.pts.map(() => ({ x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0, cls: 1, ph: 0 }));
  c.edges = c.pts.slice(1).map((_, i) => [i, i + 1]);
  return Object.assign(c, { spike: 0, depth: 1, vy: 0, rot: 0, rotSpeed: 0, swayAmp: 0, linesAt: 0, drawIn: 0.01 }, over);
}
// Distance of star i from where the figure's own position and angle put it.
function pushed(c, i) {
  const p = c.pts[i], cos = Math.cos(c.rot), sin = Math.sin(c.rot);
  return Math.hypot(c.P[i].x - c.x - (p.x * cos - p.y * sin) * c.depth, c.P[i].y - c.y - (p.x * sin + p.y * cos) * c.depth);
}
// Run the page's frame order on one figure; `path(t)` gives the cursor position or null when it is outside.
function run(c, cur, seconds, path, { dt = DT, from = 0, each, ctx = fakeCtx() } = {}) {
  const n = Math.round(seconds / dt);
  for (let f = 1; f <= n; f++) {
    const at = path(f * dt);
    if (at) moveCursor(cur, at[0], at[1]); else releaseCursor(cur);
    updateCursor(cur, dt);
    drawConstellation(ctx, view, c, from + f * dt, dt, cur, look);
    if (each) each(f * dt);
  }
}
const swipe = (y, speed = 600, x0 = 100) => t => [x0 + speed * t, y];

test('a 600 px/s swipe pushes a star 60 px away by at least 12 px and one 400 px away by under 1 px', () => {
  const c = figure(640, 400, [[0, 0], [0, 340], [0, -60]]);   // path at y = 340: stars at 60, 400 and 0 px
  let near = 0, far = 0;
  run(c, createCursor(), 1.8, swipe(340), { each() {
    near = Math.max(near, pushed(c, 0)); far = Math.max(far, pushed(c, 1));
  } });
  expect(near).toBeGreaterThanOrEqual(12);
  expect(far).toBeLessThan(1);
});

test('stars are back within 1 px 3 s after the cursor leaves, still falling and turning', () => {
  const c = figure(640, 200, [[0, 0], [50, 40], [-60, 30], [10, -70]], { vy: 30, rotSpeed: 0.2 });
  const cur = createCursor();
  run(c, cur, 0.9, swipe(230));
  expect(Math.max(...c.pts.map((_, i) => pushed(c, i)))).toBeGreaterThan(12);
  const y = c.y, rot = c.rot;
  run(c, cur, 3, () => null, { from: 0.9 });
  for (let i = 0; i < c.P.length; i++) expect(pushed(c, i)).toBeLessThan(1);
  expect(c.spin).toBe(0);
  expect(c.y).toBeCloseTo(y + 90);
  expect(c.rot).toBeGreaterThan(rot);
  const r3 = c.rot;
  run(c, cur, 1, () => null, { from: 3.9 });
  expect(c.rot - r3).toBeCloseTo(0.2);          // its own speed again
});

test('swiping past a figure spins it with the swipe, up to a cap', () => {
  const past = (y, speed) => {
    const c = figure(640, 400, [[0, 0], [50, 0]]);
    let peak = 0;
    run(c, createCursor(), 1.8 * 600 / speed, swipe(y, speed), { each() { if (Math.abs(c.spin) > Math.abs(peak)) peak = c.spin; } });
    return peak;
  };
  expect(past(340, 600)).toBeGreaterThan(0.5);   // rightwards above the centre: clockwise
  expect(past(460, 600)).toBeLessThan(-0.5);     // below the centre: the other way
  expect(past(400, 600)).toBeCloseTo(0);         // straight through: no lever arm
  expect(past(700, 600)).toBe(0);                // out of reach

  const c = figure(640, 400, [[0, 0], [50, 0]]);
  let peak = 0;
  run(c, createCursor(), 5, t => [640 + 90 * Math.cos(12 * t), 400 + 90 * Math.sin(12 * t)], { each() { peak = Math.max(peak, c.spin); } });
  expect(peak).toBe(TORQUE.MAX);
});

test('the whirlpool turns the way the cursor circles', () => {
  for (const way of [1, -1]) {
    const cur = createCursor();
    run(figure(640, 400, [[0, 0], [50, 0]]), cur, 2, t => [640 + 80 * Math.cos(6 * t), 400 + way * 80 * Math.sin(6 * t)]);
    expect(Math.sign(cur.twist)).toBe(way);
  }
});

test('at rest only a small twirl remains', () => {
  const cur = createCursor();
  const c = figure(640, 400, [[0, 0], [50, 0]]);
  run(c, cur, 0.9, swipe(340));
  const moving = Math.abs(cur.twist), at = [cur.x, cur.y];
  run(c, cur, 4, () => at, { from: 0.9 });
  expect(moving).toBeGreaterThan(0.9 * VORTEX.TWIST);
  expect(Math.abs(cur.twist)).toBeCloseTo(VORTEX.TWIST * VORTEX.REST, 2);
});

test('falloff is 1 at the cursor and 0 from the reach on', () => {
  expect(falloff(0, 200)).toBe(1);
  expect(falloff(200 * 200, 200)).toBe(0);
  expect(falloff(1e9, 200)).toBe(0);
});

test('extreme input never gives NaN or a push over 150 px', () => {
  const paths = [
    t => [640, 400],                                                 // exactly on the star
    t => [(5000 * t) % 1280, 370],                                   // 5000 px/s, wrapping round
    t => [640 + 250 * (Math.round(t / 0.05) % 2 ? 1 : -1), 380],     // 10000 px/s back and forth
    t => [640 + 90 * Math.cos(9 * t), 400 + 90 * Math.sin(9 * t)],   // pumping near the spring's own rate
    t => (Math.round(t / 0.05) % 3 ? [Math.random() * 1280, Math.random() * 800] : null)
  ];
  for (const path of paths) for (const dt of [0.05, DT]) {
    const c = figure(640, 400, [[0, 0], [70, 20], [-60, 50], [20, -110]]);
    const cur = createCursor();
    run(c, cur, 20, path, { dt, each() {
      for (let i = 0; i < c.P.length; i++) {
        expect(Number.isFinite(c.P[i].x + c.P[i].y + c.rot)).toBe(true);
        expect(pushed(c, i)).toBeLessThan(150);
      }
      expect(Math.abs(c.spin)).toBeLessThanOrEqual(TORQUE.MAX);
    } });
  }
  const cur = createCursor();
  moveCursor(cur, 5, 5); updateCursor(cur, 0);                       // a frame of no time
  expect(Number.isFinite(cur.twist)).toBe(true);
});

test('entering, jumping elsewhere and leaving never pops a star or counts as a swipe', () => {
  const c = figure(640, 400, [[0, 0], [70, 20], [-60, 50]]);
  const cur = createCursor(), was = c.pts.map(() => [NaN, NaN]);
  let step = 0;
  const each = () => c.P.forEach((q, i) => {
    if (was[i][0] === was[i][0]) step = Math.max(step, Math.hypot(q.x - was[i][0], q.y - was[i][1]));
    was[i] = [q.x, q.y];
  });
  run(c, cur, 1, () => null, { each });
  expect(step).toBe(0);
  run(c, cur, 1, () => [640, 330], { each, from: 1 });               // appears right beside the figure
  releaseCursor(cur);                                                // tab hidden, then back somewhere else
  run(c, cur, 1, () => [700, 460], { each, from: 2 });
  run(c, cur, 1, () => null, { each, from: 3 });
  expect(step).toBeGreaterThan(0);
  expect(step).toBeLessThan(2);                                      // px per frame
  expect(c.spin).toBe(0);
});

test('the parallax eases when the cursor enters at the edge', () => {
  const cur = createCursor();
  moveCursor(cur, 1280, 400, 1280); updateCursor(cur, DT);
  expect(cur.px).toBeGreaterThan(0);
  expect(cur.px).toBeLessThan(0.2);
  for (let f = 0; f < 120; f++) updateCursor(cur, DT);
  expect(cur.px).toBeCloseTo(1);
});

test('lines stay on the displaced stars and keep their gaps', () => {
  const c = figure(640, 400, [[0, 0], [80, 10], [70, 90]]);
  const ctx = fakeCtx(), ends = [];
  ctx.moveTo = (x, y) => ends.push([x, y]);
  ctx.lineTo = (x, y) => ends.push([x, y]);
  const gap = gapFor(1, 1);
  let peak = 0;
  run(c, createCursor(), 1.5, swipe(350), { ctx, each() {
    peak = Math.max(peak, pushed(c, 0));
    c.edges.forEach(([a, b], i) => {
      const [p, q] = [ends[i * 2], ends[i * 2 + 1]];
      expect(Math.hypot(p[0] - c.P[a].x, p[1] - c.P[a].y)).toBeCloseTo(gap);
      expect(Math.hypot(q[0] - c.P[b].x, q[1] - c.P[b].y)).toBeCloseTo(gap);
    });
    ends.length = 0;
  } });
  expect(peak).toBeGreaterThan(12);
});

test('the cursor cannot hold back the lines', () => {
  // on screen when undisturbed, but the twirl holds the top star above the margin
  const c = figure(640, 100, [[0, -70], [0, 0], [40, 60]], { linesAt: -1, born: 0 });
  const cur = createCursor();
  Object.assign(cur, { inside: true, presence: 1, twist: 1, x: 720, y: 100, tx: 720, ty: 100 });
  for (let f = 0; f < 50; f++) drawConstellation(fakeCtx(), view, c, f * DT, DT, cur, look);
  expect(c.linesAt).toBe(-1);                                        // stars still fading in
  expect(c.P[0].y).toBeLessThan(24);
  drawConstellation(fakeCtx(), view, c, 5, DT, cur, look);
  expect(c.linesAt).toBe(5);
});
