export interface AIModelConfig {
  provider: string;
  /** Premium plan provider; falls back to `provider` when unset. */
  premiumProvider?: string;
  freemium: string;
  premium: string;
}

export class ModelRouter {
  constructor(private readonly config: AIModelConfig) {}

  route(entitlement: string): { provider: string; model: string } {
    const plan = entitlement.toUpperCase();
    if (plan !== 'FREEMIUM' && plan !== 'PREMIUM') throw new Error('AI_ENTITLEMENT_INVALID');
    if (plan === 'PREMIUM') {
      return { provider: this.config.premiumProvider || this.config.provider, model: this.config.premium };
    }
    return { provider: this.config.provider, model: this.config.freemium };
  }
}
