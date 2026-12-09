'use client';

import { useEffect, useState, useTransition } from 'react';
import { Search, Wine, Plus, Trash2, Check, Sparkles, RefreshCw, BadgeCheck, SlidersHorizontal } from 'lucide-react';
import {
  searchVinmonopolet,
  getVinmonopoletStores,
  type VmpStore,
  addWine,
  updateWine,
  deleteWine,
  regenerateRoundSummary,
  updateRoundSummary,
  setWinesConfirmed,
  type ExtendedSearchResult,
} from '@/lib/admin-actions';
import { formatWine } from '@/lib/wine-format';
import { CATEGORIES, CATEGORY_LABELS, type Category } from '@/lib/wine-suggestions';
import {
  COUNTRIES,
  DEFAULT_FILTERS,
  SELECTIONS,
  SORTS,
  hasNarrowingFilters,
  type Selection,
  type Sort,
  type WineSearchFilters,
} from '@/lib/wine-search';

type WineItem = {
  id: number;
  info: string;
  imageUrl: string | null;
  productCode: string | null;
};

const inputClass =
  'wine-card-bg wine-text border border-[#722F37]/50 rounded-lg px-3 py-2 outline-none focus:border-[#D4AF37]';
const buttonClass =
  'px-4 py-2 bg-[#722F37] text-[#D4AF37] rounded-lg flex items-center gap-2 disabled:opacity-50';

export default function WineListEditor({
  wines,
  summary,
  confirmed,
}: {
  wines: WineItem[];
  summary: string | null;
  confirmed: boolean;
}) {
  return (
    <div className="space-y-6">
      <ConfirmStatus confirmed={confirmed} hasWines={wines.length > 0} />

      {wines.length > 0 ? (
        <ol className="space-y-3">
          {wines.map((wine, i) => (
            <WineRow key={wine.id} wine={wine} index={i} />
          ))}
        </ol>
      ) : (
        <p className="wine-text-subtle text-sm">Ingen flasker lagt til ennå.</p>
      )}

      <RoundSummary summary={summary} canGenerate={wines.some(w => w.productCode)} />

      <AddWine />
    </div>
  );
}

// En flaske i listen: kan redigeres og slettes
function WineRow({ wine, index }: { wine: WineItem; index: number }) {
  const [info, setInfo] = useState(wine.info);
  const [isPending, startTransition] = useTransition();
  const isDirty = info.trim() !== wine.info;

  return (
    <li className="flex gap-3 items-start wine-border-faint border-b pb-3 last:border-0">
      <div className="text-[#D4AF37] font-mono text-sm pt-2 w-6 shrink-0">{index + 1}.</div>
      {wine.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={wine.imageUrl} alt="" className="w-12 h-12 object-contain shrink-0" />
      ) : (
        <Wine className="w-12 h-12 p-3 text-[#722F37] shrink-0" />
      )}
      <textarea
        value={info}
        onChange={e => setInfo(e.target.value)}
        rows={2}
        className={`flex-1 min-w-0 text-sm ${inputClass}`}
      />
      <div className="flex flex-col gap-1 shrink-0">
        {isDirty && (
          <button
            type="button"
            title="Lagre endring"
            disabled={isPending}
            onClick={() => startTransition(async () => { await updateWine(wine.id, info); })}
            className="p-1 text-green-500 hover:text-green-400 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          title="Fjern"
          disabled={isPending}
          onClick={() => startTransition(async () => { await deleteWine(wine.id); })}
          className="p-1 wine-text-subtle hover:text-red-500 disabled:opacity-30"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </li>
  );
}

// Status for ukens viner: forslag eller bekreftet. Før bekreftelse vises
// vinene som forslag på forsiden.
function ConfirmStatus({ confirmed, hasWines }: { confirmed: boolean; hasWines: boolean }) {
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  function set(value: boolean) {
    startTransition(async () => {
      const res = await setWinesConfirmed(value);
      setError(res.success ? '' : res.message ?? 'Noe gikk galt');
    });
  }

  return (
    <div
      className={`rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center gap-3 ${
        confirmed ? 'border-green-700 bg-green-900/20' : 'border-[#D4AF37]/60 bg-[#D4AF37]/10'
      }`}
    >
      <div className="flex-1 text-sm">
        {confirmed ? (
          <p className="text-green-500 font-semibold flex items-center gap-2">
            <BadgeCheck className="w-4 h-4" /> Bekreftet – vinene er de riktige
          </p>
        ) : (
          <p className="text-[#D4AF37] font-semibold">Forslag – ikke bekreftet ennå</p>
        )}
        <p className="wine-text-subtle text-xs mt-0.5">
          {confirmed
            ? 'Legger du til eller fjerner en vin, blir listen et forslag igjen.'
            : 'Forsiden viser vinene som et forslag til du bekrefter, f.eks. når de er kjøpt.'}
        </p>
        {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
      </div>
      {confirmed ? (
        <button
          type="button"
          disabled={isPending}
          onClick={() => set(false)}
          className="text-xs wine-text-subtle hover:text-[#D4AF37] disabled:opacity-50 shrink-0"
        >
          Angre bekreftelse
        </button>
      ) : (
        <button
          type="button"
          disabled={isPending || !hasWines}
          onClick={() => set(true)}
          className={`${buttonClass} justify-center shrink-0`}
        >
          <BadgeCheck className="w-4 h-4" /> {isPending ? 'Bekrefter…' : 'Bekreft ukens viner'}
        </button>
      )}
    </div>
  );
}

// AI-oppsummeringen av ukens viner (vises på forsiden): kan redigeres eller
// lages på nytt. Lages automatisk når viner legges til eller fjernes.
function RoundSummary({ summary, canGenerate }: { summary: string | null; canGenerate: boolean }) {
  const [text, setText] = useState(summary ?? '');
  const [synced, setSynced] = useState(summary);
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  // Ny oppsummering fra serveren (etter endringer i vinlisten) erstatter teksten i feltet
  if (summary !== synced) {
    setSynced(summary);
    setText(summary ?? '');
  }
  const isDirty = text.trim() !== (summary ?? '');

  if (!canGenerate && !summary) return null; // Ingen viner med fakta å bygge på

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs uppercase tracking-wider text-[#D4AF37] flex items-center gap-1">
          <Sparkles className="w-3 h-3" /> Ukens oppsummering (AI)
        </span>
        <div className="flex gap-3 text-xs">
          {isDirty && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => startTransition(async () => {
                const res = await updateRoundSummary(text);
                setError(res.success ? '' : res.message ?? 'Noe gikk galt');
              })}
              className="text-green-500 hover:text-green-400 disabled:opacity-50"
            >
              Lagre
            </button>
          )}
          {canGenerate && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => startTransition(async () => {
                const res = await regenerateRoundSummary();
                setError(res.success ? '' : res.message ?? 'Noe gikk galt');
              })}
              className="wine-text-subtle hover:text-[#D4AF37] disabled:opacity-50 flex items-center gap-1"
            >
              <RefreshCw className={`w-3 h-3 ${isPending ? 'animate-spin' : ''}`} />
              {summary ? 'Lag ny' : 'Lag oppsummering'}
            </button>
          )}
        </div>
      </div>
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        rows={4}
        placeholder="Ingen oppsummering ennå"
        className={`w-full text-sm italic ${inputClass}`}
      />
      <p className="text-xs wine-text-subtle">Lages på nytt automatisk når du legger til eller fjerner viner.</p>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

// Søk på Vinmonopolet og legg til treff, eller skriv inn manuelt.
// «Utvidet søk» gir filtre på kategori, land, pris, butikk og utvalg.
function AddWine() {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<WineSearchFilters>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [stores, setStores] = useState<VmpStore[]>([]);
  const [results, setResults] = useState<ExtendedSearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [manual, setManual] = useState('');
  const [status, setStatus] = useState('');
  const [isSearching, startSearch] = useTransition();
  const [isAdding, startAdd] = useTransition();

  // Butikklisten hentes først når utvidet søk åpnes
  useEffect(() => {
    if (showFilters && stores.length === 0) getVinmonopoletStores().then(setStores);
  }, [showFilters, stores.length]);

  const activeFilters = showFilters ? filters : DEFAULT_FILTERS;
  const canSearch = query.trim().length >= 2 || hasNarrowingFilters(activeFilters);

  function update(patch: Partial<WineSearchFilters>) {
    setFilters(f => ({ ...f, ...patch }));
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    startSearch(async () => {
      setResults(await searchVinmonopolet(query, activeFilters));
      setSearched(true);
    });
  }

  function add(info: string, imageUrl: string | null, productCode: string | null = null) {
    startAdd(async () => {
      const res = await addWine(info, imageUrl, productCode);
      setStatus(res.success ? '' : res.message ?? 'Noe gikk galt');
      if (res.success) {
        setResults([]);
        setSearched(false);
        setQuery('');
        setManual('');
      }
    });
  }

  const numberValue = (v: string) => (v === '' ? null : Math.max(0, Math.floor(Number(v)) || 0) || null);

  return (
    <div className="space-y-3 pt-4 border-t border-[#722F37]/30">
      <form onSubmit={handleSearch} className="space-y-3">
        <div className="flex gap-2">
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={showFilters ? 'Fritekst, f.eks. «pinot noir» eller «chablis» (valgfritt)' : 'Søk på Vinmonopolet, f.eks. «fontanafredda barolo»'}
            className={`flex-1 min-w-0 ${inputClass}`}
          />
          <button type="submit" disabled={isSearching || !canSearch} className={buttonClass}>
            <Search className="w-4 h-4" /> {isSearching ? 'Søker…' : 'Søk'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowFilters(v => !v)}
          aria-expanded={showFilters}
          className="text-xs wine-text-subtle hover:text-[#D4AF37] flex items-center gap-1"
        >
          <SlidersHorizontal className="w-3 h-3" /> {showFilters ? 'Skjul utvidet søk' : 'Utvidet søk'}
        </button>

        {showFilters && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm p-3 rounded-lg border border-[#722F37]/30">
            <label className="flex flex-col gap-1">
              <span className="wine-text-muted text-xs">Type</span>
              <select
                value={filters.category ?? ''}
                onChange={e => update({ category: (e.target.value || null) as Category | null })}
                className={inputClass}
              >
                <option value="">Alle</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="wine-text-muted text-xs">Land</span>
              <select
                value={filters.country ?? ''}
                onChange={e => update({ country: e.target.value || null })}
                className={inputClass}
              >
                <option value="">Alle</option>
                {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="wine-text-muted text-xs">Utvalg</span>
              <select
                value={filters.selection}
                onChange={e => update({ selection: e.target.value as Selection })}
                className={inputClass}
              >
                {Object.entries(SELECTIONS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="wine-text-muted text-xs">Pris fra (kr)</span>
              <input
                type="number" min={0} step={10} inputMode="numeric"
                value={filters.minPrice ?? ''}
                onChange={e => update({ minPrice: numberValue(e.target.value) })}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="wine-text-muted text-xs">Pris til (kr)</span>
              <input
                type="number" min={0} step={10} inputMode="numeric"
                value={filters.maxPrice ?? ''}
                onChange={e => update({ maxPrice: numberValue(e.target.value) })}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="wine-text-muted text-xs">Sortering</span>
              <select
                value={filters.sort}
                onChange={e => update({ sort: e.target.value as Sort })}
                className={inputClass}
              >
                {Object.entries(SORTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 col-span-2 sm:col-span-3">
              <span className="wine-text-muted text-xs">På lager i butikk</span>
              <select
                value={filters.storeId ?? ''}
                onChange={e => update({ storeId: e.target.value || null })}
                className={inputClass}
              >
                <option value="">Alle butikker / nettbutikk</option>
                {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 col-span-2 sm:col-span-3 wine-text-muted">
              <input
                type="checkbox"
                checked={filters.onlyBottles}
                onChange={e => update({ onlyBottles: e.target.checked })}
                className="accent-[#D4AF37]"
              />
              Kun 75 cl glassflasker
            </label>
            <label className="flex items-center gap-2 col-span-2 sm:col-span-3 wine-text-muted">
              <input
                type="checkbox"
                checked={filters.hideUsed}
                onChange={e => update({ hideUsed: e.target.checked })}
                className="accent-[#D4AF37]"
              />
              Skjul viner vi har loddet ut før
            </label>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="text-xs wine-text-subtle hover:text-[#D4AF37] text-left col-span-2 sm:col-span-3"
            >
              Nullstill filtre
            </button>
          </div>
        )}
      </form>

      {results.length > 0 && (
        <ul className="max-h-96 overflow-y-auto border border-[#722F37]/30 rounded-lg">
          {results.map(w => (
            <li key={w.code}>
              <button
                type="button"
                disabled={isAdding}
                onClick={() => add(formatWine(w), w.imageUrl, w.code)}
                className="w-full flex items-center gap-3 p-2 text-left hover:bg-[#722F37]/20 wine-border-faint border-b disabled:opacity-50"
              >
                {w.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={w.imageUrl} alt="" className="w-10 h-10 object-contain" />
                ) : (
                  <Wine className="w-10 h-10 p-2 text-[#722F37]" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="wine-text text-sm font-semibold truncate">{w.name}</div>
                  <div className="wine-text-subtle text-xs">
                    {[w.country, w.district, w.price, w.selection].filter(Boolean).join(' · ')}
                  </div>
                  {w.usedBefore && <div className="text-xs text-[#D4AF37]">Loddet ut før</div>}
                </div>
                <Plus className="w-4 h-4 text-[#D4AF37] shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {searched && results.length === 0 && !isSearching && (
        <p className="wine-text-subtle text-sm">
          Ingen treff.{showFilters ? ' Prøv med færre filtre, eller' : ''} skriv inn infoen selv under.
        </p>
      )}

      <form
        onSubmit={e => { e.preventDefault(); add(manual, null); }}
        className="flex gap-2"
      >
        <input
          value={manual}
          onChange={e => setManual(e.target.value)}
          placeholder="…eller skriv inn flasken manuelt"
          className={`flex-1 min-w-0 ${inputClass}`}
        />
        <button type="submit" disabled={isAdding || !manual.trim()} className={buttonClass}>
          <Plus className="w-4 h-4" /> Legg til
        </button>
      </form>
      {status && <p className="text-sm text-red-500">{status}</p>}
    </div>
  );
}
