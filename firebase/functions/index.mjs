import { onSchedule } from "firebase-functions/v2/scheduler";
import { onRequest } from "firebase-functions/v2/https";
import { dispatch, cleanup, init } from "./core.mjs";
init(false);
export const api = onRequest(
  {
    region: "asia-south1",
    memory: "1GiB",
    maxInstances: 3,
    timeoutSeconds: 120,
  },
  async (req, res) => {
    if (req.method !== "POST") return res.sendStatus(405);
    const { status, body } = await dispatch(
      req.body,
      req.headers.authorization,
    );
    res.set("Cache-Control", "private, no-store").status(status).json(body);
  },
);
export const expireDocuments = onSchedule(
  { schedule: "every 30 minutes", region: "asia-south1", maxInstances: 1 },
  cleanup,
);
