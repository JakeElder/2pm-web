import { Type } from "@sinclair/typebox";

export const CAP_TOKEN_MAX_LENGTH = 16_384;
const CapToken = Type.String({
  minLength: 1,
  maxLength: CAP_TOKEN_MAX_LENGTH,
});

export const CreateEmail = Type.Object({
  email: Type.String({
    maxLength: 254,
    pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$",
  }),
});

export const CreateEmailRequest = Type.Intersect([
  CreateEmail,
  Type.Object({ capToken: CapToken }),
]);

export const RxClaimRequest = Type.Object({
  capToken: Type.Optional(CapToken),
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
