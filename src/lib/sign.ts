import { createCleartextMessage, readPrivateKey, sign } from "openpgp";

export const signClaim = async (
  armoredPrivateKey: string,
  addr: string,
): Promise<string> => {
  const message = await createCleartextMessage({ text: addr });
  return sign({
    message,
    signingKeys: [await readPrivateKey({ armoredKey: armoredPrivateKey })],
    format: "armored",
  });
};
