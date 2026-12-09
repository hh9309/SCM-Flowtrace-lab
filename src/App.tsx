import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Briefcase,
  Cpu,
  Download,
  GitBranch,
  Menu,
  Network,
  Sliders,
  Terminal,
  X,
} from 'lucide-react';
import { SCM_SCENARIOS } from './data/scmData';
import { ExceptionTicket, ModuleId, TrackedOrder } from './types/scm';
import { AlgebraEngineView, CaseLibraryView } from './components/ModuleAlgebraCases';
import { OrderTrackingView, TopologyCanvasView } from './components/ModuleTopologyTracking';
import {
  BottleneckProfilerView,
  ExceptionsCenterView,
} from './components/ModuleBottleneckExceptions';
import { PythonMinerView, SimulationSandboxView } from './components/ModuleSimulationPython';
import {
  AiAssistantView,
  ExportCenterView,
  KnowledgeGuideView,
} from './components/ModuleAiExportKnowledge';

interface NavGroup {
  groupTitle: string;
  items: {
    id: ModuleId;
    index: string;
    label: string;
    icon: typeof Network;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupTitle: '一、流程建模与案例库',
    items: [
      { id: 'algebra', index: '01', label: '流程代数与门禁', icon: GitBranch },
      { id: 'cases', index: '02', label: '六大行业实战案例', icon: Briefcase },
      { id: 'topology', index: '03', label: '泳道拓扑画布', icon: Network },
    ],
  },
  {
    groupTitle: '二、流转追踪与瓶颈剖析',
    items: [
      { id: 'tracking', index: '04', label: '单据穿透与 SLA', icon: Activity },
      { id: 'bottleneck', index: '05', label: 'VA/NVA 瓶颈剖析', icon: Sliders },
      { id: 'exceptions', index: '06', label: '异常工单与升级', icon: AlertTriangle },
    ],
  },
  {
    groupTitle: '三、离散仿真与流程挖掘',
    items: [
      { id: 'simulation', index: '07', label: 'What-If 仿真沙盘', icon: Cpu },
      { id: 'python', index: '08', label: 'Python 流程挖掘', icon: Terminal },
    ],
  },
  {
    groupTitle: '四、智能诊断与知识沉淀',
    items: [
      { id: 'ai', index: '09', label: 'AI 瓶颈重构助手', icon: Bot },
      { id: 'export', index: '10', label: '台账与白皮书导出', icon: Download },
      { id: 'knowledge', index: '11', label: '流程治理知识导引', icon: BookOpen },
    ],
  },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('topology');
  const [activeScenarioId, setActiveScenarioId] = useState<string>(SCM_SCENARIOS[0].id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Per-scenario mutable tickets map so escalations/new tickets persist across switches
  const [ticketsByScenario, setTicketsByScenario] = useState<Record<string, ExceptionTicket[]>>(
    () =>
      Object.fromEntries(SCM_SCENARIOS.map((sc) => [sc.id, [...sc.tickets]]))
  );

  const activeScenario = useMemo(
    () => SCM_SCENARIOS.find((s) => s.id === activeScenarioId) ?? SCM_SCENARIOS[0],
    [activeScenarioId]
  );

  const activeTickets = ticketsByScenario[activeScenario.id] ?? activeScenario.tickets;

  const activeModuleMeta = useMemo(() => {
    for (const g of NAV_GROUPS) {
      const found = g.items.find((i) => i.id === activeModule);
      if (found) return { group: g.groupTitle, ...found };
    }
    return { group: '一、流程建模与案例库', id: 'topology' as ModuleId, index: '03', label: '泳道拓扑画布' };
  }, [activeModule]);

  const handleUpdateTicket = (
    ticketId: string,
    updater: (t: ExceptionTicket) => ExceptionTicket
  ) => {
    setTicketsByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((t) =>
        t.id === ticketId ? updater(t) : t
      ),
    }));
  };

  const handleAddTicket = (ticket: ExceptionTicket) => {
    setTicketsByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: [ticket, ...(prev[activeScenario.id] ?? [])],
    }));
  };

  const handleCreateExceptionForOrder = (order: TrackedOrder) => {
    const newTicket: ExceptionTicket = {
      id: `EXC-${Math.floor(1000 + Math.random() * 9000)}`,
      orderId: order.id,
      type: 'SLA 超期预警',
      severity: '严重',
      status: '待响应',
      nodeId: order.currentNodeId,
      nodeName: order.currentNodeName,
      ownerDept: '跨部门协同调度组',
      assignee: '系统自动指派',
      delayHours: Number(Math.max(1.5, order.elapsedAtNodeHours - order.nodeSlaHours).toFixed(1)),
      escalationLevel: 'L2 部门主管',
      bypassPlan: order.downstreamWarning,
      createdAt: '刚刚',
      auditLogs: [
        {
          timestamp: '刚刚',
          actor: '单据穿透监控台',
          action: '一键发起异常升级',
          note: `针对单据 ${order.id}（批次 ${order.batchNo}）卡滞触发异常协同闭环。`,
        },
      ],
    };
    handleAddTicket(newTicket);
    setActiveModule('exceptions');
  };

  const handleSelectModule = (id: ModuleId) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/30 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Zone */}
        <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <button
            onClick={() => handleSelectModule('topology')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap cursor-pointer"
          >
            FlowTrace SCM
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
            aria-label="关闭导航菜单"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.groupTitle}>
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
                {group.groupTitle}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.id;
                  const openTicketCount =
                    item.id === 'exceptions'
                      ? activeTickets.filter((t) => t.status !== '已闭环').length
                      : 0;

                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectModule(item.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-teal-50 text-teal-800'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-teal-700' : 'text-slate-400'
                          }`}
                        />
                        <span className="font-mono text-[11px] text-slate-400">
                          {item.index}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {openTicketCount > 0 && (
                        <span className="font-mono text-[11px] text-rose-700 font-semibold tabular-nums">
                          {openTicketCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Scenario Quick Switcher Footer in Sidebar */}
        <div className="p-3.5 border-t border-slate-200 bg-slate-50/70">
          <label className="block text-[11px] text-slate-500 mb-1.5">
            当前激活供应链案例
          </label>
          <select
            value={activeScenarioId}
            onChange={(e) => setActiveScenarioId(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-600"
          >
            {SCM_SCENARIOS.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.title}
              </option>
            ))}
          </select>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left — Scenario Context — 1 Primary Action Right */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
              aria-label="打开导航菜单"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="hidden sm:inline">{activeScenario.title}</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="text-slate-900 font-medium truncate">
                {activeModuleMeta.index}. {activeModuleMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">
              {activeScenario.industry} · {activeScenario.targetKpi}
            </span>
            <button
              onClick={() => setActiveModule('export')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>导出诊断报告</span>
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-8 py-8">
          {activeModule === 'algebra' && (
            <AlgebraEngineView
              activeScenario={activeScenario}
              onNavigateTopology={() => setActiveModule('topology')}
            />
          )}
          {activeModule === 'cases' && (
            <CaseLibraryView
              activeScenarioId={activeScenarioId}
              onSelectScenario={(id) => setActiveScenarioId(id)}
              onNavigateTopology={() => setActiveModule('topology')}
            />
          )}
          {activeModule === 'topology' && (
            <TopologyCanvasView
              scenario={activeScenario}
              onNavigateBottleneck={() => setActiveModule('bottleneck')}
            />
          )}
          {activeModule === 'tracking' && (
            <OrderTrackingView
              scenario={activeScenario}
              onCreateExceptionForOrder={handleCreateExceptionForOrder}
            />
          )}
          {activeModule === 'bottleneck' && (
            <BottleneckProfilerView
              scenario={activeScenario}
              onNavigateSimulation={() => setActiveModule('simulation')}
            />
          )}
          {activeModule === 'exceptions' && (
            <ExceptionsCenterView
              scenario={activeScenario}
              tickets={activeTickets}
              onUpdateTicket={handleUpdateTicket}
              onAddTicket={handleAddTicket}
            />
          )}
          {activeModule === 'simulation' && (
            <SimulationSandboxView scenario={activeScenario} />
          )}
          {activeModule === 'python' && <PythonMinerView scenario={activeScenario} />}
          {activeModule === 'ai' && (
            <AiAssistantView scenario={activeScenario} tickets={activeTickets} />
          )}
          {activeModule === 'export' && (
            <ExportCenterView scenario={activeScenario} tickets={activeTickets} />
          )}
          {activeModule === 'knowledge' && <KnowledgeGuideView />}
        </main>
      </div>
    </div>
  );
}
