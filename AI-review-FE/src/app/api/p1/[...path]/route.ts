const allowed = [
  /^products\/by-url$/i,
  /^products(?:\/[0-9a-f-]+)?(?:\/(?:history|crawl|discovery\/preflight|login\/(?:browser|finish|recording|snapshot|ai-tour|clips\/[^/]+|record\/(?:start|stop))|pkb\/\d+(?:\/(?:review|revise|research))?|scripts(?:\/generate|\/\d+(?:\/(?:review|design-suggest))?)?|modular-script|kinetic-script|stomp-script|swiss-script|composer-script|music-mv-script|music-mv-audio|explainer-host-script|brand-ribbon-script|light-grunge-script|videos))?$/i,
  /^jobs\/[0-9a-f-]+(?:\/(?:video|cancel|assets\/\d+))?$/i,
];

function configuration() {
  if (process.env.P1_LOCAL_MODE !== "1") throw new Error("P1 local proxy is disabled");
  const base = process.env.P1_API_BASE_URL?.replace(/\/$/, "");
  if (!base) throw new Error("P1_API_BASE_URL is missing");
  return { base, service: process.env.P1_SERVICE_TOKEN ?? "" };
}

function serviceOperation(method: string, path: string) {
  return method === "POST" && (
    /^products\/[0-9a-f-]+\/scripts\/generate$/i.test(path) ||
    /^products\/[0-9a-f-]+\/videos$/i.test(path)
  );
}

function isMediaGet(method: string, path: string) {
  return method === "GET" && (
    /^jobs\/[0-9a-f-]+\/(?:video|assets\/\d+)$/i.test(path) ||
    /^products\/[0-9a-f-]+\/login\/(?:recording|clips\/[^/]+)$/i.test(path)
  );
}

async function forward(request: Request, context: { params: Promise<{ path: string[] }> }) {
  try {
    const segments = (await context.params).path;
    const path = segments.join("/");
    if (!allowed.some(pattern => pattern.test(path))) return Response.json({ detail: "P1 path is not allowed" }, { status: 404 });
    const { base, service } = configuration();
    const headers = new Headers();
    const contentType = request.headers.get("content-type");
    if (contentType) headers.set("content-type", contentType);
    const range = request.headers.get("range");
    if (range) headers.set("range", range);

    const incomingUrl = new URL(request.url);
    const queryToken = isMediaGet(request.method, path) ? incomingUrl.searchParams.get("access_token")?.trim() : null;
    if (queryToken) incomingUrl.searchParams.delete("access_token");
    const incomingAuth = request.headers.get("authorization")?.trim() || (queryToken ? `Bearer ${queryToken}` : "");
    const hasRealUserJwt = Boolean(incomingAuth && !/^Bearer\s+local-demo$/i.test(incomingAuth));

    if (hasRealUserJwt) {
      headers.set("authorization", incomingAuth);
    } else if (serviceOperation(request.method, path)) {
      if (!service) return Response.json({ detail: "P1_SERVICE_TOKEN is missing" }, { status: 503 });
      headers.set("x-service-token", service);
    } else {
      headers.set("authorization", "Bearer local-demo");
    }

    const body = ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer();
    const search = incomingUrl.search;
    const upstream = await fetch(`${base}/${path}${search}`, { method: request.method, headers, body, cache: "no-store" });
    const responseHeaders = new Headers();
    responseHeaders.set("cache-control", "no-store");
    for (const key of ["content-type", "content-disposition", "content-length", "content-range", "accept-ranges"]) {
      const value = upstream.headers.get(key);
      if (value) responseHeaders.set(key, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    return Response.json({ detail: error instanceof Error ? error.message : "P1 proxy failed" }, { status: 503 });
  }
}

export const GET = forward;
export const POST = forward;
export const DELETE = forward;
