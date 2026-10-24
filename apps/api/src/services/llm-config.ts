import { env } from '../env.js';

export function providerConfig() {
  const config = env();
  const apiKey =
    config.LLM_PROVIDER === 'anthropic'
      ? config.ANTHROPIC_API_KEY
      : config.LLM_PROVIDER === 'openai'
        ? config.OPENAI_API_KEY
        : config.LLM_PROVIDER === 'deepseek'
          ? config.DEEPSEEK_API_KEY
          : undefined;
  return { provider: config.LLM_PROVIDER, apiKey, model: config.LLM_MODEL };
}
