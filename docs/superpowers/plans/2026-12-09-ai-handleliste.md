# AI-forslag i handlelisten – implementeringsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Handlelisten kan lage hele ukens utvalg med Gemini ut fra et fritekstønske, med vinprofil og én setning begrunnelse per flaske, og faller tilbake til tilfeldig forslag når AI svikter.

**Architecture:** Ny server action `suggestWinesWithAI` gjenbruker kandidathentingen fra `suggestWines`, lar Gemini lage en kortliste (kall 1), henter detaljer for kortlisten, lar Gemini velge (kall 2), og sjekker/reparerer svaret med en ren funksjon i `lib/wine-suggestions.ts`. Vinprofilen lages av en ren funksjon fra Vinmonopolets tall. Gemini-kallet trekkes ut til en felles hjelper som også `ai-comment.ts` bruker.

**Tech Stack:** Next.js 16 server actions, React 19 (React Compiler), Zod, Gemini REST v1beta, Node 26 `node --test` med innebygd TypeScript-stripping.

**Spec:** `docs/superpowers/specs/2026-12-09-ai-handleliste-design.md`

## Global Constraints

- UI-tekst og kodekommentarer på norsk bokmål.
- Ingen nye avhengigheter. Zod finnes allerede.
- Ingen `'use server'` i nye `lib/`-moduler; bare `lib/admin-actions.ts` eksponerer actions, og hver ny action starter med `if (!(await isAdmin()))`.
- `GEMINI_API_KEY` er valgfri. Uten den: AI-knappen deaktivert med forklaring, «Tilfeldig forslag» virker som før. Nøkkelen sendes aldri til klienten.
- Ønsket: trimmet, maks 300 tegn.
- Kortliste: opptil 10 varenumre per type, minst `antall × 2` når poolen tillater.
- Begrunnelse: én setning, maks ca. 25 ord, kuttes til 300 tegn på serveren.
- Gemini per kall: timeout 15 s, maks 2 modeller. `maxDuration = 60` på `app/admin/page.tsx`.
- Ingen Tailwind-klasser med `var(--…)`; bruk eksisterende `wine-*`-klasser og hardkodet gull/burgunder som i komponenten i dag.
- Begrunnelser lagres ikke og vises bare i admin.

## Review Focus

1. Gemini svarer med varenumre utenfor kortlisten, duplikater eller feil antall per type → skal gi fallback, aldri et ugyldig utvalg (tester i Task 2).
2. Gemini velger over budsjett → reparasjon med billigere flasker fra kortlisten, ellers fallback (tester i Task 2).
3. Musserende/hvit uten garvestoffer eller helt uten egenskaper → profilen viser bare det som finnes, eller ingenting (tester i Task 1).
4. Gemini nede, treg eller uten nøkkel → svar innen ca. 45 s med tilfeldig forslag og en melding (manuell sjekk i Task 4: kjør uten `GEMINI_API_KEY`).
5. Tomt ønske → AI lager et variert og trygt utvalg, ingen feilmelding (manuell sjekk i Task 5).

---

### Task 1: Vinprofil på vanlig norsk + testoppsett

**Files:**
- Create: `lib/wine-profile.ts`
- Create: `lib/wine-profile.test.ts`
- Modify: `package.json` (script `test`)
- Modify: `tsconfig.json` (`"allowImportingTsExtensions": true`, så testfilene kan importere `./x.ts` og `next build` fortsatt typesjekker)
- Modify: `CLAUDE.md` (Commands: `npm run test`; erstatt «There is no test suite» med at rene moduler i `lib/` har `*.test.ts` kjørt med `node --test`; legg `lib/wine-profile.ts` under Pure modules)

**Interfaces:**
- Consumes: `WineDetails['characteristics']` fra `lib/wine-details-map.ts` (`{ label: string; value: number; max: number }[]`, verdi 1–12). Kun `import type`.
- Produces: `describeProfile(characteristics: WineDetails['characteristics']): string | null`

- [ ] **Step 1: Legg til test-script**

`"test": "node --test lib/*.test.ts"` i `package.json`, og `allowImportingTsExtensions` i `tsconfig.json`.

- [ ] **Step 2: Skriv feilende tester i `lib/wine-profile.test.ts`**

```ts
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
```

- [ ] **Step 3: Kjør og se at de feiler**

Run: `npm run test`
Expected: FAIL (`Cannot find module` / `describeProfile` finnes ikke)

- [ ] **Step 4: Implementer `describeProfile` i `lib/wine-profile.ts`**

Nivå: 1–4 lav, 5–8 middels, 9–12 høy. Ord (matcher labels uten hensyn til store/små bokstaver):

| Egenskap | lav | middels | høy |
|---|---|---|---|
| Fylde | lett | middels fylde | fyldig |
| Friskhet | lite friskhet | middels friskhet | frisk syre |
| Garvestoffer | lite garvestoffer | middels garvestoffer | mye garvestoffer |
| Sødme | tørr | halvtørr | søt |

Rekkefølge: Fylde, Friskhet, Garvestoffer, Sødme, så ukjente i opprinnelig rekkefølge som `<label i små bokstaver>: lite|middels|mye`. Sammenføyd med `', '`. Kommentarlinje øverst: ren modul.

- [ ] **Step 5: Kjør testene**

Run: `npm run test`
Expected: 5 pass, 0 fail

- [ ] **Step 6: Commit**

```bash
git add lib/wine-profile.ts lib/wine-profile.test.ts package.json tsconfig.json CLAUDE.md
git commit -m "Vinprofil på vanlig norsk fra Vinmonopolets egenskaper"
```

---

### Task 2: Sjekk og budsjettreparasjon av AI-valget

**Files:**
- Modify: `lib/wine-suggestions.ts` (ny eksport nederst)
- Create: `lib/wine-suggestions.test.ts`

**Interfaces:**
- Consumes: eksisterende `Candidate`, `Pools`, `Counts`, `CATEGORIES`, `totalPrice` i samme fil.
- Produces:
  ```ts
  export type AiPick = { code: string; reason: string };
  export function applyAiPicks(
    picks: AiPick[], shortlist: Pools, counts: Counts, budget: number,
  ): { wines: Candidate[]; reasons: Record<string, string> } | null
  ```

- [ ] **Step 1: Skriv feilende tester i `lib/wine-suggestions.test.ts`**

Hjelper `w(code, category, priceValue)` som lager en `Candidate` med ellers `null`-felt. Kortliste: rødvin `r1` 300, `r2` 250, `r3` 150; hvitvin `h1` 200, `h2` 120. `counts = { rødvin: 2, hvitvin: 1 }`.

```ts
test('gyldig valg innenfor budsjett beholdes, i kategorirekkefølge og synkende pris', () => {
  const res = applyAiPicks([{ code: 'h1', reason: 'H' }, { code: 'r2', reason: 'B' }, { code: 'r1', reason: 'A' }], shortlist, counts, 800);
  assert.deepEqual(res?.wines.map(x => x.code), ['r1', 'r2', 'h1']);
  assert.deepEqual(res?.reasons, { r1: 'A', r2: 'B', h1: 'H' });
});
test('varenummer utenfor kortlisten gir null', () => {
  assert.equal(applyAiPicks([{ code: 'r1', reason: '' }, { code: 'x9', reason: '' }, { code: 'h1', reason: '' }], shortlist, counts, 800), null);
});
test('duplikat gir null', () => {
  assert.equal(applyAiPicks([{ code: 'r1', reason: '' }, { code: 'r1', reason: '' }, { code: 'h1', reason: '' }], shortlist, counts, 800), null);
});
test('feil antall per type gir null', () => {
  assert.equal(applyAiPicks([{ code: 'r1', reason: '' }, { code: 'h1', reason: '' }, { code: 'h2', reason: '' }], shortlist, counts, 800), null);
});
test('over budsjett repareres med billigste ledige i samme type; innbyttet mister begrunnelsen', () => {
  // r1+r2+h1 = 750 > 650 → r1 (300) byttes med r3 (150) → 600
  const res = applyAiPicks([{ code: 'r1', reason: 'A' }, { code: 'r2', reason: 'B' }, { code: 'h1', reason: 'H' }], shortlist, counts, 650);
  assert.deepEqual(res?.wines.map(x => x.code), ['r2', 'r3', 'h1']);
  assert.deepEqual(res?.reasons, { r2: 'B', h1: 'H' });
});
test('kan ikke repareres gir null', () => {
  assert.equal(applyAiPicks([{ code: 'r1', reason: '' }, { code: 'r2', reason: '' }, { code: 'h1', reason: '' }], shortlist, counts, 300), null);
});
```

- [ ] **Step 2: Kjør og se at de feiler**

Run: `npm run test`
Expected: FAIL (`applyAiPicks` finnes ikke)

- [ ] **Step 3: Implementer `applyAiPicks`**

Valider: hver kode finnes i `shortlist` (slå opp på tvers av typer), ingen duplikater, antall per type = `counts`. Reparasjon:

```
så lenge total > budget:
  for valgte sortert på pris synkende:
    kandidat = billigste i samme type i shortlist, ikke valgt, pris < valgtes pris
    hvis funnet: bytt, slett begrunnelsen for den utbyttede, start løkka på nytt
  ingen bytte mulig → return null
```

Returner som `pickCombination`: typer i `CATEGORIES`-rekkefølge, synkende pris innen type. `reasons` har bare koder som fortsatt er valgt og kom fra Gemini.

- [ ] **Step 4: Kjør testene**

Run: `npm run test`
Expected: alle pass (Task 1 + 6 nye)

- [ ] **Step 5: Commit**

```bash
git add lib/wine-suggestions.ts lib/wine-suggestions.test.ts
git commit -m "Sjekk og budsjettreparasjon av AI-valgte viner"
```

---

### Task 3: Felles Gemini-hjelper og AI-velger

**Files:**
- Create: `lib/gemini.ts`
- Modify: `lib/ai-comment.ts` (bruk `geminiGenerate`; fjern egen `models()`/fetch-løkke, behold prompt og oppførsel: 20 s timeout, alle modeller)
- Create: `lib/ai-wine-picker.ts`
- Modify: `CLAUDE.md` (Plain server modules: `lib/gemini.ts`, `lib/ai-wine-picker.ts`)

**Interfaces:**
- Consumes: `Candidate`, `Pools`, `Counts`, `Category`, `AiPick` fra `lib/wine-suggestions.ts`; `WineDetails` fra `lib/wine-details-map.ts`.
- Produces:
  ```ts
  // lib/gemini.ts
  export function geminiConfigured(): boolean
  export async function geminiGenerate(opts: {
    system: string; prompt: string;
    json?: boolean;              // responseMimeType: 'application/json'
    timeoutMs?: number;          // standard 20_000
    maxModels?: number;          // standard: alle
  }): Promise<string | null>
  // lib/ai-wine-picker.ts
  export async function aiShortlist(pools: Pools, counts: Counts, wish: string): Promise<Partial<Record<Category, string[]>> | null>
  export async function aiPick(input: {
    shortlist: Pools; details: Record<string, WineDetails>; counts: Counts; budget: number; wish: string;
  }): Promise<AiPick[] | null>
  ```

- [ ] **Step 1: Lag `lib/gemini.ts`**

Flytt modellisten (`GEMINI_MODEL`, `gemini-flash-lite-latest`, `gemini-2.5-flash`, `gemini-flash-latest`, med samme navnesjekk) og fetch-løkka fra `ai-comment.ts`. Returnerer tekst eller `null`; logger som i dag, aldri nøkkelen. `geminiConfigured()` = `!!process.env.GEMINI_API_KEY`.

- [ ] **Step 2: Bytt `ai-comment.ts` over til `geminiGenerate`**

`generateWeeklySummary` beholder signatur, prompt, `slice(0, 1000)` og advarselen når nøkkel mangler.

- [ ] **Step 3: Lag `lib/ai-wine-picker.ts`**

Begge funksjoner: `geminiGenerate({ json: true, timeoutMs: 15_000, maxModels: 2 })`, `JSON.parse` i try, Zod-skjema, `null` ved alt som feiler. Ønsket og vinene sendes som `JSON.stringify` i prompten (data, ikke instruksjoner).

- `aiShortlist` system-prompt (norsk): du er vinkyndig og hjelper en kollega uten vinkunnskap; velg per type opptil 10 varenumre fra listen som passer ønsket best (tomt ønske: variert, trygt utvalg folk flest liker); bruk bare varenumre fra listen; svar kun med JSON `{ "rødvin": ["…"], … }`. Data per vin: `code, name, district, country, priceValue`. Skjema: `z.record(z.enum(CATEGORIES), z.array(z.string()).max(10))`.
- `aiPick` system-prompt (norsk): velg nøyaktig antall per type, total pris ≤ budsjett; skriv én setning (maks 25 ord) per flaske om hvorfor den passer ønsket, bygget **bare** på faktaene; ikke finn på årgang, karakterer eller smak; svar kun med JSON `{ "picks": [{ "code": "…", "reason": "…" }] }`. Data per vin: `code, kategori, pris, navn`, fakta uten `Pris` og uten produsent som slutter på AS/ASA (gjenbruk `isUsefulFact`: eksporter den fra `ai-comment.ts`), egenskaper, notater, `passerTil`. Skjema: `z.object({ picks: z.array(z.object({ code: z.string(), reason: z.string() })) })`; kutt `reason` til 300 tegn.

- [ ] **Step 4: Verifiser**

Run: `npm run lint` og `npm run build`
Expected: begge uten feil

- [ ] **Step 5: Commit**

```bash
git add lib/gemini.ts lib/ai-comment.ts lib/ai-wine-picker.ts CLAUDE.md
git commit -m "Felles Gemini-hjelper og AI-velger for handlelisten"
```

---

### Task 4: Server action `suggestWinesWithAI`

**Files:**
- Modify: `lib/admin-actions.ts` (rundt `suggestWines`, linje ~409–472)
- Modify: `app/admin/page.tsx` (`export const maxDuration = 60`)
- Modify: `CLAUDE.md` (nevn `suggestWinesWithAI` i listen over admin-actions)

**Interfaces:**
- Consumes: `aiShortlist`, `aiPick` (Task 3), `applyAiPicks` (Task 2), `describeProfile` (Task 1), eksisterende `fetchWineDetails`, `fetchCandidates`, `priceWindow`, `pickCombination`.
- Produces:
  ```ts
  export type WineProfile = { profile: string | null; pairings: string[] };
  export type AiSuggestionInput = SuggestionInput & { wish: string };
  export type AiSuggestionResult =
    | { success: true; wines: Candidate[]; pools: Pools; excludedCount: number;
        reasons: Record<string, string>; profiles: Record<string, WineProfile>; aiUsed: boolean; note: string }
    | { success: false; message: string };
  export async function suggestWinesWithAI(input: AiSuggestionInput): Promise<AiSuggestionResult>
  ```

- [ ] **Step 1: Trekk ut felles kandidathenting**

Privat `loadCandidatePools(input: SuggestionInput): Promise<{ success: true; pools: Pools; counts: Counts; budget: number; excludedCount: number } | { success: false; message: string }>` med all validering og feilmeldinger fra dagens `suggestWines` (budsjett, 1–10 flasker, prisvindu, brukte viner, Vinmonopolet-feil, for få kandidater). `suggestWines` bruker den og oppfører seg som før.

- [ ] **Step 2: Implementer `suggestWinesWithAI`**

1. `isAdmin`-sjekk; `wish = String(input.wish ?? '').trim().slice(0, 300)`; `loadCandidatePools`.
2. `aiShortlist`. Kortliste per type: AI-kodene som finnes i poolen (AI-rekkefølge, uten duplikater), fylt opp med tilfeldige fra poolen til `min(pool.length, antall × 2)` hvis den er kortere. Ved `null`: `min(pool.length, 10)` tilfeldige fra poolen.
3. `fetchWineDetails` for alle i kortlisten med `Promise.all`; `null` hoppes over. `profiles[code] = { profile: describeProfile(d.characteristics), pairings: d.pairings }`.
4. `aiPick` → `applyAiPicks(picks, shortlist, counts, budget)`.
5. Treff: `aiUsed: true`, `note: ''`. Ellers `pickCombination(shortlist, …) ?? pickCombination(pools, …)`; `aiUsed: false`, `reasons: {}`, `note: 'AI var ikke tilgjengelig nå, så dette er et tilfeldig forslag.'` (uten nøkkel: `'AI er ikke satt opp (GEMINI_API_KEY mangler), så dette er et tilfeldig forslag.'`). Ingen kombinasjon: samme feilmelding som `suggestWines`.
6. Returner `pools: shortlist` når fallback brukte kortlisten, ellers hele poolen.

- [ ] **Step 3: `maxDuration`**

`export const maxDuration = 60;` i `app/admin/page.tsx` med kommentar om at AI-forslaget gjør flere nettkall.

- [ ] **Step 4: Verifiser**

Run: `npm run lint`, `npm run build`, `npm run test`
Expected: alle uten feil

- [ ] **Step 5: Commit**

```bash
git add lib/admin-actions.ts app/admin/page.tsx CLAUDE.md
git commit -m "Server action for AI-forslag i handlelisten"
```

---

### Task 5: UI i handlelisten

**Files:**
- Modify: `src/components/WineShoppingPlanner.tsx`
- Modify: `app/admin/page.tsx` (send `aiAvailable={geminiConfigured()}`)

**Interfaces:**
- Consumes: `suggestWinesWithAI`, `AiSuggestionResult`, `WineProfile` (Task 4); `geminiConfigured` (Task 3); eksisterende `suggestWines`, `swapWine`.
- Produces: `WineShoppingPlanner({ hasActiveRound, aiAvailable }: { hasActiveRound: boolean; aiAvailable: boolean })`

- [ ] **Step 1: Ønskefelt**

`Settings.wish: string` (standard `''`), lagres i `localStorage` som de andre. Tekstfelt «Ønske (valgfritt)», `maxLength={300}`, placeholder «f.eks. julebord med pinnekjøtt, ikke for tørt».

- [ ] **Step 2: To knapper**

«Lag forslag med AI» (primær, `Sparkles`-ikon, ventetekst «Leser smaksnotater…») kaller `suggestWinesWithAI`; deaktivert når `!aiAvailable`, med teksten «AI er ikke satt opp» under. «Tilfeldig forslag» (sekundær, dagens oppførsel og etikett «Nytt tilfeldig forslag» når et forslag finnes). Begge nullstiller `reasons`/`profiles`/`note` før nytt kall; tilfeldig forslag gir tomme `reasons` og `profiles`.

- [ ] **Step 3: Profil og begrunnelse per flaske**

Under dagens linjer i hver flaske: `profiles[code]?.profile`, «Passer til: …» (`pairings.join(', ')`, maks 4) og `reasons[code]` i kursiv med anførselstegn. Vises bare når de finnes. `note` vises over totalsummen sammen med dagens `excludedCount`-tekst.

- [ ] **Step 4: Bytt**

`swapWine` brukes uendret på `pools` (kortlisten etter AI). Etter bytte: fjern `reasons` for den utbyttede; profilen for den nye vises fra `profiles` hvis den finnes.

- [ ] **Step 5: Verifiser**

Run: `npm run lint`, `npm run build`
Expected: uten feil

Manuelt i `npm run test-env` (admin-passord «test», `GEMINI_API_KEY` satt i miljøet):
- Tomt ønske → utvalg med profiler og begrunnelser, total ≤ budsjett.
- «julebord med pinnekjøtt» → begrunnelser nevner retten; bytt én flaske → profil vises, begrunnelse borte.
- Uten `GEMINI_API_KEY` → AI-knappen deaktivert; tilfeldig forslag virker.
- Begge temaer (mørkt/lyst) leselige.

- [ ] **Step 6: Commit**

```bash
git add src/components/WineShoppingPlanner.tsx app/admin/page.tsx
git commit -m "AI-forslag med ønske, vinprofil og begrunnelse i handlelisten"
```
