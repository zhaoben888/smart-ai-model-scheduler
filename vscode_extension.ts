/**
 * VS Code 插件 - 智能模型调度系统集成
 * 功能：在编辑器中快速发送代码错误给AI分析，自动选择最优模型
 */

import * as vscode from 'vscode';
import { SmartModelRouter, SchedulerConfig } from './smart_router_example';

export class SmartAIDebugger {
  private router: SmartModelRouter | null = null;
  private outputChannel: vscode.OutputChannel;
  private statusBar: vscode.StatusBarItem;

  constructor(context: vscode.ExtensionContext) {
    this.outputChannel = vscode.window.createOutputChannel('Smart AI Debugger');
    this.statusBar = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      100
    );
    this.statusBar.command = 'smartai.showStatus';
    this.statusBar.text = '🤖 Smart AI Ready';
    this.statusBar.show();

    this.setupCommands(context);
    this.loadConfiguration();
  }

  /**
   * 设置VS Code命令
   */
  private setupCommands(context: vscode.ExtensionContext): void {
    // 初始化插件配置
    context.subscriptions.push(
      vscode.commands.registerCommand('smartai.init', async () => {
        const apiKeys = await this.gatherAPIKeys();
        if (apiKeys) {
          this.router = new SmartModelRouter({
            apiKeys,
            debug: true,
          });
          vscode.window.showInformationMessage('✅ Smart AI Debugger 已初始化');
        }
      })
    );

    // 分析选中的错误
    context.subscriptions.push(
      vscode.commands.registerCommand('smartai.analyzeError', async () => {
        await this.analyzeError();
      })
    );

    // 分析整个文件
    context.subscriptions.push(
      vscode.commands.registerCommand('smartai.analyzeFile', async () => {
        await this.analyzeFile();
      })
    );

    // 查看统计信息
    context.subscriptions.push(
      vscode.commands.registerCommand('smartai.showStats', async () => {
        await this.showStats();
      })
    );

    // 右键菜单 - 分析错误
    context.subscriptions.push(
      vscode.commands.registerCommand('smartai.contextAnalyze', async (uri: vscode.Uri) => {
        const editor = vscode.window.activeTextEditor;
        if (editor) {
          await this.analyzeError();
        }
      })
    );

    // 快捷键处理
    context.subscriptions.push(
      vscode.commands.registerCommand('smartai.askAI', async () => {
        await this.askAI();
      })
    );
  }

  /**
   * 收集API密钥
   */
  private async gatherAPIKeys(): Promise<SchedulerConfig['apiKeys'] | null> {
    const config = vscode.workspace.getConfiguration('smartai');

    // 尝试从配置文件中获取
    const anthropicKey = config.get<string>('anthropicKey');
    const openaiKey = config.get<string>('openaiKey');
    const googleKey = config.get<string>('googleKey');

    if (anthropicKey && openaiKey && googleKey) {
      return { anthropic: anthropicKey, openai: openaiKey, google: googleKey };
    }

    // 询问用户输入
    const keys: SchedulerConfig['apiKeys'] = {
      anthropic: anthropicKey || (await this.promptForKey('Anthropic')),
      openai: openaiKey || (await this.promptForKey('OpenAI')),
      google: googleKey || (await this.promptForKey('Google')),
    };

    return keys;
  }

  /**
   * 提示用户输入API密钥
   */
  private async promptForKey(provider: string): Promise<string> {
    const input = await vscode.window.showInputBox({
      prompt: `请输入 ${provider} API Key`,
      password: true,
      placeHolder: `${provider} API Key`,
    });

    if (!input) {
      throw new Error(`${provider} API Key 未提供`);
    }

    return input;
  }

  /**
   * 分析选中的错误或代码
   */
  private async analyzeError(): Promise<void> {
    if (!this.router) {
      vscode.window.showErrorMessage('请先初始化插件 (Run: Smart AI: Init)');
      return;
    }

    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showErrorMessage('没有打开的编辑器');
      return;
    }

    // 获取选中文本或整行
    const selection = editor.selection;
    let code = '';

    if (!selection.isEmpty) {
      code = editor.document.getText(selection);
    } else {
      // 获取当前行
      const line = editor.document.lineAt(selection.active.line);
      code = line.text;
    }

    if (!code.trim()) {
      vscode.window.showErrorMessage('请选择要分析的代码或错误消息');
      return;
    }

    // 显示分析进度
    this.statusBar.text = '🔄 分析中...';

    try {
      const result = await this.router.processQuery(
        `以下是我遇到的代码或错误，请分析并给出解决方案：\n\n${code}`,
        {
          maxTokens: 2048,
          temperature: 0.7,
        }
      );

      // 显示结果
      this.displayResult(result);
    } catch (error) {
      vscode.window.showErrorMessage(`分析失败: ${error}`);
    } finally {
      this.statusBar.text = '🤖 Smart AI Ready';
    }
  }

  /**
   * 分析整个文件
   */
  private async analyzeFile(): Promise<void> {
    if (!this.router) {
      vscode.window.showErrorMessage('请先初始化插件');
      return;
    }

    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showErrorMessage('没有打开的编辑器');
      return;
    }

    const code = editor.document.getText();

    this.statusBar.text = '🔄 分析中...';

    try {
      const result = await this.router.processQuery(
        `请分析以下完整代码文件，找出潜在的问题、性能瓶颈或改进建议：\n\n${code}`,
        {
          maxTokens: 4096,
          temperature: 0.5,
        }
      );

      this.displayResult(result);
    } catch (error) {
      vscode.window.showErrorMessage(`分析失败: ${error}`);
    } finally {
      this.statusBar.text = '🤖 Smart AI Ready';
    }
  }

  /**
   * 自由提问
   */
  private async askAI(): Promise<void> {
    if (!this.router) {
      vscode.window.showErrorMessage('请先初始化插件');
      return;
    }

    const question = await vscode.window.showInputBox({
      prompt: '向AI提问',
      placeHolder: '输入你的问题...',
    });

    if (!question) return;

    this.statusBar.text = '🔄 分析中...';

    try {
      const result = await this.router.processQuery(question);
      this.displayResult(result);
    } catch (error) {
      vscode.window.showErrorMessage(`提问失败: ${error}`);
    } finally {
      this.statusBar.text = '🤖 Smart AI Ready';
    }
  }

  /**
   * 显示分析结果
   */
  private displayResult(result: Awaited<ReturnType<SmartModelRouter['processQuery']>>): void {
    this.outputChannel.clear();
    this.outputChannel.appendLine('═'.repeat(60));
    this.outputChannel.appendLine('🤖 Smart AI 分析结果');
    this.outputChannel.appendLine('═'.repeat(60));
    this.outputChannel.appendLine('');

    // 显示决策信息
    this.outputChannel.appendLine('📊 决策信息:');
    this.outputChannel.appendLine(`  • 选择模型: ${result.selectedModel}`);
    this.outputChannel.appendLine(`  • 复杂度评分: ${result.complexity}/100`);
    this.outputChannel.appendLine(`  • 预计成本: $${result.estimatedCost.toFixed(5)}`);
    this.outputChannel.appendLine(`  • 实际成本: $${result.actualCost.toFixed(5)}`);

    if (result.alternatives.length > 0) {
      this.outputChannel.appendLine(`  • 备选方案: ${result.alternatives.join(', ')}`);
    }

    this.outputChannel.appendLine('');
    this.outputChannel.appendLine('⏱️  耗时信息:');
    this.outputChannel.appendLine(`  • 复杂度分析: ${result.timing.complexityAnalysis}ms`);
    this.outputChannel.appendLine(`  • API调用: ${result.timing.apiCall}ms`);
    this.outputChannel.appendLine(`  • 总耗时: ${result.timing.total}ms`);

    this.outputChannel.appendLine('');
    this.outputChannel.appendLine('═'.repeat(60));
    this.outputChannel.appendLine('📝 AI 回复:');
    this.outputChannel.appendLine('═'.repeat(60));
    this.outputChannel.appendLine('');
    this.outputChannel.appendLine(result.answer);

    // 显示输出面板
    this.outputChannel.show(true);
  }

  /**
   * 显示统计信息
   */
  private async showStats(): Promise<void> {
    if (!this.router) {
      vscode.window.showErrorMessage('请先初始化插件');
      return;
    }

    const stats = this.router.getStats();

    const statsText = `
📊 **使用统计信息**

- **总请求数**: ${stats.totalRequests}
- **成功率**: ${(stats.successRate * 100).toFixed(1)}%
- **总成本**: $${stats.totalCost.toFixed(3)}
- **平均成本**: $${stats.averageCost.toFixed(5)}

**模型使用分布:**
${Object.entries(stats.modelUsage)
  .map(([model, count]) => `- ${model}: ${count}次`)
  .join('\n')}

**复杂度分布:**
- 简单 (0-30): ${stats.complexityDistribution.simple}次
- 中等 (30-50): ${stats.complexityDistribution.moderate}次
- 复杂 (50-75): ${stats.complexityDistribution.complex}次
- 非常复杂 (75-100): ${stats.complexityDistribution.veryComplex}次
    `;

    const doc = await vscode.workspace.openTextDocument({
      language: 'markdown',
      content: statsText,
    });

    await vscode.window.showTextDocument(doc);
  }

  /**
   * 加载配置
   */
  private loadConfiguration(): void {
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('smartai')) {
        this.outputChannel.appendLine('⚙️ 配置已更新');
      }
    });
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.outputChannel.dispose();
    this.statusBar.dispose();
  }
}

/**
 * 插件激活入口
 */
export async function activate(context: vscode.ExtensionContext) {
  const debugger = new SmartAIDebugger(context);

  context.subscriptions.push(debugger);

  console.log('✅ Smart AI Debugger 扩展已激活');
}

/**
 * 插件停用入口
 */
export function deactivate() {
  console.log('❌ Smart AI Debugger 扩展已停用');
}
