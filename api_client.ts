/**
 * 智能模型自动调度系统 - API集成模块
 * 支持与多个AI供应商的API集成
 */

import { ModelConfig, SchedulingDecision } from './model_scheduler_config';

export interface APIResponse {
  content: string;
  tokens: {
    input: number;
    output: number;
  };
  cost: number;
  model: string;
  timestamp: Date;
}

export interface APICallOptions {
  temperature?: number;
  maxTokens?: number;
  timeout?: number;
  retryCount?: number;
}

export class UnifiedAPIClient {
  private apiKeys: {
    anthropic?: string;
    openai?: string;
    google?: string;
  };

  private requestCache: Map<string, APIResponse> = new Map();
  private rateLimitTracking: Map<string, { count: number; resetTime: Date }> = new Map();

  constructor(apiKeys?: { anthropic?: string; openai?: string; google?: string }) {
    this.apiKeys = apiKeys || {};
  }

  /**
   * 执行统一的API调用接口
   */
  async callModel(
    decision: SchedulingDecision,
    userQuery: string,
    options: APICallOptions = {}
  ): Promise<APIResponse> {
    const { selectedModel } = decision;
    const cacheKey = `${selectedModel.id}:${userQuery.substring(0, 100)}`;

    // 检查缓存
    if (this.requestCache.has(cacheKey)) {
      return this.requestCache.get(cacheKey)!;
    }

    // 检查速率限制
    await this.checkRateLimit(selectedModel.provider);

    try {
      let response: APIResponse;

      switch (selectedModel.provider) {
        case 'anthropic':
          response = await this.callClaudeAPI(selectedModel, userQuery, options);
          break;
        case 'openai':
          response = await this.callOpenAIAPI(selectedModel, userQuery, options);
          break;
        case 'google':
          response = await this.callGoogleAPI(selectedModel, userQuery, options);
          break;
        default:
          throw new Error(`Unsupported provider: ${selectedModel.provider}`);
      }

      // 缓存成功的响应
      this.requestCache.set(cacheKey, response);
      return response;
    } catch (error) {
      throw new Error(
        `Failed to call ${selectedModel.name}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * 调用Claude API
   */
  private async callClaudeAPI(
    model: ModelConfig,
    userQuery: string,
    options: APICallOptions
  ): Promise<APIResponse> {
    const apiKey = this.apiKeys.anthropic;
    if (!apiKey) {
      throw new Error('Anthropic API key not provided');
    }

    const payload = {
      model: model.id,
      max_tokens: options.maxTokens || 2048,
      messages: [
        {
          role: 'user',
          content: userQuery,
        },
      ],
      temperature: options.temperature || 0.7,
    };

    const response = await this.makeRequest(
      'https://api.anthropic.com/v1/messages',
      payload,
      apiKey,
      options.timeout || model.timeoutSeconds * 1000
    );

    const inputTokens = response.usage?.input_tokens || 0;
    const outputTokens = response.usage?.output_tokens || 0;
    const cost =
      (inputTokens * model.inputTokenPrice + outputTokens * model.outputTokenPrice) / 1000;

    return {
      content: response.content[0]?.text || '',
      tokens: {
        input: inputTokens,
        output: outputTokens,
      },
      cost,
      model: model.name,
      timestamp: new Date(),
    };
  }

  /**
   * 调用OpenAI API
   */
  private async callOpenAIAPI(
    model: ModelConfig,
    userQuery: string,
    options: APICallOptions
  ): Promise<APIResponse> {
    const apiKey = this.apiKeys.openai;
    if (!apiKey) {
      throw new Error('OpenAI API key not provided');
    }

    const payload = {
      model: model.id,
      max_tokens: options.maxTokens || 2048,
      messages: [
        {
          role: 'user',
          content: userQuery,
        },
      ],
      temperature: options.temperature || 0.7,
    };

    const response = await this.makeRequest(
      'https://api.openai.com/v1/chat/completions',
      payload,
      apiKey,
      options.timeout || model.timeoutSeconds * 1000
    );

    const inputTokens = response.usage?.prompt_tokens || 0;
    const outputTokens = response.usage?.completion_tokens || 0;
    const cost =
      (inputTokens * model.inputTokenPrice + outputTokens * model.outputTokenPrice) / 1000;

    return {
      content: response.choices[0]?.message?.content || '',
      tokens: {
        input: inputTokens,
        output: outputTokens,
      },
      cost,
      model: model.name,
      timestamp: new Date(),
    };
  }

  /**
   * 调用Google Gemini API
   */
  private async callGoogleAPI(
    model: ModelConfig,
    userQuery: string,
    options: APICallOptions
  ): Promise<APIResponse> {
    const apiKey = this.apiKeys.google;
    if (!apiKey) {
      throw new Error('Google API key not provided');
    }

    const payload = {
      contents: [
        {
          parts: [
            {
              text: userQuery,
            },
          ],
        },
      ],
      generationConfig: {
        maxOutputTokens: options.maxTokens || 2048,
        temperature: options.temperature || 0.7,
      },
    };

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model.id}:generateContent?key=${apiKey}`;

    const response = await this.makeRequest(
      url,
      payload,
      '',
      options.timeout || model.timeoutSeconds * 1000
    );

    const inputTokens = response.usageMetadata?.prompt_token_count || 0;
    const outputTokens = response.usageMetadata?.candidates_token_count || 0;
    const cost =
      (inputTokens * model.inputTokenPrice + outputTokens * model.outputTokenPrice) / 1000;

    return {
      content: response.candidates[0]?.content?.parts[0]?.text || '',
      tokens: {
        input: inputTokens,
        output: outputTokens,
      },
      cost,
      model: model.name,
      timestamp: new Date(),
    };
  }

  /**
   * 通用HTTP请求方法
   */
  private async makeRequest(
    url: string,
    payload: any,
    apiKey: string,
    timeout: number
  ): Promise<any> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`API request failed: ${response.status} ${response.statusText}`);
      }

      return await response.json();
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * 检查速率限制
   */
  private async checkRateLimit(provider: string): Promise<void> {
    const now = new Date();
    const tracking = this.rateLimitTracking.get(provider);

    if (tracking && tracking.resetTime > now) {
      // 在重置时间之前，等待
      const waitTime = tracking.resetTime.getTime() - now.getTime();
      if (waitTime > 0) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(waitTime, 1000)));
      }
    }

    // 更新追踪信息
    const count = (tracking?.count || 0) + 1;
    const resetTime = new Date(now.getTime() + 60000); // 每分钟重置

    this.rateLimitTracking.set(provider, { count, resetTime });
  }

  /**
   * 清除缓存
   */
  clearCache(): void {
    this.requestCache.clear();
  }

  /**
   * 设置API密钥
   */
  setAPIKeys(keys: { anthropic?: string; openai?: string; google?: string }): void {
    this.apiKeys = { ...this.apiKeys, ...keys };
  }
}

export const apiClient = new UnifiedAPIClient();
