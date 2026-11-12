import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Hono } from "hono";
import type { LanguageVariables } from "hono/language";

import { detectLocale } from "../src/lib/i18n/detector";
import { messages } from "../src/lib/i18n/messages";
import { getLocale } from "../src/lib/i18n/request";
import type { SessionVariables } from "../src/lib/session";
import { configWith } from "./mocks/config";

mock.module("../src/lib/config", () => ({
  config: configWith({ COOKIE_SECURE: true }),
}));

let updatedLocales: string[];
mock.module("../src/lib/db", () => ({
  appDb: {
    insert: () => ({
      values: () => ({
        onConflictDoNothing: () => Promise.resolve(),
        returning: () => Promise.resolve([{ id: "test-session" }]),
      }),
    }),
    select: () => ({
      from: () => ({ where: () => Promise.resolve([]) }),
    }),
    update: () => ({
      set: (values: { locale: string }) => ({
        where: () => {
          updatedLocales.push(values.locale);
          return Promise.resolve();
        },
      }),
    }),
  },
}));

const { default: localeMiddleware, LOCALE_COOKIE } =
  await import("../src/middleware/04-locale");

const app = new Hono<{
  Variables: SessionVariables & LanguageVariables;
}>();
app.use(detectLocale);
app.use((c, next) => {
  c.set("sessionId", "test-session");
  return next();
});
app.use(localeMiddleware());
app.get("/probe", async (c) => {
  const delay = Number(c.req.query("delay") ?? 0);
  if (delay > 0) {
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  const locale = getLocale();
  return c.json({ locale, copy: messages[locale] });
});

const request = (path = "/probe", acceptLanguage?: string) =>
  app.request(path, {
    headers: acceptLanguage ? { "accept-language": acceptLanguage } : {},
  });

describe("locale catalogs", () => {
  test("provide the requested English and Thai interface copy", () => {
    expect(messages.en).toEqual({
      submit: "submit",
      sent: "sent",
      delivered: "delivered",
      verified: "verified",
      invalidEmail: "Enter a valid email address.",
      invalidCode: "enter the 6-digit otp.",
      sendFailed: "your code could not be sent. try again.",
      deliveryFailed: "your code could not be delivered. request a new code.",
      verificationFailed: "your code could not be verified. try again.",
      serverOverloaded: "server overloaded. please try again",
    });
    expect(messages.th).toEqual({
      submit: "ส่ง",
      sent: "ส่งแล้ว",
      delivered: "ส่งถึงแล้ว",
      verified: "ยืนยันแล้ว",
      invalidEmail: "กรุณากรอกอีเมลให้ถูกต้อง",
      invalidCode: "กรุณากรอกรหัส 6 หลัก",
      sendFailed: "ไม่สามารถส่งรหัสได้ กรุณาลองอีกครั้ง",
      deliveryFailed: "ไม่สามารถส่งรหัสไปยังอีเมลของคุณได้ กรุณาขอรหัสใหม่",
      verificationFailed: "ไม่สามารถตรวจสอบรหัสได้ กรุณาลองอีกครั้ง",
      serverOverloaded: "server overloaded. please try again",
    });
    expect(messages.fr).toMatchObject({
      submit: "Envoyer",
      invalidEmail: "Saisissez une adresse e-mail valide.",
    });
    expect(messages.ja).toMatchObject({
      submit: "送信",
      invalidEmail: "有効なメールアドレスを入力してください。",
    });
  });
});

describe("locale middleware", () => {
  beforeEach(() => {
    updatedLocales = [];
    expect(getLocale()).toBe("en");
  });

  test("defaults to English without a preference", async () => {
    const res = await request();
    expect(await res.json()).toMatchObject({ locale: "en" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("uses English and regional English preferences", async () => {
    for (const header of ["en", "en-GB,en;q=0.9"]) {
      const res = await request("/probe", header);
      expect(await res.json()).toMatchObject({ locale: "en" });
    }
  });

  test("uses Thai and regional Thai preferences without persisting them", async () => {
    for (const header of ["th", "th-TH,th;q=0.9"]) {
      const res = await request("/probe", header);
      expect(await res.json()).toMatchObject({
        locale: "th",
        copy: { submit: "ส่ง" },
      });
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  test("uses French and Japanese preferences", async () => {
    for (const [header, locale] of [
      ["fr-FR,fr;q=0.9", "fr"],
      ["ja-JP,ja;q=0.9", "ja"],
    ] as const) {
      const res = await request("/probe", header);
      expect(await res.json()).toMatchObject({ locale });
    }
  });

  test("uses the additional supported locale preferences", async () => {
    for (const locale of [
      "ar",
      "de",
      "es",
      "it",
      "pt",
      "nl",
      "ko",
      "zh",
      "vi",
      "id",
      "ms",
      "hi",
      "bn",
      "ru",
      "tr",
      "pl",
      "sv",
      "da",
      "no",
      "fi",
    ]) {
      const res = await request("/probe", locale);
      expect(await res.json()).toMatchObject({ locale });
    }
  });

  test("falls back to English for an unsupported primary locale", async () => {
    const res = await request("/probe", "el-GR,el;q=0.9");
    expect(await res.json()).toMatchObject({ locale: "en" });
  });

  test("honors quality weights and excluded languages", async () => {
    const res = await request("/probe", "th;q=0,en;q=0.8");
    expect(await res.json()).toMatchObject({ locale: "en" });
  });

  test("prefers an explicit cookie over the browser header", async () => {
    const res = await app.request("/probe", {
      headers: {
        cookie: `${LOCALE_COOKIE}=th`,
        "accept-language": "en",
      },
    });
    expect(await res.json()).toMatchObject({ locale: "th" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("persists a Thai selection and redirects to the clean URL", async () => {
    const res = await request("/probe?lang=th&keep=yes");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/probe?keep=yes");
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain(`${LOCALE_COOKIE}=th`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=31536000");
    expect(cookie).toContain("2pm_session_id=test-session");
    expect(updatedLocales).toEqual(["th"]);
  });

  test("persists English over an existing Thai cookie", async () => {
    const res = await app.request("/probe?lang=en", {
      headers: { cookie: `${LOCALE_COOKIE}=th` },
    });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/probe");
    expect(res.headers.get("set-cookie")).toContain(`${LOCALE_COOKIE}=en`);
    expect(updatedLocales).toEqual(["en"]);
  });

  test("ignores an unsupported query selection", async () => {
    const res = await request("/probe?lang=el", "th");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ locale: "th" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("isolates locales across concurrent requests", async () => {
    const [thai, english] = await Promise.all([
      request("/probe?delay=20", "th"),
      request("/probe", "en"),
    ]);
    expect(await thai.json()).toMatchObject({ locale: "th" });
    expect(await english.json()).toMatchObject({ locale: "en" });
  });
});
