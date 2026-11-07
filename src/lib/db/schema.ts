import { relations, sql } from "drizzle-orm";
import {
  bigint,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import type { Locale } from "../i18n/messages";

export const appState = pgTable("app_state", {
  id: text("id").primaryKey(),
  value: bigint("value", { mode: "number" }).notNull().default(0),
});

// Every visitor gets a row from the session middleware on first
// contact. The id is db-minted uuidv7 (requires pg18) so pk inserts
// stay append-mostly on the btree.
export const sessions = pgTable("sessions", {
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  locale: text("locale").$type<Locale>().notNull().default("en"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// The identity artifact: this session controls this address. verified_at
// is the proof of control - it lives here, not on a send, because a send
// can fail while a later one succeeds.
export const emailAddresses = pgTable(
  "email_addresses",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id),
    address: text("address").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    expiredAt: timestamp("expired_at", { withTimezone: true }),
  },
  (t) => [
    unique("email_addresses_session_id_address_unique").on(
      t.sessionId,
      t.address,
    ),
    index("email_addresses_address_idx").on(t.address),
  ],
);

/** Delivery lifecycle of one send; transitions are forward-only by rank. */
export const EMAIL_STATES = [
  "submitted",
  "sending",
  "sent",
  "delivered",
  "failed",
] as const;
export type EmailState = (typeof EMAIL_STATES)[number];

/** Sent accepts either terminal provider outcome; terminal states are final. */
export const STATE_RANK: Record<EmailState, number> = {
  submitted: 0,
  sending: 1,
  sent: 2,
  delivered: 3,
  failed: 3,
};

/** States a send never leaves. */
export const TERMINAL: ReadonlySet<EmailState> = new Set([
  "delivered",
  "failed",
]);

// One send attempt, including attempts that fail before producer acceptance.
// The id is the webhook correlation handle; timestamps record confirmed
// transitions rather than an append-only history.
export const emails = pgTable(
  "emails",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    addressId: uuid("address_id")
      .notNull()
      .references(() => emailAddresses.id),
    kind: text("kind").notNull(),
    state: text("state", { enum: EMAIL_STATES }).notNull().default("submitted"),
    sentToProducerAt: timestamp("sent_to_producer_at", {
      withTimezone: true,
    }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("emails_address_id_idx").on(t.addressId)],
);

// Mechanics of one verification send, 1:1 with its emails row. Codes are
// credentials - sha-256 at rest, never plaintext.
export const verificationEmails = pgTable("verification_emails", {
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
  emailId: uuid("email_id")
    .notNull()
    .unique()
    .references(() => emails.id),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessionsRelations = relations(sessions, ({ many }) => ({
  emailAddresses: many(emailAddresses),
}));

export const emailAddressesRelations = relations(
  emailAddresses,
  ({ one, many }) => ({
    session: one(sessions, {
      fields: [emailAddresses.sessionId],
      references: [sessions.id],
    }),
    emails: many(emails),
  }),
);

export const emailsRelations = relations(emails, ({ one }) => ({
  address: one(emailAddresses, {
    fields: [emails.addressId],
    references: [emailAddresses.id],
  }),
  verificationEmail: one(verificationEmails, {
    fields: [emails.id],
    references: [verificationEmails.emailId],
  }),
}));

export const verificationEmailsRelations = relations(
  verificationEmails,
  ({ one }) => ({
    email: one(emails, {
      fields: [verificationEmails.emailId],
      references: [emails.id],
    }),
  }),
);
