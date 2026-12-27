# PrintPe 0.2.1 · Windows test build

[Windows installer and SHA-256](https://github.com/Boltastic/printpe/releases/tag/v0.2.1-beta.1) · [Pilot status and limitations](PROGRESS.md)

A print counter pilot for Windows. The [public site](https://printpe-seven.vercel.app) hosts the marketing pages. The hosted pilot uses Firebase and direct transfers to the shop PC. The desktop app defaults to the hosted site. Use the local launcher below to test against demo-printpe.

## Run on this PC

1. Open **Start PrintPe.cmd** from the project root. It uses the workspace-local tools, starts missing services, checks the API and opens the desktop app. Keep the services running while testing. The web address is http://127.0.0.1:3000.
2. Register a synthetic shop account with a unique test password. Local mode verifies through the emulator. Enter the public shop name, city, business address, opening hours and website username. The invitation field is optional only on the emulator. Pick a printer, select its supported paper sizes and save rates. Choose **Dashboard → Start accepting orders**.
3. Choose **Open shop link**. The QR contains a loopback address until a hosted server is configured. A phone cannot use the local address. Choose generated test files only, preview, review the quote and submit.
4. In Live orders, record a test counter payment. Check the destination before approving. This sends a real Windows job. A virtual printer may ask for a save location. Confirm paper output manually before marking ready and completed.
5. Use Order history and Reports to review the latest 200 orders. Closing a shop window stops its heartbeat, minimizing keeps it in the tray.

The unsigned installer includes the x64 .NET runtime. Install Microsoft Edge WebView2 Runtime before opening the app. Compare the downloaded file with SHA256SUMS.txt using Get-FileHash. The installer does not include a server. On this machine choose a folder on D: as the system drive is very low on space. The portable build is in artifacts/desktop. Emulator data is disposable. Never add server credentials to a public variable.

## Receiving documents

Use one active PC per shop. Keep it running while accepting orders. The customer browser sends documents to that PC through WebRTC. When networks block the connection, try the same Wi-Fi and retry. This version has no live storage fallback. A new PC cannot open the original PC's protected files. Check outstanding jobs before switching.

For a simple DOCX or TXT file, review the converted PDF before approving. Tables, images, fields and complex layouts require exporting to PDF first. The customer needs no account. Keep the tracking page in the original browser. Confirm cash, UPI or another counter payment only after checking receipt. Review the Windows queue and physical output before marking a job ready.

## Fresh checkout

Use Node 24, npm, Java 25, firebase-tools, .NET 10 SDK, Windows 10 build 19041+ x64, Microsoft Edge and Inno Setup 6.7.3. Run from the repo root.

```powershell
npm ci
Copy-Item .env.example apps/web/.env.local
npm run emulators
# Separate terminals
npm run dev -- --hostname 127.0.0.1
node scripts/cleanup.mjs
# On Windows with ISCC.exe on PATH
./scripts/package.ps1
```

Run npm test, npm run typecheck and npm run build. With the emulator stack and website running on 127.0.0.1 port 3000 run node tests/integration.mjs followed by node tests/browser.mjs. The tests create synthetic accounts, documents and local-only test state under .tools. The tests never need a production password or service account. The local test user credentials in .tools/shop.json are disposable and must stay ignored.

For a native check run the following with an unused output name. Only use --virtual with the built-in Microsoft Print to PDF driver.

```powershell
$env:PRINTPE_DATA="$PWD/.tools/qa"
$env:PRINTPE_URL="http://127.0.0.1:3000"
./artifacts/desktop/PrintPe.exe --test .tools/sample.pdf .tools/qa.log --local-api --virtual
```

After the integration test, run `node tests/search-docx.mjs` for directory and conversion checks and `node tests/direct.mjs` for a real local browser-to-Windows transfer. Use `node tests/release.mjs .tools/qa.log.pdf` to compare the served installer checksum and virtual output.

See [deployment and pilot guide](docs/OPERATIONS.md), [API](docs/API.md), [security](SECURITY.md) and [status](PROGRESS.md).
