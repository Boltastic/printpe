import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { getAuth } from "firebase-admin/auth";
import { getApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { init, cleanup } from "../firebase/functions/core.mjs";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { writeFileSync, mkdirSync } from "node:fs";
mkdirSync(".tools", { recursive: true });
init(true);
const app = getApp("demo-printpe"),
  auth = getAuth(app),
  db = getFirestore(app);
const origin = "http://127.0.0.1:3000";
async function call(op, body = {}, token = "", expected = 200) {
  const r = await fetch(origin + "/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ op, ...body }),
  });
  const raw = await r.text();
  assert.equal(
    r.status,
    expected,
    op + " " + r.status + " " + raw.slice(0, 300),
  );
  return JSON.parse(raw);
}
async function user(owner = false, admin = false) {
  const email = randomUUID() + "@example.test",
    password = randomUUID();
  if (owner) {
    const u = await auth.createUser({ email, password, emailVerified: true });
    if (admin) await auth.setCustomUserClaims(u.uid, { admin: true });
  }
  const r = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:" +
      (owner ? "signInWithPassword" : "signUp") +
      "?key=demo-key",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        owner
          ? { email, password, returnSecureToken: true }
          : { returnSecureToken: true },
      ),
    },
  );
  const a = await r.json();
  assert.ok(a.idToken);
  return { ...a, email, password };
}
const a = await user(true),
  b = await user(true),
  client = await user(),
  other = await user(),
  admin = await user(true, true);
const seller = a.idToken,
  c = client.idToken;
const profile = {
  city: "Hyderabad",
  name: "PrintPe test shop",
  owner: "Test owner",
  address: "Test counter, Hyderabad",
};
const slug="sunoxerox-"+randomUUID().slice(0,8);
await call("invite",{},seller,403);
const {code:invite}=await call("invite",{},admin.idToken);
assert.equal((await call("available",{slug},seller)).available,true);
const {code}=await call("register",{...profile,slug,invite},seller);
await call("register",{...profile,slug:slug+"-b",invite},b.idToken,403);
assert.equal((await call("available",{slug},seller)).available,false);
const found=await call("search",{city:" HYDERABAD ",query:slug},c);
assert.equal(found[0].slug,slug);
assert.equal(found[0].owner,undefined);
assert.equal(found[0].online,false);
assert.deepEqual(await call("search",{city:"Delhi",query:slug},c),[]);
await call("heartbeat",{device:"Printer test",accepting:true,printerReady:false},seller);
assert.equal((await call("shop",{code})).reason,"Printer unavailable");
console.log("Invitation redemption, username availability, city search and printer availability passed");
await call("register",{...profile,slug:slug.toUpperCase()},b.idToken,409);
await call("register",{...profile,slug:"admin"},b.idToken,400);
assert.equal((await call("shop",{code:slug})).code,code);
await call("register", profile, b.idToken);
const secondary = await call("me", {}, b.idToken);
await call("shop", {code:secondary.slug, qr:secondary.code});
await call("rotate", {}, b.idToken);
await call("shop", {code:secondary.slug, qr:secondary.code}, "", 404);
await call("shop", {code:secondary.slug});
assert.equal((await call("shop", { code })).online, false);
await call("heartbeat", { device: "Test runner", accepting: true }, seller);
await call("admin", {}, seller, 403);
await call("admin", {}, admin.idToken);
const pdf = await PDFDocument.create();
for (let i = 0; i < 3; i++)
  pdf.addPage().drawText("Generated print test " + (i + 1));
const data = Buffer.from(await pdf.save());
writeFileSync(".tools/sample.pdf", data);
writeFileSync(
  ".tools/shop.json",
  JSON.stringify({ code, slug, seller, email: a.email, password: a.password }),
);
const options = {
  range: "all",
  copies: 2,
  ink: "bw",
  paper: "A4",
  sides: "long",
  fit: true,
  orientation: "auto",
  nup: 1,
  collate: true,
};
async function upload(bytes = data, mime = "application/pdf") {
  const { key, chunk } = await call(
    "begin",
    { code, size: bytes.length, mime },
    c,
  );
  for (let i = 0; i * chunk < bytes.length; i++)
    await call(
      "chunk",
      {
        key,
        index: i,
        data: bytes.subarray(i * chunk, (i + 1) * chunk).toString("base64"),
      },
      c,
    );
  return { key, name: "test file", options };
}
const request = {
  code,
  token: randomUUID(),
  version: 1,
  total: 1200,
  files: [await upload()],
};
await call("submit", { ...request, total: 1 }, c, 409);
const first = await call("submit", request, c);
assert.deepEqual(await call("submit", request, c), first);
console.log(
  "Registration, RBAC, PDF validation, price tampering and idempotency OK",
);
const [row] = await call("queue", {}, seller),
  id = row.id;
await call("track", { token: request.token }, other.idToken, 403);
await call("download", { id, index: 0, offset: 0 }, b.idToken, 403);
const res = await call("download", { id, index: 0, offset: 0 }, seller);
assert.ok(data.equals(Buffer.from(res.data, "base64")));
const action = (action, extra = {}, expected) =>
  call("action", { id, action, ...extra }, seller, expected);
await action("Printing", { printer: "Test" }, 409);
await action("Paid", { method: "Cash" });
const claims = await Promise.allSettled([
  action("Printing", { printer: "Test" }),
  action("Printing", { printer: "Test" }),
]);
assert.equal(claims.filter((x) => x.status === "fulfilled").length, 1);
const job = claims.find((x) => x.status === "fulfilled").value.job;
await action("Sent to printer", { job, spool: "Simulated only" });
await action("Ready for pickup");
await action("Completed");
assert.equal(
  (await call("track", { token: request.token }, c)).status,
  "Completed",
);
assert.equal(
  (await getStorage(app).bucket().file(row.docs[0].path).exists())[0],
  false,
);
console.log(
  "Isolation, download, payment, race, simulated spool transition and deletion OK",
);
const bad = await upload(Buffer.from("bad"));
await call("submit", { ...request, token: randomUUID(), files: [bad] }, c, 400);
const images = [];
for (const format of ["png", "jpeg", "webp"]) {
  const bytes = await sharp({
    create: { width: 100, height: 100, channels: 3, background: "blue" },
  })
    .toFormat(format)
    .toBuffer();
  images.push(await upload(bytes, "image/" + format));
}
const second = { ...request, token: randomUUID(), files: images, total: 1800 };
await call("submit", second, c);
await call("cancel", { token: second.token }, c);
assert.equal(
  (await call("track", { token: second.token }, c)).status,
  "Cancelled",
);
await call("heartbeat", { device: "Test runner", accepting: true }, seller);
for (const status of ["Rejected", "Expired"]) {
  const test = { ...request, token: randomUUID(), files: [await upload()] };
  await call("submit", test, c);
  const [current] = await call("queue", {}, seller);
  if (status === "Rejected") {
    await call("action", { id: current.id, action: status }, seller);
  } else {
    await db.doc("orders/" + current.id).update({ expires: Date.now() - 1 });
    await cleanup();
  }
  assert.equal((await call("track", { token: test.token }, c)).status, status);
  assert.equal((await getStorage(app).bucket().file(current.docs[0].path).exists())[0], false);
}
await call("moderate", { id: a.localId, suspended: true }, admin.idToken);
await call("queue", {}, seller, 403);
assert.equal((await call("shop", { code })).online, false);
await call("moderate", { id: a.localId, suspended: false }, admin.idToken);
const ticket = await call("support", { message: "Generated test" }, c);
await call("reply", { id: ticket.id, reply: "Resolved" }, admin.idToken);
assert.equal((await call("tickets", {}, c))[0].reply, "Resolved");
assert.equal((await call("tickets", {}, other.idToken)).length, 0);
console.log("Rejection, expiry, suspension, restoration and support isolation OK");
const denied = await fetch(
  "http://127.0.0.1:8080/v1/projects/demo-printpe/databases/(default)/documents/shops/" +
    a.localId,
  { headers: { Authorization: "Bearer " + c } },
);
assert.equal(denied.status, 403);
const blocked = await fetch(
  "http://127.0.0.1:9199/v0/b/demo-printpe.appspot.com/o?name=private%2Ftest",
  {
    method: "POST",
    headers: { Authorization: "Firebase " + c, "Content-Type": "text/plain" },
    body: "test",
  },
);
assert.ok([401, 403].includes(blocked.status), String(blocked.status));
console.log(
  "Bad signature, PNG, WebP, JPG, cancellation, cleanup and direct access rules OK",
);
process.exit(0);
