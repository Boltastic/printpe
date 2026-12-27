import { z } from "zod";

const key = z.string().regex(/^[a-zA-Z0-9]{20}$/);
const peer = z.string().uuid();
const sdp = z.string().min(30).max(24000).refine(s =>
  s.startsWith("v=0") && /^m=application .*webrtc-datachannel/m.test(s) &&
  !/^m=(?!application )/m.test(s));
const receipt = z.object({
  key, count: z.number().int().min(1).max(500),
  size: z.number().int().positive().max(100 * 1048576),
  hash: z.string().regex(/^[a-f0-9]{64}$/)
});

// Only SDP and verified metadata are exchanged here. Bytes stay on the data channel.
export async function signal(db, user, b, check, now) {
  const uid = user.uid;
  const uploads = db.collection("uploads");
  const owner = !["offer","answerStatus"].includes(b.op);
  if (owner) check(user.email_verified && user.firebase.sign_in_provider === "password");
  const shopId = owner ? uid : z.string().regex(/^[\w-]{5,128}$/).parse(b.shop);
  const shopRef = db.doc("shops/" + shopId);
  const shop = (await shopRef.get()).data();
  check(shop?.receiver && !shop.suspended && shop.accepting && shop.heartbeat > now - 90000,
    "The shop is offline. Ask the counter to reopen PrintPe.", 409);
  if (owner) check(shop.receiver === peer.parse(b.receiver),"Another counter is receiving orders.",409);
  const offers = shopRef.collection("offers");
  if (b.op === "inbox") {
    const rows = await offers.orderBy("expires").limit(20).get();
    const active = [];
    for (const row of rows.docs) {
      const d = row.data();
      if (d.expires <= now || d.receiver !== shop.receiver) await row.ref.delete();
      else if (!d.answer) active.push({key:row.id, offer:d.offer, files:d.files});
    }
    return active;
  }
  const ref = offers.doc(key.parse(b.key));
  return db.runTransaction(async t => {
    const entry = (await t.get(ref)).data();
    if (b.op === "offer") {
      const keys = z.array(key).min(1).max(10).parse(b.keys);
      check(!entry && keys[0] === b.key && new Set(keys).size === keys.length);
      const files = [];
      for (const k of keys) {
        const r = (await t.get(uploads.doc(k))).data();
        check(r && r.shop === shopId && r.uid === uid && r.receiver === shop.receiver &&
          !r.session && !r.used && r.expires > now);
        files.push({key:k,size:r.size,mime:r.mime});
      }
      check(files.reduce((n,f)=>n+f.size,0)<=100*1048576,"Maximum 100 MB per order.",400);
      for (const k of keys) t.update(uploads.doc(k),{session:b.key});
      t.create(ref,{uid, files, receiver:shop.receiver, offer:sdp.parse(b.offer),expires:now+180000});
      return {ok:true};
    }
    check(entry && entry.receiver === shop.receiver && entry.expires > now,
      "Transfer expired. Retry the order.",409);
    if (b.op === "answerStatus") {
      check(entry.uid === uid);
      return {answer:entry.answer || null};
    }
    if (b.op === "answer") {
      check(!entry.answer);
      t.update(ref,{answer:sdp.parse(b.answer),offer:""});
      return {ok:true};
    }
    const docs = z.array(receipt).length(entry.files.length).parse(b.docs);
    check(entry.answer);
    for (const [i,d] of docs.entries()) {
      const f = entry.files[i], pdf = f.mime === "application/pdf";
      check(f.key === d.key && (pdf ? d.size === f.size : d.count === 1));
      t.update(uploads.doc(d.key),{receipt:{...d,kind:pdf?"pdf":"image"}});
    }
    t.delete(ref);
    return {ok:true};
  });
}
