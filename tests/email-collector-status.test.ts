import { describe, expect, test } from "bun:test";

import {
  canResend,
  getCollectorDisplayState,
  isResendDisabled,
} from "../src/components/ui/EmailCollector/status";

describe("collector display state", () => {
  test("loading takes precedence over transport and verification states", () => {
    expect(
      getCollectorDisplayState({
        loading: true,
        state: "delivered",
        verificationState: "valid",
      }),
    ).toBe("loading");
  });

  test("resending takes precedence over delivery and verification states", () => {
    expect(
      getCollectorDisplayState({
        resending: true,
        state: "delivered",
        verificationState: "incorrect",
      }),
    ).toBe("resending");
  });

  test("verification outcomes take precedence over delivery states", () => {
    expect(
      getCollectorDisplayState({
        state: "sent",
        verificationState: "checking",
      }),
    ).toBe("checking");
    expect(
      getCollectorDisplayState({
        state: "delivered",
        verificationState: "valid",
      }),
    ).toBe("verified");
  });

  test("submitted and sending share the sending indicator", () => {
    for (const state of ["submitted", "sending"] as const) {
      expect(
        getCollectorDisplayState({ state, verificationState: "idle" }),
      ).toBe("sending");
    }
  });

  test("passes through idle, sent, delivered, and failed states", () => {
    for (const state of ["idle", "sent", "delivered", "failed"] as const) {
      expect(
        getCollectorDisplayState({ state, verificationState: "idle" }),
      ).toBe(state);
    }
  });
});

describe("collector resend availability", () => {
  test("allows resend for sent and delivered codes once timing is known", () => {
    for (const state of ["sent", "delivered"] as const) {
      for (const verificationState of [
        "idle",
        "incorrect",
        "locked",
      ] as const) {
        expect(
          canResend({ state, verificationState, resendInSeconds: 60 }),
        ).toBe(true);
      }
    }
  });

  test("keeps the locked recovery action without cooldown information", () => {
    expect(canResend({ state: "sent", verificationState: "locked" })).toBe(
      true,
    );
    expect(canResend({ state: "sent", verificationState: "idle" })).toBe(false);
  });

  test("hides resend while loading, checking, verified, or unsent", () => {
    expect(
      canResend({
        loading: true,
        state: "sent",
        verificationState: "idle",
        resendInSeconds: 0,
      }),
    ).toBe(false);
    expect(
      canResend({
        state: "sent",
        verificationState: "checking",
        resendInSeconds: 0,
      }),
    ).toBe(false);
    expect(
      canResend({
        state: "delivered",
        verificationState: "valid",
        resendInSeconds: 0,
      }),
    ).toBe(false);
    expect(
      canResend({
        state: "idle",
        verificationState: "idle",
        resendInSeconds: 0,
      }),
    ).toBe(false);
  });

  test("keeps resend visible but disabled while resending", () => {
    const input = {
      state: "delivered",
      verificationState: "idle",
      resendInSeconds: 0,
      resending: true,
    } as const;
    expect(canResend(input)).toBe(true);
    expect(isResendDisabled(input)).toBe(true);
  });

  test("disables resend only for an active request or cooldown", () => {
    expect(isResendDisabled({ resendInSeconds: 30 })).toBe(true);
    expect(isResendDisabled({ resendInSeconds: 0 })).toBe(false);
    expect(isResendDisabled({})).toBe(false);
  });
});
