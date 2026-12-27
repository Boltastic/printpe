# Architecture and pilot operations

## Local runtime

Next.js serves marketing, the customer screen, support and admin. Its Node handler verifies identity with Firebase Admin, runs trusted order logic, and stores metadata in Firestore. The browser sends actual files to the active Windows WebView2 receiver over WebRTC. The receiver checks file hashes, decodes files, encrypts saved copies with Windows DPAPI and reports receipt. Only the demo-printpe regression suite also uses the emulated Storage chunk path. No production Storage bucket is required for direct transfer. The owner app authenticates using Firebase REST and polls the queue every six seconds with reconnect backoff. A 90-second heartbeat timeout closes stale shops. The customer polls tracking every six seconds. The CLI emulator project is demo-printpe. The app targets printpe1529 only when emulator mode is explicitly disabled.

A single shop is keyed by its owner UID. A random code maps to a shop, so changing a QR code doesn't move historical data. Original billing settings are recorded by version along with frozen document and order totals. Operator and customer actions share one transaction state machine. A DPAPI-protected credential and append-only local job journal support restarts. The queue remains authoritative after a crash.

## Hosted activation gate

The deployed app must have a dedicated server identity for printpe1529. Configure FIREBASE_SERVICE_ACCOUNT_JSON as a sensitive production-only Vercel value outside source control, then redeploy after reviewing permissions. The browser key cannot supply server authority. Use the minimum Firestore and Firebase Auth permissions needed by the admin adapter. Keep direct client reads and writes denied. Verify a privileged admin account before issuing a seven-day single-use code from /admin. Never put secrets in chat.

Verify the provider permits the intended traffic before real shop use. Keep the hosted API closed until rules, indexes, a cleanup schedule and the pilot security checks are ready. For a zero-billing trial use only the Next.js API and direct transfer. The optional Firebase Functions and Storage deployment described below requires separate billing approval. The local worker always targets demo-printpe.

## Firebase and Vercel preparation

1. An authorised project owner must inspect the [Firebase console](https://console.firebase.google.com/project/printpe1529/overview), confirm region, IAM, billing, backup policy and current rules. Authorise any paid plan separately. Do not replace rules for an existing shared project without review.
2. Configure email/password and anonymous authentication, authorised domains, Firestore Native, a private bucket only for a separately approved storage deployment, and a dedicated least-privilege server identity. Grant the admin custom claim only to verified, trusted operators via privileged tooling. Test account recovery and revocation.
3. Review the rule and index diff. Install the locked dependencies in firebase/functions. The Functions entry exports the HTTPS API and scheduled cleanup. Review the asia-south1 region against the actual database location. Deploy the reviewed functions, rules and indexes to the explicit intended project only after approval. Never deploy the demo project alias.
4. For a Vercel preview use the monorepo root with the Next.js app under apps/web, include external source files, enable the Next.js framework, and install with npm ci at the repo root. Provide NEXT_PUBLIC_USE_EMULATORS=false, NEXT_PUBLIC_FIREBASE_API_KEY and trusted server application-default credentials through a supported workload identity. The web key is public configuration. Keep server credentials outside the browser and version control. Restrict the preview, check runtime limits for document processing, and test a real customer browser before exposing a pilot. Use the web /api handler or route it to the equivalent HTTPS function. Keep the scheduled cleanup running in either arrangement.
5. Set PRINTPE_URL to the verified HTTPS web origin and PRINTPE_FIREBASE_KEY to the web API key in the desktop user's environment. Restart the app and replace old loopback QR posters. An installed client does not include a Firebase admin key.
6. Complete the review in SECURITY.md. Test a single shop with generated documents and one owner on supported hardware. Verify phone scan over mobile data, one- and two-sided printing, colour, odd-page jobs, payment reconciliation, printer error recovery, privacy and cleanup. Expand to two more shops only after these pass. Pause intake and revoke compromised sessions if an incident occurs.

## Updates and rollback

The installer is unsigned. Keep the previous version and verify SHA-256 manually. Pause orders, reconcile pending jobs, close the app, back up non-sensitive settings, install and rerun a generated test job. If the new build fails, close it and reinstall the last trusted installer. Never replay uncertain jobs automatically.
