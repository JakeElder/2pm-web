import { Type } from "@sinclair/typebox";

export const CAP_TOKEN_MAX_LENGTH = 16_384;
const CapToken = Type.String({
  minLength: 1,
  maxLength: CAP_TOKEN_MAX_LENGTH,
});

/** Public email-address submission before Cap is attached. */
export const CreateEmail = Type.Object({
  email: Type.String({
    maxLength: 254,
    pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$",
  }),
});

/** Full submission boundary, including the solved Cap token. */
export const CreateEmailRequest = Type.Intersect([
  CreateEmail,
  Type.Object({ capToken: CapToken }),
]);

/** Public claim request; Cap remains optional only when explicitly disabled. */
export const RxClaimRequest = Type.Object({
  capToken: Type.Optional(CapToken),
});

/** Six-digit code submitted for the session's latest verification send. */
export const VerifyEmail = Type.Object({
  code: Type.String({ pattern: "^[0-9]{6}$" }),
});

/** Heart intent: true gives this session's heart, false takes it back. */
export const HeartRequest = Type.Object({ give: Type.Boolean() });

/** Maximum failed guesses against one issued code. */
export const VERIFICATION_MAX_ATTEMPTS = 10;

/** Result returned by the code-check endpoint. */
export type VerificationResult = "incorrect" | "locked" | "valid";
/** Code state derived from the latest verification row for SSE snapshots. */
export type VerificationState = "idle" | VerificationResult;

// The infra-mail-delivery-relay target contract: sent means provider-delivered.
// The tag pattern pins origin:kind:id (TypeBox format checks are inert without
// a FormatRegistry - pattern only, so `at` is validated at the route).
export const EmailEvent = Type.Object({
  tag: Type.String({ pattern: "^2pm-web:verification:[0-9a-f-]{36}$" }),
  event: Type.Union([Type.Literal("sent"), Type.Literal("failed")]),
  at: Type.String(),
});
