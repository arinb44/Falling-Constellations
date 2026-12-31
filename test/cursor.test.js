import { test, expect } from 'bun:test';
import { WAKE, createCursor, moveCursor, releaseCursor, stepCursor, pushStar, falloff } from '../src/cursor.js';
import { makeConstellation, drawConstellation, gapFor } from '../src/constellation.js';
import { fakeCtx, fakeSprites } from './fakes.js';

const DT = 1 / 60;
const star = () => ({ x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0 });
// One frame for a star whose home is (hx, hy); returns how far from home it is drawn.
function step(cur, q, hx, hy, dt = DT) {
  stepCursor(cur, dt);
  q.x = hx; q.y = hy;
  pushStar(cur, q);
  return Math.hypot(q.x - hx, q.y - hy);
}
// Sweep past a star `off` px from the path; returns the peak displacement.
function pass(off, speed, dt, cur = createCursor(), q = star()) {
  let peak = 0;
  for (let x = -600; x <= 600; x += speed * dt) { moveCursor(cur, x, 0); peak = Math.max(peak, step(cur, q, 0, off, dt)); }
  return peak;
}

test('a 600 px/s pass moves a star 60 px away by at least 12 px, and one 400 px away by under 1 px', () => {
  expect(pass(60, 600, DT)).toBeGreaterThanOrEqual(12);
  expect(pass(400, 600, DT)).toBeLessThan(1);
});

test('the wake is the same at any frame rate, and a fast swipe skips no star', () => {
  for (const speed of [300, 600, 5000]) {
    const ref = pass(60, speed, 1 / 240);
    for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.05]) expect(Math.abs(pass(60, speed, dt) - ref)).toBeLessThan(ref * 0.1);
  }
  // one single jump right across the star
  const cur = createCursor(), q = star();
  moveCursor(cur, -2000, 0); step(cur, q, 0, 30);
  moveCursor(cur, 2000, 0);
  let peak = 0;
  for (let f = 0; f < 30; f++) peak = Math.max(peak, step(cur, q, 0, 30));
  expect(peak).toBeGreaterThan(12);
});

test('stars are shoved outward and along the swipe, then swing back past home', () => {
  const cur = createCursor(), q = star();
  for (let x = -600; x <= 0; x += 10) { moveCursor(cur, x, 0); step(cur, q, 0, 60); }
  expect(q.ox).toBeGreaterThan(5);
  expect(q.oy).toBeGreaterThan(5);
  releaseCursor(cur);
  let lowest = 0;
  for (let f = 0; f < 120; f++) { step(cur, q, 0, 60); lowest = Math.min(lowest, q.oy); }
  expect(lowest).toBeLessThan(-1);                    // underdamped: overshoots a little
  expect(lowest).toBeGreaterThan(-20);
});

test('a resting cursor holds a small push that eases in and out', () => {
  const cur = createCursor(), q = star();
  moveCursor(cur, 0, 0);
  let prev = 0, m = 0;
  const smoothly = () => { m = step(cur, q, 60, 0); expect(Math.abs(m - prev)).toBeLessThan(2); prev = m; };
  for (let f = 0; f < 240; f++) smoothly();
  expect(q.x).toBeGreaterThan(60 + 5);
  expect(m).toBeLessThan(WAKE.REST);
  releaseCursor(cur);
  for (let f = 0; f < 180; f++) smoothly();
  expect(m).toBeLessThan(0.1);
});

test('a returning cursor or a new finger does not sweep across from the old position', () => {
  const cur = createCursor(), q = star();
  moveCursor(cur, -500, 0, 1); step(cur, q, 0, 30);
  releaseCursor(cur, 2); expect(cur.on).toBe(true);   // another pointer's release is ignored
  releaseCursor(cur, 1); expect(cur.on).toBe(false);
  moveCursor(cur, 500, 0, 1); step(cur, q, 0, 30);
  expect(cur.len).toBe(0);
  moveCursor(cur, -500, 0, 2); step(cur, q, 0, 30);
  expect(cur.len).toBe(0);
  expect(Math.hypot(q.vx, q.vy)).toBeLessThan(1e-9);
});

test('extremes stay finite and under 150 px: dt = 0.05, 5000 px/s, frantic scrubbing, cursor on the star', () => {
  for (const dt of [0, DT, 0.05]) for (const off of [0, 1, 40]) {
    const cur = createCursor(), q = star();
    for (let f = 0; f < 1200; f++) {
      const s = (f * 5000 * (dt || DT)) % 800;
      moveCursor(cur, f % 100 < 80 ? (s < 400 ? s - 200 : 600 - s) : 0, 0);
      const m = step(cur, q, 0, off, dt);
      expect(Number.isFinite(m)).toBe(true);
      expect(m).toBeLessThan(150);
    }
    releaseCursor(cur);
    let m = 0;
    for (let t = 0; t < 3; t += 0.05) m = step(cur, q, 0, off, 0.05);
    expect(m).toBeLessThan(1);
  }
});

test('falloff is 1 at the cursor and eases to 0 at the radius', () => {
  expect(falloff(0)).toBe(1);
  expect(falloff(WAKE.RADIUS ** 2)).toBe(0);
  expect(falloff(1e9)).toBe(0);
});

/* ---------- whole figures ---------- */
const view = { W: 1000, H: 800, DPR: 1 }, mouse = { px: 0 }, look = { sprites: fakeSprites() };
const twin = c => structuredClone(c);

test('every star is home within 3 s of the cursor leaving, while the figure keeps falling and turning', () => {
  for (let r = 0; r < 20; r++) {
    const c = makeConstellation(500, 200, false, 0), still = twin(c), cur = createCursor(), ctx = fakeCtx();
    let t = 0, peak = 0;
    const frame = () => {
      t += DT;
      stepCursor(cur, DT);
      drawConstellation(ctx, view, c, t, DT, mouse, look, cur);
      drawConstellation(ctx, view, still, t, DT, mouse, look);
      return Math.max(...c.P.map((p, i) => Math.hypot(p.x - still.P[i].x, p.y - still.P[i].y)));
    };
    for (let x = 100; x < 900; x += 10) { moveCursor(cur, x, c.y); peak = Math.max(peak, frame()); }
    expect(peak).toBeGreaterThan(12);
    releaseCursor(cur);
    const { y, rot } = c;
    let m = 0;
    for (let f = 0; f < 180; f++) m = frame();
    expect(m).toBeLessThan(1);
    expect(c.y - y).toBeCloseTo(c.vy * 3);
    expect(c.rot - rot).toBeCloseTo(c.rotSpeed * 3);
  }
});

test('lines stay attached to the displaced stars and keep their gaps', () => {
  const c = makeConstellation(500, 400, false, 0), cur = createCursor(), ctx = fakeCtx();
  c.vy = 0;
  const segs = [];
  let from = null;
  ctx.moveTo = (x, y) => { from = [x, y]; };
  ctx.lineTo = (x, y) => { segs.push([...from, x, y]); };
  c.linesAt = 0;
  for (let f = 0; f < 60; f++) {
    moveCursor(cur, 200 + f * 10, 400);
    stepCursor(cur, DT);
    segs.length = 0;
    drawConstellation(ctx, view, c, 20 + f * DT, DT, mouse, look, cur);
  }
  const P = c.P, drawn = c.edges.filter(([a, b]) =>
    Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y) > gapFor(P[a].cls, c.depth) + gapFor(P[b].cls, c.depth));
  expect(Math.max(...P.map(p => Math.hypot(p.ox, p.oy)))).toBeGreaterThan(5);
  expect(segs.length).toBe(drawn.length);
  drawn.forEach(([a, b], i) => {
    const [x0, y0, x1, y1] = segs[i];
    expect(Math.hypot(x0 - P[a].x, y0 - P[a].y)).toBeCloseTo(gapFor(P[a].cls, c.depth));
    expect(Math.hypot(x1 - P[b].x, y1 - P[b].y)).toBeCloseTo(gapFor(P[b].cls, c.depth));
    // both ends lie on the straight line between the two stars
    expect(Math.hypot(x0 - P[a].x, y0 - P[a].y) + Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x1 - P[b].x, y1 - P[b].y))
      .toBeCloseTo(Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y));
  });
});

test('the cursor cannot hold back or trigger the lines: the gate uses undisturbed positions', () => {
  for (let r = 0; r < 20; r++) {
    const c = makeConstellation(500, 0, true, 0), still = twin(c), cur = createCursor(), ctx = fakeCtx();
    for (let f = 1; f < 1200; f++) {
      moveCursor(cur, 500 + 150 * Math.sin(f / 5), 20);      // scrubbing at the top edge
      stepCursor(cur, DT);
      drawConstellation(ctx, view, c, f * DT, DT, mouse, look, cur);
      drawConstellation(ctx, view, still, f * DT, DT, mouse, look);
    }
    expect(still.linesAt).toBeGreaterThan(0);
    expect(c.linesAt).toBe(still.linesAt);
  }
});
