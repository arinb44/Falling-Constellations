# Swarm report: cursor distortion and rotating constellations
**Run:** 20261231-cursor-and-spin · **Date:** 2026-12-31 · **Status:** Complete (confirmed by user on 2026-12-31)

## Result
Branch `swarm/20261231-cursor-and-spin` (dabdf7b). The cursor shoves nearby stars outward and along the swipe, and they spring back. Every figure turns once per 20-60 s, either way.
## Done test
Run by the orchestrator on the merged branch.
1. Tests: 119 pass, 0 fail.
2. Rotation, 1000 figures: 20.02-59.97 s per turn, 494 one way and 506 the other.
3. Star 60 px away, 600 px/s: 41.7 px (12 needed).
4. Star 400 px away: 0 px.
5. Recovery after 3 s, 200 figures: worst 0.19 px.
6. Extremes: no NaN, largest 77.6 px here, 88.5 px in the audit (limit 150).
7. Chromium 1280x800, with and without `?nogl`: no errors. Screenshots reviewed in the audit.
8. Speed: 0.016 ms per frame (limit 0.5). No per-frame allocation found by code reading.
## Winners
| Piece | Winner (approach) | Score | Why |
|---|---|---|---|
| 1 | A2 (spring wake) | 19/20 | Only attempt with no violations found |
## All attempts
A1 swarm/20261231-cursor-and-spin-p1-a1, 16. A2 swarm/20261231-cursor-and-spin-p1-a2, 19. A3 swarm/20261231-cursor-and-spin-p1-a3, 16. None failed.
## Decisions and scope changes
- The separate verifier agent was not used: the merged files are identical to A2, already audited, and the checks were quick commands.
- The sideways parallax now eases instead of snapping.
## Open issues / next steps
- Live feel was not judged; not tried on a real phone or a high-refresh screen.
- The resting push is subtle. Pinch-zoom is off on the page.
- Commits carry the environment's git author name.
## Leftovers
Worktrees under output/swarm/20261231-cursor-and-spin: wt/p1-a1, wt/p1-a2, wt/p1-a3, integration, notes. Attempt branches are local only.
