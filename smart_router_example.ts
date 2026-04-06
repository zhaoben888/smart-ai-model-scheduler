/**
 * 智能模型自动调度系统 - 使用示例与主程序
 */

import { IntelligentModelScheduler } from './model_scheduler_engine';
import { UnifiedAPIClient, APICallOptions } from './api_client';

interface SchedulerConfig {
  apiKeys: {
    anthropic: string;
    openai: string;
    google: string;
  };
  userPreferences?: {
    maxCostPerRequest?: number;
    preferFast?: boolean;
    excludeProviders?: string[];
  };
  debug?: boolean;
}

export class SmartModelRouter {
  private scheduler: IntelligentModelScheduler;
  private apiClient: UnifiedAPIClient;
  private debug: boolean;

  constructor(config: SchedulerConfig) {
    this.scheduler = new IntelligentModelScheduler(config.apiKeys);
    this.apiClient = new UnifiedAPIClient(config.apiKeys);
    this.debug = config.debug || false;

    if (config.userPreferences) {
      this.scheduler.setPreferences(config.userPreferences);
    }
  }

  /**
   * 处理用户查询的主入口
   */
  async processQuery(
    userQuery: string,
    options: APICallOptions = {}
  ): Promise<{
    answer: string;
    selectedModel: string;
    complexity: number;
    estimatedCost: number;
    actualCost: number;
    alternatives: string[];
    timing: {
      complexityAnalysis: number;
      apiCall: number;
      total: number;
    };
  }> {
    const startTime = Date.now();
    let complexityTime = 0;
    let apiCallTime = 0;

    try {
      // Step 1: 分析复杂度
      const complexityStart = Date.now();
      const decision = this.scheduler.makeSchedulingDecision(userQuery);
      complexityTime = Date.now() - complexityStart;

      if (this.debug) {
        console.log('\n═══ 智能模型调度决策 ═══');
        console.log(`📊 复杂度分析: ${decision.selectedModel.name}`);
        console.log(`   分数: ${decision.selectedModel.complexityRange}`);
        console.log(`💰 预计成本: $${decision.estimatedCost.toFixed(5)}`);
        console.log(`🔍 选择理由: ${decision.rationale}`);
        console.log(`📌 备选方案: ${decision.alternatives.map((m) => m.name).join(', ')}`);
      }

      // Step 2: 调用API
      const apiStart = Date.now();
      const response = await this.apiClient.callModel(decision, userQuery, options);
      apiCallTime = Date.now() - apiStart;

      const totalTime = Date.now() - startTime;

      // Step 3: 记录请求
      this.scheduler.recordRequest(
        userQuery,
        decision.selectedModel.name,
        true,
        response.cost
      );

      if (this.debug) {
        console.log(`\n✅ API 调用成功`);
        console.log(`   使用tokens: ${response.tokens.input} (输入) + ${response.tokens.output} (输出)`);
        console.log(`   实际成本: $${response.cost.toFixed(5)}`);
        console.log(`⏱️  耗时: ${totalTime}ms (分析: ${complexityTime}ms, API: ${apiCallTime}ms)`);
      }

      return {
        answer: response.content,
        selectedModel: response.model,
        complexity: decision.selectedModel.complexityRange[0],
        estimatedCost: decision.estimatedCost,
        actualCost: response.cost,
        alternatives: decision.alternatives.map((m) => m.name),
        timing: {
          complexityAnalysis: complexityTime,
          apiCall: apiCallTime,
          total: totalTime,
        },
      };
    } catch (error) {
      console.error('❌ 处理查询时出错:', error);
      throw error;
    }
  }

  /**
   * 获取使用统计信息
   */
  getStats() {
    return this.scheduler.getStatistics();
  }

  /**
   * 打印统计信息
   */
  printStats(): void {
    const stats = this.getStats();
    console.log('\n═══ 使用统计信息 ═══');
    console.log(`📊 总请求数: ${stats.totalRequests}`);
    console.log(`✅ 成功率: ${(stats.successRate * 100).toFixed(1)}%`);
    console.log(`💰 总成本: $${stats.totalCost.toFixed(3)}`);
    console.log(`📈 平均成本: $${stats.averageCost.toFixed(5)}`);
    console.log(`\n模型使用分布:`);
    for (const [model, count] of Object.entries(stats.modelUsage)) {
      console.log(`  ${model}: ${count}次`);
    }
    console.log(`\n复杂度分布:`);
    console.log(`  简单 (0-30): ${stats.complexityDistribution.simple}次`);
    console.log(`  中等 (30-50): ${stats.complexityDistribution.moderate}次`);
    console.log(`  复杂 (50-75): ${stats.complexityDistribution.complex}次`);
    console.log(`  非常复杂 (75-100): ${stats.complexityDistribution.veryComplex}次`);
  }
}

/**
 * 实际应用示例
 */
export async function runExample() {
  // 初始化配置
  const config: SchedulerConfig = {
    apiKeys: {
      anthropic: process.env.ANTHROPIC_API_KEY || 'your-key-here',
      openai: process.env.OPENAI_API_KEY || 'your-key-here',
      google: process.env.GOOGLE_API_KEY || 'your-key-here',
    },
    userPreferences: {
      maxCostPerRequest: 0.50,
      preferFast: false,
      excludeProviders: [], // 可选：排除某些供应商
    },
    debug: true,
  };

  const router = new SmartModelRouter(config);

  // 测试不同复杂度的问题
  const testQueries = [
    {
      category: '简单问题',
      query: 'JavaScript中的箭头函数是什么？',
    },
    {
      category: '中等问题',
      query: `
        我的Node.js代码出现以下错误：
        TypeError: Cannot read property 'map' of undefined
        
        代码片段：
        \`\`\`javascript
        const data = fetchData();
        const items = data.items.map(item => item.id);
        \`\`\`
        
        请分析一下问题所在
      `,
    },
    {
      category: '复杂问题 - Web3钱包转账',
      query: `
        我在使用ethers.js实现MetaMask钱包转账时遇到了问题：
        
        \`\`\`javascript
        const signer = provider.getSigner();
        const tx = await signer.sendTransaction({
          to: recipientAddress,
          value: ethers.utils.parseEther("1.0")
        });
        \`\`\`
        
        错误信息：
        Error: insufficient funds for gas * price + value
        Code: INSUFFICIENT_FUNDS
        
        但我确实有足够的余额。我怎样调试这个问题？应该如何正确处理gas费用估算？
        如何确保交易安全性和正确的签名验证流程？
      `,
    },
  ];

  // 循环处理所有测试查询
  for (const { category, query } of testQueries) {
    console.log(`\n${'═'.repeat(50)}`);
    console.log(`📝 ${category}`);
    console.log(`${'═'.repeat(50)}`);

    try {
      // 实际使用中，这里需要有真实的API密钥
      // const result = await router.processQuery(query, {
      //   maxTokens: 2048,
      //   temperature: 0.7,
      // });
      //
      // console.log(`\n🤖 ${result.selectedModel} 的回复:`);
      // console.log(result.answer);

      // 为了演示，我们仅显示分析结果
      console.log(`\n⏳ 分析中...（演示模式，需要实际API密钥才能调用）`);
    } catch (error) {
      console.error(`❌ 处理失败: ${error}`);
    }
  }

  // 打印最终统计
  router.printStats();
}

// 如果直接运行此文件
if (require.main === module) {
  runExample().catch(console.error);
}
