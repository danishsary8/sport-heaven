import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API, server, setupMsw } from '../test/msw';

setupMsw();

/** Fresh copies of the modules with Turnstile switched on (the site key is read when they load). */
async function load() {
  vi.resetModules();
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
  const api = await import('./api');
  const pass = await import('./humanPass');
  const turnstile = await import('./turnstile.helpers');
  let token: string | null = null;
  api.configureApi({ baseUrl: API, getToken: async () => token });
  return { ...api, ...pass, ...turnstile, signIn: (t: string | null) => void (token = t) };
}

let seen: (string | null)[] = [];
beforeEach(() => {
  seen = [];
  server.use(
    http.get(`${API}/v1/me`, ({ request }) => {
      seen.push(request.headers.get('x-human-pass'));
      return HttpResponse.json({});
    }),
  );
});
afterEach(() => vi.unstubAllEnvs());

describe('human pass', () => {
  it('keeps the pass from a passed check and sends it only with signed-in requests', async () => {
    const m = await load();
    server.use(http.post(`${API}/v1/auth/human`, () => HttpResponse.json({ ok: true, pass: 'pass-1' })));
    await m.verifyHuman('widget-token');
    expect(m.humanPass()).toBe('pass-1');
    await m.apiFetch('/v1/me');
    m.signIn('firebase-token');
    await m.apiFetch('/v1/me');
    expect(seen).toEqual([null, 'pass-1']);
  });

  it('works with an older API that returns no pass, keeping any earlier one', async () => {
    const m = await load();
    m.setHumanPass('earlier');
    server.use(http.post(`${API}/v1/auth/human`, () => HttpResponse.json({ ok: true })));
    await expect(m.verifyHuman('widget-token')).resolves.toBeUndefined();
    expect(m.humanPass()).toBe('earlier');
  });

  it('fails the check, and keeps no pass, when the API refuses the token', async () => {
    const m = await load();
    server.use(http.post(`${API}/v1/auth/human`, () => HttpResponse.json({ error: { code: 'human_check_failed', message: 'no' } }, { status: 403 })));
    await expect(m.verifyHuman('widget-token')).rejects.toThrow('human-check-failed');
    expect(m.humanPass()).toBeNull();
  });

  it('asks for the check when the widget has not given a token', async () => {
    const m = await load();
    await expect(m.verifyHuman(null)).rejects.toThrow('human-check-missing');
  });
});

it('distinguishes missing verification configuration from a failed challenge', async () => {
  const m = await load();
  m.setHumanPass('old');
  server.use(http.post(`${API}/v1/auth/human`, () => HttpResponse.json({ error: { code: 'human_check_unavailable' } }, { status: 503 })));
  await expect(m.verifyHuman('widget-token')).rejects.toThrow('human-check-unavailable');
  expect(m.humanPass()).toBeNull();
});

it.each(['', '   ', '1x00000000000000000000AA'])('blocks unsafe production site key %s', async (key) => {
  vi.resetModules();
  vi.stubEnv('PROD', true);
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', key);
  const m = await import('./turnstile.helpers');
  expect(m.REGISTRATION_BLOCKED).toBe(true);
  await expect(m.verifyHuman(null)).rejects.toThrow('human-check-unavailable');
});

it('rejects a skipped check in production and clears stale passes', async () => {
  vi.stubEnv('PROD', true);
  const m = await load();
  m.setHumanPass('earlier');
  server.use(http.post(`${API}/v1/auth/human`, () => HttpResponse.json({ ok: true, skipped: true })));
  await expect(m.verifyHuman('widget-token')).rejects.toThrow('human-check-unavailable');
  expect(m.humanPass()).toBeNull();
});
