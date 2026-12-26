import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";

const host = "http://127.0.0.1:3000";
const release = JSON.parse(readFileSync("apps/web/release.json", "utf8"));
const page = await (await fetch(host + "/download")).text();
assert.ok(page.includes(release.hash) && release.hash.length === 64, "Download page must show the packaged checksum");
const response = await fetch(host + "/PrintPe-Setup.exe");
assert.equal(response.status, 200);
const digest = createHash("sha256");
let size = 0;
for await (const part of response.body) {size += part.length; digest.update(part)}
assert.equal(size, release.size);
assert.equal(digest.digest("hex").toUpperCase(), release.hash);
assert.equal(readFileSync("artifacts/SHA256SUMS.txt", "utf8").trim().split(" ")[0], release.hash);
console.log("Installer, release manifest, page checksum and downloaded bytes agree", size);
if(process.argv[2]){
 const pdf = await PDFDocument.load(readFileSync(process.argv[2]));
 assert.equal(pdf.getPageCount(),2);
 console.log("Verified two physical pages in the virtual print output");
}
