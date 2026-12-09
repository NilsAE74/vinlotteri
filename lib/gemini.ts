// Felles kall mot Googles Gemini API (gratisnivået). Vanlig servermodul: brukes
// bare fra server actions, så API-nøkkelen aldri når nettleseren.

// Gratisnivået er tidvis overbelastet (503), så vi prøver flere modeller.
// «-latest» er aliaser som Google holder oppdatert.
function models() {
  const list = [process.env.GEMINI_MODEL, 'gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-flash-latest'];
  return [...new Set(list.filter((m): m is string => !!m && /^[\w.-]+$/.test(m)))];
}

export function geminiConfigured() {
  return !!process.env.GEMINI_API_KEY;
}

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  error?: { message?: string };
};

// Returnerer svarteksten, eller null hvis nøkkel mangler eller alle modellene feiler
export async function geminiGenerate(opts: {
  system: string;
  prompt: string;
  json?: boolean; // Be om rent JSON-svar
  timeoutMs?: number;
  maxModels?: number;
}): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;

  for (const model of models().slice(0, opts.maxModels)) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.system }] },
          contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
          ...(opts.json ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
        cache: 'no-store',
      });
      const data: GeminiResponse = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.warn(`Gemini ${model}: HTTP ${res.status} ${data.error?.message ?? ''}`);
        continue; // Prøv neste modell
      }
      const text = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('').trim();
      if (text) return text;
    } catch (error) {
      console.warn(`Gemini ${model} feilet:`, error instanceof Error ? error.name : error);
    }
  }
  return null;
}
