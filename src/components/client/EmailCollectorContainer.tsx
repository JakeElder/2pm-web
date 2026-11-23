"use client";

import { typeboxResolver } from "@hookform/resolvers/typebox";
import { use, useCallback, useEffect, useState } from "react";
import { useController, useForm } from "react-hook-form";

import {
  CreateEmail,
  type VerificationResult,
  VerifyEmail,
} from "../../lib/schemas";
import {
  type EmailCollectorInitialState,
  idleEmailCollectorState,
} from "../EmailCollectorState";
import type {
  ClientVerificationState,
  CollectorState,
} from "../ui/EmailCollector";
import * as EmailCollector from "../ui/EmailCollector";
import { consumeCapToken } from "./cap";
import {
  type EmailEventSnapshot,
  useEmailEventStream,
} from "./useEmailEventStream";
import { useResendCooldown } from "./useResendCooldown";

type EmailFormValues = { email: string };
type CodeFormValues = { code: string };

export const EmailCollectorContainer = ({
  initialState = idleEmailCollectorState,
  initialStatePromise,
  capApiEndpoint,
  disabled = false,
  loading = false,
  showMessage = true,
}: {
  initialState?: EmailCollectorInitialState;
  initialStatePromise?: Promise<EmailCollectorInitialState>;
  capApiEndpoint?: string;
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
  const [resending, setResending] = useState(false);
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

  const { resendInSeconds, updateResendCooldown } = useResendCooldown(
    resolvedInitialState.resendInSeconds,
  );

  useEffect(() => {
    if (resolvedInitialState.state === "failed") {
      setEmailError("root.server", { type: "delivery" });
    }
  }, [resolvedInitialState.state, setEmailError]);

  const onSnapshot = useCallback(
    (snapshot: EmailEventSnapshot) => {
      setState(snapshot.state);
      if (snapshot.address) {
        setAddress(snapshot.address);
        resetEmail({ email: snapshot.address });
      }
      setVerificationState(snapshot.verificationState);
      if (snapshot.resendInSeconds !== undefined) {
        updateResendCooldown(snapshot.resendInSeconds);
      }
    },
    [resetEmail, updateResendCooldown],
  );
  const onFailure = useCallback(() => {
    setEmailError("root.server", { type: "delivery" });
  }, [setEmailError]);
  const { close, subscribe } = useEmailEventStream({
    disabled,
    onSnapshot,
    onFailure,
  });

  const onSubmit = async (values: EmailFormValues, resend = false) => {
    const previousState = state;
    const previousVerificationState = verificationState;
    setResending(resend);
    setAddress(values.email);
    setState(resend ? previousState : "sending");
    clearEmailErrors();
    resetCode({ code: "" });
    setVerificationState("idle");
    close();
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
        setEmailError("root.server", { type: String(res.status) });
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
      // The mount-time stream may have closed on an idle or terminal snapshot;
      // resubscribe so this send's lifecycle still streams.
      subscribe();
    } catch {
      setEmailError("root.server", { type: "network" });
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
        setCodeError("root.server", { type: String(res.status) });
        setVerificationState("idle");
        return;
      }
      const result = (await res.json()) as { state: VerificationResult };
      setVerificationState(result.state);
    } catch {
      setCodeError("root.server", { type: "network" });
      setVerificationState("idle");
    }
  };

  const verified = verificationState === "valid";
  return (
    <EmailCollector.Root>
      <EmailCollector.Heading
        loading={loading}
        registered={verified}
        showMessage={showMessage}
      />
      <EmailCollector.Content
        state={state}
        address={address}
        emailField={emailField}
        codeField={codeField}
        emailInvalid={Boolean(emailErrors.email)}
        emailServer={emailErrors.root?.server}
        codeInvalid={Boolean(codeErrors.code)}
        codeServer={codeErrors.root?.server}
        verificationState={verificationState}
        resendInSeconds={resendInSeconds}
        resending={resending}
        onSubmit={handleEmailSubmit((values) => onSubmit(values))}
        onVerify={handleCodeSubmit(onVerify)}
        onRequestCode={() => onSubmit({ email: address }, true)}
        onEmailErrorClose={() => clearEmailErrors()}
        onVerificationErrorClose={() => clearCodeErrors()}
        disabled={disabled}
        loading={loading}
      />
    </EmailCollector.Root>
  );
};
