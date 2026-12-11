# ENCYCLO QUANTUM — IMPLEMENTATION 28

## Scope
Full-project revision branched from Implementation 27. Replaces the Elysium network integration and user-facing network references with Robinhood Chain Mainnet while preserving the existing Quantum data integrations and Implementation 27 cold-start changes.

## Network configuration
- Network: Robinhood Chain Mainnet
- Chain ID: 4663 (`0x1237`)
- Native currency: ETH
- RPC: `https://rpc.mainnet.chain.robinhood.com`
- Explorer: `https://robinhoodchain.blockscout.com`

## Files changed
- `index.html`: network labels, network view copy, Uniswap chain slug, app cache version.
- `assets/js/config.js`: Robinhood Chain RPC, chain ID, currency, and explorer settings.
- `assets/js/token-config.js`: Uniswap chain configuration and network label.
- `assets/js/app.js`: RPC polling, chain validation, wallet-add configuration, settings persistence, and network copy.
- `ares-server.mjs`: same-origin read-only Robinhood RPC proxy and chain ID validation.
- `.env.example`: Robinhood RPC environment variable names and defaults.

## Preserved
- Quantum/GitHub/OpenAlex/Entangle modules and Implementation 27 cold-start adjustments.
- Existing visual design, navigation structure, animation, branding, and page layout.
- No token contract address has been invented or configured.

## Validation
Static syntax and archive integrity checks only. Live Robinhood RPC, wallet-add, and Uniswap behavior must be verified after deployment.
