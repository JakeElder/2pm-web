import { Type } from "@sinclair/typebox";

export const runtimeConfigKeys = {
  "maintenance-mode": {
    schema: Type.Boolean(),
    defaultValue: false,
  },
};
