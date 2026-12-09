export type StageId =
  | 'demand_plan'
  | 'procurement_supply'
  | 'qc_inbound'
  | 'production_assembly'
  | 'fulfillment_delivery'
  | 'reverse_exception';

export type SwimlaneRole =
  | '计划与调度部'
  | '采购与关务部'
  | '质量管理部 (IQC/QA)'
  | '制造与装配车间'
  | '仓储与干线物流'
  | '售后与财务风控';

export interface ProcessNode {
  id: string;
  code: string;
  name: string;
  stage: StageId;
  stageLabel: string;
  role: SwimlaneRole;
  laneIndex: number; // 0..5
  colIndex: number; // serial layout column
  parallelColIndex: number; // parallel layout column
  parallelLaneIndex?: number;
  vaHours: number; // Value-added processing hours
  nvaWaitHours: number; // Non-value-added queue/handoff waiting hours
  slaHours: number;
  wipCount: number;
  dailyCapacity: number;
  gateName: string;
  gatePrecondition: string;
  gateRuleCode: string;
  isBottleneck?: boolean;
  parallelizable?: boolean;
  nextIds: string[];
  parallelNextIds?: string[];
}

export interface OrderTraceStep {
  nodeId: string;
  nodeName: string;
  stageLabel: string;
  status: 'completed' | 'active' | 'pending' | 'blocked';
  enteredAt: string;
  exitedAt?: string;
  vaHours: number;
  waitHours: number;
  slaHours: number;
  gateResult: 'PASS' | 'WAITING' | 'BLOCKED';
  operator: string;
}

export interface TrackedOrder {
  id: string;
  batchNo: string;
  materialName: string;
  customerOrLine: string;
  priority: '加急' | '标准' | '长周期';
  currentNodeId: string;
  currentNodeName: string;
  elapsedAtNodeHours: number;
  nodeSlaHours: number;
  totalElapsedHours: number;
  targetTotalSlaHours: number;
  downstreamImpactHours: number;
  downstreamWarning: string;
  steps: OrderTraceStep[];
}

export interface AuditEntry {
  timestamp: string;
  actor: string;
  action: string;
  note: string;
}

export interface ExceptionTicket {
  id: string;
  orderId: string;
  type: 'SLA 超期预警' | '来料质检不合格' | '缺料齐套阻断' | '关务查验滞留' | '冷链温控偏移';
  severity: '严重' | '高危' | '中度';
  status: '待响应' | '协同处置中' | '已闭环';
  nodeId: string;
  nodeName: string;
  ownerDept: string;
  assignee: string;
  delayHours: number;
  escalationLevel: 'L1 班组' | 'L2 部门主管' | 'L3 供应链总监';
  bypassPlan: string;
  createdAt: string;
  auditLogs: AuditEntry[];
}

export interface EventLogRecord {
  caseId: string;
  activity: string;
  role: string;
  startTime: string;
  endTime: string;
  durationMin: number;
  waitMin: number;
  gateStatus: 'PASS' | 'REWORK' | 'HOLD';
}

export interface ScmScenario {
  id: string;
  title: string;
  industry: string;
  subtitle: string;
  painPoint: string;
  targetKpi: string;
  arrivalRatePerDay: number;
  parallelGainPercent: number;
  nodes: ProcessNode[];
  orders: TrackedOrder[];
  tickets: ExceptionTicket[];
  eventLogs: EventLogRecord[];
}

export interface SimulationParams {
  qcStations: number; // 1..6
  parallelApproval: boolean;
  batchSizeMultiplier: number; // 0.5 .. 2.0
  demandSurgePercent: number; // -20 .. +80
  peakReplayActive: boolean;
}

export interface SimulationResult {
  baselineLeadTimeHours: number;
  simulatedLeadTimeHours: number;
  baselinePcePercent: number;
  simulatedPcePercent: number;
  baselineAvgQueueWip: number;
  simulatedAvgQueueWip: number;
  slaComplianceRate: number;
  nodeComparisons: {
    nodeId: string;
    name: string;
    stageLabel: string;
    baselineWait: number;
    simulatedWait: number;
    baselineWip: number;
    simulatedWip: number;
    utilization: number;
  }[];
  hourlyReplay: {
    hour: string;
    baselineQueue: number;
    simulatedQueue: number;
    throughput: number;
  }[];
}

export interface AiDiagnosisResult {
  executiveSummary: string;
  hiddenWaitBlackholes: {
    nodeName: string;
    rootCause: string;
    reclaimableHours: number;
  }[];
  redundantGates: {
    gateName: string;
    issue: string;
    optimization: string;
  }[];
  cascadeRisks: {
    trigger: string;
    propagationPath: string;
    impact: string;
  }[];
  refactoringActions: {
    title: string;
    priority: string;
    expectedGain: string;
    detail: string;
  }[];
}

export type ModuleId =
  | 'algebra'
  | 'cases'
  | 'topology'
  | 'tracking'
  | 'bottleneck'
  | 'exceptions'
  | 'simulation'
  | 'python'
  | 'ai'
  | 'export'
  | 'knowledge';

export type GeoRiskLayer = 'all' | 'geopolitical' | 'weather';

export interface GeoRiskPoint {
  id: string;
  scenarioId: string;
  linkedNodeId: string;
  hubName: string;
  tier: 'Tier-1 核心直供' | 'Tier-2 关键子件' | 'Tier-3 原材料' | '枢纽港口/口岸';
  region: string;
  /** Normalized map coordinates: x in [0..960], y in [0..320] */
  mapX: number;
  mapY: number;
  riskScore: number; // 0..100
  weatherRiskScore: number; // 0..100
  weatherCondition: string;
  weatherDelayHours: number;
  disruptionType: '气象延误' | '港口拥堵' | '地缘关务' | '正常通畅';
  isPhysicalDisruptionPoint: boolean;
  mitigationHint: string;
  nextHubId?: string;
}

