import { z } from 'zod';

export const analysisResultSchema = z.object({
  summary: z.string(),
  severity: z.enum(['Critical', 'High', 'Medium', 'Low']),
  category: z.enum(['UI', 'Runtime', 'Network', 'Performance', 'Unknown']),
  observations: z.array(z.object({
    description: z.string(),
    source: z.enum(['screenshot', 'log', 'description', 'metadata']),
  }).strict()),
  probable_causes: z.array(z.object({
    hypothesis: z.string(),
    supporting_evidence: z.array(z.string()),
    confidence: z.enum(['Low', 'Medium', 'High']),
  }).strict()),
  reproduction_steps: z.array(z.string()),
  recommended_actions: z.array(z.string()),
  missing_information: z.array(z.string()),
  limitations: z.array(z.string()),
}).strict();

export type AnalysisResult = z.infer<typeof analysisResultSchema>;
export function normalizeAnalysisResult(value: unknown): AnalysisResult {
  return analysisResultSchema.parse(value);
}
