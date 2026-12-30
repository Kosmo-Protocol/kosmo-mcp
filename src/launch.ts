import { encodeFunctionData, getAddress, isAddress, parseAbi, parseUnits, zeroAddress, type Address } from "viem";
import { getClient, resolveChain } from "./config.js";
import { fetchQuoteAssets, quoteDecimals } from "./quotes.js";
import { mineV5Vanity } from "./vanity.js";

export const FACTORY_V5_ABI = parseAbi([
  "struct ProtectionParams { uint32 windowSeconds; uint16 maxTxBps; uint16 maxTotalBps; }",
  "struct VanityParams { bytes32 salt; uint8 suffixLength; uint32 suffixValue; }",
  "function createLaunchV5(string name, string symbol, uint256 tokenSupply, uint256 holderShareBps, uint256 burnShareBps, uint256 creatorBuyFeeBps, uint256 creatorSellFeeBps, int24 startTick, address quoteAsset, uint256 minTokensOut, ProtectionParams protection, address creatorPayAsset, uint256 creatorPayAmount, address creatorRecipient, VanityParams vanity) payable returns (address token, address buybackAdapter)",
  "function registerCreatorSplit(address token, address[] recipients, uint256[] sharesBps)",
]);

const EXECUTOR_ABI = parseAbi([
  "function quoteAssetConfigs(address) view returns (bool approved, uint256 graduationThreshold, uint256 virtualReserve)",
]);
const ERC20_ABI = parseAbi([
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
]);

const ZERO_SALT = ("0x" + "00".repeat(32)) as `0x${string}`;
const ZERO_VANITY = { salt: ZERO_SALT, suffixLength: 0, suffixValue: 0 };
const NO_PROTECTION = { windowSeconds: 0, maxTxBps: 0, maxTotalBps: 0 } as const;

export interface ProtectionInput {
  windowSeconds: number;
  maxTxBps: number;
  maxTotalBps: number;
}

export interface LaunchInput {
  chain?: string | number;
  chainId?: number;
  creator: string;
  name: string;
  symbol: string;
  tokenSupply: string;
  holderShareBps: number;
  burnShareBps: number;
  creatorBuyFeeBps: number;
  creatorSellFeeBps: number;
  quoteAsset?: string;
  firstBuy?: string;
  creatorPayAsset?: string;
  creatorPayAmount?: string;
  creatorRecipient?: string;
  suffix?: string;
  protection?: ProtectionInput;
  minTokensOut?: string;
}

function checksum(value: string, label: string): Address {
  if (!isAddress(value)) throw new Error(`${label} must be a valid address.`);
  return getAddress(value.toLowerCase());
}

function parseProtection(p?: ProtectionInput) {
  if (!p) return { ...NO_PROTECTION };
  const windowSeconds = p.windowSeconds;
  const maxTxBps = p.maxTxBps;
  const maxTotalBps = p.maxTotalBps;
  if (windowSeconds === 0 && maxTxBps === 0 && maxTotalBps === 0) return { ...NO_PROTECTION };
  if (!Number.isInteger(windowSeconds) || windowSeconds < 10 || windowSeconds > 600) {
    throw new Error("protection.windowSeconds must be an integer from 10 to 600, or all protection fields must be 0.");
  }
  if (!Number.isInteger(maxTxBps) || maxTxBps < 10 || maxTxBps > 10000) {
    throw new Error("protection.maxTxBps must be an integer from 10 (0.1%) to 10000 (100%).");
  }
  if (!Number.isInteger(maxTotalBps) || maxTotalBps < maxTxBps || maxTotalBps > 10000) {
    throw new Error("protection.maxTotalBps must be an integer from maxTxBps to 10000.");
  }
  return { windowSeconds, maxTxBps, maxTotalBps };
}

export function startTickFor(quote: Address, token: Address, supplyRaw: bigint, reserveRaw: bigint): number {
  const quoteFirst = quote === zeroAddress || BigInt(quote) < BigInt(token);
  const ratio = quoteFirst ? Number(supplyRaw) / Number(reserveRaw) : Number(reserveRaw) / Number(supplyRaw);
  return Math.floor(Math.log(ratio) / Math.log(1.0001));
}

export async function prepareLaunch(i: LaunchInput) {
  const chain = resolveChain(i);
  const creator = checksum(i.creator, "creator");
  const creatorRecipient = i.creatorRecipient ? checksum(i.creatorRecipient, "creatorRecipient") : creator;
  const quote: Address = i.quoteAsset && i.quoteAsset.toLowerCase() !== zeroAddress ? checksum(i.quoteAsset, "quoteAsset") : zeroAddress;

  const supplyRaw = parseUnits(i.tokenSupply, 18);
  if (supplyRaw < parseUnits("1000000", 18) || supplyRaw > parseUnits("1000000000000", 18)) {
    throw new Error("tokenSupply must be between 1,000,000 and 1,000,000,000,000 whole tokens.");
  }
  for (const [k, v, max] of [
    ["holderShareBps", i.holderShareBps, 10000], ["burnShareBps", i.burnShareBps, 10000],
    ["creatorBuyFeeBps", i.creatorBuyFeeBps, 1000], ["creatorSellFeeBps", i.creatorSellFeeBps, 1000],
  ] as const) {
    if (!Number.isInteger(v) || v < 0 || v > max) throw new Error(`${k} must be an integer from 0 to ${max}.`);
  }

  const suffix = (i.suffix ?? "").trim().toLowerCase();
  if (suffix && !/^[0-9a-f]{3,5}$/.test(suffix)) throw new Error("suffix must be 3 to 5 hex characters, or omitted to skip vanity on a native-coin pair.");
  if (!suffix && quote !== zeroAddress) {
    throw new Error("A 3 to 5 hex suffix is required for non-native quote assets, because the start tick depends on the token address. Vanity can be skipped only on native-coin pairs.");
  }

  const protection = parseProtection(i.protection);
  const listed = await fetchQuoteAssets(chain.id);

  let creatorPayAsset: Address = zeroAddress;
  if (i.creatorPayAsset && i.creatorPayAsset.toLowerCase() !== zeroAddress) {
    creatorPayAsset = checksum(i.creatorPayAsset, "creatorPayAsset");
  }
  const payAmountHuman = i.creatorPayAmount ?? i.firstBuy;
  if (i.creatorPayAmount && i.firstBuy && i.creatorPayAmount !== i.firstBuy) {
    throw new Error("Pass either firstBuy or creatorPayAmount, or the same value for both.");
  }
  if (i.firstBuy && creatorPayAsset !== zeroAddress) {
    throw new Error(`firstBuy is the native-coin amount. On ${chain.name} that coin is ${chain.nativeSymbol}. Use creatorPayAsset and creatorPayAmount to pay a first buy in another asset.`);
  }
  const payDecimals = await quoteDecimals(chain, creatorPayAsset, listed);
  const creatorPayAmount = payAmountHuman ? parseUnits(payAmountHuman, payDecimals) : 0n;
  const value = creatorPayAsset === zeroAddress ? creatorPayAmount : 0n;

  const client = getClient(chain);

  let reserveRaw = chain.nativeReserveRaw;
  if (quote !== zeroAddress) {
    const [approved, , virtualReserve] = await client.readContract({
      address: chain.executor, abi: EXECUTOR_ABI, functionName: "quoteAssetConfigs", args: [quote],
    });
    if (!approved) throw new Error(`Quote asset ${quote} is not approved on ${chain.name}. Use list_quote_assets.`);
    reserveRaw = virtualReserve;
  }

  let vanity = { ...ZERO_VANITY };
  let token: Address | undefined;
  let vanitySource: "api" | "factory" | "none" = "none";
  if (suffix) {
    const mined = await mineV5Vanity({
      chain, creator, name: i.name, symbol: i.symbol, supplyRaw, suffix,
    });
    token = getAddress(mined.address.toLowerCase());
    if (!token.toLowerCase().endsWith(suffix)) {
      throw new Error(`Mined address ${token} does not end with ${suffix}. Do not send. Re-run prepare_launch.`);
    }
    vanity = { salt: mined.salt, suffixLength: suffix.length, suffixValue: parseInt(suffix, 16) };
    vanitySource = mined.source;
  }

  // Native pairs always sort the quote first, so the tick does not need the token address.
  // Quote pairs need the predicted address from vanity mining.
  const startTick = startTickFor(quote, token ?? zeroAddress, supplyRaw, reserveRaw);

  let minTokensOut = 0n;
  if (i.minTokensOut !== undefined) {
    if (!/^\d+$/.test(i.minTokensOut)) throw new Error("minTokensOut must be a raw integer string.");
    minTokensOut = BigInt(i.minTokensOut);
  } else if (creatorPayAmount > 0n && quote === zeroAddress && creatorPayAsset === zeroAddress) {
    const naive = (creatorPayAmount * supplyRaw) / reserveRaw;
    const capped = naive > supplyRaw ? supplyRaw : naive;
    minTokensOut = capped / 4n;
  }

  const args = [
    i.name, i.symbol, supplyRaw, BigInt(i.holderShareBps), BigInt(i.burnShareBps),
    BigInt(i.creatorBuyFeeBps), BigInt(i.creatorSellFeeBps), startTick, quote, minTokensOut,
    protection, creatorPayAsset, creatorPayAmount, creatorRecipient, vanity,
  ] as const;

  const sim = await client.simulateContract({
    address: chain.factory, abi: FACTORY_V5_ABI, functionName: "createLaunchV5", args, account: creator, value,
    gas: suffix ? 9_500_000n : 7_500_000n,
  });
  const simulatedToken = sim.result[0];
  if (token && simulatedToken.toLowerCase() !== token.toLowerCase()) {
    throw new Error(`Simulation created ${simulatedToken}, not the mined ${token}. Do not send. Re-run prepare_launch.`);
  }
  token = getAddress(simulatedToken.toLowerCase());

  if (quote !== zeroAddress) {
    const oriented = startTickFor(quote, token, supplyRaw, reserveRaw);
    if (oriented !== startTick) {
      throw new Error("Start tick orientation changed after simulation. Do not send. Re-run prepare_launch.");
    }
  }

  const data = encodeFunctionData({ abi: FACTORY_V5_ABI, functionName: "createLaunchV5", args });
  const gasLimit = (sim.request.gas ?? (suffix ? 9_500_000n : 7_500_000n)).toString();

  let approvalTransaction: { from: Address; to: Address; data: `0x${string}`; value: string; gasLimit: string } | undefined;
  if (creatorPayAsset !== zeroAddress && creatorPayAmount > 0n) {
    const allowance = await client.readContract({
      address: creatorPayAsset, abi: ERC20_ABI, functionName: "allowance", args: [creator, chain.factory],
    });
    if (allowance < creatorPayAmount) {
      const approveData = encodeFunctionData({
        abi: ERC20_ABI, functionName: "approve", args: [chain.factory, creatorPayAmount],
      });
      approvalTransaction = { from: creator, to: creatorPayAsset, data: approveData, value: "0", gasLimit: "100000" };
    }
  }

  return {
    chainId: chain.id,
    chain: chain.slug,
    chainName: chain.name,
    nativeSymbol: chain.nativeSymbol,
    predictedToken: token,
    startTick,
    quoteAsset: quote,
    creatorRecipient,
    creatorPayAsset,
    creatorPayAmount: creatorPayAmount.toString(),
    protection,
    vanity,
    vanitySource,
    functionName: "createLaunchV5",
    approvalTransaction,
    transaction: { from: creator, to: chain.factory, data, value: value.toString(), gasLimit },
    simulation: "passed",
    signing: "Sign and send `transaction` with the creator wallet this agent already has. If `approvalTransaction` is present, sign and send that first. This server has no private-key parameter and never signs or broadcasts.",
    summary: {
      name: i.name, symbol: i.symbol, tokenSupply: i.tokenSupply,
      holderShareBps: i.holderShareBps, burnShareBps: i.burnShareBps,
      creatorBuyFeeBps: i.creatorBuyFeeBps, creatorSellFeeBps: i.creatorSellFeeBps,
      quoteAsset: quote, suffix: suffix || "none",
      creatorRecipient, creatorPayAsset, creatorPayAmount: payAmountHuman ?? "0",
      protection,
    },
    warnings: [
      "Creator fees are fixed permanently at launch. Show this summary to the wallet owner and get their confirmation before signing.",
      "If name, symbol, supply, creator or any setting changes, call prepare_launch again: the token address and start tick change.",
      "creatorRecipient receives the creator fee. The wallet that sends this transaction is the launcher.",
    ],
    nextSteps: [
      approvalTransaction
        ? "Sign and send `approvalTransaction`, wait for the receipt, then sign and send `transaction` from the creator wallet."
        : "Sign and send `transaction` from the creator wallet, then wait for the receipt.",
      "If creator fees should be split, call prepare_creator_split from the creator fee wallet after the launch confirms.",
      "Call prepare_metadata_message with the predictedToken, sign the message with the launcher wallet, then upload_logo and save_metadata.",
      "Call prepare_metadata_message again for a fresh signature and lock_metadata last (optional, permanent).",
    ],
  };
}
