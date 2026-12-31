import { test, expect } from 'bun:test';
import { LENS, createCursor, moveCursor, releaseCursor, updateCursor, bendAt, lensTouches } from '../src/cursor.js';
import { makeConstellation, drawConstellation, gapFor } from '../src/constellation.js';
import { fakeCtx, fakeSprites } from './fakes.js';

const W = 1280, H = 800, DT = 1 / 60;
const view = { W, H, DPR: 1 }, look = { sprites: fakeSprites() };
const shift = (cur, x, y) => Math.hypot(x - cur.x, y - cur.y) * bendAt(cur, x, y);

// Peak displacement of a fixed star while the cursor crosses the window at height y.
function sweep(star, y, speed, dt) {
  const cur = createCursor();
  let peak = 0;
  for (let x = 0; x <= W; x += speed * dt) {
    moveCursor(cur, x, y, W); updateCursor(cur, dt);
    peak = Math.max(peak, shift(cur, star.x, star.y));
  }
  return { cur, peak };
}
function resting(x, y) {
  const cur = createCursor();
  moveCursor(cur, x, y, W);
  for (let i = 0; i < 120; i++) updateCursor(cur, DT);
  return cur;
}
// Records every stroked path as a list of points.
function pathCtx() {
  const ctx = fakeCtx(), paths = [];
  ctx.moveTo = (x, y) => { paths.push([[x, y]]); };
  ctx.lineTo = (x, y) => { paths.at(-1).push([x, y]); };
  return { ctx, paths };
}

test('a 600 px/s pass moves a star 60 px from its path by 12 px or more, and one 400 px away not at all', () => {
  expect(sweep({ x: 640, y: 460 }, 400, 600, DT).peak).toBeGreaterThanOrEqual(12);
  expect(sweep({ x: 640, y: 700 }, 300, 600, DT).peak).toBeLessThan(1);
});

test('the lens works at rest, and speed strengthens it', () => {
  const cur = resting(640, 400);
  expect(shift(cur, 640 + LENS.REACH / Math.sqrt(5), 400)).toBeCloseTo(LENS.REST, 1);
  expect(sweep({ x: 640, y: 460 }, 400, 900, DT).peak).toBeGreaterThan(LENS.REST * 1.2);
});

test('the lens trails the pointer, then settles on it', () => {
  const { cur } = sweep({ x: 0, y: 0 }, 400, 600, DT);
  expect(cur.x).toBeLessThan(cur.tx - 20);
  for (let i = 0; i < 60; i++) updateCursor(cur, DT);
  expect(cur.x).toBeCloseTo(cur.tx, 1);
});

test('space never folds: points along a ray keep their order at full strength', () => {
  const cur = createCursor();
  moveCursor(cur, 0, 0, W); updateCursor(cur, DT);
  cur.x = cur.y = 0;
  cur.gain = (LENS.REST + LENS.SWEEP) * resting(0, 0).gain / LENS.REST;
  let prev = -1;
  for (let r = 0; r < LENS.REACH + 20; r++) {
    const out = r + r * bendAt(cur, r, 0);
    expect(out).toBeGreaterThan(prev);
    prev = out;
  }
});

test('the lens eases in and out without a pop, and is gone within 3 s', () => {
  const cur = createCursor(), star = { x: 720, y: 400 };
  let prev = 0;
  const step = () => {
    updateCursor(cur, DT);
    const d = shift(cur, star.x, star.y);
    expect(Math.abs(d - prev)).toBeLessThan(2.5);
    prev = d;
  };
  moveCursor(cur, 640, 400, W);
  for (let i = 0; i < 90; i++) step();
  expect(prev).toBeGreaterThan(12);
  releaseCursor(cur);
  for (let i = 0; i < 180; i++) step();
  expect(cur.gain).toBe(0);
  expect(Math.abs(cur.px)).toBeLessThan(0.01);
});

test('extreme input stays finite and under 150 px', () => {
  for (const dt of [0, 0.001, 0.05]) {
    const cur = createCursor();
    for (let i = 0; i < 400; i++) {
      const x = Math.abs((i * 5000 * dt) % (2 * W) - W);
      if (i % 97 === 96) releaseCursor(cur); else moveCursor(cur, x, 400, W);
      updateCursor(cur, dt);
      for (const v of [cur.x, cur.y, cur.gain, cur.px]) expect(Number.isFinite(v)).toBe(true);
      expect(bendAt(cur, cur.x, cur.y) * 0).toBe(0);
      for (let r = 0; r <= LENS.REACH; r += 20) expect(shift(cur, cur.x + r, cur.y)).toBeLessThan(150);
    }
  }
});

test('a drawn figure recovers to its undisturbed path while it keeps falling and turning', () => {
  const c = makeConstellation(640, 300, false, 0), twin = structuredClone(c), cur = createCursor(), ctx = fakeCtx();
  const calm = { px: 0 };
  let peak = 0, rot = 0, y = 0;
  const off = () => Math.max(...c.P.map((p, i) => Math.hypot(p.x - twin.P[i].x, p.y - twin.P[i].y)));
  for (let f = 1; f <= 380; f++) {
    if (f <= 200) moveCursor(cur, 640 - 600 + f * 6, 320, W);
    if (f === 200) { releaseCursor(cur); rot = c.rot; y = c.y; }
    updateCursor(cur, DT);
    calm.px = cur.px;
    drawConstellation(ctx, view, c, f * DT, DT, cur, look);
    drawConstellation(ctx, view, twin, f * DT, DT, calm, look);
    peak = Math.max(peak, off());
  }
  expect(peak).toBeGreaterThan(12);
  expect(off()).toBeLessThan(1);
  expect(c.rot - rot).toBeCloseTo(c.rotSpeed * 181 * DT, 5);
  expect(c.y - y).toBeCloseTo(c.vy * 181 * DT, 5);
});

test('bent lines stay attached: they run from gap to gap between the displaced stars', () => {
  for (let r = 0; r < 50; r++) {
    const c = makeConstellation(640, 400, false, 0);
    c.vy = c.rotSpeed = c.swayAmp = 0;
    const cur = resting(660, 380), a = pathCtx();
    drawConstellation(fakeCtx(), view, c, 10, 0, cur, look);
    drawConstellation(a.ctx, view, c, 20, 0, cur, look);
    let i = 0;
    for (const [m, n] of c.edges) {
      const A = c.P[m], B = c.P[n], ga = gapFor(A.cls, c.depth), gb = gapFor(B.cls, c.depth);
      if (Math.hypot(B.x - A.x, B.y - A.y) < ga + gb + 1) { i = -1; break; }   // too short to draw
      const path = a.paths[i++], s = path[0], e = path.at(-1);
      expect(Math.abs(Math.hypot(s[0] - A.x, s[1] - A.y) - ga)).toBeLessThan(0.5);
      expect(Math.abs(Math.hypot(e[0] - B.x, e[1] - B.y) - gb)).toBeLessThan(0.5);
    }
    if (i > 0) expect(a.paths.length).toBe(i);
  }
});

test('lines in reach curve; lines out of reach stay one straight segment', () => {
  const c = makeConstellation(640, 400, false, 0);
  c.vy = c.rotSpeed = c.swayAmp = 0;
  const near = pathCtx(), far = pathCtx();
  drawConstellation(fakeCtx(), view, c, 10, 0, resting(640, 400), look);
  drawConstellation(near.ctx, view, c, 20, 0, resting(640, 400), look);
  drawConstellation(far.ctx, view, c, 20, 0, resting(5000, 400), look);
  expect(near.paths.some(p => p.length > 4)).toBe(true);
  expect(far.paths.every(p => p.length === 2)).toBe(true);
  const cur = resting(640, 400);
  expect(lensTouches(cur, 340, 410, 940, 410)).toBe(true);        // passes by, both ends out of reach
  expect(lensTouches(cur, 340, 710, 940, 710)).toBe(false);
  expect(lensTouches(createCursor(), 640, 400, 650, 400)).toBe(false);
});

test('the cursor cannot hold back the lines: the on-screen test uses undisturbed positions', () => {
  const c = makeConstellation(640, 0, false, 0);
  c.vy = c.rotSpeed = c.swayAmp = c.rot = 0;
  const reach = Math.max(...c.pts.map(p => -p.y)) * c.depth;
  c.y = reach + 25;                               // top star 25 px from the edge
  const top = c.pts.reduce((a, p) => (p.y < a.y ? p : a));
  const cur = resting(640 + top.x * c.depth, 25 + 90);
  c.baseX -= cur.px * 14 * c.depth;               // cancel the parallax
  drawConstellation(fakeCtx(), view, c, 10, 0, cur, look);
  expect(Math.min(...c.P.map(p => p.y))).toBeLessThan(24);
  expect(c.linesAt).toBe(10);
});
