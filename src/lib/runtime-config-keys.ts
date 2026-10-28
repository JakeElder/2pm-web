import { Type } from "@sinclair/typebox";

export const runtimeConfigKeys = {
  "maintenance-mode": {
    schema: Type.Boolean(),
    defaultValue: false,
  },
  "mail-lane": {
    schema: Type.Union([Type.Literal("mailpace"), Type.Literal("king")]),
    defaultValue: "mailpace",
  },
  "delivery-confirmation": {
    schema: Type.Union([Type.Literal("webhook"), Type.Literal("timer")]),
    defaultValue: "webhook",
  },
};
