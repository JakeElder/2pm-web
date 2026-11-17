import { createRequire } from "node:module";

// Vite's react-server condition stubs react-dom/server, which email rendering
// needs. createRequire uses plain Node resolution to load the real server build.
// This single import site also gives tests one private-package seam to mock.
const requireNode = createRequire(import.meta.url);

const { getSubject, render, templates } = requireNode(
  "@infra/email-templates",
) as typeof import("@infra/email-templates");

export { getSubject, render, templates };
