// Vinprofil på vanlig norsk fra Vinmonopolets egenskaper (verdi 1–12), f.eks.
// «fyldig, frisk syre, lite garvestoffer». Ren modul uten sideeffekter.

import type { WineDetails } from './wine-details-map';

// Ord for lav (1–4), middels (5–8) og høy (9–12) verdi
const WORDS: Record<string, [string, string, string]> = {
  fylde: ['lett', 'middels fylde', 'fyldig'],
  friskhet: ['lite friskhet', 'middels friskhet', 'frisk syre'],
  garvestoffer: ['lite garvestoffer', 'middels garvestoffer', 'mye garvestoffer'],
  sødme: ['tørr', 'halvtørr', 'søt'],
};
const ORDER = Object.keys(WORDS);

const level = (value: number) => (value <= 4 ? 0 : value <= 8 ? 1 : 2);

export function describeProfile(characteristics: WineDetails['characteristics']): string | null {
  const parts = characteristics
    .map(c => ({ key: c.label.toLowerCase(), value: c.value }))
    .sort((a, b) => rank(a.key) - rank(b.key)) // Stabil: ukjente beholder rekkefølgen
    .map(({ key, value }) =>
      WORDS[key] ? WORDS[key][level(value)] : `${key}: ${['lite', 'middels', 'mye'][level(value)]}`);
  return parts.length ? parts.join(', ') : null;
}

function rank(key: string) {
  const i = ORDER.indexOf(key);
  return i === -1 ? ORDER.length : i;
}
