import { timingSafeEqual } from "node:crypto";

const headers = { "Cache-Control": "no-store" };

function error(detail: string, status: number) {
  return Response.json({ detail }, { status, headers });
}

async function forward(request: Request, job?: string) {
  const base = process.env.EKG_RELAY_URL;
  const token = process.env.EKG_RELAY_TOKEN;
  const password = process.env.EKG_UPLOAD_PASSWORD;
  if (!base || !token || !password) return error("Die Pi-Verbindung ist nicht eingerichtet.", 503);

  const expected = Buffer.from(password);
  const received = Buffer.from(request.headers.get("x-ekg-upload-password") ?? "");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return error("Der Zugangscode ist ungültig.", 401);
  }
  if (job !== undefined && !/^[a-f0-9]{32}$/.test(job)) {
    return error("Ungültiger Auftrag.", 400);
  }

  let body: ArrayBuffer | undefined;
  const type = request.headers.get("content-type") ?? "";
  if (request.method === "POST") {
    if (!["image/png", "image/jpeg"].includes(type)) return error("Bitte PNG oder JPEG wählen.", 415);
    body = await request.arrayBuffer();
    if (body.byteLength > 4_000_000) return error("Das Bild darf höchstens 4 MB groß sein.", 413);
  }
  try {
    const upstream = await fetch(`${base.replace(/\/+$/, "")}/jobs${job ? `/${job}` : ""}`, {
      method: request.method,
      headers: { "x-ekg-relay-token": token, ...(body ? { "Content-Type": type } : {}) },
      body,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(14_000),
    });
    if (upstream.status === 401) return error("Die Pi-Verbindung ist nicht eingerichtet.", 503);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { ...headers, "Content-Type": "application/json" },
    });
  } catch {
    return error("Der Pi ist gerade nicht erreichbar.", 502);
  }
}

type Context = { params: Promise<{ job?: string[] }> };

export async function POST(request: Request, { params }: Context) {
  if ((await params).job?.length) return error("Ungültiger Auftrag.", 400);
  return forward(request);
}

export async function GET(request: Request, { params }: Context) {
  const { job } = await params;
  if (job?.length !== 1) return error("Ungültiger Auftrag.", 400);
  return forward(request, job[0]);
}
