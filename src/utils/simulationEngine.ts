import { ScmScenario, SimulationParams, SimulationResult } from '../types/scm';

export function computeScenarioMetrics(scenario: ScmScenario) {
  const totalVa = scenario.nodes.reduce((acc, n) => acc + n.vaHours, 0);
  const totalWait = scenario.nodes.reduce((acc, n) => acc + n.nvaWaitHours, 0);
  const totalLeadTime = Number((totalVa + totalWait).toFixed(1));
  const pcePercent = totalLeadTime > 0 ? Number(((totalVa / totalLeadTime) * 100).toFixed(1)) : 0;
  const totalWip = scenario.nodes.reduce((acc, n) => acc + n.wipCount, 0);
  const bottleneckNode =
    scenario.nodes.find((n) => n.isBottleneck) ??
    [...scenario.nodes].sort((a, b) => b.nvaWaitHours - a.nvaWaitHours)[0];

  return {
    totalVa: Number(totalVa.toFixed(1)),
    totalWait: Number(totalWait.toFixed(1)),
    totalLeadTime,
    pcePercent,
    totalWip,
    bottleneckNode,
  };
}

/**
 * Discrete Event & M/M/c Queueing Approximation Engine
 * Simulates QC/bottleneck capacity expansion, parallel approval, batch size effects, and demand surge.
 */
export function runDiscreteSimulation(
  scenario: ScmScenario,
  params: SimulationParams
): SimulationResult {
  const baseMetrics = computeScenarioMetrics(scenario);
  const demandFactor = 1 + params.demandSurgePercent / 100;

  let simTotalVa = 0;
  let simTotalWait = 0;
  let simTotalWip = 0;

  const nodeComparisons = scenario.nodes.map((node) => {
    // Baseline utilization rho = arrivalRate / capacity
    const effectiveArrival = scenario.arrivalRatePerDay * demandFactor * (params.peakReplayActive ? 1.25 : 1.0);
    let effectiveCapacity = node.dailyCapacity;

    // Extra QC / bottleneck stations relieve the bottleneck & QC stage
    if (node.stage === 'qc_inbound' || node.isBottleneck) {
      const stationMultiplier = 0.7 + params.qcStations * 0.3;
      effectiveCapacity = node.dailyCapacity * stationMultiplier;
    }

    // Batch size multiplier affects setup/wait non-linearly (larger batches increase queue wait at bottleneck)
    const batchWaitFactor =
      params.batchSizeMultiplier >= 1
        ? 1 + (params.batchSizeMultiplier - 1) * 0.72
        : 0.72 + params.batchSizeMultiplier * 0.28;

    // Parallel approval cuts handoff wait on parallelizable nodes by ~42%
    const parallelFactor = params.parallelApproval && node.parallelizable ? 0.58 : 1.0;

    const utilization = Math.min(0.98, Number((effectiveArrival / Math.max(1, effectiveCapacity)).toFixed(2)));
    const baseUtil = Math.min(0.96, scenario.arrivalRatePerDay / Math.max(1, node.dailyCapacity));

    // Queueing scaling ratio: (rho / (1 - rho)) normalized to baseline
    const baseQueueIntensity = baseUtil / Math.max(0.06, 1 - baseUtil);
    const simQueueIntensity = utilization / Math.max(0.06, 1 - utilization);
    const queueScale = Math.max(0.22, Math.min(2.4, simQueueIntensity / Math.max(0.1, baseQueueIntensity)));

    const simulatedWait = Number(
      Math.max(0.2, node.nvaWaitHours * queueScale * batchWaitFactor * parallelFactor).toFixed(1)
    );
    const simulatedWip = Math.max(
      1,
      Math.round(node.wipCount * queueScale * batchWaitFactor * parallelFactor)
    );

    simTotalVa += node.vaHours;
    simTotalWait += simulatedWait;
    simTotalWip += simulatedWip;

    return {
      nodeId: node.id,
      name: node.name,
      stageLabel: node.stageLabel,
      baselineWait: node.nvaWaitHours,
      simulatedWait,
      baselineWip: node.wipCount,
      simulatedWip,
      utilization: Math.round(utilization * 100),
    };
  });

  // If parallel approval enabled, critical path VA overlap also saves ~12% wall-clock lead time
  const parallelOverlapSave = params.parallelApproval ? 0.92 : 1.0;
  const simulatedLeadTimeHours = Number(((simTotalVa + simTotalWait) * parallelOverlapSave).toFixed(1));
  const simulatedPcePercent =
    simulatedLeadTimeHours > 0
      ? Number(((simTotalVa / simulatedLeadTimeHours) * 100).toFixed(1))
      : 0;

  const slaMetCount = nodeComparisons.filter((n, idx) => {
    const sla = scenario.nodes[idx].slaHours;
    return n.simulatedWait + scenario.nodes[idx].vaHours <= sla * 1.05;
  }).length;
  const slaComplianceRate = Number(((slaMetCount / scenario.nodes.length) * 100).toFixed(1));

  // Generate 12-interval peak-period replay timeline
  const hours = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00', '00:00', '02:00', '04:00', '06:00'];
  const peakCurve = [0.65, 0.85, 1.15, 1.45, 1.62, 1.50, 1.32, 1.10, 0.88, 0.72, 0.62, 0.58];

  const hourlyReplay = hours.map((hour, i) => {
    const wave = params.peakReplayActive ? peakCurve[i] * 1.2 : peakCurve[i];
    const baselineQueue = Math.round((baseMetrics.totalWip / scenario.nodes.length) * wave * 1.8);
    const simulatedQueue = Math.round((simTotalWip / scenario.nodes.length) * wave * 1.8);
    const throughput = Math.round(
      (scenario.arrivalRatePerDay / 12) * (1 + params.qcStations * 0.12) * (params.parallelApproval ? 1.18 : 1.0)
    );
    return {
      hour,
      baselineQueue,
      simulatedQueue,
      throughput,
    };
  });

  return {
    baselineLeadTimeHours: baseMetrics.totalLeadTime,
    simulatedLeadTimeHours,
    baselinePcePercent: baseMetrics.pcePercent,
    simulatedPcePercent,
    baselineAvgQueueWip: baseMetrics.totalWip,
    simulatedAvgQueueWip: simTotalWip,
    slaComplianceRate,
    nodeComparisons,
    hourlyReplay,
  };
}

export function generatePythonScript(scenario: ScmScenario): string {
  const bottleneck = computeScenarioMetrics(scenario).bottleneckNode;
  const embeddedNodes = scenario.nodes.map((n) => ({
    code: n.code,
    name: n.name,
    va_hours: n.vaHours,
    wait_hours: n.nvaWaitHours,
    wip: n.wipCount,
  }));
  const embeddedEvents = scenario.eventLogs.map((e) => ({
    case_id: e.caseId,
    activity: e.activity,
    role: e.role,
    duration_min: e.durationMin,
    wait_min: e.waitMin,
    gate_status: e.gateStatus,
  }));

  return `"""
FlowTrace SCM — Event Log Process Mining & Erlang-C Queue Sensitivity
Scenario   : ${scenario.title} (${scenario.industry})
Bottleneck : ${bottleneck.code} - ${bottleneck.name} (Capacity: ${bottleneck.dailyCapacity}/day)
Standalone : Runs directly with Python 3.10+ (optional matplotlib for PNG charts)
"""

import json
import math
import sys
from collections import defaultdict

# Embedded Event Log & Node Dataset (can be replaced with external CSV/ERP feed)
NODES_DATA = ${JSON.stringify(embeddedNodes, null, 4)}

EVENT_LOGS = ${JSON.stringify(embeddedEvents, null, 4)}

ARRIVAL_RATE_PER_DAY = ${scenario.arrivalRatePerDay}.0
BASE_SERVICE_PER_SERVER = ${Number((bottleneck.dailyCapacity * 0.65).toFixed(2))}


# 1. Event Log Path Reconstruction & VA / NVA Breakdown
def analyze_event_log(events):
    grouped = defaultdict(lambda: {"cases": set(), "va_min": 0.0, "wait_min": 0.0, "holds": 0})
    for ev in events:
        g = grouped[ev["activity"]]
        g["cases"].add(ev["case_id"])
        g["va_min"] += ev["duration_min"]
        g["wait_min"] += ev["wait_min"]
        if ev["gate_status"] != "PASS":
            g["holds"] += 1

    summary = []
    for activity, stats in grouped.items():
        n = max(1, len(stats["cases"]))
        avg_va_h = round(stats["va_min"] / 60.0 / n, 2)
        avg_wait_h = round(stats["wait_min"] / 60.0 / n, 2)
        total_h = round(avg_va_h + avg_wait_h, 2)
        pce = round((avg_va_h / total_h) * 100.0, 1) if total_h > 0 else 0.0
        summary.append({
            "activity": activity,
            "cases": n,
            "avg_va_h": avg_va_h,
            "avg_wait_h": avg_wait_h,
            "total_h": total_h,
            "pce_pct": pce,
            "holds": stats["holds"],
        })
    return sorted(summary, key=lambda x: x["avg_wait_h"], reverse=True)


# 2. Exact Erlang-C M/M/c Queueing Wait Calculation
def erlang_c_wait(arrival_rate: float, service_rate: float, servers: int) -> dict:
    rho = arrival_rate / (servers * service_rate)
    if rho >= 1.0:
        return {
            "servers": servers,
            "utilization_pct": round(rho * 100.0, 1),
            "wq_hours": None,
            "status": "OVERLOAD",
        }
    a = arrival_rate / service_rate
    sum_terms = sum((a ** k) / math.factorial(k) for k in range(servers))
    last_term = ((a ** servers) / math.factorial(servers)) * (1.0 / (1.0 - rho))
    p_wait = last_term / (sum_terms + last_term)
    wq_days = p_wait / (servers * service_rate - arrival_rate)
    return {
        "servers": servers,
        "utilization_pct": round(rho * 100.0, 1),
        "wq_hours": round(wq_days * 24.0, 2),
        "p_wait_pct": round(p_wait * 100.0, 1),
        "status": "STABLE",
    }


# 3. Chart Rendering with English Titles, Legends & Axis Labels (for external run)
def plot_charts(nodes, sensitivity):
    try:
        import matplotlib.pyplot as plt
    except ImportError:
        return False

    fig, axes = plt.subplots(1, 2, figsize=(12, 4.6))

    # Chart 1: Node VA vs Queue Wait Time
    codes = [n["code"] for n in nodes]
    va_vals = [n["va_hours"] for n in nodes]
    wait_vals = [n["wait_hours"] for n in nodes]
    axes[0].bar(codes, va_vals, label="VA Processing (h)", color="#0F766E")
    axes[0].bar(codes, wait_vals, bottom=va_vals, label="Queue Wait (h)", color="#F59E0B")
    axes[0].set_title("Event Log VA vs Queue Wait Breakdown")
    axes[0].set_xlabel("Process Node Code")
    axes[0].set_ylabel("Cycle Time (Hours)")
    axes[0].legend(loc="upper right")
    axes[0].grid(axis="y", linestyle="--", alpha=0.4)

    # Chart 2: Erlang-C Queue Wait Sensitivity Curve
    stable = [s for s in sensitivity if s["wq_hours"] is not None]
    c_vals = [s["servers"] for s in stable]
    wq_vals = [s["wq_hours"] for s in stable]
    util_vals = [s["utilization_pct"] for s in stable]

    ax2_right = axes[1].twinx()
    l1 = axes[1].plot(c_vals, wq_vals, marker="o", color="#0F766E", linewidth=2, label="Queue Wait Wq (h)")
    l2 = ax2_right.plot(c_vals, util_vals, marker="s", linestyle="--", color="#E11D48", label="Utilization (%)")
    axes[1].set_title("Erlang-C Queue Wait Sensitivity Curve")
    axes[1].set_xlabel("Number of Servers (c)")
    axes[1].set_ylabel("Expected Queue Wait Wq (Hours)")
    ax2_right.set_ylabel("Server Utilization (%)")
    lines = l1 + l2
    labels = [line.get_label() for line in lines]
    axes[1].legend(lines, labels, loc="upper right")
    axes[1].grid(True, linestyle="--", alpha=0.4)

    plt.tight_layout()
    plt.savefig("flowtrace_analysis.png", dpi=150)
    plt.show()
    return True


if __name__ == "__main__":
    event_summary = analyze_event_log(EVENT_LOGS)
    sensitivity = [erlang_c_wait(ARRIVAL_RATE_PER_DAY, BASE_SERVICE_PER_SERVER, c) for c in range(1, 7)]

    print(f"[FlowTrace SCM] Bottleneck Node: ${bottleneck.code} (${bottleneck.name})")
    print(f"Arrival Rate: {ARRIVAL_RATE_PER_DAY}/day | Service Rate/Server: {BASE_SERVICE_PER_SERVER}/day")
    print("\\n--- Event Log Activity Summary ---")
    for row in event_summary:
        print(
            f"  {row['activity']} | Cases={row['cases']} | VA={row['avg_va_h']}h | "
            f"Wait={row['avg_wait_h']}h | PCE={row['pce_pct']}%"
        )

    print("\\n--- Erlang-C Sensitivity Analysis (c = 1..6) ---")
    for s in sensitivity:
        wq_str = f"{s['wq_hours']}h" if s["wq_hours"] is not None else "INF (Overload)"
        print(f"  c={s['servers']} | Util={s['utilization_pct']}% | Wq={wq_str} | Status={s['status']}")

    if "--json" in sys.argv:
        payload = {
            "nodes": NODES_DATA,
            "event_summary": event_summary,
            "sensitivity": sensitivity,
        }
        print("__FLOWTRACE_JSON__:" + json.dumps(payload, ensure_ascii=False))
    else:
        plot_charts(NODES_DATA, sensitivity)
`;
}

export interface LocalMiningResult {
  stdout: string;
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
}

function factorial(n: number): number {
  let acc = 1;
  for (let i = 2; i <= n; i += 1) acc *= i;
  return acc;
}

export function executeProcessMiningLocally(scenario: ScmScenario): LocalMiningResult {
  const bottleneck = computeScenarioMetrics(scenario).bottleneckNode;
  const arrivalRate = scenario.arrivalRatePerDay;
  const servicePerServer = Number((bottleneck.dailyCapacity * 0.65).toFixed(2));

  const nodes = scenario.nodes.map((n) => ({
    code: n.code,
    name: n.name,
    va_hours: n.vaHours,
    wait_hours: n.nvaWaitHours,
    wip: n.wipCount,
  }));

  const grouped = new Map<
    string,
    { cases: Set<string>; vaMin: number; waitMin: number; holds: number }
  >();
  for (const ev of scenario.eventLogs) {
    const existing = grouped.get(ev.activity) ?? {
      cases: new Set<string>(),
      vaMin: 0,
      waitMin: 0,
      holds: 0,
    };
    existing.cases.add(ev.caseId);
    existing.vaMin += ev.durationMin;
    existing.waitMin += ev.waitMin;
    if (ev.gateStatus !== 'PASS') existing.holds += 1;
    grouped.set(ev.activity, existing);
  }

  const event_summary = Array.from(grouped.entries())
    .map(([activity, stats]) => {
      const n = Math.max(1, stats.cases.size);
      const avg_va_h = Number((stats.vaMin / 60 / n).toFixed(2));
      const avg_wait_h = Number((stats.waitMin / 60 / n).toFixed(2));
      const total_h = Number((avg_va_h + avg_wait_h).toFixed(2));
      const pce_pct = total_h > 0 ? Number(((avg_va_h / total_h) * 100).toFixed(1)) : 0;
      return {
        activity,
        cases: n,
        avg_va_h,
        avg_wait_h,
        total_h,
        pce_pct,
        holds: stats.holds,
      };
    })
    .sort((a, b) => b.avg_wait_h - a.avg_wait_h);

  const sensitivity = [1, 2, 3, 4, 5, 6].map((servers) => {
    const rho = arrivalRate / (servers * servicePerServer);
    if (rho >= 1) {
      return {
        servers,
        utilization_pct: Number((rho * 100).toFixed(1)),
        wq_hours: null,
        status: 'OVERLOAD',
      };
    }
    const a = arrivalRate / servicePerServer;
    let sumTerms = 0;
    for (let k = 0; k < servers; k += 1) {
      sumTerms += Math.pow(a, k) / factorial(k);
    }
    const lastTerm = (Math.pow(a, servers) / factorial(servers)) * (1 / (1 - rho));
    const pWait = lastTerm / (sumTerms + lastTerm);
    const wqDays = pWait / (servers * servicePerServer - arrivalRate);
    return {
      servers,
      utilization_pct: Number((rho * 100).toFixed(1)),
      wq_hours: Number((wqDays * 24).toFixed(2)),
      p_wait_pct: Number((pWait * 100).toFixed(1)),
      status: 'STABLE',
    };
  });

  const lines: string[] = [
    `[FlowTrace SCM] Bottleneck Node: ${bottleneck.code} (${bottleneck.name})`,
    `Arrival Rate: ${arrivalRate}.0/day | Service Rate/Server: ${servicePerServer}/day`,
    '',
    '--- Event Log Activity Summary ---',
    ...event_summary.map(
      (r) =>
        `  ${r.activity} | Cases=${r.cases} | VA=${r.avg_va_h}h | Wait=${r.avg_wait_h}h | PCE=${r.pce_pct}%`
    ),
    '',
    '--- Erlang-C Sensitivity Analysis (c = 1..6) ---',
    ...sensitivity.map(
      (s) =>
        `  c=${s.servers} | Util=${s.utilization_pct}% | Wq=${
          s.wq_hours !== null ? `${s.wq_hours}h` : 'INF (Overload)'
        } | Status=${s.status}`
    ),
  ];

  return {
    stdout: lines.join('\n'),
    nodes,
    event_summary,
    sensitivity,
  };
}


