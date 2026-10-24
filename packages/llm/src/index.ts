import type { LlmProvider } from './types.js';
import { DeterministicProvider } from './providers/deterministic.js';
import {
  createAnthropicProvider,
  createDeepSeekProvider,
  createOpenAiProvider,
} from './providers/http.js';

export type ProviderName = 'deterministic' | 'anthropic' | 'openai' | 'deepseek';

export interface ProviderConfig {
  provider: ProviderName;
  apiKey?: string;
  model?: string;
}

/**
 * Provider seam. Missing keys fall back to the deterministic provider so local
 * development and tests never require paid API access.
 */
export function createLlmProvider(config: ProviderConfig): LlmProvider {
  switch (config.provider) {
    case 'anthropic':
      return config.apiKey
        ? createAnthropicProvider(config.apiKey, config.model)
        : new DeterministicProvider();
    case 'openai':
      return config.apiKey
        ? createOpenAiProvider(config.apiKey, config.model)
        : new DeterministicProvider();
    case 'deepseek':
      return config.apiKey
        ? createDeepSeekProvider(config.apiKey, config.model)
        : new DeterministicProvider();
    case 'deterministic':
    default:
      return new DeterministicProvider();
  }
}

export const PROMPT_VERSIONS = {
  resume: 'artifact.resume.v1',
  coverLetter: 'artifact.cover_letter.v1',
  formAnswer: 'artifact.form_answer.v1',
  outreach: 'artifact.outreach.v1',
} as const;

export * from './types.js';
export { DeterministicProvider } from './providers/deterministic.js';
export {
  AnthropicProvider,
  OpenAiCompatibleProvider,
  createAnthropicProvider,
  createOpenAiProvider,
  createDeepSeekProvider,
} from './providers/http.js';
export * from './prompts.js';
export * from './fallback.js';
export * from './content-prompts.js';
