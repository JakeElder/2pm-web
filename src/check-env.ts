import { buildEnvReport, renderEnvReport } from "./lib/env";

const report = buildEnvReport();
console.log(renderEnvReport(report, { color: process.stdout.isTTY }));

// Non-zero only when asked (--strict) or in CI (CI env var); a casual local
// run is a report, not a gate.
const strict = process.argv.includes("--strict") || !!process.env.CI;
process.exit(strict && !report.ok ? 1 : 0);
