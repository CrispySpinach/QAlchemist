export interface AIModelConfig {
  provider: string;
  freemium: string;
  premium: string;
}

export class ModelRouter {
  constructor(private readonly config: AIModelConfig) {}

  route(entitlement: string): { provider: string; model: string } {
    const plan = entitlement.toUpperCase();
    if (plan !== 'FREEMIUM' && plan !== 'PREMIUM') throw new Error('AI_ENTITLEMENT_INVALID');
    return { provider: this.config.provider, model: plan === 'PREMIUM' ? this.config.premium : this.config.freemium };
  }
}
