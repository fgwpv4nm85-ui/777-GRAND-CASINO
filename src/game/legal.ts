export const CURRENT_POLICY_VERSION = '1.0.0';

export type LegalPolicySlug = 'terms' | 'privacy' | 'responsible_play';

export interface LegalPolicySection {
  heading: string;
  body: string;
}

export interface LegalPolicyDoc {
  id: string;
  slug: LegalPolicySlug;
  title: string;
  version: string;
  effectiveDate: string;
  summary: string;
  sections: LegalPolicySection[];
  status: 'published';
}

export interface PolicyAcceptanceRecord {
  id: string;
  policyVersion: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
  acceptedVirtualOnly: boolean;
  acceptedAtMs: number;
}

export const DEFAULT_LEGAL_POLICIES: readonly LegalPolicyDoc[] = [
  {
    id: 'terms',
    slug: 'terms',
    title: 'Terms of Service',
    version: CURRENT_POLICY_VERSION,
    effectiveDate: '2026-12-23',
    summary: 'Rules governing access to Royal 777 Grand and member accounts.',
    status: 'published',
    sections: [
      {
        heading: '1. Entertainment Simulation Only',
        body: 'Royal 777 Grand is a simulated slot machine for entertainment purposes only. All balances, including Virtual Cash ($) and Fictive Coins, carry zero real-world monetary value and cannot be exchanged, withdrawn, or redeemed for real currency or prizes.',
      },
      {
        heading: '2. Member Accounts & Security',
        body: 'Signed-in access requires verified credentials. You are responsible for keeping your sign-in account secure and must not attempt to bypass client locks, manipulate cached balances, submit unauthorized database writes, or disrupt service availability.',
      },
      {
        heading: '3. Fair Play & Progressive Displays',
        body: 'Slot spins, bonus rounds, and mini-games use randomized outcomes generated for simulated play. Progressive jackpot counters displayed in the app represent virtual game prizes only and may be reset if tampered data is detected.',
      },
      {
        heading: '4. Policy Updates',
        body: 'These terms may be updated as features evolve. When a new version is published in the database, members may be asked to review and accept the updated policy version to continue syncing account preferences.',
      },
    ],
  },
  {
    id: 'privacy',
    slug: 'privacy',
    title: 'Privacy Policy',
    version: CURRENT_POLICY_VERSION,
    effectiveDate: '2026-12-23',
    summary: 'How account, gameplay, and legal acceptance data is stored and protected.',
    status: 'published',
    sections: [
      {
        heading: '1. Data We Store',
        body: 'For signed-in members, the database stores your account UID, sanitized display name, virtual wallet balances, spin statistics, bonus tickets, hourly refill timestamps, theme preference, immutable spin history records, and legal policy acceptance records.',
      },
      {
        heading: '2. Strict Data Minimization',
        body: 'Personal contact fields such as email addresses, phone numbers, or passwords are not stored inside player profile documents, spin history records, or public leaderboard rows. Authentication credentials are handled solely by the sign-in provider.',
      },
      {
        heading: '3. Access Controls',
        body: 'Member profiles, spin history, and policy acceptance logs are private to the owning verified account. Only non-personal display names, highest virtual win amounts, and spin counts appear on the member-only leaderboard.',
      },
      {
        heading: '4. Guest Local Storage',
        body: 'When playing as a guest without signing in, balances, preferences, progressive display values, and legal acknowledgments are saved locally in your browser storage.',
      },
    ],
  },
  {
    id: 'responsible_play',
    slug: 'responsible_play',
    title: 'Virtual Currency & Responsible Play',
    version: CURRENT_POLICY_VERSION,
    effectiveDate: '2026-12-23',
    summary: 'Clear notice that no real-money wagering, deposits, or payouts occur.',
    status: 'published',
    sections: [
      {
        heading: '1. No Real-Money Gambling',
        body: 'Royal 777 Grand does not accept deposits, process payments, execute withdrawals, or offer real-money betting. Virtual Cash top-ups and hourly Fictive Coin refills are strictly free simulated credits.',
      },
      {
        heading: '2. Simulated Results Do Not Predict Real Gambling',
        body: 'Outcomes, hit rates, free spins, and bonus rounds in this simulation do not reflect or guarantee outcomes in any real-world or real-money gaming environment.',
      },
      {
        heading: '3. Healthy Play Habits',
        body: 'Please enjoy this game strictly as casual entertainment. Take regular breaks and use the Stop Spin and Auto Spin stop controls anytime you want to pause.',
      },
    ],
  },
];

export function sanitizePolicyDoc(id: string, raw: Record<string, unknown>): LegalPolicyDoc | null {
  const slug = raw.slug;
  if (slug !== 'terms' && slug !== 'privacy' && slug !== 'responsible_play') return null;
  if (raw.status !== 'published') return null;
  if (typeof raw.title !== 'string' || raw.title.trim().length === 0) return null;
  if (typeof raw.version !== 'string' || !/^[a-zA-Z0-9._-]{1,32}$/.test(raw.version)) return null;
  if (typeof raw.effectiveDate !== 'string' || raw.effectiveDate.trim().length === 0) return null;
  if (typeof raw.summary !== 'string') return null;

  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  const sections: LegalPolicySection[] = rawSections
    .filter(
      (s): s is Record<string, unknown> =>
        Boolean(s) &&
        typeof s === 'object' &&
        typeof (s as Record<string, unknown>).heading === 'string' &&
        typeof (s as Record<string, unknown>).body === 'string'
    )
    .slice(0, 20)
    .map((s) => ({
      heading: String(s.heading).slice(0, 120),
      body: String(s.body).slice(0, 2000),
    }));

  if (sections.length === 0) return null;

  return {
    id,
    slug,
    title: raw.title.slice(0, 100),
    version: raw.version,
    effectiveDate: raw.effectiveDate.slice(0, 32),
    summary: raw.summary.slice(0, 300),
    sections,
    status: 'published',
  };
}

export function isPolicyAcceptanceCurrent(
  record: PolicyAcceptanceRecord | null | undefined,
  requiredVersion: string
): boolean {
  if (!record) return false;
  return (
    record.policyVersion === requiredVersion &&
    record.acceptedTerms === true &&
    record.acceptedPrivacy === true &&
    record.acceptedVirtualOnly === true
  );
}
