import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface PolicySectionJson {
  heading: string;
  body: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Royal Player'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const memberProfiles = pgTable('member_profiles', {
  userId: integer('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  cashBalanceCents: bigint('cash_balance_cents', { mode: 'number' }).notNull().default(100000),
  fictiveCoins: bigint('fictive_coins', { mode: 'number' }).notNull().default(10000),
  totalSpins: integer('total_spins').notNull().default(0),
  totalWinsCents: bigint('total_wins_cents', { mode: 'number' }).notNull().default(0),
  biggestWinCents: bigint('biggest_win_cents', { mode: 'number' }).notNull().default(0),
  bonusTickets: integer('bonus_tickets').notNull().default(2),
  freeSpinsRemaining: integer('free_spins_remaining').notNull().default(0),
  lastHourlyClaimMs: bigint('last_hourly_claim_ms', { mode: 'number' }).notNull().default(0),
  theme: text('theme').notNull().default('dark'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const spinRecords = pgTable('spin_records', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  timestampMs: bigint('timestamp_ms', { mode: 'number' }).notNull(),
  walletMode: text('wallet_mode').notNull(),
  activeLines: integer('active_lines').notNull(),
  betLevel: integer('bet_level').notNull(),
  totalBetCents: integer('total_bet_cents').notNull(),
  totalWinCents: bigint('total_win_cents', { mode: 'number' }).notNull(),
  tier: text('tier').notNull(),
  isFreeSpin: boolean('is_free_spin').notNull().default(false),
  lineWinCount: integer('line_win_count').notNull().default(0),
  freeSpinsAwarded: integer('free_spins_awarded').notNull().default(0),
  bonusTicketsAwarded: integer('bonus_tickets_awarded').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const legalPolicies = pgTable('legal_policies', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  version: text('version').notNull(),
  effectiveDate: text('effective_date').notNull(),
  summary: text('summary').notNull(),
  sections: jsonb('sections').$type<PolicySectionJson[]>().notNull(),
  status: text('status').notNull().default('published'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const policyAcceptances = pgTable('policy_acceptances', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  policyVersion: text('policy_version').notNull(),
  acceptedTerms: boolean('accepted_terms').notNull(),
  acceptedPrivacy: boolean('accepted_privacy').notNull(),
  acceptedVirtualOnly: boolean('accepted_virtual_only').notNull(),
  acceptedAt: timestamp('accepted_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(memberProfiles, {
    fields: [users.id],
    references: [memberProfiles.userId],
  }),
  spins: many(spinRecords),
  policyAcceptances: many(policyAcceptances),
}));

export const memberProfilesRelations = relations(memberProfiles, ({ one }) => ({
  user: one(users, {
    fields: [memberProfiles.userId],
    references: [users.id],
  }),
}));

export const spinRecordsRelations = relations(spinRecords, ({ one }) => ({
  user: one(users, {
    fields: [spinRecords.userId],
    references: [users.id],
  }),
}));

export const policyAcceptancesRelations = relations(policyAcceptances, ({ one }) => ({
  user: one(users, {
    fields: [policyAcceptances.userId],
    references: [users.id],
  }),
}));
