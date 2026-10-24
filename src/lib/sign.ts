import { createCleartextMessage, readPrivateKey, sign } from "openpgp";

/** OpenPGP clearsigning for verified claims. */
export class Sign {
  /**
   * Clearsigns the bare address for human gpg --verify.
   *
   * The key's user ID carries the service binding. Call only after
   * Merkle.verify has passed - the signature vouches for a verified
   * address.
   *
   * @param armoredPrivateKey - armored ed25519 key used for the clearsign
   * @throws if the key cannot be read or cannot sign
   */
  static async claim(armoredPrivateKey: string, addr: string): Promise<string> {
    const message = await createCleartextMessage({ text: addr });
    return sign({
      message,
      signingKeys: [await readPrivateKey({ armoredKey: armoredPrivateKey })],
      format: "armored",
    });
  }
}
