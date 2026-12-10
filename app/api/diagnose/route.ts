import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { generateStructuredJson, MissingApiKeyError } from '@/lib/gemini';

interface DiagnoseRequestBody {
  errorLog?: string;
  recentLogs?: string[];
  activeModule?: string;
  deviceContext?: {
    codename?: string;
    manufacturer?: string;
    protocolMode?: string;
    bootloaderUnlocked?: boolean;
    activeSlot?: string;
    transport?: string;
  };
}

interface DiagnoseModelOutput {
  summary: string;
  rootCause: string;
  subsystem: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  remediationSteps: string[];
  suggestedCommands: Array<{ command: string; purpose: string; risk: string }>;
  safetyWarning: string;
}

export async function POST(req: NextRequest) {
  let body: DiagnoseRequestBody;
  try {
    body = (await req.json()) as DiagnoseRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const errorLog = typeof body.errorLog === 'string' ? body.errorLog.trim() : '';
  if (!errorLog) {
    return NextResponse.json({ error: 'Missing required field: errorLog.' }, { status: 400 });
  }

  try {
    const diagnosis = await generateStructuredJson<DiagnoseModelOutput>({
      systemInstruction:
        'You are an Android/Linux low-level flashing and kernel engineering diagnostician specializing in heimdall, fastboot, fastbootd, adb, libusb, udev, AVB2.0/vbmeta, and PIT/GPT partition layouts. Provide accurate, concise root-cause isolation and safe CLI remediation.',
      prompt: JSON.stringify({
        errorLog,
        recentLogs: Array.isArray(body.recentLogs) ? body.recentLogs.slice(-10) : [],
        activeModule: body.activeModule ?? 'unknown',
        deviceContext: body.deviceContext ?? {},
      }),
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          rootCause: { type: Type.STRING },
          subsystem: { type: Type.STRING },
          severity: {
            type: Type.STRING,
            enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'],
          },
          remediationSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          suggestedCommands: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                command: { type: Type.STRING },
                purpose: { type: Type.STRING },
                risk: { type: Type.STRING },
              },
              required: ['command', 'purpose', 'risk'],
            },
          },
          safetyWarning: { type: Type.STRING },
        },
        required: [
          'summary',
          'rootCause',
          'subsystem',
          'severity',
          'remediationSteps',
          'suggestedCommands',
          'safetyWarning',
        ],
      },
    });

    return NextResponse.json({ diagnosis });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : 'Diagnostics request failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
