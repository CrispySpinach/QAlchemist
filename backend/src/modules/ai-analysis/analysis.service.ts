import type { AnalysisInput, AnalysisResult, LLMProvider } from '../../integrations/llm-provider/types.js';
import { LLMProviderError } from '../../integrations/llm-provider/types.js';
import { normalizeAnalysisResult } from './analysis.schema.js';

export class AnalysisService {
  constructor(
    private readonly provider: LLMProvider,
    private readonly persistCompleted: (result: AnalysisResult) => Promise<void>,
    private readonly model?: string,
    private readonly timeoutMs = 30_000,
  ) {}

  get providerName(): string { return this.provider.name; }
  get modelId(): string | undefined { return this.model; }

  async analyze(input: AnalysisInput): Promise<AnalysisResult> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new LLMProviderError('AI_PROVIDER_TIMEOUT')), this.timeoutMs);
      });
      const raw = await Promise.race([this.provider.analyze(input, this.model), timeout]);
      let result: AnalysisResult;
      try {
        result = normalizeAnalysisResult(raw);
      } catch {
        throw new LLMProviderError('AI_OUTPUT_INVALID', 'AI output did not match the required schema');
      }
      await this.persistCompleted(result);
      return result;
    } catch (error) {
      if (error instanceof LLMProviderError) throw error;
      throw new LLMProviderError('AI_PROVIDER_ERROR');
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
