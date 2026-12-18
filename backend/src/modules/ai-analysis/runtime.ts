import { loadConfig, type AppConfig } from '../../config/env.js';
import { GeminiProvider } from '../../integrations/llm-provider/gemini.provider.js';
import { OpenAICompatibleProvider } from '../../integrations/llm-provider/openai-compatible.provider.js';
import { FakeProvider } from '../../integrations/llm-provider/fake.provider.js';
import type { LLMProvider } from '../../integrations/llm-provider/types.js';
import { ProviderRegistry } from './provider-registry.js';
import { ModelRouter } from './model-router.js';

function buildProvider(name: string, config: AppConfig): LLMProvider {
  if (name === 'fake') return new FakeProvider();
  if (name === 'gemini') {
    return new GeminiProvider({
      apiKey: config.GEMINI_API_KEY,
      defaultModel: config.GEMINI_FREEMIUM_MODEL,
      timeoutMs: config.AI_REQUEST_TIMEOUT_MS,
    });
  }
  if (name === 'inferhub') {
    return new OpenAICompatibleProvider({
      name: 'inferhub',
      apiKey: config.INFERHUB_API_KEY,
      baseUrl: config.INFERHUB_BASE_URL,
      defaultModel: config.INFERHUB_PREMIUM_MODEL,
      timeoutMs: config.AI_REQUEST_TIMEOUT_MS,
    });
  }
  throw new Error('AI_PROVIDER_NOT_CONFIGURED');
}

export function createAIAnalysisRuntime(config: AppConfig = loadConfig(), override?: LLMProvider) {
  const freemiumProvider = config.AI_PROVIDER;
  const premiumProvider = config.AI_PREMIUM_PROVIDER || config.AI_PROVIDER;
  const providers: Record<string, LLMProvider> = {};
  for (const name of [freemiumProvider, premiumProvider]) {
    providers[name] ??= override ?? buildProvider(name, config);
  }
  const registry = new ProviderRegistry(providers);
  const modelFor = (provider: string, plan: 'FREEMIUM' | 'PREMIUM') =>
    provider === 'inferhub'
      ? config.INFERHUB_PREMIUM_MODEL
      : plan === 'PREMIUM' ? config.GEMINI_PREMIUM_MODEL : config.GEMINI_FREEMIUM_MODEL;
  const modelRouter = new ModelRouter({
    provider: freemiumProvider,
    premiumProvider,
    freemium: modelFor(freemiumProvider, 'FREEMIUM'),
    premium: modelFor(premiumProvider, 'PREMIUM'),
  });
  return { registry, modelRouter };
}
