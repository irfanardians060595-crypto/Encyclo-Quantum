/* Encyclo token launch configuration.
   The project runs on Elysium Mainnet. Add the official token CA after deployment.
   BUY ENCYCLO automatically opens Uniswap with Elysium + this token pre-selected.
   Do not add a placeholder or guessed contract address.
*/
window.ARES_TOKEN_CONFIG = Object.freeze({
  contractAddress: "",                  // Set the official 0x... ERC-20 address after deployment
  uniswapChain: "elysium",               // Uniswap Web App chain slug (Elysium Mainnet)
  uniswapChainId: 99901,                  // Elysium Mainnet Chain ID; informational validation
  networkLabel: "Elysium Mainnet",
  displayLabel: "CA: COMING SOON"
});
