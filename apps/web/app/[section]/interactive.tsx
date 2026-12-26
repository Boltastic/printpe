"use client";
import { useState, useEffect } from "react";
import { api } from "../../client";
export function Status() {
  const [message, set] = useState("Checking the order service…");
  useEffect(() => {
    api("health")
      .then((r) =>
        set(r.mode + " · Order API and database reachable · v" + r.version),
      )
      .catch(() => set("The order service could not be reached."));
  }, []);
  return <p role="status">{message}</p>;
}
export function Support() {
  const [tickets, set] = useState<any[]>([]),
    [error, fail] = useState("");
  async function refresh() {
    try {
      set(await api("tickets"));
      fail("");
    } catch (e: any) {
      fail(e.message);
    }
  }
  return (
    <>
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          try {
            await api("support", {
              message: new FormData(form).get("message"),
            });
            form.reset();
            await refresh();
          } catch (e: any) {
            fail(e.message);
          }
        }}
      >
        <label>
          Message
          <textarea name="message" required maxLength={120} />
        </label>
        <div className="flex">
          <button>Send request</button>
          <button type="button" className="outline" onClick={refresh}>
            Check replies
          </button>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      {tickets.map((t) => (
        <div className="panel" key={t.created}>
          <b>{t.message}</b>
          <p>{t.reply || "Waiting for a reply"}</p>
        </div>
      ))}
    </>
  );
}
