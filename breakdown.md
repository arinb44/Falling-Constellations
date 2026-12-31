# Swarm breakdown: cursor distortion and rotating constellations
**Run:** 20261231-cursor-and-spin · **Project:** arinb44/Falling-Constellations · **Branch mode:** git (base 7c6f7f9) · **Date:** 2026-12-31

## Goal
Moving the cursor visibly distorts and pushes the falling constellations (stars and lines), which recover smoothly afterwards. Every constellation visibly rotates as it falls.

## Done test
1. **Tests:** `bun test` reports 0 failures, including new tests for the cursor effect and rotation (108 pass at base).
2. **Rotation:** over 1000 generated figures, |rotSpeed| is always 2π/60 to 2π/20 rad/s (one turn per 20-60 s), with both directions present. Base is at most 0.05 rad/s, about 2 minutes per turn at the fastest.
3. **Distortion:** in a unit test at dt = 1/60, a cursor moving past at 600 px/s displaces a star 60 px from its path by at least 12 px from its undisturbed position.
4. **Locality:** in the same test, a star 400 px from the path moves less than 1 px.
5. **Recovery:** within 3 s of the cursor leaving, every star is within 1 px of its undisturbed position. Rotation and falling continue.
6. **Stability:** no NaN and no displacement over 150 px with dt = 0.05, a 5000 px/s cursor, or the cursor exactly on a star.
7. **Browser:** in Chromium at 1280x800, no console errors with and without `?nogl`; before/during/after screenshots show the effect.
8. **Cost:** no per-frame allocation in the new code (code review). Mean time of the constellation draw loop, 10 figures, 2000 frames in Bun with the fake context, is no more than 0.5 ms per frame.

## Pieces
| # | Piece | Purpose | Depends on | Wave | Attempts (approach) | Skills | May touch |
|---|---|---|---|---|---|---|---|
| 1 | Cursor and spin | Both features together: they share the same per-star maths and file | none | 1 | A1 Gravity lens: space bends around the cursor, lines curve. A2 Spring wake: swipes shove stars, which spring back with a wobble. A3 Vortex: the cursor twirls nearby stars, and swipes spin whole figures | run | `src/cursor.js` (new), `src/constellation.js`, `src/main.js`, `index.html`, `test/cursor.test.js` (new), `test/constellation.test.js`, `test/loop.test.js`, `test/fakes.js`, `HANDOFF.md` |

## Acceptance criteria (per piece)
- All 8 done-test checks.
- Lines stay attached to the displaced stars and keep their gaps.
- Lines start drawing based on undisturbed positions, so the cursor cannot block them.
- Distortion is visible at rest or while moving, as the approach calls for, and eases in and out when the cursor enters or leaves the window.
- Clicking still summons a constellation. A touch drag works like the cursor and releases on lift.
- The Atlas look is kept. Strengths are named constants, listed under Tunables in HANDOFF.md. No dependencies.

For A3, a swipe may add spin temporarily; it must decay to the figure's own rotSpeed within 3 s, and "undisturbed" includes any angle already gained.

## Agent count
3 attempts + 1 auditor + 1 verifier = 5

## Notes / warnings
- Constellations only: the galaxy, nebulae and shooting stars do not react.
- No installs needed: Bun and Chromium are present, and the project has no dependencies.
- The run folder shows as untracked under `output/`.

**Approved:** 2026-12-31 (including saving progress to GitHub)
