"use client";
import { getApps, initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator, signInAnonymously } from "firebase/auth";
import { config, local } from "./config";
export function session(admin = false) {
  const key = admin ? "admin" : "customer";
  const app =
    getApps().find((a) => a.name === key) ?? initializeApp(config, key);
  const auth = getAuth(app);
  if (local && !auth.emulatorConfig)
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
  return auth;
}
export async function api(
  op: string,
  data: Record<string, unknown> = {},
  admin = false,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (!["health", "shop", "release"].includes(op)) {
    const auth = session(admin);
    await auth.authStateReady();
    if (!auth.currentUser && !admin) await signInAnonymously(auth);
    if (!auth.currentUser) throw Error("Sign in to continue.");
    headers.Authorization = "Bearer " + (await auth.currentUser.getIdToken());
  }
  const r = await fetch("/api", {
    method: "POST",
    headers,
    body: JSON.stringify({ op, ...data }),
  });
  const result = await r
    .json()
    .catch(() => ({ error: "Server unavailable. Please try again." }));
  if (!r.ok) throw Error(result.error);
  return result;
}
