import { cleanEnv } from "envalid";

import { buildEnvReport, renderEnvReport, validatorsFor } from "./env";

// The runtime config, validated at module load: an invalid env renders the
// masked report and exits rather than crashing on envalid's default reporter.
// The spec and the reporter live in ./env - pure and side-effect-free so
// tests can import them while config is mocked.
const build = () => cleanEnv(process.env, validatorsFor(process.env));

const validate = (): ReturnType<typeof build> => {
  try {
    return build();
  } catch {
    console.error(renderEnvReport(buildEnvReport()));
    process.exit(1);
  }
};

export const config = validate();
