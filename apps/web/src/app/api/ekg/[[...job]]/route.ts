const headers = { "Cache-Control": "no-store" };

function error(detail: string, status: number) {
  return Response.json({ detail }, { status, headers });
}

async function forward(request: Request, path: string, json = false, noBody = false) {
  const base = process.env.EKG_RELAY_URL;
  const token = process.env.EKG_RELAY_TOKEN;
  if (!base || !token) return error("Die Pi-Verbindung ist nicht eingerichtet.", 503);
  let body: ArrayBuffer | undefined;
  const type = request.headers.get("content-type") ?? "";
  if (request.method === "POST" && !noBody) {
    if (json && !type.startsWith("application/json")) return error("Ungültige Frage.", 415);
    if (!json && !["image/png", "image/jpeg", "application/octet-stream"].includes(type)) return error("Bitte ein Bild oder ein WFDB-Dateipaar wählen.", 415);
    body = await request.arrayBuffer();
    if (body.byteLength > (json ? 2_000 : 4_000_000)) return error(json ? "Die Frage ist zu lang." : "Das Bild darf höchstens 4 MB groß sein.", 413);
  }
  try {
    const upstream = await fetch(`${base.replace(/\/+$/, "")}${path}`, {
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
  const { job } = await params;
  if (!job?.length) return forward(request, "/jobs");
  if (job.length === 2 && job[0] === "demo" && /^[12]$/.test(job[1])) {
    return forward(request, `/jobs/demo/${job[1]}`, false, true);
  }
  if (job.length === 2 && /^[a-f0-9]{32}$/.test(job[0]) && job[1] === "questions") {
    return forward(request, `/jobs/${job[0]}/questions`, true);
  }
  return error("Ungültiger Auftrag.", 400);
}

export async function GET(request: Request, { params }: Context) {
  const { job } = await params;
  if (job?.length === 1 && /^[a-f0-9]{32}$/.test(job[0])) return forward(request, `/jobs/${job[0]}`);
  if (job?.length === 3 && /^[a-f0-9]{32}$/.test(job[0]) && job[1] === "questions"
      && /^[a-f0-9]{32}$/.test(job[2])) {
    return forward(request, `/jobs/${job[0]}/questions/${job[2]}`);
  }
  return error("Ungültiger Auftrag.", 400);
}
