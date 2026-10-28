import { Type } from "@sinclair/typebox";

export const CreateEmail = Type.Object({
  email: Type.String({ pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$" }),
});

export const CreateEmailRequest = Type.Intersect([
  CreateEmail,
  Type.Object({ capToken: Type.String({ minLength: 1 }) }),
]);

export const EmailEvent = Type.Object({
  tag: Type.String({ pattern: "^2pm-web:verification:[0-9a-f-]{36}$" }),
  event: Type.Union([Type.Literal("sent"), Type.Literal("failed")]),
  at: Type.String(),
});
