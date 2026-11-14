import { describe, expect, test } from "bun:test";
import { Frown } from "pixelarticons/react";
import { renderToStaticMarkup } from "react-dom/server";

import { ErrorPage } from "../src/components/ui/ErrorPage";
import { Logo } from "../src/components/ui/Logo";

describe("ErrorPage", () => {
  test("composes the logo, heading, and subheading", () => {
    const html = renderToStaticMarkup(
      <ErrorPage.Root>
        <ErrorPage.Logo>
          <Logo />
        </ErrorPage.Logo>
        <ErrorPage.Body>
          <ErrorPage.Heading>
            server overloaded <Frown aria-hidden="true" />
          </ErrorPage.Heading>
          <ErrorPage.SubHeading>try again soon</ErrorPage.SubHeading>
        </ErrorPage.Body>
      </ErrorPage.Root>,
    );

    expect(html).toContain('data-testid="error-page"');
    expect(html).toContain('aria-label="2PM"');
    expect(html).toContain("server overloaded");
    expect(html).toContain("try again soon");
    expect(html).toContain("<svg");
  });
});
