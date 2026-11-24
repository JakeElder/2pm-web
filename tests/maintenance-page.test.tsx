import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import MaintenancePage from "../src/pages/maintenance";

describe("MaintenancePage", () => {
  test("renders the centered 2PM wordmark", () => {
    const html = renderToStaticMarkup(<MaintenancePage />);
    expect(html).toContain('data-testid="maintenance"');
    expect(html).toContain('aria-label="2PM"');
    expect(html).toContain("<svg");
  });
});
