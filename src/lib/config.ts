import { cleanEnv } from "envalid";

import { buildEnvReport, renderEnvReport, validatorsFor } from "./env";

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
