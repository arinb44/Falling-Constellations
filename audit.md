# Swarm audit: cursor and spin
One independent auditor measured all three attempts with the same harness.

| Attempt | Correctness | Completeness | Quality | Fit | Total |
|---|---|---|---|---|---|
| A1 gravity lens (2da5296) | 3 | 4 | 4 | 5 | 16 |
| **A2 spring wake (3456cd0)** | 5 | 5 | 4 | 5 | **19** |
| A3 vortex (26582f7) | 4 | 4 | 3 | 5 | 16 |

| Measure | A1 | A2 | A3 |
|---|---|---|---|
| Peak, star 60 px from a 600 px/s swipe | 50.9 px | 42.2 px | 45.2 px |
| Same star, 5000 px/s swipe | 31 px | 41 px | 5.7 px |
| Largest displacement, extreme inputs | 60.0 px | 88.5 px | 54.5 px |
| Strongest push at rest | 34 px | 14 px | 9 px |
| Largest jump per frame, quick leave and re-entry | 28.7 px | 1.2 px | 1.2 px |

**Winner: A2.** No violations found; the push hardly depends on frame rate or swipe speed.
- A1 has the clearest distortion (curved lines) but jumps on quick re-entry, after a hidden tab and between quick taps (criteria 11 and 12).
- A3 spins whole figures well but fast swipes barely move stars, and its code is the most intricate.
- Hybrid: not recommended. A1's curves need a displacement at every point in space; A2 stores offsets per star only.

Merge fixes applied: none.
Optional, not applied (needs the user's approval): raise `WAKE.REST` from 18 to 26-32; allow pinch-zoom.
