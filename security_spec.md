# Royal 777 Grand — Credential Logon Security Specification

## 1. Data Invariants

1. **Credential-Verified Access Only**: Every read or write across all collections requires `request.auth != null`, a valid UID (`1..128` chars), `request.auth.token.email_verified == true`, and a verified credential sign-in provider (`google.com` or `password`). Anonymous sign-in (`anonymous`) and unverified email accounts are unconditionally rejected.
2. **Global Default-Deny**: All undeclared paths (including `test/connection` and any arbitrary collection) deny both `read` and `write`.
3. **Owner-Only Private Profiles (`/memberProfiles/{userId}`)**: A member profile can only be fetched (`get`), created, or updated by its authenticated owner (`request.auth.uid == userId`). Collection listing (`list`) and deletion (`delete`) are permanently denied. No PII fields (`email`, `password`, `passwordHash`, `phone`, `token`) are permitted in the document schema.
4. **Monotonic Integrity & Temporal Guard**: On profile updates, `uid` and `createdAt` are immutable, `updatedAt` must equal `request.time`, and `totalSpins`, `totalWinsCents`, `biggestWinCents`, and `lastHourlyClaimMs` cannot decrease (preventing spin-count tampering or hourly-refill clock rewinds). `lastHourlyClaimMs` cannot exceed `request.time.toMillis() + 60000`.
5. **Master Gate & Immutable Spin History (`/memberProfiles/{userId}/spins/{spinId}`)**: A spin record can only be created when the parent `/memberProfiles/{userId}` document exists, by the verified owner, with bounded numeric values (`activeLines` 1–100, `betLevel` 1–25, `totalBetCents` 0–100000, `totalWinCents` 0–1000000000000) and `createdAt == request.time`. Spin records cannot be updated or deleted.
6. **Non-PII Leaderboard (`/leaderboard/{userId}`)**: Readable only by credential-verified members (no unauthenticated or anonymous scraping). Creating an entry requires the parent `/memberProfiles/{userId}` document to exist. Updating is restricted to the owner and enforces monotonic `biggestWinCents` and `totalSpins`. Deletion is denied.

## 2. The "Dirty Dozen" Attack Payloads

1. **Unauthenticated Profile Read**: `GET /memberProfiles/alice123` with `request.auth = null` -> `PERMISSION_DENIED`.
2. **Anonymous Sign-In Spoof**: `CREATE /memberProfiles/anon1` with `sign_in_provider = "anonymous"`, `email_verified = true` -> `PERMISSION_DENIED`.
3. **Unverified Email Credential Spoof**: `CREATE /memberProfiles/bob1` with `sign_in_provider = "password"`, `email_verified = false` -> `PERMISSION_DENIED`.
4. **Cross-User Profile Hijack**: `UPDATE /memberProfiles/alice123` signed in as `bob456` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection (PII/Privilege Escalation)**: `CREATE /memberProfiles/alice123` including `isAdmin: true` or `email: "a@b.com"` or `passwordHash: "..."` -> `PERMISSION_DENIED`.
6. **Document ID Poisoning**: `CREATE /memberProfiles/<200-char string with spaces/$>` -> `PERMISSION_DENIED`.
7. **Hourly Refill Timer Rewind**: `UPDATE /memberProfiles/alice123` lowering `lastHourlyClaimMs` from `1700000000000` to `0` -> `PERMISSION_DENIED`.
8. **Future Timestamp Spoofing**: `CREATE /memberProfiles/alice123` with `createdAt` set to a client date instead of `request.time` -> `PERMISSION_DENIED`.
9. **Value Poisoning (Float/Negative/Overflow Balance)**: `UPDATE /memberProfiles/alice123` with `cashBalanceCents: -500` or `cashBalanceCents: 12.5` or `cashBalanceCents: 999999999999999` -> `PERMISSION_DENIED`.
10. **Orphaned Spin Record Write**: `CREATE /memberProfiles/alice123/spins/sp_1` when `/memberProfiles/alice123` does not exist -> `PERMISSION_DENIED`.
11. **Immutable Spin History Tampering**: `UPDATE /memberProfiles/alice123/spins/sp_1` or `DELETE /memberProfiles/alice123/spins/sp_1` -> `PERMISSION_DENIED`.
12. **Leaderboard Score Regression / Anonymous Scrape**: `LIST /leaderboard` unauthenticated, OR `UPDATE /leaderboard/alice123` lowering `biggestWinCents` or injecting `email` -> `PERMISSION_DENIED`.
