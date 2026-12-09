import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelTimeout } from './gemini.ts';

test('tidsfrist per modell er det minste av maks og tiden som er igjen', () => {
  assert.equal(modelTimeout(15_000, 100_000, 50_000), 15_000);
  assert.equal(modelTimeout(15_000, 58_000, 50_000), 8_000);
});

test('under 2 s igjen gir null (ikke prøv flere modeller)', () => {
  assert.equal(modelTimeout(15_000, 51_500, 50_000), null);
});

test('uten frist brukes maks', () => {
  assert.equal(modelTimeout(15_000, undefined, 50_000), 15_000);
});
