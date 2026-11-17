import { beforeAll, describe, expect, test } from "bun:test";
import * as openpgp from "openpgp";

import { Sign } from "../src/lib/sign";

const ADDR = "bc1qyfjuvt82x4c7yhe4vjf7cjgszn8336u7sfswvq9t5dkwhvln4pfqjevphh";

// Production uses gpg --quick-generate-key ed25519 sign (v4 ed25519Legacy);
// this ecc+ed25519Legacy fixture generates the same key shape.
const generate = async () =>
  openpgp.generateKey({
    type: "ecc",
    curve: "ed25519Legacy",
    userIDs: [{ name: "test", email: "test@example.com" }],
    format: "armored",
  });

let privateKey: string;
let publicKey: string;
let otherPublicKey: string;

beforeAll(async () => {
  ({ privateKey, publicKey } = await generate());
  ({ publicKey: otherPublicKey } = await generate());
});

const verify = async (cleartext: string, armoredKey: string) => {
  const result = await openpgp.verify({
    message: await openpgp.readCleartextMessage({
      cleartextMessage: cleartext,
    }),
    verificationKeys: await openpgp.readKey({ armoredKey }),
  });
  return result.signatures[0]!.verified;
};

describe("Sign.claim", () => {
  test("produces a cleartext-signed block over the bare address", async () => {
    const signed = await Sign.claim(privateKey, ADDR);
    expect(signed.startsWith("-----BEGIN PGP SIGNED MESSAGE-----")).toBeTrue();
    expect(signed).toContain(`\n${ADDR}\n`);
  });

  test("verifies against the signing public key", async () => {
    const signed = await Sign.claim(privateKey, ADDR);
    expect(await verify(signed, publicKey)).toBeTrue();
  });

  test("fails against a different key", async () => {
    const signed = await Sign.claim(privateKey, ADDR);
    await expect(verify(signed, otherPublicKey)).rejects.toThrow();
  });

  test("fails when the signed text is modified", async () => {
    const signed = await Sign.claim(privateKey, ADDR);
    const tampered = signed.replace(ADDR, ADDR.slice(0, -4) + "beef");
    await expect(verify(tampered, publicKey)).rejects.toThrow();
  });

  test("throws on a garbage private key", async () => {
    await expect(Sign.claim("not a key", ADDR)).rejects.toThrow();
  });
});
