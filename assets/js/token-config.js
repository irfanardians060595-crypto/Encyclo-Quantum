/* Sats Encyclo Quantum token launch configuration.
   The project runs on Robinhood Chain. Add the official token CA after deployment.
   BUY SATS ENCYCLO QUANTUM automatically opens Uniswap with Robinhood Chain + this token pre-selected.
   Do not add a placeholder or guessed contract address.
*/
window.ARES_TOKEN_CONFIG = Object.freeze({
  contractAddress: "",                  // Set the official 0x... ERC-20 address after deployment
  uniswapChain: "robinhood",               // Uniswap Web App chain slug (Robinhood Chain)
  uniswapChainId: 4663,                  // Robinhood Chain Chain ID; informational validation
  networkLabel: "Robinhood Chain",
  displayLabel: "CA: COMING SOON"
});
