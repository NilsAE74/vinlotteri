// Utvidet vinsøk: filtrene admin kan velge, og hvordan de blir til et søk mot
// Vinmonopolet. Ren modul uten sideeffekter, så den kan brukes både på klient og server.

import { CATEGORIES, type Category } from './wine-suggestions';
import type { WineSearchResult } from './wine-format';

export const COUNTRIES = [
  'Frankrike', 'Italia', 'Spania', 'Portugal', 'Tyskland', 'Østerrike', 'Ungarn', 'Hellas',
  'USA', 'Chile', 'Argentina', 'Sør-Afrika', 'Australia', 'New Zealand',
] as const;

export const SELECTIONS = { alle: 'Alle utvalg', basis: 'Basisutvalget', spesial: 'Spesialutvalget' } as const;
export type Selection = keyof typeof SELECTIONS;

export const SORTS = { relevans: 'Relevans', 'pris-stigende': 'Pris, lav–høy', 'pris-synkende': 'Pris, høy–lav' } as const;
export type Sort = keyof typeof SORTS;

export type WineSearchFilters = {
  category: Category | null;
  country: string | null; // Et av COUNTRIES
  minPrice: number | null;
  maxPrice: number | null;
  storeId: string | null; // Vinmonopolets butikknummer
  selection: Selection;
  onlyBottles: boolean; // Kun 75 cl glassflasker
  hideUsed: boolean; // Skjul viner som er loddet ut før
  sort: Sort;
};

export const DEFAULT_FILTERS: WineSearchFilters = {
  category: null,
  country: null,
  minPrice: null,
  maxPrice: null,
  storeId: null,
  selection: 'alle',
  onlyBottles: true,
  hideUsed: false,
  sort: 'relevans',
};

export type ExtendedSearchResult = WineSearchResult & {
  priceValue: number | null;
  selection: string | null; // F.eks. "Basisutvalget"
  usedBefore: boolean; // Har vært med i en tidligere runde (eller denne)
};

const price = (v: unknown) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 && n <= 100000 ? n : null;
};

// Rydder input fra klienten: ukjente verdier blir standardverdien
export function sanitizeFilters(input: Partial<WineSearchFilters> | undefined): WineSearchFilters {
  const f = input ?? {};
  let minPrice = price(f.minPrice);
  let maxPrice = price(f.maxPrice);
  if (minPrice && maxPrice && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];
  return {
    category: f.category && (CATEGORIES as readonly string[]).includes(f.category) ? f.category : null,
    country: f.country && (COUNTRIES as readonly string[]).includes(f.country) ? f.country : null,
    minPrice,
    maxPrice,
    storeId: f.storeId && /^\d+$/.test(f.storeId) ? f.storeId : null,
    selection: f.selection && f.selection in SELECTIONS ? f.selection : 'alle',
    onlyBottles: f.onlyBottles ?? true,
    hideUsed: !!f.hideUsed,
    sort: f.sort && f.sort in SORTS ? f.sort : 'relevans',
  };
}

// Om noen filtre som snevrer inn søket er valgt (da kan fritekst utelates)
export function hasNarrowingFilters(f: WineSearchFilters) {
  return !!(f.category || f.country || f.minPrice || f.maxPrice || f.storeId || f.selection !== 'alle');
}

// Facettverdien Vinmonopolet bruker for et land, f.eks. "Sør-Afrika" → "sør-afrika"
export function countryFacet(country: string) {
  return country.toLowerCase().replace(/\s+/g, '_');
}

// Bygger q-parameteren: "fritekst:relevance:facett:verdi:facett:verdi…".
// Utvalg legges ikke inn her: flere verdier i samme filter gir OG, så det
// håndteres med egne søk (se searchVinmonopolet).
export function buildFacetQuery(text: string, f: WineSearchFilters, opts: { withCountry: boolean }) {
  let q = `${text.trim()}:relevance`;
  if (f.category) q += `:mainCategory:${f.category}`;
  if (opts.withCountry && f.country) q += `:mainCountry:${countryFacet(f.country)}`;
  if (f.minPrice || f.maxPrice) q += `:priceValue:[${f.minPrice ?? 0} TO ${f.maxPrice ?? 100000}]`;
  if (f.onlyBottles) q += ':volumeRanges:75 - 99 cl:Emballasjetype:Glass';
  if (f.storeId) q += `:availableInStores:${f.storeId}`;
  return q;
}

// Siste kontroll på serveren av treffene (facettene er uoffisielle, så vi
// stoler ikke blindt på at de ble brukt), og sortering
export function filterAndSort(results: ExtendedSearchResult[], f: WineSearchFilters) {
  const out = results.filter(w => {
    if (f.country && w.country?.toLowerCase() !== f.country.toLowerCase()) return false;
    if (f.minPrice && (w.priceValue == null || w.priceValue < f.minPrice)) return false;
    if (f.maxPrice && (w.priceValue == null || w.priceValue > f.maxPrice)) return false;
    if (f.selection === 'basis' && w.selection !== 'Basisutvalget') return false;
    if (f.selection === 'spesial' && w.selection !== 'Spesialutvalg') return false;
    if (f.hideUsed && w.usedBefore) return false;
    return true;
  });
  if (f.sort !== 'relevans') {
    const dir = f.sort === 'pris-stigende' ? 1 : -1;
    // Viner uten pris havner sist uansett retning
    out.sort((a, b) =>
      a.priceValue == null ? 1 : b.priceValue == null ? -1 : dir * (a.priceValue - b.priceValue));
  }
  return out;
}
