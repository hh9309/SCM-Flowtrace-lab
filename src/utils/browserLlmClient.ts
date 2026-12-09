import { AiDiagnosisResult, ExceptionTicket, ProcessNode } from '../types/scm';

export type BrowserLlmModelId = 'gemini-3-flash' | 'deepseek-v4-pro';

export interface BrowserLlmConfig {
  model: BrowserLlmModelId;
  apiKey: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export const LLM_MODEL_OPTIONS: {
  id: BrowserLlmModelId;
  label: string;
  provider: string;
  endpointHint: string;
}[] = [
  {
    id: 'gemini-3-flash',
    label: 'gemini 3 flash',
    provider: 'Google Gemini API',
    endpointHint: 'generativelanguage.googleapis.com',
  },
  {
    id: 'deepseek-v4-pro',
    label: 'deepseek-v4-pro',
    provider: 'DeepSeek API',
    endpointHint: 'api.deepseek.com',
  },
];

function requireApiKey(config: BrowserLlmConfig): string {
  const key = config.apiKey.trim();
  if (!key) {
    throw new Error('必须先手工输入 API-Key 并确认大模型，才能发起调用。');
  }
  return key;
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

async function parseErrorMessage(res: Response, providerLabel: string): Promise<string> {
  let detail = '';
  try {
    const body = await res.json();
    detail = body?.error?.message || body?.message || JSON.stringify(body);
  } catch {
    try {
      detail = await res.text();
    } catch {
      detail = '';
    }
  }
  if (res.status === 401 || res.status === 403) {
    return `${providerLabel} 鉴权失败（HTTP ${res.status}）：请检查输入的 API-Key 是否正确或具备访问权限。${detail ? ` 详情：${detail}` : ''}`;
  }
  if (res.status === 429) {
    return `${providerLabel} 配额或速率受限（HTTP 429）：请稍后重试或检查 API-Key 额度。`;
  }
  return `${providerLabel} 请求失败（HTTP ${res.status}）：${detail || res.statusText}`;
}

async function callGeminiDirect(
  apiKey: string,
  payload: Record<string, unknown>
): Promise<string> {
  const modelCandidates = ['gemini-3-flash', 'gemini-3-flash-preview'];
  let lastError = 'Gemini 接口调用失败。';

  for (let i = 0; i < modelCandidates.length; i += 1) {
    const slug = modelCandidates[i];
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${slug}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(payload),
      }
    );

    if (res.ok) {
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts;
      const text = Array.isArray(parts)
        ? parts.map((p: { text?: string }) => p.text ?? '').join('')
        : '';
      if (!text.trim()) {
        throw new Error('Gemini 模型返回内容为空，请调整输入或稍后重试。');
      }
      return text.trim();
    }

    lastError = await parseErrorMessage(res, `Gemini (${slug})`);
    if (res.status !== 404) {
      throw new Error(lastError);
    }
  }

  throw new Error(lastError);
}

async function callDeepSeekDirect(
  apiKey: string,
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  expectJson: boolean
): Promise<string> {
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-v4-pro',
      messages,
      ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
    }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'DeepSeek (deepseek-v4-pro)'));
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('DeepSeek 模型返回内容为空，请重试。');
  }
  return content.trim();
}

export async function runBrowserDiagnose(
  config: BrowserLlmConfig,
  params: {
    scenarioTitle: string;
    industry: string;
    totalLeadTimeHours: number;
    pcePercent: number;
    nodes: ProcessNode[];
    activeTickets: ExceptionTicket[];
  }
): Promise<AiDiagnosisResult> {
  const apiKey = requireApiKey(config);

  const prompt = `你是一位资深的供应链流程架构师与约束理论（TOC）专家。请基于以下实时供应链流转指标，使用简体中文输出深度瓶颈诊断与流程重构方案。

场景名称：${params.scenarioTitle}（行业：${params.industry}）
端到端总周期：${params.totalLeadTimeHours} 小时
流程周期效率（PCE）：${params.pcePercent}%

各节点耗时与排队数据：
${params.nodes
  .map(
    (n) =>
      `- [${n.stage}] ${n.name}（责任角色：${n.role}，门禁：${n.gateName}）：增值 ${n.vaHours}h，等待 ${n.nvaWaitHours}h，WIP积压 ${n.wipCount} 单，SLA阈值 ${n.slaHours}h${n.isBottleneck ? '【主瓶颈节点】' : ''}`
  )
  .join('\n')}

当前活跃异常单据：
${
  params.activeTickets.length > 0
    ? params.activeTickets
        .map(
          (t) =>
            `- ${t.id}（${t.type} · ${t.severity}）：卡滞于 ${t.nodeName}，超期 ${t.delayHours}h`
        )
        .join('\n')
    : '- 暂无高危异常单据'
}

请严格返回合法 JSON 对象（不要包含多余说明文本），包含以下 5 个字段：
{
  "executiveSummary": "简明扼要的全局诊断综述（100字以内）",
  "hiddenWaitBlackholes": [{ "nodeName": "...", "rootCause": "...", "reclaimableHours": 12.5 }],
  "redundantGates": [{ "gateName": "...", "issue": "...", "optimization": "..." }],
  "cascadeRisks": [{ "trigger": "...", "propagationPath": "...", "impact": "..." }],
  "refactoringActions": [{ "title": "...", "priority": "P0", "expectedGain": "+8.5%", "detail": "..." }]
}`;

  let rawJson = '';
  if (config.model === 'gemini-3-flash') {
    rawJson = await callGeminiDirect(apiKey, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    });
  } else {
    rawJson = await callDeepSeekDirect(
      apiKey,
      [
        {
          role: 'system',
          content:
            '你是 FlowTrace SCM 供应链诊断专家，必须严格输出符合要求字段的纯 JSON 对象。',
        },
        { role: 'user', content: prompt },
      ],
      true
    );
  }

  const parsed = JSON.parse(stripJsonCodeFence(rawJson)) as Partial<AiDiagnosisResult>;
  if (
    !parsed.executiveSummary ||
    !Array.isArray(parsed.hiddenWaitBlackholes) ||
    !Array.isArray(parsed.redundantGates) ||
    !Array.isArray(parsed.cascadeRisks) ||
    !Array.isArray(parsed.refactoringActions)
  ) {
    throw new Error('模型返回 JSON 结构不完整，无法解析为诊断报告。');
  }

  return parsed as AiDiagnosisResult;
}

export async function runBrowserChat(
  config: BrowserLlmConfig,
  params: {
    scenarioTitle: string;
    contextSummary: string;
    history: ChatTurn[];
    question: string;
  }
): Promise<string> {
  const apiKey = requireApiKey(config);

  const systemPrompt = `你是 FlowTrace SCM 的供应链流程优化顾问（当前分析场景：${params.scenarioTitle}；流程上下文：${params.contextSummary}）。请用简体中文、结构清晰、务实简洁地回答用户关于控制门设计、VA/NVA时间压缩、TOC瓶颈治理、隐性等待黑洞与仿真参数调优的问题。避免空洞术语，优先结合数据指标给出可执行建议。`;

  if (config.model === 'gemini-3-flash') {
    const geminiContents = [
      ...params.history.map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.content }],
      })),
      { role: 'user', parts: [{ text: params.question }] },
    ];
    return callGeminiDirect(apiKey, {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: geminiContents,
    });
  }

  const deepseekMessages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: systemPrompt },
    ...params.history.map((turn) => ({
      role: turn.role,
      content: turn.content,
    })),
    { role: 'user', content: params.question },
  ];

  return callDeepSeekDirect(apiKey, deepseekMessages, false);
}
