"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { typeboxResolver } from "@hookform/resolvers/typebox";
import type { EmailState } from "../../lib/db/schema";
import { CreateEmail } from "../../lib/schemas";

type FormValues = { email: string };
type CollectorState = EmailState | "idle";
type OnSubmit = (values: FormValues) => Promise<void>;

const statusKeys = {
  submitted: "email-form.status.submitted",
  sending: "email-form.status.sending",
  sent: "email-form.status.sent",
  failed: "email-form.status.failed",
} as const satisfies Record<EmailState, string>;

const EmailForm = ({
  state,
  onSubmit,
}: {
  state: Exclude<CollectorState, "sent">;
  onSubmit: OnSubmit;
}) => {
  const { t } = useTranslation();
  const { register, handleSubmit } = useForm<FormValues>({
    resolver: typeboxResolver(CreateEmail),
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register("email")} data-testid="email-address" />
      <button
        type="submit"
        data-testid="email-submit"
        disabled={state === "sending"}
      >
        {t("email-form.action.submit")}
      </button>
      {state !== "idle" && <p role="status">{t(statusKeys[state])}</p>}
    </form>
  );
};

const EmailSent = () => {
  const { t } = useTranslation();
  return <p role="status">{t(statusKeys.sent)}</p>;
};

export const EmailCollector = () => {
  const [state, setState] = useState<CollectorState>("idle");

  const onSubmit = async (values: FormValues) => {
    setState("sending");
    const res = await fetch("/emails", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
    if (res.status !== 202) {
      setState("failed");
      return;
    }
    const es = new EventSource("/api/email-events");
    es.onmessage = (e: MessageEvent) => {
      const { state } = JSON.parse(e.data as string) as { state: EmailState };
      setState(state);
      if (state === "sent" || state === "failed") es.close();
    };
  };

  return (
    <div data-testid="email-collector" data-state={state}>
      {state === "sent" ? (
        <EmailSent />
      ) : (
        <EmailForm state={state} onSubmit={onSubmit} />
      )}
    </div>
  );
};
