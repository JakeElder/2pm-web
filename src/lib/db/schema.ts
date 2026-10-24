import { relations, sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// Every visitor gets a row from the session middleware on first
// contact. The id is db-minted uuidv7 (requires pg18) so pk inserts
// stay append-mostly on the btree.
export const sessions = pgTable("sessions", {
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const emails = pgTable("emails", {
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
  address: text("address").notNull().unique(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const verificationCodes = pgTable(
  "verification_codes",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    emailId: uuid("email_id")
      .notNull()
      .references(() => emails.id),
    // codes are credentials - sha-256 at rest, never plaintext
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("verification_codes_email_id_idx").on(t.emailId)],
);

export const emailsRelations = relations(emails, ({ many }) => ({
  verificationCodes: many(verificationCodes),
}));

export const verificationCodesRelations = relations(
  verificationCodes,
  ({ one }) => ({
    email: one(emails, {
      fields: [verificationCodes.emailId],
      references: [emails.id],
    }),
  }),
);
