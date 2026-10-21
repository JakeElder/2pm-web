import { createHash } from "node:crypto";
import { bech32 } from "@scure/base";

const sha256 = (b: Uint8Array): Buffer => createHash("sha256").update(b).digest();

export const scriptFromAddress = (addr: string): Buffer => {
  const { prefix, words } = bech32.decode(addr as `${string}1${string}`);
  if (prefix !== "bc") throw new Error("address is not mainnet");
  const [version, ...programWords] = words;
  if (version !== 0) throw new Error("address is not witness v0");
  const program = bech32.fromWords(programWords);
  if (program.length !== 32) throw new Error("address is not P2WSH");
  return Buffer.concat([Buffer.from([0x00, 0x20]), Buffer.from(program)]);
};

export const foldProof = (script: Uint8Array, proof: string[]): Buffer => {
  let cur = sha256(script);
  for (const hex of proof) {
    const hop = Buffer.from(hex, "hex");
    const [a, b] = Buffer.compare(cur, hop) <= 0 ? [cur, hop] : [hop, cur];
    cur = sha256(Buffer.concat([a, b]));
  }
  return cur;
};

export const verifyClaim = (
  addr: string,
  proof: string[],
  roots: string[],
): string | null => {
  try {
    const root = foldProof(scriptFromAddress(addr), proof).toString("hex");
    return roots.includes(root) ? root : null;
  } catch {
    return null;
  }
};
