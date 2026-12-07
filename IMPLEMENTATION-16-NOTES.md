# Encyclo Quantum — Implementation 16

- Restored Frontier Pulse movement using a requestAnimationFrame marquee. This bypasses legacy CSS rules that had frozen the transform/animation; the 9px ticker typography and 46px bar height are retained.
- Research repository panel now shows staged skeleton rows during data fetch, followed by sequential row reveal and a scan-light effect.
- Repository star counts animate from zero to the exact values supplied by repository metadata; no synthetic values are used.
- Added a repository sync state indicator for awaiting, fetch, index received, no records, and source offline.
- Intro now includes a 01–100% progress counter and progress bar over exactly 10,000ms before automatic exit. Skip/Enter still short-circuit the intro and set completion to 100%.
- Updated the session intro key to v5 so the revised 10-second progress sequence appears once in the next browser session after deployment.
- Intro galaxy particle renderer and emblem assets remain unchanged.
- Based on Implementation 15.
