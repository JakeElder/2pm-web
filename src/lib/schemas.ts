import { Type } from "@sinclair/typebox";

export const CreateEmail = Type.Object({
  email: Type.String({ pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$" }),
});

export const CreateEmailRequest = Type.Intersect([
  CreateEmail,
  Type.Object({ capToken: Type.String({ minLength: 1 }) }),
]);

export const VerifyEmail = Type.Object({
  code: Type.String({ pattern: "^[0-9]{6}$" }),
});

export type VerificationResult = "incorrect" | "valid";
export type VerificationState = "idle" | VerificationResult;

// The infra-mail-delivery-relay target contract. The tag pattern pins
// origin:kind:id (TypeBox format checks are inert without a
// FormatRegistry - pattern only, so `at` is validated at the route).
export const EmailEvent = Type.Object({
  tag: Type.String({ pattern: "^2pm-web:verification:[0-9a-f-]{36}$" }),
  event: Type.Union([Type.Literal("sent"), Type.Literal("failed")]),
  at: Type.String(),
});
