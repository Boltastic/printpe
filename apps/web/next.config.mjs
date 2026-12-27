import { copyFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
// The Vercel CommonJS loader cannot require ESM-only jose. Keep the
// upstream verifier unchanged and load jose inside its async entry point.
if (process.env.VERCEL) {
  const { readFileSync, writeFileSync } = await import("node:fs");
  const admin = createRequire(require.resolve("firebase-admin/auth"));
  const index = admin.resolve("jwks-rsa");
  const original = readFileSync(index,"utf8");
  const lazy = original.replace("const { passportJwtSecret } = require('./integrations/passport');",
    "const passportJwtSecret = (...args) => require('./integrations/passport').passportJwtSecret(...args);");
  if (lazy !== original) writeFileSync(index,lazy);
  const utils = path.join(path.dirname(admin.resolve("jwks-rsa")), "utils.js");
  const source = readFileSync(utils, "utf8");
  const entry = "async function retrieveSigningKeys(jwks) {";
  const sync = "const jose = require('jose');";
  if (source.includes(sync) && source.includes(entry)) {
    writeFileSync(utils, source.replace(sync, "").replace(entry,
      entry + "\n  const jose = await import('jose');"));
  }
}
if(!process.env.VERCEL || process.env.VERCEL_ENV) copyFileSync(
  require.resolve("pdfjs-dist/build/pdf.worker.min.mjs"),
  path.join(import.meta.dirname, "public/pdf.worker.min.mjs"),
);
export default {
  experimental: { cpus: 2 },
  devIndicators: false,
  serverExternalPackages: [
    "firebase-admin",
    "sharp",
    "@google-cloud/firestore",
    "@google-cloud/storage",
  ],
  outputFileTracingRoot: path.resolve(import.meta.dirname, "../.."),
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};
