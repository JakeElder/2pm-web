"use client";

import { typeboxResolver } from "@hookform/resolvers/typebox";
import { useCallback, useEffect, useRef, useState } from "react";
import { useController, useForm } from "react-hook-form";

import type { Messages } from "../../lib/i18n/messages";
import {
  CreateEmail,
  type VerificationResult,
  type VerificationState,
  VerifyEmail,
} from "../../lib/schemas";
import { solveCap } from "./cap";
import {
  type ClientVerificationState,
  type CollectorState,
  EmailCollectorView,
} from "./EmailCollectorView";

type EmailFormValues = { email: string };
type CodeFormValues = { code: string };

export const EmailCollector = ({
  initialState,
  capApiEndpoint,
  copy,
  disabled = false,
}: {
  initialState: {
    state: CollectorState;
    address: string;
    verificationState: ClientVerificationState;
  };
  capApiEndpoint?: string;
  copy: Messages;
  disabled?: boolean;
}) => {
  const [state, setState] = useState<CollectorState>(initialState.state);
  const [address, setAddress] = useState(initialState.address);
  const [verificationState, setVerificationState] =
    useState<ClientVerificationState>(initialState.verificationState);
  const events = useRef<EventSource | null>(null);
  const {
    control: emailControl,
    handleSubmit: handleEmailSubmit,
    reset: resetEmail,
    setError: setEmailError,
    clearErrors: clearEmailErrors,
    formState: { errors: emailErrors },
  } = useForm<EmailFormValues>({
    defaultValues: { email: initialState.address },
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
    shouldFocusError: false,
  });
  const { field: emailField } = useController({
    name: "email",
    control: emailControl,
  });
  const { field: codeField } = useController({
    name: "code",
    control: codeControl,
  });

  useEffect(() => {
    if (initialState.state === "failed") {
      setEmailError("root.server", {
        type: "delivery",
        message: copy.deliveryFailed,
      });
    }
  }, [copy.deliveryFailed, initialState.state, setEmailError]);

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
        resetEmail({ email: snapshot.address });
      }
      setVerificationState(snapshot.verificationState);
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
  }, [copy.deliveryFailed, resetEmail, setEmailError]);

  useEffect(() => {
    if (disabled) {
      return;
    }
    subscribe();
    return () => events.current?.close();
  }, [disabled, subscribe]);

  const onSubmit = async (values: EmailFormValues) => {
    setAddress(values.email);
    setState("sending");
    clearEmailErrors();
    resetCode({ code: "" });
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
        setEmailError("root.server", {
          type: String(res.status),
          message: (await res.text()).trim() || copy.sendFailed,
        });
        setState("failed");
        return;
      }
      // The mount-time stream may have closed on an idle or terminal
      // snapshot; resubscribe so this send's lifecycle still streams.
      subscribe();
    } catch {
      setEmailError("root.server", {
        type: "network",
        message: copy.sendFailed,
      });
      setState("failed");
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
      onSubmit={handleEmailSubmit(onSubmit)}
      onVerify={handleCodeSubmit(onVerify)}
      onRequestCode={() => onSubmit({ email: address })}
      onEmailErrorClose={() => clearEmailErrors()}
      onVerificationErrorClose={() => clearCodeErrors()}
      disabled={disabled}
    />
  );
};
