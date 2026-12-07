# Encyclo Quantum — Implementation 23

- Fixed the BUY ENCYCLO click behavior. In Implementation 22, the anchor was deliberately disabled while the contract address was empty, so it had no href.
- BUY ENCYCLO is now always clickable and opens the official Uniswap swap-only surface on Elysium (`https://app.uniswap.org/embed?view=swap&chain=elysium&theme=dark`). This lets visitors enter Uniswap now, even before the token CA is announced.
- When a valid non-zero ERC-20 CA is entered in `assets/js/token-config.js`, the script appends `outputCurrency` so Encyclo is preselected automatically.
- Switched from the old `/swap` path to Uniswap's documented `/embed?view=swap` URL, whose supported parameters include `chain`, `inputCurrency`, `outputCurrency`, and theme.
- Removed the header gear/settings button from the visible header. The settings dialog and its data-source/RPC configuration logic remain in the project; no app feature or route was deleted.
- Restyled BUY ENCYCLO in luminous orange with a soft glow/pulse.
- No token CA was invented. With no CA set, the CTA opens Elysium swap but users must select the token manually after deployment; once CA is configured, it will be preselected.
- No existing file, route, API, repository catalogue, feature, or intro cinematic was removed or changed.
- Based on Implementation 22.
