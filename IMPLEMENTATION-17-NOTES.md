# Encyclo Quantum — Implementation 17

- Replaced the Overview marquee wordmark `ENCYCLO QUANTUM` with `ENCYCLO` repeated exactly three times in a single moving strip.
- Added two slim illuminated vertical boundary dividers between the three wordmarks to prevent them from visually running together.
- Kept the JavaScript right-to-left marquee behavior: the three-wordmark strip starts just beyond the far-right edge, moves across the heading viewport, then re-enters after fully exiting left.
- Research Repositories now renders a `STARS / RELATIVE INDEX` data cell for each displayed repository.
- Star counts animate from zero to the real values received from repository metadata.
- Added a progress bar for each repository, normalized against the highest star count among the eight displayed rows. The bar is explicitly labelled as a relative index, not a download or API completion percentage.
- Added staged rendering state: FETCHING REPOSITORIES → RENDERING LIVE DATA → LIVE INDEX · SYNCED.
- Retained skeleton loading, staggered row reveal, and scan sweep from Implementation 16.
- Intro remains at 10 seconds with the 01–100% progress sequence; intro particle renderer, markup, and assets were not modified.
- Based on Implementation 16.
