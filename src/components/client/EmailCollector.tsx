"use client";

import { typeboxResolver } from "@hookform/resolvers/typebox";
import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import { useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import type { EmailState } from "../../lib/db/schema";
import {
  CreateEmail,
  type VerificationResult,
  type VerificationState,
  VerifyEmail,
} from "../../lib/schemas";
import { solveCap } from "./cap";
import css from "./EmailCollector.module.css";

type EmailFormValues = { email: string };
type CodeFormValues = { code: string };
type CollectorState = EmailState | "idle";
type ClientVerificationState = VerificationState | "checking";
type OnEmailSubmit = (values: EmailFormValues) => Promise<void>;
type OnCodeSubmit = (values: CodeFormValues) => Promise<void>;

const emailStatusKeys = {
  submitted: "email-form.status.submitted",
  sending: "email-form.status.sending",
  sent: "email-form.status.sent",
  delivered: "email-form.status.delivered",
  failed: "email-form.status.failed",
} as const satisfies Record<EmailState, string>;

const verificationStatusKeys = {
  checking: "verification-form.status.checking",
  incorrect: "verification-form.status.incorrect",
  locked: "verification-form.status.locked",
  valid: "verification-form.status.valid",
} as const satisfies Record<Exclude<ClientVerificationState, "idle">, string>;

const EmailForm = ({
  state,
  address,
  verified,
  onSubmit,
}: {
  state: CollectorState;
  address: string;
  verified: boolean;
  onSubmit: OnEmailSubmit;
}) => {
  const { t } = useTranslation();
  const { register, handleSubmit, reset } = useForm<EmailFormValues>({
    resolver: typeboxResolver(CreateEmail),
  });

  useEffect(() => {
    if (address) {
      reset({ email: address });
    }
  }, [address, reset]);
  const sending = state === "submitted" || state === "sending";
  const disabled = sending || state === "sent" || state === "delivered";

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input
        {...register("email")}
        data-testid="email-address"
        disabled={disabled}
      />
      <button type="submit" data-testid="email-submit" disabled={disabled}>
        {t("email-form.action.submit")}
      </button>
      {state !== "idle" && (
        <span role="status" data-testid="email-status">
          {verified
            ? t("email-form.status.verified")
            : t(sending ? emailStatusKeys.sending : emailStatusKeys[state])}
        </span>
      )}
    </form>
  );
};

const VerificationForm = ({
  state,
  onSubmit,
  onRequestCode,
}: {
  state: ClientVerificationState;
  onSubmit: OnCodeSubmit;
  onRequestCode: () => Promise<void>;
}) => {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<CodeFormValues>({
    defaultValues: { code: "" },
    resolver: typeboxResolver(VerifyEmail),
  });
  const disabled =
    state === "checking" || state === "valid" || state === "locked";

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <div className={css["verification-row"]}>
        <Controller
          control={control}
          name="code"
          render={({ field }) => (
            <OTPInput
              {...field}
              autoComplete="one-time-code"
              containerClassName={css["otp"]}
              data-testid="verification-code"
              disabled={disabled}
              inputMode="numeric"
              maxLength={6}
              pattern={REGEXP_ONLY_DIGITS}
              render={({ slots }) => (
                <>
                  {slots.map((slot, index) => (
                    <span
                      className={css["slot"]}
                      data-active={slot.isActive || undefined}
                      key={index}
                    >
                      {slot.char ?? (slot.hasFakeCaret ? "|" : "")}
                    </span>
                  ))}
                </>
              )}
            />
          )}
        />
        <button
          type="submit"
          data-testid="verification-submit"
          disabled={disabled}
        >
          {t("email-form.action.submit")}
        </button>
      </div>
      {state === "locked" && (
        <button
          type="button"
          data-testid="verification-new-code"
          onClick={() => void onRequestCode()}
        >
          {t("verification-form.action.request-new-code")}
        </button>
      )}
      {state !== "idle" && (
        <span role="status" data-testid="verification-status">
          {t(verificationStatusKeys[state])}
        </span>
      )}
    </form>
  );
};

export const EmailCollector = ({
  capApiEndpoint,
}: {
  capApiEndpoint?: string;
}) => {
  const [state, setState] = useState<CollectorState>("idle");
  const [address, setAddress] = useState("");
  const [verificationState, setVerificationState] =
    useState<ClientVerificationState>("idle");
  const events = useRef<EventSource | null>(null);

  const subscribe = useCallback(() => {
    events.current?.close();
    const es = new EventSource("/api/email-events");
    events.current = es;
    es.onmessage = (e: MessageEvent) => {
      const snapshot = JSON.parse(e.data as string) as {
        state: CollectorState;
        verificationState: VerificationState;
        address?: string;
      };
      setState(snapshot.state);
      if (snapshot.address) {
        setAddress(snapshot.address);
      }
      setVerificationState(snapshot.verificationState);
      if (
        snapshot.state === "idle" ||
        snapshot.state === "delivered" ||
        snapshot.state === "failed"
      ) {
        es.close();
      }
    };
  }, []);

  useEffect(() => {
    subscribe();
    return () => events.current?.close();
  }, [subscribe]);

  const onSubmit = async (values: EmailFormValues) => {
    setAddress(values.email);
    setState("sending");
    setVerificationState("idle");
    events.current?.close();
    try {
      let submission: EmailFormValues & { capToken?: string } = values;
      const capToken = await solveCap(capApiEndpoint);
      if (capToken) {
        submission = { ...values, capToken };
      }
      const res = await fetch("/email-addresses", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(submission),
      });
      if (res.status !== 202) {
        setState("failed");
        return;
      }
      subscribe();
    } catch {
      setState("failed");
    }
  };

  const onVerify = async (values: CodeFormValues) => {
    setVerificationState("checking");
    try {
      const res = await fetch("/email-addresses/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        setVerificationState("idle");
        return;
      }
      const result = (await res.json()) as { state: VerificationResult };
      setVerificationState(result.state);
    } catch {
      setVerificationState("idle");
    }
  };

  const verified = verificationState === "valid";

  return (
    <div
      data-testid="email-collector"
      data-state={state}
      data-verification-state={verificationState}
    >
      <EmailForm
        state={state}
        address={address}
        verified={verified}
        onSubmit={onSubmit}
      />
      {(state === "sent" || state === "delivered") && !verified && (
        <VerificationForm
          state={verificationState}
          onSubmit={onVerify}
          onRequestCode={() => onSubmit({ email: address })}
        />
      )}
    </div>
  );
};
