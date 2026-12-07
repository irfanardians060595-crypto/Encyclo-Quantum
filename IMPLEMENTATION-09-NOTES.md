# Encyclo Quantum — Implementation 09

- Replaced CSS-only marquee movement with a JavaScript requestAnimationFrame ticker. The single title begins visible on first paint and moves from right to left; it resets only after fully leaving the clipping region. No duplicate title copy is added.
- Disabled conflicting CSS animation on the marquee so legacy rules cannot freeze the text.
- Expanded the Overview particle system to 11,000 intro-style four-arm spiral particles plus 7,600 ambient dust particles and 850 full-stage stars (19,450 total).
- Broadened the spiral's vertical projection and expanded the canvas stage to 520px on desktop / 390px mobile so particles occupy the full visual area, not only a thin central strip.
- Kept the emblem centered and enlarged.
- Intro screen markup, styles, assets, and its own particle renderer were not changed.
- Based on Implementation 08.
