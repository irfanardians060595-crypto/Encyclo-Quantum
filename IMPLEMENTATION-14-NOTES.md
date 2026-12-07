# Encyclo Quantum — Implementation 14

- Removed the visible rectangular tint at the Overview logo/particle stage: central nebula now fades out much closer to the emblem, the galaxy canvas has a soft radial alpha fade at its perimeter, and all hero panel/visual surfaces are explicitly transparent with no border, radius, or shadow.
- Updated the title ticker to begin just beyond the far-right edge of the title viewport and enter leftward; it continues looping after the entire word exits the left edge.
- Reworked the existing fixed global quantum background into a field of 220–460 softly glowing white/silver particles drifting across the full viewport, with slow twinkle and occasional subtle halos. Removed orbital rings and connecting lines from this background layer.
- The ambient background canvas is hidden while the cinematic intro is active, so the approved intro remains visually unchanged; it appears once the user enters the platform.
- Intro markup, intro renderer, and emblem assets were not modified.
- Based on Implementation 13.
