import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  mock,
  test,
} from "bun:test";
import * as openpgp from "openpgp";

import { ErrorCode } from "../src/lib/errors";
import { RootsCache } from "../src/lib/roots";
import { Teller } from "../src/lib/teller";

const originalFetch = global.fetch;

const SOURCE = {
  tellerUrl: "http://test-teller",
  rootsUrl: "https://test/roots.json",
  rootsPat: "test-pat",
};

// Same pool vector as merkle.test.ts: idx 6800, partition 5000_10000.
const ADDR = "bc1qyfjuvt82x4c7yhe4vjf7cjgszn8336u7sfswvq9t5dkwhvln4pfqjevphh";
const PACKED_PROOF =
  "b7ba6c040c388665f7ca6124fae288a6b8978ced9318f618aa3467316f8fefd91e" +
  "a09a102c73ddce2a8d64b86c6fb921183946975300ac26dae7f1d94778ad3381c5" +
  "974a301c25558af1b0aeb34fa73bd62127b0582d24e7ed394abf33db0cad8f8a17" +
  "5f49867960ed037cea5fdd7fb5d7413265e6ef1939aa1b0e4bc31dd8dea33dbe7d" +
  "94aaea46db3ea39a335375934ebc68f161d43284ad83b09929394d348d5b97d3e9" +
  "f8f9962a21644aa6e756a0104dd08ad12fb5a7589c3c636c303f470c1e375616ec" +
  "747811bd78ffd2ccaf2d9f0b0c660200bcd44b37185e2826af77a9a801ca5ef3b8" +
  "4bafda545a54f7a76f3b4c49ed6b11028ede8ef51a7629abafe8cf946c2027d413" +
  "032ea327bdcec68af58f20be0e9887b3582b4b50ef3da6ff757bb21b0dfc39eb71" +
  "38841061577875e0032db75a7f8109a1c5c72be89b9b526a65ad2e745c2cf89abc" +
  "64da39dc0707c388314fd3330065e08362fe25161aa1d42dce68e00ded940cbff8" +
  "75cf0b083f13f90f411c0c3fe7b158e450eb6e5ef91d8a008e7d8d31adf339d5b4" +
  "6d0998404051e01ce0c11c5145fa9f3a9c97d61e46861dd218c4686970fa7b1471" +
  "91bc3ae26873ca3e0afe0407aba5838ba08497";
const PROOF = PACKED_PROOF.match(/.{64}/g)!;
const SCRIPT =
  "00202265c62cea3571e25f356493ec491014cf18eb9e8260e600aba36cebb3f3a852";
const ROOT = "381fcfaa1ffba232a22207a824286dc85fd5052ae8bdf8f4e8ec37e455f70044";

let tellerRes: () => Response;
let rootsRes: () => Response;
let tellerCalls: number;
let tellerMethods: (string | undefined)[];
let tellerSignals: (AbortSignal | null | undefined)[];
let rootsCalls: number;
let armoredKey: string;
let publicKey: string;

afterAll(() => {
  global.fetch = originalFetch;
});

beforeAll(async () => {
  const keypair = await openpgp.generateKey({
    type: "ecc",
    curve: "ed25519Legacy",
    userIDs: [{ name: "test", email: "test@example.com" }],
    format: "armored",
  });
  armoredKey = keypair.privateKey;
  publicKey = keypair.publicKey;
});

beforeEach(() => {
  RootsCache.clear();
  tellerCalls = 0;
  tellerMethods = [];
  tellerSignals = [];
  rootsCalls = 0;
  tellerRes = () =>
    new Response(JSON.stringify({ addr: ADDR, proof: PROOF }), {
      status: 200,
    });
  rootsRes = () => new Response(JSON.stringify([ROOT]), { status: 200 });
  global.fetch = mock((url: unknown, init?: RequestInit) => {
    if (String(url).startsWith(SOURCE.tellerUrl)) {
      tellerCalls += 1;
      tellerMethods.push(init?.method);
      tellerSignals.push(init?.signal);
      return Promise.resolve(tellerRes());
    }
    rootsCalls += 1;
    return Promise.resolve(rootsRes());
  }) as unknown as typeof fetch;
});

describe("Teller.claim", () => {
  test("returns the verified claim", async () => {
    expect(await Teller.claim(SOURCE)).toEqual({ addr: ADDR, proof: PROOF });
    expect(tellerCalls).toBe(1);
    expect(tellerMethods).toEqual(["POST"]);
    expect(tellerSignals[0]).toBeInstanceOf(AbortSignal);
    expect(rootsCalls).toBe(1);
  });

  test("throws when teller fails", async () => {
    tellerRes = () => new Response(null, { status: 500 });
    await expect(Teller.claim(SOURCE)).rejects.toMatchObject({
      code: ErrorCode.TELLER_CLAIM_FAILED,
      context: { status: 500 },
    });
  });

  test("throws on a bad claim shape", async () => {
    tellerRes = () =>
      new Response(JSON.stringify({ addr: ADDR, proof: ["zz"] }), {
        status: 200,
      });
    await expect(Teller.claim(SOURCE)).rejects.toThrow();
  });

  test("throws when the claim never verifies", async () => {
    rootsRes = () =>
      new Response(JSON.stringify(["00".repeat(32)]), {
        status: 200,
      });
    await expect(Teller.claim(SOURCE)).rejects.toMatchObject({
      code: ErrorCode.CLAIM_VERIFICATION_FAILED,
    });
    // Initial root fetch plus one refresh retry.
    expect(rootsCalls).toBe(2);
  });

  test("recovers when a root refresh lands the pin", async () => {
    let first = true;
    rootsRes = () => {
      const body = first ? [] : [ROOT];
      first = false;
      return new Response(JSON.stringify(body), { status: 200 });
    };
    expect(await Teller.claim(SOURCE)).toEqual({ addr: ADDR, proof: PROOF });
    expect(rootsCalls).toBe(2);
  });
});

describe("Teller.claimSigned", () => {
  test("returns the verified claim plus script and signature", async () => {
    const signed = await Teller.claimSigned(SOURCE, armoredKey);
    expect(Object.keys(signed)).toEqual(["script", "proof", "addr", "sig"]);
    expect(signed.addr).toBe(ADDR);
    expect(signed.proof).toEqual(PROOF);
    expect(signed.script).toBe(SCRIPT);
    expect(signed.sig).toContain(`\n${ADDR}\n`);
    const verified = await openpgp.verify({
      message: await openpgp.readCleartextMessage({
        cleartextMessage: signed.sig,
      }),
      verificationKeys: await openpgp.readKey({ armoredKey: publicKey }),
    });
    expect(await verified.signatures[0]!.verified).toBeTrue();
  });

  test("never signs when the claim does not verify", async () => {
    rootsRes = () =>
      new Response(JSON.stringify(["00".repeat(32)]), {
        status: 200,
      });
    await expect(Teller.claimSigned(SOURCE, armoredKey)).rejects.toMatchObject({
      code: ErrorCode.CLAIM_VERIFICATION_FAILED,
    });
  });
});
