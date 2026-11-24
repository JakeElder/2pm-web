import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Hono } from "hono";
import type { LanguageVariables } from "hono/language";

import { detectLocale } from "../src/lib/i18n/detector";
import { messages } from "../src/lib/i18n/messages";
import { getCountry, getLocale } from "../src/lib/i18n/request";
import { t } from "../src/lib/i18n/t";
import type { SessionVariables } from "../src/lib/session";
import { configWith } from "./mocks/config";

mock.module("../src/lib/config", () => ({
  config: configWith({ COOKIE_SECURE: true }),
}));

let updatedLocales: string[];
let insertedLocales: (string | undefined)[];
mock.module("../src/lib/db", () => ({
  appDb: {
    insert: () => ({
      values: (values: { locale?: string }) => {
        insertedLocales.push(values.locale);
        return {
          onConflictDoNothing: () => Promise.resolve(),
          returning: () => Promise.resolve([{ id: "test-session" }]),
        };
      },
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

const {
  default: localeMiddleware,
  LOCALE_COOKIE,
  COUNTRY_COOKIE,
} = await import("../src/middleware/04-locale");

const app = new Hono<{
  Variables: SessionVariables & LanguageVariables;
}>();
app.use(detectLocale);
app.use((c, next) => {
  c.set("sessionId", "test-session");
  return next();
});
app.use(localeMiddleware());
app.get("/probe", (c) => {
  const locale = getLocale();
  const country = getCountry();
  return c.json({ locale, country, copy: messages[locale] });
});

const request = (path = "/probe", acceptLanguage?: string) =>
  app.request(path, {
    headers: acceptLanguage ? { "accept-language": acceptLanguage } : {},
  });

describe("server key lookup", () => {
  test("uses English copy and falls back to an unknown key", () => {
    expect(t("email-form.action.submit")).toBe(
      messages.en["email-form.action.submit"],
    );
    expect(t("missing.key", "en")).toBe("missing.key");
  });
});

describe("locale middleware", () => {
  beforeEach(() => {
    updatedLocales = [];
    insertedLocales = [];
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
        copy: messages.th,
      });
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  test("falls back to English for every unsupported preference", async () => {
    for (const locale of ["el", "sw", "la", "zu"]) {
      const res = await request("/probe", locale);
      expect(await res.json()).toMatchObject({
        locale: "en",
        copy: messages.en,
      });
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  test("honors quality weights and excluded languages", async () => {
    const res = await request("/probe", "th;q=0,en;q=0.8");
    expect(await res.json()).toMatchObject({ locale: "en" });
  });

  test("ignores an unsupported cookie", async () => {
    const res = await app.request("/probe", {
      headers: { cookie: `${LOCALE_COOKIE}=el`, "accept-language": "en" },
    });
    expect(await res.json()).toMatchObject({ locale: "en" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("persists Thai and redirects to the clean URL", async () => {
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
    expect(insertedLocales).toEqual(["th"]);
    expect(updatedLocales).toEqual([]);
  });

  test("persists English over an existing Thai cookie", async () => {
    const res = await app.request("/probe?lang=en", {
      headers: { cookie: `${LOCALE_COOKIE}=th` },
    });
    expect(res.status).toBe(303);
    expect(res.headers.get("set-cookie")).toContain(`${LOCALE_COOKIE}=en`);
    expect(insertedLocales).toEqual(["en"]);
    expect(updatedLocales).toEqual([]);
  });

  test("ignores an unsupported query selection", async () => {
    const res = await request("/probe?lang=el", "sw");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ locale: "en" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("resolves a bare country code in the query to its locale", async () => {
    const res = await request("/probe?lang=vn");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/probe");
    expect(res.headers.get("set-cookie")).toContain(`${LOCALE_COOKIE}=vi`);
  });

  test("persists the locale and country pair and redirects clean", async () => {
    const res = await request("/probe?lang=th&country=th");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/probe");
    const cookies = res.headers.getSetCookie();
    expect(
      cookies.find((cookie) => cookie.startsWith(`${LOCALE_COOKIE}=`)),
    ).toContain(`${LOCALE_COOKIE}=th`);
    expect(
      cookies.find((cookie) => cookie.startsWith(`${COUNTRY_COOKIE}=`)),
    ).toMatch(new RegExp(`^${COUNTRY_COOKIE}=th;.*Max-Age=31536000`));
  });

  test("drops a country that does not pair with the locale", async () => {
    const res = await request("/probe?lang=th&country=gb");
    expect(res.status).toBe(303);
    expect(
      res.headers
        .getSetCookie()
        .find((cookie) => cookie.startsWith(`${COUNTRY_COOKIE}=`)),
    ).toMatch(new RegExp(`^${COUNTRY_COOKIE}=;.*Max-Age=0`));
  });

  test("reads a valid pair cookie on later requests", async () => {
    const res = await app.request("/probe", {
      headers: {
        cookie: `${LOCALE_COOKIE}=en; ${COUNTRY_COOKIE}=us`,
        "accept-language": "en",
      },
    });
    expect(await res.json()).toMatchObject({ locale: "en", country: "us" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("clears a stale pair cookie once and falls back to the emblem", async () => {
    const res = await app.request("/probe", {
      headers: {
        cookie: `${LOCALE_COOKIE}=th; ${COUNTRY_COOKIE}=gb`,
      },
    });
    expect(await res.json()).toMatchObject({ locale: "th" });
    expect(
      res.headers
        .getSetCookie()
        .find((cookie) => cookie.startsWith(`${COUNTRY_COOKIE}=`)),
    ).toMatch(new RegExp(`^${COUNTRY_COOKIE}=;.*Max-Age=0`));
  });

  test("isolates locales across concurrent requests", async () => {
    const [thai, english] = await Promise.all([
      request("/probe", "th"),
      request("/probe", "en"),
    ]);
    expect(await thai.json()).toMatchObject({ locale: "th" });
    expect(await english.json()).toMatchObject({ locale: "en" });
  });
});
