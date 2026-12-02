// Single source of truth for plan codes, quota limits, and period semantics.
// Do NOT spread the numbers 10/100 across other files; read them from here (or the plans table seeded from here).
export const PLAN_CODES = ['FREEMIUM', 'PREMIUM'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export interface PlanDefinition {
  code: PlanCode;
  displayName: string;
  aiModelKey: 'freemium' | 'premium';
  quotaLimit: number;
  quotaPeriod: 'monthly_utc';
  widgetEnabled: boolean;
}

export const PLAN_DEFINITIONS: Record<PlanCode, PlanDefinition> = {
  FREEMIUM: {
    code: 'FREEMIUM',
    displayName: 'Freemium',
    aiModelKey: 'freemium',
    quotaLimit: 10,
    quotaPeriod: 'monthly_utc',
    widgetEnabled: false,
  },
  PREMIUM: {
    code: 'PREMIUM',
    displayName: 'Premium',
    aiModelKey: 'premium',
    quotaLimit: 100,
    quotaPeriod: 'monthly_utc',
    widgetEnabled: true,
  },
};

export const DEFAULT_PLAN: PlanCode = 'FREEMIUM';

export function getPlanDefinition(code: string): PlanDefinition {
  const definition = PLAN_DEFINITIONS[code as PlanCode];
  if (!definition) throw new Error(`PLAN_CODE_UNKNOWN: ${code}`);
  return definition;
}

/** Current UTC calendar-month period [start, end). Reset is UTC-based, never browser timezone. */
export function currentUtcPeriod(now: Date = new Date()): { periodStart: Date; periodEnd: Date } {
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { periodStart, periodEnd };
}
