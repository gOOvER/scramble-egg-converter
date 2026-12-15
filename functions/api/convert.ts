import { convertEgg, type EggTarget } from '../../src/converter';
import { jsonResponse, optionsResponse, type Env } from './_shared';

const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB
const VALID_TARGETS = new Set<EggTarget>(['pelican-v3', 'ptero-v2', 'ptero-v1', 'calagopus']);

export const onRequestOptions: PagesFunction<Env> = async () => optionsResponse();

export const onRequestGet: PagesFunction<Env> = async () => {
  return jsonResponse({
    name: 'EggScramble Convert API',
    endpoint: 'POST https://eggscramble.dev/api/convert',
    targets: ['pelican-v3', 'ptero-v2', 'ptero-v1', 'calagopus'],
    example: {
      content: '<JSON or YAML egg string>',
      target: 'pelican-v3 (optional — auto-detected if omitted)',
    },
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request }) => {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Request payload exceeds 1 MiB limit.' }, 413);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return jsonResponse({ error: 'Unable to read request body.' }, 400);
  }

  if (raw.length > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Request payload exceeds 1 MiB limit.' }, 413);
  }

  let body: { content?: unknown; target?: unknown };
  try {
    body = JSON.parse(raw) as { content?: unknown; target?: unknown };
  } catch {
    return jsonResponse({ error: 'Request body must be valid JSON.' }, 400);
  }

  if (typeof body.content !== 'string' || !body.content.trim()) {
    return jsonResponse({ error: 'Missing non-empty "content" string.' }, 400);
  }

  let target: EggTarget | undefined;
  if (body.target !== undefined && body.target !== null && body.target !== '') {
    if (typeof body.target !== 'string' || !VALID_TARGETS.has(body.target as EggTarget)) {
      return jsonResponse(
        { error: 'Invalid "target". Expected one of: pelican-v3, ptero-v2, ptero-v1, calagopus.' },
        400
      );
    }
    target = body.target as EggTarget;
  }

  try {
    const converted = convertEgg(body.content, target);
    return jsonResponse({
      result: converted.result,
      target: converted.target,
      detected: converted.detected,
      warnings: converted.warnings,
    });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 400);
  }
};
