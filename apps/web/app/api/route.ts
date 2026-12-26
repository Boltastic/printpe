import { init, dispatch } from "../../../../firebase/functions/core.mjs";
import { local } from "../../config";
export const runtime = "nodejs";
export const maxDuration = 120;
export async function POST(req: Request) {
  init(local);
  const { body, status } = await dispatch(
    await req.json().catch(() => null),
    req.headers.get("authorization") || "",
  );
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
