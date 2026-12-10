# ENCYCLO QUANTUM — IMPLEMENTATION 25

## Scope
Targeted reliability update for Elysium Mainnet live data initialization. Implementation 24 remains the source baseline; no layout, styling, navigation, module, logo, API route, or wallet configuration changes were made.

## Changes
- Elysium RPC polling starts immediately during app initialization and no longer waits for Entangle/GitHub and OpenAlex requests to finish.
- Added single-flight protection so startup polling, periodic polling, visibility events, network reconnects, and manual refreshes do not create overlapping Elysium checks.
- Added automatic retry after failed initial RPC checks, using bounded exponential backoff (2s, 4s, 8s, 16s, then up to 30s).
- Added refresh-on-return behavior when the browser tab becomes visible, reconnects, or is restored from the back-forward cache.
- Periodic Elysium polling now runs every 15 seconds while the tab is visible.
- Existing manual Refresh and Network-page refresh actions continue to use the same `loadElysium()` entry point.

## Validation
- `npm run check` passed (Node syntax checks for server, frontend, config, and API handlers).
- Runtime live-RPC verification requires deployment/runtime access and should be confirmed after Vercel deployment.

## Deployment
Commit and push the extracted project contents to the same GitHub repository connected to the existing Vercel project. Keep existing Vercel environment variables and project settings unchanged.
