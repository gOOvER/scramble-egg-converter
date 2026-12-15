import { jsonResponse, optionsResponse, type Env } from '../_shared';

const SHARE_ID_RE = /^[a-zA-Z0-9_-]{8,16}$/;

export const onRequestOptions: PagesFunction<Env> = async () => optionsResponse();

export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  if (!env.EGG_SHARES) {
    return jsonResponse({ error: 'Share storage is not configured.' }, 503);
  }

  const id = String(params.id ?? '');
  if (!SHARE_ID_RE.test(id)) {
    return jsonResponse({ error: 'Invalid share ID.' }, 400);
  }

  const raw = await env.EGG_SHARES.get(`share:${id}`);
  if (!raw) {
    return jsonResponse({ error: 'Shared egg not found or expired.' }, 404);
  }

  try {
    return jsonResponse(JSON.parse(raw));
  } catch {
    return jsonResponse({ error: 'Corrupted share record.' }, 500);
  }
};
