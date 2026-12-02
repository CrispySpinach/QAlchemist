export type EvidenceKind = 'image' | 'log';

export interface AnalysisEvidence {
  kind: EvidenceKind;
  mimeType: string;
  data: string;
  fileName?: string;
}

export interface AnalysisInput {
  title: string;
  description: string;
  expectedBehavior?: string;
  actualBehavior?: string;
  evidence: AnalysisEvidence[];
  metadata?: Record<string, string | number | boolean | null>;
}

export interface AnalysisResult {
  summary: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  category: 'UI' | 'Runtime' | 'Network' | 'Performance' | 'Unknown';
  observations: Array<{ description: string; source: 'screenshot' | 'log' | 'description' | 'metadata' }>;
  probable_causes: Array<{ hypothesis: string; supporting_evidence: string[]; confidence: 'Low' | 'Medium' | 'High' }>;
  reproduction_steps: string[];
  recommended_actions: string[];
  missing_information: string[];
  limitations: string[];
}

export interface LLMProvider {
  readonly name: string;
  analyze(input: AnalysisInput, model?: string): Promise<AnalysisResult>;
}

export class LLMProviderError extends Error {
  constructor(public readonly code: 'AI_PROVIDER_TIMEOUT' | 'AI_PROVIDER_ERROR' | 'AI_OUTPUT_INVALID', message = 'AI provider request failed') {
    super(message);
    this.name = 'LLMProviderError';
  }
}
