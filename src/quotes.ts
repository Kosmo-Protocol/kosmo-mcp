import { parseAbi, zeroAddress, type Address } from "viem";
import { getJson } from "./api.js";
import { getClient, resolveChain, type KosmoChain } from "./config.js";

const EXECUTOR_ABI = parseAbi([
  "function quoteAssetConfigs(address) view returns (bool approved, uint256 graduationThreshold, uint256 virtualReserve)",
]);

export interface QuoteAsset {
  address: string;
  symbol: string;
  decimals: number;
  chainId: number;
  native?: boolean;
  approved?: boolean;
  virtualReserve?: string;
}

export async function fetchQuoteAssets(chainId: number): Promise<QuoteAsset[]> {
  const all = (await getJson("/api/quote-assets")) as unknown;
  const list = Array.isArray(all) ? all : ((all as { assets?: unknown[] })?.assets ?? []);
  return list.filter((a) => (a as { chainId?: number }).chainId === chainId) as QuoteAsset[];
}

export async function listQuoteAssets(input: { chain?: string | number; chainId?: number }) {
  const chain = resolveChain(input);
  const client = getClient(chain);
  const approved = await fetchQuoteAssets(chain.id);
  const native: QuoteAsset = {
    address: zeroAddress,
    symbol: chain.nativeSymbol,
    decimals: 18,
    chainId: chain.id,
    native: true,
    approved: true,
    virtualReserve: chain.nativeReserveRaw.toString(),
  };
  const assets = await Promise.all(approved.map(async (a) => {
    try {
      const [ok, , virtualReserve] = await client.readContract({
        address: chain.executor, abi: EXECUTOR_ABI, functionName: "quoteAssetConfigs", args: [a.address as Address],
      });
      return { ...a, approved: ok, virtualReserve: virtualReserve.toString() };
    } catch {
      return { ...a };
    }
  }));
  return {
    chainId: chain.id,
    chain: chain.slug,
    chainName: chain.name,
    nativeSymbol: chain.nativeSymbol,
    assets: [native, ...assets],
  };
}

export async function quoteDecimals(chain: KosmoChain, asset: Address, listed?: QuoteAsset[]): Promise<number> {
  if (asset === zeroAddress) return 18;
  const found = (listed ?? await fetchQuoteAssets(chain.id)).find((a) => a.address.toLowerCase() === asset.toLowerCase());
  if (found?.decimals) return found.decimals;
  const client = getClient(chain);
  return client.readContract({
    address: asset,
    abi: parseAbi(["function decimals() view returns (uint8)"]),
    functionName: "decimals",
  });
}
