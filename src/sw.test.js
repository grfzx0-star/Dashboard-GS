import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const SW_SOURCE = readFileSync(resolve(here, '../public/sw.js'), 'utf8');
const CACHE = 'dashboard-gs-dev';

/** Boots public/sw.js against a fake Service Worker global scope. */
function loadSw({ fetchImpl } = {}) {
  const handlers = {};
  const buckets = new Map(); // cache name -> Map(url -> response)
  const putLog = [];

  function bucketFor(name) {
    if (!buckets.has(name)) buckets.set(name, new Map());
    return buckets.get(name);
  }

  const caches = {
    open: vi.fn(async (name) => {
      const bucket = bucketFor(name);
      return {
        addAll: vi.fn(async (urls) => { urls.forEach((u) => bucket.set(u, { precached: true })); }),
        put: vi.fn(async (req, res) => {
          const key = typeof req === 'string' ? req : req.url;
          putLog.push(key);
          bucket.set(key, res);
        }),
      };
    }),
    keys: vi.fn(async () => [...buckets.keys()]),
    delete: vi.fn(async (name) => buckets.delete(name)),
    match: vi.fn(async (req) => {
      const key = typeof req === 'string' ? req : req.url;
      for (const bucket of buckets.values()) {
        if (bucket.has(key)) return bucket.get(key);
      }
      return undefined;
    }),
  };

  const self = {
    location: { origin: 'https://app.test' },
    addEventListener: vi.fn((type, fn) => { handlers[type] = fn; }),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };

  const fetchMock = vi.fn(fetchImpl || (async () => makeResponse('ok')));

  // eslint-disable-next-line no-new-func
  new Function('self', 'caches', 'fetch', SW_SOURCE)(self, caches, fetchMock);

  return { handlers, caches, self, fetchMock, buckets, putLog };
}

function makeResponse(body, { ok = true } = {}) {
  return {
    ok,
    body,
    clone() { return makeResponse(body, { ok }); },
  };
}

function makeEvent(overrides = {}) {
  return {
    waitUntil: vi.fn(),
    respondWith: vi.fn(),
    request: { method: 'GET', url: 'https://app.test/assets/app.js', mode: 'cors' },
    ...overrides,
  };
}

describe('public/sw.js — Service Worker contracts (C-3)', () => {
  it('registers the four lifecycle handlers', () => {
    const { handlers } = loadSw();
    expect(Object.keys(handlers).sort()).toEqual(['activate', 'fetch', 'install', 'message']);
  });

  it('install precaches the build-time list and never calls skipWaiting', async () => {
    const { handlers, self, buckets } = loadSw();
    const event = makeEvent();
    handlers.install(event);

    expect(event.waitUntil).toHaveBeenCalledTimes(1);
    await event.waitUntil.mock.calls[0][0];

    const cache = buckets.get(CACHE);
    expect([...cache.keys()].sort()).toEqual(['/', '/index.html']);
    expect(self.skipWaiting).not.toHaveBeenCalled();
  });

  it('activate deletes every cache except the current one and claims the clients', async () => {
    const sw = loadSw();
    await sw.caches.open('dashboard-gs-old');
    const event = makeEvent();
    sw.handlers.activate(event);

    await event.waitUntil.mock.calls[0][0];
    expect(sw.caches.delete).toHaveBeenCalledWith('dashboard-gs-old');
    expect(sw.caches.delete).not.toHaveBeenCalledWith(CACHE);
    expect(sw.self.clients.claim).toHaveBeenCalledTimes(1);
  });

  it('message SKIP_WAITING calls skipWaiting, other messages do not', () => {
    const { handlers, self } = loadSw();
    handlers.message({ data: { type: 'SKIP_WAITING' } });
    expect(self.skipWaiting).toHaveBeenCalledTimes(1);
    handlers.message({ data: { type: 'SOMETHING_ELSE' } });
    handlers.message({ data: null });
    expect(self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('ignores non-GET requests and cross-origin requests', () => {
    const { handlers, fetchMock } = loadSw();
    const post = makeEvent({ request: { method: 'POST', url: 'https://app.test/x', mode: 'cors' } });
    handlers.fetch(post);
    expect(post.respondWith).not.toHaveBeenCalled();

    const crossOrigin = makeEvent({ request: { method: 'GET', url: 'https://other.test/x', mode: 'cors' } });
    handlers.fetch(crossOrigin);
    expect(crossOrigin.respondWith).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a navigation response is cached via event.waitUntil — the C-3 fix', async () => {
    const { handlers, putLog } = loadSw({ fetchImpl: async () => makeResponse('html') });
    const event = makeEvent({ request: { method: 'GET', url: 'https://app.test/overview', mode: 'navigate' } });

    handlers.fetch(event);
    expect(event.respondWith).toHaveBeenCalledTimes(1);
    const response = await event.respondWith.mock.calls[0][0];
    expect(response.body).toBe('html');

    // the cache write is registered on the event, not fired and forgotten
    expect(event.waitUntil).toHaveBeenCalledTimes(1);
    await event.waitUntil.mock.calls[0][0];
    expect(putLog).toContain('/index.html');
  });

  it('a failed navigation falls back to the cached /index.html', async () => {
    const { handlers, buckets } = loadSw({ fetchImpl: async () => { throw new Error('offline'); } });
    buckets.set(CACHE, new Map([['/index.html', makeResponse('cached shell')]]));
    const event = makeEvent({ request: { method: 'GET', url: 'https://app.test/overview', mode: 'navigate' } });

    handlers.fetch(event);
    const response = await event.respondWith.mock.calls[0][0];
    expect(response.body).toBe('cached shell');
  });

  it('a cache miss fetches the asset and stores the clone inside waitUntil', async () => {
    const { handlers, putLog } = loadSw({ fetchImpl: async () => makeResponse('js') });
    const event = makeEvent();

    handlers.fetch(event);
    const response = await event.respondWith.mock.calls[0][0];
    expect(response.body).toBe('js');
    expect(event.waitUntil).toHaveBeenCalledTimes(1);
    await event.waitUntil.mock.calls[0][0];
    expect(putLog).toContain('https://app.test/assets/app.js');
  });

  it('a cache hit is served without touching the network', async () => {
    const { handlers, fetchMock, buckets } = loadSw();
    buckets.set(CACHE, new Map([['https://app.test/assets/app.js', makeResponse('cached js')]]));
    const event = makeEvent();

    handlers.fetch(event);
    const response = await event.respondWith.mock.calls[0][0];
    expect(response.body).toBe('cached js');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(event.waitUntil).not.toHaveBeenCalled();
  });

  it('does not cache a non-ok response', async () => {
    const { handlers, putLog } = loadSw({ fetchImpl: async () => makeResponse('nope', { ok: false }) });
    const event = makeEvent();

    handlers.fetch(event);
    await event.respondWith.mock.calls[0][0];
    expect(putLog).toEqual([]);
  });
});

