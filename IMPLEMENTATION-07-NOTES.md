# Encyclo Quantum — Implementation 07

- Removed the second visible title copy. The wordmark now uses a single title instance.
- Rebuilt movement as a single-pass continuous right-to-left marquee: enters from the right edge, crosses the viewport, exits left, then repeats.
- Diagnosed and overrode legacy reduced-motion CSS rules that were reducing all animation durations to near zero / disabling the marquee. The explicitly requested title marquee remains animated; other reduced-motion accommodations remain in place.
- Retained Oxanium typeface and silver/cyan particle shimmer.
- No changes to the logo particle galaxy or cinematic intro.
