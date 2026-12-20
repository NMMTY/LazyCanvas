import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { type NextRequest, NextResponse } from "next/server";

// Fetches an image for a page of this site that cannot load it itself (no CORS headers), such as
// the playground's preview. It only fetches images from public addresses, and only so much.
export const runtime = "nodejs";

const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

/** Whether an IPv4 address is one a public server never has. */
function privateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224 // multicast and reserved
  );
}

function privateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const v6 = ip.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6);
  if (mapped) return privateV4(mapped[1]);
  return (
    v6 === "::" ||
    v6 === "::1" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") || // unique local
    /^fe[89ab]/.test(v6) || // link-local
    v6.startsWith("ff") // multicast
  );
}

/** The URL when it is http(s) on a host that resolves to public addresses only. */
async function checkTarget(raw: string): Promise<URL | string> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "Not a URL";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "Only http and https URLs";
  if (url.username || url.password) return "No credentials in the URL";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost")) return "Not a public address";
  let addresses: string[];
  try {
    addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  } catch {
    return "The host does not resolve";
  }
  if (addresses.length === 0 || addresses.some(privateAddress)) return "Not a public address";
  return url;
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("url");
  if (!raw) return fail(400, "Missing url parameter");

  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let target = await checkTarget(raw);
  let response: Response | null = null;
  // Redirects are followed by hand, so that every hop is checked like the first.
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (typeof target === "string") return fail(400, target);
    try {
      response = await fetch(target, {
        redirect: "manual",
        signal,
        headers: { "User-Agent": "LazyCanvas-Docs-ImageProxy/1.0", Accept: "image/*" },
      });
    } catch {
      return fail(502, "Could not fetch the image");
    }
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      target = await checkTarget(new URL(location, target).toString());
      response = null;
      continue;
    }
    break;
  }
  if (!response) return fail(508, "Too many redirects");
  if (!response.ok) return fail(502, `The image server answered ${response.status}`);

  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!type.startsWith("image/")) return fail(415, "Not an image");
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return fail(413, "The image is too large");

  // Read no more than the limit, whatever the server says.
  const reader = response.body?.getReader();
  if (!reader) return fail(502, "Empty response");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return fail(413, "The image is too large");
      }
      chunks.push(value);
    }
  } catch {
    return fail(502, "Could not read the image");
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    body.set(chunk, at);
    at += chunk.byteLength;
  }

  return new NextResponse(body, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(size),
      "Cache-Control": "public, max-age=86400",
      // An SVG opened straight from here must not run scripts on this site.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
