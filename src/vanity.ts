import {
  concat, encodeAbiParameters, encodePacked, getCreate2Address, keccak256, pad, type Address, type Hex,
} from "viem";
import { postJson } from "./api.js";
import { getClient, type KosmoChain } from "./config.js";

const MAX_ATTEMPTS = 2_000_000;

function extractTokenCreationCode(bytecode: Hex): Hex {
  const bytes = Buffer.from(bytecode.slice(2), "hex");
  const hex = bytes.toString("hex");
  const start = hex.indexOf("6080604052") / 2;
  if (!Number.isInteger(start) || start < 0) throw new Error("Could not find V5 token creation code in the factory bytecode.");
  const solc = hex.indexOf("64736f6c6343", start * 2) / 2;
  if (!Number.isInteger(solc) || solc < 0) throw new Error("Could not find V5 token creation metadata in the factory bytecode.");
  const end = solc + 6 + 3 + 2;
  return ("0x" + bytes.subarray(start, end).toString("hex")) as Hex;
}

export function predictV5Token(factory: Address, creator: Address, salt: Hex, creationCode: Hex, name: string, symbol: string, supplyRaw: bigint): Address {
  const args = encodeAbiParameters(
    [{ type: "string" }, { type: "string" }, { type: "uint256" }],
    [name, symbol, supplyRaw],
  );
  const bytecodeHash = keccak256(concat([creationCode, args]));
  const finalSalt = keccak256(encodePacked(["address", "bytes32"], [creator, salt]));
  return getCreate2Address({ from: factory, salt: finalSalt, bytecodeHash });
}

function saltFromCounter(n: number): Hex {
  return pad(`0x${n.toString(16)}` as Hex, { size: 32 });
}

export async function mineV5Vanity(opts: {
  chain: KosmoChain;
  creator: Address;
  name: string;
  symbol: string;
  supplyRaw: bigint;
  suffix: string;
}): Promise<{ salt: Hex; address: Address; source: "api" | "factory" }> {
  const client = getClient(opts.chain);
  const bytecode = await client.getBytecode({ address: opts.chain.factory });
  if (!bytecode) throw new Error(`No bytecode at V5 factory ${opts.chain.factory} on ${opts.chain.name}.`);
  const creationCode = extractTokenCreationCode(bytecode);
  const suffix = opts.suffix.toLowerCase();

  try {
    const mined = (await postJson("/api/vanity/mine", {
      creator: opts.creator, name: opts.name, symbol: opts.symbol,
      tokenSupply: opts.supplyRaw.toString(), suffix, factory: opts.chain.factory,
    })) as { salt?: Hex; address?: Address };
    if (mined?.salt) {
      const predicted = predictV5Token(opts.chain.factory, opts.creator, mined.salt, creationCode, opts.name, opts.symbol, opts.supplyRaw);
      if (predicted.toLowerCase().endsWith(suffix)) {
        return { salt: mined.salt, address: predicted, source: "api" };
      }
    }
  } catch {
    // Fall through to local mining against the live V5 factory.
  }

  for (let i = 1; i <= MAX_ATTEMPTS; i++) {
    const salt = saltFromCounter(i);
    const address = predictV5Token(opts.chain.factory, opts.creator, salt, creationCode, opts.name, opts.symbol, opts.supplyRaw);
    if (address.toLowerCase().endsWith(suffix)) return { salt, address, source: "factory" };
  }
  throw new Error(`Could not mine a V5 vanity address ending in ${suffix}. Try a shorter suffix.`);
}
