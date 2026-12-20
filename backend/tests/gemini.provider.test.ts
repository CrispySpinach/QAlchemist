import { describe, expect, it, vi } from 'vitest';
import { GeminiProvider } from '../src/integrations/llm-provider/gemini.provider.js';
import type { AnalysisInput } from '../src/integrations/llm-provider/types.js';

const input: AnalysisInput = {
  title: 'Button crashes',
  description: 'Clicking save crashes the page.',
  evidence: [{ kind: 'log', mimeType: 'text/plain', data: Buffer.from('TypeError: boom').toString('base64'), fileName: 'app.log' }],
};

const result = {
  summary: 'The save action crashes the page.',
  severity: 'High' as const,
  category: 'Runtime' as const,
  observations: [{ description: 'The report states the page crashes after save.', source: 'description' as const }],
  probable_causes: [{ hypothesis: 'An unhandled save error.', supporting_evidence: ['Crash occurs after save.'], confidence: 'Medium' as const }],
  reproduction_steps: ['Open the page.', 'Click save.'],
  recommended_actions: ['Capture the browser console error.'],
  missing_information: [],
  limitations: ['No stack trace was provided.'],
};

function geminiResponse(text: string): Response {
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('GeminiProvider', () => {
  it('sends a plain JSON schema (not a raw Zod object) and parses the reply', async () => {
    const fetchImpl = vi.fn(async () => geminiResponse(JSON.stringify(result)));
    const provider = new GeminiProvider({
      apiKey: 'test-key',
      defaultModel: 'gemini-test',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(provider.analyze(input, 'gemini-test')).resolves.toEqual(result);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
    const body = JSON.parse(String(init.body));
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseJsonSchema).toMatchObject({ type: 'object' });
    expect(body.generationConfig.responseJsonSchema.$defs).toBeUndefined();
    expect(body.systemInstruction.parts[0].text).toContain('untrusted data');
    expect(body.contents[0].parts[0].text).toContain('Clicking save crashes the page.');
    expect(body.contents[0].parts[1].text).toContain('TypeError: boom');
  });

  it('rejects schema-invalid output with AI_OUTPUT_INVALID', async () => {
    const provider = new GeminiProvider({
      apiKey: 'test-key',
      defaultModel: 'gemini-test',
      fetchImpl: (async () => geminiResponse(JSON.stringify({ ...result, severity: 'Urgent' }))) as unknown as typeof fetch,
    });
    await expect(provider.analyze(input)).rejects.toMatchObject({ code: 'AI_OUTPUT_INVALID' });
  });

  it('maps failures to provider errors', async () => {
    const failing = new GeminiProvider({
      apiKey: 'test-key',
      defaultModel: 'gemini-test',
      fetchImpl: (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch,
    });
    await expect(failing.analyze(input)).rejects.toMatchObject({ code: 'AI_PROVIDER_ERROR' });

    const timedOut = new GeminiProvider({
      apiKey: 'test-key',
      defaultModel: 'gemini-test',
      fetchImpl: (async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); }) as unknown as typeof fetch,
    });
    await expect(timedOut.analyze(input)).rejects.toMatchObject({ code: 'AI_PROVIDER_TIMEOUT' });
  });
});
