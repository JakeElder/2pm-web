import {
  createCleartextMessage,
  type PrivateKey,
  readPrivateKey,
  sign,
} from "openpgp";

/** Parsed keys by armored text; the app has exactly one signing key. */
const keys = new Map<string, PrivateKey>();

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
    let key = keys.get(armoredPrivateKey);
    if (!key) {
      key = await readPrivateKey({ armoredKey: armoredPrivateKey });
      keys.set(armoredPrivateKey, key);
    }
    return sign({
      message,
      signingKeys: [key],
      format: "armored",
    });
  }
}
