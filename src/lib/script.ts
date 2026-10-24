import { bech32 } from "@scure/base";

/** Bitcoin scriptPubKey derivation from bech32 addresses. */
export class Script {
  /**
   * Derives the scriptPubKey for a mainnet v0 P2WSH address.
   *
   * The decode is the trust anchor: the script comes from the address
   * being paid, never from server-supplied bytes.
   *
   * @throws if the address is not mainnet, not witness v0, or not P2WSH
   */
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
