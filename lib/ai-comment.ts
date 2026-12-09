// AI-oppsummering av ukens viner, laget med Googles Gemini API (gratisnivået).
// Vanlig servermodul: brukes bare fra server actions, så API-nøkkelen aldri
// når nettleseren.
//
// Omtalen av vinene bygger kun på faktaene fra Vinmonopolet, så modellen ikke
// skal finne på årganger, karakterer eller lignende. Teksten handler bare om
// vinene – fun facts vises i en egen boks på forsiden (tabellen FunFact).

import type { WineDetails } from './wine-details-map';
import { geminiGenerate } from './gemini';

const SYSTEM_PROMPT =
  'Du skriver en kort oppsummering av ukens viner, på norsk bokmål. ' +
  'Skriv 3–4 setninger, maks 80 ord, som løpende tekst. Tonen er seriøs og kunnskapsrik, men med et lett glimt i øyet. ' +
  'Skriv BARE om vinene: hvor de kommer fra, stil, smak og hva de passer til, og nevn gjerne vinene ved navn. ' +
  'Ikke skriv om lotteriet, trekningen, premier, tidspunkt, ukedager eller helgen, og ingen innledning eller avslutning som ikke handler om vinene. ' +
  'Bruk BARE faktaene du får; ikke finn på årganger, karakterer, priser, historier eller andre fakta. ' +
  'Ingen emojier, ingen overskrift, ingen punktlister, ingen anførselstegn.';

// Fakta som ikke sendes til modellen:
// - Pris: oppsummeringen skal ikke handle om pris.
// - Produsent som er et selskap (AS/ASA): hos Vinmonopolet står ofte importøren
//   her (f.eks. «Oslo Wine Agency As»), ikke den egentlige produsenten.
export function isUsefulFact(f: { label: string; value: string }) {
  if (f.label === 'Pris') return false;
  if (f.label === 'Produsent' && /\bA\/?SA?\.?$/i.test(f.value.trim())) return false;
  return true;
}

export async function generateWeeklySummary(wines: WineDetails[]): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.warn('GEMINI_API_KEY mangler – hopper over AI-oppsummering');
    return null;
  }
  if (wines.length === 0) return null;

  const facts = wines.map(d => ({
    navn: d.name,
    fakta: d.facts.filter(isUsefulFact),
    egenskaper: d.characteristics.map(c => `${c.label}: ${c.value} av ${c.max}`),
    notater: d.notes,
    passerTil: d.pairings,
  }));
  const prompt = `Ukens viner:\n${JSON.stringify(facts)}`;

  const text = await geminiGenerate({ system: SYSTEM_PROMPT, prompt });
  return text ? text.slice(0, 1000) : null;
}
