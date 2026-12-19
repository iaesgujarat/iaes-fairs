// Same-origin proxy for IAES Saarthi (iaes-saarthi AGENTS.md §11).
//
// WHY AN EDGE FUNCTION AND NOT A [[redirects]] RULE
// The brief specifies a plain Netlify redirect with status 200. That proxies
// correctly, but it cannot add a request header, and the Saarthi service
// expects a shared secret in `x-saarthi-proxy` so that direct hits on its
// Cloud Run URL are refused. With a redirect the only options are to leave the
// Cloud Run URL open to the internet - where anyone who finds it can burn the
// daily spend cap, since the per-user limits key on a client-supplied user_id -
// or to put something in front that can set the header. This is that something.
//
// It also carries the client IP through. The service reads `x-forwarded-for`
// for its per-IP rate limiting and its signup-network clustering; without this
// every request would appear to come from one Netlify edge node and the per-IP
// limits would collapse into a single bucket.
//
// WHAT IT DELIBERATELY DOES NOT DO
// No auth, no rewriting of bodies, no caching. The session cookie is httpOnly
// and same-origin, so it passes through untouched and the browser does the
// work. Anything cleverer here is logic that belongs in the service, where it
// is tested.

import type { Config, Context } from "@netlify/edge-functions";

const PREFIX = "/api/saarthi";

// Hop-by-hop headers must not be forwarded. `host` is dropped so fetch sets it
// from the Cloud Run hostname: Cloud Run routes on Host, and forwarding
// fairs.iaesgujarat.org would not reach the service.
const DROP_FROM_REQUEST = new Set([
  "host",
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "proxy-authorization",
  "proxy-authenticate",
  "te",
  "trailer",
  // Deno's fetch decompresses transparently, so ask the origin for identity
  // and avoid having to reason about a mismatched content-encoding on the way
  // back. For server-sent events this is what we want anyway.
  "accept-encoding",
]);

// Anything a client could send to claim an address other than its own. The
// edge is the only thing here that knows the real one.
const CLIENT_IP_HEADERS = [
  "x-forwarded-for",
  "x-real-ip",
  "x-client-ip",
  "true-client-ip",
  "cf-connecting-ip",
  "fastly-client-ip",
  "forwarded",
];

// Set by fetch from the actual body; copying the origin's values would
// contradict the stream we hand back.
const DROP_FROM_RESPONSE = new Set([
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
  "keep-alive",
]);

export default async (request: Request, context: Context) => {
  const origin = (Netlify.env.get("SAARTHI_ORIGIN") ?? "").trim().replace(/\/+$/, "");
  const secret = (Netlify.env.get("SAARTHI_PROXY_SECRET") ?? "").trim();

  // Fail loudly and specifically rather than 502-ing into the void. Until the
  // Cloud Run service exists there is nothing to proxy to, and whoever hits
  // this should be told exactly that.
  if (!origin) {
    return Response.json(
      {
        error:
          "Saarthi is not connected yet. Set SAARTHI_ORIGIN (Functions scope) " +
          "to the Cloud Run URL and redeploy.",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  const incoming = new URL(request.url);
  const path = incoming.pathname.slice(PREFIX.length) || "/";
  const target = `${origin}${path}${incoming.search}`;

  const headers = new Headers();
  for (const [name, value] of request.headers) {
    if (!DROP_FROM_REQUEST.has(name.toLowerCase())) headers.set(name, value);
  }

  // `set`, never `append`: a client that sends its own x-saarthi-proxy must not
  // be able to contribute to the value the service checks.
  if (secret) headers.set("x-saarthi-proxy", secret);

  // REPLACE, never append. The service reads x-forwarded-for and takes the
  // FIRST entry as the client address, so appending the real IP after a
  // client-supplied one would let anyone set their own: send a fresh value per
  // request and the per-IP rate limit and the shared-network signup clustering
  // both become decorative. Only the address Netlify observed is trusted, and
  // every other header a client could use to claim an address goes with it.
  for (const spoofable of CLIENT_IP_HEADERS) headers.delete(spoofable);
  if (context.ip) headers.set("x-forwarded-for", context.ip);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      // Required when the body is a stream rather than a buffered value.
      ...(hasBody ? { duplex: "half" } : {}),
      redirect: "manual",
    } as RequestInit);
  } catch (error) {
    console.error("saarthi-proxy: upstream unreachable", error);
    return Response.json(
      { error: "Saarthi is unreachable right now. Please try again in a moment." },
      { status: 502, headers: { "cache-control": "no-store" } },
    );
  }

  const responseHeaders = new Headers();
  for (const [name, value] of upstream.headers) {
    if (!DROP_FROM_RESPONSE.has(name.toLowerCase())) responseHeaders.set(name, value);
  }

  // The body is passed through as a stream and never read here, so
  // /chat/stream reaches the browser token by token rather than arriving in
  // one lump once the turn is over.
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
};

// Scoped to the Saarthi paths only. `path: "/*"` would bill an edge invocation
// for every asset on the fair site and add latency to all of it.
// onError defaults to "fail", which is right for an API: fail closed.
export const config: Config = { path: "/api/saarthi/*" };
