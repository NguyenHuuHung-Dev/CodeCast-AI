import { resolveBillingCaller } from "@/features/billing/auth";
import {
  DEFAULT_FREE_EDGE_VOICE,
  checkExportEntitlement,
  normalizePlanTier,
} from "@/features/billing/entitlements";
import { getUserBillingSnapshot } from "@/features/billing/store";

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

function isVideoExportPost(method: string, path: string) {
  return method === "POST" && /^products\/[0-9a-f-]+\/videos$/i.test(path);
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

    let body: BodyInit | undefined = ["GET", "HEAD"].includes(request.method)
      ? undefined
      : await request.arrayBuffer();

    // Kiểm tra quyền xuất video theo gói (chống lách qua DevTools/API; không chặn phần cào dữ liệu)
    if (isVideoExportPost(request.method, path) && body instanceof ArrayBuffer) {
      const authRes = await resolveBillingCaller(request);
      const caller = authRes.caller;
      if (caller && !caller.isAdmin) {
        const snap = await getUserBillingSnapshot(caller.userId, {
          supabaseAdmin: caller.supabaseAdmin,
        });
        const planTier = normalizePlanTier(snap.account.planId);
        try {
          const decoded = new TextDecoder().decode(body);
          const parsed = JSON.parse(decoded) as { options?: Record<string, unknown> };
          const opts = parsed && typeof parsed.options === "object" && parsed.options ? parsed.options : {};
          const check = checkExportEntitlement(planTier, {
            template: typeof opts.template === "string" ? opts.template : undefined,
            resolution: typeof opts.resolution === "string" ? opts.resolution : undefined,
            voice: typeof opts.tts_voice === "string" ? opts.tts_voice : undefined,
            sfxSource: typeof opts.sfx_source === "string" ? opts.sfx_source : undefined,
            count: 1,
          });
          if (!check.allowed) {
            return Response.json(
              {
                code: "UPGRADE_REQUIRED",
                requiredPlan: check.requiredPlan,
                violations: check.violations,
                detail: check.violations[0]?.detailVi ?? "Cần nâng gói để xuất video với cấu hình này.",
              },
              { status: 402 },
            );
          }
          // Gói Free mặc định dùng Edge TTS 0đ thay vì ElevenLabs khi chọn "auto"
          if (planTier === "free") {
            const nextOpts = { ...opts };
            if (!nextOpts.tts_voice || nextOpts.tts_voice === "auto") {
              nextOpts.tts_voice = DEFAULT_FREE_EDGE_VOICE;
            }
            if (nextOpts.resolution !== "720p") {
              nextOpts.resolution = "720p";
            }
            body = JSON.stringify({ ...parsed, options: nextOpts });
            headers.set("content-type", "application/json");
          }
        } catch {
          // Không cản trở nếu payload không phải JSON chuẩn
        }
      }
    }

    const search = incomingUrl.search;
    const upstream = await fetch(`${base}/${path}${search}`, { method: request.method, headers, body, cache: "no-store" });
    const responseHeaders = new Headers();
    responseHeaders.set("cache-control", "no-store");
    for (const key of ["content-type", "content-disposition", "content-length", "content-range", "accept-ranges"]) {
      const value = upstream.headers.get(key);
      if (value) responseHeaders.set(key, value);
    }
    return new Response(upstream.status === 204 ? null : upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    return Response.json({ detail: error instanceof Error ? error.message : "P1 proxy failed" }, { status: 503 });
  }
}

export const GET = forward;
export const POST = forward;
export const DELETE = forward;
