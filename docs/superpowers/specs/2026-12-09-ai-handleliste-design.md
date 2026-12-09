# AI-forslag i handlelisten

Dato: 2026-12-09 · Status: til godkjenning

## Hvorfor

Den som velger ukens viner, kan lite om vin og vet ikke hva flaskene smaker
eller passer til. Handlelisten (`WineShoppingPlanner`) setter i dag sammen et
utvalg innenfor budsjett og antall, men velger tilfeldig i prisvinduet og sier
ingenting om vinene. Målet er at admin kan skrive et ønske med egne ord og få et
helt ukesutvalg valgt med vinkunnskap, med en forklaring per flaske som gjør
det mulig å forstå og stå inne for valget.

## Mål

- Ett klikk gir hele ukens utvalg: riktig antall per type, innenfor budsjettet,
  valgt ut fra et valgfritt fritekstønske («julebord med pinnekjøtt», «lette
  viner folk flest liker»).
- Hver flaske viser en profil på vanlig norsk (fylde, friskhet, garvestoffer,
  sødme) og «passer til», og AI-valgte flasker har i tillegg én setning om hvorfor
  de passer ønsket.
- Uten ønske: et variert og trygt utvalg.

## Ikke-mål

- Ingen endring i søkefeltet i «Ukens viner» (`AddWine`).
- Begrunnelsene lagres ikke og vises ikke på forsiden (forsiden har allerede
  ukens AI-oppsummering).
- Ingen nye filtre (land, drue) fra ønsket. Mulig senere utvidelse.
- Ingen bytte av AI-leverandør; Gemini som i `lib/ai-comment.ts`.

## Anti-mål (feil selv om det «virker»)

- AI-en finner på fakta: årganger, smak, priser eller «passer til» som ikke står
  hos Vinmonopolet.
- Forslaget bryter budsjett eller antall, eller inneholder flasker som ikke var
  blant kandidatene (f.eks. viner dere har hatt før).
- Knappen gir feilmelding i stedet for et forslag når Gemini er nede eller treg.

## Begrensninger

- Gemini gratisnivå: tidvis 503/overbelastet. Gjenbruk modellisten og
  fallback-mønsteret fra `ai-comment.ts`. `GEMINI_API_KEY` er valgfri: mangler
  den, skjules/deaktiveres AI-knappen og tilfeldig forslag fungerer som før.
- Vinmonopolets API er uoffisielt. Produktdetaljer kun i v3
  (`fetchWineDetails`, mellomlagret et døgn). Hold antall detaljoppslag nede
  (kortliste, ikke hele poolen).
- Server action med flere nettkall: hold total tid under ca. 45 s (timeout per
  Gemini-kall, færre modeller i fallback-løkka for AI-forslaget). Server
  actions kjører i sidens funksjon på Vercel: sett `maxDuration` på
  `app/admin/page.tsx` hvis standardgrensen er lavere (sjekk Next 16-dokumentasjonen
  i `node_modules/next/dist/docs/`).
- Repoet er offentlig: ingen nøkler eller navn i kode.
- All ny serverkode med adminsjekk; ny ren modul uten `'use server'` for logikk
  som kan sjekkes uten nett.

## Tilnærminger

| | Hva | Fordel | Ulempe |
|---|---|---|---|
| **A (valgt)** | Gemini velger blant handlelistens kandidater; koden sjekker budsjett/antall | Bygger på det som virker; AI kan ikke bryte budsjettet | Smale ønsker («bare italiensk») begrenses av prisvinduets utvalg |
| B | Gemini lager søk (drue/distrikt/land) først, velger etterpå | Treffer spesielle ønsker bedre | Flere kall, mer skjørt, risiko for for få kandidater |
| C | Tilfeldig forslag, AI forklarer bare | Enklest | Ønsket påvirker ikke valget |

Valgt: **A**, fordi den løser kunnskapsmangelen og holder budsjettet i koden.
B kan bygges på senere ved å la Gemini foreslå et landfilter.

## Design

### Flyt (ny server action `suggestWinesWithAI` i `lib/admin-actions.ts`)

1. Valider input som `suggestWines` (budsjett, antall, butikk, minstepris,
   spesialutvalg) pluss `wish`: trimmet, maks 300 tegn.
2. Hent kandidater per type som i dag (`priceWindow`, `fetchCandidates`, hopp
   over brukte varenumre). Del gjerne ut en felles hjelper med `suggestWines` så
   valideringen og kandidathentingen ikke dupliseres.
3. **Kortliste (Gemini-kall 1):** send navn, distrikt, land, pris og utvalg for
   alle kandidater per type, ønsket, og antall per type. Be om opptil 10
   varenumre per type som passer best (minst antall × 2 når poolen tillater).
   Svar som JSON. Serveren beholder bare varenumre som finnes i poolen; fyll opp
   med tilfeldige kandidater fra poolen hvis listen blir for kort.
4. **Detaljer:** `fetchWineDetails` for kortlisten (parallelt, tolerer at enkelte
   feiler).
5. **Utvalg (Gemini-kall 2):** send detaljene (fakta uten produsent-AS, egenskaper,
   smak/lukt/stil, «passer til», pris) for kortlisten, budsjett, antall per type
   og ønsket. Be om nøyaktig antall per type, innenfor budsjettet, med én setning
   per flaske (maks ca. 25 ord) som bare bygger på faktaene. Svar som JSON:
   `{ picks: [{ code, reason }] }`.
6. **Sjekk (ren funksjon, med selvsjekk):** gyldig hvis alle koder er i
   kortlisten, ingen duplikater og riktig antall per type. Er totalen over
   budsjett, **repareres** utvalget: bytt den dyreste flasken med den billigste
   ledige i samme type fra kortlisten til totalen holder (flasker som byttes inn
   mister begrunnelsen). Går det ikke, regnes svaret som ugyldig. Ingen nye
   AI-forsøk.
7. **Fallback:** hvis kall 1 eller 2 feiler eller svaret er ugyldig: bruk
   `pickCombination` på kortlisten (eller hele poolen hvis kortlisten ikke holder),
   uten begrunnelser, og returner en melding om at AI ikke var tilgjengelig.
8. Returner flasker i kategorirekkefølge med begrunnelse der den finnes, pluss
   `pools` = kortlisten (for bytte), `profiles` = profil og «passer til» per
   varenummer i kortlisten, og `excludedCount` som i dag.

### Profil uten AI (ny ren modul, f.eks. `lib/wine-profile.ts`)

Fra `WineDetails.characteristics` (verdi av 12): 1–4 «lite», 5–8 «middels»,
9–12 «mye»/«fyldig», formulert per egenskap (f.eks. «ganske fyldig, frisk syre,
lite garvestoffer»). Egenskapsnavnene kommer fra et uoffisielt API: kjente navn
(fylde, friskhet, garvestoffer, sødme) får egne formuleringer, ukjente vises
generisk («<navn>: middels»). `pairings` vises som «Passer til: …». Uten
egenskaper vises bare det som finnes. Ren funksjon med en liten selvsjekk.

### Gemini-kall (utvid `lib/ai-comment.ts` eller ny `lib/ai-wine-picker.ts`)

- Felles hjelper for «kall Gemini med system-prompt, JSON-svar» med
  `generationConfig.responseMimeType: 'application/json'` (og gjerne
  `responseSchema`), timeout ca. 15 s, maks to modeller per kall.
- System-prompt på norsk: bruk bare faktaene du får, ikke finn på noe, svar kun
  med JSON. Ønsket fra admin legges i brukermeldingen som data.
- Svar parses og valideres med Zod (allerede en avhengighet).

### UI (`WineShoppingPlanner.tsx`)

- Nytt felt «Ønske (valgfritt)», lagret i `localStorage` sammen med de andre
  innstillingene.
- To knapper: «Lag forslag med AI» (primær; deaktivert med forklaring hvis
  Gemini ikke er satt opp) og «Tilfeldig forslag» (dagens oppførsel). Om
  Gemini er satt opp sendes som prop fra `app/admin/page.tsx`
  (`!!process.env.GEMINI_API_KEY`), aldri selve nøkkelen.
- Ventetekst under AI-forslaget som viser at det tar litt tid («Leser
  smaksnotater…»).
- Per flaske: dagens linje + profil + «Passer til» + begrunnelse i kursiv når
  den finnes.
- Bytt-knappen bruker `swapWine` på kortlisten. Innbyttet flaske får profil (fra
  detaljene som allerede er hentet), ikke ny begrunnelse.
- Melding når fallback ble brukt.

## Bestemt i samtalen

- Tilnærming A, med Gemini.
- Hele ukens utvalg innenfor antall og budsjett, med fritekstønske.
- Alle tre deler: ønske → kandidater, AI-valg med begrunnelse, admin legger til
  med «Bruk som ukens premier».

## Mine valg (kan korrigeres)

- Profilen lages av koden, ikke av AI.
- Bytte velger fra kortlisten uten nytt AI-kall.
- Begrunnelser vises bare i admin og lagres ikke.
- Tilfeldig forslag beholdes som egen knapp.
- Ønsket huskes i nettleseren.
- Over budsjett repareres med billigere flasker fra kortlisten; ellers
  fallback, ikke nytt AI-forsøk.

## Overlatt til den som bygger

- Nøyaktige prompter og JSON-skjema.
- Om Gemini-hjelperen trekkes ut av `ai-comment.ts` eller legges i ny fil.
- Ordlyden i profilen og ventetekstene.
- Antall i kortlisten innenfor rammen over.
