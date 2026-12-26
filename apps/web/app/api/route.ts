import { init, dispatch } from "../../../../firebase/functions/core.mjs";
import { local } from "../../config";
export const runtime = "nodejs";
export const maxDuration = 120;
export async function POST(req: Request) {
  if(!local && !process.env.FIREBASE_SERVICE_ACCOUNT_JSON && !process.env.GOOGLE_APPLICATION_CREDENTIALS)
    return Response.json({error:"Shop service is awaiting Firebase activation. Please try again later."},{status:503});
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
