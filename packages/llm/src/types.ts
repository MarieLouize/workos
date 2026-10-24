export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmRequest {
  system: string;
  messages: LlmMessage[];
  maxTokens: number;
  temperature?: number;
  task: string;
  promptVersion: string;
  json?: boolean;
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface LlmResult {
  text: string;
  provider: string;
  model: string;
  usage: LlmUsage;
  latencyMs: number;
  fallback: boolean;
}

export interface LlmProvider {
  readonly name: string;
  readonly model?: string;
  complete(request: LlmRequest): Promise<LlmResult>;
}

export class LlmError extends Error {
  constructor(
    message: string,
    readonly provider: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

export interface TokenPricing {
  inputPerMillion: number;
  outputPerMillion: number;
}

export function estimateCost(usage: Omit<LlmUsage, 'costUsd'>, pricing: TokenPricing): number {
  const input = (usage.inputTokens / 1_000_000) * pricing.inputPerMillion;
  const output = (usage.outputTokens / 1_000_000) * pricing.outputPerMillion;
  return Number((input + output).toFixed(6));
}
