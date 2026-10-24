import type { LlmProvider, LlmRequest, LlmResult } from '../types.js';

/**
 * Zero-key fallback. Produces a safe, explicitly non-AI response so the product
 * still works offline and in tests. Never invent facts: echo only the input.
 */
export class DeterministicProvider implements LlmProvider {
  readonly name = 'deterministic';
  readonly model = 'template-v1';

  async complete(request: LlmRequest): Promise<LlmResult> {
    const started = Date.now();
    const lastUser = [...request.messages].reverse().find((message) => message.role === 'user');
    const text = [
      'DETERMINISTIC DRAFT — edit before use.',
      `Task: ${request.task} (${request.promptVersion})`,
      '',
      'The LLM provider is not configured. This placeholder only restates the request.',
      '',
      lastUser?.content?.slice(0, 2000) ?? '',
    ].join('\n');

    return {
      text,
      provider: this.name,
      model: this.model,
      usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 },
      latencyMs: Date.now() - started,
      fallback: true,
    };
  }
}
