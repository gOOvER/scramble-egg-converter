import { jsonResponse, type Env } from './_shared';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  return jsonResponse({
    turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? null,
    shareEnabled: Boolean(env.EGG_SHARES),
    fetchEnabled: true,
    apiVersion: '1',
  });
};
