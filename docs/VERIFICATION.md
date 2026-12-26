# Local verification · 26 December 2026

| Area | Evidence | Boundary |
| --- | --- | --- |
| Web | Next production build with TypeScript, checked in Edge at 1440 and 390 pixels | No physical phone or mobile-data test |
| Customer | Generated three-page PDF and PNG, two copies, long-edge duplex, ₹14 total, actual shop queue, reload, cancellation | Same machine through localhost |
| Backend | Firebase Auth, Firestore and Storage emulators. Verified tenant isolation, blocked direct data access, price rejection, claim race, idempotent submit, payment enforcement, completion, rejection, expiry and object removal | Function HTTP adapter and cloud scheduler not deployed |
| Support and admin | Verified admin-only moderation, suspension, restoration and ticket visibility through the API | No cloud administrator granted |
| Desktop | Self-contained x64 WPF publish, six virtual print devices, QR generation, PDF rasterization, copy and collation tests, REST registration, DPAPI restore and queue read | No physical printer available |
| Installer | Inno Setup 6.7.3 successfully installed into an isolated directory. Installed application passed local API tests. Microsoft Print to PDF generated a two-page file from pages 1 and 3 placed two-up with two copies | Test mode omitted Start menu, startup and uninstaller registration. No code signing |
| Dependencies | npm audit --omit=dev reported zero issues for root and Functions lockfiles after upgrades | Point-in-time npm audit only |

The installed-app test initially ran while the web server was rebuilding. The local API check was repeated successfully after startup. The order API test simulates printer state transitions separately from the Windows virtual driver test. This does not prove end-to-end physical print quality.
