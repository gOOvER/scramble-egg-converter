import { detectEggFormat, type EggTarget } from '../../src/converter';
import {
  generateShareId,
  jsonResponse,
  optionsResponse,
  verifyTurnstile,
  type Env,
} from './_shared';

const MAX_SHARE_BYTES = 512 * 1024; // 512 KiB
const ALLOWED_TTLS = new Set([86400, 604800]); // 24h or 7d
const VALID_TARGETS = new Set<EggTarget>(['pelican-v3', 'ptero-v2', 'ptero-v1', 'calagopus']);

export const onRequestOptions: PagesFunction<Env> = async () => optionsResponse();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.EGG_SHARES) {
    return jsonResponse({ error: 'Share storage is not configured.' }, 503);
  }

  let body: {
    name?: unknown;
    content?: unknown;
    target?: unknown;
    ttl?: unknown;
    turnstileToken?: unknown;
  };
  try {
    const raw = await request.text();
    if (raw.length > MAX_SHARE_BYTES) {
      return jsonResponse({ error: 'Shared egg exceeds 512 KiB limit.' }, 413);
    }
    body = JSON.parse(raw) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  if (typeof body.content !== 'string' || !body.content.trim()) {
    return jsonResponse({ error: 'Missing egg content.' }, 400);
  }

  // Server-side Turnstile verification when secret is configured
  if (env.TURNSTILE_SECRET_KEY) {
    const token = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
    if (!token) {
      return jsonResponse({ error: 'Turnstile verification required.' }, 403);
    }
    const ok = await verifyTurnstile(
      token,
      env.TURNSTILE_SECRET_KEY,
      request.headers.get('CF-Connecting-IP')
    );
    if (!ok) {
      return jsonResponse({ error: 'Turnstile verification failed. Please retry.' }, 403);
    }
  }

  // Ensure content is actually a valid egg before storing
  try {
    detectEggFormat(body.content);
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 400);
  }

  const ttl = typeof body.ttl === 'number' && ALLOWED_TTLS.has(body.ttl) ? body.ttl : 86400;
  const target: EggTarget | undefined =
    typeof body.target === 'string' && VALID_TARGETS.has(body.target as EggTarget)
      ? (body.target as EggTarget)
      : undefined;
  const name =
    typeof body.name === 'string' && body.name.trim().length > 0
      ? body.name.trim().slice(0, 120)
      : 'shared-egg.yaml';

  const id = generateShareId(10);
  const now = Date.now();
  const record = {
    id,
    name,
    content: body.content,
    target: target ?? null,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttl * 1000).toISOString(),
  };

  await env.EGG_SHARES.put(`share:${id}`, JSON.stringify(record), { expirationTtl: ttl });

  const origin = new URL(request.url).origin;
  return jsonResponse({
    id,
    url: `${origin}/s/${id}`,
    expiresAt: record.expiresAt,
  }, 201);
};
