import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

test('visitor writes and old session caches retain only coarse location', async (t) => {
  const storage = new Map([['sabai_geo', JSON.stringify({
    country: 'Thailand', city: 'Bangkok', ipAddress: '192.0.2.1', latitude: 13.75, org: 'fixture',
  })]]);
  const writes = [];
  t.mock.method(globalThis, 'fetch', () => assert.fail('cached location should not need a network request'));
  const fixtures = {
    sessionStorage: {
      getItem: (key) => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
    screen: { width: 390, height: 844 },
    window: { location: { hash: '' }, addEventListener() {} },
    document: {
      referrer: 'https://example.test/articles?account=private#draft',
      addEventListener() {},
    },
    captureVisitorWrite: (name, payload) => writes.push({ name, payload }),
  };
  for (const [key, value] of Object.entries(fixtures)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const modules = {
    './firebase.js': 'export const db = {};',
    'firebase/firestore': `
      export const collection = (_, name) => name;
      export const addDoc = async (name, payload) => globalThis.captureVisitorWrite(name, payload);
    `,
  };
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.endsWith('/src/lib/tracker.js') && Object.hasOwn(modules, specifier)) {
        return { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier]), shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
  t.after(() => hook.deregister());

  const tracker = await import('../src/lib/tracker.js');
  await tracker.initSession();
  assert.deepEqual(JSON.parse(storage.get('sabai_geo')), { country: 'Thailand', city: 'Bangkok' });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].name, 'page_views');
  const { payload } = writes[0];
  assert.equal(payload.country, 'Thailand');
  assert.equal(payload.city, 'Bangkok');
  assert.equal(payload.referrer, 'https://example.test/articles');
  for (const key of ['ip_address', 'latitude', 'longitude', 'org', 'timezone']) {
    assert.equal(Object.hasOwn(payload, key), false);
  }
});
