import { loadConfig } from '../../config/env.js';
import { GeminiProvider } from '../../integrations/llm-provider/gemini.provider.js';
import { ProviderRegistry } from './provider-registry.js';
import { ModelRouter } from './model-router.js';

export function createAIAnalysisRuntime() {
  const config = loadConfig();
  const registry = new ProviderRegistry({
    gemini: new GeminiProvider({
      apiKey: config.GEMINI_API_KEY,
      defaultModel: config.GEMINI_FREEMIUM_MODEL,
      timeoutMs: config.AI_REQUEST_TIMEOUT_MS,
    }),
  });
  const modelRouter = new ModelRouter({
    provider: config.AI_PROVIDER,
    freemium: config.GEMINI_FREEMIUM_MODEL,
    premium: config.GEMINI_PREMIUM_MODEL,
  });
  return { registry, modelRouter };
}
