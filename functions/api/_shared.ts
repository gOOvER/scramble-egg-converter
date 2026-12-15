export interface Env {
  EGG_SHARES?: KVNamespace;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}

export const API_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: API_HEADERS,
  });
}

export function optionsResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: API_HEADERS,
  });
}

export const ALLOWED_FETCH_HOSTS = new Set([
  'raw.githubusercontent.com',
  'gist.githubusercontent.com',
  'github.com',
  'gitlab.com',
  'codeberg.org',
  'cdn.jsdelivr.net',
]);

/**
 * Validates and normalizes an Egg URL against strict SSRF protections.
 * Converts github.com/<owner>/<repo>/blob/<ref>/<path> -> raw.githubusercontent.com/...
 */
export function normalizeAndValidateEggUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_FETCH_HOSTS.has(host)) {
    throw new Error(
      `Host "${host}" is not allowed. Supported hosts: ${Array.from(ALLOWED_FETCH_HOSTS).join(', ')}.`
    );
  }

  // Auto-convert GitHub blob URLs to raw.githubusercontent.com
  if (host === 'github.com') {
    const m = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(parsed.pathname);
    if (!m) {
      throw new Error('For github.com URLs, please link directly to a file (/blob/<branch>/<file>).');
    }
    parsed = new URL(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`);
  }

  return parsed;
}

export async function verifyTurnstile(
  token: string,
  secret: string,
  remoteIp?: string | null
): Promise<boolean> {
  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token);
  if (remoteIp) {
    form.set('remoteip', remoteIp);
  }

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  });
  if (!res.ok) { return false; }
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}

export function generateShareId(length = 10): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}
