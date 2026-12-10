import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { generateStructuredJson, MissingApiKeyError } from '@/lib/gemini';

interface AdvisorRequestBody {
  query?: string;
  activeModule?: string;
  deviceContext?: Record<string, unknown>;
  bootHeaderSummary?: Record<string, unknown> | null;
  recentErrors?: string[];
}

interface AdvisorModelOutput {
  answer: string;
  commands: Array<{ command: string; description: string; risk: string }>;
}

export async function POST(req: NextRequest) {
  let body: AdvisorRequestBody;
  try {
    body = (await req.json()) as AdvisorRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const query = typeof body.query === 'string' ? body.query.trim() : '';
  if (!query) {
    return NextResponse.json({ error: 'Missing required field: query.' }, { status: 400 });
  }

  try {
    const result = await generateStructuredJson<AdvisorModelOutput>({
      systemInstruction:
        'You are the HAF-Lab Command Advisor, an expert Linux & Android systems engineer for heimdall, fastboot, fastbootd, adb, mkbootimg, sgdisk, and kernel Kconfig/defconfig builds. Give precise technical answers and concrete CLI commands tagged with risk levels (SAFE, ELEVATED, DESTRUCTIVE).',
      prompt: JSON.stringify({
        query,
        activeModule: body.activeModule ?? 'flasher',
        deviceContext: body.deviceContext ?? {},
        bootHeaderSummary: body.bootHeaderSummary ?? null,
        recentErrors: Array.isArray(body.recentErrors) ? body.recentErrors.slice(-5) : [],
      }),
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          commands: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                command: { type: Type.STRING },
                description: { type: Type.STRING },
                risk: { type: Type.STRING },
              },
              required: ['command', 'description', 'risk'],
            },
          },
        },
        required: ['answer', 'commands'],
      },
    });

    return NextResponse.json({ result });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : 'Advisor request failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
