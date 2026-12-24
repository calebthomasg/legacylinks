# Dinglehopper activation — phase one, development-only verification

## Baseline (2026-12-24)

- Current main at inspection: d971ec745f016276729897a5faa0bc8f7af0b65f.
- Previous draft PR #31 and its original family foundation migration
  `20261121173524_add_trailblazer_family_foundation.sql` are preserved,
  not merged, modified, or replayed by this work. That draft described
  stable player identities, guardians, managed children and consent receipts.
- Read-only hosted schema inspection: 68 migration history entries, 63
  tables in the public/private schemas, no version/name for the proposed
  family foundation or corresponding Dinglehopper/Trailblazer identity,
  device, guardian or consent tables. Existing LegacyLink profiles are present.
  There is historical migration-ledger drift; earlier reconciliation
  findings remain a release blocker. Do not run a blanket db push.
- The current authenticated admin simulator lives at
  `app/admin/dinglehopper/simulator/page.tsx`. It is access-controlled and
  uses a user-specific simulator storage key. It is not changed in this draft.
- No hosted database migration, website deployment, firmware build or OTA
  publication was attempted. The previously tested GPS firmware is unchanged.

## Functional reference

`scripts/dinglehopper-activation/pairing-reference.mjs` implements an isolated,
in-memory protocol with synthetic identities and a test-only device provisioner.
Run the verification from the repository root:

```sh
node --test scripts/dinglehopper-activation/pairing-reference.test.mjs
```

The tests establish intended behavior, not production security certification.
This code has no Next.js route, no persistent records, and no live user data.
The synchronous authorization callbacks are trusted server-side stand-ins, not
proof of an actual auth session or consent receipt.

## First-run acceptance flow

1. Device boots into Welcome, not an already authenticated profile. User
   chooses Begin setup (or a clearly limited offline exploration mode).
2. Device joins Wi-Fi; device-authenticated activation start creates a
   short-lived pairing session. It displays a QR or a manually enterable
   six-digit code, with expiry, cancel and retry.
3. Phone/computer opens the LegacyLink registration experience and signs in
   through the existing site. Do not request LegacyLink passwords on the
   Dinglehopper. Select the authenticated user's identity or a permitted
   managed family profile.
4. For a managed profile, check guardian authority and applicable verified
   consent. Refuse a cross-family or unauthorized identity selection; no
   tracking is enabled by the pairing session.
5. Web claim reserves the session. The device must display an explicit
   confirmation screen before invoking confirmation; the same authenticated
   device must confirm, and the server must recheck authorization.
6. Confirmation creates one registration. Recover a lost confirmation
   response by querying authenticated device registration. Never automatically
   reassign a registered unit; support explicit authorized removal.
7. Offer the guided device tour (skip, resume, replay): Home, navigation,
   Trailhead, Petopia, settings, connectivity, help. Tour completion and
   registration are independent. Tour should be usable again from Settings.
8. On LegacyLink, Family & Devices shows each assigned device, assigned
   profile, nickname, registration status, firmware version and last sync
   when available. Account/device removal must revoke authorization. A
   personal activity dashboard and per-feature sync can follow; do not
   collect precise location or other sensitive device activity by default.

## Implementation decisions made for this draft

- Six random decimal digits plus an independent, cryptographically random
  opaque token suitable for QR encoding, with a proposed 10-minute lifetime.
  No QR destination, actual QR generator, or web login UI is present yet.
- At most one pending or claimed session per device; refreshing/cancelling
  retires the earlier session. Only device authentication permits device
  status/confirmation; codes become unusable after a claim. A compromised
  short code could still be claimed by the wrong authorized account, so the
  real confirmation UI must show which profile is being assigned, safely,
  and allow cancellation before committing.
- Configurable actor attempt budget (default five per ten minutes).
  HMAC for code indexes, hashed test credentials, no plaintext secrets
  retained in the reference store. Production must add distributed abuse
  controls, device/session/IP rate limiting, retention/cleanup and audit.
- All state is ephemeral and single-process; restart intentionally clears it.
  Device proof, family membership and consent policy require real, reviewed
  adapters. No child profile creation, age gates or guardian verification
  are simulated as real identity verification.

## Integration sequence — not yet implemented

1. Reconcile migrations against the current branch and a disposable staging
   database; preserve earlier verified schema changes. Review the existing
   family foundation and define device inventory, registration, session,
   audit and onboarding completion models separately. Test least privilege,
   RLS, consent withdrawal and deletion against real PostgreSQL roles.
2. Use transactional server-side persistence and concurrency-safe uniqueness
   for active registrations, active codes and single-use claims. Design
   device provisioning and secret rotation with the ESP32-S3 before exposing
   endpoints; never use a serial number, MAC address, or browser storage
   alone as device proof. Use verified Supabase auth identity at the web
   boundary, not client-chosen actor IDs. Add explicit device confirmation
   bound to the displayed claim, durable rate limits, observability and
   non-disclosing errors, and review token handling so QR tokens are never
   leaked into logs, analytics or referrers.
3. Build account-side Family & Devices, web activation and the first-run
   flow in the existing admin simulator. Use mock credentials and synthetic
   profiles until the server integration is verified. Include cancel, resume,
   expiry, offline states and the optional replayable tour; test round display
   constraints. No password entry on device.
4. After staging acceptance, integrate firmware; keep activation and GPS
   diagnostics independent. Test Wi-Fi failure, interrupted registration,
   revocation, reboot and firmware rollback. Validate privacy and guardian
   flows before enabling any meaningful sync or offering the feature publicly.

## Acceptance checks included

Fifteen Node tests cover adult QR-token/manual-code registration, guardian
and cross-family authorization, consent withdrawal, authentication, replay,
device binding, pending/claimed expiry, refresh/cancel, status recovery,
attempt limits, explicit revocation/reassignment, and distinct active codes.
No real accounts, records or physical devices are needed.
