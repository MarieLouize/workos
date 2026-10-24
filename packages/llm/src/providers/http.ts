import { LlmError, estimateCost, type LlmProvider, type LlmRequest, type LlmResult, type TokenPricing } from '../types.js';

interface HttpOptions {
  provider: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  timeoutMs?: number;
}

async function postJson<T>(options: HttpOptions): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 90_000);
  try {
    const response = await fetch(options.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...options.headers },
      body: JSON.stringify(options.body),
      signal: controller.signal,
    });

    const text = await response.text();
    if (!response.ok) {
      throw new LlmError(
        `${options.provider} request failed (${response.status}): ${text.slice(0, 500)}`,
        options.provider,
      );
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      throw new LlmError(`${options.provider} returned non-JSON`, options.provider);
    }
  } finally {
    clearTimeout(timer);
  }
}

interface AnthropicResponse {
  content?: Array<{ type?: string; text?: string }>;
  usage?: { input_tokens?: number; output_tokens?: number };
  model?: string;
}

export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic';

  constructor(
    private readonly apiKey: string,
    readonly model = 'claude-sonnet-4-5',
    private readonly pricing: TokenPricing = { inputPerMillion: 3, outputPerMillion: 15 },
  ) {}

  async complete(request: LlmRequest): Promise<LlmResult> {
    const started = Date.now();
    const response = await postJson<AnthropicResponse>({
      provider: this.name,
      url: 'https://api.anthropic.com/v1/messages',
      headers: {
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: {
        model: this.model,
        max_tokens: request.maxTokens,
        temperature: request.temperature ?? 0.2,
        system: request.system,
        messages: request.messages
          .filter((message) => message.role !== 'system')
          .map((message) => ({ role: message.role, content: message.content })),
      },
    });

    const text =
      response.content
        ?.filter((item) => item.type === 'text' || item.text)
        .map((item) => item.text ?? '')
        .join('\n') ?? '';

    const usage = {
      inputTokens: response.usage?.input_tokens ?? 0,
      outputTokens: response.usage?.output_tokens ?? 0,
    };

    return {
      text,
      provider: this.name,
      model: response.model ?? this.model,
      usage: { ...usage, costUsd: estimateCost(usage, this.pricing) },
      latencyMs: Date.now() - started,
      fallback: false,
    };
  }
}

interface OpenAiResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
}

export class OpenAiCompatibleProvider implements LlmProvider {
  constructor(
    readonly name: 'openai' | 'deepseek',
    private readonly apiKey: string,
    readonly model: string,
    private readonly baseUrl: string,
    private readonly pricing: TokenPricing,
  ) {}

  async complete(request: LlmRequest): Promise<LlmResult> {
    const started = Date.now();
    const response = await postJson<OpenAiResponse>({
      provider: this.name,
      url: this.baseUrl,
      headers: { authorization: `Bearer ${this.apiKey}` },
      body: {
        model: this.model,
        max_tokens: request.maxTokens,
        temperature: request.temperature ?? 0.2,
        messages: [
          { role: 'system', content: request.system },
          ...request.messages.filter((message) => message.role !== 'system'),
        ],
        ...(request.json ? { response_format: { type: 'json_object' } } : {}),
      },
    });

    const text = response.choices?.[0]?.message?.content ?? '';
    const usage = {
      inputTokens: response.usage?.prompt_tokens ?? 0,
      outputTokens: response.usage?.completion_tokens ?? 0,
    };

    return {
      text,
      provider: this.name,
      model: response.model ?? this.model,
      usage: { ...usage, costUsd: estimateCost(usage, this.pricing) },
      latencyMs: Date.now() - started,
      fallback: false,
    };
  }
}

export function createAnthropicProvider(apiKey: string, model?: string): LlmProvider {
  return new AnthropicProvider(apiKey, model);
}

export function createOpenAiProvider(apiKey: string, model?: string): LlmProvider {
  return new OpenAiCompatibleProvider(
    'openai',
    apiKey,
    model ?? 'gpt-4o-mini',
    'https://api.openai.com/v1/chat/completions',
    { inputPerMillion: 0.15, outputPerMillion: 0.6 },
  );
}

export function createDeepSeekProvider(apiKey: string, model?: string): LlmProvider {
  return new OpenAiCompatibleProvider(
    'deepseek',
    apiKey,
    model ?? 'deepseek-chat',
    'https://api.deepseek.com/chat/completions',
    { inputPerMillion: 0.27, outputPerMillion: 1.1 },
  );
}
