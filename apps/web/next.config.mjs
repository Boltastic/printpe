import { copyFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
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
