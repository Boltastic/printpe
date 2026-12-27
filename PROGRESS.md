# PrintPe 0.2.0 · 27 December 2026

## Windows test release

- [GitHub prerelease](https://github.com/Boltastic/printpe/releases/tag/v0.2.0-beta.1) published from 84f5138. The production homepage and download route served the new build over HTTPS. The hosted config endpoint still returns 503 pending a server identity. Shop page routing alone does not establish hosted ordering.

- The latest execution order specifies counter payments and operator approval for Phase 1. No automatic UPI verification or automatic live print dispatch. No new billing.
- Direct encrypted WebRTC transfer, DPAPI local files, shop search by city and name, seven-day invitations, QR revocation, availability, per-paper surcharges, Windows queue, report PDF and A4 poster export. Local simple text DOCX and TXT conversion requires approval. Export complex Office files as PDF first.
- Use Start PrintPe.cmd with demo-printpe and generated files. The installer includes .NET and requires WebView2. Production defaults to https://printpe-seven.vercel.app.

## Local verification

- Production build, type check, five pricing tests, emulator registration, tenant isolation, payment, atomic print claim, simulated spool states, security rules and cleanup passed. Playwright passed mobile checkout, search, DOCX preview and approval. The direct test sent PDF and PNG from Edge to WebView2, rendered both and checked deletion after cancellation.
- Clean isolated Inno installation, installed sign-in navigation, registration and session restoration, six discovered devices, A4 QR poster decode, two-page Microsoft Print to PDF output, downloaded installer checksum and byte length passed. No physical printer was used.

## Release gates

- Hosted transactions require a production Firebase Admin identity, verified IAM, rules, indexes and scheduled cleanup. No local Firebase login or server credentials were available. Confirm hosting eligibility and quotas before real shop use.
- No production Supabase fallback, automatic payment gateway, SQLite offline replay, complete Office fidelity, full localization, signed updater or guaranteed cross-network transfers. Queue polling covers 200 recent orders. Test notification delivery, printer errors, paper handling, retention after interruptions and a real phone before admitting customers.
