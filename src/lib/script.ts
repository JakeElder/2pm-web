import { bech32 } from "@scure/base";

export class Script {
  // The decode is the trust anchor: the script is derived from the address
  // being paid, never from server-supplied bytes. Mainnet v0 P2WSH only.
  static fromAddress(addr: string): Buffer {
    const { prefix, words } = bech32.decode(addr as `${string}1${string}`);
    if (prefix !== "bc") {
      throw new Error("address is not mainnet");
    }
    const [version, ...programWords] = words;
    if (version !== 0) {
      throw new Error("address is not witness v0");
    }
    const program = bech32.fromWords(programWords);
    if (program.length !== 32) {
      throw new Error("address is not P2WSH");
    }
    return Buffer.concat([Buffer.from([0x00, 0x20]), Buffer.from(program)]);
  }
}
