import type { AnalysisInput, AnalysisResult, LLMProvider } from './types.js';

/**
 * Deterministic in-process provider used only when AI_PROVIDER=fake (tests/dev without a key).
 * Never registered in production configuration.
 */
export class FakeProvider implements LLMProvider {
  readonly name = 'fake';

  async analyze(_input: AnalysisInput): Promise<AnalysisResult> {
    return {
      summary: 'The described action fails.',
      severity: 'Medium',
      category: 'Runtime',
      observations: [{ description: 'The report describes a reproducible failure.', source: 'description' }],
      probable_causes: [{ hypothesis: 'Unhandled error in the reported flow.', supporting_evidence: ['Reported behavior reproduces consistently.'], confidence: 'Low' }],
      reproduction_steps: ['Reproduce the reported steps.'],
      recommended_actions: ['Collect console output during the failure.'],
      missing_information: [],
      limitations: ['Synthetic offline provider output for tests.'],
    };
  }
}
