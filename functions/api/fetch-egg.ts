import {
  ALLOWED_FETCH_HOSTS,
  jsonResponse,
  normalizeAndValidateEggUrl,
  optionsResponse,
  type Env,
} from './_shared';

const MAX_REMOTE_BYTES = 2 * 1024 * 1024; // 2 MiB

export const onRequestOptions: PagesFunction<Env> = async () => optionsResponse();

export const onRequestGet: PagesFunction<Env> = async ({ request }) => {
  const reqUrl = new URL(request.url);
  const rawTarget = reqUrl.searchParams.get('url');
  if (!rawTarget) {
    return jsonResponse({ error: 'Missing "url" query parameter.' }, 400);
  }

  let targetUrl: URL;
  try {
    targetUrl = normalizeAndValidateEggUrl(rawTarget);
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 400);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'EggScramble/1.0 (+https://eggscramble.dev)',
        Accept: 'application/json, text/yaml, text/plain, */*',
      },
    });

    // Verify final URL after redirects is still on an allowlisted HTTPS host (SSRF protection)
    const finalUrl = new URL(upstream.url || targetUrl.toString());
    if (finalUrl.protocol !== 'https:' || !ALLOWED_FETCH_HOSTS.has(finalUrl.hostname.toLowerCase())) {
      return jsonResponse({ error: 'Redirect to disallowed host blocked.' }, 403);
    }

    if (!upstream.ok) {
      return jsonResponse({ error: `Upstream server returned HTTP ${upstream.status}.` }, 502);
    }

    const lenHeader = Number(upstream.headers.get('content-length') ?? 0);
    if (lenHeader > MAX_REMOTE_BYTES) {
      return jsonResponse({ error: 'Remote egg file exceeds 2 MiB limit.' }, 413);
    }

    const text = await upstream.text();
    if (text.length > MAX_REMOTE_BYTES) {
      return jsonResponse({ error: 'Remote egg file exceeds 2 MiB limit.' }, 413);
    }

    const pathParts = finalUrl.pathname.split('/').filter(Boolean);
    const filename = pathParts[pathParts.length - 1] || 'remote-egg.json';

    return jsonResponse({
      name: filename,
      content: text,
      sourceUrl: finalUrl.toString(),
    });
  } catch (err) {
    const msg = (err as Error).name === 'AbortError'
      ? 'Upstream request timed out.'
      : `Failed to fetch remote egg: ${(err as Error).message}`;
    return jsonResponse({ error: msg }, 502);
  } finally {
    clearTimeout(timeout);
  }
};
