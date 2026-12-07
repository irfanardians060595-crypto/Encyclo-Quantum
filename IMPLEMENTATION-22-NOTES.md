# Encyclo Quantum — Implementation 22

## Uniswap buy integration for Elysium
- Confirmed the project network from the existing app configuration: Elysium Mainnet, Chain ID 99901, native gas asset HYPE.
- Confirmed current Uniswap Web App support for Elysium. This is Web App support; the button intentionally opens the web app rather than assuming Wallet or Extension support.
- Updated `assets/js/token-config.js` so `uniswapChain` defaults to `elysium` and `uniswapChainId` is recorded as 99901. The contract address intentionally remains empty until the official token is deployed.
- Updated the existing purchase CTA logic in `assets/js/ares-motion.js` to allow `elysium`; a valid non-zero EVM CA is still required before the button becomes active.
- Once a valid CA is entered in the single token config file, BUY ENCYCLO opens `https://app.uniswap.org/swap` with `chain=elysium`, `outputCurrency=<CA>`, and dark theme parameters. The input asset is not forced so the Uniswap Web App can select Elysium's native HYPE.
- The intro CA display and copy action continue reading the same configuration field.
- No swap is executed by Encyclo: visitors connect their own wallet and approve the transaction on Uniswap. A deployed contract and available Uniswap pool/liquidity are necessary for a quote and trade.
- Preserved all existing pages, routes, APIs, repository catalogue, visuals, intro timing and animations.

## Validation
- Empty CA: BUY ENCYCLO remains disabled and has no href.
- Valid non-zero EVM address + Elysium: CTA becomes active and builds the prefilled Uniswap URL.
- Invalid/zero address: CTA remains disabled.
- Unsupported chain slug: CTA remains disabled.
- JavaScript syntax and archive integrity checks pass.
- Browser wallet/transaction flow cannot be completed without a deployed token CA, pool liquidity, and user wallet.
