import React, { useMemo, useState } from 'react';
import {
  Clock,
  Edit3,
  Layers,
  LayoutGrid,
  List,
  Lock,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { CATEGORY_METAS, COLOR_SWATCHES } from '../data/presets';
import type {
  ArrangementResult,
  ClothingItem,
  PreferredMethod,
  StorageSpace,
} from '../types';
import { getOwnershipDuration } from '../utils/dateUtils';
import { parseSingleNaturalSentence } from '../utils/smartParser';

export type AgeFilter = 'all' | 'over3' | 'within3';
export type MethodFilter = 'all' | PreferredMethod;
type SortField = 'date_desc' | 'date_asc' | 'price_desc' | 'volume_desc';

interface ClothingInventoryProps {
  items: ClothingItem[];
  spaces: StorageSpace[];
  arrangement: ArrangementResult;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  methodFilter: MethodFilter;
  onMethodFilterChange: (m: MethodFilter) => void;
  spaceFilter: string;
  onSpaceFilterChange: (s: string) => void;
  ageFilter: AgeFilter;
  onAgeFilterChange: (a: AgeFilter) => void;
  onQuickAddItem: (item: Omit<ClothingItem, 'id'>) => void;
  onEditItem: (item: ClothingItem) => void;
  onDeleteItem: (id: string) => void;
  onPinSpace: (itemId: string, spaceId: string | null) => void;
}

export const ClothingInventory: React.FC<ClothingInventoryProps> = ({
  items,
  spaces,
  arrangement,
  searchQuery,
  onSearchQueryChange,
  methodFilter,
  onMethodFilterChange,
  spaceFilter,
  onSpaceFilterChange,
  ageFilter,
  onAgeFilterChange,
  onQuickAddItem,
  onEditItem,
  onDeleteItem,
  onPinSpace,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortField>('date_desc');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [quickInput, setQuickInput] = useState('');

  const quickPreview = useMemo(
    () => (quickInput.trim() ? parseSingleNaturalSentence(quickInput) : null),
    [quickInput]
  );

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPreview) return;
    onQuickAddItem({
      name: quickPreview.name,
      category: quickPreview.category,
      price: quickPreview.price,
      purchaseDate: quickPreview.purchaseDate,
      volumeL: quickPreview.volumeL,
      preferredMethod: quickPreview.preferredMethod,
      season: quickPreview.season,
      color: quickPreview.color,
      brand: quickPreview.brand,
      notes: quickPreview.notes,
      pinnedSpaceId: null,
      lifecycleStatus: 'active',
    });
    setQuickInput('');
  };

  const spaceMap = useMemo(() => {
    const m = new Map<string, StorageSpace>();
    for (const s of spaces) m.set(s.id, s);
    return m;
  }, [spaces]);

  const swatchMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of COLOR_SWATCHES) m.set(c.name, c.hex);
    return m;
  }, []);

  const activeItems = useMemo(
    () => items.filter((i) => i.lifecycleStatus !== 'retired'),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = activeItems.filter((item) => {
      const assign = arrangement.assignments[item.id];
      const assignedSpace = assign ? spaceMap.get(assign.spaceId) : null;
      const age = getOwnershipDuration(item.purchaseDate);

      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (methodFilter !== 'all' && item.preferredMethod !== methodFilter) {
        return false;
      }
      if (ageFilter === 'over3' && !age.isOverThreeYears) return false;
      if (ageFilter === 'within3' && age.isOverThreeYears) return false;

      if (spaceFilter === 'unassigned') {
        if (assign) return false;
      } else if (spaceFilter !== 'all') {
        if (!assign || assign.spaceId !== spaceFilter) return false;
      }

      if (q) {
        const haystack = [
          item.name,
          item.category,
          item.brand ?? '',
          item.color,
          item.notes ?? '',
          item.season,
          item.purchaseDate,
          assignedSpace?.name ?? '未分配',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'date_desc') return b.purchaseDate.localeCompare(a.purchaseDate);
      if (sortBy === 'date_asc') return a.purchaseDate.localeCompare(b.purchaseDate);
      if (sortBy === 'price_desc') return b.price - a.price;
      return b.volumeL - a.volumeL;
    });

    return list;
  }, [
    activeItems,
    searchQuery,
    categoryFilter,
    methodFilter,
    spaceFilter,
    ageFilter,
    sortBy,
    arrangement,
    spaceMap,
  ]);

  const filteredStats = useMemo(() => {
    return {
      count: filteredItems.length,
      value: filteredItems.reduce((s, i) => s + i.price, 0),
      volumeL: Number(
        filteredItems.reduce((s, i) => s + i.volumeL, 0).toFixed(1)
      ),
    };
  }, [filteredItems]);

  const hasFilters =
    searchQuery.trim() !== '' ||
    categoryFilter !== 'all' ||
    methodFilter !== 'all' ||
    spaceFilter !== 'all' ||
    ageFilter !== 'all';

  return (
    <div className="panel">
      {/* Inline Spotlight Smart Natural-Language Quick Entry */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-secondary)' }}>
          共 {filteredStats.count} 件匹配 · 总额 ¥{filteredStats.value.toLocaleString()} ·
          占用 {filteredStats.volumeL} L
        </span>
        <div className="utility-group">
          <button
            className="btn-icon"
            style={
              viewMode === 'cards'
                ? { background: '#fff', color: 'var(--ink-primary)', boxShadow: 'var(--shadow-xs)' }
                : undefined
            }
            onClick={() => setViewMode('cards')}
            title="画廊卡片视图"
          >
            <LayoutGrid size={14} />
            画廊
          </button>
          <button
            className="btn-icon"
            style={
              viewMode === 'table'
                ? { background: '#fff', color: 'var(--ink-primary)', boxShadow: 'var(--shadow-xs)' }
                : undefined
            }
            onClick={() => setViewMode('table')}
            title="明细表格视图"
          >
            <List size={14} />
            列表
          </button>
        </div>
      </div>

      <form
        onSubmit={handleQuickAddSubmit}
        style={{
          padding: '10px 14px',
          borderRadius: 14,
          background: 'var(--bg-field-soft)',
          border: '1px solid var(--border-subtle)',
          marginBottom: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Sparkles size={16} color="var(--apple-blue)" style={{ flexShrink: 0 }} />
          <input
            className="input"
            style={{ background: '#fff', borderColor: 'transparent' }}
            placeholder="✨ 一句话直接录入（回车即入库并自动编排）：例如“去年双十一优衣库399买的藏青羊绒毛衣”"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={!quickPreview}
            style={{ opacity: quickPreview ? 1 : 0.45 }}
          >
            回车入库
          </button>
        </div>
        {quickPreview && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 6,
              alignItems: 'center',
              fontSize: 12,
              paddingLeft: 24,
            }}
          >
            <span style={{ color: 'var(--ink-secondary)' }}>实时识别：</span>
            <strong style={{ color: 'var(--ink-primary)' }}>{quickPreview.name}</strong>
            <span className="pill pill-neutral">{quickPreview.category}</span>
            <span
              className={`pill ${
                quickPreview.preferredMethod === 'hang'
                  ? 'pill-hang'
                  : quickPreview.preferredMethod === 'fold'
                    ? 'pill-fold'
                    : 'pill-hybrid'
              }`}
            >
              {quickPreview.preferredMethod === 'hang'
                ? '挂衣'
                : quickPreview.preferredMethod === 'fold'
                  ? '叠衣'
                  : '皆可'}{' '}
              · {quickPreview.volumeL}L
            </span>
            <span className="pill pill-neutral tabular-nums">
              ¥{quickPreview.price}
            </span>
            <span className="pill pill-neutral tabular-nums">
              购于 {quickPreview.purchaseDate}
            </span>
            {quickPreview.brand && (
              <span className="pill pill-ok">品牌 {quickPreview.brand}</span>
            )}
          </div>
        )}
      </form>

      {/* Search + Select Filters */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(220px, 1.5fr) repeat(3, minmax(140px, 1fr))',
          gap: 10,
          marginBottom: 12,
        }}
      >
        <div className="global-search-wrap" style={{ width: '100%' }}>
          <Search size={15} />
          <input
            className="global-search-input"
            style={{ width: '100%' }}
            placeholder="自动查找：输入衣名、类型、品牌、空间名..."
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
          />
        </div>

        <select
          className="select"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">全部具体类型</option>
          {CATEGORY_METAS.map((m) => (
            <option key={m.category} value={m.category}>
              {m.category}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={spaceFilter}
          onChange={(e) => onSpaceFilterChange(e.target.value)}
        >
          <option value="all">全部收纳空间</option>
          <option value="unassigned">仅看未编排 ({arrangement.unassigned.length})</option>
          {spaces.map((sp) => (
            <option key={sp.id} value={sp.id}>
              {sp.name}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortField)}
        >
          <option value="date_desc">按购入日期（新 → 旧）</option>
          <option value="date_asc">按购入日期（旧 → 新）</option>
          <option value="price_desc">按购入价格（高 → 低）</option>
          <option value="volume_desc">按占用容积（大 → 小）</option>
        </select>
      </div>

      {/* Quick Filter Chips */}
      <div className="filter-row">
        <button
          className={`chip ${methodFilter === 'all' ? 'active' : ''}`}
          onClick={() => onMethodFilterChange('all')}
        >
          全部方式
        </button>
        <button
          className={`chip ${methodFilter === 'hang' ? 'active' : ''}`}
          onClick={() => onMethodFilterChange('hang')}
        >
          仅挂衣
        </button>
        <button
          className={`chip ${methodFilter === 'fold' ? 'active' : ''}`}
          onClick={() => onMethodFilterChange('fold')}
        >
          仅叠衣
        </button>
        <button
          className={`chip ${methodFilter === 'either' ? 'active' : ''}`}
          onClick={() => onMethodFilterChange('either')}
        >
          挂叠皆可
        </button>
        <span style={{ width: 1, height: 18, background: 'var(--border-subtle)' }} />
        <button
          className={`chip ${ageFilter === 'over3' ? 'active' : ''}`}
          onClick={() => onAgeFilterChange(ageFilter === 'over3' ? 'all' : 'over3')}
        >
          ⏰ 购买超过3年 ({arrangement.summary.overThreeYearsCount})
        </button>
        <button
          className={`chip ${ageFilter === 'within3' ? 'active' : ''}`}
          onClick={() =>
            onAgeFilterChange(ageFilter === 'within3' ? 'all' : 'within3')
          }
        >
          3年内购入
        </button>

        {hasFilters && (
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              onSearchQueryChange('');
              setCategoryFilter('all');
              onMethodFilterChange('all');
              onSpaceFilterChange('all');
              onAgeFilterChange('all');
            }}
          >
            重置筛选
          </button>
        )}

        <span
          className="tabular-nums"
          style={{
            marginLeft: 'auto',
            fontSize: 12.5,
            color: 'var(--ink-secondary)',
          }}
        >
          命中 {filteredStats.count} 件 · 总额 ¥{filteredStats.value.toLocaleString()} ·
          总容积 {filteredStats.volumeL} L
        </span>
      </div>

      {/* Cards or Table */}
      {filteredItems.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '44px 16px',
            color: 'var(--ink-muted)',
          }}
        >
          没有匹配当前查找条件的衣物，请尝试调整搜索词或筛选条件。
        </div>
      ) : viewMode === 'cards' ? (
        <div className="wardrobe-grid">
          {filteredItems.map((item) => {
            const assign = arrangement.assignments[item.id];
            const age = getOwnershipDuration(item.purchaseDate);
            const swatchHex = swatchMap.get(item.color) ?? '#cccccc';
            const assignedSpace = assign ? spaceMap.get(assign.spaceId) : null;

            return (
              <div
                key={item.id}
                className={`garment-card ${age.isOverThreeYears ? 'is-over3' : ''}`}
              >
                {/* Header */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', gap: 10, minWidth: 0 }}>
                    <span
                      className="swatch"
                      style={{
                        width: 16,
                        height: 16,
                        marginTop: 3,
                        background: swatchHex,
                      }}
                      title={item.color}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 650,
                          fontSize: 14.5,
                          lineHeight: 1.35,
                        }}
                      >
                        {item.name}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {item.category}
                        {item.brand ? ` · ${item.brand}` : ''} · {item.season}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '4px 6px' }}
                      onClick={() => onEditItem(item)}
                      title="编辑"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '4px 6px', color: 'var(--accent-alert)' }}
                      onClick={() => onDeleteItem(item.id)}
                      title="删除"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Metrics Strip */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 11px',
                    borderRadius: 10,
                    background: 'var(--bg-field)',
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        fontWeight: 600,
                        color:
                          item.preferredMethod === 'hang'
                            ? 'var(--accent-hang)'
                            : item.preferredMethod === 'fold'
                              ? 'var(--accent-fold)'
                              : 'var(--accent-hybrid)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      {item.preferredMethod === 'hang' ? (
                        <Shirt size={13} />
                      ) : (
                        <Layers size={13} />
                      )}
                      {item.preferredMethod === 'hang'
                        ? '挂衣'
                        : item.preferredMethod === 'fold'
                          ? '叠衣'
                          : '皆可'}
                    </span>
                    <span style={{ color: 'var(--ink-muted)' }}>·</span>
                    <span className="tabular-nums">{item.volumeL} L</span>
                  </div>
                  <span className="tabular-nums" style={{ fontWeight: 700, fontSize: 13.5 }}>
                    ¥{item.price.toLocaleString()}
                  </span>
                </div>

                {/* Purchase Date + Age */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 12,
                  }}
                >
                  <span className="tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                    购于 {item.purchaseDate}
                  </span>
                  {age.isOverThreeYears ? (
                    <span className="pill pill-alert">
                      <Clock size={11} /> {age.label} · 超3年
                    </span>
                  ) : (
                    <span style={{ color: 'var(--ink-muted)' }}>已购 {age.label}</span>
                  )}
                </div>

                {item.notes && (
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--ink-secondary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={item.notes}
                  >
                    {item.notes}
                  </div>
                )}

                {/* Space Selector */}
                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: 8,
                    borderTop: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <select
                    className="select"
                    style={{ padding: '6px 8px', fontSize: 12 }}
                    value={item.pinnedSpaceId ?? ''}
                    onChange={(e) => onPinSpace(item.id, e.target.value || null)}
                  >
                    <option value="">
                      {assignedSpace
                        ? `✨ 自动编排 → ${assignedSpace.name}`
                        : '⚠ 未编排（容积不足或无匹配空间）'}
                    </option>
                    {spaces.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        📌 锁定至：{sp.name}
                      </option>
                    ))}
                  </select>
                  {item.pinnedSpaceId && (
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '5px 7px' }}
                      title="解除锁定"
                      onClick={() => onPinSpace(item.id, null)}
                    >
                      <Unlock size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>衣物名称 & 细节</th>
                <th>具体类型</th>
                <th>收纳偏好 / 容积</th>
                <th>购入价格</th>
                <th>购入日期 & 持有时长</th>
                <th>自动编排空间（可手动锁定）</th>
                <th style={{ textAlign: 'right' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const assign = arrangement.assignments[item.id];
                const age = getOwnershipDuration(item.purchaseDate);
                const swatchHex = swatchMap.get(item.color) ?? '#cccccc';

                return (
                  <tr key={item.id} className={age.isOverThreeYears ? 'row-over3' : ''}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          className="swatch"
                          style={{ background: swatchHex }}
                          title={item.color}
                        />
                        <div>
                          <div style={{ fontWeight: 600 }}>{item.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                            {[item.brand, item.season, item.notes]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="pill pill-neutral">{item.category}</span>
                    </td>

                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          className={`pill ${
                            item.preferredMethod === 'hang'
                              ? 'pill-hang'
                              : item.preferredMethod === 'fold'
                                ? 'pill-fold'
                                : 'pill-hybrid'
                          }`}
                        >
                          {item.preferredMethod === 'hang' ? (
                            <>
                              <Shirt size={11} /> 挂衣
                            </>
                          ) : item.preferredMethod === 'fold' ? (
                            <>
                              <Layers size={11} /> 叠衣
                            </>
                          ) : (
                            '挂叠皆可'
                          )}
                        </span>
                        <span
                          className="tabular-nums"
                          style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}
                        >
                          {item.volumeL} L
                        </span>
                      </div>
                    </td>

                    <td className="tabular-nums" style={{ fontWeight: 600 }}>
                      ¥{item.price.toLocaleString()}
                    </td>

                    <td>
                      <div className="tabular-nums" style={{ fontSize: 13 }}>
                        {item.purchaseDate}
                      </div>
                      <div style={{ marginTop: 3 }}>
                        <span
                          className={`pill ${
                            age.isOverThreeYears ? 'pill-alert' : 'pill-neutral'
                          }`}
                        >
                          <Clock size={11} />
                          {age.label}
                          {age.isOverThreeYears ? ' · 超3年' : ''}
                        </span>
                      </div>
                    </td>

                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <select
                            className="select"
                            style={{ padding: '5px 8px', fontSize: 12.5, maxWidth: 215 }}
                            value={item.pinnedSpaceId ?? ''}
                            onChange={(e) =>
                              onPinSpace(item.id, e.target.value || null)
                            }
                          >
                            <option value="">
                              {assign
                                ? `✨ 自动：${spaceMap.get(assign.spaceId)?.name ?? ''}`
                                : '✨ 自动编排（暂无合适空间）'}
                            </option>
                            {spaces.map((sp) => (
                              <option key={sp.id} value={sp.id}>
                                📌 锁定：{sp.name}
                              </option>
                            ))}
                          </select>

                          {item.pinnedSpaceId && (
                            <button
                              className="btn btn-ghost btn-sm"
                              title="解除锁定，恢复自动编排"
                              onClick={() => onPinSpace(item.id, null)}
                            >
                              <Unlock size={13} />
                            </button>
                          )}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                          {assign ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              {assign.isPinned && <Lock size={10} />}
                              {assign.reason}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--accent-alert)' }}>
                              空间容量不足或方式不匹配
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => onEditItem(item)}
                        title="编辑"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--accent-alert)' }}
                        onClick={() => onDeleteItem(item.id)}
                        title="彻底删除"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
