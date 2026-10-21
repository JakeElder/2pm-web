import { createCleartextMessage, readPrivateKey, sign } from "openpgp";

// Clearsigns the bare address for human gpg --verify. The key's user
// ID carries the service binding; call only after verifyClaim has
// passed - the signature vouches for a verified address.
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
