import { Type } from "@sinclair/typebox";

export const runtimeConfigKeys = {
  "maintenance-mode": {
    schema: Type.Boolean(),
    defaultValue: false,
  },
  "mail-lane": {
    schema: Type.Union([
      Type.Literal("mailpace"),
      Type.Literal("king"),
      Type.Literal("maileroo"),
    ]),
    defaultValue: "mailpace",
  },
};
