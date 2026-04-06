/**
 * 智能模型自动调度系统 - 核心引擎
 * 自动分析问题复杂度并选择最优模型
 */

import {
  ModelConfig,
  ComplexityAnalysis,
  SchedulingDecision,
  modelConfigs,
  complexityIndicators,
  errorPatterns,
  errorComplexityMap,
} from './model_scheduler_config';

export class IntelligentModelScheduler {
  private userPreferences: {
    maxCostPerRequest?: number; // 最大单次成本
    preferFast?: boolean; // 是否优先快速响应
    minReliability?: number; // 最小可靠性(0-1)
    excludeProviders?: string[]; // 排除的供应商
    apiKeys: {
      anthropic?: string;
      openai?: string;
      google?: string;
    };
  };

  private requestHistory: Array<{
    query: string;
    complexity: number;
    selectedModel: string;
    success: boolean;
    cost: number;
    timestamp: Date;
  }> = [];

  constructor(apiKeys?: { anthropic?: string; openai?: string; google?: string }) {
    this.userPreferences = {
      apiKeys: apiKeys || {},
      maxCostPerRequest: 0.50, // 默认最多花费0.5美元
      minReliability: 0.7,
    };
  }

  /**
   * 分析用户输入的复杂度
   */
  analyzeComplexity(input: string): ComplexityAnalysis {
    const lowerInput = input.toLowerCase();
    let baseScore = 0;
    const indicators: string[] = [];
    let matchedCategory = 'simple';

    // 检查是否包含错误信息
    let errorType = '';
    let errorScore = 0;

    for (const [type, pattern] of Object.entries(errorPatterns)) {
      if (pattern.test(input)) {
        errorType = type;
        errorScore = (errorComplexityMap as any)[type] || 30;
        indicators.push(`错误类型: ${type}`);
        baseScore = Math.max(baseScore, errorScore);
        break;
      }
    }

    // 检查关键词指示
    for (const [category, keywords] of Object.entries(complexityIndicators)) {
      const matches = keywords.filter((kw) => lowerInput.includes(kw.toLowerCase()));
      if (matches.length > 0) {
        const categoryScores = {
          simple: 15,
          moderate: 45,
          complex: 70,
          veryComplex: 90,
        };
        baseScore = Math.max(baseScore, (categoryScores as any)[category] || 0);
        matchedCategory = category;
        indicators.push(...matches.slice(0, 3));
      }
    }

    // 分析输入长度和内容复杂性
    const inputLength = input.length;
    if (inputLength > 2000) {
      baseScore += 10;
      indicators.push('大量输入内容');
    }

    // 检查代码块数量
    const codeBlocks = (input.match(/```/g) || []).length / 2;
    baseScore += Math.min(codeBlocks * 8, 20);
    if (codeBlocks > 0) {
      indicators.push(`${codeBlocks}个代码块`);
    }

    // 检查特殊领域关键词
    const specialDomains = {
      blockchain: ['私钥', 'metamask', '钱包', 'web3', 'solidity', 'contract'],
      security: ['安全', 'ssl', 'tls', '加密', '签名', '验证'],
      performance: ['性能', 'benchmark', '优化', 'profile', 'memory leak'],
      concurrency: ['并发', '锁', 'race condition', 'deadlock', '线程'],
    };

    for (const [domain, keywords] of Object.entries(specialDomains)) {
      if (keywords.some((kw) => lowerInput.includes(kw))) {
        baseScore += 15;
        indicators.push(`${domain}领域`);
        break;
      }
    }

    // 最终分数规范化
    const finalScore = Math.min(100, Math.max(0, baseScore));

    // 确定难度类别
    let category: 'simple' | 'moderate' | 'complex' | 'very_complex';
    if (finalScore < 30) {
      category = 'simple';
    } else if (finalScore < 50) {
      category = 'moderate';
    } else if (finalScore < 75) {
      category = 'complex';
    } else {
      category = 'very_complex';
    }

    return {
      score: finalScore,
      reason: `基于输入内容分析，复杂度评分为 ${finalScore}/100`,
      category,
      confidence: Math.min(0.95, 0.5 + indicators.length * 0.1),
      indicators: [...new Set(indicators)].slice(0, 5),
    };
  }

  /**
   * 获取合适的模型列表（按优先级排序）
   */
  getEligibleModels(complexity: ComplexityAnalysis): ModelConfig[] {
    return modelConfigs
      .filter((model) => {
        // 检查复杂度范围
        const withinRange =
          complexity.score >= model.complexityRange[0] &&
          complexity.score <= model.complexityRange[1];

        // 检查排除条件
        const notExcluded = !this.userPreferences.excludeProviders?.includes(
          model.provider
        );

        // 检查API密钥是否可用
        const hasApiKey =
          (this.userPreferences.apiKeys as any)[model.provider] !== undefined;

        return withinRange && notExcluded && hasApiKey;
      })
      .sort((a, b) => {
        // 按照以下优先级排序
        // 1. 代码理解能力
        const codeScores = { poor: 0, good: 2, excellent: 3 };
        const aCodeScore = (codeScores as any)[a.codeUnderstanding] || 0;
        const bCodeScore = (codeScores as any)[b.codeUnderstanding] || 0;

        if (aCodeScore !== bCodeScore) {
          return bCodeScore - aCodeScore;
        }

        // 2. 成本效益（成本越低越优先）
        if (a.costPer1kTokens !== b.costPer1kTokens) {
          return a.costPer1kTokens - b.costPer1kTokens;
        }

        // 3. 速度
        const speedScores = { fast: 3, medium: 2, slow: 1 };
        return (speedScores as any)[b.speed] - (speedScores as any)[a.speed];
      });
  }

  /**
   * 做出最终的模型调度决策
   */
  makeSchedulingDecision(query: string): SchedulingDecision {
    const complexity = this.analyzeComplexity(query);
    const eligibleModels = this.getEligibleModels(complexity);

    if (eligibleModels.length === 0) {
      throw new Error(
        `没有找到符合要求的模型。复杂度: ${complexity.score}, 排除的提供商: ${this.userPreferences.excludeProviders?.join(',')}`
      );
    }

    const selectedModel = eligibleModels[0];

    // 估算成本和token数量
    const estimatedInputTokens = Math.min(query.length / 4, 1000); // 粗略估算
    const estimatedOutputTokens = estimatedInputTokens * 0.5; // 假设输出是输入的50%
    const estimatedCost =
      (estimatedInputTokens * selectedModel.inputTokenPrice +
        estimatedOutputTokens * selectedModel.outputTokenPrice) /
      1000;

    const rationale =
      `选择 ${selectedModel.name} 的原因: ` +
      `复杂度评分 ${complexity.score}/100 (${complexity.category}), ` +
      `预计成本 $${estimatedCost.toFixed(5)}, ` +
      `代码理解能力 ${selectedModel.codeUnderstanding}, ` +
      `响应速度 ${selectedModel.speed}`;

    return {
      selectedModel,
      alternatives: eligibleModels.slice(1, 3),
      estimatedCost,
      estimatedTokens: estimatedInputTokens + estimatedOutputTokens,
      rationale,
    };
  }

  /**
   * 记录请求历史用于优化
   */
  recordRequest(
    query: string,
    selectedModel: string,
    success: boolean,
    actualCost: number
  ): void {
    const complexity = this.analyzeComplexity(query);
    this.requestHistory.push({
      query,
      complexity: complexity.score,
      selectedModel,
      success,
      cost: actualCost,
      timestamp: new Date(),
    });
  }

  /**
   * 获取使用统计信息
   */
  getStatistics() {
    const stats = {
      totalRequests: this.requestHistory.length,
      successRate: 0,
      totalCost: 0,
      averageCost: 0,
      modelUsage: {} as Record<string, number>,
      complexityDistribution: { simple: 0, moderate: 0, complex: 0, veryComplex: 0 },
    };

    if (stats.totalRequests === 0) {
      return stats;
    }

    let successCount = 0;
    const complexityAnalysis = this.analyzeComplexity('');

    for (const record of this.requestHistory) {
      // 成功率
      if (record.success) successCount++;

      // 成本统计
      stats.totalCost += record.cost;

      // 模型使用统计
      stats.modelUsage[record.selectedModel] =
        (stats.modelUsage[record.selectedModel] || 0) + 1;

      // 复杂度分布
      if (record.complexity < 30) {
        stats.complexityDistribution.simple++;
      } else if (record.complexity < 50) {
        stats.complexityDistribution.moderate++;
      } else if (record.complexity < 75) {
        stats.complexityDistribution.complex++;
      } else {
        stats.complexityDistribution.veryComplex++;
      }
    }

    stats.successRate = successCount / stats.totalRequests;
    stats.averageCost = stats.totalCost / stats.totalRequests;

    return stats;
  }

  /**
   * 更新用户偏好
   */
  setPreferences(prefs: Partial<typeof this.userPreferences>): void {
    this.userPreferences = {
      ...this.userPreferences,
      ...prefs,
    };
  }
}

// 导出单例
export const scheduler = new IntelligentModelScheduler();
