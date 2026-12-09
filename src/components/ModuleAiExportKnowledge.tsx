import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  Check,
  CheckSquare,
  Database,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  KeyRound,
  MessageSquare,
  Printer,
  Send,
  Settings,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { SCM_SCENARIOS, STAGE_ALGEBRA_SPECS, SWIMLANE_ROLES } from '../data/scmData';
import { GEO_RISK_BY_SCENARIO } from '../data/geoRiskData';
import { computeScenarioMetrics, runDiscreteSimulation } from '../utils/simulationEngine';
import {
  BrowserLlmConfig,
  BrowserLlmModelId,
  ChatTurn,
  LLM_MODEL_OPTIONS,
  runBrowserChat,
  runBrowserDiagnose,
} from '../utils/browserLlmClient';
import { AiDiagnosisResult, ExceptionTicket, ScmScenario } from '../types/scm';

/* ============================================================================
 * MODULE 9: AI Bottleneck Diagnosis & Refactoring Assistant
 * ========================================================================== */
interface AiAssistantViewProps {
  scenario: ScmScenario;
  tickets: ExceptionTicket[];
}

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({ scenario, tickets }) => {
  const metrics = useMemo(() => computeScenarioMetrics(scenario), [scenario]);

  // Confirmed browser-side LLM configuration (kept strictly in React memory for GitHub Pages static deployment)
  const [confirmedConfig, setConfirmedConfig] = useState<BrowserLlmConfig | null>(null);

  // Settings modal draft state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftModel, setDraftModel] = useState<BrowserLlmModelId>('gemini-3-flash');
  const [draftApiKey, setDraftApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<AiDiagnosisResult | null>(null);

  const [chatQuestion, setChatQuestion] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);

  useEffect(() => {
    setDiagnosis(null);
    setErrorMsg(null);
  }, [scenario.id]);

  const isModelReady = Boolean(confirmedConfig && confirmedConfig.apiKey.trim().length > 0);
  const activeModelMeta = confirmedConfig
    ? LLM_MODEL_OPTIONS.find((m) => m.id === confirmedConfig.model)
    : null;

  const openSettingsDialog = (promptMessage?: string) => {
    setDraftModel(confirmedConfig?.model ?? 'gemini-3-flash');
    setDraftApiKey(confirmedConfig?.apiKey ?? '');
    setSettingsError(promptMessage ?? null);
    setSettingsOpen(true);
  };

  const handleConfirmModelConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedKey = draftApiKey.trim();
    if (!cleanedKey) {
      setSettingsError('1. 请先手工输入有效的 API-Key，所有大模型调用必须提供 API-Key。');
      return;
    }
    setConfirmedConfig({
      model: draftModel,
      apiKey: cleanedKey,
    });
    setSettingsError(null);
    setErrorMsg(null);
    setChatError(null);
    setSettingsOpen(false);
  };

  const handleClearModelConfig = () => {
    setConfirmedConfig(null);
    setDraftApiKey('');
    setSettingsError(null);
    setSettingsOpen(false);
  };

  const handleRunDiagnosis = async () => {
    if (!confirmedConfig || !confirmedConfig.apiKey.trim()) {
      setErrorMsg('调用前请先点击标题最右侧小齿轮，手工输入 API-Key 并确认大模型。');
      openSettingsDialog('请先输入 API-Key 并选择大模型，确认后即可启动诊断。');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await runBrowserDiagnose(confirmedConfig, {
        scenarioTitle: scenario.title,
        industry: scenario.industry,
        totalLeadTimeHours: metrics.totalLeadTime,
        pcePercent: metrics.pcePercent,
        nodes: scenario.nodes,
        activeTickets: tickets.filter((t) => t.status !== '已闭环'),
      });
      setDiagnosis(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '浏览器直连大模型诊断失败，请检查网络或 API-Key。');
    } finally {
      setLoading(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatQuestion.trim()) return;

    if (!confirmedConfig || !confirmedConfig.apiKey.trim()) {
      setChatError('所有大模型调用必须输入 API-Key 后才能调用，请先在设置中确认大模型。');
      openSettingsDialog('请先输入 API-Key 并确认大模型后，再向大模型提问。');
      return;
    }

    const question = chatQuestion.trim();
    setChatQuestion('');
    setChatLoading(true);
    setChatError(null);
    try {
      const contextSummary = `总周期 ${metrics.totalLeadTime}h, PCE ${metrics.pcePercent}%, 主瓶颈为 ${metrics.bottleneckNode.name}（等待 ${metrics.bottleneckNode.nvaWaitHours}h, WIP ${metrics.bottleneckNode.wipCount}单）。`;
      const answer = await runBrowserChat(confirmedConfig, {
        scenarioTitle: scenario.title,
        contextSummary,
        history: chatHistory,
        question,
      });
      setChatHistory((prev) => [
        ...prev,
        { role: 'user', content: question },
        { role: 'assistant', content: answer },
      ]);
    } catch (err) {
      setChatQuestion(question);
      setChatError(err instanceof Error ? err.message : '浏览器调用大模型失败，请检查 API-Key 与网络。');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header with Gear Settings Icon on the Far Right */}
      <div className="border-b border-slate-200 pb-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-700 tracking-wide">
              模块 09 · AI 瓶颈诊断与流程重构助手（浏览器直连模式）
            </p>
            <h1 className="text-2xl font-semibold text-slate-900 mt-1">
              智能识别隐性等待黑洞、门禁冗余与连锁延误风险
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              基于当前案例「{scenario.title}」实时拓扑数据与异常台账，浏览器直接调用大模型生成诊断与问答建议。
            </p>
          </div>

          <button
            type="button"
            onClick={() => openSettingsDialog()}
            title="设置大模型与 API-Key"
            aria-label="设置大模型与 API-Key"
            className={`p-2.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
              isModelReady
                ? 'bg-teal-50 border-teal-200 text-teal-700 hover:bg-teal-100'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <KeyRound className={`w-3.5 h-3.5 ${isModelReady ? 'text-teal-700' : 'text-amber-600'}`} />
            {isModelReady && activeModelMeta ? (
              <span>
                已确认浏览器直连模型：<strong className="text-slate-900 font-mono">{activeModelMeta.label}</strong>
                <span className="text-slate-400"> · API-Key 仅在当前页面内存生效</span>
              </span>
            ) : (
              <span className="text-amber-800">
                尚未配置 API-Key：请点击右上角小齿轮手工输入 API-Key 并确认大模型（支持 gemini 3 flash / deepseek-v4-pro）
              </span>
            )}
          </div>

          <button
            onClick={handleRunDiagnosis}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-400 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>{loading ? '正在深度诊断拓扑...' : '启动 AI 全链路瓶颈诊断'}</span>
          </button>
        </div>
      </div>

      {/* Gear Modal: 1. Manual API-Key, 2. Choose Model (gemini 3 flash / deepseek-v4-pro), 3. Confirm Model */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-teal-700" />
                <h2 className="text-base font-semibold text-slate-900">大模型与 API-Key 设置</h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="关闭设置对话框"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmModelConfig} className="p-5 space-y-5">
              {/* Step 1: Manual API-Key Input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-900">
                  1. 手工输入 API-Key（必填）
                </label>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={draftApiKey}
                    onChange={(e) => {
                      setDraftApiKey(e.target.value);
                      if (settingsError) setSettingsError(null);
                    }}
                    placeholder={
                      draftModel === 'gemini-3-flash'
                        ? '输入 Google Gemini API-Key (AIza...)'
                        : '输入 DeepSeek API-Key (sk-...)'
                    }
                    autoComplete="off"
                    className="w-full pl-3 pr-10 py-2 border border-slate-200 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showApiKey ? '隐藏 API-Key' : '显示 API-Key'}
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  适配 GitHub 静态部署：API-Key 仅保存在当前浏览器内存中，直接从浏览器端请求对应模型官方接口，不写入本地存储或第三方服务器。
                </p>
              </div>

              {/* Step 2: Select Model */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-900">2. 选择大模型</div>
                <div className="grid grid-cols-1 gap-2.5">
                  {LLM_MODEL_OPTIONS.map((opt) => {
                    const checked = draftModel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraftModel(opt.id)}
                        className={`text-left p-3 rounded-lg border transition-colors cursor-pointer flex items-center justify-between ${
                          checked
                            ? 'bg-teal-50/70 border-teal-600'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold font-mono text-slate-900">
                            {opt.label}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {opt.provider} · {opt.endpointHint}
                          </div>
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            checked ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {settingsError && (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {settingsError}
                </div>
              )}

              {/* Step 3: Confirm Model */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                {confirmedConfig ? (
                  <button
                    type="button"
                    onClick={handleClearModelConfig}
                    className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-rose-700 cursor-pointer"
                  >
                    清除已保存 Key
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">输入 Key 后点击右侧按钮生效</span>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    className="px-3.5 py-2 border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg cursor-pointer"
                  >
                    3. 确认大模型
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            <div className="text-xs text-rose-800 leading-relaxed">
              <div className="font-semibold text-rose-900">诊断服务调用提示</div>
              <p className="mt-0.5">{errorMsg}</p>
            </div>
          </div>
          {!isModelReady && (
            <button
              type="button"
              onClick={() => openSettingsDialog()}
              className="px-3 py-1.5 bg-white border border-rose-200 text-rose-800 text-xs font-medium rounded-lg hover:bg-rose-100 shrink-0 cursor-pointer"
            >
              前往设置 API-Key
            </button>
          )}
        </div>
      )}

      {!diagnosis && !loading && !errorMsg && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <Bot className="w-8 h-8 text-teal-700 mx-auto" />
          <h2 className="text-base font-semibold text-slate-900">
            {isModelReady
              ? `准备就绪：将通过 ${activeModelMeta?.label} 开展浏览器直连诊断`
              : '等待配置大模型 API-Key'}
          </h2>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            {isModelReady
              ? `点击右上角「启动 AI 全链路瓶颈诊断」，浏览器将直接把当前 ${scenario.nodes.length} 个控制节点与活跃异常单据发送至 ${activeModelMeta?.label}，输出结构化重构方案。`
              : '所有大模型调用必须先输入 API-Key 后才能调用。请点击标题最右侧小齿轮图标输入 API-Key 并确认大模型（gemini 3 flash 或 deepseek-v4-pro）。'}
          </p>
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 animate-pulse">
              <div className="h-4 bg-slate-200 rounded w-1/3" />
              <div className="h-3 bg-slate-100 rounded w-full" />
              <div className="h-3 bg-slate-100 rounded w-5/6" />
            </div>
          ))}
        </div>
      )}

      {diagnosis && (
        <div className="space-y-6">
          <div className="bg-teal-50/60 border border-teal-200 rounded-xl p-5">
            <div className="text-xs font-semibold text-teal-800 mb-1">全局诊断综述</div>
            <p className="text-sm text-slate-800 leading-relaxed">{diagnosis.executiveSummary}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Slice 1: Hidden Wait Blackholes */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
                隐性等待黑洞识别
              </h3>
              <div className="space-y-3">
                {diagnosis.hiddenWaitBlackholes.map((item, idx) => (
                  <div key={idx} className="p-3.5 bg-slate-50 rounded-lg space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{item.nodeName}</span>
                      <span className="font-mono font-semibold text-emerald-700">
                        可释放 {item.reclaimableHours}h
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.rootCause}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Slice 2: Redundant Gates */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
                门禁冗余与串行堆叠评估
              </h3>
              <div className="space-y-3">
                {diagnosis.redundantGates.map((item, idx) => (
                  <div key={idx} className="p-3.5 bg-slate-50 rounded-lg space-y-1">
                    <div className="text-xs font-semibold text-slate-900">{item.gateName}</div>
                    <p className="text-xs text-amber-800">问题：{item.issue}</p>
                    <p className="text-xs text-teal-800">调优：{item.optimization}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Slice 3: Cascade Risks */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
                延迟连锁放大风险链
              </h3>
              <div className="space-y-3">
                {diagnosis.cascadeRisks.map((item, idx) => (
                  <div key={idx} className="p-3.5 bg-rose-50/50 border border-rose-100 rounded-lg space-y-1">
                    <div className="text-xs font-semibold text-rose-900">触发点：{item.trigger}</div>
                    <div className="text-xs font-mono text-slate-700">{item.propagationPath}</div>
                    <p className="text-xs text-slate-600">{item.impact}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Slice 4: Refactoring Plan */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
                可落地流程瘦身与规则调优清单
              </h3>
              <div className="space-y-3">
                {diagnosis.refactoringActions.map((act, idx) => (
                  <div key={idx} className="p-3.5 bg-slate-50 rounded-lg space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">
                        [{act.priority}] {act.title}
                      </span>
                      <span className="font-mono text-teal-700 font-semibold">{act.expectedGain}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{act.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive LLM Q&A Dialog Box */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">大模型回答问题对话框</h2>
          </div>

          <div className="flex items-center gap-2">
            {isModelReady && activeModelMeta ? (
              <span className="text-xs font-mono text-teal-700 font-medium">
                {activeModelMeta.label} 已就绪
              </span>
            ) : (
              <button
                type="button"
                onClick={() => openSettingsDialog()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md text-xs font-medium text-amber-800 cursor-pointer"
              >
                <KeyRound className="w-3 h-3" />
                <span>需先输入 API-Key 才可提问</span>
              </button>
            )}
            {chatHistory.length > 0 && (
              <button
                type="button"
                onClick={() => setChatHistory([])}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>清空对话</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-6 space-y-4">
          {/* Dialog Message Window */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-4 min-h-[180px] max-h-[380px] overflow-y-auto space-y-3">
            {chatHistory.length === 0 ? (
              <div className="h-[140px] flex flex-col items-center justify-center text-center text-xs text-slate-400 space-y-1">
                <MessageSquare className="w-5 h-5 text-slate-300" />
                <p>在下方输入供应链流程优化问题，大模型将结合当前案例指标实时作答。</p>
                {!isModelReady && (
                  <p className="text-amber-700">提示：必须先在右上角齿轮弹窗输入 API-Key 并确认大模型后方可调用。</p>
                )}
              </div>
            ) : (
              chatHistory.map((turn, idx) => (
                <div
                  key={idx}
                  className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      turn.role === 'user'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-800'
                    }`}
                  >
                    <div
                      className={`text-[10px] font-medium mb-1 ${
                        turn.role === 'user' ? 'text-slate-300' : 'text-teal-700 font-mono'
                      }`}
                    >
                      {turn.role === 'user' ? '我的提问' : activeModelMeta?.label ?? '大模型回复'}
                    </div>
                    {turn.content}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              '如何避免跳过齐套门禁强行开工？',
              '增加 1 个 IQC 工位与并行预审哪个投入产出比更高？',
              '当前场景的缓冲时间应该设在哪个节点前？',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setChatQuestion(preset)}
                className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendChat} className="flex gap-2">
            <input
              type="text"
              value={chatQuestion}
              onChange={(e) => setChatQuestion(e.target.value)}
              placeholder={
                isModelReady
                  ? '输入您关心的控制门设计、WIP 降本或跨部门协同问题...'
                  : '请先点击右上角齿轮输入 API-Key 并确认大模型后再提问...'
              }
              className="flex-1 px-3.5 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatQuestion.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-medium rounded-lg cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{chatLoading ? '模型思考中...' : '发送提问'}</span>
            </button>
          </form>

          {chatError && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
              <span>{chatError}</span>
              {!isModelReady && (
                <button
                  type="button"
                  onClick={() => openSettingsDialog()}
                  className="text-rose-900 underline font-medium shrink-0 cursor-pointer"
                >
                  设置 API-Key
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

/* ============================================================================
 * MODULE 10: Export Center (CSV / Markdown / SVG / Print PDF)
 * ========================================================================== */
interface ExportCenterViewProps {
  scenario: ScmScenario;
  tickets: ExceptionTicket[];
}

export const ExportCenterView: React.FC<ExportCenterViewProps> = ({ scenario, tickets }) => {
  const [selectedExportId, setSelectedExportId] = useState<string>(scenario.id);
  const [previewMode, setPreviewMode] = useState<'formatted' | 'markdown'>('formatted');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    setSelectedExportId(scenario.id);
  }, [scenario.id]);

  const targetScenario = useMemo(
    () => SCM_SCENARIOS.find((s) => s.id === selectedExportId) ?? scenario,
    [selectedExportId, scenario]
  );

  const targetTickets = useMemo(
    () => (targetScenario.id === scenario.id ? tickets : targetScenario.tickets),
    [targetScenario, scenario.id, tickets]
  );

  const metrics = useMemo(() => computeScenarioMetrics(targetScenario), [targetScenario]);
  const geoPoints = useMemo(
    () => GEO_RISK_BY_SCENARIO[targetScenario.id] ?? [],
    [targetScenario.id]
  );
  const optSim = useMemo(
    () =>
      runDiscreteSimulation(targetScenario, {
        qcStations: 3,
        parallelApproval: true,
        batchSizeMultiplier: 0.8,
        demandSurgePercent: 0,
        peakReplayActive: false,
      }),
    [targetScenario]
  );

  const notify = (msg: string) => {
    setExportNotice(msg);
    setTimeout(() => setExportNotice(null), 3000);
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const escapeCsvCell = (val: string | number) => {
    const str = String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const escapeXml = (val: string) =>
    val
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  // Raw data exporters for ANY of the 6 scenarios
  const handleDownloadRawNodesCsv = (sc: ScmScenario) => {
    const header =
      '案例ID,节点编码,节点名称,所属阶段,责任部门,控制门禁,前置校验规则,VA小时,NVA等待小时,WIP积压,日产能,SLA阈值小时,是否主瓶颈\n';
    const rows = sc.nodes
      .map(
        (n) =>
          [
            escapeCsvCell(sc.id),
            escapeCsvCell(n.code),
            escapeCsvCell(n.name),
            escapeCsvCell(n.stageLabel),
            escapeCsvCell(n.role),
            escapeCsvCell(n.gateName),
            escapeCsvCell(n.gateRuleCode),
            n.vaHours,
            n.nvaWaitHours,
            n.wipCount,
            n.dailyCapacity,
            n.slaHours,
            escapeCsvCell(n.isBottleneck ? '是' : '否'),
          ].join(',')
      )
      .join('\n');
    downloadFile('\uFEFF' + header + rows, `raw_nodes_${sc.id}.csv`, 'text/csv;charset=utf-8');
    notify(`已下载「${sc.title}」节点与门禁原始台账 CSV。`);
  };

  const handleDownloadRawEventsCsv = (sc: ScmScenario) => {
    const header = '案例ID,单据编号,活动节点,责任角色,开始时间,结束时间,作业分钟,等待分钟,门禁状态\n';
    const rows = sc.eventLogs
      .map(
        (ev) =>
          [
            escapeCsvCell(sc.id),
            escapeCsvCell(ev.caseId),
            escapeCsvCell(ev.activity),
            escapeCsvCell(ev.role),
            escapeCsvCell(ev.startTime),
            escapeCsvCell(ev.endTime),
            ev.durationMin,
            ev.waitMin,
            escapeCsvCell(ev.gateStatus),
          ].join(',')
      )
      .join('\n');
    downloadFile('\uFEFF' + header + rows, `raw_event_logs_${sc.id}.csv`, 'text/csv;charset=utf-8');
    notify(`已下载「${sc.title}」原始事件日志 (Event Log) CSV。`);
  };

  const handleDownloadRawBundleJson = (sc: ScmScenario) => {
    const scTickets = sc.id === scenario.id ? tickets : sc.tickets;
    const rawPayload = {
      exportedAt: new Date().toISOString(),
      scenarioMeta: {
        id: sc.id,
        title: sc.title,
        industry: sc.industry,
        subtitle: sc.subtitle,
        painPoint: sc.painPoint,
        targetKpi: sc.targetKpi,
        arrivalRatePerDay: sc.arrivalRatePerDay,
      },
      nodes: sc.nodes,
      orders: sc.orders,
      tickets: scTickets,
      eventLogs: sc.eventLogs,
      geoRiskZones: GEO_RISK_BY_SCENARIO[sc.id] ?? [],
    };
    downloadFile(
      JSON.stringify(rawPayload, null, 2),
      `raw_dataset_${sc.id}.json`,
      'application/json;charset=utf-8'
    );
    notify(`已下载「${sc.title}」完整原始数据包 JSON。`);
  };

  const buildSixSectionWhitepaper = () => {
    const disruptionHubs = geoPoints.filter((g) => g.isPhysicalDisruptionPoint);
    const totalWeatherExp = geoPoints.reduce((acc, g) => acc + g.weatherDelayHours, 0).toFixed(1);
    const savedHours = (optSim.baselineLeadTimeHours - optSim.simulatedLeadTimeHours).toFixed(1);

    return `# FlowTrace SCM 供应链流程诊断白皮书 — ${targetScenario.title}

## 第一部分：案例背景、核心痛点与基线指标
- **所属行业**：${targetScenario.industry}
- **场景概述**：${targetScenario.subtitle}
- **核心流转痛点**：${targetScenario.painPoint}
- **目标治理指标**：${targetScenario.targetKpi}
- **日均到达单量**：${targetScenario.arrivalRatePerDay} 单/日
- **当前端到端总周期**：${metrics.totalLeadTime} 小时（VA ${metrics.totalVa}h / 非增值等待 ${metrics.totalWait}h）
- **流程周期效率 (PCE)**：${metrics.pcePercent}%

## 第二部分：六阶段流程代数与控制门（Gate）校验清单
| 编码 | 所属阶段 | 节点名称 | 责任部门 | 控制门禁 | 前置断言规则 |
| --- | --- | --- | --- | --- | --- |
${targetScenario.nodes
  .map(
    (n) =>
      `| ${n.code} | ${n.stageLabel} | ${n.name} | ${n.role} | ${n.gateName} | \`${n.gateRuleCode}\` |`
  )
  .join('\n')}

## 第三部分：VA/NVA 耗时拆解与 TOC 瓶颈剖析
- **主瓶颈节点**：**${metrics.bottleneckNode.code} · ${metrics.bottleneckNode.name}**（等待耗时 ${metrics.bottleneckNode.nvaWaitHours}h，WIP 积压 ${metrics.bottleneckNode.wipCount} 单，日产能 ${metrics.bottleneckNode.dailyCapacity} 单）
- **全链 WIP 队列总积压**：${metrics.totalWip} 单

| 编码 | 节点名称 | VA (h) | 等待 NVA (h) | 等待/VA 倍率 | WIP (单) | SLA (h) | 负荷饱和度 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
${targetScenario.nodes
  .map((n) => {
    const ratio = (n.nvaWaitHours / Math.max(0.1, n.vaHours)).toFixed(1);
    const util = Math.round((targetScenario.arrivalRatePerDay / n.dailyCapacity) * 100);
    return `| ${n.code} | ${n.name}${n.isBottleneck ? ' (瓶颈)' : ''} | ${n.vaHours} | ${n.nvaWaitHours} | ${ratio}x | ${n.wipCount} | ${n.slaHours} | ${util}% |`;
  })
  .join('\n')}

## 第四部分：全球多级供应地理风险与气象延误评估
- **覆盖供应枢纽数**：${geoPoints.length} 处（其中高危物理中断点 ${disruptionHubs.length} 处）
- **气象与口岸累计延误敞口**：+${totalWeatherExp} 小时

| 供应枢纽 | 层级 | 区域 | 地缘/气象评分 | 气象实况与延误 | 断链应对建议 |
| --- | --- | --- | ---: | --- | --- |
${geoPoints
  .map(
    (g) =>
      `| ${g.hubName} | ${g.tier} | ${g.region} | ${g.riskScore} / ${g.weatherRiskScore} | ${g.weatherCondition} (+${g.weatherDelayHours}h) | ${g.mitigationHint} |`
  )
  .join('\n')}

## 第五部分：在途单据穿透与异常工单闭环台账
### 5.1 重点在途单据轨迹
${targetScenario.orders
  .map(
    (o) =>
      `- **${o.id}**（批次 ${o.batchNo} · ${o.materialName}）：卡滞于「${o.currentNodeName}」，节点已停留 ${o.elapsedAtNodeHours}h / SLA ${o.nodeSlaHours}h，下游交付偏移预测 +${o.downstreamImpactHours}h。`
  )
  .join('\n')}

### 5.2 异常工单与 SLA 升级闭环
${targetTickets
  .map(
    (t) =>
      `- **${t.id}** [${t.status} · ${t.severity} · ${t.escalationLevel}] 单据 ${t.orderId}（${t.type}，超期 ${t.delayHours}h），责任部门：${t.ownerDept}，绕行方案：${t.bypassPlan}`
  )
  .join('\n')}

## 第六部分：离散事件仿真改善推演与流程重构路线图
- **仿真配置方案**：将瓶颈/质检工位扩容至 3 台、开启跨部门并行审批预审、并将转运批量调优至 0.8x。
- **端到端总周期改善**：${optSim.baselineLeadTimeHours}h ⟹ **${optSim.simulatedLeadTimeHours}h**（净压缩 **-${savedHours}h**）
- **PCE 效率跃升**：${optSim.baselinePcePercent}% ⟹ **${optSim.simulatedPcePercent}%**
- **WIP 积压压降**：${optSim.baselineAvgQueueWip} 单 ⟹ **${optSim.simulatedAvgQueueWip} 单**
- **建议行动优先级**：
  1. **[P0]** 针对主瓶颈「${metrics.bottleneckNode.name}」启用电子预审绿色通道与弹性工位补位。
  2. **[P1]** 改造可并行环节，将串行等待转为同步校验（预计压降 ${targetScenario.parallelGainPercent}% 周期）。
  3. **[P2]** 针对物理中断点提前建立双源备选走廊与安全缓冲库存。
`;
  };

  const handleExportMarkdown = () => {
    downloadFile(
      buildSixSectionWhitepaper(),
      `flowtrace_${targetScenario.id}_report_6sections.md`,
      'text/markdown;charset=utf-8'
    );
    notify(`已导出「${targetScenario.title}」六部分诊断报告 Markdown。`);
  };

  const handleExportSvgTopology = () => {
    const width = 960;
    const height = 420;
    const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#FFFFFF"/>
      <text x="24" y="34" font-family="sans-serif" font-size="16" font-weight="bold" fill="#0F172A">FlowTrace SCM — ${escapeXml(targetScenario.title)} 泳道拓扑图谱</text>
      ${SWIMLANE_ROLES.map(
        (role, idx) =>
          `<rect x="20" y="${54 + idx * 56}" width="920" height="56" fill="${idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF'}" stroke="#E2E8F0"/>
           <text x="32" y="${86 + idx * 56}" font-family="sans-serif" font-size="11" fill="#334155">${escapeXml(role)}</text>`
      ).join('')}
      ${targetScenario.nodes
        .map((n) => {
          const x = 180 + n.colIndex * 126;
          const y = 62 + n.laneIndex * 56;
          return `<rect x="${x}" y="${y}" width="114" height="40" rx="6" fill="${n.isBottleneck ? '#FFF1F2' : '#F0FDFA'}" stroke="${n.isBottleneck ? '#E11D48' : '#0F766E'}"/>
                  <text x="${x + 8}" y="${y + 17}" font-family="sans-serif" font-size="10" font-weight="bold" fill="#0F172A">${escapeXml(n.code)} ${escapeXml(n.name.slice(0, 7))}</text>
                  <text x="${x + 8}" y="${y + 32}" font-family="monospace" font-size="9" fill="#475569">VA ${n.vaHours}h / 等 ${n.nvaWaitHours}h</text>`;
        })
        .join('')}
    </svg>`;
    downloadFile(svgContent, `flowtrace_${targetScenario.id}_topology.svg`, 'image/svg+xml;charset=utf-8');
    notify(`已导出「${targetScenario.title}」矢量泳道拓扑图 SVG。`);
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            模块 10 · 流程图谱、瓶颈台账与审计报告导出
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1">
            六大案例原始数据归档与六维度诊断报告预览
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            支持按案例一键下载节点台账、事件日志与完整 JSON 原始数据集，并在线预览结构化六部分诊断报告后导出归档。
          </p>
        </div>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4" />
          <span>打印 / 另存为 PDF 报告</span>
        </button>
      </div>

      {exportNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-3 rounded-xl">
          {exportNotice}
        </div>
      )}

      {/* Section A: 6-Scenario Raw Data Archive Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              六大供应链案例原始数据下载与报告切换台
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            每个案例均提供节点 CSV、事件日志 CSV 及完整 JSON 原始数据包
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 px-3 font-medium">案例名称与行业</th>
                <th className="py-2.5 px-3 font-medium text-right">基线周期 / PCE</th>
                <th className="py-2.5 px-3 font-medium text-right">原始数据规模</th>
                <th className="py-2.5 px-3 font-medium text-right">原始数据下载选项</th>
                <th className="py-2.5 px-3 font-medium text-right">报告预览</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {SCM_SCENARIOS.map((sc) => {
                const scM = computeScenarioMetrics(sc);
                const isSelected = sc.id === targetScenario.id;
                const geoCount = (GEO_RISK_BY_SCENARIO[sc.id] ?? []).length;

                return (
                  <tr
                    key={sc.id}
                    className={isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50/70'}
                  >
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{sc.title}</div>
                      <div className="text-[11px] text-slate-500">{sc.industry}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {scM.totalLeadTime}h · <span className="text-teal-700 font-semibold">{scM.pcePercent}%</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">
                      {sc.nodes.length} 节点 · {sc.eventLogs.length} 日志 · {geoCount} 枢纽
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleDownloadRawNodesCsv(sc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-md text-[11px] font-medium text-slate-700 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3 h-3 text-teal-700" />
                          <span>节点 CSV</span>
                        </button>
                        <button
                          onClick={() => handleDownloadRawEventsCsv(sc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-md text-[11px] font-medium text-slate-700 cursor-pointer"
                        >
                          <Download className="w-3 h-3 text-amber-600" />
                          <span>日志 CSV</span>
                        </button>
                        <button
                          onClick={() => handleDownloadRawBundleJson(sc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-md text-[11px] font-medium text-slate-700 cursor-pointer"
                        >
                          <FileJson className="w-3 h-3 text-slate-600" />
                          <span>全量 JSON</span>
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => setSelectedExportId(sc.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Eye className="w-3 h-3" />
                        <span>{isSelected ? '正在预览' : '预览报告'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section B: Quick Multi-Format Export Strip for Selected Case */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileSpreadsheet className="w-4 h-4 text-teal-700" />
              <span>当前案例节点台账 (CSV)</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">{targetScenario.title}</p>
          </div>
          <button
            onClick={() => handleDownloadRawNodesCsv(targetScenario)}
            className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg cursor-pointer shrink-0"
          >
            导出 CSV
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileText className="w-4 h-4 text-teal-700" />
              <span>六部分完整白皮书 (MD)</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">含瓶颈、地缘热力与仿真推演</p>
          </div>
          <button
            onClick={handleExportMarkdown}
            className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg cursor-pointer shrink-0"
          >
            导出 MD
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileCode2 className="w-4 h-4 text-teal-700" />
              <span>泳道拓扑矢量图谱 (SVG)</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">高清可编辑矢量结构图</p>
          </div>
          <button
            onClick={handleExportSvgTopology}
            className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg cursor-pointer shrink-0"
          >
            导出 SVG
          </button>
        </div>
      </div>

      {/* Section C: 6-Part Interactive Report Preview */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              诊断报告在线预览：{targetScenario.title}（共 6 部分）
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              支持切换排版阅读视图与 Markdown 源码视图，所见即所得打印导出 PDF
            </p>
          </div>

          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
            <button
              onClick={() => setPreviewMode('formatted')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                previewMode === 'formatted'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              排版报告预览
            </button>
            <button
              onClick={() => setPreviewMode('markdown')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                previewMode === 'markdown'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Markdown 源码
            </button>
          </div>
        </div>

        {previewMode === 'markdown' ? (
          <pre className="p-6 bg-slate-50 text-xs font-mono text-slate-700 overflow-x-auto leading-relaxed">
            {buildSixSectionWhitepaper()}
          </pre>
        ) : (
          <div className="p-6 md:p-8 space-y-8 text-sm text-slate-800">
            {/* Part 1 */}
            <section className="space-y-3">
              <h4 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-2">
                第一部分：案例背景、核心痛点与基线指标
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong>{targetScenario.title}</strong>（{targetScenario.industry}）— {targetScenario.subtitle}。当前主要痛点：{targetScenario.painPoint}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">端到端总周期</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {metrics.totalLeadTime}h
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">流程效率 PCE</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-teal-700 mt-0.5">
                    {metrics.pcePercent}%
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">日均到达单量</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {targetScenario.arrivalRatePerDay} 单/日
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">目标治理基线</div>
                  <div className="text-xs font-mono font-semibold text-slate-800 mt-1">
                    {targetScenario.targetKpi}
                  </div>
                </div>
              </div>
            </section>

            {/* Part 2 */}
            <section className="space-y-3">
              <h4 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-2">
                第二部分：六阶段流程代数与控制门（Gate）校验清单
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-3 font-medium">编码</th>
                      <th className="py-2 px-3 font-medium">流转阶段</th>
                      <th className="py-2 px-3 font-medium">节点与责任部门</th>
                      <th className="py-2 px-3 font-medium">控制门与前置断言</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {targetScenario.nodes.map((n) => (
                      <tr key={n.id}>
                        <td className="py-2 px-3 font-mono text-slate-600">{n.code}</td>
                        <td className="py-2 px-3 text-slate-700">{n.stageLabel}</td>
                        <td className="py-2 px-3">
                          <span className="font-medium text-slate-900">{n.name}</span>
                          <span className="text-slate-500"> · {n.role}</span>
                        </td>
                        <td className="py-2 px-3">
                          <div className="text-teal-800 font-medium">{n.gateName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{n.gateRuleCode}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Part 3 */}
            <section className="space-y-3">
              <h4 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-2">
                第三部分：VA/NVA 耗时拆解与 TOC 瓶颈剖析
              </h4>
              <p className="text-xs text-slate-600">
                主瓶颈锁定于 <strong className="text-rose-700">{metrics.bottleneckNode.code} · {metrics.bottleneckNode.name}</strong>，排队等待达{' '}
                <strong className="font-mono">{metrics.bottleneckNode.nvaWaitHours}h</strong>，积压 WIP <strong className="font-mono">{metrics.bottleneckNode.wipCount}</strong> 单。
              </p>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-3 font-medium">节点</th>
                      <th className="py-2 px-3 font-medium text-right">VA (h)</th>
                      <th className="py-2 px-3 font-medium text-right">等待 NVA (h)</th>
                      <th className="py-2 px-3 font-medium w-36">耗时占比</th>
                      <th className="py-2 px-3 font-medium text-right">WIP</th>
                      <th className="py-2 px-3 font-medium text-right">负荷率</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {targetScenario.nodes.map((n) => {
                      const sum = Math.max(0.1, n.vaHours + n.nvaWaitHours);
                      const vaPct = (n.vaHours / sum) * 100;
                      const waitPct = (n.nvaWaitHours / sum) * 100;
                      return (
                        <tr key={n.id} className={n.isBottleneck ? 'bg-rose-50/40' : ''}>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {n.code} · {n.name}
                            {n.isBottleneck && <span className="ml-2 text-rose-700 font-semibold">[主瓶颈]</span>}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-teal-700">{n.vaHours}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">{n.nvaWaitHours}</td>
                          <td className="py-2 px-3">
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
                              <div className="bg-teal-700 h-full" style={{ width: `${vaPct}%` }} />
                              <div
                                className={`${n.isBottleneck ? 'bg-rose-500' : 'bg-amber-400'} h-full`}
                                style={{ width: `${waitPct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{n.wipCount}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {Math.round((targetScenario.arrivalRatePerDay / Math.max(1, n.dailyCapacity)) * 100)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Part 4 */}
            <section className="space-y-3">
              <h4 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-2">
                第四部分：全球多级供应地理风险与气象延误评估
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {geoPoints.map((g) => (
                  <div
                    key={g.id}
                    className={`p-3.5 rounded-lg border text-xs space-y-1 ${
                      g.isPhysicalDisruptionPoint
                        ? 'bg-rose-50/40 border-rose-200'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{g.hubName}</span>
                      <span
                        className={`font-mono font-semibold ${
                          g.isPhysicalDisruptionPoint ? 'text-rose-700' : 'text-teal-700'
                        }`}
                      >
                        风险 {g.riskScore} · +{g.weatherDelayHours}h
                      </span>
                    </div>
                    <div className="text-slate-500">
                      {g.tier} · {g.region} · {g.weatherCondition}
                    </div>
                    <div className="text-slate-700">应对：{g.mitigationHint}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* Part 5 */}
            <section className="space-y-3">
              <h4 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-2">
                第五部分：在途单据穿透与异常工单闭环台账
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 bg-slate-50 rounded-lg space-y-2">
                  <div className="font-semibold text-slate-900">重点在途单据追踪</div>
                  {targetScenario.orders.map((o) => (
                    <div key={o.id} className="border-t border-slate-200/70 pt-2">
                      <div className="font-mono font-semibold text-slate-800">
                        {o.id} · {o.materialName}
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        滞留「{o.currentNodeName}」{o.elapsedAtNodeHours}h（SLA {o.nodeSlaHours}h），预计顺延 +{o.downstreamImpactHours}h
                      </div>
                    </div>
                  ))}
                </div>
                <div className="p-4 bg-slate-50 rounded-lg space-y-2">
                  <div className="font-semibold text-slate-900">异常工单与 SLA 升级记录</div>
                  {targetTickets.map((t) => (
                    <div key={t.id} className="border-t border-slate-200/70 pt-2">
                      <div className="font-mono font-semibold text-slate-800">
                        {t.id} · {t.type} ({t.status} · {t.escalationLevel})
                      </div>
                      <div className="text-slate-600 mt-0.5">绕行方案：{t.bypassPlan}</div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Part 6 */}
            <section className="space-y-3">
              <h4 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-2">
                第六部分：离散事件仿真改善推演与流程重构路线图
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 bg-teal-50/60 border border-teal-200 rounded-lg">
                  <div className="text-teal-800">端到端周期压缩</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-teal-900 mt-1">
                    {optSim.baselineLeadTimeHours}h → {optSim.simulatedLeadTimeHours}h
                  </div>
                </div>
                <div className="p-3.5 bg-teal-50/60 border border-teal-200 rounded-lg">
                  <div className="text-teal-800">流程效率 PCE 提升</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-teal-900 mt-1">
                    {optSim.baselinePcePercent}% → {optSim.simulatedPcePercent}%
                  </div>
                </div>
                <div className="p-3.5 bg-teal-50/60 border border-teal-200 rounded-lg">
                  <div className="text-teal-800">WIP 积压压降</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-teal-900 mt-1">
                    {optSim.baselineAvgQueueWip} 单 → {optSim.simulatedAvgQueueWip} 单
                  </div>
                </div>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 leading-relaxed pt-1">
                <li>[P0] 扩充「{metrics.bottleneckNode.name}」工位至 3 台并启用电子预审快速通道，消除单点队列发散。</li>
                <li>[P1] 对可并行环节推行异步预审改造，预计直接释放约 {targetScenario.parallelGainPercent}% 交接等待。</li>
                <li>[P2] 针对物理中断点建立多级备用走廊，并在瓶颈前部署动态时间缓冲（Buffer）。</li>
              </ol>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * MODULE 11: SCM Knowledge Guide (4 Interactive Slices)
 * ========================================================================== */
export const KnowledgeGuideView: React.FC = () => {
  const [activeSlice, setActiveSlice] = useState<1 | 2 | 3 | 4>(1);

  // Slice 1 interactive VA/NVA calculator
  const [calcVa, setCalcVa] = useState(14);
  const [calcApprovalWait, setCalcApprovalWait] = useState(18);
  const [calcQcWait, setCalcQcWait] = useState(26);
  const [calcHandoffWait, setCalcHandoffWait] = useState(22);
  const calcTotal = calcVa + calcApprovalWait + calcQcWait + calcHandoffWait;
  const calcPce = ((calcVa / Math.max(1, calcTotal)) * 100).toFixed(1);

  // Slice 3 interactive TOC delay propagation simulator
  const [upstreamDelay, setUpstreamDelay] = useState(6);
  const waveAmplifiedDelay = Number((upstreamDelay * 1.65 + (upstreamDelay > 4 ? 5 : 0)).toFixed(1));
  const changeoverPenalty = upstreamDelay >= 6 ? 8.5 : upstreamDelay >= 3 ? 3.5 : 0;

  // Slice 4 Governance Self-Audit Checklist
  const [checkedTraps, setCheckedTraps] = useState<Record<string, boolean>>({
    t1: true,
    t2: false,
    t3: false,
    t4: true,
  });

  const trapAuditItems = [
    { id: 't1', label: '质检合格判定与可用库存池已建立硬性系统锁库校验（非人工看板提醒）' },
    { id: 't2', label: '常规低风险单据已启用自动放行白名单，避免串行审批耗时超越实际作业' },
    { id: 't3', label: '上游产能排程严格遵循瓶颈节拍（Drum-Buffer-Rope），禁止盲目满负荷堆积 WIP' },
    { id: 't4', label: '工单下发前 100% 触发齐套门禁防呆，严禁缺料状态下产线强行领料开工' },
  ];

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-6">
        <p className="text-xs font-medium text-teal-700 tracking-wide">
          模块 11 · 供应链流程编排与瓶颈诊断知识导引
        </p>
        <h1 className="text-2xl font-semibold text-slate-900 mt-1">
          四大核心知识切片与工业治理方法论矩阵
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          系统沉淀价值流时间拆解（VA/NVA）、六阶段控制门机制、TOC 延迟传播规律与流程治理避坑指南，实现「建模 → 追踪 → 仿真 → 知识沉淀」完整闭环。
        </p>
      </div>

      {/* 4 Slice Switcher Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { id: 1, kicker: '切片一', title: '价值流时间结构与显隐性耗时' },
          { id: 2, kicker: '切片二', title: '六大流转阶段与控制门矩阵' },
          { id: 3, kicker: '切片三', title: 'TOC 瓶颈识别与延迟传播规律' },
          { id: 4, kicker: '切片四', title: '常见流程治理陷阱与避坑指南' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSlice(tab.id as 1 | 2 | 3 | 4)}
            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
              activeSlice === tab.id
                ? 'bg-teal-50/70 border-teal-600 ring-1 ring-teal-600/20'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-xs font-mono text-teal-700 font-semibold">{tab.kicker}</div>
            <div className="text-sm font-semibold text-slate-900 mt-1">{tab.title}</div>
          </button>
        ))}
      </div>

      {/* Slice 1: Value Stream Time Structure & PCE Calculator */}
      {activeSlice === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <BookOpen className="w-4 h-4 text-teal-700" />
              <h2>价值流（VSM）时间结构核心原则</h2>
            </div>
            <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="font-semibold text-slate-900 mb-1">增值时间（VA）与非增值等待时间（NVA）</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  端到端交付周期中，真正产生物理形态改变或空间位移的增值时间占比往往低于 25%，大量周期消耗在审批排队、待检积压、齐套等待与跨系统交接空窗期。
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="font-semibold text-slate-900 mb-1">流程周期效率（PCE）优化优先级</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  PCE = 增值总时长 / 端到端总周期。优化重点应优先消除瓶颈环节的队列排队时间，而非盲目压缩非瓶颈工序的加工秒数。
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">VA / NVA 与 PCE 互动推演器</h3>
              <span className="text-lg font-semibold font-mono tabular-nums text-teal-700">
                PCE = {calcPce}%
              </span>
            </div>

            {/* Visual Stacked Bar */}
            <div className="space-y-1.5">
              <div className="w-full h-6 rounded-lg overflow-hidden flex border border-slate-200">
                <div
                  className="bg-teal-700 h-full flex items-center justify-center text-[10px] font-mono text-white"
                  style={{ width: `${(calcVa / calcTotal) * 100}%` }}
                >
                  VA {calcVa}h
                </div>
                <div
                  className="bg-amber-400 h-full"
                  style={{ width: `${(calcApprovalWait / calcTotal) * 100}%` }}
                  title={`审批排队 ${calcApprovalWait}h`}
                />
                <div
                  className="bg-rose-400 h-full"
                  style={{ width: `${(calcQcWait / calcTotal) * 100}%` }}
                  title={`待检积压 ${calcQcWait}h`}
                />
                <div
                  className="bg-slate-300 h-full"
                  style={{ width: `${(calcHandoffWait / calcTotal) * 100}%` }}
                  title={`交接空窗 ${calcHandoffWait}h`}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                <span>总交付周期：{calcTotal}h</span>
                <span>隐性等待占比：{(100 - Number(calcPce)).toFixed(1)}%</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span>物理增值加工 (VA)</span>
                  <span className="font-mono">{calcVa}h</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={40}
                  value={calcVa}
                  onChange={(e) => setCalcVa(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>审批排队等待</span>
                  <span className="font-mono">{calcApprovalWait}h</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={48}
                  value={calcApprovalWait}
                  onChange={(e) => setCalcApprovalWait(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>待检/齐套积压</span>
                  <span className="font-mono">{calcQcWait}h</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={calcQcWait}
                  onChange={(e) => setCalcQcWait(Number(e.target.value))}
                  className="w-full accent-rose-500"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>跨系统交接空窗</span>
                  <span className="font-mono">{calcHandoffWait}h</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={48}
                  value={calcHandoffWait}
                  onChange={(e) => setCalcHandoffWait(Number(e.target.value))}
                  className="w-full accent-slate-500"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slice 2: 6 Stages & Gate Matrix */}
      {activeSlice === 2 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 overflow-x-auto">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            六大核心流转阶段与控制门（Gate）治理对照矩阵
          </h2>
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-3 px-3 font-medium">流转阶段</th>
                <th className="py-3 px-3 font-medium">核心控制门（Gate）</th>
                <th className="py-3 px-3 font-medium">关键防呆校验逻辑</th>
                <th className="py-3 px-3 font-medium">核心监控指标</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {STAGE_ALGEBRA_SPECS.map((spec) => (
                <tr key={spec.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                    {spec.index}. {spec.stageName}
                  </td>
                  <td className="py-3.5 px-3 font-medium text-teal-800 whitespace-nowrap">
                    {spec.gateName}
                  </td>
                  <td className="py-3.5 px-3 text-slate-600 leading-relaxed max-w-md">
                    {spec.guardDescription}
                  </td>
                  <td className="py-3.5 px-3 text-slate-700">
                    {spec.kpiMetrics.join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Slice 3: TOC & Delay Propagation Ripple */}
      {activeSlice === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              约束理论（TOC）与延迟非线性放大规律
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              系统整体产出速度永远受限于最慢的约束节点（瓶颈）。当上游批量过大时，瓶颈前 WIP 剧增而下游出现饿料闲置；上游控制门超时还会引发下游波次错过发运窗口或产线换型重排，造成非线性交付延误。
            </p>

            <div className="pt-2 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-teal-700" />
                  上游控制门超时输入
                </span>
                <span className="font-mono font-semibold text-rose-700">+{upstreamDelay} 小时</span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                value={upstreamDelay}
                onChange={(e) => setUpstreamDelay(Number(e.target.value))}
                className="w-full accent-rose-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-lg">
                <div className="text-[11px] text-rose-700">终端履约总顺延</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-rose-900 mt-0.5">
                  +{(waveAmplifiedDelay + changeoverPenalty).toFixed(1)}h
                </div>
              </div>
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg">
                <div className="text-[11px] text-amber-800">产线换型/错波罚时</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-amber-900 mt-0.5">
                  +{changeoverPenalty}h
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4">
              延迟连锁放大涟漪路径图
            </h3>
            <svg viewBox="0 0 640 210" className="w-full h-auto">
              {[
                { label: '上游门禁超时', val: `+${upstreamDelay}h`, x: 20, color: '#F59E0B' },
                { label: '瓶颈 WIP 拥堵', val: `+${(upstreamDelay * 1.3).toFixed(1)}h`, x: 180, color: '#E11D48' },
                { label: '错失波次/换型窗口', val: `+${changeoverPenalty}h 罚时`, x: 340, color: '#BE123C' },
                { label: '终端客户交付偏移', val: `+${(waveAmplifiedDelay + changeoverPenalty).toFixed(1)}h`, x: 500, color: '#881337' },
              ].map((step, i) => (
                <g key={step.label}>
                  <rect
                    x={step.x}
                    y={60}
                    width={124}
                    height={82}
                    rx={8}
                    fill="#F8FAFC"
                    stroke={step.color}
                    strokeWidth={2}
                  />
                  <text x={step.x + 62} y={90} textAnchor="middle" className="text-[11px] font-semibold fill-slate-800">
                    {step.label}
                  </text>
                  <text x={step.x + 62} y={118} textAnchor="middle" className="text-[13px] font-mono font-bold fill-rose-700">
                    {step.val}
                  </text>
                  {i < 3 && (
                    <line
                      x1={step.x + 124}
                      y1={101}
                      x2={step.x + 160}
                      y2={101}
                      stroke="#94A3B8"
                      strokeWidth={2}
                    />
                  )}
                </g>
              ))}
            </svg>
          </div>
        </div>
      )}

      {/* Slice 4: Governance Traps & Self-Audit Checklist */}
      {activeSlice === 4 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">三大常见流程治理陷阱与避坑指南</h2>
            <div className="space-y-3">
              {[
                {
                  title: '陷阱一：只建看板不设门禁',
                  desc: '流程可视化看板美观但缺少系统级状态校验，导致跳过质检、无单收货或未齐套强行开工等违规操作依然频发。',
                },
                {
                  title: '陷阱二：过度串行审批堆叠',
                  desc: '为防范局部风险层层叠加串行审批节点，使常规单据审批耗时远超实际作业周期；须区分常规自动放行与例外升级审批。',
                },
                {
                  title: '陷阱三：局部效率考核反噬全局',
                  desc: '单一追求某工序满负荷运转而忽略下游消化能力，反而制造大量中间在制品（WIP）积压并拉长全链路周期。',
                },
              ].map((trap) => (
                <div key={trap.title} className="p-4 bg-slate-50 rounded-lg border border-slate-200/80">
                  <div className="text-sm font-semibold text-slate-900">{trap.title}</div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{trap.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-teal-700" />
                <h3 className="text-base font-semibold text-slate-900">企业流程治理自检清单</h3>
              </div>
              <span className="text-xs font-mono font-semibold text-teal-700 tabular-nums">
                已达标 {Object.values(checkedTraps).filter(Boolean).length} / 4
              </span>
            </div>

            <div className="space-y-2.5">
              {trapAuditItems.map((item) => (
                <label
                  key={item.id}
                  className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(checkedTraps[item.id])}
                    onChange={(e) =>
                      setCheckedTraps((prev) => ({ ...prev, [item.id]: e.target.checked }))
                    }
                    className="mt-0.5 w-4 h-4 accent-teal-700"
                  />
                  <span className="text-xs text-slate-700 leading-relaxed">{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
