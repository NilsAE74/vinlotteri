import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseShortlist, parsePicks } from './ai-wine-parse.ts';

test('kortliste godtar varenumre skrevet som tall', () => {
  assert.deepEqual(parseShortlist('{"rødvin": [3377901, "67801"]}'), { rødvin: ['3377901', '67801'] });
});

test('kortliste kuttes til 10 per type', () => {
  const codes = Array.from({ length: 12 }, (_, i) => String(i));
  assert.equal(parseShortlist(JSON.stringify({ hvitvin: codes }))?.hvitvin?.length, 10);
});

test('ugyldig JSON gir null', () => {
  assert.equal(parseShortlist('ikke json'), null);
  assert.equal(parsePicks(null), null);
});

test('valg godtar varenummer som tall og kutter begrunnelsen', () => {
  const res = parsePicks(JSON.stringify({ picks: [{ code: 67801, reason: ' ' + 'x'.repeat(400) }] }));
  assert.equal(res?.[0].code, '67801');
  assert.equal(res?.[0].reason.length, 300);
});
