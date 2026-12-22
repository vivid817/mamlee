import dns from "node:dns";
import net from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

export class FetchError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower.startsWith("::ffff:")) return isPrivateAddress(lower.slice(7));
    return (
      lower === "::" || lower === "::1" ||
      lower.startsWith("fc") || lower.startsWith("fd") ||
      lower.startsWith("fe8") || lower.startsWith("fe9") ||
      lower.startsWith("fea") || lower.startsWith("feb") ||
      lower.startsWith("ff")
    );
  }
  if (!net.isIPv4(ip)) return true;
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

// The check happens inside the socket lookup, so the address that is validated is
// the address that is connected to. This closes the DNS-rebinding gap.
const agent = new Agent({
  connect: {
    lookup(hostname, options, callback) {
      dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) return callback(err, "", 4);
        const list = addresses as dns.LookupAddress[];
        const bad = list.find((a) => isPrivateAddress(a.address));
        if (bad || list.length === 0) {
          return callback(new FetchError("URL points to a disallowed address"), "", 4);
        }
        if ((options as any).all) return (callback as any)(null, list);
        callback(null, list[0].address, list[0].family);
      });
    },
  },
});

export async function fetchImage(
  rawUrl: string,
  opts: { maxBytes: number; timeoutMs?: number; maxRedirects?: number },
): Promise<Buffer> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new FetchError("Invalid URL");
  }
  const maxRedirects = opts.maxRedirects ?? 3;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new FetchError("Only http and https URLs are allowed");
    }
    if (url.username || url.password) throw new FetchError("URLs with credentials are not allowed");
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, "")) && isPrivateAddress(url.hostname.replace(/^\[|\]$/g, ""))) {
      throw new FetchError("URL points to a disallowed address");
    }

    let res;
    try {
      res = await undiciFetch(url, {
        dispatcher: agent,
        redirect: "manual",
        signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
        headers: { "user-agent": "RecipeBookBot/1.0", accept: "image/*" },
      });
    } catch (e: any) {
      const cause = e?.cause;
      if (cause instanceof FetchError) throw cause;
      throw new FetchError("Could not download the image");
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new FetchError("Bad redirect");
      url = new URL(loc, url);
      continue;
    }
    if (!res.ok) throw new FetchError(`Image server returned ${res.status}`);

    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) throw new FetchError("URL is not an image");
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > opts.maxBytes) throw new FetchError("Image is too large", 413);

    const chunks: Uint8Array[] = [];
    let total = 0;
    for await (const chunk of res.body as any) {
      total += chunk.length;
      if (total > opts.maxBytes) throw new FetchError("Image is too large", 413);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  throw new FetchError("Too many redirects");
}
