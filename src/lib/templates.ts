import { createRequire } from "node:module";

// vite's rsc environment resolves the "react-server" export condition,
// under which every react-dom/server* subpath is a throwing stub. The email
// render stack (@react-email/render -> react-dom/server) must therefore
// load outside vite's resolution: createRequire uses plain node resolution
// and pulls the real react + react-dom/server.node builds.
// Single import site for the private package: one place pointing at the
// registry artifact, and the seam tests mock.
const requireNode = createRequire(import.meta.url);

const { getSubject, render, templates } = requireNode(
  "@infra/email-templates",
) as typeof import("@infra/email-templates");

export { getSubject, render, templates };
