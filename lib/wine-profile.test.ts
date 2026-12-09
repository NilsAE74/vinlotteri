import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeProfile } from './wine-profile.ts';

const c = (label: string, value: number) => ({ label, value, max: 12 });

test('kjente egenskaper får egne ord, i fast rekkefølge', () => {
  assert.equal(
    describeProfile([c('Garvestoffer', 3), c('Fylde', 10), c('Friskhet', 6)]),
    'fyldig, middels friskhet, lite garvestoffer',
  );
});

test('lav og middels fylde', () => {
  assert.equal(describeProfile([c('Fylde', 2)]), 'lett');
  assert.equal(describeProfile([c('Fylde', 7)]), 'middels fylde');
});

test('sødme og friskhet i ytterpunktene', () => {
  assert.equal(describeProfile([c('Friskhet', 11), c('Sødme', 1)]), 'frisk syre, tørr');
});

test('ukjent egenskap vises generisk', () => {
  assert.equal(describeProfile([c('Bitterhet', 5)]), 'bitterhet: middels');
});

test('ingen egenskaper gir null', () => {
  assert.equal(describeProfile([]), null);
});
