import { context, propagation } from "@opentelemetry/api";
import { beforeEach, describe, expect, mock, test } from "bun:test";

import { configWith } from "./mocks/config";
import { provider } from "./tracing";

mock.module("../src/lib/config", () => ({
  config: configWith({
    MAIL_PRODUCER_URL: "http://producer.svc.cluster.local",
    TELLER_URL: "http://teller.svc.cluster.local",
    STREAM_URL: "http://stream.svc.cluster.local/stream",
    OTEL_BAGGAGE_EGRESS_HOSTS: "mail-test.ovh-sg-1.wg",
  }),
}));

const { withE2EBaggage, isE2EBaggageKey } =
  await import("../src/lib/e2e-baggage");
const { baggageEgressAllowed } = await import("../src/lib/baggage-egress");

const RUN_ID = "01234567-89ab-cdef-0123-456789abcdef";
const VALID = `e2e.suite=2pm-web-mail-flow,e2e.run_id=${RUN_ID}`;

const extract = (header: string) =>
  propagation.extract(context.active(), { baggage: header });

beforeEach(async () => {
  await provider.forceFlush();
});

describe("withE2EBaggage", () => {
  test("keeps validated e2e entries and drops everything else", () => {
    const ctx = withE2EBaggage(
      extract(`${VALID},session=hunter2,arbitrary=token`),
    );
    expect(propagation.getBaggage(ctx)?.getAllEntries()).toEqual([
      ["e2e.suite", { value: "2pm-web-mail-flow" }],
      ["e2e.run_id", { value: RUN_ID }],
    ]);
  });

  test("drops entries whose values fail validation", () => {
    const ctx = withE2EBaggage(
      extract("e2e.suite=Not_A_Suite,e2e.run_id=not-a-uuid,e2e.trace=1"),
    );
    expect(propagation.getBaggage(ctx)).toBeUndefined();
  });

  test("keeps members independently when only some validate", () => {
    const ctx = withE2EBaggage(extract(`e2e.run_id=${RUN_ID},e2e.suite=UPPER`));
    expect(propagation.getBaggage(ctx)?.getAllEntries()).toEqual([
      ["e2e.run_id", { value: RUN_ID }],
    ]);
  });

  test("clears baggage when no validated entries remain", () => {
    expect(
      propagation.getBaggage(withE2EBaggage(extract("anything=else"))),
    ).toBeUndefined();
  });
});

describe("isE2EBaggageKey", () => {
  test("selects only the two e2e keys", () => {
    expect(isE2EBaggageKey("e2e.suite")).toBe(true);
    expect(isE2EBaggageKey("e2e.run_id")).toBe(true);
    expect(isE2EBaggageKey("e2e")).toBe(false);
    expect(isE2EBaggageKey("session")).toBe(false);
  });
});

describe("baggageEgressAllowed", () => {
  test("allows configured internal services and explicit hosts", () => {
    expect(
      baggageEgressAllowed(new URL("http://producer.svc.cluster.local/send")),
    ).toBe(true);
    expect(
      baggageEgressAllowed(new URL("http://teller.svc.cluster.local")),
    ).toBe(true);
    expect(
      baggageEgressAllowed(new URL("http://mail-test.ovh-sg-1.wg:8080/send")),
    ).toBe(true);
  });

  test("allows loopback and private networks", () => {
    expect(baggageEgressAllowed(new URL("http://localhost:3000/"))).toBe(true);
    expect(baggageEgressAllowed(new URL("http://10.10.0.180:8080/send"))).toBe(
      true,
    );
    expect(baggageEgressAllowed(new URL("http://192.168.1.4/x"))).toBe(true);
    expect(baggageEgressAllowed(new URL("http://172.16.0.9/x"))).toBe(true);
  });

  test("denies public third-party hosts", () => {
    expect(baggageEgressAllowed(new URL("https://api.github.com/x"))).toBe(
      false,
    );
    expect(
      baggageEgressAllowed(new URL("https://app.mailpace.com/api/v1/send")),
    ).toBe(false);
    expect(baggageEgressAllowed(new URL("http://cap.test/siteverify"))).toBe(
      false,
    );
    expect(baggageEgressAllowed(new URL("http://8.8.8.8/x"))).toBe(false);
  });
});
