import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  TrendingUp,
} from 'lucide-react';
import { computeScenarioMetrics } from '../utils/simulationEngine';
import { ExceptionTicket, ScmScenario } from '../types/scm';

interface BottleneckProfilerViewProps {
  scenario: ScmScenario;
  onNavigateSimulation: () => void;
}

export const BottleneckProfilerView: React.FC<BottleneckProfilerViewProps> = ({
  scenario,
  onNavigateSimulation,
}) => {
  const metrics = computeScenarioMetrics(scenario);
  const [selectedNodeId, setSelectedNodeId] = useState(metrics.bottleneckNode.id);

  useEffect(() => {
    setSelectedNodeId(metrics.bottleneckNode.id);
  }, [scenario.id, metrics.bottleneckNode.id]);

  const maxNodeTotal = Math.max(
    ...scenario.nodes.map((n) => n.vaHours + n.nvaWaitHours),
    1
  );
  const maxWip = Math.max(...scenario.nodes.map((n) => n.wipCount), 1);

  const selectedNode =
    scenario.nodes.find((n) => n.id === selectedNodeId) ?? metrics.bottleneckNode;

  // Radial PCE gauge math
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const pceOffset = circumference - (metrics.pcePercent / 100) * circumference;

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            模块 05 · 增值时间与瓶颈诊断剖析器
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1">
            VA / NVA 价值流耗时拆解与 TOC 瓶颈 WIP 定位
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            精准剥离实际物理作业时间（VA）与审批排队、待检积压、交接空窗等待（NVA），识别拉长交付周期的真实约束节点。
          </p>
        </div>

        <button
          onClick={onNavigateSimulation}
          className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>进入 What-If 瓶颈扩容仿真</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Top Slice: PCE Gauge + KPI Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex items-center gap-6">
          <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
            <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="12"
              />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#0F766E"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={pceOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {metrics.pcePercent}%
              </span>
              <span className="text-[11px] text-slate-500">流程周期效率 PCE</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <div className="text-xs text-slate-500">端到端总周期</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900">
                {metrics.totalLeadTime}h
              </div>
            </div>
            <div className="text-xs space-y-1">
              <div className="flex items-center justify-between gap-4">
                <span className="text-teal-700 font-medium">增值 VA</span>
                <span className="font-mono tabular-nums font-semibold">{metrics.totalVa}h</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-amber-700 font-medium">非增值等待 NVA</span>
                <span className="font-mono tabular-nums font-semibold">{metrics.totalWait}h</span>
              </div>
            </div>
          </div>
        </div>

        {/* Stacked VA vs NVA Chart */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                各流转节点 VA 作业 vs NVA 排队等待时间拆解
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                点击行可锁定节点查看排队成因与压缩潜力
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-700 inline-block" />
                增值 VA
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" />
                等待 NVA
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {scenario.nodes.map((node) => {
              const vaPct = (node.vaHours / maxNodeTotal) * 100;
              const waitPct = (node.nvaWaitHours / maxNodeTotal) * 100;
              const isSelected = node.id === selectedNode.id;

              return (
                <button
                  key={node.id}
                  onClick={() => setSelectedNodeId(node.id)}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-teal-50/60 border-teal-500'
                      : 'bg-white border-transparent hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-900">
                      {node.code} · {node.name}
                      {node.isBottleneck && (
                        <span className="ml-2 text-rose-700 font-semibold">[主瓶颈]</span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      VA {node.vaHours}h + 等待 {node.nvaWaitHours}h ={' '}
                      <strong className="text-slate-900">
                        {(node.vaHours + node.nvaWaitHours).toFixed(1)}h
                      </strong>
                    </span>
                  </div>
                  <div className="w-full h-3.5 bg-slate-100 rounded overflow-hidden flex">
                    <div
                      className="h-full bg-teal-700 transition-all"
                      style={{ width: `${vaPct}%` }}
                    />
                    <div
                      className={`h-full transition-all ${
                        node.isBottleneck ? 'bg-rose-400' : 'bg-amber-400'
                      }`}
                      style={{ width: `${waitPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Slice: WIP Backlog Chart + Node Drilldown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              在制品（WIP）队列堆积分布图
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              全链合计 {metrics.totalWip} 单
            </span>
          </div>

          <svg viewBox="0 0 600 220" className="w-full h-auto">
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 180 - ratio * 145;
              const val = Math.round(maxWip * ratio);
              return (
                <g key={ratio}>
                  <line x1={40} y1={y} x2={580} y2={y} stroke="#F1F5F9" strokeWidth={1} />
                  <text x={32} y={y + 4} textAnchor="end" className="text-[10px] font-mono fill-slate-400">
                    {val}
                  </text>
                </g>
              );
            })}

            {scenario.nodes.map((node, idx) => {
              const barW = 54;
              const gap = (530 - scenario.nodes.length * barW) / Math.max(1, scenario.nodes.length - 1);
              const x = 52 + idx * (barW + gap);
              const h = Math.max(6, (node.wipCount / maxWip) * 145);
              const y = 180 - h;
              const isSelected = node.id === selectedNode.id;

              return (
                <g
                  key={node.id}
                  onClick={() => setSelectedNodeId(node.id)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={4}
                    fill={node.isBottleneck ? '#E11D48' : isSelected ? '#0F766E' : '#94A3B8'}
                  />
                  <text
                    x={x + barW / 2}
                    y={y - 6}
                    textAnchor="middle"
                    className="text-[11px] font-mono font-semibold fill-slate-800"
                  >
                    {node.wipCount}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={200}
                    textAnchor="middle"
                    className="text-[11px] font-mono fill-slate-600"
                  >
                    {node.code}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {selectedNode.code} · {selectedNode.stageLabel}
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                  {selectedNode.name}
                </h3>
              </div>
              <TrendingUp className="w-5 h-5 text-teal-700" />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-slate-500">单节点周期效率</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {((selectedNode.vaHours / (selectedNode.vaHours + selectedNode.nvaWaitHours)) * 100).toFixed(1)}%
                </div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-slate-500">负荷饱和度 (到达/产能)</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {Math.round((scenario.arrivalRatePerDay / selectedNode.dailyCapacity) * 100)}%
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200/80 text-xs text-slate-700 leading-relaxed space-y-1.5">
              <div className="font-semibold text-slate-900">瓶颈诊断结论</div>
              <p>
                该节点等待耗时（{selectedNode.nvaWaitHours}h）是实际增值加工（{selectedNode.vaHours}h）的{' '}
                <strong className="font-mono">
                  {(selectedNode.nvaWaitHours / Math.max(0.1, selectedNode.vaHours)).toFixed(1)} 倍
                </strong>
                。{selectedNode.isBottleneck
                  ? '根据约束理论（TOC），若不优先疏通该节点排队，上游提速只会进一步抬高此处的 WIP 积压。'
                  : '当前未构成主瓶颈，建议避免盲目压缩其 VA 作业秒数，优先同步上下游节拍。'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Saturation Knee Curve: Utilization % vs Wait/VA Multiplier */}
      {(() => {
        const points = scenario.nodes.map((n) => {
          const util = Math.min(99, Math.round((scenario.arrivalRatePerDay / Math.max(1, n.dailyCapacity)) * 100));
          const ratio = Number((n.nvaWaitHours / Math.max(0.1, n.vaHours)).toFixed(1));
          return { node: n, util, ratio };
        });
        const maxRatio = Math.max(...points.map((p) => p.ratio), 8) * 1.15;
        const mapX = (u: number) => 56 + (Math.min(100, Math.max(20, u)) - 20) * (660 / 80);
        const mapY = (r: number) => 182 - (Math.min(maxRatio, r) / maxRatio) * 145;

        // Theoretical queueing curve rho / (1 - rho) scaled gently for visual reference
        const kneePts = [30, 40, 50, 60, 70, 78, 84, 88, 92, 95].map((u) => {
          const rho = u / 100;
          const refRatio = Math.min(maxRatio, (rho / (1 - rho)) * 0.68);
          return `${mapX(u)},${mapY(refRatio)}`;
        }).join(' ');

        return (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  负荷饱和度与排队放大拐点图（Utilization % vs 等待/VA 倍率）
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  虚线为 M/M/1 排队非线性拐点参考线；当节点负荷跨越 85% 警戒线后，等待/作业倍率呈现陡峭跃升
                </p>
              </div>
              <span className="text-xs font-mono text-rose-700">警戒区间 ≥ 85% 负荷率</span>
            </div>

            <svg viewBox="0 0 760 220" className="w-full h-auto select-none">
              {/* Danger saturation zone (>= 85%) */}
              <rect
                x={mapX(85)}
                y={37}
                width={716 - mapX(85)}
                height={145}
                fill="#FFF1F2"
                opacity={0.7}
              />
              <line x1={mapX(85)} y1={37} x2={mapX(85)} y2={182} stroke="#E11D48" strokeWidth={1} strokeDasharray="4 4" />
              <text x={mapX(85) + 6} y={51} className="text-[10px] font-medium fill-rose-700">
                ≥85% 排队发散区
              </text>

              {/* Grid */}
              {[0, 0.5, 1].map((r) => {
                const y = 182 - r * 145;
                return (
                  <g key={r}>
                    <line x1={56} y1={y} x2={716} y2={y} stroke="#F1F5F9" strokeWidth={1} />
                    <text x={48} y={y + 4} textAnchor="end" className="text-[10px] font-mono fill-slate-400">
                      {(maxRatio * r).toFixed(1)}x
                    </text>
                  </g>
                );
              })}
              {[20, 40, 60, 80, 100].map((u) => (
                <text key={u} x={mapX(u)} y={198} textAnchor="middle" className="text-[10px] font-mono fill-slate-400">
                  {u}%
                </text>
              ))}
              <text x={386} y={214} textAnchor="middle" className="text-[10px] fill-slate-500">
                节点日产能负荷率 (到达单量 / 日产能 %)
              </text>

              {/* Theoretical Queueing Knee Reference */}
              <polyline fill="none" stroke="#94A3B8" strokeWidth={1.6} strokeDasharray="5 4" points={kneePts} />

              {/* Node points */}
              {points.map(({ node, util, ratio }) => {
                const cx = mapX(util);
                const cy = mapY(ratio);
                const isSel = node.id === selectedNode.id;
                return (
                  <g
                    key={node.id}
                    onClick={() => setSelectedNodeId(node.id)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSel ? 8 : 6}
                      fill={node.isBottleneck ? '#E11D48' : isSel ? '#0F766E' : '#475569'}
                      stroke="#FFFFFF"
                      strokeWidth={1.8}
                    />
                    <text
                      x={cx}
                      y={cy - 10}
                      textAnchor={util >= 90 ? 'end' : util <= 30 ? 'start' : 'middle'}
                      className={`text-[10px] font-mono ${
                        node.isBottleneck ? 'font-semibold fill-rose-700' : 'fill-slate-700'
                      }`}
                    >
                      {node.code} ({ratio}x)
                    </text>
                  </g>
                );
              })}
            </svg>
          </section>
        );
      })()}
    </div>
  );
};

interface ExceptionsCenterViewProps {
  scenario: ScmScenario;
  tickets: ExceptionTicket[];
  onUpdateTicket: (ticketId: string, updater: (t: ExceptionTicket) => ExceptionTicket) => void;
  onAddTicket: (ticket: ExceptionTicket) => void;
}

export const ExceptionsCenterView: React.FC<ExceptionsCenterViewProps> = ({
  scenario,
  tickets,
  onUpdateTicket,
  onAddTicket,
}) => {
  const [statusFilter, setStatusFilter] = useState<'全部' | '待响应' | '协同处置中' | '已闭环'>('全部');
  const [selectedTicketId, setSelectedTicketId] = useState<string>(tickets[0]?.id ?? '');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create Ticket Form state
  const [newOrderId, setNewOrderId] = useState(scenario.orders[0]?.id ?? 'ORD-NEW-001');
  const [newType, setNewType] = useState<ExceptionTicket['type']>('SLA 超期预警');
  const [newSeverity, setNewSeverity] = useState<ExceptionTicket['severity']>('高危');
  const [newBypass, setNewBypass] = useState('启用备用绿色通道并人工复核后放行');

  useEffect(() => {
    setSelectedTicketId(tickets[0]?.id ?? '');
    setNewOrderId(scenario.orders[0]?.id ?? 'ORD-NEW-001');
    setStatusFilter('全部');
  }, [scenario.id]);

  const filteredTickets = tickets.filter((t) =>
    statusFilter === '全部' ? true : t.status === statusFilter
  );
  const activeTicket =
    filteredTickets.find((t) => t.id === selectedTicketId) ?? filteredTickets[0];

  const handleEscalate = (ticket: ExceptionTicket) => {
    const nextLevel: ExceptionTicket['escalationLevel'] =
      ticket.escalationLevel === 'L1 班组'
        ? 'L2 部门主管'
        : 'L3 供应链总监';
    onUpdateTicket(ticket.id, (t) => ({
      ...t,
      status: '协同处置中',
      escalationLevel: nextLevel,
      auditLogs: [
        ...t.auditLogs,
        {
          timestamp: '刚刚',
          actor: 'SLA 协同台',
          action: `升级至 ${nextLevel}`,
          note: `触发跨部门 SLA 升级机制，已通知责任部门 ${t.ownerDept}。`,
        },
      ],
    }));
  };

  const handleApplyBypass = (ticket: ExceptionTicket) => {
    onUpdateTicket(ticket.id, (t) => ({
      ...t,
      status: '已闭环',
      auditLogs: [
        ...t.auditLogs,
        {
          timestamp: '刚刚',
          actor: '值班调度官',
          action: '执行绕行并闭环',
          note: `已执行预案「${t.bypassPlan}」，异常工单留痕关闭。`,
        },
      ],
    }));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetNode = scenario.nodes[2] ?? scenario.nodes[0];
    const created: ExceptionTicket = {
      id: `EXC-${Math.floor(1000 + Math.random() * 9000)}`,
      orderId: newOrderId,
      type: newType,
      severity: newSeverity,
      status: '待响应',
      nodeId: targetNode.id,
      nodeName: targetNode.name,
      ownerDept: targetNode.role,
      assignee: '系统自动指派',
      delayHours: 4.5,
      escalationLevel: 'L1 班组',
      bypassPlan: newBypass,
      createdAt: '2026-12-07 06:15',
      auditLogs: [
        {
          timestamp: '刚刚',
          actor: '流程监控中心',
          action: '人工创建异常工单',
          note: `针对单据 ${newOrderId} 发起 ${newType} 协同处置。`,
        },
      ],
    };
    onAddTicket(created);
    setSelectedTicketId(created.id);
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            模块 06 · 异常工单与 SLA 升级协同中心
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1">
            超期拦截、质量不合格与缺料异常协同闭环
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            自动捕获控制门拦截与 SLA 超期事件，绑定责任部门、绕行处置方案及不可篡改审计日志。
          </p>
        </div>

        <button
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>{showCreateForm ? '收起新建表单' : '发起异常协同工单'}</span>
        </button>
      </div>

      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-white border border-teal-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">关联单据/批次号</label>
            <input
              type="text"
              value={newOrderId}
              onChange={(e) => setNewOrderId(e.target.value)}
              required
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">异常类型</label>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as ExceptionTicket['type'])}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              <option value="SLA 超期预警">SLA 超期预警</option>
              <option value="来料质检不合格">来料质检不合格</option>
              <option value="缺料齐套阻断">缺料齐套阻断</option>
              <option value="关务查验滞留">关务查验滞留</option>
              <option value="冷链温控偏移">冷链温控偏移</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">绕行处置预案</label>
            <input
              type="text"
              value={newBypass}
              onChange={(e) => setNewBypass(e.target.value)}
              required
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              value={newSeverity}
              onChange={(e) => setNewSeverity(e.target.value as ExceptionTicket['severity'])}
              className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              <option value="严重">严重</option>
              <option value="高危">高危</option>
              <option value="中度">中度</option>
            </select>
            <button
              type="submit"
              className="flex-1 py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              确认立单
            </button>
          </div>
        </form>
      )}

      {/* Exception Status & Department Delay Breakdown Strip */}
      {(() => {
        const totalTickets = Math.max(1, tickets.length);
        const pendingCount = tickets.filter((t) => t.status === '待响应').length;
        const activeCount = tickets.filter((t) => t.status === '协同处置中').length;
        const closedCount = tickets.filter((t) => t.status === '已闭环').length;

        const deptMap = new Map<string, number>();
        for (const t of tickets) {
          deptMap.set(t.ownerDept, (deptMap.get(t.ownerDept) ?? 0) + t.delayHours);
        }
        const deptRows = Array.from(deptMap.entries())
          .map(([dept, hours]) => ({ dept, hours: Number(hours.toFixed(1)) }))
          .sort((a, b) => b.hours - a.hours);
        const maxDeptHours = Math.max(...deptRows.map((d) => d.hours), 1);

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">异常闭环进度分布</span>
                <span className="font-mono tabular-nums text-slate-500">共 {tickets.length} 单</span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
                <div
                  className="bg-rose-500 h-full transition-all"
                  style={{ width: `${(pendingCount / totalTickets) * 100}%` }}
                />
                <div
                  className="bg-amber-400 h-full transition-all"
                  style={{ width: `${(activeCount / totalTickets) * 100}%` }}
                />
                <div
                  className="bg-teal-600 h-full transition-all"
                  style={{ width: `${(closedCount / totalTickets) * 100}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                <div>
                  <span className="text-rose-700 font-semibold">{pendingCount}</span>{' '}
                  <span className="text-slate-500 font-sans">待响应</span>
                </div>
                <div>
                  <span className="text-amber-700 font-semibold">{activeCount}</span>{' '}
                  <span className="text-slate-500 font-sans">协同处置中</span>
                </div>
                <div>
                  <span className="text-teal-700 font-semibold">{closedCount}</span>{' '}
                  <span className="text-slate-500 font-sans">已闭环</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">责任部门累计超期时长分布</span>
                <span className="text-slate-500">单位：小时</span>
              </div>
              <div className="space-y-2">
                {deptRows.map((d) => (
                  <div key={d.dept} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <span className="col-span-4 truncate text-slate-700">{d.dept}</span>
                    <div className="col-span-6 h-2.5 bg-slate-100 rounded overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded"
                        style={{ width: `${(d.hours / maxDeptHours) * 100}%` }}
                      />
                    </div>
                    <span className="col-span-2 text-right font-mono tabular-nums text-rose-700 font-semibold">
                      +{d.hours}h
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Filter Segmented Bar */}
      <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
        {(['全部', '待响应', '协同处置中', '已闭环'] as const).map((status) => (
          <button
            key={status}
            onClick={() => setStatusFilter(status)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              statusFilter === status
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {filteredTickets.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          当前筛选状态下暂无异常工单记录。
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Ticket List */}
          <div className="lg:col-span-5 space-y-3">
            {filteredTickets.map((t) => {
              const isSelected = activeTicket?.id === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTicketId(t.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-teal-50/50 border-teal-600'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                    <span className="font-mono font-medium">{t.id} · {t.orderId}</span>
                    <span
                      className={`font-semibold ${
                        t.status === '已闭环'
                          ? 'text-emerald-700'
                          : t.severity === '严重'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {t.status} · {t.severity}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{t.type} — {t.nodeName}</div>
                  <div className="text-xs text-slate-500 mt-1.5 flex items-center justify-between">
                    <span>责任方：{t.ownerDept}</span>
                    <span className="font-mono tabular-nums text-rose-700">超期 {t.delayHours}h</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Ticket Detail & Audit Log */}
          {activeTicket && (
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {activeTicket.id} · 创建于 {activeTicket.createdAt} · 升级层级：{activeTicket.escalationLevel}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 mt-1">
                    {activeTicket.type}（单据 {activeTicket.orderId}）
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    卡滞节点：{activeTicket.nodeName} · 责任人：{activeTicket.assignee}（{activeTicket.ownerDept}）
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeTicket.status !== '已闭环' && (
                    <>
                      <button
                        onClick={() => handleEscalate(activeTicket)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 rounded-lg cursor-pointer"
                      >
                        SLA 升级协同
                      </button>
                      <button
                        onClick={() => handleApplyBypass(activeTicket)}
                        className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg cursor-pointer"
                      >
                        执行绕行并闭环
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200/80">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1">
                  <AlertOctagon className="w-3.5 h-3.5 text-amber-600" />
                  <span>推荐绕行与止损处置方案</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{activeTicket.bypassPlan}</p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-3">留痕审计日志（Audit Trail）</h3>
                <div className="space-y-3">
                  {activeTicket.auditLogs.map((log, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 text-xs border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                    >
                      {log.action.includes('闭环') ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">
                            {log.actor} · {log.action}
                          </span>
                          <span className="font-mono text-slate-400">{log.timestamp}</span>
                        </div>
                        <p className="text-slate-600 mt-0.5">{log.note}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
