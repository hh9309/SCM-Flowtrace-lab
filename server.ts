import 'dotenv/config';
import express from 'express';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { SCM_SCENARIOS } from './src/data/scmData.ts';
import { generatePythonScript } from './src/utils/simulationEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.post('/api/ai/diagnose', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: '未检测到有效 GEMINI_API_KEY，请在 AI Studio 的 Settings > Secrets 中配置后再试。',
    });
    return;
  }

  try {
    const { scenarioTitle, industry, totalLeadTimeHours, pcePercent, nodes, activeTickets } = req.body ?? {};
    if (!scenarioTitle || !Array.isArray(nodes)) {
      res.status(400).json({ error: '缺少必要流程拓扑与耗时诊断数据。' });
      return;
    }

    const prompt = `你是一位资深的供应链流程架构师与约束理论（TOC）专家。请基于以下实时供应链流转指标，使用简体中文输出深度瓶颈诊断与流程重构方案。

场景名称：${scenarioTitle}（行业：${industry ?? '供应链'}）
端到端总周期：${totalLeadTimeHours} 小时
流程周期效率（PCE）：${pcePercent}%

各节点耗时与排队数据：
${nodes
  .map(
    (n: {
      name: string;
      stage: string;
      role: string;
      vaHours: number;
      nvaWaitHours: number;
      wipCount: number;
      slaHours: number;
      gateName: string;
      isBottleneck?: boolean;
    }) =>
      `- [${n.stage}] ${n.name}（责任角色：${n.role}，门禁：${n.gateName}）：增值 ${n.vaHours}h，等待 ${n.nvaWaitHours}h，WIP积压 ${n.wipCount} 单，SLA阈值 ${n.slaHours}h${n.isBottleneck ? '【主瓶颈节点】' : ''}`
  )
  .join('\n')}

当前活跃异常单据：
${
  Array.isArray(activeTickets) && activeTickets.length > 0
    ? activeTickets
        .map(
          (t: { id: string; type: string; nodeName: string; delayHours: number; severity: string }) =>
            `- ${t.id}（${t.type} · ${t.severity}）：卡滞于 ${t.nodeName}，超期 ${t.delayHours}h`
        )
        .join('\n')
    : '- 暂无高危异常单据'
}

请严格按 JSON 结构输出：
1. executiveSummary: 简明扼要的全局诊断综述（100字以内）。
2. hiddenWaitBlackholes: 识别2-3个隐性等待黑洞（节点名称、根因分析、预计可释放周期小时数）。
3. redundantGates: 识别1-2个门禁冗余或串行审批过度节点（门禁名称、问题说明、并行化或自动放行建议）。
4. cascadeRisks: 识别2条上游超时引发的下游连锁延误传播链（触发点、传播路径、业务影响）。
5. refactoringActions: 给出3条可落地的流程瘦身与规则调优动作（动作标题、优先级 P0/P1/P2、预期PCE提升幅度、实施说明）。`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            hiddenWaitBlackholes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  nodeName: { type: Type.STRING },
                  rootCause: { type: Type.STRING },
                  reclaimableHours: { type: Type.NUMBER },
                },
                required: ['nodeName', 'rootCause', 'reclaimableHours'],
              },
            },
            redundantGates: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  gateName: { type: Type.STRING },
                  issue: { type: Type.STRING },
                  optimization: { type: Type.STRING },
                },
                required: ['gateName', 'issue', 'optimization'],
              },
            },
            cascadeRisks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  trigger: { type: Type.STRING },
                  propagationPath: { type: Type.STRING },
                  impact: { type: Type.STRING },
                },
                required: ['trigger', 'propagationPath', 'impact'],
              },
            },
            refactoringActions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  expectedGain: { type: Type.STRING },
                  detail: { type: Type.STRING },
                },
                required: ['title', 'priority', 'expectedGain', 'detail'],
              },
            },
          },
          required: [
            'executiveSummary',
            'hiddenWaitBlackholes',
            'redundantGates',
            'cascadeRisks',
            'refactoringActions',
          ],
        },
      },
    });

    const jsonStr = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonStr);
    res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI 诊断服务暂时不可用';
    console.error('Gemini diagnose error:', err);
    res.status(500).json({ error: `AI 诊断请求失败：${message}` });
  }
});

app.post('/api/ai/chat', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: '未检测到有效 GEMINI_API_KEY，请在 AI Studio 的 Settings > Secrets 中配置后再试。',
    });
    return;
  }

  try {
    const { scenarioTitle, contextSummary, question } = req.body ?? {};
    if (!question || typeof question !== 'string') {
      res.status(400).json({ error: '请输入需要咨询的供应链流程问题。' });
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `当前分析场景：${scenarioTitle ?? '供应链全链路'}
流程上下文摘要：${contextSummary ?? '暂无'}

用户提问：${question}`,
      config: {
        systemInstruction:
          '你是 FlowTrace SCM 的供应链流程优化顾问。请用简体中文、结构清晰、务实简洁地回答用户关于控制门设计、VA/NVA时间压缩、TOC瓶颈治理与仿真参数调优的问题。避免空洞术语，优先结合数据指标给出可执行建议。',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    res.json({ answer: (response.text ?? '').trim() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI 顾问响应失败';
    console.error('Gemini chat error:', err);
    res.status(500).json({ error: `AI 对话请求失败：${message}` });
  }
});

app.post('/api/python/run', async (req, res) => {
  try {
    const { scenarioId } = req.body ?? {};
    const scenario = SCM_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) {
      res.status(400).json({ error: '无效的场景 ID，无法运行 Python 分析脚本。' });
      return;
    }

    const script = generatePythonScript(scenario);
    const startedAt = Date.now();

    const child = spawn('python3', ['-I', '-', '--json'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, 5000);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf-8');
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf-8');
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      res.status(500).json({ error: `Python 运行环境启动失败：${err.message}` });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      const elapsedMs = Date.now() - startedAt;

      if (timedOut) {
        res.status(408).json({ error: 'Python 脚本执行超时（>5000ms）。' });
        return;
      }

      const marker = '__FLOWTRACE_JSON__:';
      const markerIdx = stdout.indexOf(marker);
      let cleanStdout = stdout;
      let parsedResult: unknown = null;

      if (markerIdx !== -1) {
        cleanStdout = stdout.slice(0, markerIdx).trim();
        const jsonPart = stdout.slice(markerIdx + marker.length).trim();
        try {
          parsedResult = JSON.parse(jsonPart);
        } catch {
          parsedResult = null;
        }
      }

      res.json({
        exitCode: code ?? 0,
        elapsedMs,
        stdout: cleanStdout,
        stderr: stderr.trim(),
        result: parsedResult,
      });
    });

    child.stdin.write(script);
    child.stdin.end();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Python 执行异常';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FlowTrace SCM server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
