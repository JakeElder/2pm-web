"use client";

import { typeboxResolver } from "@hookform/resolvers/typebox";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { useController, useForm } from "react-hook-form";

import type { Messages } from "../../lib/i18n/messages";
import {
  CreateEmail,
  type VerificationResult,
  type VerificationState,
  VerifyEmail,
} from "../../lib/schemas";
import { consumeCapToken, primeCap } from "./cap";
import {
  type ClientVerificationState,
  type CollectorState,
  EmailCollectorView,
} from "./EmailCollectorView";

type EmailFormValues = { email: string };
type CodeFormValues = { code: string };
type EmailCollectorInitialState = {
  state: CollectorState;
  address: string;
  verificationState: ClientVerificationState;
  resendInSeconds: number;
};

export const EmailCollector = ({
  initialState,
  initialStatePromise,
  capApiEndpoint,
  copy,
  disabled = false,
  loading = false,
  showMessage = true,
}: {
  initialState: EmailCollectorInitialState;
  initialStatePromise?: Promise<EmailCollectorInitialState>;
  capApiEndpoint?: string;
  copy: Messages;
  disabled?: boolean;
  loading?: boolean;
  showMessage?: boolean;
}) => {
  const resolvedInitialState = initialStatePromise
    ? use(initialStatePromise)
    : initialState;
  const [state, setState] = useState<CollectorState>(
    resolvedInitialState.state,
  );
  const [address, setAddress] = useState(resolvedInitialState.address);
  const [verificationState, setVerificationState] =
    useState<ClientVerificationState>(resolvedInitialState.verificationState);
  const [resendInSeconds, setResendInSeconds] = useState(
    resolvedInitialState.resendInSeconds,
  );
  const [resending, setResending] = useState(false);
  const resendAvailableAt = useRef(
    Date.now() + resolvedInitialState.resendInSeconds * 1000,
  );
  const events = useRef<EventSource | null>(null);
  const {
    control: emailControl,
    handleSubmit: handleEmailSubmit,
    reset: resetEmail,
    setError: setEmailError,
    clearErrors: clearEmailErrors,
    formState: { errors: emailErrors },
  } = useForm<EmailFormValues>({
    defaultValues: { email: resolvedInitialState.address },
    resolver: typeboxResolver(CreateEmail),
  });
  const {
    control: codeControl,
    handleSubmit: handleCodeSubmit,
    reset: resetCode,
    setError: setCodeError,
    clearErrors: clearCodeErrors,
    formState: { errors: codeErrors },
  } = useForm<CodeFormValues>({
    defaultValues: { code: "" },
    resolver: typeboxResolver(VerifyEmail),
  });
  const { field: emailField } = useController({
    name: "email",
    control: emailControl,
  });
  const { field: codeField } = useController({
    name: "code",
    control: codeControl,
  });

  const updateResendCooldown = useCallback((seconds: number) => {
    const remaining = Math.max(0, Math.ceil(seconds));
    resendAvailableAt.current = Date.now() + remaining * 1000;
    setResendInSeconds(remaining);
  }, []);
  const resendPending = resendInSeconds > 0;

  useEffect(() => {
    if (!resendPending) {
      return;
    }
    const timer = setInterval(() => {
      setResendInSeconds(
        Math.max(0, Math.ceil((resendAvailableAt.current - Date.now()) / 1000)),
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [resendPending]);

  useEffect(() => {
    if (!disabled) {
      primeCap(capApiEndpoint);
    }
  }, [capApiEndpoint, disabled]);

  useEffect(() => {
    if (resolvedInitialState.state === "failed") {
      setEmailError("root.server", {
        type: "delivery",
        message: copy.deliveryFailed,
      });
    }
  }, [copy.deliveryFailed, resolvedInitialState.state, setEmailError]);

  const subscribe = useCallback(() => {
    events.current?.close();
    const es = new EventSource("/api/email-events");
    events.current = es;
    es.onmessage = (e: MessageEvent) => {
      const snapshot = JSON.parse(e.data as string) as {
        state: CollectorState;
        verificationState: VerificationState;
        address?: string;
        resendInSeconds?: number;
      };
      setState(snapshot.state);
      if (snapshot.address) {
        setAddress(snapshot.address);
        resetEmail({ email: snapshot.address });
      }
      setVerificationState(snapshot.verificationState);
      if (snapshot.resendInSeconds !== undefined) {
        updateResendCooldown(snapshot.resendInSeconds);
      }
      if (snapshot.state === "failed") {
        setEmailError("root.server", {
          type: "delivery",
          message: copy.deliveryFailed,
        });
      }
      if (
        snapshot.state === "idle" ||
        snapshot.state === "delivered" ||
        snapshot.state === "failed"
      ) {
        es.close();
      }
    };
  }, [copy.deliveryFailed, resetEmail, setEmailError, updateResendCooldown]);

  useEffect(() => {
    if (disabled) {
      return;
    }
    subscribe();
    return () => events.current?.close();
  }, [disabled, subscribe]);

  const onSubmit = async (values: EmailFormValues, resend = false) => {
    const previousState = state;
    const previousVerificationState = verificationState;
    setResending(resend);
    setAddress(values.email);
    setState(resend ? previousState : "sending");
    clearEmailErrors();
    resetCode({ code: "" });
    setVerificationState("idle");
    events.current?.close();
    try {
      let submission: EmailFormValues & { capToken?: string } = values;
      const capToken = await consumeCapToken(capApiEndpoint);
      if (capToken) {
        submission = { ...values, capToken };
      }
      const res = await fetch("/email-addresses", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(submission),
      });
      const retryAfter = res.headers.get("Retry-After");
      if (res.status === 429 && retryAfter !== null) {
        const seconds = Number(retryAfter);
        updateResendCooldown(
          Number.isFinite(seconds) && seconds > 0 ? seconds : 60,
        );
        setState(previousState);
        setVerificationState(previousVerificationState);
        return;
      }
      if (res.status !== 202) {
        const overloaded = res.status >= 500;
        setEmailError("root.server", {
          type: String(res.status),
          message: overloaded
            ? copy.serverOverloaded
            : (await res.text()).trim() || copy.sendFailed,
        });
        setState(resend ? previousState : "failed");
        if (resend) {
          setVerificationState(previousVerificationState);
        }
        return;
      }
      const accepted = (await res.json().catch(() => null)) as {
        resendInSeconds?: number;
      } | null;
      updateResendCooldown(accepted?.resendInSeconds ?? 60);
      // The mount-time stream may have closed on an idle or terminal
      // snapshot; resubscribe so this send's lifecycle still streams.
      subscribe();
    } catch {
      setEmailError("root.server", {
        type: "network",
        message: copy.sendFailed,
      });
      setState(resend ? previousState : "failed");
      if (resend) {
        setVerificationState(previousVerificationState);
      }
    } finally {
      setResending(false);
    }
  };

  const onVerify = async (values: CodeFormValues) => {
    clearCodeErrors();
    setVerificationState("checking");
    try {
      const res = await fetch("/email-addresses/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        setCodeError("root.server", {
          type: String(res.status),
          message: (await res.text()).trim() || copy.verificationFailed,
        });
        setVerificationState("idle");
        return;
      }
      const result = (await res.json()) as { state: VerificationResult };
      setVerificationState(result.state);
    } catch {
      setCodeError("root.server", {
        type: "network",
        message: copy.verificationFailed,
      });
      setVerificationState("idle");
    }
  };

  return (
    <EmailCollectorView
      state={state}
      address={address}
      emailField={emailField}
      codeField={codeField}
      emailError={
        emailErrors.email
          ? copy.invalidEmail
          : emailErrors.root?.server?.message
      }
      verificationError={
        codeErrors.code ? copy.invalidCode : codeErrors.root?.server?.message
      }
      verificationState={verificationState}
      copy={copy}
      resendInSeconds={resendInSeconds}
      resending={resending}
      onSubmit={handleEmailSubmit((values) => onSubmit(values))}
      onVerify={handleCodeSubmit(onVerify)}
      onRequestCode={() => onSubmit({ email: address }, true)}
      onEmailErrorClose={() => clearEmailErrors()}
      onVerificationErrorClose={() => clearCodeErrors()}
      disabled={disabled}
      loading={loading}
      showMessage={showMessage}
    />
  );
};
