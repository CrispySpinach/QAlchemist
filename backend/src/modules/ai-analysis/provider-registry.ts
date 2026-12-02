import type { LLMProvider } from '../../integrations/llm-provider/types.js';

export class ProviderRegistry {
  constructor(private readonly providers: Record<string, LLMProvider>) {}

  get(name: string): LLMProvider {
    const provider = this.providers[name];
    if (!provider) throw new Error('AI_PROVIDER_NOT_CONFIGURED');
    return provider;
  }
}
