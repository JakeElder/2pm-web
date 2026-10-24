import { createRequire } from "node:module";

const requireNode = createRequire(import.meta.url);

const { render, templates } = requireNode(
  "@infra/email-templates",
) as typeof import("@infra/email-templates");

export { render, templates };
