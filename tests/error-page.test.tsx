import { describe, expect, test } from "bun:test";
import { Frown } from "pixelarticons/react";
import { renderToStaticMarkup } from "react-dom/server";

import { ErrorPage } from "../src/components/ui/ErrorPage";
import { Logo } from "../src/components/ui/Logo";
import { t } from "../src/lib/i18n/t";

describe("ErrorPage", () => {
  test("composes the logo, heading, and subheading", () => {
    const html = renderToStaticMarkup(
      <ErrorPage.Root>
        <ErrorPage.Logo>
          <Logo />
        </ErrorPage.Logo>
        <ErrorPage.Body>
          <ErrorPage.Heading>
            {t("error-page.heading.server-overloaded")}{" "}
            <Frown aria-hidden="true" />
          </ErrorPage.Heading>
          <ErrorPage.SubHeading>
            {t("error-page.subheading.try-again-soon")}
          </ErrorPage.SubHeading>
        </ErrorPage.Body>
      </ErrorPage.Root>,
    );

    expect(html).toContain('data-testid="error-page"');
    expect(html).toContain('aria-label="2PM"');
    expect(html).toContain(t("error-page.heading.server-overloaded"));
    expect(html).toContain(t("error-page.subheading.try-again-soon"));
    expect(html).toContain("<svg");
  });
});
