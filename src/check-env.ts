import { buildEnvReport, renderEnvReport } from "./lib/env";

const report = buildEnvReport();
console.log(renderEnvReport(report, { color: process.stdout.isTTY }));

// Local runs report without gating; --strict and CI make invalid env non-zero.
const strict = process.argv.includes("--strict") || !!process.env.CI;
process.exit(strict && !report.ok ? 1 : 0);
