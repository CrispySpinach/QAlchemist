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

describe('GeminiProvider', () => {
  it('sends a plain JSON schema (not a raw Zod object) and parses the reply', async () => {
    const generateContent = vi.fn().mockResolvedValue({ text: JSON.stringify(result) });
    const provider = new GeminiProvider({
      apiKey: 'test-key',
      defaultModel: 'gemini-test',
      client: { models: { generateContent } } as never,
    });

    await expect(provider.analyze(input, 'gemini-test')).resolves.toEqual(result);

    const params = generateContent.mock.calls[0][0];
    expect(params.model).toBe('gemini-test');
    expect(params.config.responseSchema).toBeUndefined();
    expect(params.config.responseJsonSchema).toMatchObject({ type: 'object' });
    expect(params.config.responseJsonSchema.$defs).toBeUndefined();
  });

  it('rejects schema-invalid output with AI_OUTPUT_INVALID', async () => {
    const generateContent = vi.fn().mockResolvedValue({ text: JSON.stringify({ ...result, severity: 'Urgent' }) });
    const provider = new GeminiProvider({
      apiKey: 'test-key',
      defaultModel: 'gemini-test',
      client: { models: { generateContent } } as never,
    });
    await expect(provider.analyze(input)).rejects.toMatchObject({ code: 'AI_OUTPUT_INVALID' });
  });
});
