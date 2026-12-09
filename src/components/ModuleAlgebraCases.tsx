import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Play,
  Layers,
} from 'lucide-react';
import { STAGE_ALGEBRA_SPECS, SCM_SCENARIOS } from '../data/scmData';
import { computeScenarioMetrics } from '../utils/simulationEngine';
import { ScmScenario, StageId } from '../types/scm';

interface AlgebraViewProps {
  activeScenario: ScmScenario;
  onNavigateTopology: () => void;
}

export const AlgebraEngineView: React.FC<AlgebraViewProps> = ({
  activeScenario,
  onNavigateTopology,
}) => {
  const [selectedStageId, setSelectedStageId] = useState<StageId>('qc_inbound');
  // Interactive Gate Guard Sandbox states
  const [capacityLoad, setCapacityLoad] = useState(86);
  const [asnSubmitted, setAsnSubmitted] = useState(true);
  const [iqcVerdict, setIqcVerdict] = useState<'PASS' | 'FAIL'>('PASS');
  const [coaAttached, setCoaAttached] = useState(true);
  const [kitRate, setKitRate] = useState(100);
  const [podSigned, setPodSigned] = useState(true);
  const [dispositionCode, setDispositionCode] = useState<'REWORK' | 'CLAIM' | 'UNSET'>('REWORK');

  const selectedStage =
    STAGE_ALGEBRA_SPECS.find((s) => s.id === selectedStageId) ?? STAGE_ALGEBRA_SPECS[0];

  const evaluateGate = (stageId: StageId): { passed: boolean; reason: string } => {
    switch (stageId) {
      case 'demand_plan':
        return capacityLoad <= 92
          ? { passed: true, reason: `产能负荷 ${capacityLoad}% ≤ 92% 阈值，允许锁定 MPS 计划。` }
          : { passed: false, reason: `产能负荷 ${capacityLoad}% 超出 92% 安全基线，门禁拦截并退回重排。` };
      case 'procurement_supply':
        return asnSubmitted
          ? { passed: true, reason: '供应商已确认交期并回传 24h ASN 预告，允许预约卸货月台。' }
          : { passed: false, reason: '缺失 ASN 预先发货通知，门禁阻断入厂预约并触发 L1 催交。' };
      case 'qc_inbound':
        return iqcVerdict === 'PASS' && coaAttached
          ? { passed: true, reason: 'IQC 判定合格且 COA 材质报告完整，准予释放进入可用库存池。' }
          : { passed: false, reason: '质检未放行或缺失 COA，系统锁库并自动路由至 MRB 隔离处置。' };
      case 'production_assembly':
        return kitRate === 100
          ? { passed: true, reason: 'BOM 核心物料齐套率达 100%，工单放行进入产线装配节拍。' }
          : { passed: false, reason: `当前齐套率仅 ${kitRate}%，门禁阻断派工以避免产线半成品悬停。` };
      case 'fulfillment_delivery':
        return podSigned
          ? { passed: true, reason: '波次复核、称重防错及电子签收（POD）全部完成。' }
          : { passed: false, reason: '尚未获取终端 POD 签收回单，干线交付状态保持在途预警。' };
      case 'reverse_exception':
        return dispositionCode !== 'UNSET'
          ? { passed: true, reason: `已明确处置码 ${dispositionCode}，自动触发 ERP 库存与财务冲正。` }
          : { passed: false, reason: '处置判定码为空，阻断关单并升级至 L2 质量财务会审。' };
    }
  };

  const gateCheck = evaluateGate(selectedStageId);

  return (
    <div className="space-y-8">
      {/* Header Slice */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            模块 01 · 形式化流程代数与状态机门禁
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1 text-balance">
            六阶段状态跃迁规则与控制门（Gate）防呆引擎
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-3xl">
            当前案例「{activeScenario.title}」的跨部门流转均受底层代数状态机约束：前置断言未满足时系统级阻断状态跃迁，杜绝未检入库与未齐套开工。
          </p>
        </div>
        <button
          onClick={onNavigateTopology}
          className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>查看拓扑画布映射</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Slice 1: Formal State Machine SVG Chain */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              端到端状态机跃迁链（点击阶段节点查看门禁规则）
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              绿色代表当前沙盒校验通过 · 红色代表前置断言阻断并路由至异常流
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            6 Stages · 6 Gates · Determinstic FSM
          </span>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="min-w-[860px] grid grid-cols-6 gap-3">
            {STAGE_ALGEBRA_SPECS.map((spec, idx) => {
              const check = evaluateGate(spec.id);
              const isSelected = selectedStageId === spec.id;
              return (
                <button
                  key={spec.id}
                  onClick={() => setSelectedStageId(spec.id)}
                  className={`text-left p-4 rounded-lg border transition-all cursor-pointer relative ${
                    isSelected
                      ? 'bg-teal-50/60 border-teal-600 ring-1 ring-teal-600/20'
                      : 'bg-slate-50/70 border-slate-200 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                    <span className="font-mono font-medium">{spec.gateCode}</span>
                    <span
                      className={`font-medium ${
                        check.passed ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {check.passed ? '门禁放行' : '阻断拦截'}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">
                    {spec.index}. {spec.stageName}
                  </div>
                  <div className="text-xs text-slate-600 mt-1 truncate">
                    {spec.gateName}
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>SLA {spec.slaDefaultHours}h</span>
                    {idx < 5 && <ArrowRight className="w-3.5 h-3.5 text-slate-400" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Slice 2: Selected Stage Algebra Spec + Live Gate Sandbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Algebra Specification */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs text-slate-500 font-mono">
                {selectedStage.gateCode} · 默认 SLA {selectedStage.slaDefaultHours} 小时
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mt-1">
                {selectedStage.stageName} — {selectedStage.gateName}
              </h3>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md border ${
                gateCheck.passed
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {gateCheck.passed ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              <span>{gateCheck.passed ? '当前断言通过' : '当前断言阻断'}</span>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="text-xs font-medium text-slate-500 mb-1.5">状态跃迁代数式</div>
              <div className="font-mono text-xs bg-slate-900 text-teal-300 px-3.5 py-2.5 rounded-lg overflow-x-auto">
                {selectedStage.stateSymbol} ⟹ {selectedStage.transitionTarget}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-500 mb-1.5">前置校验表达式（Precondition Guard）</div>
              <div className="font-mono text-xs bg-slate-50 border border-slate-200 text-slate-800 px-3.5 py-2.5 rounded-lg overflow-x-auto">
                {selectedStage.preconditionFormula}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200/80">
                <div className="text-xs font-medium text-slate-700 mb-1">防呆控制逻辑</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {selectedStage.guardDescription}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200/80">
                <div className="text-xs font-medium text-slate-700 mb-1">门禁失败路由与核心指标</div>
                <p className="text-xs text-rose-700 font-mono mb-2">{selectedStage.failureRoute}</p>
                <div className="text-xs text-slate-500">
                  监控指标：{selectedStage.kpiMetrics.join(' · ')}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Interactive Precondition Tester */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
              <SlidersHorizontal className="w-4 h-4 text-teal-700" />
              <h3 className="text-base font-semibold text-slate-900">门禁条件沙盒验证器</h3>
            </div>

            {selectedStageId === 'demand_plan' && (
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-700">当前产线产能负荷率</span>
                  <span className="font-mono font-semibold tabular-nums">{capacityLoad}%</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={110}
                  value={capacityLoad}
                  onChange={(e) => setCapacityLoad(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
                <p className="text-xs text-slate-500">门禁上限阈值：92%（超出即触发插单冻结拦截）</p>
              </div>
            )}

            {selectedStageId === 'procurement_supply' && (
              <div className="space-y-3">
                <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                  <span className="text-sm text-slate-700">供应商已回传 24h 预先发货通知 (ASN)</span>
                  <input
                    type="checkbox"
                    checked={asnSubmitted}
                    onChange={(e) => setAsnSubmitted(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                </label>
              </div>
            )}

            {selectedStageId === 'qc_inbound' && (
              <div className="space-y-3">
                <div>
                  <div className="text-xs font-medium text-slate-600 mb-2">IQC 抽检判定结果</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['PASS', 'FAIL'] as const).map((v) => (
                      <button
                        key={v}
                        onClick={() => setIqcVerdict(v)}
                        className={`py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                          iqcVerdict === v
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {v === 'PASS' ? 'PASS (合格)' : 'FAIL (不合格)'}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                  <span className="text-sm text-slate-700">原厂材质证明 (COA) 已随批归档</span>
                  <input
                    type="checkbox"
                    checked={coaAttached}
                    onChange={(e) => setCoaAttached(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                </label>
              </div>
            )}

            {selectedStageId === 'production_assembly' && (
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-700">BOM 关键件实时齐套率</span>
                  <span className="font-mono font-semibold tabular-nums">{kitRate}%</span>
                </div>
                <input
                  type="range"
                  min={75}
                  max={100}
                  step={5}
                  value={kitRate}
                  onChange={(e) => setKitRate(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
                <p className="text-xs text-slate-500">必须达到 100% 方允许齐套放行门开启工单</p>
              </div>
            )}

            {selectedStageId === 'fulfillment_delivery' && (
              <div className="space-y-3">
                <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                  <span className="text-sm text-slate-700">承运商电子签收单 (POD) 已实时回传</span>
                  <input
                    type="checkbox"
                    checked={podSigned}
                    onChange={(e) => setPodSigned(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                </label>
              </div>
            )}

            {selectedStageId === 'reverse_exception' && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-600 mb-1">退换货处置判定代码</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['REWORK', 'CLAIM', 'UNSET'] as const).map((code) => (
                    <button
                      key={code}
                      onClick={() => setDispositionCode(code)}
                      className={`py-2 px-2 rounded-lg text-xs font-mono border cursor-pointer transition-colors ${
                        dispositionCode === code
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div
            className={`mt-6 p-4 rounded-lg border ${
              gateCheck.passed
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-rose-50/70 border-rose-200'
            }`}
          >
            <div className="text-xs font-semibold text-slate-900 mb-1">
              门禁引擎实时判裁结果
            </div>
            <p className={`text-xs leading-relaxed ${gateCheck.passed ? 'text-emerald-800' : 'text-rose-800'}`}>
              {gateCheck.reason}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

interface CaseLibraryViewProps {
  activeScenarioId: string;
  onSelectScenario: (id: string) => void;
  onNavigateTopology: () => void;
}

export const CaseLibraryView: React.FC<CaseLibraryViewProps> = ({
  activeScenarioId,
  onSelectScenario,
  onNavigateTopology,
}) => {
  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            模块 02 · 六大供应链流程实战案例库
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1 text-balance">
            行业标杆供应链场景模板与瓶颈基线库
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-3xl">
            切换任一实战案例后，全平台泳道拓扑画布、单据 SLA 穿透监控、瓶颈剖析器、离散仿真参数及 AI 诊断上下文将同步切换。
          </p>
        </div>
        <button
          onClick={onNavigateTopology}
          className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Layers className="w-4 h-4" />
          <span>进入当前案例泳道画布</span>
        </button>
      </div>

      {/* Cross-Scenario Benchmark Quadrant Bubble Chart */}
      {(() => {
        const items = SCM_SCENARIOS.map((sc) => ({
          sc,
          m: computeScenarioMetrics(sc),
        }));
        const maxLt = Math.max(...items.map((i) => i.m.totalLeadTime), 50) * 1.12;
        const maxPce = Math.max(...items.map((i) => i.m.pcePercent), 40) * 1.15;
        const maxWip = Math.max(...items.map((i) => i.m.totalWip), 1);
        const avgLt = items.reduce((a, b) => a + b.m.totalLeadTime, 0) / items.length;
        const avgPce = items.reduce((a, b) => a + b.m.pcePercent, 0) / items.length;

        const mapX = (lt: number) => 64 + (lt / maxLt) * 680;
        const mapY = (pce: number) => 210 - (pce / maxPce) * 172;
        const avgX = mapX(avgLt);
        const avgY = mapY(avgPce);

        return (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  六大供应链案例效能象限分布图（周期 vs PCE · 气泡面积 = WIP 积压）
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  点击任意案例气泡可直接载入画布；左上象限代表「短周期高效率标杆」，右下象限代表「长周期低 PCE 重点攻坚区」
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                行业均值：{avgLt.toFixed(1)}h · PCE {avgPce.toFixed(1)}%
              </span>
            </div>

            <svg viewBox="0 0 820 255" className="w-full h-auto select-none">
              {/* Quadrant shading */}
              <rect x={64} y={38} width={Math.max(0, avgX - 64)} height={Math.max(0, avgY - 38)} fill="#F0FDFA" opacity={0.65} />
              <rect x={avgX} y={avgY} width={Math.max(0, 744 - avgX)} height={Math.max(0, 210 - avgY)} fill="#FFF1F2" opacity={0.55} />

              {/* Axes & Grid */}
              <line x1={64} y1={210} x2={744} y2={210} stroke="#CBD5E1" strokeWidth={1} />
              <line x1={64} y1={38} x2={64} y2={210} stroke="#CBD5E1" strokeWidth={1} />
              <line x1={avgX} y1={38} x2={avgX} y2={210} stroke="#94A3B8" strokeWidth={1} strokeDasharray="4 4" />
              <line x1={64} y1={avgY} x2={744} y2={avgY} stroke="#94A3B8" strokeWidth={1} strokeDasharray="4 4" />

              {/* Quadrant labels */}
              <text x={74} y={54} className="text-[10px] font-medium fill-teal-700">
                短周期 · 高 PCE 标杆区
              </text>
              <text x={734} y={200} textAnchor="end" className="text-[10px] font-medium fill-rose-700">
                长周期 · 隐性等待重灾区
              </text>

              {/* Axis ticks & labels */}
              {[0, 0.5, 1].map((r) => (
                <g key={r}>
                  <text x={56} y={210 - r * 172 + 4} textAnchor="end" className="text-[10px] font-mono fill-slate-400">
                    {(maxPce * r).toFixed(0)}%
                  </text>
                  <text x={64 + r * 680} y={226} textAnchor="middle" className="text-[10px] font-mono fill-slate-400">
                    {(maxLt * r).toFixed(0)}h
                  </text>
                </g>
              ))}
              <text x={404} y={244} textAnchor="middle" className="text-[10px] fill-slate-500">
                端到端总周期（小时）
              </text>
              <text
                x={18}
                y={124}
                transform="rotate(-90 18 124)"
                textAnchor="middle"
                className="text-[10px] fill-slate-500"
              >
                流程效率 PCE (%)
              </text>

              {items.map(({ sc, m }) => {
                const cx = mapX(m.totalLeadTime);
                const cy = mapY(m.pcePercent);
                const r = 10 + (m.totalWip / maxWip) * 14;
                const isActive = sc.id === activeScenarioId;

                return (
                  <g
                    key={sc.id}
                    onClick={() => onSelectScenario(sc.id)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={isActive ? '#0F766E' : '#64748B'}
                      fillOpacity={isActive ? 0.28 : 0.16}
                      stroke={isActive ? '#0F766E' : '#475569'}
                      strokeWidth={isActive ? 2.2 : 1.2}
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={3.5}
                      fill={isActive ? '#0F766E' : '#334155'}
                    />
                    <text
                      x={cx}
                      y={cy - r - 6 < 20 ? cy + r + 13 : cy - r - 6}
                      textAnchor={cx > 680 ? 'end' : cx < 140 ? 'start' : 'middle'}
                      className={`text-[10px] ${
                        isActive ? 'font-semibold fill-teal-800' : 'font-medium fill-slate-700'
                      }`}
                    >
                      {sc.title.slice(0, 8)} ({m.totalLeadTime}h / {m.pcePercent}%)
                    </text>
                  </g>
                );
              })}
            </svg>
          </section>
        );
      })()}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {SCM_SCENARIOS.map((sc) => {
          const metrics = computeScenarioMetrics(sc);
          const isActive = sc.id === activeScenarioId;

          return (
            <div
              key={sc.id}
              className={`bg-white rounded-xl border p-6 flex flex-col justify-between transition-all ${
                isActive
                  ? 'border-teal-600 ring-2 ring-teal-600/15'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>{sc.industry} · 日均 {sc.arrivalRatePerDay} 单</span>
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 text-teal-700 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>当前激活</span>
                    </span>
                  ) : (
                    <span className="font-mono text-slate-400">6 阶段</span>
                  )}
                </div>

                <h3 className="text-lg font-semibold text-slate-900">{sc.title}</h3>
                <p className="text-xs text-slate-500 mt-1">{sc.subtitle}</p>

                <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">核心流转痛点</div>
                    <p className="text-xs text-slate-700 leading-relaxed mt-0.5">{sc.painPoint}</p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2">
                    <div className="bg-slate-50 rounded-lg p-2.5">
                      <div className="text-[11px] text-slate-500">端到端周期</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        {metrics.totalLeadTime}h
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2.5">
                      <div className="text-[11px] text-slate-500">流程效率 PCE</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-teal-700 mt-0.5">
                        {metrics.pcePercent}%
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2.5">
                      <div className="text-[11px] text-slate-500">WIP 积压</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-amber-700 mt-0.5">
                        {metrics.totalWip} 单
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 pt-1">
                    主瓶颈：<span className="font-medium text-rose-700">{metrics.bottleneckNode.name}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 font-mono truncate">{sc.targetKpi}</span>
                <button
                  onClick={() => onSelectScenario(sc.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-teal-50 text-teal-800 border border-teal-200'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  <Play className="w-3 h-3" />
                  <span>{isActive ? '已载入画布' : '载入此案例'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
