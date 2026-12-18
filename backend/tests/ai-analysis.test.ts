import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AnalysisService } from '../src/modules/ai-analysis/analysis.service.js';
import { analysisResultSchema, normalizeAnalysisResult } from '../src/modules/ai-analysis/analysis.schema.js';
import { ModelRouter } from '../src/modules/ai-analysis/model-router.js';
import { ProviderRegistry } from '../src/modules/ai-analysis/provider-registry.js';
import { createAIAnalysisRuntime } from '../src/modules/ai-analysis/runtime.js';
import { loadConfig } from '../src/config/env.js';
import type { AnalysisInput, LLMProvider } from '../src/integrations/llm-provider/types.js';

const input: AnalysisInput = {
  title: 'Button crashes',
  description: 'Clicking save crashes the page.',
  evidence: [{ kind: 'image', mimeType: 'image/png', data: 'aGVsbG8=' }],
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

function provider(name = 'fake', response = result): LLMProvider {
  return { name, analyze: vi.fn().mockResolvedValue(response) };
}

describe('AI analysis architecture', () => {
  it('routes entitlement to configured models without trusting client model input', () => {
    const router = new ModelRouter({ provider: 'gemini', freemium: 'free-model', premium: 'paid-model' });
    expect(router.route('FREEMIUM')).toEqual({ provider: 'gemini', model: 'free-model' });
    expect(router.route('PREMIUM')).toEqual({ provider: 'gemini', model: 'paid-model' });
  });

  it('routes premium to a configured premium provider', () => {
    const router = new ModelRouter({ provider: 'gemini', premiumProvider: 'inferhub', freemium: 'free-model', premium: 'ali/deepseek-v4.1-flash' });
    expect(router.route('FREEMIUM')).toEqual({ provider: 'gemini', model: 'free-model' });
    expect(router.route('PREMIUM')).toEqual({ provider: 'inferhub', model: 'ali/deepseek-v4.1-flash' });
  });

  it('wires gemini freemium + inferhub premium from env', () => {
    const config = loadConfig({
      ...process.env,
      AI_PROVIDER: 'gemini',
      AI_PREMIUM_PROVIDER: 'inferhub',
      GEMINI_API_KEY: 'gemini-key',
      INFERHUB_API_KEY: 'sk-airo-test',
    });
    const { registry, modelRouter } = createAIAnalysisRuntime(config);
    expect(modelRouter.route('FREEMIUM')).toEqual({ provider: 'gemini', model: 'gemini-3.1-flash-lite' });
    expect(modelRouter.route('PREMIUM')).toEqual({ provider: 'inferhub', model: 'ali/deepseek-v4.1-flash' });
    expect(registry.get('gemini').name).toBe('gemini');
    expect(registry.get('inferhub').name).toBe('inferhub');
  });

  it('rejects unknown providers from the registry', () => {
    const registry = new ProviderRegistry({ fake: provider() });
    expect(() => registry.get('missing')).toThrow('AI_PROVIDER_NOT_CONFIGURED');
  });

  it('normalizes and validates the required result schema', () => {
    expect(normalizeAnalysisResult(result)).toEqual(result);
    expect(() => analysisResultSchema.parse({ ...result, severity: 'Urgent' })).toThrow(z.ZodError);
  });

  it('keeps AnalysisService independent from provider SDK details and completes valid output', async () => {
    const selected = provider();
    const service = new AnalysisService(selected, async () => undefined);
    const completed = await service.analyze(input);
    expect(completed).toEqual(result);
    expect(selected.analyze).toHaveBeenCalledWith(input, undefined);
  });

  it('normalizes provider failures to an internal error code', async () => {
    const selected = provider();
    vi.mocked(selected.analyze).mockRejectedValue(new Error('upstream secret: do not expose'));
    const service = new AnalysisService(selected, async () => undefined);
    await expect(service.analyze(input)).rejects.toMatchObject({ code: 'AI_PROVIDER_ERROR' });
  });

  it('fails invalid provider output before persistence', async () => {
    const selected = provider();
    vi.mocked(selected.analyze).mockResolvedValue({ ...result, category: 'Bad' } as never);
    const persist = vi.fn();
    const service = new AnalysisService(selected, persist);
    await expect(service.analyze(input)).rejects.toMatchObject({ code: 'AI_OUTPUT_INVALID' });
    expect(persist).not.toHaveBeenCalled();
  });
});
