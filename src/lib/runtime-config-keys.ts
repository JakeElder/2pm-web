import { Type } from "@sinclair/typebox";

const rateLimitSchema = Type.Object({
  mode: Type.Union([
    Type.Literal("off"),
    Type.Literal("dry-run"),
    Type.Literal("live"),
  ]),
  points: Type.Integer({ minimum: 1 }),
  durationSeconds: Type.Integer({ minimum: 1 }),
  blockDurationSeconds: Type.Integer({ minimum: 0 }),
});

export const runtimeConfigKeys = {
  "su-gate-enabled": {
    schema: Type.Boolean(),
    defaultValue: false,
  },
  "maintenance-mode": {
    schema: Type.Boolean(),
    defaultValue: false,
  },
  "rate-limit.email-addresses.request-code": {
    schema: rateLimitSchema,
    defaultValue: {
      mode: "live",
      points: 10,
      durationSeconds: 600,
      blockDurationSeconds: 0,
    },
  },
  "rate-limit.api.rx-claims": {
    schema: rateLimitSchema,
    defaultValue: {
      mode: "live",
      points: 10,
      durationSeconds: 60,
      blockDurationSeconds: 0,
    },
  },
  "rate-limit.hearts.click": {
    schema: rateLimitSchema,
    defaultValue: {
      mode: "live",
      points: 10,
      durationSeconds: 60,
      blockDurationSeconds: 0,
    },
  },
};
