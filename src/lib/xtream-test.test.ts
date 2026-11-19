import { afterEach, expect, it, vi } from 'vitest';
import { browserXtreamHost, readXtream, testM3uInBrowser } from './xtream-test';

const creds = { host: 'http://example.test', username: 'test-user', password: 'test-password' };
const auth = { user_info: { auth: 1, status: 'Active', max_connections: 1 }, server_info: {} };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

it('upgrades HTTP to HTTPS and preserves explicit custom ports', () => {
  expect(browserXtreamHost('http://example.test:8080/get.php')).toBe('https://example.test:8080');
  expect(browserXtreamHost('http://example.test:80')).toBe('https://example.test');
});

it.each(['http://127.0.0.1', 'http://192.168.1.1', 'ftp://example.test', 'https://user:password@example.test'])('rejects unsafe direct target %s', host => {
  expect(() => browserXtreamHost(host)).toThrow();
});

it.each([502, 503, 504, 520, 521, 522, 523, 524])('permits a browser fallback for gateway HTTP %s', async status => {
  const result = await readXtream(creds, vi.fn().mockResolvedValue(json({}, status)));
  expect(result).toMatchObject({ ok: false, browserFallback: true });
});

it.each([401, 403, 429])('does not replay an explicit upstream denial HTTP %s', async status => {
  const request = vi.fn().mockResolvedValue(json({}, status));
  expect(await readXtream(creds, request)).toMatchObject({ ok: false, browserFallback: false });
  expect(request).toHaveBeenCalledTimes(1);
});

it('permits fallback on network failure and timeout', async () => {
  for (const error of [new TypeError('Network failure'), new DOMException('Timeout', 'AbortError')]) {
    expect(await readXtream(creds, vi.fn().mockRejectedValue(error))).toMatchObject({ ok: false, browserFallback: true });
  }
});

it.each([{ user_info: { auth: 0 } }, { user_info: { auth: 1, status: 'Expired' } }])('does not retry invalid or expired accounts', async account => {
  const request = vi.fn().mockResolvedValue(json(account));
  expect(await readXtream(creds, request)).toMatchObject({ ok: false, browserFallback: false });
  expect(request).toHaveBeenCalledTimes(1);
});

it('reads directly over HTTPS without cookies, referrer, redirects or custom headers', async () => {
  const request = vi.fn().mockImplementation(async (input: string) => json(new URL(input).searchParams.has('action') ? [] : auth));
  vi.stubGlobal('fetch', request);
  expect(await testM3uInBrowser(creds)).toMatchObject({ ok: true, partial: false, account: { status: 'Active', maxConnections: 1 } });
  expect(request).toHaveBeenCalledTimes(7);
  for (const [url, options] of request.mock.calls) {
    expect(new URL(url).origin).toBe('https://example.test');
    expect(options).toMatchObject({ mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    expect(options.headers).toBeUndefined();
    expect(new URL(url).searchParams.get('username')).toBe('test-user');
  }
});

it('keeps a valid account when a large catalog fails and bounds successful catalog items', async () => {
  const request = vi.fn().mockImplementation(async (input: string) => {
    const action = new URL(input).searchParams.get('action');
    if (!action) return json(auth);
    if (action === 'get_vod_streams') throw new TypeError('Network failure');
    if (action === 'get_live_streams') return json(Array.from({ length: 3001 }, (_, n) => ({ num: n + 1, stream_id: n + 1, name: `Channel ${n + 1}`, category_id: '1' })));
    if (action === 'get_live_categories') return json([{ category_id: '1', category_name: 'Live' }]);
    return json([]);
  });
  const result = await readXtream(creds, request);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error('Expected successful auth');
  expect(result.partial).toBe(true);
  expect(result.live.total).toBe(3001);
  expect(result.live.items).toHaveLength(3000);
  expect(result.live.categories).toEqual([{ id: '1', name: 'Live', count: 3001 }]);
});