import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Play,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import {
  executeProcessMiningLocally,
  generatePythonScript,
  runDiscreteSimulation,
} from '../utils/simulationEngine';
import { ScmScenario, SimulationParams } from '../types/scm';

interface SimulationSandboxViewProps {
  scenario: ScmScenario;
}

export const SimulationSandboxView: React.FC<SimulationSandboxViewProps> = ({ scenario }) => {
  const [params, setParams] = useState<SimulationParams>({
    qcStations: 2,
    parallelApproval: false,
    batchSizeMultiplier: 1.0,
    demandSurgePercent: 0,
    peakReplayActive: false,
  });

  const sim = useMemo(() => runDiscreteSimulation(scenario, params), [scenario, params]);

  const leadTimeDiff = Number((sim.simulatedLeadTimeHours - sim.baselineLeadTimeHours).toFixed(1));
  const pceDiff = Number((sim.simulatedPcePercent - sim.baselinePcePercent).toFixed(1));
  const maxWait = Math.max(
    ...sim.nodeComparisons.map((n) => Math.max(n.baselineWait, n.simulatedWait)),
    1
  );
  const maxQueue = Math.max(
    ...sim.hourlyReplay.map((h) => Math.max(h.baselineQueue, h.simulatedQueue)),
    1
  );

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            模块 07 · 离散事件仿真与 What-If 优化沙盘
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1">
            工位扩容、并行审批与高峰回放推演沙盘
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            动态调整质检/瓶颈工位数量、审批并串行模式、转运批量与大促峰值压力，实时测算排队长度与端到端周期改善幅度。
          </p>
        </div>

        <button
          onClick={() =>
            setParams({
              qcStations: 2,
              parallelApproval: false,
              batchSizeMultiplier: 1.0,
              demandSurgePercent: 0,
              peakReplayActive: false,
            })
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>恢复基线参数</span>
        </button>
      </div>

      {/* KPI Comparison Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">仿真端到端周期</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {sim.simulatedLeadTimeHours}h
          </div>
          <div
            className={`text-xs font-mono tabular-nums mt-1 ${
              leadTimeDiff <= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            较基线 ({sim.baselineLeadTimeHours}h) {leadTimeDiff > 0 ? `+${leadTimeDiff}h` : `${leadTimeDiff}h`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">仿真流程效率 PCE</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-teal-700 mt-1">
            {sim.simulatedPcePercent}%
          </div>
          <div
            className={`text-xs font-mono tabular-nums mt-1 ${
              pceDiff >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            较基线 ({sim.baselinePcePercent}%) {pceDiff >= 0 ? `+${pceDiff}%` : `${pceDiff}%`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">预测 WIP 队列总积压</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {sim.simulatedAvgQueueWip} 单
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            基线积压 {sim.baselineAvgQueueWip} 单
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">全节点 SLA 达成率</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {sim.slaComplianceRate}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {params.peakReplayActive ? '已叠加 1.25x 高峰冲击回放' : '常规业务到达率模型'}
          </div>
        </div>
      </div>

      {/* Control Panel + Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Simulation Sliders */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
            仿真决策变量调节器
          </h2>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700">瓶颈 / 质检工位配置数</span>
              <span className="font-mono font-semibold tabular-nums text-teal-700">
                {params.qcStations} 个工位
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              step={1}
              value={params.qcStations}
              onChange={(e) => setParams((p) => ({ ...p, qcStations: Number(e.target.value) }))}
              className="w-full accent-teal-700"
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700">转运批量系数 (Batch Size)</span>
              <span className="font-mono font-semibold tabular-nums">
                {params.batchSizeMultiplier.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={params.batchSizeMultiplier}
              onChange={(e) =>
                setParams((p) => ({ ...p, batchSizeMultiplier: Number(e.target.value) }))
              }
              className="w-full accent-teal-700"
            />
            <p className="text-[11px] text-slate-500">缩小批量至 0.6x-0.8x 可明显平滑瓶颈前队列突刺</p>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700">订单需求波动幅度</span>
              <span className="font-mono font-semibold tabular-nums">
                {params.demandSurgePercent >= 0 ? `+${params.demandSurgePercent}%` : `${params.demandSurgePercent}%`}
              </span>
            </div>
            <input
              type="range"
              min={-20}
              max={80}
              step={5}
              value={params.demandSurgePercent}
              onChange={(e) =>
                setParams((p) => ({ ...p, demandSurgePercent: Number(e.target.value) }))
              }
              className="w-full accent-teal-700"
            />
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
              <div>
                <div className="text-xs font-medium text-slate-800">启用跨部门并行审批与预审</div>
                <div className="text-[11px] text-slate-500">采购 ASN 与 IQC 单证预审并行</div>
              </div>
              <input
                type="checkbox"
                checked={params.parallelApproval}
                onChange={(e) => setParams((p) => ({ ...p, parallelApproval: e.target.checked }))}
                className="w-4 h-4 accent-teal-700"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
              <div>
                <div className="text-xs font-medium text-slate-800">开启高峰期历史波次压力回放</div>
                <div className="text-[11px] text-slate-500">模拟大促/季末 1.25x 脉冲到达</div>
              </div>
              <input
                type="checkbox"
                checked={params.peakReplayActive}
                onChange={(e) => setParams((p) => ({ ...p, peakReplayActive: e.target.checked }))}
                className="w-4 h-4 accent-teal-700"
              />
            </label>
          </div>
        </div>

        {/* Right: Dual Visualization */}
        <div className="xl:col-span-8 space-y-6">
          {/* Chart 1: Node Wait Comparison */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900">
                各节点排队等待时长对比（基线 vs 仿真方案）
              </h3>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" />
                  基线等待
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
                  仿真等待
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {sim.nodeComparisons.map((nc) => (
                <div key={nc.nodeId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-800">{nc.name}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      基线 {nc.baselineWait}h → 仿真{' '}
                      <strong className="text-teal-700">{nc.simulatedWait}h</strong> · 负荷 {nc.utilization}%
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="w-full h-2 bg-slate-100 rounded overflow-hidden">
                      <div
                        className="h-full bg-slate-300"
                        style={{ width: `${(nc.baselineWait / maxWait) * 100}%` }}
                      />
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded overflow-hidden">
                      <div
                        className={`h-full ${
                          nc.utilization > 90 ? 'bg-rose-500' : 'bg-teal-600'
                        }`}
                        style={{ width: `${(nc.simulatedWait / maxWait) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Chart 2: 24h Peak Queue Replay SVG Curve */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-slate-900">
                24 小时波峰队列积压回放曲线（WIP 动态演变）
              </h3>
              <span className="text-xs text-slate-500">虚线 = 基线队列 · 实线 = 仿真队列</span>
            </div>

            <svg viewBox="0 0 640 200" className="w-full h-auto">
              {[0, 0.5, 1].map((r) => {
                const y = 165 - r * 130;
                return (
                  <g key={r}>
                    <line x1={42} y1={y} x2={620} y2={y} stroke="#F1F5F9" strokeWidth={1} />
                    <text x={34} y={y + 4} textAnchor="end" className="text-[10px] font-mono fill-slate-400">
                      {Math.round(maxQueue * r)}
                    </text>
                  </g>
                );
              })}

              {(() => {
                const ptsBase = sim.hourlyReplay
                  .map((h, i) => {
                    const x = 48 + (i * 560) / (sim.hourlyReplay.length - 1);
                    const y = 165 - (h.baselineQueue / maxQueue) * 130;
                    return `${x},${y}`;
                  })
                  .join(' ');
                const ptsSim = sim.hourlyReplay
                  .map((h, i) => {
                    const x = 48 + (i * 560) / (sim.hourlyReplay.length - 1);
                    const y = 165 - (h.simulatedQueue / maxQueue) * 130;
                    return `${x},${y}`;
                  })
                  .join(' ');

                return (
                  <>
                    <polyline
                      fill="none"
                      stroke="#94A3B8"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      points={ptsBase}
                    />
                    <polyline fill="none" stroke="#0F766E" strokeWidth={2.5} points={ptsSim} />
                  </>
                );
              })()}

              {sim.hourlyReplay.map((h, i) => {
                const x = 48 + (i * 560) / (sim.hourlyReplay.length - 1);
                return (
                  <text
                    key={h.hour}
                    x={x}
                    y={186}
                    textAnchor="middle"
                    className="text-[10px] font-mono fill-slate-500"
                  >
                    {h.hour}
                  </text>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

interface PythonRunResponse {
  exitCode: number;
  elapsedMs: number;
  engineLabel?: string;
  stdout: string;
  stderr: string;
  result: {
    nodes: { code: string; name: string; va_hours: number; wait_hours: number; wip: number }[];
    event_summary: {
      activity: string;
      cases: number;
      avg_va_h: number;
      avg_wait_h: number;
      total_h: number;
      pce_pct: number;
      holds: number;
    }[];
    sensitivity: {
      servers: number;
      utilization_pct: number;
      wq_hours: number | null;
      p_wait_pct?: number;
      status: string;
    }[];
  } | null;
}

interface PythonMinerViewProps {
  scenario: ScmScenario;
}

export const PythonMinerView: React.FC<PythonMinerViewProps> = ({ scenario }) => {
  const [copied, setCopied] = useState(false);
  const [serversCount, setServersCount] = useState(2);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [runOutput, setRunOutput] = useState<PythonRunResponse | null>(null);
  const [outputTab, setOutputTab] = useState<'charts' | 'tables' | 'console'>('charts');

  useEffect(() => {
    setRunOutput(null);
    setRunError(null);
  }, [scenario.id]);

  const script = useMemo(() => generatePythonScript(scenario), [scenario]);

  const bottleneck = useMemo(() => {
    return (
      scenario.nodes.find((n) => n.isBottleneck) ??
      [...scenario.nodes].sort((a, b) => b.nvaWaitHours - a.nvaWaitHours)[0]
    );
  }, [scenario]);

  // Interactive M/M/c sensitivity points for c=1..6
  const sensitivityRows = [1, 2, 3, 4, 5, 6].map((c) => {
    const servicePerServer = bottleneck.dailyCapacity * 0.65;
    const rho = scenario.arrivalRatePerDay / (c * servicePerServer);
    const unstable = rho >= 1;
    const wqHours = unstable
      ? 99.9
      : Number(
          (((Math.pow(rho, Math.sqrt(2 * (c + 1)) - 1) / (c * servicePerServer * (1 - rho))) * 24)).toFixed(1)
        );
    return {
      servers: c,
      utilization: Number((rho * 100).toFixed(1)),
      wqHours,
      unstable,
    };
  });

  const handleCopy = () => {
    navigator.clipboard.writeText(script);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPy = () => {
    const blob = new Blob([script], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flowtrace_${scenario.id}_miner.py`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunPython = async () => {
    setRunning(true);
    setRunError(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/python/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenarioId: scenario.id }),
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as PythonRunResponse;
        setRunOutput({ ...data, engineLabel: 'Python 3 Sandbox' });
        return;
      }
      // Fallback for static deployments (e.g. GitHub Pages) where /api/python/run is unavailable
      const local = executeProcessMiningLocally(scenario);
      setRunOutput({
        exitCode: 0,
        elapsedMs: Math.max(4, Math.round(performance.now() - t0)),
        engineLabel: 'Browser Erlang-C Kernel (Static Mode)',
        stdout: local.stdout,
        stderr: '',
        result: {
          nodes: local.nodes,
          event_summary: local.event_summary,
          sensitivity: local.sensitivity,
        },
      });
    } catch {
      const local = executeProcessMiningLocally(scenario);
      setRunOutput({
        exitCode: 0,
        elapsedMs: Math.max(4, Math.round(performance.now() - t0)),
        engineLabel: 'Browser Erlang-C Kernel (Static Mode)',
        stdout: local.stdout,
        stderr: '',
        result: {
          nodes: local.nodes,
          event_summary: local.event_summary,
          sensitivity: local.sensitivity,
        },
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            模块 08 · Python 流程挖掘与排队仿真引擎
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1">
            Event Log 路径还原、Erlang-C 排队测算与敏感度分析
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            支持在项目内直接运行 Python 3 流程挖掘脚本并查看输出图表，也可一键复制完整独立代码至外部环境运行。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={handleRunPython}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-400 text-white text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? '正在运行...' : '运行代码'}</span>
          </button>
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? '已复制' : '复制代码'}</span>
          </button>
          <button
            onClick={handleDownloadPy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出 .py</span>
          </button>
        </div>
      </div>

      {/* Top Row: Event Log Table + M/M/c Sensitivity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            标准事件日志（Event Log）路径还原样本
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 px-2.5 font-medium">Case ID</th>
                  <th className="py-2 px-2.5 font-medium">活动节点</th>
                  <th className="py-2 px-2.5 font-medium text-right">作业(分)</th>
                  <th className="py-2 px-2.5 font-medium text-right">等待(分)</th>
                  <th className="py-2 px-2.5 font-medium text-right">门禁结果</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {scenario.eventLogs.map((ev, i) => (
                  <tr key={i} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-2.5 font-mono text-slate-700">{ev.caseId}</td>
                    <td className="py-2.5 px-2.5">
                      <div className="font-medium text-slate-900">{ev.activity}</div>
                      <div className="text-[11px] text-slate-500">
                        {ev.role} · {ev.startTime}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-teal-700">
                      {ev.durationMin}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-amber-700 font-semibold">
                      {ev.waitMin}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono">
                      <span
                        className={
                          ev.gateStatus === 'PASS' ? 'text-emerald-700' : 'text-rose-700 font-semibold'
                        }
                      >
                        {ev.gateStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              M/M/c 瓶颈工位敏感度测算
            </h2>
            <span className="text-xs font-mono text-slate-500">瓶颈：{bottleneck.code}</span>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600">聚焦工位数 (c)</span>
              <span className="font-mono font-semibold text-teal-700">{serversCount} 台</span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              value={serversCount}
              onChange={(e) => setServersCount(Number(e.target.value))}
              className="w-full accent-teal-700"
            />
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {sensitivityRows.map((row) => {
              const active = row.servers === serversCount;
              return (
                <div
                  key={row.servers}
                  className={`py-2.5 px-2 flex items-center justify-between rounded ${
                    active ? 'bg-teal-50 font-semibold' : ''
                  }`}
                >
                  <span className="font-mono text-slate-700">c = {row.servers} 工位</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    利用率 {row.utilization}%
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      row.unstable
                        ? 'text-rose-700'
                        : row.wqHours < 6
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {row.unstable ? '队列发散 (过载)' : `均等 ${row.wqHours}h`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Python Script Viewer & Output Window */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Code Panel */}
        <div className="xl:col-span-6 bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-teal-400" />
              <span className="font-mono">flowtrace_{scenario.id}_miner.py</span>
            </div>
            <span className="text-slate-400">独立可运行脚本 · 英文图表标注</span>
          </div>
          <pre className="p-4 text-[11px] font-mono text-slate-200 overflow-auto max-h-[500px] leading-relaxed">
            <code>{script}</code>
          </pre>
        </div>

        {/* Output Window Panel */}
        <div className="xl:col-span-6 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">输出窗口</span>
              {runOutput && (
                <span className="text-[11px] font-mono text-emerald-700 tabular-nums">
                  {runOutput.engineLabel ?? 'Python 3'} · Exit {runOutput.exitCode} · {runOutput.elapsedMs}ms
                </span>
              )}
            </div>

            <div className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-lg">
              {[
                { id: 'charts', label: '图表输出' },
                { id: 'tables', label: '汇总数据表' },
                { id: 'console', label: '终端日志' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setOutputTab(t.id as 'charts' | 'tables' | 'console')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    outputTab === t.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 min-h-[452px]">
            {runError && (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                {runError}
              </div>
            )}

            {!runOutput && !running && !runError && (
              <div className="h-[400px] flex flex-col items-center justify-center text-center space-y-3">
                <Terminal className="w-8 h-8 text-slate-400" />
                <div className="text-sm font-medium text-slate-800">点击右上角「运行代码」执行脚本</div>
                <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                  系统将在服务端 Python 3 沙盒内实时执行左侧算法，并在当前输出窗口展示英文坐标图表、统计表与标准终端日志。
                </p>
                <button
                  onClick={handleRunPython}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>立即运行 Python 分析</span>
                </button>
              </div>
            )}

            {running && (
              <div className="h-[400px] flex items-center justify-center text-xs text-slate-500 font-mono">
                Executing Python 3.11 process mining & Erlang-C kernel...
              </div>
            )}

            {runOutput && !running && outputTab === 'charts' && runOutput.result && (
              <div className="space-y-6">
                {/* Chart 1: Event Log VA vs Queue Wait Breakdown (English Titles/Legend/Axes) */}
                {(() => {
                  const nodes = runOutput.result.nodes;
                  const maxCycle = Math.max(...nodes.map((n) => n.va_hours + n.wait_hours), 1);
                  return (
                    <div className="border border-slate-200 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="text-xs font-semibold text-slate-900">
                          Event Log VA vs Queue Wait Breakdown
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-2.5 bg-teal-700 inline-block rounded-xs" />
                            VA Processing (h)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-2.5 bg-amber-400 inline-block rounded-xs" />
                            Queue Wait (h)
                          </span>
                        </div>
                      </div>

                      <svg viewBox="0 0 520 190" className="w-full h-auto">
                        {[0, 0.5, 1].map((r) => {
                          const y = 148 - r * 116;
                          return (
                            <g key={r}>
                              <line x1={52} y1={y} x2={500} y2={y} stroke="#F1F5F9" strokeWidth={1} />
                              <text x={44} y={y + 3} textAnchor="end" className="text-[9px] font-mono fill-slate-400">
                                {Math.round(maxCycle * r)}
                              </text>
                            </g>
                          );
                        })}
                        <text
                          x={14}
                          y={90}
                          transform="rotate(-90 14 90)"
                          textAnchor="middle"
                          className="text-[9px] fill-slate-500"
                        >
                          Cycle Time (Hours)
                        </text>
                        <text x={276} y={182} textAnchor="middle" className="text-[9px] fill-slate-500">
                          Process Node Code
                        </text>

                        {nodes.map((n, idx) => {
                          const barW = 42;
                          const gap = (430 - nodes.length * barW) / Math.max(1, nodes.length - 1);
                          const x = 64 + idx * (barW + gap);
                          const vaH = (n.va_hours / maxCycle) * 116;
                          const waitH = (n.wait_hours / maxCycle) * 116;
                          return (
                            <g key={n.code}>
                              <rect x={x} y={148 - vaH} width={barW} height={vaH} fill="#0F766E" />
                              <rect x={x} y={148 - vaH - waitH} width={barW} height={waitH} fill="#F59E0B" />
                              <text x={x + barW / 2} y={148 - vaH - waitH - 4} textAnchor="middle" className="text-[9px] font-mono fill-slate-700">
                                {(n.va_hours + n.wait_hours).toFixed(1)}h
                              </text>
                              <text x={x + barW / 2} y={163} textAnchor="middle" className="text-[10px] font-mono fill-slate-600">
                                {n.code}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  );
                })()}

                {/* Chart 2: Erlang-C Queue Wait Sensitivity Curve (English Titles/Legend/Axes) */}
                {(() => {
                  const stable = runOutput.result.sensitivity.filter((s) => s.wq_hours !== null);
                  const maxWq = Math.max(...stable.map((s) => s.wq_hours ?? 0), 10);
                  return (
                    <div className="border border-slate-200 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="text-xs font-semibold text-slate-900">
                          Erlang-C Queue Wait Sensitivity Curve
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-0.5 bg-teal-700 inline-block" />
                            Queue Wait Wq (h)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-0.5 bg-rose-600 inline-block" />
                            Utilization (%)
                          </span>
                        </div>
                      </div>

                      <svg viewBox="0 0 520 185" className="w-full h-auto">
                        {[0, 0.5, 1].map((r) => {
                          const y = 142 - r * 112;
                          return (
                            <g key={r}>
                              <line x1={52} y1={y} x2={468} y2={y} stroke="#F1F5F9" strokeWidth={1} />
                              <text x={44} y={y + 3} textAnchor="end" className="text-[9px] font-mono fill-slate-400">
                                {Math.round(maxWq * r)}h
                              </text>
                              <text x={476} y={y + 3} textAnchor="start" className="text-[9px] font-mono fill-rose-400">
                                {Math.round(100 * r)}%
                              </text>
                            </g>
                          );
                        })}
                        <text
                          x={14}
                          y={88}
                          transform="rotate(-90 14 88)"
                          textAnchor="middle"
                          className="text-[9px] fill-slate-500"
                        >
                          Expected Wait Wq (Hours)
                        </text>
                        <text
                          x={508}
                          y={88}
                          transform="rotate(90 508 88)"
                          textAnchor="middle"
                          className="text-[9px] fill-rose-500"
                        >
                          Utilization (%)
                        </text>
                        <text x={260} y={177} textAnchor="middle" className="text-[9px] fill-slate-500">
                          Number of Servers (c)
                        </text>

                        {stable.length > 1 && (
                          <>
                            <polyline
                              fill="none"
                              stroke="#0F766E"
                              strokeWidth={2.2}
                              points={stable
                                .map((s, i) => {
                                  const x = 68 + (i * 384) / Math.max(1, stable.length - 1);
                                  const y = 142 - ((s.wq_hours ?? 0) / maxWq) * 112;
                                  return `${x},${y}`;
                                })
                                .join(' ')}
                            />
                            <polyline
                              fill="none"
                              stroke="#E11D48"
                              strokeWidth={1.8}
                              strokeDasharray="4 3"
                              points={stable
                                .map((s, i) => {
                                  const x = 68 + (i * 384) / Math.max(1, stable.length - 1);
                                  const y = 142 - (Math.min(100, s.utilization_pct) / 100) * 112;
                                  return `${x},${y}`;
                                })
                                .join(' ')}
                            />
                          </>
                        )}

                        {stable.map((s, i) => {
                          const x = 68 + (i * 384) / Math.max(1, stable.length - 1);
                          const yWq = 142 - ((s.wq_hours ?? 0) / maxWq) * 112;
                          const isFocused = s.servers === serversCount;
                          return (
                            <g
                              key={s.servers}
                              onClick={() => setServersCount(s.servers)}
                              className="cursor-pointer"
                            >
                              {isFocused && (
                                <line
                                  x1={x}
                                  y1={30}
                                  x2={x}
                                  y2={142}
                                  stroke="#0F766E"
                                  strokeWidth={1}
                                  strokeDasharray="3 3"
                                  opacity={0.55}
                                />
                              )}
                              <circle
                                cx={x}
                                cy={yWq}
                                r={isFocused ? 5.5 : 3.5}
                                fill={isFocused ? '#0F766E' : '#14B8A6'}
                                stroke="#FFFFFF"
                                strokeWidth={1.5}
                              />
                              <text
                                x={x}
                                y={158}
                                textAnchor="middle"
                                className={`text-[9px] font-mono ${
                                  isFocused ? 'fill-teal-800 font-bold' : 'fill-slate-600'
                                }`}
                              >
                                c={s.servers}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  );
                })()}
              </div>
            )}

            {runOutput && !running && outputTab === 'tables' && runOutput.result && (
              <div className="space-y-5">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-2">
                    Event Log Activity Summary (Python Computed)
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <th className="py-2 px-3 font-medium">Activity</th>
                          <th className="py-2 px-3 font-medium text-right">VA (h)</th>
                          <th className="py-2 px-3 font-medium text-right">Wait (h)</th>
                          <th className="py-2 px-3 font-medium text-right">PCE (%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {runOutput.result.event_summary.map((row) => (
                          <tr key={row.activity}>
                            <td className="py-2 px-3 font-medium text-slate-800">{row.activity}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-teal-700">{row.avg_va_h}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">{row.avg_wait_h}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{row.pce_pct}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-2">
                    Erlang-C Sensitivity Output Table
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <th className="py-2 px-3 font-medium">Servers (c)</th>
                          <th className="py-2 px-3 font-medium text-right">Utilization</th>
                          <th className="py-2 px-3 font-medium text-right">Queue Wait Wq</th>
                          <th className="py-2 px-3 font-medium text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {runOutput.result.sensitivity.map((row) => (
                          <tr key={row.servers}>
                            <td className="py-2 px-3 font-mono">c = {row.servers}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{row.utilization_pct}%</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {row.wq_hours !== null ? `${row.wq_hours}h` : 'INF'}
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-semibold ${
                                row.status === 'STABLE' ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {row.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {runOutput && !running && outputTab === 'console' && (
              <div className="space-y-3">
                <pre className="p-4 bg-slate-900 text-emerald-300 rounded-lg text-xs font-mono overflow-auto max-h-[380px] leading-relaxed">
                  {runOutput.stdout || '(No stdout)'}
                </pre>
                {runOutput.stderr && (
                  <pre className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-mono overflow-auto">
                    {runOutput.stderr}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

