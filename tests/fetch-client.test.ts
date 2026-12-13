import test from 'node:test';
import assert from 'node:assert/strict';
import { apiFetch, apiMutation } from '../lib/fetch-client.ts';

function stubFetch(t: test.TestContext, response: Response) {
  const originalFetch = globalThis.fetch;
  const calls: { input: RequestInfo | URL; init?: RequestInit }[] = [];
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ input, init });
    return response;
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  return calls;
}

test('apiMutation returns the successful response unchanged', async (t) => {
  const response = Response.json({ id: 'p1' }, { status: 201 });
  const calls = stubFetch(t, response);

  const result = await apiMutation('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Mehfil' }),
  });

  assert.equal(result, response);
  assert.equal(result.status, 201);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init?.method, 'POST');
});

test('apiMutation throws the readable API error', async (t) => {
  stubFetch(t, Response.json(
    { error: 'Owner "Asha" has linked payments and cannot be removed' },
    { status: 409 },
  ));

  await assert.rejects(
    apiMutation('/api/projects/p1', { method: 'PUT' }),
    /Owner "Asha" has linked payments and cannot be removed/,
  );
});

test('apiMutation uses a readable fallback when the error body has no message', async (t) => {
  stubFetch(t, Response.json({}, { status: 400 }));
  await assert.rejects(apiMutation('/api/projects', { method: 'POST' }), /Request failed/);
});

test('apiMutation uses a readable fallback for null and primitive JSON error bodies', async (t) => {
  for (const body of [null, 'Unavailable', 42, true, ['failure']]) {
    await t.test(JSON.stringify(body), async (t) => {
      stubFetch(t, Response.json(body, { status: 400 }));
      await assert.rejects(
        apiMutation('/api/projects', { method: 'POST' }),
        (error: unknown) => {
          assert.ok(error instanceof Error);
          assert.equal(error.message, 'Request failed');
          return true;
        },
      );
    });
  }
});

test('apiMutation uses a readable fallback for blank error messages', async (t) => {
  for (const error of ['', '   ']) {
    await t.test(JSON.stringify(error), async (t) => {
      stubFetch(t, Response.json({ error }, { status: 400 }));
      await assert.rejects(apiMutation('/api/projects', { method: 'POST' }), {
        name: 'Error',
        message: 'Request failed',
      });
    });
  }
});

test('apiMutation uses a readable fallback for malformed error bodies', async (t) => {
  stubFetch(t, new Response('<html>Bad gateway</html>', {
    status: 502,
    headers: { 'Content-Type': 'text/html' },
  }));
  await assert.rejects(apiMutation('/api/projects', { method: 'POST' }), {
    name: 'Error',
    message: 'Request failed',
  });
});

test('apiFetch read behavior remains unchanged for non-OK responses', async (t) => {
  const response = Response.json({ error: 'Not found' }, { status: 404 });
  stubFetch(t, response);

  const result = await apiFetch('/api/projects/missing');

  assert.equal(result, response);
  assert.equal(result.status, 404);
  assert.deepEqual(await result.json(), { error: 'Not found' });
});
