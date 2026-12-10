import { GoogleGenAI, Schema } from '@google/genai';

const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export function getConfiguredApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return key;
}

export async function generateStructuredJson<T>(options: {
  systemInstruction: string;
  prompt: string;
  responseSchema: Schema;
}): Promise<T> {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    throw new MissingApiKeyError(
      'GEMINI_API_KEY is not configured. Set a valid GEMINI_API_KEY in .env.local to enable AI diagnostics.'
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: options.prompt,
    config: {
      systemInstruction: options.systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: options.responseSchema,
      temperature: 0.2,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty response payload.');
  }

  return JSON.parse(text) as T;
}

export class MissingApiKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MissingApiKeyError';
  }
}
