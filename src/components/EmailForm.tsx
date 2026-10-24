"use client";

import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { typeboxResolver } from "@hookform/resolvers/typebox";
import { CreateEmail } from "../lib/schemas";

type FormValues = { email: string };

export const EmailForm = () => {
  const { t } = useTranslation();
  const { register, handleSubmit } = useForm<FormValues>({
    resolver: typeboxResolver(CreateEmail),
  });

  const onSubmit = async (values: FormValues) => {
    await fetch("/emails", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register("email")} />
      <button type="submit">{t("email-form.action.submit")}</button>
    </form>
  );
};
