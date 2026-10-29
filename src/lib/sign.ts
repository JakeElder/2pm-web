import {
  createCleartextMessage,
  type PrivateKey,
  readPrivateKey,
  sign,
} from "openpgp";

const keys = new Map<string, PrivateKey>();

export class Sign {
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
