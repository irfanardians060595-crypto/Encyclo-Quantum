/* Ares Quantum runtime configuration. Same-origin API routes work locally and on Vercel. */
(() => {
  const base = window.location.origin;
  window.ARES_CONFIG = {
    entangleApiBase: 'https://entangle-api.blueplant-079c08a7.spaincentral.azurecontainerapps.io/api/v1',
    entangleProxyBase: `${base}/proxy/entangle`,
    githubApiBase: `${base}/proxy/github`,
    robinhoodRpc: 'https://rpc.mainnet.chain.robinhood.com',
    robinhoodRpcProxy: `${base}/proxy/robinhood`,
    robinhoodPublicRpc: 'https://rpc.mainnet.chain.robinhood.com',
    robinhoodFallbackRpc: 'https://rpc.mainnet.chain.robinhood.com',
    robinhoodChainId: 4663,
    robinhoodChainHex: '0x1237',
    robinhoodNativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    robinhoodExplorer: 'https://robinhoodchain.blockscout.com'
  };
})();
