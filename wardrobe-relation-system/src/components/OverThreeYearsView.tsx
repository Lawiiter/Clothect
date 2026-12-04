import React, { useMemo, useState } from 'react';
import {
  ArchiveRestore,
  CheckCircle2,
  Clock,
  HelpCircle,
  Layers,
  Shirt,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ArrangementResult,
  ClothingItem,
  LifecycleStatus,
  StorageSpace,
} from '../types';
import { formatTodayISO, getOwnershipDuration } from '../utils/dateUtils';

interface OverThreeYearsViewProps {
  items: ClothingItem[];
  spaces: StorageSpace[];
  arrangement: ArrangementResult;
  onUpdateLifecycle: (id: string, status: LifecycleStatus) => void;
  onBatchRetireReview: () => void;
}

type FilterStatus = 'all_active' | 'review' | 'active' | 'retired';

export const OverThreeYearsView: React.FC<OverThreeYearsViewProps> = ({
  items,
  spaces,
  arrangement,
  onUpdateLifecycle,
  onBatchRetireReview,
}) => {
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all_active');
  const [thresholdYears, setThresholdYears] = useState<number>(3);

  const spaceMap = useMemo(() => {
    const m = new Map<string, StorageSpace>();
    for (const s of spaces) m.set(s.id, s);
    return m;
  }, [spaces]);

  const overThresholdAll = useMemo(() => {
    return items
      .map((item) => ({
        item,
        duration: getOwnershipDuration(item.purchaseDate, new Date(), thresholdYears),
      }))
      .filter(({ duration }) => duration.isOverThreeYears)
      .sort((a, b) => a.item.purchaseDate.localeCompare(b.item.purchaseDate));
  }, [items, thresholdYears]);

  const activeOverItems = useMemo(
    () => overThresholdAll.filter(({ item }) => item.lifecycleStatus !== 'retired'),
    [overThresholdAll]
  );

  const reviewItems = useMemo(
    () => overThresholdAll.filter(({ item }) => item.lifecycleStatus === 'review'),
    [overThresholdAll]
  );

  const retiredOverItems = useMemo(
    () => overThresholdAll.filter(({ item }) => item.lifecycleStatus === 'retired'),
    [overThresholdAll]
  );

  const displayedItems = useMemo(() => {
    if (statusFilter === 'all_active') return activeOverItems;
    if (statusFilter === 'review') return reviewItems;
    if (statusFilter === 'active') {
      return overThresholdAll.filter(({ item }) => item.lifecycleStatus === 'active');
    }
    return retiredOverItems;
  }, [statusFilter, activeOverItems, reviewItems, overThresholdAll, retiredOverItems]);

  const stats = useMemo(() => {
    let totalValue = 0;
    let totalVolumeL = 0;
    let hangVolumeL = 0;
    let foldVolumeL = 0;

    for (const { item } of activeOverItems) {
      totalValue += item.price;
      totalVolumeL += item.volumeL;
      const assign = arrangement.assignments[item.id];
      const method = assign
        ? assign.actualMethod
        : item.preferredMethod === 'hang'
          ? 'hang'
          : 'fold';
      if (method === 'hang') hangVolumeL += item.volumeL;
      else foldVolumeL += item.volumeL;
    }

    return {
      count: activeOverItems.length,
      reviewCount: reviewItems.length,
      retiredCount: retiredOverItems.length,
      totalValue,
      totalVolumeL: Number(totalVolumeL.toFixed(1)),
      hangVolumeL: Number(hangVolumeL.toFixed(1)),
      foldVolumeL: Number(foldVolumeL.toFixed(1)),
    };
  }, [activeOverItems, reviewItems, retiredOverItems, arrangement]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Summary Header */}
      <div
        className="panel"
        style={{
          borderColor: 'var(--accent-alert-border)',
          background: 'linear-gradient(180deg, rgba(255, 59, 48, 0.035) 0%, #ffffff 65%)',
        }}
      >
        <div className="panel-header">
          <div>
            <h2 className="panel-title" style={{ color: 'var(--accent-alert)' }}>
              <Clock size={18} />
              购买超过 {thresholdYears} 年的衣物管理清单
            </h2>
            <p className="panel-subtitle">
              以当前日期（{formatTodayISO()}）为基准自动筛查老旧衣物，量化沉没成本与可释放的挂衣/叠衣容积，清理后自动重排衣橱。
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              年限阈值：
            </label>
            <select
              className="select"
              style={{ width: 'auto', fontSize: 13 }}
              value={thresholdYears}
              onChange={(e) => setThresholdYears(Number(e.target.value))}
            >
              <option value={2}>超过 2 年</option>
              <option value={3}>超过 3 年（默认）</option>
              <option value={4}>超过 4 年</option>
              <option value={5}>超过 5 年</option>
            </select>
            {stats.reviewCount > 0 && (
              <button
                className="btn btn-danger-soft"
                onClick={onBatchRetireReview}
              >
                <Sparkles size={15} />
                一键清理 {stats.reviewCount} 件「待处理」衣物
              </button>
            )}
          </div>
        </div>

        {/* Impact Mini Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 12,
          }}
        >
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 10,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
              在橱超 {thresholdYears} 年衣物
            </div>
            <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
              {stats.count} 件
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              其中 {stats.reviewCount} 件标为待处理
            </div>
          </div>

          <div
            style={{
              padding: '12px 14px',
              borderRadius: 10,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
              累计购入金额
            </div>
            <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
              ¥{stats.totalValue.toLocaleString()}
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              可直观评估长期单品性价比
            </div>
          </div>

          <div
            style={{
              padding: '12px 14px',
              borderRadius: 10,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
              当前占用收纳容积（可释放）
            </div>
            <div
              className="tabular-nums"
              style={{
                fontSize: 22,
                fontWeight: 700,
                marginTop: 4,
                color: 'var(--accent-hang)',
              }}
            >
              {stats.totalVolumeL} L
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              挂衣 {stats.hangVolumeL}L · 叠衣 {stats.foldVolumeL}L
            </div>
          </div>
        </div>
      </div>

      {/* Filter & List Panel */}
      <div className="panel">
        <div className="filter-row" style={{ marginBottom: 16 }}>
          <button
            className={`chip ${statusFilter === 'all_active' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all_active')}
          >
            全部在橱超期 ({stats.count})
          </button>
          <button
            className={`chip ${statusFilter === 'review' ? 'active' : ''}`}
            onClick={() => setStatusFilter('review')}
          >
            待处理/待断舍离 ({stats.reviewCount})
          </button>
          <button
            className={`chip ${statusFilter === 'active' ? 'active' : ''}`}
            onClick={() => setStatusFilter('active')}
          >
            继续保留中 ({stats.count - stats.reviewCount})
          </button>
          <button
            className={`chip ${statusFilter === 'retired' ? 'active' : ''}`}
            onClick={() => setStatusFilter('retired')}
          >
            已清理归档 ({stats.retiredCount})
          </button>
        </div>

        {displayedItems.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '44px 16px',
              color: 'var(--ink-muted)',
            }}
          >
            当前分类下没有购买超过 {thresholdYears} 年的衣物。
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>衣物名称 & 备注</th>
                  <th>类型 / 容积</th>
                  <th>购入日期 & 持有时长</th>
                  <th>购入价 / 年均成本</th>
                  <th>当前收纳去向</th>
                  <th>当前状态</th>
                  <th style={{ textAlign: 'right' }}>断舍离决策</th>
                </tr>
              </thead>
              <tbody>
                {displayedItems.map(({ item, duration }) => {
                  const assign = arrangement.assignments[item.id];
                  const space = assign ? spaceMap.get(assign.spaceId) : null;
                  const exactYears = Math.max(1, duration.totalDays / 365);
                  const annualCost = Math.round(item.price / exactYears);

                  return (
                    <tr key={item.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          {[item.brand, item.season, item.notes]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </td>

                      <td>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <span className="pill pill-neutral">{item.category}</span>
                          <span className="tabular-nums" style={{ fontSize: 12.5 }}>
                            {item.volumeL}L
                          </span>
                        </div>
                      </td>

                      <td>
                        <div className="tabular-nums">{item.purchaseDate}</div>
                        <span className="pill pill-alert" style={{ marginTop: 3 }}>
                          已购 {duration.label}
                        </span>
                      </td>

                      <td className="tabular-nums">
                        <div style={{ fontWeight: 600 }}>¥{item.price.toLocaleString()}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          约 ¥{annualCost}/年
                        </div>
                      </td>

                      <td>
                        {item.lifecycleStatus === 'retired' ? (
                          <span className="pill pill-neutral">已移出衣橱（已释放 {item.volumeL}L）</span>
                        ) : assign && space ? (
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
                            {space.name}
                          </span>
                        ) : (
                          <span className="pill pill-alert">未编排</span>
                        )}
                      </td>

                      <td>
                        {item.lifecycleStatus === 'active' && (
                          <span className="pill pill-ok">保留穿用</span>
                        )}
                        {item.lifecycleStatus === 'review' && (
                          <span className="pill pill-warn">待处理</span>
                        )}
                        {item.lifecycleStatus === 'retired' && (
                          <span className="pill pill-neutral">已清理</span>
                        )}
                      </td>

                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {item.lifecycleStatus !== 'active' && (
                            <button
                              className="btn btn-sm btn-secondary"
                              onClick={() => onUpdateLifecycle(item.id, 'active')}
                              title="恢复并保留在衣橱中"
                            >
                              {item.lifecycleStatus === 'retired' ? (
                                <ArchiveRestore size={13} />
                              ) : (
                                <CheckCircle2 size={13} />
                              )}
                              保留
                            </button>
                          )}
                          {item.lifecycleStatus === 'active' && (
                            <button
                              className="btn btn-sm btn-secondary"
                              onClick={() => onUpdateLifecycle(item.id, 'review')}
                              title="标记为待处理评估"
                            >
                              <HelpCircle size={13} />
                              待处理
                            </button>
                          )}
                          {item.lifecycleStatus !== 'retired' && (
                            <button
                              className="btn btn-sm btn-danger-soft"
                              onClick={() => onUpdateLifecycle(item.id, 'retired')}
                              title="确认清理并释放收纳容积"
                            >
                              <Trash2 size={13} />
                              清理释放空间
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
