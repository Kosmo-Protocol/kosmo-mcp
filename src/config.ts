import { createPublicClient, defineChain, getAddress, http, type Address, type Chain, type PublicClient } from "viem";
import { base, bsc, ink, mainnet } from "viem/chains";

export const SERVER_VERSION = "0.2.0";

export interface KosmoChain {
  id: number;
  name: string;
  nativeSymbol: string;
  factory: Address;
  executor: Address;
  hook: Address;
  /** Fixed opening reserve for native-coin pairs (raw, 18 decimals). */
  nativeReserveRaw: bigint;
  /** Opening market cap for native-coin pairs, from the Kosmo docs. */
  openingMarketCap: string;
  chain: Chain;
}

const ETH_RESERVE = 1391772000000000000n; // 1.391772 ETH
const BNB_RESERVE = 4390000000000000000n; // 4.39 BNB
const HYPE_RESERVE = 58500000000000000000n; // 58.5 HYPE

const robinhood = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.mainnet.chain.robinhood.com"] } },
});

const elysium = defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.elysium.kinetiq.xyz"] } },
});

// Addresses and opening reserves: https://kosmoprotocol.com/docs/agents
// Listed with Robinhood Chain first, matching Kosmo's chain order.
// Solana is live on Kosmo through Raydium LaunchLab and is outside this EVM server.
export const CHAINS: KosmoChain[] = [
  {
    id: 4663, name: "Robinhood Chain", nativeSymbol: "ETH", nativeReserveRaw: ETH_RESERVE, openingMarketCap: "1.391772 ETH", chain: robinhood,
    factory: getAddress("0xAad2C3C3012C4a71d09f47F9c7463b4b1EddB793"),
    executor: getAddress("0x4739d39F51f9b1d9FF4CEb677da4082b51E66311"),
    hook: getAddress("0x230f70f868d8e55C757984AeAD865018f92460Cc"),
  },
  {
    id: 1, name: "Ethereum", nativeSymbol: "ETH", nativeReserveRaw: ETH_RESERVE, openingMarketCap: "1.391772 ETH", chain: mainnet,
    factory: getAddress("0x3fdf7f1d5d55e23b82561dd9c516f8d004cd9cdf"),
    executor: getAddress("0x1a7b62062974c77f1f7e42e44fafe560dd717d65"),
    hook: getAddress("0xe8e8e960bb82512d5dc8addc13f8bec12a9aa0cc"),
  },
  {
    id: 56, name: "BNB Chain", nativeSymbol: "BNB", nativeReserveRaw: BNB_RESERVE, openingMarketCap: "4.39 BNB", chain: bsc,
    factory: getAddress("0x53a8e730961fdd1c94878eb1e90235b1eb2e4377"),
    executor: getAddress("0xa66ab745e14a8ee1ae972c5e527ba9a0d78d0564"),
    hook: getAddress("0xd5388e2a16ec0a515713eed5f373262553a860cc"),
  },
  {
    id: 8453, name: "Base", nativeSymbol: "ETH", nativeReserveRaw: ETH_RESERVE, openingMarketCap: "1.391772 ETH", chain: base,
    factory: getAddress("0x0c451c9c26608cc66c88ca699bf669bc489b895a"),
    executor: getAddress("0xd50ff696e05cf03a7c65b3260a52e76477260ae3"),
    hook: getAddress("0x9a8150e581e6cb3268d1db56851d74b36c39a0cc"),
  },
  {
    id: 57073, name: "Ink", nativeSymbol: "ETH", nativeReserveRaw: ETH_RESERVE, openingMarketCap: "1.391772 ETH", chain: ink,
    factory: getAddress("0x8b75a562eec5e85f8ec742ade9dd448ba9568011"),
    executor: getAddress("0xe7c2299c936ad0ace926b60cb244416cca38aec8"),
    hook: getAddress("0x81def7307ffa081be87e08fefa15f6dd99e8e0cc"),
  },
  {
    id: 99901, name: "Elysium", nativeSymbol: "HYPE", nativeReserveRaw: HYPE_RESERVE, openingMarketCap: "58.5 HYPE", chain: elysium,
    factory: getAddress("0x87aF6D74dc85B6048dB0e56E6A9c2E4F620c3Cf8"),
    executor: getAddress("0x5ab9fd3A02Ac4c9d34B4B7618B1F44D83AB1810B"),
    hook: getAddress("0x0dd18C35633664f00d7D9De21f8c0dFaEEB260cC"),
  },
];

export function getChain(id: number): KosmoChain {
  const c = CHAINS.find((x) => x.id === id);
  if (!c) {
    const supported = CHAINS.map((x) => `${x.name} (${x.id})`).join(", ");
    throw new Error(
      `Unsupported chainId ${id}. This server prepares EVM Instant Launches on ${supported}. Solana is live on Kosmo through Raydium LaunchLab and is outside this server.`,
    );
  }
  return c;
}

/** RPC: KOSMO_RPC_<chainId> if set, otherwise the chain's public default. */
export function getClient(c: KosmoChain): PublicClient {
  const url = process.env[`KOSMO_RPC_${c.id}`] || c.chain.rpcUrls.default.http[0];
  if (!url) throw new Error(`No RPC for ${c.name}. Set the KOSMO_RPC_${c.id} environment variable to an RPC URL.`);
  return createPublicClient({ chain: c.chain, transport: http(url) }) as PublicClient;
}

export const BASE_URL: string = (process.env.KOSMO_BASE_URL || "https://kosmoprotocol.com").replace(/\/+$/, "");
