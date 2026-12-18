import { describe, expect, it, vi } from 'vitest';
import { OpenAICompatibleProvider } from '../src/integrations/llm-provider/openai-compatible.provider.js';
import type { AnalysisInput } from '../src/integrations/llm-provider/types.js';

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

const ok = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

const input: AnalysisInput = {
  title: 'Button crashes',
  description: 'Clicking save crashes the page.',
  evidence: [{ kind: 'image', mimeType: 'image/png', data: 'aGVsbG8=', fileName: 'shot.png' }],
};

describe('OpenAICompatibleProvider (InferHub / vision-capable)', () => {
  it('calls {baseUrl}/chat/completions and sends image evidence as image_url data URLs', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(ok(JSON.stringify(result)));
    const provider = new OpenAICompatibleProvider({
      name: 'inferhub',
      apiKey: 'sk-airo-test',
      baseUrl: 'https://api.inferhub.dev/v1/',
      defaultModel: 'ali/deepseek-v4.1-flash',
      fetchImpl,
    });

    await expect(provider.analyze(input, 'ali/deepseek-v4.1-flash')).resolves.toEqual(result);

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.inferhub.dev/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-airo-test');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('ali/deepseek-v4.1-flash');
    const content = body.messages[1].content;
    expect(Array.isArray(content)).toBe(true);
    expect(content[0]).toMatchObject({ type: 'text' });
    expect(content[1]).toEqual({ type: 'image_url', image_url: { url: 'data:image/png;base64,aGVsbG8=' } });
  });

  it('sends a plain string when there is no image evidence', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(ok(JSON.stringify(result)));
    const provider = new OpenAICompatibleProvider({
      name: 'inferhub',
      apiKey: 'k',
      baseUrl: 'https://api.inferhub.dev/v1',
      defaultModel: 'm',
      fetchImpl,
    });
    await provider.analyze({ ...input, evidence: [] });
    const body = JSON.parse(String(fetchImpl.mock.calls[0][1].body));
    expect(typeof body.messages[1].content).toBe('string');
  });

  it('maps InferHub 400 unsupported_modality to AI_PROVIDER_ERROR without leaking the body', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { error_class: 'invalid_request', message: 'unsupported_modality' } }), { status: 400 }),
    );
    const provider = new OpenAICompatibleProvider({
      name: 'inferhub',
      apiKey: 'k',
      baseUrl: 'https://api.inferhub.dev/v1',
      defaultModel: 'text-only/model',
      fetchImpl,
    });
    await expect(provider.analyze(input)).rejects.toMatchObject({
      code: 'AI_PROVIDER_ERROR',
      message: 'AI provider request failed',
    });
  });
});
