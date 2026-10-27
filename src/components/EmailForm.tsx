"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { typeboxResolver } from "@hookform/resolvers/typebox";
import type { EmailState } from "../lib/db/schema";
import { CreateEmail } from "../lib/schemas";

type FormValues = { email: string };

export const EmailForm = () => {
  const { register, handleSubmit } = useForm<FormValues>({
    resolver: typeboxResolver(CreateEmail),
  });
  const [state, setState] = useState<EmailState | null>(null);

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
    // 202 means queued: the stream carries the lifecycle from here
    const es = new EventSource("/api/email-events");
    es.onmessage = (e: MessageEvent) => {
      const { state } = JSON.parse(e.data as string) as { state: EmailState };
      setState(state);
      if (state === "sent" || state === "failed") es.close();
    };
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register("email")} data-testid="email-address" />
      <button
        type="submit"
        data-testid="email-submit"
        disabled={state === "sending"}
      >
        Submit
      </button>
      {state && (
        <p role="status" data-testid="email-state" data-state={state}>
          {state}
        </p>
      )}
    </form>
  );
};
