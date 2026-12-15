import type { Env } from '../api/_shared';

/**
 * Serves the SPA index.html for /s/<id> share links so the client app
 * automatically loads and displays the shared egg from /api/share/<id>.
 */
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  url.pathname = '/index.html';
  return (env as unknown as { ASSETS: Fetcher }).ASSETS.fetch(url.toString());
};
