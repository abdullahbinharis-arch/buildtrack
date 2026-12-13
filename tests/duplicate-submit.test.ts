import test from 'node:test';
import assert from 'node:assert/strict';
import { submitWithDuplicateCheck } from '../lib/find-duplicates.ts';

const rows = [{ id: 'existing', date: '2026-12-13', amount: 100 }];
const candidate = { date: '2026-12-13', amount: 100 };

test('duplicate-free submission runs immediately without prompting', async () => {
  let saves = 0;
  let prompts = 0;

  await submitWithDuplicateCheck(
    [],
    candidate,
    undefined,
    async () => { saves += 1; },
    () => { prompts += 1; },
  );

  assert.equal(saves, 1);
  assert.equal(prompts, 0);
});

test('duplicate confirmation propagates save failures to the form', async () => {
  let prompt: { proceed: () => void; cancel: () => void } | undefined;
  const submission = submitWithDuplicateCheck(
    rows,
    candidate,
    undefined,
    async () => { throw new Error('Selected owner does not belong to this project'); },
    (_match, next) => { prompt = next; },
  );
  const rejection = assert.rejects(submission, /Selected owner does not belong to this project/);

  assert.ok(prompt);
  prompt.proceed();
  await rejection;
});

test('duplicate cancellation resolves without saving', async () => {
  let prompt: { proceed: () => void; cancel: () => void } | undefined;
  let saves = 0;
  const submission = submitWithDuplicateCheck(
    rows,
    candidate,
    undefined,
    async () => { saves += 1; },
    (_match, next) => { prompt = next; },
  );

  assert.ok(prompt);
  prompt.cancel();
  await submission;
  assert.equal(saves, 0);
});
