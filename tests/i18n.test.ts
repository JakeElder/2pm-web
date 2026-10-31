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
  db: {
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
      submit: "Submit",
      sent: "sent",
      delivered: "delivered",
      verified: "verified",
      switchLanguage: "เปลี่ยนเป็นภาษาไทย",
      hero: {
        openSource: "open source",
        nonToxic: "non toxic",
        mediaPlatform: "media platform",
        signUpUpdates: "sign up to receive updates",
      },
      privacy: {
        title: "privacy policy",
        data: "I have no interest in collecting your data",
        dataEmphasis: "no interest",
        platform: "I have no intention of running a full platform",
        platformEmphasis: "no intention",
        local:
          "I would like to run a small local platform that allows people to share with their friends and community",
        code: "I would like to make the code and infra easy enough for people to set up and learn to manage themselves",
        rights:
          "I think you should have the right to privacy and know what algos are doing to you",
        rightsEmphasis: "you should have the right to privacy",
      },
    });
    expect(messages.th).toEqual({
      submit: "ส่ง",
      sent: "ส่งแล้ว",
      delivered: "ส่งถึงแล้ว",
      verified: "ยืนยันแล้ว",
      switchLanguage: "Switch to English",
      hero: {
        openSource: "โอเพนซอร์ส",
        nonToxic: "ปลอดพิษ",
        mediaPlatform: "แพลตฟอร์มสื่อ",
        signUpUpdates: "สมัครรับข่าวสาร",
      },
      privacy: {
        title: "นโยบายความเป็นส่วนตัว",
        data: "ฉันไม่มีความสนใจที่จะเก็บรวบรวมข้อมูลของคุณ",
        dataEmphasis: "ไม่มีความสนใจ",
        platform: "ฉันไม่มีความตั้งใจที่จะดำเนินแพลตฟอร์มเต็มรูปแบบ",
        platformEmphasis: "ไม่มีความตั้งใจ",
        local:
          "ฉันอยากดำเนินแพลตฟอร์มท้องถิ่นขนาดเล็กที่ให้ผู้คนแบ่งปันกับเพื่อนและชุมชนของพวกเขา",
        code: "ฉันอยากทำให้โค้ดและโครงสร้างพื้นฐานใช้งานง่ายพอที่ผู้คนจะติดตั้งและเรียนรู้จัดการด้วยตนเอง",
        rights:
          "ฉันคิดว่าคุณควรมีสิทธิ์ในความเป็นส่วนตัวและรู้ว่าอัลกอริทึมกำลังทำอะไรกับคุณ",
        rightsEmphasis: "คุณควรมีสิทธิ์ในความเป็นส่วนตัว",
      },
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

  test("falls back to English for an unsupported primary locale", async () => {
    const res = await request("/probe", "fr-FR,fr;q=0.9");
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
    const res = await request("/probe?lang=fr", "th");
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
