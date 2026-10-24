import { createCleartextMessage, readPrivateKey, sign } from "openpgp";

export class Sign {
  static async claim(armoredPrivateKey: string, addr: string): Promise<string> {
    const message = await createCleartextMessage({ text: addr });
    return sign({
      message,
      signingKeys: [await readPrivateKey({ armoredKey: armoredPrivateKey })],
      format: "armored",
    });
  }
}
