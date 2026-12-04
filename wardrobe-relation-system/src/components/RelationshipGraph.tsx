import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Layers, Shirt, Sparkles, Unlink } from 'lucide-react';
import type {
  ArrangementResult,
  ArrangementStrategy,
  ClothingItem,
  StorageSpace,
} from '../types';
import { getOwnershipDuration } from '../utils/dateUtils';

interface RelationshipGraphProps {
  items: ClothingItem[];
  spaces: StorageSpace[];
  arrangement: ArrangementResult;
  strategy: ArrangementStrategy;
  onChangeStrategy: (s: ArrangementStrategy) => void;
  onNavigateTab: (tab: 'inventory' | 'storage' | 'over3') => void;
  onSelectSearchQuery: (q: string) => void;
}

interface LinkLine {
  id: string;
  leftKey: string;
  rightKey: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  volumeL: number;
  count: number;
  method: 'hang' | 'fold';
  items: ClothingItem[];
}

export const RelationshipGraph: React.FC<RelationshipGraphProps> = ({
  items,
  spaces,
  arrangement,
  strategy,
  onChangeStrategy,
  onNavigateTab,
  onSelectSearchQuery,
}) => {
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [hoveredLink, setHoveredLink] = useState<string | null>(null);
  const [lines, setLines] = useState<LinkLine[]>([]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const leftRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const rightRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const activeItems = useMemo(
    () => items.filter((i) => i.lifecycleStatus !== 'retired'),
    [items]
  );

  // Group left nodes by ClothingCategory
  const categoryNodes = useMemo(() => {
    const map = new Map<
      string,
      {
        category: string;
        items: ClothingItem[];
        totalVolumeL: number;
        hangCount: number;
        foldCount: number;
        over3Count: number;
      }
    >();

    for (const item of activeItems) {
      const existing = map.get(item.category) || {
        category: item.category,
        items: [],
        totalVolumeL: 0,
        hangCount: 0,
        foldCount: 0,
        over3Count: 0,
      };
      existing.items.push(item);
      existing.totalVolumeL += item.volumeL;
      const assigned = arrangement.assignments[item.id];
      const m = assigned
        ? assigned.actualMethod
        : item.preferredMethod === 'hang'
          ? 'hang'
          : 'fold';
      if (m === 'hang') existing.hangCount += 1;
      else existing.foldCount += 1;

      if (getOwnershipDuration(item.purchaseDate).isOverThreeYears) {
        existing.over3Count += 1;
      }
      map.set(item.category, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.totalVolumeL - a.totalVolumeL);
  }, [activeItems, arrangement]);

  // Build aggregated connections between (category, spaceId, actualMethod)
  const rawLinks = useMemo(() => {
    const linkMap = new Map<
      string,
      {
        id: string;
        leftKey: string;
        rightKey: string;
        volumeL: number;
        count: number;
        method: 'hang' | 'fold';
        items: ClothingItem[];
      }
    >();

    for (const item of activeItems) {
      const assign = arrangement.assignments[item.id];
      if (!assign) continue;
      const key = `${item.category}__${assign.spaceId}__${assign.actualMethod}`;
      const existing = linkMap.get(key) || {
        id: key,
        leftKey: item.category,
        rightKey: assign.spaceId,
        volumeL: 0,
        count: 0,
        method: assign.actualMethod,
        items: [],
      };
      existing.volumeL += item.volumeL;
      existing.count += 1;
      existing.items.push(item);
      linkMap.set(key, existing);
    }

    return Array.from(linkMap.values());
  }, [activeItems, arrangement]);

  const computeLines = () => {
    const container = containerRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();

    const nextLines: LinkLine[] = [];
    for (const link of rawLinks) {
      const leftEl = leftRefs.current[link.leftKey];
      const rightEl = rightRefs.current[link.rightKey];
      if (!leftEl || !rightEl) continue;

      const lRect = leftEl.getBoundingClientRect();
      const rRect = rightEl.getBoundingClientRect();

      const x1 = lRect.right - containerRect.left;
      const y1 = lRect.top - containerRect.top + lRect.height / 2;
      const x2 = rRect.left - containerRect.left;
      const y2 = rRect.top - containerRect.top + rRect.height / 2;

      nextLines.push({
        ...link,
        x1,
        y1,
        x2,
        y2,
      });
    }
    setLines(nextLines);
  };

  useLayoutEffect(() => {
    computeLines();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawLinks, spaces, categoryNodes]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      computeLines();
    });
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    window.addEventListener('resize', computeLines);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', computeLines);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawLinks]);

  const isLinkActive = (link: LinkLine) => {
    if (hoveredLink === link.id) return true;
    if (selectedLeft && link.leftKey === selectedLeft) return true;
    if (selectedRight && link.rightKey === selectedRight) return true;
    return !selectedLeft && !selectedRight && !hoveredLink;
  };

  const connectedSpaceIdsForLeft = useMemo(() => {
    if (!selectedLeft) return null;
    return new Set(
      rawLinks.filter((l) => l.leftKey === selectedLeft).map((l) => l.rightKey)
    );
  }, [selectedLeft, rawLinks]);

  const connectedCategoriesForRight = useMemo(() => {
    if (!selectedRight) return null;
    return new Set(
      rawLinks.filter((l) => l.rightKey === selectedRight).map((l) => l.leftKey)
    );
  }, [selectedRight, rawLinks]);

  const selectedDetail = useMemo(() => {
    if (selectedLeft) {
      const catItems = activeItems.filter((i) => i.category === selectedLeft);
      return {
        title: `品类明细：${selectedLeft}`,
        items: catItems,
        filterKeyword: selectedLeft,
      };
    }
    if (selectedRight) {
      const alloc = arrangement.spaceAllocations.find(
        (s) => s.space.id === selectedRight
      );
      if (!alloc) return null;
      return {
        title: `空间明细：${alloc.space.name}`,
        items: alloc.items,
        filterKeyword: alloc.space.name,
      };
    }
    return null;
  }, [selectedLeft, selectedRight, activeItems, arrangement]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Strategy & Legend Panel */}
      <div className="panel">
        <div className="panel-header" style={{ marginBottom: 12 }}>
          <div>
            <h2 className="panel-title">
              <Sparkles size={18} color="var(--accent-hang)" />
              衣物 ↔ 收纳空间 关系图谱
            </h2>
            <p className="panel-subtitle">
              自动依据单品容积 (L)、挂衣/叠衣属性与空间优先级生成映射关系；点击任意品类或收纳空间可高亮其对应连线与单品。
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)', fontWeight: 600 }}>
              编排策略：
            </span>
            <select
              className="select"
              style={{ width: 'auto', padding: '6px 12px', fontSize: 13 }}
              value={strategy}
              onChange={(e) => onChangeStrategy(e.target.value as ArrangementStrategy)}
            >
              <option value="balanced">均衡匹配（挂叠分离 + 空间均衡）</option>
              <option value="category_cluster">同品类集中（相同类型尽量放一起）</option>
              <option value="compact">高密度紧凑（优先填满高优先级空间）</option>
            </select>
          </div>
        </div>

        {/* Legend */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'var(--bg-canvas)',
            marginBottom: 18,
            fontSize: 12.5,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  width: 18,
                  height: 4,
                  borderRadius: 2,
                  background: 'var(--accent-hang)',
                  display: 'inline-block',
                }}
              />
              挂衣方式连线（线宽代表占用容积）
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  width: 18,
                  height: 4,
                  borderRadius: 2,
                  background: 'var(--accent-fold)',
                  display: 'inline-block',
                }}
              />
              叠衣方式连线（线宽代表占用容积）
            </span>
          </div>
          {(selectedLeft || selectedRight) && (
            <button
              className="btn btn-sm btn-secondary"
              onClick={() => {
                setSelectedLeft(null);
                setSelectedRight(null);
              }}
            >
              清除高亮筛选
            </button>
          )}
        </div>

        {activeItems.length === 0 || spaces.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '44px 16px',
              color: 'var(--ink-muted)',
            }}
          >
            暂无可编排的活跃衣物或收纳空间，请先前往录入衣物或配置收纳空间。
          </div>
        ) : (
          <div className="graph-stage">
            <div className="graph-container" ref={containerRef}>
              {/* Left Column: Clothing Categories */}
              <div className="graph-col">
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    color: 'var(--ink-secondary)',
                    marginBottom: 4,
                    paddingLeft: 4,
                  }}
                >
                  衣物类型 · {categoryNodes.length} 类 / {activeItems.length} 件
                </div>
                {categoryNodes.map((cat) => {
                  const isSelected = selectedLeft === cat.category;
                  const isDimmed =
                    (selectedLeft && !isSelected) ||
                    (connectedCategoriesForRight &&
                      !connectedCategoriesForRight.has(cat.category));
                  const primaryMethod =
                    cat.hangCount >= cat.foldCount ? 'hang' : 'fold';
                  return (
                    <div
                      key={cat.category}
                      ref={(el) => {
                        leftRefs.current[cat.category] = el;
                      }}
                      className={`graph-node ${isSelected ? 'selected' : ''} ${
                        isDimmed ? 'dimmed' : ''
                      }`}
                      style={{
                        borderLeft: `3px solid ${
                          primaryMethod === 'hang'
                            ? 'var(--accent-hang)'
                            : 'var(--accent-fold)'
                        }`,
                      }}
                      onClick={() => {
                        setSelectedRight(null);
                        setSelectedLeft((prev) =>
                          prev === cat.category ? null : cat.category
                        );
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <strong style={{ fontSize: 13.5 }}>{cat.category}</strong>
                        <span
                          className="tabular-nums"
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          {cat.items.length}件 · {Number(cat.totalVolumeL.toFixed(1))}L
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          gap: 10,
                          marginTop: 5,
                          flexWrap: 'wrap',
                          fontSize: 11.5,
                          color: 'var(--ink-muted)',
                        }}
                      >
                        {cat.hangCount > 0 && (
                          <span style={{ color: 'var(--accent-hang)', fontWeight: 550 }}>
                            挂衣 {cat.hangCount}
                          </span>
                        )}
                        {cat.foldCount > 0 && (
                          <span style={{ color: 'var(--accent-fold)', fontWeight: 550 }}>
                            叠衣 {cat.foldCount}
                          </span>
                        )}
                        {cat.over3Count > 0 && (
                          <span style={{ color: 'var(--accent-alert)', fontWeight: 600 }}>
                            ● 超3年 {cat.over3Count}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Center SVG Connections */}
              <div className="graph-svg-col" style={{ position: 'relative', minHeight: 380 }}>
                <svg
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    overflow: 'visible',
                    pointerEvents: 'none',
                  }}
                >
                  <defs>
                    <linearGradient id="grad-hang" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#3a6b9e" />
                      <stop offset="100%" stopColor="#1e344d" />
                    </linearGradient>
                    <linearGradient id="grad-fold" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#6d5ba8" />
                      <stop offset="100%" stopColor="#4a3d75" />
                    </linearGradient>
                  </defs>
                  {lines.map((line) => {
                    const active = isLinkActive(line);
                    const isHovered = hoveredLink === line.id;
                    const dx = Math.max(68, (line.x2 - line.x1) * 0.48);
                    const d = `M ${line.x1} ${line.y1} C ${line.x1 + dx} ${line.y1}, ${
                      line.x2 - dx
                    } ${line.y2}, ${line.x2} ${line.y2}`;
                    const strokeUrl =
                      line.method === 'hang' ? 'url(#grad-hang)' : 'url(#grad-fold)';
                    const dotColor = line.method === 'hang' ? '#3a6b9e' : '#6d5ba8';
                    const strokeWidth = Math.min(11, Math.max(2.2, line.volumeL * 0.4));

                    return (
                      <g key={line.id} style={{ pointerEvents: 'auto', cursor: 'pointer' }}>
                        <path
                          d={d}
                          fill="none"
                          stroke={strokeUrl}
                          strokeWidth={isHovered ? strokeWidth + 2 : strokeWidth}
                          strokeLinecap="round"
                          opacity={active ? (isHovered ? 0.95 : 0.42) : 0.07}
                          style={{ transition: 'opacity 0.16s, stroke-width 0.16s' }}
                          onMouseEnter={() => setHoveredLink(line.id)}
                          onMouseLeave={() => setHoveredLink(null)}
                          onClick={() => {
                            setSelectedLeft(line.leftKey);
                            setSelectedRight(null);
                          }}
                        >
                          <title>
                            {`${line.leftKey} → ${line.count}件 (${
                              line.method === 'hang' ? '挂衣' : '叠衣'
                            } · ${Number(line.volumeL.toFixed(1))}L)`}
                          </title>
                        </path>
                        {active && (
                          <>
                            <circle
                              cx={line.x1}
                              cy={line.y1}
                              r={3}
                              fill={dotColor}
                              opacity={0.75}
                            />
                            <circle
                              cx={line.x2}
                              cy={line.y2}
                              r={3}
                              fill={dotColor}
                              opacity={0.75}
                            />
                          </>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Right Column: Storage Spaces */}
              <div className="graph-col">
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    color: 'var(--ink-secondary)',
                    marginBottom: 4,
                    paddingLeft: 4,
                  }}
                >
                  收纳空间 · {spaces.length} 个分区
                </div>
                {arrangement.spaceAllocations.map((alloc) => {
                  const isSelected = selectedRight === alloc.space.id;
                  const isDimmed =
                    (selectedRight && !isSelected) ||
                    (connectedSpaceIdsForLeft &&
                      !connectedSpaceIdsForLeft.has(alloc.space.id));
                  const methodPillClass =
                    alloc.space.supportedMethod === 'hang'
                      ? 'pill-hang'
                      : alloc.space.supportedMethod === 'fold'
                        ? 'pill-fold'
                        : 'pill-hybrid';
                  const methodText =
                    alloc.space.supportedMethod === 'hang'
                      ? '挂衣'
                      : alloc.space.supportedMethod === 'fold'
                        ? '叠衣'
                        : '混合';
                  const barColor =
                    alloc.utilizationPct >= 92
                      ? 'var(--accent-alert)'
                      : alloc.utilizationPct >= 75
                        ? 'var(--accent-warn)'
                        : alloc.space.supportedMethod === 'fold'
                          ? 'var(--accent-fold)'
                          : 'var(--accent-hang)';

                  return (
                    <div
                      key={alloc.space.id}
                      ref={(el) => {
                        rightRefs.current[alloc.space.id] = el;
                      }}
                      className={`graph-node ${isSelected ? 'selected' : ''} ${
                        isDimmed ? 'dimmed' : ''
                      }`}
                      onClick={() => {
                        setSelectedLeft(null);
                        setSelectedRight((prev) =>
                          prev === alloc.space.id ? null : alloc.space.id
                        );
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <strong style={{ fontSize: 13.5 }}>{alloc.space.name}</strong>
                        <span className={`pill ${methodPillClass}`}>{methodText}</span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 12,
                          color: 'var(--ink-secondary)',
                          marginTop: 7,
                          marginBottom: 5,
                        }}
                      >
                        <span className="tabular-nums">
                          {alloc.usedL} / {alloc.space.capacityL} L ({alloc.utilizationPct}%)
                        </span>
                        <span className="tabular-nums">{alloc.items.length} 件</span>
                      </div>
                      <div className="progress-track" style={{ height: 6 }}>
                        <div
                          className="progress-fill"
                          style={{
                            width: `${alloc.utilizationPct}%`,
                            background: barColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Selection Detail Drawer */}
      {selectedDetail && (
        <div className="panel">
          <div className="panel-header" style={{ marginBottom: 12 }}>
            <div>
              <h3 className="panel-title">{selectedDetail.title}</h3>
              <p className="panel-subtitle">
                共 {selectedDetail.items.length} 件衣物，合计占用容积{' '}
                {Number(
                  selectedDetail.items
                    .reduce((s, i) => s + i.volumeL, 0)
                    .toFixed(1)
                )}{' '}
                L
              </p>
            </div>
            <button
              className="btn btn-sm btn-secondary"
              onClick={() => {
                onSelectSearchQuery(selectedDetail.filterKeyword);
                onNavigateTab('inventory');
              }}
            >
              在全部衣物中查看与编辑
              <ArrowRight size={14} />
            </button>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: 10,
            }}
          >
            {selectedDetail.items.map((item) => {
              const assign = arrangement.assignments[item.id];
              const space = assign
                ? spaces.find((s) => s.id === assign.spaceId)
                : null;
              const age = getOwnershipDuration(item.purchaseDate);
              return (
                <div
                  key={item.id}
                  style={{
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    padding: '10px 12px',
                    background: 'var(--bg-canvas)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 8,
                      alignItems: 'center',
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>{item.name}</strong>
                    <span className="tabular-nums" style={{ fontSize: 12.5, fontWeight: 600 }}>
                      ¥{item.price}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 6,
                      fontSize: 11.5,
                      alignItems: 'center',
                    }}
                  >
                    <span className="pill pill-neutral">{item.volumeL} L</span>
                    {assign ? (
                      <span
                        className={`pill ${
                          assign.actualMethod === 'hang' ? 'pill-hang' : 'pill-fold'
                        }`}
                      >
                        {assign.actualMethod === 'hang' ? (
                          <Shirt size={11} />
                        ) : (
                          <Layers size={11} />
                        )}
                        {space?.name} · {assign.actualMethod === 'hang' ? '挂衣' : '叠衣'}
                      </span>
                    ) : (
                      <span className="pill pill-alert">
                        <Unlink size={11} /> 未编排
                      </span>
                    )}
                    {age.isOverThreeYears && (
                      <span className="pill pill-alert">已购 {age.label}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Unassigned alert summary if any */}
      {arrangement.unassigned.length > 0 && (
        <div
          className="panel"
          style={{
            borderColor: 'var(--accent-alert-border)',
            background: 'linear-gradient(180deg, rgba(255, 59, 48, 0.03) 0%, #ffffff 60%)',
          }}
        >
          <div className="panel-header" style={{ marginBottom: 8 }}>
            <h3 className="panel-title" style={{ color: 'var(--accent-alert)' }}>
              有 {arrangement.unassigned.length} 件衣物暂未分配到收纳空间
            </h3>
            <div style={{ display: 'flex', gap: 8 }}>
              {arrangement.summary.overThreeYearsCount > 0 && (
                <button
                  className="btn btn-sm btn-danger-soft"
                  onClick={() => onNavigateTab('over3')}
                >
                  清理超三年衣物（可释放 {arrangement.summary.overThreeYearsVolumeL} L）
                </button>
              )}
              <button
                className="btn btn-sm btn-secondary"
                onClick={() => onNavigateTab('storage')}
              >
                去扩容或调整空间
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {arrangement.unassigned.map(({ item, reason }) => (
              <span key={item.id} className="pill pill-alert">
                {item.name} ({item.volumeL}L) — {reason}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
