# PrintPe 0.1.0 · 26 December 2026

## Current state

- Public source at https://github.com/Boltastic/printpe and marketing site at https://printpe-seven.vercel.app. The shorter printpe.vercel.app is unavailable. No installer release or billing changes.
- Windows defaults to the hosted URL. Start PrintPe.cmd sets the local URL and uses demo-printpe. Use generated documents only. The unsigned x64 installer and checksums stay under artifacts.
- The master screenshot guides the web and WPF palette, Anton headings, orange corner mark, controls and icons. Desktop registration reserves a unique username. The customer route is /{username}. A poster adds a revocable QR parameter. Existing PP codes remain supported.

## Verification

- Local Firebase emulators cover registration, duplicate and reserved names, uploads, pricing, checkout, authorization, simulated job states, cleanup and tracking. The browser test exercises a mobile viewport. Windows tests exercised session restore, queue access, QR generation, native rendering and Microsoft Print to PDF.
- No physical printer, real phone scan or Windows notification was verified. Confirm the entire paid order flow at a real counter before launch.

## Blockers

- Hosted transactions return 503 pending Firebase activation. Configure email/password and anonymous Auth, Firestore, private Storage, rules, indexes, scheduled cleanup and secure Vercel server credentials. Check billing requirements separately. Redeploy and test with authorization. Never commit credentials.
- The queue and reports cover 200 recent orders. Admin lists cover 100 records. Polling, partial translations, manual updates and session-only upload resume remain. Review rate limits, App Check, file isolation and driver behavior before wider use.
