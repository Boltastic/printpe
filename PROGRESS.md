# PrintPe 0.1.0
## Private local pilot

The core workflow is implemented and tested locally. The full Phase 1 field acceptance criteria remain open. No hosted deployment, paid provisioning, repository publication or external communication was performed.

| Milestone | Status | Details |
| --- | --- | --- |
| 0–3 · Setup, research, design, source | Implemented | Local Git, original brand and shop illustration, research notes and CI workflow. No Stitch export or hosted repository. |
| 4 · Firebase | Tested locally | Emulator Auth, Firestore, private Storage, server validation, quotas, transaction claims, heartbeat, cleanup. HTTPS and scheduler adapters written. |
| 5 · Customer | Tested locally | PDF, JPG, PNG, WebP, multi-file preview, settings, totals, tracking and cancellation. Hindi and Telugu are partial. |
| 6–7 · Windows | Tested locally | WPF owner app, QR exports and poster, manual counter payments, native PDF rendering, Windows spool submission and explicit reconciliation. Virtual driver only. |
| 8 · Administration | Implemented | Verified-claim dashboard, summaries, support replies, moderation, audit events. API access control tested. |
| 9–11 · Security, QA, packaging | Tested locally | See docs/VERIFICATION.md. Installer unsigned. CI workflow not run on GitHub. |
| 12–13 · Launch and final acceptance | Blocked for hosted field testing | Requires approved hosting, project access, service configuration and a physical shop printer. |

## Remaining work and choices

- The pilot uses npm, shared JavaScript domain modules, Next.js route handlers, CSS, and a WPF view model with code-built controls. Firebase is the only data backend. An append-only local journal replaces SQLite. Polling replaces push notifications. The browser keeps successful chunk offsets during the session. It cannot resume after a full reload.
- No DOCX conversion, Office files, malware scanning, production App Check, full translated interface, device revocation UI, custom printer routing, dark mode or signed updater. Manual updates only. Windows print status depends on driver support. Mixed orientation, margin, copies and duplex behaviour still need hardware checks.
- The queue and reports show up to 200 recent orders. Admin results are bounded to 100 per collection. Longer history pagination, detailed printer utilisation, PDF reporting, complete activity monitoring, richer shop profiles, advanced release management and accessibility and load audits remain open.
- Before public use, review rate limits and IAM, isolate untrusted content, configure cleanup and lifecycle monitoring, replace the full-queue poll with incremental updates, verify production email recovery, QR scans from real phones, print hardware and deletion after failures. Keep synthetic files in all current tests.
