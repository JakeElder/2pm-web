import { Type } from "@sinclair/typebox";

export const CreateEmail = Type.Object({
  email: Type.String({ pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$" }),
});

export const CreateEmailRequest = Type.Intersect([
  CreateEmail,
  Type.Object({ capToken: Type.String({ minLength: 1 }) }),
]);

export const RxClaimRequest = Type.Object({
  capToken: Type.Optional(Type.String({ minLength: 1 })),
});

export const VerifyEmail = Type.Object({
  code: Type.String({ pattern: "^[0-9]{6}$" }),
});

export const HeartRequest = Type.Object({ give: Type.Boolean() });

export const VERIFICATION_MAX_ATTEMPTS = 10;

export type VerificationResult = "incorrect" | "locked" | "valid";
export type VerificationState = "idle" | VerificationResult;

export const EmailEvent = Type.Object({
  tag: Type.String({ pattern: "^2pm-web:verification:[0-9a-f-]{36}$" }),
  event: Type.Union([Type.Literal("sent"), Type.Literal("failed")]),
  at: Type.String(),
});
