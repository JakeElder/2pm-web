"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Messages } from "../../lib/i18n/messages";
import type { VerificationResult, VerificationState } from "../../lib/schemas";
import { solveCap } from "./cap";
import {
  type ClientVerificationState,
  type CodeFormValues,
  type CollectorState,
  EmailCollectorView,
  type EmailFormValues,
} from "./EmailCollectorView";

export const EmailCollector = ({
  initialState,
  capApiEndpoint,
  copy,
}: {
  initialState: {
    state: CollectorState;
    address: string;
    verificationState: ClientVerificationState;
  };
  capApiEndpoint?: string;
  copy: Messages;
}) => {
  const [state, setState] = useState<CollectorState>(initialState.state);
  const [address, setAddress] = useState(initialState.address);
  const [verificationState, setVerificationState] =
    useState<ClientVerificationState>(initialState.verificationState);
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
    <EmailCollectorView
      state={state}
      address={address}
      verificationState={verificationState}
      copy={copy}
      onSubmit={onSubmit}
      onVerify={onVerify}
      onRequestCode={() => onSubmit({ email: address })}
    />
  );
};
