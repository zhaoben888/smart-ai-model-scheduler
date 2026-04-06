/**
 * 智能模型自动调度系统 - 配置文件
 * 用于自动选择最适合的AI模型处理不同复杂度的问题
 */

export interface ModelConfig {
  id: string;
  name: string;
  provider: 'anthropic' | 'openai' | 'google';
  costPer1kTokens: number; // 每1000个token的成本（美元）
  inputTokenPrice: number; // 输入token价格
  outputTokenPrice: number; // 输出token价格
  contextWindow: number; // 上下文窗口大小
  speed: 'fast' | 'medium' | 'slow';
  reasoning: 'basic' | 'intermediate' | 'advanced';
  codeUnderstanding: 'poor' | 'good' | 'excellent';
  complexityRange: [number, number]; // [最小复杂度, 最大复杂度] (0-100)
  maxRetries: number;
  timeoutSeconds: number;
}

export interface ComplexityAnalysis {
  score: number; // 0-100
  reason: string;
  category: 'simple' | 'moderate' | 'complex' | 'very_complex';
  confidence: number; // 0-1
  indicators: string[];
}

export interface SchedulingDecision {
  selectedModel: ModelConfig;
  alternatives: ModelConfig[];
  estimatedCost: number;
  estimatedTokens: number;
  rationale: string;
}

// 模型配置库
export const modelConfigs: ModelConfig[] = [
  // Claude 模型配置
  {
    id: 'claude-haiku-4.5',
    name: 'Claude Haiku 4.5',
    provider: 'anthropic',
    costPer1kTokens: 0.00080,
    inputTokenPrice: 0.000080, // $0.80 per 1M input tokens
    outputTokenPrice: 0.000240, // $2.40 per 1M output tokens
    contextWindow: 200000,
    speed: 'fast',
    reasoning: 'basic',
    codeUnderstanding: 'good',
    complexityRange: [0, 30],
    maxRetries: 3,
    timeoutSeconds: 15,
  },
  {
    id: 'claude-sonnet-4',
    name: 'Claude Sonnet 4',
    provider: 'anthropic',
    costPer1kTokens: 0.003,
    inputTokenPrice: 0.000300, // $3 per 1M input tokens
    outputTokenPrice: 0.001500, // $15 per 1M output tokens
    contextWindow: 200000,
    speed: 'medium',
    reasoning: 'intermediate',
    codeUnderstanding: 'excellent',
    complexityRange: [20, 70],
    maxRetries: 3,
    timeoutSeconds: 30,
  },
  {
    id: 'claude-opus',
    name: 'Claude Opus',
    provider: 'anthropic',
    costPer1kTokens: 0.015,
    inputTokenPrice: 0.001500, // $15 per 1M input tokens
    outputTokenPrice: 0.0750, // $75 per 1M output tokens
    contextWindow: 200000,
    speed: 'slow',
    reasoning: 'advanced',
    codeUnderstanding: 'excellent',
    complexityRange: [60, 100],
    maxRetries: 2,
    timeoutSeconds: 60,
  },

  // OpenAI 模型配置
  {
    id: 'gpt-4o-mini',
    name: 'GPT-4o Mini',
    provider: 'openai',
    costPer1kTokens: 0.00015,
    inputTokenPrice: 0.000015, // $0.15 per 1M input tokens
    outputTokenPrice: 0.000060, // $0.60 per 1M output tokens
    contextWindow: 128000,
    speed: 'fast',
    reasoning: 'basic',
    codeUnderstanding: 'good',
    complexityRange: [0, 25],
    maxRetries: 3,
    timeoutSeconds: 15,
  },
  {
    id: 'gpt-4-turbo',
    name: 'GPT-4 Turbo',
    provider: 'openai',
    costPer1kTokens: 0.01,
    inputTokenPrice: 0.001000, // $10 per 1M input tokens
    outputTokenPrice: 0.003000, // $30 per 1M output tokens
    contextWindow: 128000,
    speed: 'medium',
    reasoning: 'advanced',
    codeUnderstanding: 'excellent',
    complexityRange: [40, 90],
    maxRetries: 3,
    timeoutSeconds: 45,
  },

  // Google Gemini 模型配置
  {
    id: 'gemini-1.5-flash',
    name: 'Gemini 1.5 Flash',
    provider: 'google',
    costPer1kTokens: 0.000075,
    inputTokenPrice: 0.0000375, // $0.375 per 1M input tokens
    outputTokenPrice: 0.00015, // $1.50 per 1M output tokens
    contextWindow: 1000000,
    speed: 'fast',
    reasoning: 'basic',
    codeUnderstanding: 'good',
    complexityRange: [0, 28],
    maxRetries: 3,
    timeoutSeconds: 20,
  },
  {
    id: 'gemini-2.0-pro',
    name: 'Gemini 2.0 Pro',
    provider: 'google',
    costPer1kTokens: 0.004,
    inputTokenPrice: 0.0002, // $2 per 1M input tokens
    outputTokenPrice: 0.001, // $10 per 1M output tokens
    contextWindow: 1000000,
    speed: 'medium',
    reasoning: 'advanced',
    codeUnderstanding: 'excellent',
    complexityRange: [50, 100],
    maxRetries: 3,
    timeoutSeconds: 45,
  },
];

// 复杂度评估关键词
export const complexityIndicators = {
  simple: [
    'explain',
    'translate',
    'summarize',
    'format',
    'convert',
    'list',
    'simple',
    'basic',
    '什么是',
    '解释',
    '总结',
    '翻译',
  ],
  moderate: [
    'debug',
    'analyze',
    'refactor',
    'improve',
    'optimize',
    'fix bug',
    'error',
    'issue',
    '错误',
    '问题',
    '调试',
    '优化',
  ],
  complex: [
    'implement',
    'architecture',
    'design pattern',
    'security',
    'performance',
    'cryptography',
    'blockchain',
    'algorithm',
    'complex',
    '实现',
    '架构',
    '设计',
    '安全',
    '密钥',
    '转账',
  ],
  veryComplex: [
    'quantum',
    'neural network',
    'deep learning',
    'advanced algorithm',
    'distributed system',
    '量子',
    '神经网络',
    '深度学习',
    '分布式',
  ],
};

// 错误模式匹配
export const errorPatterns = {
  syntaxError: /SyntaxError|unexpected token|invalid syntax/i,
  typeError: /TypeError|type.*mismatch|cannot|undefined/i,
  runtimeError: /Error|exception|failed|crashed/i,
  authError: /401|403|unauthorized|forbidden|permission|auth/i,
  cryptoError: /key|signature|verify|encrypt|decrypt|crypto/i,
  networkError: /network|timeout|connection|request failed/i,
  resourceError: /out of memory|too large|limit exceeded/i,
};

export const errorComplexityMap = {
  syntaxError: 10, // 简单
  typeError: 25, // 简单-中等
  runtimeError: 40, // 中等
  authError: 35, // 中等
  cryptoError: 70, // 复杂
  networkError: 45, // 中等-复杂
  resourceError: 50, // 中等-复杂
};
