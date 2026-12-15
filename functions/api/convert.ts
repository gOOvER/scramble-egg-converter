import { convertEgg, isPelicanEgg, type EggTarget } from '../../src/converter';
import { API_HEADERS, jsonResponse, optionsResponse, type Env } from './_shared';

const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB
const VALID_TARGETS = new Set<EggTarget>(['pelican-v3', 'ptero-v2', 'ptero-v1', 'calagopus']);

export const onRequestOptions: PagesFunction<Env> = async () => optionsResponse();

export const onRequestGet: PagesFunction<Env> = async () => {
  return jsonResponse({
    name: 'EggScramble Convert API',
    endpoint: 'POST https://eggscramble.dev/api/convert',
    targets: ['pelican-v3', 'ptero-v2', 'ptero-v1', 'calagopus'],
    modes: {
      jsonEnvelope: {
        description: 'Send JSON { content, target? } and receive { result, target, detected, warnings }.',
        example: 'curl -X POST https://eggscramble.dev/api/convert -H "Content-Type: application/json" -d \'{"target":"pelican-v3","content":"..."}\'',
      },
      rawPost: {
        description: 'POST a raw .json or .yaml egg file directly (--data-binary @egg.json) with optional ?target=... and ?raw=1 to receive the converted file directly.',
        example: 'curl -X POST "https://eggscramble.dev/api/convert?target=pelican-v3&raw=1" -H "Content-Type: text/plain" --data-binary @egg.json -o egg.yaml',
      },
    },
  });
};

function parseTargetParam(val: unknown): EggTarget | undefined {
  if (val === undefined || val === null || val === '') { return undefined; }
  if (typeof val !== 'string' || !VALID_TARGETS.has(val as EggTarget)) {
    throw new Error('Invalid "target". Expected one of: pelican-v3, ptero-v2, ptero-v1, calagopus.');
  }
  return val as EggTarget;
}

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
  if (!raw.trim()) {
    return jsonResponse({ error: 'Request body is empty.' }, 400);
  }

  const url = new URL(request.url);
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  const isRawContentType =
    contentType.includes('text/plain') ||
    contentType.includes('yaml') ||
    contentType.includes('octet-stream');
  const wantsRawOutput =
    url.searchParams.get('raw') === '1' ||
    url.searchParams.get('raw') === 'true' ||
    url.searchParams.get('format') === 'raw' ||
    isRawContentType;

  let eggContent = raw;
  let target: EggTarget | undefined;

  try {
    target = parseTargetParam(url.searchParams.get('target'));

    if (!isRawContentType && (contentType.includes('application/json') || raw.trimStart().startsWith('{'))) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed.content === 'string' && !isPelicanEgg(parsed)) {
        eggContent = parsed.content;
        if (parsed.target !== undefined) {
          target = parseTargetParam(parsed.target);
        }
      }
      // Otherwise treat the posted JSON body itself as a raw Egg JSON!
    }
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 400);
  }

  try {
    const converted = convertEgg(eggContent, target);

    if (wantsRawOutput) {
      const mime = converted.target === 'pelican-v3'
        ? 'application/x-yaml; charset=utf-8'
        : 'application/json; charset=utf-8';
      return new Response(converted.result, {
        status: 200,
        headers: {
          ...API_HEADERS,
          'Content-Type': mime,
          'X-Egg-Detected': converted.detected.version,
          'X-Egg-Target': converted.target,
        },
      });
    }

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
