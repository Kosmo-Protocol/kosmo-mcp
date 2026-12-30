import { createPublicClient, defineChain, getAddress, http, type Address, type Chain, type PublicClient } from "viem";
import { base, bsc, ink, mainnet } from "viem/chains";

export const SERVER_VERSION = "0.3.0";

export interface KosmoChain {
  id: number;
  slug: string;
  name: string;
  nativeSymbol: string;
  factory: Address;
  executor: Address;
  hook: Address;
  feeSplitter: Address;
  locker: Address;
  buyRouter: Address;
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

// V5 addresses for new Instant Launches. Listed with Robinhood Chain first.
// Solana is live on Kosmo through Raydium LaunchLab and is outside this EVM server.
export const CHAINS: KosmoChain[] = [
  {
    id: 4663, slug: "robinhood", name: "Robinhood Chain", nativeSymbol: "ETH", nativeReserveRaw: ETH_RESERVE, openingMarketCap: "1.391772 ETH", chain: robinhood,
    factory: getAddress("0x2F6275b7E22a8F794C8d670E5E8E05116bEfcF65"),
    executor: getAddress("0xd8c651DCd92c291D04E8255b3b759C5a00E517d1"),
    hook: getAddress("0x2f9abc69ae225B484D2C22343d6a2a2D571960Cc"),
    feeSplitter: getAddress("0xa7A8630dE44Cf3288aE4c5fc728aa115077728D4"),
    locker: getAddress("0x968fE7B8A80c7F0a058da0682b2792788aBd81d1"),
    buyRouter: getAddress("0x84df74f9C6Cdac7cA04BC748c54435b8901E14f7"),
  },
  {
    id: 1, slug: "ethereum", name: "Ethereum", nativeSymbol: "ETH", nativeReserveRaw: ETH_RESERVE, openingMarketCap: "1.391772 ETH", chain: mainnet,
    factory: getAddress("0x24976753169fb39919c1BF1e1E65e7f3EA0F0862"),
    executor: getAddress("0xEFC534dc23141265bC35299F2D479f687e34696E"),
    hook: getAddress("0xb86E7430f52f578672675A35260475519001A0CC"),
    feeSplitter: getAddress("0xC3be6b688311fA05A9E46e5032aF2CF08f213b12"),
    locker: getAddress("0x0cE3F3bbfB6696A3b1837Fb4cc24D91b8c5ceb6F"),
    buyRouter: getAddress("0x49569a849f172Fe304312B01A1880C1896955308"),
  },
  {
    id: 56, slug: "bnb", name: "BNB Chain", nativeSymbol: "BNB", nativeReserveRaw: BNB_RESERVE, openingMarketCap: "4.39 BNB", chain: bsc,
    factory: getAddress("0xbd894713f0Ce4A9c1eD573289687c96a1bE67F6b"),
    executor: getAddress("0x1e498B7354d88d0cF3f548eDdedF779a0D619572"),
    hook: getAddress("0x3f330674ED5e43B78E8CcF493779A229ed4C60cc"),
    feeSplitter: getAddress("0x1E0d8040E5651f9B0872e48d0f38028A712a00C8"),
    locker: getAddress("0xc99b4504F5d60970Aa81c9Ee2b4Ee098984eCdF9"),
    buyRouter: getAddress("0x78eDd9d7997f6B69B6297A33ADD8e7eEc4C80198"),
  },
  {
    id: 8453, slug: "base", name: "Base", nativeSymbol: "ETH", nativeReserveRaw: ETH_RESERVE, openingMarketCap: "1.391772 ETH", chain: base,
    factory: getAddress("0x28d15292bBBad35B278f7236604B7A1c2D11dcfF"),
    executor: getAddress("0x38dCA8B59d8C4053e7d6549553324254B1e5166a"),
    hook: getAddress("0xd68ae813A037f0CD9A3503aaC269fBE5679060Cc"),
    feeSplitter: getAddress("0xEFC534dc23141265bC35299F2D479f687e34696E"),
    locker: getAddress("0xa7faF69AD5e94FcD4fc8a2E5cc0700A3145ac016"),
    buyRouter: getAddress("0x0cE3F3bbfB6696A3b1837Fb4cc24D91b8c5ceb6F"),
  },
  {
    id: 57073, slug: "ink", name: "Ink", nativeSymbol: "ETH", nativeReserveRaw: ETH_RESERVE, openingMarketCap: "1.391772 ETH", chain: ink,
    factory: getAddress("0xEf10632a4fED22CB492227d86B295DA6c5F61122"),
    executor: getAddress("0x53a8e730961Fdd1C94878eB1e90235B1Eb2E4377"),
    hook: getAddress("0x554bcF333f8cA8c38eBd1615F93C3A86cDEAA0CC"),
    feeSplitter: getAddress("0x57C7854621Af4f485f95187345C84Cef44f0BC79"),
    locker: getAddress("0xa66AB745E14a8eE1aE972C5e527ba9A0D78d0564"),
    buyRouter: getAddress("0xACDDD26C9CD18b62e30A743aFA494d900cC3E95f"),
  },
  {
    id: 99901, slug: "elysium", name: "Elysium", nativeSymbol: "HYPE", nativeReserveRaw: HYPE_RESERVE, openingMarketCap: "58.5 HYPE", chain: elysium,
    factory: getAddress("0x742de3a198C4bC51a5F2Dc17b6778E9C2433B2D2"),
    executor: getAddress("0xB53793176E5e20786a5F8ff8f650ad2140229C8F"),
    hook: getAddress("0xA74C97e5975Cf7376A4453361A8d5845E8e3a0cC"),
    feeSplitter: getAddress("0xcf59CCb4017EBB0740fe8931894AaB83ABCEdc13"),
    locker: getAddress("0x50c03eD4a7996B1F9D4Da57a6AC3207Ec0845b04"),
    buyRouter: getAddress("0x41bCd23E57e3F3436A0eeee5a864b141D558AfFF"),
  },
];

export const SOLANA = {
  name: "Solana",
  launchpad: "Raydium LaunchLab",
  holderRewardsTax: "optional 1% to 10% holder rewards tax on curves",
  note: "Solana is live on Kosmo through Raydium LaunchLab. Bonding curve launches can take an optional 1% to 10% holder rewards tax. That path is separate from these EVM contracts, so Solana is outside this server.",
} as const;

const ALIASES: Record<string, number> = {
  "4663": 4663, robinhood: 4663, "robinhood chain": 4663, rh: 4663, robinhoodchain: 4663,
  "1": 1, ethereum: 1, eth: 1, mainnet: 1,
  "56": 56, bnb: 56, "bnb chain": 56, bsc: 56, bnbchain: 56,
  "8453": 8453, base: 8453,
  "57073": 57073, ink: 57073,
  "99901": 99901, elysium: 99901, hype: 99901,
};

export function resolveChain(input: { chain?: string | number; chainId?: number }): KosmoChain {
  const raw = input.chain ?? input.chainId;
  if (raw === undefined || raw === null || raw === "") {
    throw new Error("Pass chain as a slug, name, or chainId. Robinhood Chain first: robinhood / 4663, ethereum / 1, bnb / 56, base / 8453, ink / 57073, elysium / 99901.");
  }
  const id = typeof raw === "number" ? raw : ALIASES[String(raw).trim().toLowerCase()];
  if (input.chain !== undefined && input.chainId !== undefined) {
    const fromChain = typeof input.chain === "number" ? input.chain : ALIASES[String(input.chain).trim().toLowerCase()];
    if (fromChain !== input.chainId) throw new Error(`chain ${input.chain} does not match chainId ${input.chainId}.`);
  }
  if (id === undefined) {
    const supported = CHAINS.map((x) => `${x.name} (${x.slug}, ${x.id})`).join(", ");
    throw new Error(
      `Unsupported chain ${raw}. This server prepares EVM Instant Launches on ${supported}. ${SOLANA.note}`,
    );
  }
  return getChain(id);
}

export function getChain(id: number): KosmoChain {
  const c = CHAINS.find((x) => x.id === id);
  if (!c) {
    const supported = CHAINS.map((x) => `${x.name} (${x.id})`).join(", ");
    throw new Error(
      `Unsupported chainId ${id}. This server prepares EVM Instant Launches on ${supported}. ${SOLANA.note}`,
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

export function publicChain(c: KosmoChain) {
  const { chain: _c, nativeReserveRaw, ...rest } = c;
  return { ...rest, nativeReserveRaw: nativeReserveRaw.toString() };
}
