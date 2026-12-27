"use client";
import { useState } from "react";
import { api, session } from "../web/client";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { Brand } from "../web/app/brand";
export default function Dashboard() {
  const [data, set] = useState<any>(),
    [invite, setInvite]=useState(""),
    [error, fail] = useState("");
  async function refresh() {
    set(await api("admin", {}, true));
  }
  async function run(fn: () => Promise<void>) {
    try {
      fail("");
      await fn();
      await refresh();
    } catch (e: any) {
      fail(e.message);
    }
  }
  return (
    <main className={data ? "page console" : "page console login"}>
      <Brand />
      <h1>{data ? "Shop management" : "Administrator sign in"}</h1>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!data ? (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run(async () => {
              await signInWithEmailAndPassword(
                session(true),
                String(f.get("email")),
                String(f.get("password")),
              );
            });
          }}
        >
          <label>
            Administrator email
            <input type="email" name="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" required />
          </label>
          <button>Sign in</button>
        </form>
      ) : (
        <>
          <div className="row">
            <button onClick={() => run(async () => {})}>Refresh</button>
            <button
              className="outline"
              onClick={async () => {
                await signOut(session(true));
                set(undefined);
              }}
            >
              Sign out
            </button>
          </div>
          <section className="panel">
            <h2>Beta invitations</h2>
            <button onClick={()=>run(async()=>setInvite((await api("invite",{},true)).code))}>Create invitation</button>
            {invite && <p>Single use · valid for 7 days <code>{invite}</code></p>}
            <form onSubmit={e=>{e.preventDefault();const code=String(new FormData(e.currentTarget).get("code"));run(async()=>{await api("revokeInvite",{invite:code.trim()},true);setInvite("")})}}>
              <label>Revoke unused invitation<input key={invite} name="code" defaultValue={invite} required/></label>
              <button className="outline">Revoke</button>
            </form>
          </section>
          <p>Most recent 100 records per category</p>
          <div className="stats">
            {[
              ["Registered shops", data.shops.length],
              ["Online", data.shops.filter((s: any) => s.online).length],
              ["Orders", data.orders.length],
              [
                "Failed",
                data.orders.filter((o: any) => o.status === "Failed").length,
              ],
              ["Devices", data.shops.filter((s: any) => s.device).length],
              ["Suspended", data.shops.filter((s: any) => s.suspended).length],
              ["Support requests", data.tickets.length],
              [
                "Open tickets",
                data.tickets.filter((t: any) => !t.reply).length,
              ],
            ].map(([label, n]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <section className="panel">
            <h2>
              {data.shops.length} shops ·{" "}
              {data.shops.filter((s: any) => s.online).length} online
            </h2>
            <p>
              {data.orders.length} orders ·{" "}
              {data.orders.filter((o: any) => o.status === "Failed").length}{" "}
              failed ·{" "}
              {(
                data.orders.reduce((a: number, o: any) => a + o.bytes, 0) /
                1048576
              ).toFixed(1)}{" "}
              MB in active uploads
            </p>
            {data.shops.map((s: any) => (
              <div key={s.id} className="row merchant">
                <p>
                  <b>{s.name}</b> ·{" "}
                  <span className={s.online ? "tag good" : "tag"}>
                    {s.online ? "Online" : "Offline"}
                  </span>
                  <br />
                  {s.code} · {s.device} · {s.printer || "No printer reported"} · {s.appVersion || "Version unknown"}
                </p>
                <button
                  className="outline"
                  onClick={() =>
                    run(async () => {
                      if (confirm("Change access for " + s.name + "?"))
                        await api(
                          "moderate",
                          { id: s.id, suspended: !s.suspended },
                          true,
                        );
                    })
                  }
                >
                  {s.suspended ? "Restore" : "Suspend"}
                </button>
              </div>
            ))}
          </section>
          <section className="panel">
            <h2>Support</h2>
            {data.tickets.length === 0 && "No requests yet."}
            {data.tickets.map((t: any) => (
              <form
                key={t.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  run(() =>
                    api("reply", { id: t.id, reply: f.get("reply") }, true),
                  );
                }}
              >
                <label>
                  {t.message}
                  <input
                    name="reply"
                    required
                    maxLength={250}
                    defaultValue={t.reply}
                  />
                </label>
                <button>Save reply</button>
              </form>
            ))}
          </section>
          <section className="panel">
            <h2>Audit log</h2>
            {data.logs.length === 0 && "No administrative changes."}
            {data.logs.map((l: any) => (
              <p key={l.id}>
                {new Date(l.created).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                })}{" "}
                · {l.op} · {l.target} · {l.uid}
              </p>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
