import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudRainWind,
  GitCompare,
  Globe2,
  Lock,
  Move,
  RotateCcw,
  Search,
  ShieldCheck,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SWIMLANE_ROLES } from '../data/scmData';
import { GEO_RISK_BY_SCENARIO, WORLD_CONTINENT_PATHS } from '../data/geoRiskData';
import { GeoRiskLayer, GeoRiskPoint, ProcessNode, ScmScenario, TrackedOrder } from '../types/scm';

interface TopologyCanvasViewProps {
  scenario: ScmScenario;
  onNavigateBottleneck: () => void;
}

interface NodeOffset {
  dx: number;
  dy: number;
}

export const TopologyCanvasView: React.FC<TopologyCanvasViewProps> = ({
  scenario,
  onNavigateBottleneck,
}) => {
  const [topologyMode, setTopologyMode] = useState<'serial' | 'parallel' | 'diff'>('serial');
  const [selectedNode, setSelectedNode] = useState<ProcessNode>(scenario.nodes[0]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Geo-Risk & Weather Heatmap Overlay State
  const [showGeoOverlay, setShowGeoOverlay] = useState<boolean>(true);
  const [geoLayer, setGeoLayer] = useState<GeoRiskLayer>('all');
  const [selectedGeoHub, setSelectedGeoHub] = useState<GeoRiskPoint | null>(null);

  // Drag-and-Drop Spring Physics & Immersive Canvas Scroll State
  const [nodeOffsets, setNodeOffsets] = useState<Record<string, NodeOffset>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragStartRef = useRef<{
    nodeId: string;
    pointerX: number;
    pointerY: number;
    origDx: number;
    origDy: number;
    moved: boolean;
  } | null>(null);

  const [canvasZoom, setCanvasZoom] = useState<number>(1);
  const [scrollProgress, setScrollProgress] = useState<{
    left: number;
    width: number;
    canScroll: boolean;
  }>({
    left: 0,
    width: 100,
    canScroll: false,
  });
  const [isPanning, setIsPanning] = useState(false);
  const [isScrubbingRail, setIsScrubbingRail] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const railDragRef = useRef<{
    active: boolean;
    mode: 'thumb' | 'track';
    startClientX: number;
    startScrollLeft: number;
    thumbWidthPct: number;
  } | null>(null);
  const bgPanRef = useRef<{
    active: boolean;
    startClientX: number;
    startScrollLeft: number;
  } | null>(null);

  const geoPoints = useMemo(
    () => GEO_RISK_BY_SCENARIO[scenario.id] ?? [],
    [scenario.id]
  );

  useEffect(() => {
    setSelectedNode(scenario.nodes[0]);
    setNodeOffsets({});
    setSelectedGeoHub(geoPoints.find((g) => g.isPhysicalDisruptionPoint) ?? geoPoints[0] ?? null);
  }, [scenario, geoPoints]);

  const isParallel = topologyMode === 'parallel';

  // Calculate total lead time under serial vs parallel
  const serialHours = Number(
    scenario.nodes.reduce((sum, n) => sum + n.vaHours + n.nvaWaitHours, 0).toFixed(1)
  );
  const parallelHours = Number((serialHours * (1 - scenario.parallelGainPercent / 100)).toFixed(1));
  const savedHours = Number((serialHours - parallelHours).toFixed(1));

  // SVG Coordinate layout constants
  const laneHeight = 82;
  const colWidth = 186;
  const leftMargin = 152;
  const topMargin = 26;
  const svgWidth = leftMargin + (isParallel ? 5 : 6) * colWidth + 48;
  const svgHeight = topMargin + SWIMLANE_ROLES.length * laneHeight + 20;

  const getBaseCoords = (node: ProcessNode, parallelMode: boolean) => {
    const col = parallelMode ? node.parallelColIndex : node.colIndex;
    const x = leftMargin + col * colWidth + 14;
    const y = topMargin + node.laneIndex * laneHeight + 14;
    return { x, y, w: 156, h: 54 };
  };

  const getLiveCoords = (node: ProcessNode, parallelMode: boolean) => {
    const base = getBaseCoords(node, parallelMode);
    const offset = nodeOffsets[node.id] ?? { dx: 0, dy: 0 };
    return {
      ...base,
      x: base.x + offset.dx,
      y: base.y + offset.dy,
      dx: offset.dx,
      dy: offset.dy,
    };
  };

  // Linked geo points per node
  const geoByNodeId = useMemo(() => {
    const map: Record<string, GeoRiskPoint[]> = {};
    for (const g of geoPoints) {
      if (!map[g.linkedNodeId]) map[g.linkedNodeId] = [];
      map[g.linkedNodeId].push(g);
    }
    return map;
  }, [geoPoints]);

  const getEffectiveRiskScore = (point: GeoRiskPoint) => {
    if (geoLayer === 'weather') return point.weatherRiskScore;
    if (geoLayer === 'geopolitical') return point.riskScore;
    return Math.round(point.riskScore * 0.52 + point.weatherRiskScore * 0.48);
  };

  // Pointer-based Spring Dragging on SVG Canvas
  const handleNodePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    node: ProcessNode
  ) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const current = nodeOffsets[node.id] ?? { dx: 0, dy: 0 };
    dragStartRef.current = {
      nodeId: node.id,
      pointerX: e.clientX,
      pointerY: e.clientY,
      origDx: current.dx,
      origDy: current.dy,
      moved: false,
    };
    setDraggingId(node.id);
  };

  const handleNodePointerMove = (e: React.PointerEvent<SVGGElement>) => {
    if (!dragStartRef.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = svgWidth / Math.max(1, rect.width);
    const scaleY = svgHeight / Math.max(1, rect.height);

    const deltaX = (e.clientX - dragStartRef.current.pointerX) * scaleX;
    const deltaY = (e.clientY - dragStartRef.current.pointerY) * scaleY;

    if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
      dragStartRef.current.moved = true;
    }

    const nodeId = dragStartRef.current.nodeId;
    const node = scenario.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const base = getBaseCoords(node, isParallel);

    const rawDx = dragStartRef.current.origDx + deltaX;
    const rawDy = dragStartRef.current.origDy + deltaY;

    // Clamp inside swimlane canvas bounds softly
    const clampedDx = Math.max(leftMargin - base.x + 6, Math.min(svgWidth - base.w - base.x - 10, rawDx));
    const clampedDy = Math.max(topMargin - base.y + 6, Math.min(svgHeight - base.h - base.y - 10, rawDy));

    setNodeOffsets((prev) => ({
      ...prev,
      [nodeId]: { dx: clampedDx, dy: clampedDy },
    }));
  };

  const handleNodePointerUp = (
    e: React.PointerEvent<SVGGElement>,
    node: ProcessNode
  ) => {
    if (dragStartRef.current) {
      try {
        (e.currentTarget as Element).releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture already released
      }

      const wasMoved = dragStartRef.current.moved;

      // Snap Y softly to nearest swimlane center with spring physics using latest state!
      if (wasMoved) {
        const base = getBaseCoords(node, isParallel);
        setNodeOffsets((prev) => {
          const current = prev[node.id] ?? { dx: 0, dy: 0 };
          const liveCenterY = base.y + current.dy + base.h / 2;
          const nearestLane = Math.max(
            0,
            Math.min(
              SWIMLANE_ROLES.length - 1,
              Math.round((liveCenterY - topMargin - laneHeight / 2) / laneHeight)
            )
          );
          const snappedY = topMargin + nearestLane * laneHeight + 14;
          const snappedDy = snappedY - base.y;
          return {
            ...prev,
            [node.id]: { dx: current.dx, dy: snappedDy },
          };
        });
      } else {
        setSelectedNode(node);
        const linked = geoByNodeId[node.id];
        if (linked && linked.length > 0) {
          setSelectedGeoHub(linked[0]);
        }
      }
    }

    dragStartRef.current = null;
    setDraggingId(null);
  };

  const handleScrollSync = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const total = Math.max(1, el.scrollWidth);
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const canScroll = maxScroll > 2;
    const rawWidthPct = Math.min(100, (el.clientWidth / total) * 100);
    const widthPct = canScroll ? Math.max(18, rawWidthPct) : 100;
    const leftPct = canScroll ? (el.scrollLeft / maxScroll) * (100 - widthPct) : 0;
    setScrollProgress({ left: leftPct, width: widthPct, canScroll });
  };

  useEffect(() => {
    handleScrollSync();
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => handleScrollSync());
    observer.observe(el);
    return () => observer.disconnect();
  }, [canvasZoom, topologyMode, scenario]);

  // Interactive Rail Drag & Click Scrubbing for 画布视口定位轨
  const handleRailPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    const rail = railRef.current;
    if (!el || !rail) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) return;

    e.preventDefault();
    rail.setPointerCapture(e.pointerId);
    setIsScrubbingRail(true);

    const rect = rail.getBoundingClientRect();
    const isThumb = (e.target as HTMLElement).dataset.thumb === 'true';
    const thumbWidthPct = scrollProgress.width;

    if (isThumb) {
      railDragRef.current = {
        active: true,
        mode: 'thumb',
        startClientX: e.clientX,
        startScrollLeft: el.scrollLeft,
        thumbWidthPct,
      };
    } else {
      const clickFrac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const thumbFrac = thumbWidthPct / 100;
      const normalized = Math.max(0, Math.min(1, (clickFrac - thumbFrac / 2) / Math.max(0.01, 1 - thumbFrac)));
      el.scrollLeft = normalized * maxScroll;
      handleScrollSync();
      railDragRef.current = {
        active: true,
        mode: 'track',
        startClientX: e.clientX,
        startScrollLeft: el.scrollLeft,
        thumbWidthPct,
      };
    }
  };

  const handleRailPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!railDragRef.current?.active) return;
    const el = scrollContainerRef.current;
    const rail = railRef.current;
    if (!el || !rail) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) return;

    const rect = rail.getBoundingClientRect();
    const usableTrackPx = Math.max(1, rect.width * (1 - railDragRef.current.thumbWidthPct / 100));
    const dx = e.clientX - railDragRef.current.startClientX;
    const nextScroll = railDragRef.current.startScrollLeft + (dx / usableTrackPx) * maxScroll;
    el.scrollLeft = Math.max(0, Math.min(maxScroll, nextScroll));
    handleScrollSync();
  };

  const handleRailPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (railDragRef.current?.active) {
      try {
        railRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    railDragRef.current = null;
    setIsScrubbingRail(false);
  };

  const handleStepPan = (direction: -1 | 1) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 220, behavior: 'smooth' });
  };

  // Background Canvas Drag-to-Pan when not dragging a node
  const handleBgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingId || !scrollContainerRef.current) return;
    if (e.button !== 0) return;
    const el = scrollContainerRef.current;
    if (el.scrollWidth <= el.clientWidth + 2) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    bgPanRef.current = {
      active: true,
      startClientX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
    setIsPanning(true);
  };

  const handleBgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!bgPanRef.current?.active || !scrollContainerRef.current) return;
    const dx = e.clientX - bgPanRef.current.startClientX;
    scrollContainerRef.current.scrollLeft = bgPanRef.current.startScrollLeft - dx;
    handleScrollSync();
  };

  const handleBgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (bgPanRef.current?.active) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    bgPanRef.current = null;
    setIsPanning(false);
  };

  const handleSelectGeoHub = (hub: GeoRiskPoint) => {
    setSelectedGeoHub(hub);
    const targetNode = scenario.nodes.find((n) => n.id === hub.linkedNodeId);
    if (targetNode) {
      setSelectedNode(targetNode);
      // Smoothly pan scroll container to bring linked node into center view
      if (scrollContainerRef.current) {
        const coords = getLiveCoords(targetNode, isParallel);
        const targetScrollX = Math.max(
          0,
          coords.x * canvasZoom - scrollContainerRef.current.clientWidth / 2 + 80
        );
        scrollContainerRef.current.scrollTo({ left: targetScrollX, behavior: 'smooth' });
      }
    }
  };

  const hasCustomLayout = Object.values(nodeOffsets).some(
    (o) => Math.abs(o.dx) > 1 || Math.abs(o.dy) > 1
  );

  // Determine active connected edges for luminous highlight
  const focusedNodeId = draggingId ?? hoveredNodeId ?? selectedNode.id;

  const disruptionCount = geoPoints.filter((g) => g.isPhysicalDisruptionPoint).length;
  const totalWeatherDelay = geoPoints.reduce((acc, g) => acc + g.weatherDelayHours, 0);

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="border-b border-slate-200 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            模块 03 · 可视化泳道拓扑与流程画布
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1">
            {scenario.title} — 跨部门泳道拓扑与全球风险热力叠加
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            支持自由拖拽节点触发弹簧吸附重排，并叠加多级供应商地理风险与气象延误热力图层定位物理中断点。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
            {[
              { id: 'serial', label: '串行基线视图' },
              { id: 'parallel', label: '并行优化视图' },
              { id: 'diff', label: '版本改造对比' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setTopologyMode(tab.id as 'serial' | 'parallel' | 'diff')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  topologyMode === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            onClick={onNavigateBottleneck}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>剖析瓶颈耗时</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mode Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">当前画布拓扑模式</div>
          <div className="text-base font-semibold text-slate-900 mt-1">
            {topologyMode === 'serial'
              ? 'V1.0 串行交接基线'
              : topologyMode === 'parallel'
              ? 'V2.0 并行协同优化'
              : 'V1.0 vs V2.0 差异对比'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">并串行周期压降</div>
          <div className="text-base font-semibold font-mono tabular-nums text-teal-700 mt-1">
            {serialHours}h → {parallelHours}h（-{savedHours}h）
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">潜在物理中断点</div>
          <div className="text-base font-semibold font-mono tabular-nums text-rose-700 mt-1">
            {disruptionCount} 处高危枢纽
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">气象与口岸累计延误风险</div>
          <div className="text-base font-semibold font-mono tabular-nums text-amber-700 mt-1">
            +{totalWeatherDelay.toFixed(1)} 小时敞口
          </div>
        </div>
      </div>

      {/* Main Content: Swimlane Canvas + Geo Overlay or Diff View */}
      {topologyMode === 'diff' ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
            <GitCompare className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              流程版本重构差异矩阵（串行 V1.0 → 并行 V2.0）
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 px-3 font-medium">节点编码</th>
                  <th className="py-2.5 px-3 font-medium">环节名称与部门</th>
                  <th className="py-2.5 px-3 font-medium">V1.0 串行排布</th>
                  <th className="py-2.5 px-3 font-medium">V2.0 并行优化改造</th>
                  <th className="py-2.5 px-3 font-medium text-right">等待压降</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {scenario.nodes.map((node) => {
                  const waitSaved = node.parallelizable
                    ? Number((node.nvaWaitHours * 0.42).toFixed(1))
                    : 0;
                  return (
                    <tr key={node.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 font-mono text-xs text-slate-600">{node.code}</td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900">{node.name}</div>
                        <div className="text-xs text-slate-500">{node.role}</div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        第 {node.colIndex + 1} 序位 · 串行等待前置完结
                      </td>
                      <td className="py-3 px-3 text-xs">
                        {node.parallelizable ? (
                          <span className="text-teal-700 font-medium">
                            提前至第 {node.parallelColIndex + 1} 序位与相邻部门并行预审
                          </span>
                        ) : (
                          <span className="text-slate-500">保持强门禁顺序校验（不可跳过）</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                        {waitSaved > 0 ? (
                          <span className="text-emerald-700 font-semibold">-{waitSaved}h</span>
                        ) : (
                          <span className="text-slate-400">0.0h</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 8 Cols: Interactive Canvas + Geo Heatmap Overlay */}
          <div className="xl:col-span-8 space-y-4">
            {/* Canvas Control Toolbar */}
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowGeoOverlay((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    showGeoOverlay
                      ? 'bg-teal-50 text-teal-800 border-teal-300'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Globe2 className="w-3.5 h-3.5" />
                  <span>{showGeoOverlay ? '地理与气象热力层：开启' : '开启地理与气象热力层'}</span>
                </button>

                {showGeoOverlay && (
                  <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                    {[
                      { id: 'all', label: '综合风险' },
                      { id: 'geopolitical', label: '多级供应地缘' },
                      { id: 'weather', label: '气象延误热力' },
                    ].map((layer) => (
                      <button
                        key={layer.id}
                        onClick={() => setGeoLayer(layer.id as GeoRiskLayer)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          geoLayer === layer.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {layer.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-500 mr-1">
                  <Move className="w-3 h-3" />
                  拖拽节点弹簧重排
                </span>
                <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
                  <button
                    onClick={() => setCanvasZoom((z) => Math.max(0.8, Number((z - 0.1).toFixed(2))))}
                    className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                    title="缩小画布"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-[11px] font-mono tabular-nums text-slate-700">
                    {Math.round(canvasZoom * 100)}%
                  </span>
                  <button
                    onClick={() => setCanvasZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
                    className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                    title="放大画布"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
                {hasCustomLayout && (
                  <button
                    onClick={() => setNodeOffsets({})}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>复位布局</span>
                  </button>
                )}
              </div>
            </div>

            {/* Unified Canvas Card with Geo-Heatmap Overlay + Spring Swimlane Topology */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {/* Collapsible Global Multi-Tier Geo-Risk & Weather Heatmap Overlay */}
              <AnimatePresence initial={false}>
                {showGeoOverlay && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="border-b border-slate-200 bg-slate-50/70 overflow-hidden"
                  >
                    <div className="px-5 pt-4 pb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CloudRainWind className="w-4 h-4 text-teal-700" />
                        <span className="text-xs font-semibold text-slate-900">
                          全球多级供应商地理风险与气象延误热力叠加层
                        </span>
                        <span className="text-[11px] text-slate-500">
                          · 点击地图枢纽定位泳道中断节点
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
                          潜在物理中断点 (≥75)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80 inline-block" />
                          中度延误预警 (45-74)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-teal-600/80 inline-block" />
                          通畅低风险 (&lt;45)
                        </span>
                      </div>
                    </div>

                    <div className="px-4 pb-3">
                      <svg
                        viewBox="0 0 960 285"
                        className="w-full h-auto rounded-lg border border-slate-200/80 bg-[#F4F7FA] select-none"
                      >
                        <defs>
                          <radialGradient id="heat-high" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="#E11D48" stopOpacity="0.48" />
                            <stop offset="55%" stopColor="#F43F5E" stopOpacity="0.18" />
                            <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
                          </radialGradient>
                          <radialGradient id="heat-med" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="#D97706" stopOpacity="0.42" />
                            <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.15" />
                            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                          </radialGradient>
                          <radialGradient id="heat-low" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="#0F766E" stopOpacity="0.30" />
                            <stop offset="65%" stopColor="#14B8A6" stopOpacity="0.10" />
                            <stop offset="100%" stopColor="#14B8A6" stopOpacity="0" />
                          </radialGradient>
                          <filter id="hub-glow" x="-40%" y="-40%" width="180%" height="180%">
                            <feGaussianBlur stdDeviation="3.2" result="blur" />
                            <feMerge>
                              <feMergeNode in="blur" />
                              <feMergeNode in="SourceGraphic" />
                            </feMerge>
                          </filter>
                        </defs>

                        {/* Latitude / Longitude subtle graticule */}
                        {[70, 140, 210].map((gy) => (
                          <line
                            key={gy}
                            x1={0}
                            y1={gy}
                            x2={960}
                            y2={gy}
                            stroke="#E2E8F0"
                            strokeWidth={0.75}
                            strokeDasharray="3 4"
                          />
                        ))}
                        {[160, 320, 480, 640, 800].map((gx) => (
                          <line
                            key={gx}
                            x1={gx}
                            y1={0}
                            x2={gx}
                            y2={285}
                            stroke="#E2E8F0"
                            strokeWidth={0.75}
                            strokeDasharray="3 4"
                          />
                        ))}

                        {/* Continent Silhouettes */}
                        {WORLD_CONTINENT_PATHS.map((d, i) => (
                          <path
                            key={i}
                            d={d}
                            fill="#E5ECF3"
                            stroke="#CBD5E1"
                            strokeWidth={1}
                          />
                        ))}

                        {/* Thermal Heatmap Blobs */}
                        {geoPoints.map((hub) => {
                          const score = getEffectiveRiskScore(hub);
                          const grad =
                            score >= 75
                              ? 'url(#heat-high)'
                              : score >= 45
                              ? 'url(#heat-med)'
                              : 'url(#heat-low)';
                          const r = 34 + (score / 100) * 44;
                          return (
                            <circle
                              key={`heat-${hub.id}`}
                              cx={hub.mapX}
                              cy={Math.min(260, hub.mapY)}
                              r={r}
                              fill={grad}
                            />
                          );
                        })}

                        {/* Multi-tier Corridor Arcs */}
                        {geoPoints.map((hub) => {
                          if (!hub.nextHubId) return null;
                          const target = geoPoints.find((g) => g.id === hub.nextHubId);
                          if (!target) return null;
                          const y1 = Math.min(260, hub.mapY);
                          const y2 = Math.min(260, target.mapY);
                          const midX = (hub.mapX + target.mapX) / 2;
                          const ctrlY = Math.max(18, Math.min(y1, y2) - 34);
                          const isLinkedToSelected =
                            hub.linkedNodeId === selectedNode.id ||
                            target.linkedNodeId === selectedNode.id;

                          return (
                            <g key={`arc-${hub.id}`}>
                              <path
                                d={`M ${hub.mapX} ${y1} Q ${midX} ${ctrlY}, ${target.mapX} ${y2}`}
                                fill="none"
                                stroke={isLinkedToSelected ? '#0F766E' : '#64748B'}
                                strokeWidth={isLinkedToSelected ? 2.2 : 1.2}
                                strokeDasharray="5 4"
                                opacity={isLinkedToSelected ? 0.95 : 0.55}
                              />
                            </g>
                          );
                        })}

                        {/* Multi-Tier Supplier Hubs & Physical Disruption Markers */}
                        {geoPoints.map((hub) => {
                          const score = getEffectiveRiskScore(hub);
                          const cy = Math.min(260, hub.mapY);
                          const isSelectedHub = selectedGeoHub?.id === hub.id;
                          const isNodeLinked = hub.linkedNodeId === selectedNode.id;
                          const markerColor =
                            score >= 75 ? '#E11D48' : score >= 45 ? '#D97706' : '#0F766E';

                          return (
                            <g
                              key={hub.id}
                              onClick={() => handleSelectGeoHub(hub)}
                              className="cursor-pointer"
                            >
                              {hub.isPhysicalDisruptionPoint && (
                                <motion.circle
                                  cx={hub.mapX}
                                  cy={cy}
                                  r={11}
                                  fill="none"
                                  stroke={markerColor}
                                  strokeWidth={1.5}
                                  initial={{ scale: 0.8, opacity: 0.85 }}
                                  animate={{ scale: [0.85, 1.55, 0.85], opacity: [0.85, 0.15, 0.85] }}
                                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                                  style={{ transformOrigin: `${hub.mapX}px ${cy}px` }}
                                />
                              )}

                              {(isSelectedHub || isNodeLinked) && (
                                <circle
                                  cx={hub.mapX}
                                  cy={cy}
                                  r={11}
                                  fill={markerColor}
                                  opacity={0.18}
                                  filter="url(#hub-glow)"
                                />
                              )}

                              <circle
                                cx={hub.mapX}
                                cy={cy}
                                r={isSelectedHub ? 6.5 : 5}
                                fill={markerColor}
                                stroke="#FFFFFF"
                                strokeWidth={1.8}
                              />

                              <g transform={`translate(${hub.mapX > 760 ? hub.mapX - 134 : hub.mapX + 10}, ${cy - 14})`}>
                                <rect
                                  x={0}
                                  y={0}
                                  width={124}
                                  height={26}
                                  rx={5}
                                  fill="#FFFFFF"
                                  fillOpacity={0.92}
                                  stroke={isSelectedHub ? markerColor : '#CBD5E1'}
                                  strokeWidth={isSelectedHub ? 1.5 : 0.8}
                                />
                                <text x={6} y={11} className="text-[9px] font-semibold fill-slate-900">
                                  {hub.hubName.split('·')[0].trim()} · {score}分
                                </text>
                                <text x={6} y={21} className="text-[8px] font-mono fill-slate-500">
                                  {hub.tier.split(' ')[0]} · +{hub.weatherDelayHours}h
                                </text>
                              </g>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Swimlane Topology Canvas with Immersive Scroll & Spring Physics */}
              <div
                ref={scrollContainerRef}
                onScroll={handleScrollSync}
                className="relative overflow-x-auto px-5 pt-4 pb-3"
              >
                <div className="flex items-center justify-between mb-3 min-w-[760px]">
                  <div className="text-sm font-semibold text-slate-900">
                    跨部门角色泳道图（{isParallel ? '并行协同架构' : '现状串行架构'}）
                  </div>
                  <div className="text-xs text-slate-500">
                    <span className="text-rose-700 font-medium">红色光晕 = TOC 瓶颈/物理中断点</span> ·{' '}
                    <span className="text-teal-700 font-medium">拖拽空白画布或下方定位轨可平移</span>
                  </div>
                </div>

                <div
                  style={{
                    width: `${svgWidth * canvasZoom}px`,
                    transition: 'width 200ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <svg
                    ref={svgRef}
                    id="flowtrace-topology-svg"
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    onPointerDown={handleBgPointerDown}
                    onPointerMove={handleBgPointerMove}
                    onPointerUp={handleBgPointerUp}
                    onPointerCancel={handleBgPointerUp}
                    className={`w-full h-auto select-none touch-none ${
                      isPanning ? 'cursor-grabbing' : scrollProgress.canScroll ? 'cursor-grab' : ''
                    }`}
                  >
                    <defs>
                      <marker
                        id="arrow-slate"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
                      </marker>
                      <marker
                        id="arrow-teal"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F766E" />
                      </marker>
                      <marker
                        id="arrow-rose"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" fill="#E11D48" />
                      </marker>

                      {/* Refined Soft Luminous Glow Filters */}
                      <filter id="glow-teal" x="-25%" y="-25%" width="150%" height="150%">
                        <feGaussianBlur stdDeviation="4" result="coloredBlur" />
                        <feMerge>
                          <feMergeNode in="coloredBlur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                      <filter id="glow-rose" x="-25%" y="-25%" width="150%" height="150%">
                        <feGaussianBlur stdDeviation="4.5" result="coloredBlur" />
                        <feMerge>
                          <feMergeNode in="coloredBlur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>

                      {/* Thermal overlay gradients on swimlanes */}
                      <radialGradient id="lane-heat-high" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#E11D48" stopOpacity="0.24" />
                        <stop offset="65%" stopColor="#F43F5E" stopOpacity="0.08" />
                        <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
                      </radialGradient>
                      <radialGradient id="lane-heat-med" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#D97706" stopOpacity="0.22" />
                        <stop offset="65%" stopColor="#F59E0B" stopOpacity="0.07" />
                        <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                      </radialGradient>
                    </defs>

                    {/* Swimlane Horizontal Bands */}
                    {SWIMLANE_ROLES.map((role, idx) => {
                      const y = topMargin + idx * laneHeight;
                      return (
                        <g key={role}>
                          <rect
                            x={0}
                            y={y}
                            width={svgWidth}
                            height={laneHeight}
                            fill={idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF'}
                            stroke="#E2E8F0"
                            strokeWidth={1}
                          />
                          <rect
                            x={0}
                            y={y}
                            width={leftMargin - 8}
                            height={laneHeight}
                            fill="#F1F5F9"
                            stroke="#E2E8F0"
                            strokeWidth={1}
                          />
                          <text
                            x={14}
                            y={y + laneHeight / 2 + 4}
                            className="text-[11px] font-medium fill-slate-700"
                          >
                            {role}
                          </text>
                        </g>
                      );
                    })}

                    {/* Thermal Heatmap Halo Overlay directly under high-risk Swimlane Nodes */}
                    {showGeoOverlay &&
                      scenario.nodes.map((node) => {
                        const linkedHubs = geoByNodeId[node.id] ?? [];
                        if (linkedHubs.length === 0) return null;
                        const maxScore = Math.max(...linkedHubs.map(getEffectiveRiskScore));
                        if (maxScore < 45) return null;
                        const coords = getLiveCoords(node, isParallel);
                        return (
                          <circle
                            key={`lane-heat-${node.id}`}
                            cx={coords.x + coords.w / 2}
                            cy={coords.y + coords.h / 2}
                            r={64}
                            fill={maxScore >= 75 ? 'url(#lane-heat-high)' : 'url(#lane-heat-med)'}
                            pointerEvents="none"
                          />
                        );
                      })}

                    {/* Connection Edges with Spring Follow & Active Luminous Flow */}
                    {scenario.nodes.map((node) => {
                      const from = getLiveCoords(node, isParallel);
                      const targets =
                        isParallel && node.parallelNextIds ? node.parallelNextIds : node.nextIds;

                      return targets.map((targetId) => {
                        const targetNode = scenario.nodes.find((n) => n.id === targetId);
                        if (!targetNode) return null;
                        const to = getLiveCoords(targetNode, isParallel);
                        const x1 = from.x + from.w;
                        const y1 = from.y + from.h / 2;
                        const x2 = to.x;
                        const y2 = to.y + to.h / 2;
                        const dx = Math.abs(x2 - x1);
                        const ctrlOffset = Math.max(42, dx * 0.48);
                        const pathD = `M ${x1} ${y1} C ${x1 + ctrlOffset} ${y1}, ${
                          x2 - ctrlOffset
                        } ${y2}, ${x2 - 4} ${y2}`;

                        const isParallelEdge =
                          isParallel && node.parallelNextIds && node.parallelNextIds.length > 1;
                        const isConnectedToFocus =
                          node.id === focusedNodeId || targetNode.id === focusedNodeId;
                        const targetHasDisruption =
                          showGeoOverlay &&
                          (geoByNodeId[targetNode.id] ?? []).some(
                            (g) => g.isPhysicalDisruptionPoint
                          );

                        const edgeStroke = targetHasDisruption
                          ? '#E11D48'
                          : isConnectedToFocus || isParallelEdge
                          ? '#0F766E'
                          : '#94A3B8';

                        const markerEnd = targetHasDisruption
                          ? 'url(#arrow-rose)'
                          : isConnectedToFocus || isParallelEdge
                          ? 'url(#arrow-teal)'
                          : 'url(#arrow-slate)';

                        return (
                          <g key={`${node.id}-${targetId}`}>
                            {/* Soft Luminous Halo Underlay when Active */}
                            {(isConnectedToFocus || targetHasDisruption) && (
                              <motion.path
                                d={pathD}
                                fill="none"
                                stroke={targetHasDisruption ? '#FDA4AF' : '#5EEAD4'}
                                strokeWidth={6}
                                strokeLinecap="round"
                                opacity={0.45}
                                filter={targetHasDisruption ? 'url(#glow-rose)' : 'url(#glow-teal)'}
                                animate={{ d: pathD }}
                                transition={
                                  draggingId
                                    ? { duration: 0 }
                                    : { type: 'spring', stiffness: 360, damping: 24 }
                                }
                              />
                            )}

                            {/* Base Edge */}
                            <motion.path
                              d={pathD}
                              fill="none"
                              stroke={edgeStroke}
                              strokeWidth={isConnectedToFocus || isParallelEdge ? 2.2 : 1.5}
                              strokeDasharray={isParallelEdge ? '6 3' : undefined}
                              markerEnd={markerEnd}
                              animate={{ d: pathD }}
                              transition={
                                draggingId
                                  ? { duration: 0 }
                                  : { type: 'spring', stiffness: 360, damping: 24 }
                              }
                            />

                            {/* Animated Flow Pulse Particle along Active Edge */}
                            {isConnectedToFocus && (
                              <motion.path
                                d={pathD}
                                fill="none"
                                stroke="#FFFFFF"
                                strokeWidth={2}
                                strokeDasharray="6 18"
                                strokeLinecap="round"
                                animate={{ strokeDashoffset: [24, 0] }}
                                transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
                                opacity={0.85}
                              />
                            )}
                          </g>
                        );
                      });
                    })}

                    {/* Draggable Process Nodes with Spring Physics & Luminous Glow */}
                    {scenario.nodes.map((node) => {
                      const base = getBaseCoords(node, isParallel);
                      const offset = nodeOffsets[node.id] ?? { dx: 0, dy: 0 };
                      const isSelected = selectedNode.id === node.id;
                      const isHovered = hoveredNodeId === node.id;
                      const isDragging = draggingId === node.id;
                      const isBottleneck = Boolean(node.isBottleneck);

                      const linkedHubs = geoByNodeId[node.id] ?? [];
                      const disruptionHub = linkedHubs.find((h) => h.isPhysicalDisruptionPoint);
                      const maxGeoScore =
                        linkedHubs.length > 0
                          ? Math.max(...linkedHubs.map(getEffectiveRiskScore))
                          : 0;
                      const showDisruptionGlow =
                        showGeoOverlay && (Boolean(disruptionHub) || maxGeoScore >= 75);

                      return (
                        <motion.g
                          key={node.id}
                          initial={false}
                          animate={{
                            x: offset.dx,
                            y: offset.dy,
                            scale: isDragging ? 1.04 : isHovered ? 1.015 : 1,
                          }}
                          transition={
                            isDragging
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 360, damping: 24, mass: 0.78 }
                          }
                          style={{
                            transformOrigin: `${base.x + base.w / 2}px ${base.y + base.h / 2}px`,
                          }}
                          onPointerDown={(e) => handleNodePointerDown(e, node)}
                          onPointerMove={handleNodePointerMove}
                          onPointerUp={(e) => handleNodePointerUp(e, node)}
                          onMouseEnter={() => setHoveredNodeId(node.id)}
                          onMouseLeave={() => setHoveredNodeId(null)}
                          className={isDragging ? 'cursor-grabbing' : 'cursor-grab'}
                        >
                          {/* Soft Luminous Halo for Selected / Dragged / Disruption Node */}
                          {(isSelected || isDragging || isHovered || showDisruptionGlow) && (
                            <rect
                              x={base.x - 2}
                              y={base.y - 2}
                              width={base.w + 4}
                              height={base.h + 4}
                              rx={10}
                              fill="none"
                              stroke={
                                showDisruptionGlow || isBottleneck
                                  ? '#FB7185'
                                  : '#2DD4BF'
                              }
                              strokeWidth={isDragging ? 3 : 2}
                              opacity={isDragging ? 0.85 : isSelected ? 0.65 : 0.4}
                              filter={
                                showDisruptionGlow || isBottleneck
                                  ? 'url(#glow-rose)'
                                  : 'url(#glow-teal)'
                              }
                            />
                          )}

                          <rect
                            x={base.x}
                            y={base.y}
                            width={base.w}
                            height={base.h}
                            rx={8}
                            fill={
                              isSelected
                                ? '#F0FDFA'
                                : isBottleneck || showDisruptionGlow
                                ? '#FFF1F2'
                                : '#FFFFFF'
                            }
                            stroke={
                              isSelected
                                ? '#0F766E'
                                : isBottleneck || showDisruptionGlow
                                ? '#E11D48'
                                : isHovered
                                ? '#0F766E'
                                : '#CBD5E1'
                            }
                            strokeWidth={isSelected || isBottleneck || showDisruptionGlow ? 2 : 1.1}
                          />

                          <text
                            x={base.x + 10}
                            y={base.y + 16}
                            className="text-[10px] font-mono fill-slate-500"
                          >
                            {node.code} · WIP {node.wipCount}
                          </text>

                          {showGeoOverlay && linkedHubs.length > 0 && (
                            <text
                              x={base.x + base.w - 10}
                              y={base.y + 16}
                              textAnchor="end"
                              className={`text-[9px] font-mono font-semibold ${
                                maxGeoScore >= 75
                                  ? 'fill-rose-700'
                                  : maxGeoScore >= 45
                                  ? 'fill-amber-700'
                                  : 'fill-teal-700'
                              }`}
                            >
                              {disruptionHub ? `中断 +${disruptionHub.weatherDelayHours}h` : `风险 ${maxGeoScore}`}
                            </text>
                          )}

                          <text
                            x={base.x + 10}
                            y={base.y + 34}
                            className="text-[11px] font-semibold fill-slate-900"
                          >
                            {node.name.length > 11 ? `${node.name.slice(0, 11)}…` : node.name}
                          </text>

                          <text
                            x={base.x + 10}
                            y={base.y + 47}
                            className={`text-[10px] font-mono ${
                              isBottleneck ? 'fill-rose-700 font-semibold' : 'fill-slate-500'
                            }`}
                          >
                            VA {node.vaHours}h / 等 {node.nvaWaitHours}h
                          </text>
                        </motion.g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Interactive Horizontal Scroll Overview Rail (Draggable & Clickable) */}
              <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 select-none">
                <span className="text-[11px] text-slate-500 whitespace-nowrap">画布视口定位轨</span>

                <div className="flex-1 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStepPan(-1)}
                    disabled={!scrollProgress.canScroll || scrollProgress.left <= 0.5}
                    className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-default text-slate-600 cursor-pointer"
                    aria-label="向左平移画布"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  <div
                    ref={railRef}
                    onPointerDown={handleRailPointerDown}
                    onPointerMove={handleRailPointerMove}
                    onPointerUp={handleRailPointerUp}
                    onPointerCancel={handleRailPointerUp}
                    title={scrollProgress.canScroll ? '拖拽滑块或点击轨道平移画布视口' : '当前缩放比例下已展示完整画布'}
                    className={`flex-1 h-4 flex items-center touch-none ${
                      scrollProgress.canScroll ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <div className="w-full h-2.5 bg-slate-200/90 rounded-full relative overflow-hidden">
                      <div
                        data-thumb="true"
                        className={`absolute top-0 bottom-0 rounded-full ${
                          scrollProgress.canScroll
                            ? isScrubbingRail
                              ? 'bg-teal-700 cursor-grabbing'
                              : 'bg-teal-600/85 hover:bg-teal-700 cursor-grab'
                            : 'bg-slate-400/70'
                        } ${isScrubbingRail ? '' : 'transition-[left,width] duration-100'}`}
                        style={{
                          left: `${scrollProgress.left}%`,
                          width: `${scrollProgress.width}%`,
                        }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleStepPan(1)}
                    disabled={
                      !scrollProgress.canScroll ||
                      scrollProgress.left + scrollProgress.width >= 99.5
                    }
                    className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-default text-slate-600 cursor-pointer"
                    aria-label="向右平移画布"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                  {scrollProgress.canScroll ? '可拖拽平移' : '全图完整可见'} · {scenario.nodes.length} 节点
                </span>
              </div>
            </div>
          </div>

          {/* Right 4 Cols: Node & Linked Geo-Weather Risk Inspector */}
          <div className="xl:col-span-4 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono">{selectedNode.code} · {selectedNode.stageLabel}</span>
                  {selectedNode.isBottleneck && (
                    <span className="text-rose-700 font-semibold">TOC 约束瓶颈</span>
                  )}
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mt-1">{selectedNode.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">责任部门：{selectedNode.role}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 rounded-lg">
                  <div className="text-[11px] text-slate-500">增值作业耗时 (VA)</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-teal-700 mt-0.5">
                    {selectedNode.vaHours} 小时
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <div className="text-[11px] text-slate-500">排队等待耗时 (NVA)</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-amber-700 mt-0.5">
                    {selectedNode.nvaWaitHours} 小时
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <div className="text-[11px] text-slate-500">当前 WIP 积压</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {selectedNode.wipCount} 单
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg">
                  <div className="text-[11px] text-slate-500">SLA 门限 / 日产能</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {selectedNode.slaHours}h / {selectedNode.dailyCapacity}单
                  </div>
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Lock className="w-3.5 h-3.5 text-teal-700" />
                  <span>控制门禁：{selectedNode.gateName}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {selectedNode.gatePrecondition}
                </p>
                <div className="font-mono text-[11px] bg-white border border-slate-200 px-2.5 py-1.5 rounded text-slate-700 overflow-x-auto">
                  {selectedNode.gateRuleCode}
                </div>
              </div>

              {selectedNode.parallelizable && (
                <div className="text-xs text-teal-800 bg-teal-50/70 border border-teal-200 rounded-lg p-3">
                  改造建议：此节点支持与相邻供应链环节开展信息流预审并行，可压降约 42% 的交接空窗等待。
                </div>
              )}
            </div>

            {/* Active Geo-Risk & Weather Hub Inspector */}
            {selectedGeoHub && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-[11px] text-slate-500">
                      {selectedGeoHub.tier} · {selectedGeoHub.region}
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                      {selectedGeoHub.hubName}
                    </h4>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      selectedGeoHub.isPhysicalDisruptionPoint
                        ? 'text-rose-700'
                        : 'text-teal-700'
                    }`}
                  >
                    {selectedGeoHub.isPhysicalDisruptionPoint ? '潜在物理中断点' : '受控运转'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500">地缘风险</div>
                    <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                      {selectedGeoHub.riskScore}/100
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500">气象指数</div>
                    <div className="font-mono font-semibold tabular-nums text-amber-700 mt-0.5">
                      {selectedGeoHub.weatherRiskScore}/100
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500">预计延误</div>
                    <div className="font-mono font-semibold tabular-nums text-rose-700 mt-0.5">
                      +{selectedGeoHub.weatherDelayHours}h
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-700 space-y-1">
                  <div>
                    <span className="text-slate-500">气象实况：</span>
                    <span className="font-medium">{selectedGeoHub.weatherCondition}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">断链应对：</span>
                    <span className="text-teal-800">{selectedGeoHub.mitigationHint}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface OrderTrackingViewProps {
  scenario: ScmScenario;
  onCreateExceptionForOrder: (order: TrackedOrder) => void;
}

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  scenario,
  onCreateExceptionForOrder,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState(scenario.orders[0]?.id ?? '');
  const [tickSeconds, setTickSeconds] = useState(0);
  const [gateReleasedOrders, setGateReleasedOrders] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSelectedOrderId(scenario.orders[0]?.id ?? '');
    setTickSeconds(0);
  }, [scenario]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTickSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const filteredOrders = scenario.orders.filter(
    (o) =>
      o.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.batchNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.materialName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const activeOrder =
    filteredOrders.find((o) => o.id === selectedOrderId) ??
    filteredOrders[0] ??
    scenario.orders[0];

  const isReleased = activeOrder ? Boolean(gateReleasedOrders[activeOrder.id]) : false;

  const formatCountdown = (nodeSla: number, elapsed: number) => {
    const remainingSec = Math.round((nodeSla - elapsed) * 3600) - tickSeconds;
    const absSec = Math.abs(remainingSec);
    const h = Math.floor(absSec / 3600);
    const m = Math.floor((absSec % 3600) / 60);
    const s = absSec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      isOverdue: remainingSec < 0,
      text: `${remainingSec < 0 ? '已超期 +' : '剩余 '}${pad(h)}:${pad(m)}:${pad(s)}`,
    };
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            模块 04 · 全链路单据穿透与 SLA 监控台
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 mt-1">
            单据批次实时定位、SLA 倒计时与下游交付偏移预警
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            输入订单号或物料批次号穿透追踪流转轨迹，实时监控控制门状态与下游排程影响。
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="输入订单号、批次号或物料名称..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
          />
        </div>
      </div>

      {/* Order Selector Tabs */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">未匹配到包含「{searchQuery}」的在途单据或批次。</p>
          <button
            onClick={() => setSearchQuery('')}
            className="mt-3 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
          >
            重置检索条件
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {filteredOrders.map((order) => (
              <button
                key={order.id}
                onClick={() => setSelectedOrderId(order.id)}
                className={`px-4 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  activeOrder?.id === order.id
                    ? 'bg-teal-50 border-teal-600 text-slate-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-mono font-semibold">{order.id}</div>
                <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                  {order.batchNo} · {order.materialName}
                </div>
              </button>
            ))}
          </div>

          {activeOrder && (() => {
            const timer = formatCountdown(activeOrder.nodeSlaHours, activeOrder.elapsedAtNodeHours);
            const effectiveOverdue = timer.isOverdue && !isReleased;

            return (
              <div className="space-y-6">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="text-xs text-slate-500">当前所在控制节点</div>
                    <div className="text-base font-semibold text-slate-900 mt-1">
                      {isReleased ? '已放行转入下一环节' : activeOrder.currentNodeName}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      客户/产线：{activeOrder.customerOrLine}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="text-xs text-slate-500">当前节点 SLA 实时计时</div>
                    <div
                      className={`text-lg font-semibold font-mono tabular-nums mt-1 ${
                        effectiveOverdue ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {isReleased ? '门禁已放行归零' : timer.text}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-1">
                      已停留 {activeOrder.elapsedAtNodeHours}h / 阈值 {activeOrder.nodeSlaHours}h
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="text-xs text-slate-500">全链路累计耗时 / 目标 SLA</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                      {activeOrder.totalElapsedHours}h / {activeOrder.targetTotalSlaHours}h
                    </div>
                    <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          activeOrder.totalElapsedHours > activeOrder.targetTotalSlaHours * 0.85
                            ? 'bg-amber-500'
                            : 'bg-teal-600'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            (activeOrder.totalElapsedHours / activeOrder.targetTotalSlaHours) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                    <div>
                      <div className="text-xs text-slate-500">下游交付偏移预测</div>
                      <div
                        className={`text-lg font-semibold font-mono tabular-nums mt-1 ${
                          activeOrder.downstreamImpactHours > 0 && !isReleased
                            ? 'text-rose-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {isReleased
                          ? '偏移风险已解除'
                          : activeOrder.downstreamImpactHours > 0
                          ? `预计顺延 +${activeOrder.downstreamImpactHours}h`
                          : '按期准时交付'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-3">
                      <button
                        onClick={() =>
                          setGateReleasedOrders((prev) => ({
                            ...prev,
                            [activeOrder.id]: !prev[activeOrder.id],
                          }))
                        }
                        className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
                      >
                        {isReleased ? '撤销模拟放行' : '执行门禁放行'}
                      </button>
                      <button
                        onClick={() => onCreateExceptionForOrder(activeOrder)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium rounded-md transition-colors cursor-pointer"
                      >
                        升级异常工单
                      </button>
                    </div>
                  </div>
                </div>

                {/* Downstream Warning Banner */}
                {!isReleased && activeOrder.downstreamImpactHours > 0 && (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold text-amber-900">下游交付偏移动态预警</div>
                      <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                        {activeOrder.downstreamWarning}
                      </p>
                    </div>
                  </div>
                )}

                {/* Step-by-Step VA vs Wait Waterfall & SLA Limit Visual */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        单据节点耗时瀑布与 SLA 警戒线对比（{activeOrder.id}）
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        竖线标注单个环节 SLA 阈值；红色等待条代表等待耗时已逼近或突破控制门限
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-teal-700 inline-block" />
                        增值 VA
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" />
                        等待耗时
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-0.5 h-3 bg-slate-800 inline-block" />
                        SLA 阈值
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const maxSpan = Math.max(
                      ...activeOrder.steps.map((s) => Math.max(s.vaHours + s.waitHours, s.slaHours)),
                      1
                    );
                    return (
                      <div className="space-y-3">
                        {activeOrder.steps.map((step, idx) => {
                          const total = step.vaHours + step.waitHours;
                          const vaPct = (step.vaHours / maxSpan) * 100;
                          const waitPct = (step.waitHours / maxSpan) * 100;
                          const slaPct = Math.min(99, (step.slaHours / maxSpan) * 100);
                          const isStepReleased = step.status === 'active' && isReleased;
                          const breached = total > step.slaHours && !isStepReleased;

                          return (
                            <div key={step.nodeId} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-800">
                                  0{idx + 1}. {step.nodeName}
                                  {isStepReleased && (
                                    <span className="ml-2 text-emerald-700 font-medium">[已模拟放行]</span>
                                  )}
                                </span>
                                <span className="font-mono tabular-nums text-slate-600">
                                  VA {step.vaHours}h + 等 {step.waitHours}h ={' '}
                                  <strong className={breached ? 'text-rose-700' : 'text-slate-900'}>
                                    {total.toFixed(1)}h
                                  </strong>{' '}
                                  / SLA {step.slaHours}h
                                </span>
                              </div>
                              <div className="relative h-4 bg-slate-100 rounded overflow-hidden flex">
                                <div
                                  className="h-full bg-teal-700"
                                  style={{ width: `${vaPct}%` }}
                                />
                                <div
                                  className={`h-full ${
                                    isStepReleased
                                      ? 'bg-emerald-400'
                                      : breached
                                      ? 'bg-rose-500'
                                      : 'bg-amber-400'
                                  }`}
                                  style={{ width: `${waitPct}%` }}
                                />
                                <div
                                  className="absolute top-0 bottom-0 w-0.5 bg-slate-900"
                                  style={{ left: `${slaPct}%` }}
                                  title={`SLA 阈值 ${step.slaHours}h`}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Step-by-step Chain Trace */}
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="text-base font-semibold text-slate-900">
                      全链路节点穿透明细（{activeOrder.id} · 批次 {activeOrder.batchNo}）
                    </h2>
                    <span className="text-xs text-slate-500">优先级：{activeOrder.priority}</span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {activeOrder.steps.map((step, idx) => {
                      const effectiveGate =
                        step.status === 'active' && isReleased ? 'PASS' : step.gateResult;
                      return (
                        <div
                          key={step.nodeId}
                          className="py-4 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="flex items-start gap-3">
                            <div className="mt-0.5">
                              {effectiveGate === 'PASS' ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                              ) : effectiveGate === 'BLOCKED' ? (
                                <XCircle className="w-5 h-5 text-rose-600" />
                              ) : (
                                <Clock className="w-5 h-5 text-slate-400" />
                              )}
                            </div>
                            <div>
                              <div className="text-sm font-semibold text-slate-900">
                                0{idx + 1}. {step.nodeName}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {step.stageLabel} · 责任人：{step.operator} · 进入 {step.enteredAt}
                                {step.exitedAt ? ` → 放行 ${step.exitedAt}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-6 text-xs font-mono tabular-nums pl-8 md:pl-0">
                            <div>
                              <span className="text-slate-400">VA </span>
                              <span className="text-teal-700 font-medium">{step.vaHours}h</span>
                            </div>
                            <div>
                              <span className="text-slate-400">等待 </span>
                              <span
                                className={
                                  step.waitHours > step.slaHours * 0.6
                                    ? 'text-rose-700 font-semibold'
                                    : 'text-slate-700'
                                }
                              >
                                {step.waitHours}h
                              </span>
                            </div>
                            <div className="text-slate-500">SLA {step.slaHours}h</div>
                            <div
                              className={`inline-flex items-center gap-1 font-sans font-medium ${
                                effectiveGate === 'PASS'
                                  ? 'text-emerald-700'
                                  : effectiveGate === 'BLOCKED'
                                  ? 'text-rose-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>
                                {effectiveGate === 'PASS'
                                  ? '已放行'
                                  : effectiveGate === 'BLOCKED'
                                  ? '门禁阻断'
                                  : '待到达'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
};
