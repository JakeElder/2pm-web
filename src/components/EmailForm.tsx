"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { typeboxResolver } from "@hookform/resolvers/typebox";
import type { EmailState } from "../lib/db/schema";
import { CreateEmail } from "../lib/schemas";

type FormValues = { email: string };

const statusKeys = {
  submitted: "email-form.status.submitted",
  sending: "email-form.status.sending",
  sent: "email-form.status.sent",
  failed: "email-form.status.failed",
} as const satisfies Record<EmailState, string>;

export const EmailForm = () => {
  const { t } = useTranslation();
  const { register, handleSubmit } = useForm<FormValues>({
    resolver: typeboxResolver(CreateEmail),
  });
  const [state, setState] = useState<EmailState | null>(null);

  const onSubmit = async (values: FormValues) => {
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
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register("email")} />
      <button type="submit">{t("email-form.action.submit")}</button>
      {state && <p>{t(statusKeys[state])}</p>}
    </form>
  );
};
