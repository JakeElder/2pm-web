import { cleanEnv } from "envalid";

import { buildEnvReport, renderEnvReport, validatorsFor } from "./env";

// Invalid env renders the masked report and exits, not envalid's default crash.
// Pure spec/report helpers stay in ./env so tests avoid this module's side effect.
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
