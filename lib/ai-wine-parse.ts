// Tolker JSON-svarene fra Gemini i handlelisten. Ren modul (testes med node --test).
// Varenumre godtas også som tall, siden modellen ofte skriver numeriske id-er uten anførselstegn.

import { z } from 'zod';
import { CATEGORIES, type AiPick, type Category } from './wine-suggestions.ts';

const shortlistSchema = z.partialRecord(z.enum(CATEGORIES), z.array(z.coerce.string()));
const pickSchema = z.object({ picks: z.array(z.object({ code: z.coerce.string(), reason: z.string() })) });

function parse<T>(text: string | null, schema: z.ZodType<T>): T | null {
  if (!text) return null;
  try {
    const result = schema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function parseShortlist(text: string | null): Partial<Record<Category, string[]>> | null {
  const result = parse(text, shortlistSchema);
  if (!result) return null;
  return Object.fromEntries(Object.entries(result).map(([c, codes]) => [c, codes.slice(0, 10)]));
}

export function parsePicks(text: string | null): AiPick[] | null {
  const result = parse(text, pickSchema);
  return result ? result.picks.map(p => ({ code: p.code, reason: p.reason.trim().slice(0, 300) })) : null;
}
