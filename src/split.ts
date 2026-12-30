import { encodeFunctionData, getAddress, isAddress, type Address } from "viem";
import { getClient, resolveChain } from "./config.js";
import { FACTORY_V5_ABI } from "./launch.js";

export interface CreatorSplitInput {
  chain?: string | number;
  chainId?: number;
  creator: string;
  token: string;
  recipients: string[];
  sharesBps: number[];
}

function checksum(value: string, label: string): Address {
  if (!isAddress(value)) throw new Error(`${label} must be a valid address.`);
  return getAddress(value.toLowerCase());
}

export async function prepareCreatorSplit(i: CreatorSplitInput) {
  const chain = resolveChain(i);
  const creator = checksum(i.creator, "creator");
  const token = checksum(i.token, "token");
  if (!Array.isArray(i.recipients) || !Array.isArray(i.sharesBps)) {
    throw new Error("recipients and sharesBps must be arrays.");
  }
  if (i.recipients.length < 1 || i.recipients.length > 5) {
    throw new Error("registerCreatorSplit takes 1 to 5 recipients.");
  }
  if (i.recipients.length !== i.sharesBps.length) {
    throw new Error("recipients and sharesBps must have the same length.");
  }
  const recipients = i.recipients.map((r, n) => checksum(r, `recipients[${n}]`));
  const sharesBps = i.sharesBps.map((s, n) => {
    if (!Number.isInteger(s) || s <= 0 || s > 10000) throw new Error(`sharesBps[${n}] must be an integer from 1 to 10000.`);
    return s;
  });
  const total = sharesBps.reduce((a, b) => a + b, 0);
  if (total !== 10000) throw new Error(`sharesBps must sum to 10000. Got ${total}.`);

  const client = getClient(chain);
  const args = [token, recipients, sharesBps.map((s) => BigInt(s))] as const;
  const sim = await client.simulateContract({
    address: chain.factory, abi: FACTORY_V5_ABI, functionName: "registerCreatorSplit", args, account: creator,
  });
  const data = encodeFunctionData({ abi: FACTORY_V5_ABI, functionName: "registerCreatorSplit", args });
  return {
    chainId: chain.id,
    chain: chain.slug,
    chainName: chain.name,
    token,
    recipients,
    sharesBps,
    functionName: "registerCreatorSplit",
    transaction: {
      from: creator,
      to: chain.factory,
      data,
      value: "0",
      gasLimit: (sim.request.gas ?? 300_000n).toString(),
    },
    simulation: "passed",
    signing: "Sign and send `transaction` with the creator fee wallet. This call can be made once, after launch. This server has no private-key parameter and never signs or broadcasts.",
    summary: { token, recipients, sharesBps },
    warnings: [
      "Call this once from the creator fee wallet after the launch confirms.",
      "Show the recipients and shares to the wallet owner and get confirmation before signing.",
    ],
  };
}
