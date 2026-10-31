"use client";

import { typeboxResolver } from "@hookform/resolvers/typebox";
import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import { useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import type { EmailState } from "../../lib/db/schema";
import type { Messages } from "../../lib/i18n/messages";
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

const emailStatusText = (
  state: CollectorState,
  verified: boolean,
  copy: Messages,
): string => {
  if (verified) {
    return `${copy.verified} ✓`;
  }
  switch (state) {
    case "submitted":
    case "sending":
      return "sending";
    case "sent":
      return copy.sent;
    case "delivered":
      return copy.delivered;
    default:
      return state;
  }
};

const EmailForm = ({
  state,
  address,
  verified,
  copy,
  onSubmit,
}: {
  state: CollectorState;
  address: string;
  verified: boolean;
  copy: Messages;
  onSubmit: OnEmailSubmit;
}) => {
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
        {copy.submit}
      </button>
      {state !== "idle" && (
        <span role="status" data-testid="email-status">
          {emailStatusText(state, verified, copy)}
        </span>
      )}
    </form>
  );
};

const VerificationForm = ({
  state,
  copy,
  onSubmit,
  onRequestCode,
}: {
  state: ClientVerificationState;
  copy: Messages;
  onSubmit: OnCodeSubmit;
  onRequestCode: () => Promise<void>;
}) => {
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
          {copy.submit}
        </button>
      </div>
      {state === "locked" && (
        <button
          type="button"
          data-testid="verification-new-code"
          onClick={() => void onRequestCode()}
        >
          Request new code
        </button>
      )}
      {state !== "idle" && (
        <span role="status" data-testid="verification-status">
          {state}
        </span>
      )}
    </form>
  );
};

export const EmailCollector = ({
  capApiEndpoint,
  copy,
}: {
  capApiEndpoint?: string;
  copy: Messages;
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
      // The mount-time stream may have closed on an idle or terminal
      // snapshot; resubscribe so this send's lifecycle still streams.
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

  return (
    <div
      data-testid="email-collector"
      data-state={state}
      data-verification-state={verificationState}
    >
      <EmailForm
        state={state}
        address={address}
        verified={verificationState === "valid"}
        copy={copy}
        onSubmit={onSubmit}
      />
      {(state === "sent" || state === "delivered") &&
        verificationState !== "valid" && (
          <VerificationForm
            state={verificationState}
            copy={copy}
            onSubmit={onVerify}
            onRequestCode={() => onSubmit({ email: address })}
          />
        )}
    </div>
  );
};
