# Encyclo Quantum — Implementation 21

- Enlarged the header brand wordmark from 12px to 14px desktop while retaining its existing logo and subtitle.
- Replaced the cyan navigation underline with a quiet silver/graphite active pill. The previous blue line is fully removed on active and hover states.
- Replaced the visible live API status capsule in the header with a `BUY ENCYCLO` action. The internal source-status element remains hidden in the DOM so source-state updates remain wired.
- Preserved the connection-settings dialog by adding a dedicated settings gear next to BUY ENCYCLO and Refresh.
- Added launch configuration fields in `assets/js/token-config.js`: `contractAddress` and `uniswapChain`. Both remain empty until deployment details are confirmed.
- The BUY ENCYCLO link stays disabled unless the EVM address is valid and `uniswapChain` is in the Uniswap-supported chain allowlist. When configured, it opens a prefilled Uniswap swap URL using `chain` and `outputCurrency`.
- Existing Intro contract display/copy behavior continues to use `contractAddress`. Intro duration, progress, particle renderer, and assets were not modified.
- Updated README launch instructions. No existing page, route, API, project, feature, or asset was removed.
- Based on Implementation 20.

## Validation
- `npm run check` passed.
- Isolated launch-link logic test passed for three cases: empty CA (disabled), valid CA + Base (prefilled Uniswap link enabled), and valid CA + unsupported `elysium` chain (disabled).
- ZIP validation passed after packaging.
- Browser visual QA was not completed in this environment.
