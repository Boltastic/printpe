import { signal } from "./direct.mjs";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import {
  defaults,
  quote,
  totalFor,
  ratesSchema,
  settingsSchema,
} from "./pricing.mjs";

let db, bucket, auth, dev;
export function init(local) {
  if (db) return;
  dev = local;
  if (local) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
    process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
    process.env.FIREBASE_STORAGE_EMULATOR_HOST = "127.0.0.1:9199";
  }
  const projectId = local ? "demo-printpe" : "printpe1529";
  const app =
    getApps().find((a) => a.name === projectId) ||
    initializeApp(
      {
        projectId,
        ...(!local && process.env.FIREBASE_SERVICE_ACCOUNT_JSON ? {credential:cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON))}:{}),
        storageBucket: local
          ? "demo-printpe.appspot.com"
          : "printpe1529.firebasestorage.app",
      },
      projectId,
    );
  db = getFirestore(app);
  if (local) bucket = getStorage(app).bucket();
  auth = getAuth(app);
}
const id = z.string().regex(/^[a-zA-Z0-9_-]{5,90}$/),
  name = z.string().trim().min(1).max(120),
  sha = (b) => createHash("sha256").update(b).digest("hex");
const day = 86400000,
  chunk = 2 * 1024 * 1024;
const terminal = ["Completed", "Rejected", "Cancelled", "Expired"];
function check(ok, message = "Access denied", status = 403) {
  if (!ok) throw Object.assign(Error(message), { status });
}
const text = (s) => z.string().trim().max(250).parse(s);
const get = async (path) => (await db.doc(path).get()).data();
function directory(value) {return value.trim().normalize("NFKC").toLowerCase().replace(/\s+/g," ")}
function publicShop(s) {
  check(s, "Shop link not found", 404);
  const connected = s.heartbeat > Date.now()-90000 && !!(dev || s.receiver);
  const ready = s.printerReady ?? dev;
  const reason = s.suspended ? "Shop suspended" : !connected ? "Shop computer disconnected" :
    !s.accepting ? "Orders paused by the shop" : !ready ? "Printer unavailable" : "";
  return {
    connected, printerReady:connected && ready, accepting:!!s.accepting, suspended:!!s.suspended,
    reason, city:s.city || "", hours:s.hours || "",
    name: s.name,
    address: s.address,
    code: s.code,
    slug: s.slug || null,
    rates: s.rates,
    version: s.version,
    direct: !!s.receiver,
    online: !reason,
  };
}
const reserved = new Set("admin api shop support contact status features pricing faq download privacy terms how-it-works release-notes login register printpe settings dashboard uploads account www help help-centre assets".split(" "));
function username(value){
 const slug=z.string().trim().toLowerCase().parse(value);
 check(/^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/.test(slug)&&!reserved.has(slug)&&!/^pp[a-f0-9]{10}$/.test(slug),"Choose 3–32 letters or numbers, with optional internal hyphens. This address may be reserved.",400);
 return slug;
}
async function locate(code) {
  if(typeof code==="string"&&!/^PP[A-F0-9]{10}$/.test(code)){
    const slug=username(code), link=await get("usernames/"+slug);
    check(link,"Shop link not found",404);
    const s=await get("shops/"+link.shop);
    check(s?.slug===slug,"Shop link not found",404);
    return s;
  }
  const link = await get("codes/" + id.parse(code));
  check(link, "Shop link not found", 404);
  const s = await get("shops/" + link.shop);
  check(s?.code === code, "This QR code has been replaced.", 404);
  return s;
}
async function inspect(buffer, mime) {
  try {
    if (
      mime === "application/pdf" &&
      buffer.subarray(0, 5).toString() === "%PDF-" &&
      buffer.subarray(-2048).includes("%%EOF")
    ) {
      const pdf = await PDFDocument.load(buffer, {
        throwOnInvalidObject: true,
        updateMetadata: false,
      });
      if (pdf.getPageCount() > 0 && pdf.getPageCount() <= 500)
        return { count: pdf.getPageCount(), bytes: buffer, kind: "pdf" };
    } else {
      const image = sharp(buffer, {
        limitInputPixels: 36000000,
        failOn: "warning",
      });
      const m = await image.metadata();
      if (
        ["png", "jpeg", "webp"].includes(m.format) &&
        mime === "image/" + m.format &&
        (!m.pages || m.pages === 1)
      )
        return {
          count: 1,
          bytes: await image
            .rotate()
            .flatten({ background: "#ffffff" })
            .jpeg({ quality: 95 })
            .toBuffer(),
          kind: "image",
        };
    }
  } catch {}
  check(
    false,
    "Invalid, encrypted or unsupported file. Use a PDF up to 500 pages or a JPG, PNG or WebP image.",
    400,
  );
}
async function purge(ref) {
  const item = (await ref.get()).data();
  if (!item || item.purged) return;
  if (dev && !item.docs.some(d=>d.localKey)) await bucket.deleteFiles({ prefix: "private/" + ref.id + "/" });
  await ref.update({
    purged: true,
    expires: FieldValue.delete(),
    customer: "",
    docs: item.docs.map((d) => ({ ...d, name: "Deleted document" })),
  });
}
export async function cleanup() {
  const now = Date.now();
  for (const c of ["orders", "uploads"]) {
    const batch = await db
      .collection(c)
      .where("expires", "<=", now)
      .limit(100)
      .get();
    for (const row of batch.docs) {
      if (c === "orders") {
        await db.runTransaction(async (t) => {
          const d = (await t.get(row.ref)).data();
          if (d && d.expires <= now && !terminal.includes(d.status))
            t.update(row.ref, { status: "Expired", updated: now });
        });
        await purge(row.ref);
      } else {
        if (dev && !row.data().receiver) await bucket.deleteFiles({ prefix: "staging/" + row.id + "/" });
        await row.ref.delete();
      }
    }
  }
}
async function limited(uid, op) {
  const ref = db.doc("limits/" + uid);
  await db.runTransaction(async (t) => {
    const last = (await t.get(ref)).data(),
      now = Date.now();
    const n =
      last && last.reset > now
        ? last
        : { reset: now + 60000, requests: 0, uploads: 0 };
    check(
      ++n.requests <= 180 && (op !== "begin" || ++n.uploads <= 15),
      "Too many requests. Try again in a minute.",
      429,
    );
    t.set(ref, n);
  });
}
function summary(o) {
  return {
    pickup: o.pickup,
    total: o.total,
    status: o.status,
    paid: !!o.payment,
    updated: o.updated,
  };
}
const profile = z.object({
  name,
  address: name,
  owner: name,
  city:name.optional(),
  hours:z.string().trim().max(80).optional(),
  phone: z.string().max(20).optional(),
});
async function handle(b, header) {
  const op = name.parse(b?.op),
    now = Date.now();
  if (op === "health") {
    await db.doc("system/health").get();
    return { mode: dev ? "Local emulators" : "Firebase", version: "0.1.0" };
  }
  if (op === "shop") {const shop=await locate(b.code);check(b.qr==null||b.qr===shop.code,"This QR poster has expired.",404);return publicShop(shop);}
  if (op === "release")
    return (await get("system/release")) || { version: "0.1.0" };
  let u;
  try {
    u = await auth.verifyIdToken(header.replace(/^Bearer /, ""), true);
  } catch {
    check(false, "Please sign in again.", 401);
  }
  const uid = u.uid;
  await limited(uid, op);
  if(op==="search"){
    const city=directory(name.parse(b.city)), q=directory(text(b.query||""));
    const rows=await db.collection("shops").where("cityKey","==",city).limit(100).get();
    return rows.docs.map(r=>r.data()).filter(s=>!s.suspended && s.slug &&
      (!q || directory(s.name).includes(q) || s.slug.includes(q))).map(s=>({
        name:s.name,slug:s.slug,address:s.address,city:s.city,online:publicShop(s).online
      })).sort((a,b)=>Number(b.online)-Number(a.online)||a.name.localeCompare(b.name)).slice(0,30);
  }
  if(op==="available")return {available:!(await get("usernames/"+username(b.slug)))};
  if(op==="invite" || op==="revokeInvite"){
    check(u.admin===true && u.email_verified);
    const code=op==="invite"?randomBytes(12).toString("hex"):z.string().regex(/^[a-f0-9]{24}$/).parse(b.invite);
    const ref=db.doc("invitations/"+sha(code));
    if(op==="invite")await ref.create({created:now,by:uid,expires:now+7*day});
    else await ref.delete();
    return {code};
  }
  if (op === "support") {
    const ref = await db
      .collection("support")
      .add({ uid, message: name.parse(b.message), reply: "", created: now });
    return { id: ref.id };
  }
  if (op === "tickets")
    return (
      await db.collection("support").where("uid", "==", uid).limit(30).get()
    ).docs.map((d) => d.data());
  if (op === "admin" || op === "moderate" || op === "reply") {
    check(u.admin === true && u.email_verified);
    if (op === "admin") {
      const read = async (c) =>
        (
          await db.collection(c).orderBy("created", "desc").limit(100).get()
        ).docs.map((d) => ({ id: d.id, ...d.data() }));
      const [shops, orders, tickets, logs] = await Promise.all(
        ["shops", "orders", "support", "audit"].map(read),
      );
      return {
        shops: shops.map((s) => ({
          ...publicShop(s),
          id: s.id,
          suspended: s.suspended || false,
          device: s.device || "", appVersion:s.appVersion || "", printer:s.printer || "",
        })),
        orders: orders.map((o) => ({
          ...summary(o),
          bytes: o.purged ? 0 : o.bytes,
        })),
        tickets,
        logs,
      };
    }
    const target = id.parse(b.id),
      batch = db.batch();
    if (op === "moderate")
      batch.update(db.doc("shops/" + target), {
        suspended: z.boolean().parse(b.suspended),
      });
    else batch.update(db.doc("support/" + target), { reply: text(b.reply) });
    batch.create(db.collection("audit").doc(), {
      target,
      op,
      uid,
      created: now,
      suspended: b.suspended ?? null,
    });
    await batch.commit();
    return { ok: true };
  }
  if (["inbox","offer","answer","answerStatus","received"].includes(op))
    return signal(db,u,b,check,now);
  if (op === "begin") {
    const s = await locate(b.code);
    check(publicShop(s).online, "Shop is offline.", 409);
    const size = z
      .number()
      .int()
      .positive()
      .max(s.rates.maxMB * 1048576)
      .parse(b.size);
    const mime = z
      .enum(["application/pdf", "image/png", "image/jpeg", "image/webp"])
      .parse(b.mime);
    const ref = db.collection("uploads").doc();
    await db.runTransaction(async (t) => {
      const limit = db.doc("allowances/" + s.id);
      const previous = (await t.get(limit)).data();
      const usage =
        previous && previous.until > now
          ? previous
          : { until: now + day, bytes: 0 };
      usage.bytes += size;
      check(
        usage.bytes <= 1024 * 1024 * 1024,
        "This shop has reached its daily upload allowance.",
        429,
      );
      t.set(limit, usage);
      t.create(ref, { uid, shop: s.id, size, mime, receiver:s.receiver || null, expires: now + (s.receiver ? 900000 : day) });
    });
    return { key: ref.id, chunk, shop:s.id, direct:!!s.receiver };
  }
  if (op === "chunk") {
    const key = id.parse(b.key),
      a = await get("uploads/" + key);
    check(dev && a && !a.receiver && a.uid === uid && a.expires > now && !a.used);
    const index = z
      .number()
      .int()
      .min(0)
      .max(Math.ceil(a.size / chunk) - 1)
      .parse(b.index);
    const data = Buffer.from(z.string().max(2800000).parse(b.data), "base64");
    check(
      data.length === Math.min(chunk, a.size - index * chunk),
      "Incomplete upload",
      400,
    );
    await bucket
      .file("staging/" + key + "/" + index)
      .save(data, { resumable: false });
    return { index };
  }
  if (op === "submit") {
    const s = await locate(b.code),
      token = z.string().uuid().parse(b.token),
      oid = sha(uid + token),
      ref = db.doc("orders/" + oid);
    const existing = (await ref.get()).data();
    if (existing) return summary(existing);
    check(publicShop(s).online, "Shop is offline.", 409);
    const files = z
      .array(z.object({ name, key: id, options: settingsSchema }))
      .min(1)
      .max(10)
      .parse(b.files);
    check(
      new Set(files.map((f) => f.key)).size === files.length,
      "Duplicate file",
      400,
    );
    const docs = [],
      attempt = randomUUID();
    let bytes = 0;
    try {
      for (const f of files) {
        const a = await get("uploads/" + f.key);
        check(
          a &&
            a.uid === uid &&
            a.shop === s.id &&
            !a.used &&
            a.expires > now &&
            a.size <= s.rates.maxMB * 1048576,
        );
        bytes += a.size;
        check(bytes <= 100 * 1048576, "Maximum 100 MB per order.", 400);
        if (s.receiver) {
          check(a.receiver === s.receiver && a.receipt, "Waiting for the shop to confirm receipt. Retry the transfer.",409);
          const {count,kind,hash,size} = a.receipt;
          docs.push({...quote(count,f.options,s.rates),name:f.name,options:f.options,
            count,kind,hash,size,localKey:f.key});
          continue;
        }
        check(dev && !a.receiver);
        const parts = [];
        for (let i = 0; i < Math.ceil(a.size / chunk); i++)
          parts.push(
            (await bucket.file("staging/" + f.key + "/" + i).download())[0],
          );
        const doc = await inspect(Buffer.concat(parts), a.mime);
        const line = quote(doc.count, f.options, s.rates);
        const path = "private/" + oid + "/" + attempt + "/" + docs.length;
        await bucket.file(path).save(doc.bytes, { resumable: false });
        docs.push({
          ...line,
          name: f.name,
          options: f.options,
          count: doc.count,
          kind: doc.kind,
          path,
          hash: sha(doc.bytes),
          size: doc.bytes.length,
        });
      }
      const total = totalFor(docs, s.rates);
      check(
        total === b.total && s.version === b.version,
        "Rates changed. Refresh and review your quote.",
        409,
      );
      const order = await db.runTransaction(async (t) => {
        const old = (await t.get(ref)).data();
        if (old) return old;
        const shopRef = db.doc("shops/" + s.id),
          shop = (await t.get(shopRef)).data();
        check(
          publicShop(shop).online &&
            shop.version === s.version &&
            shop.receiver === s.receiver && shop.code === s.code && shop.slug === s.slug,
          "Shop availability or pricing changed.",
          409,
        );
        const refs = files.map((f) => db.doc("uploads/" + f.key));
        for (const r of refs)
          check((await t.get(r)).data()?.expires > now, "Upload already used.", 409);
        const seq = shop.seq + 1;
        const row = {
          id: oid,
          shop: s.id,
          uid,
          pickup: "PP-" + String(seq).padStart(3, "0"),
          customer: text(b.customer || ""),
          created: now,
          updated: now,
          expires: now + 30*60000,
          total,
          bytes,
          docs,
          status: "Pending approval",
          payment: "",
          version: s.version,
          attempt,
        };
        t.update(shopRef, { seq });
        t.create(ref, row);
        for (const r of refs) t.delete(r);
        return row;
      });
      if (s.receiver) return summary(order);
      if (order.attempt !== attempt)
        await bucket.deleteFiles({
          prefix: "private/" + oid + "/" + attempt + "/",
        });
      else
        await Promise.allSettled(
          files.map(async (f) => {
            await bucket.deleteFiles({ prefix: "staging/" + f.key + "/" });
            await db.doc("uploads/" + f.key).delete();
          }),
        );
      return summary(order);
    } catch (e) {
      const saved = await ref.get();
      if (dev && !s.receiver && saved.data()?.attempt !== attempt)
        await bucket.deleteFiles({
          prefix: "private/" + oid + "/" + attempt + "/",
        });
      throw e;
    }
  }
  if (op === "track" || op === "cancel") {
    const ref = db.doc("orders/" + sha(uid + z.string().uuid().parse(b.token)));
    const o = await db.runTransaction(async (t) => {
      const row = (await t.get(ref)).data();
      check(row && row.uid === uid);
      if(!terminal.includes(row.status) && row.expires<=now){
        row.status="Expired";row.updated=now;t.set(ref,row);return row;
      }
      if (op === "cancel") {
        check(
          row.status === "Pending approval" && !row.payment,
          "Order already accepted. Contact the counter.",
          409,
        );
        row.status = "Cancelled";
        row.expires = now;
        t.set(ref, row);
      }
      return row;
    });
    if (op === "cancel" || o.status==="Expired") await purge(ref);
    return summary(o);
  }
  check(
    u.email_verified && u.firebase.sign_in_provider === "password",
    "Verify your business email first.",
  );
  const shopRef = db.doc("shops/" + uid);
  if (op === "register" || op === "rotate") {
    const code = "PP" + randomBytes(5).toString("hex").toUpperCase();
    const slug=op==="register"?username(b.slug??code.toLowerCase()+"-shop"):null;
    await db.runTransaction(async (t) => {
      const prev = (await t.get(shopRef)).data();
      if (op === "register") {
        check(!prev, "Shop already registered.", 409);
        const alias=db.doc("usernames/"+slug);
        const invite=(!dev || b.invite)?db.doc("invitations/"+sha(text(b.invite||"").toLowerCase())):null;
        if(invite)check((await t.get(invite)).data()?.expires>now,"Enter a valid unused beta invitation.",403);
        if(!dev)name.parse(b.city);
        check(!(await t.get(alias)).exists,"Website username is taken.",409);
        if(invite)t.delete(invite);
        t.create(alias,{shop:uid});
        t.create(shopRef, {
          slug,
          ...profile.parse(b), cityKey:directory(b.city||""),
          id: uid,
          created: now,
          code,
          seq: 0,
          accepting: false,
          version: 1,
          rates: defaults,
          heartbeat: 0,
        });
      } else {
        check(prev && !prev.suspended);
        t.delete(db.doc("codes/" + prev.code));
        t.update(shopRef, { code });
      }
      t.create(db.doc("codes/" + code), { shop: uid });
    });
    return { code,slug };
  }
  const s = (await shopRef.get()).data();
  if (op === "me" && !s) return { registered: false };
  check(s && !s.suspended, "Shop unavailable");
  if (op === "me") return { ...s, registered: true };
  if(op==="username"){
    const slug=username(b.slug);
    await db.runTransaction(async t=>{
      const alias=db.doc("usernames/"+slug);
      const current=(await t.get(shopRef)).data();
      check(current&&!current.suspended&&!current.slug,"Website username already set.",409);
      check(!(await t.get(alias)).exists,"Website username is taken.",409);
      t.create(alias,{shop:uid});t.update(shopRef,{slug});
    });
    return {slug};
  }
  if (op === "settings") {
    await shopRef.update({
      ...profile.parse(b),cityKey:directory(b.city??s.city??""),
      rates: ratesSchema.parse(b.rates),
      version: FieldValue.increment(1),
    });
    return { ok: true };
  }
  if (op === "heartbeat") {
    const changes = { heartbeat: now, device: name.parse(b.device) };
    changes.printerReady=b.printerReady==null?dev:z.boolean().parse(b.printerReady);
    changes.printer=text(b.printer||"");
    changes.appVersion=text(b.appVersion||"");
    changes.receiver = b.receiver ? z.string().uuid().parse(b.receiver) : null;
    check(dev || changes.receiver || b.accepting === false,"Update PrintPe to receive direct transfers.",409);
    if (typeof b.accepting === "boolean") changes.accepting = b.accepting;
    await db.runTransaction(async t=>{
      const live=(await t.get(shopRef)).data();
      check(live&&!live.suspended);
      if(live.receiver && live.receiver!==changes.receiver && live.heartbeat>now-90000)
        check(b.takeover===true,"Another computer is active. Confirm switching computers.",409);
      t.update(shopRef,changes);
    });
    return { accepting: changes.accepting ?? s.accepting };
  }
  if (op === "queue") {
    const rows = await db
      .collection("orders")
      .where("shop", "==", uid)
      .orderBy("created", "desc")
      .limit(200)
      .get();
    const result=[];
    for(const r of rows.docs){
      let row=r.data();
      if(row.expires<=now && !row.purged){
        row=await db.runTransaction(async t=>{
          const live=(await t.get(r.ref)).data();
          if(live.expires<=now&&!terminal.includes(live.status)){
            live.status="Expired"; live.updated=now; t.set(r.ref,live);
          }
          return live;
        });
        if(terminal.includes(row.status))await purge(r.ref);
      }
      result.push(row);
    }
    return result;
  }
  const ref = db.doc("orders/" + id.parse(b.id));
  if (op === "download" || op === "localAccess") {
    const o = (await ref.get()).data();
    check(
      o && o.shop === uid && !terminal.includes(o.status) && o.expires > now,
    );
    const doc =
      o.docs[
        z
          .number()
          .int()
          .min(0)
          .max(o.docs.length - 1)
          .parse(b.index)
      ];
    if (op === "localAccess") {check(doc.localKey);return {key:doc.localKey};}
    check(dev && !doc.localKey);
    const start = z
      .number()
      .int()
      .min(0)
      .max(doc.size - 1)
      .parse(b.offset);
    const [data] = await bucket
      .file(doc.path)
      .download({ start, end: Math.min(doc.size, start + chunk) - 1 });
    return { data: data.toString("base64") };
  }
  check(op === "action", "Unknown operation", 400);
  const result = await db.runTransaction(async (t) => {
    const o = (await t.get(ref)).data();
    check(
      o && o.shop === uid && !terminal.includes(o.status) && o.expires > now,
      "Order unavailable.",
      409,
    );
    const next = b.action;
    const allowed = {
      "Pending approval": ["Paid", "Printing", "Rejected", "Cancelled"],
      Printing: ["Sent to printer", "Failed"],
      Failed: ["Printing", "Cancelled", "Sent to printer"],
      "Sent to printer": ["Ready for pickup"],
      "Ready for pickup": ["Completed"],
    };
    check(
      allowed[o.status]?.includes(next),
      "Order changed. Refresh the queue.",
      409,
    );
    if (next === "Paid") {
      check(!o.payment);
      o.paidAt=now; o.expires=now+day; o.paidBy=uid;
      o.payment = z.enum(["Cash", "UPI", "Other"]).parse(b.method);
    } else {
      if (next === "Printing") {
        check(o.payment, "Collect payment first.", 409);
        o.printer = name.parse(b.printer);
        o.job = randomUUID();
      }
      if (o.status === "Printing")
        check(o.job === b.job, "Another device owns this print job.", 409);
      if (next === "Sent to printer")
        o.spool = text(b.spool || "Manual reconciliation");
      o.status = next;
    }
    o.updated = now;
    if (terminal.includes(o.status)) o.expires = now;
    t.set(ref, o);
    t.create(ref.collection("events").doc(), {
      action: next,
      created: now,
      uid,
    });
    return o;
  });
  if (terminal.includes(result.status)) await purge(ref);
  return summary(result).status === "Printing"
    ? { job: result.job }
    : summary(result);
}
export async function dispatch(body, header = "") {
  try {
    return { status: 200, body: await handle(body, header) };
  } catch (e) {
    if (e instanceof z.ZodError)
      return {
        status: 400,
        body: { error: "Check the submitted fields and try again." },
      };
    if (e.status) return { status: e.status, body: { error: e.message } };
    if (
      e.message?.startsWith("Check the page") ||
      e.message?.startsWith("The shop does")
    )
      return { status: 400, body: { error: e.message } };
    if (!dev && body?.op === "health") {
      const credentials = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}");
      const detail = String(e.details || e.message || "");
      const reason = /disabled|has not been used/i.test(detail) ? "api-disabled"
        : /database.*does not exist/i.test(detail) ? "missing-database"
        : /insufficient permissions|permission denied/i.test(detail) ? "iam-denied" : "other";
      console.error("Firestore check", e.code, reason,
        credentials.project_id === "printpe1529" ? "expected-project" : "check-project",
        credentials.client_email === "printpe-server@printpe1529.iam.gserviceaccount.com" ? "expected-account" : "check-account");
    } else console.error("Operation failed:", body?.op, e.code || e.name);
    return {
      status: 500,
      body: { error: "Service unavailable. Please retry." },
    };
  }
}
