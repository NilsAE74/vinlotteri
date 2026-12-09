import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAiPicks, type Candidate, type Category, type Counts, type Pools } from './wine-suggestions.ts';

const w = (code: string, category: Category, priceValue: number): Candidate => ({
  code, name: code, price: null, country: null, district: null, volume: null, alcohol: null,
  imageUrl: null, url: null, category, priceValue, selection: null,
});

const shortlist: Pools = {
  rødvin: [w('r1', 'rødvin', 300), w('r2', 'rødvin', 250), w('r3', 'rødvin', 150)],
  hvitvin: [w('h1', 'hvitvin', 200), w('h2', 'hvitvin', 120)],
};
const counts: Counts = { rødvin: 2, hvitvin: 1 };
const picks = (...codes: string[]) => codes.map(code => ({ code, reason: code.toUpperCase() }));

test('gyldig valg innenfor budsjett beholdes, i kategorirekkefølge og synkende pris', () => {
  const res = applyAiPicks(picks('h1', 'r2', 'r1'), shortlist, counts, 800);
  assert.deepEqual(res?.wines.map(x => x.code), ['r1', 'r2', 'h1']);
  assert.deepEqual(res?.reasons, { r1: 'R1', r2: 'R2', h1: 'H1' });
});

test('varenummer utenfor kortlisten gir null', () => {
  assert.equal(applyAiPicks(picks('r1', 'x9', 'h1'), shortlist, counts, 800), null);
});

test('duplikat gir null', () => {
  assert.equal(applyAiPicks(picks('r1', 'r1', 'h1'), shortlist, counts, 800), null);
});

test('feil antall per type gir null', () => {
  assert.equal(applyAiPicks(picks('r1', 'h1', 'h2'), shortlist, counts, 800), null);
});

test('over budsjett repareres med billigste ledige i samme type; innbyttet mister begrunnelsen', () => {
  // r1+r2+h1 = 750 > 650 → r1 (300) byttes med r3 (150) → 600
  const res = applyAiPicks(picks('r1', 'r2', 'h1'), shortlist, counts, 650);
  assert.deepEqual(res?.wines.map(x => x.code), ['r2', 'r3', 'h1']);
  assert.deepEqual(res?.reasons, { r2: 'R2', h1: 'H1' });
});

test('kan ikke repareres gir null', () => {
  assert.equal(applyAiPicks(picks('r1', 'r2', 'h1'), shortlist, counts, 300), null);
});
