import React, { useState } from 'react';
import {
  AlertTriangle,
  Box,
  Edit3,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Shirt,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  ArrangementResult,
  ArrangementStrategy,
  SpaceMethod,
  StorageSpace,
} from '../types';

interface StorageManagerProps {
  spaces: StorageSpace[];
  arrangement: ArrangementResult;
  strategy: ArrangementStrategy;
  onChangeStrategy: (s: ArrangementStrategy) => void;
  onSaveSpace: (space: Omit<StorageSpace, 'id'>, existingId?: string) => void;
  onDeleteSpace: (id: string) => void;
  onPinSpace: (itemId: string, spaceId: string | null) => void;
}

const SEGMENT_PALETTE = [
  '#007aff',
  '#34c759',
  '#ff9500',
  '#af52de',
  '#32ade6',
  '#ff2d55',
];

export const StorageManager: React.FC<StorageManagerProps> = ({
  spaces,
  arrangement,
  strategy,
  onChangeStrategy,
  onSaveSpace,
  onDeleteSpace,
  onPinSpace,
}) => {
  const [editingSpace, setEditingSpace] = useState<StorageSpace | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [zone, setZone] = useState('主卧衣柜');
  const [supportedMethod, setSupportedMethod] = useState<SpaceMethod>('hang');
  const [lengthCm, setLengthCm] = useState('80');
  const [widthCm, setWidthCm] = useState('58');
  const [heightCm, setHeightCm] = useState('100');
  const [fillRatio, setFillRatio] = useState('0.7');
  const [capacityL, setCapacityL] = useState('45');
  const [priority, setPriority] = useState('1');
  const [dimensionsNote, setDimensionsNote] = useState('');
  const [formError, setFormError] = useState('');

  const lengthNum = Number(lengthCm);
  const widthNum = Number(widthCm);
  const heightNum = Number(heightCm);
  const ratioNum = Number(fillRatio) || 0;
  const hasDims =
    lengthCm.trim() !== '' && widthCm.trim() !== '' && heightCm.trim() !== '';
  const theoryL =
    hasDims && lengthNum > 0 && widthNum > 0 && heightNum > 0
      ? (lengthNum * widthNum * heightNum) / 1000
      : 0;
  const usableL = theoryL > 0 ? (theoryL * ratioNum) / 1 : 0;
  const shortestSide = hasDims ? Math.min(lengthNum, widthNum, heightNum) : 0;
  const shortestLabel =
    hasDims && shortestSide > 0
      ? widthNum === shortestSide
        ? '深'
        : heightNum === shortestSide
          ? '高'
          : '长'
      : '';
  const shortestWarn =
    !hasDims || shortestSide <= 0
      ? ''
      : supportedMethod === 'hang'
        ? widthNum < 45
          ? `最窄的是${shortestLabel}（${shortestSide}cm），太浅，挂衣会挤，容易盖不严`
          : heightNum < 110
            ? `高度只有 ${heightNum}cm，挂长衣会拖到板，短衣可以`
            : ''
        : Math.min(lengthNum, widthNum) < 30
          ? `最窄的是${shortestLabel}（${shortestSide}cm），叠放面太小，衣服码不整齐`
          : heightNum < 15
            ? `太矮（${heightNum}cm），一次只能放一两件`
            : '';

  const openCreateModal = () => {
    setEditingSpace(null);
    setName('');
    setZone('主卧衣柜');
    setSupportedMethod('hang');
    setLengthCm('80');
    setWidthCm('58');
    setHeightCm('100');
    setFillRatio('0.7');
    setCapacityL('45');
    setPriority('1');
    setDimensionsNote('');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (space: StorageSpace) => {
    setEditingSpace(space);
    setName(space.name);
    setZone(space.zone);
    setSupportedMethod(space.supportedMethod);
    setLengthCm(space.lengthCm ? String(space.lengthCm) : '');
    setWidthCm(space.widthCm ? String(space.widthCm) : '');
    setHeightCm(space.heightCm ? String(space.heightCm) : '');
    setFillRatio(space.fillRatio ? String(space.fillRatio) : '0.7');
    setCapacityL(String(space.capacityL));
    setPriority(String(space.priority));
    setDimensionsNote(space.dimensionsNote ?? '');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const prio = Number(priority);
    if (!name.trim()) {
      setFormError('请输入收纳空间名称');
      return;
    }
    const useDims = lengthCm.trim() !== '' || widthCm.trim() !== '' || heightCm.trim() !== '';
    if (useDims) {
      if (!hasDims || Number.isNaN(lengthNum) || Number.isNaN(widthNum) || Number.isNaN(heightNum) || lengthNum <= 0 || widthNum <= 0 || heightNum <= 0) {
        setFormError('长、深、高都要填数，而且要大于 0');
        return;
      }
      if (Number.isNaN(ratioNum) || ratioNum <= 0 || ratioNum > 1) {
        setFormError('能用的比例要在 0 到 1 之间');
        return;
      }
      const rounded = Math.round(usableL * 10) / 10;
      if (rounded <= 0) {
        setFormError('算出来能用的容积太小，检查一下尺寸');
        return;
      }
      onSaveSpace(
        {
          name: name.trim(),
          zone: zone.trim() || '默认区域',
          supportedMethod,
          capacityL: rounded,
          priority: Math.min(5, Math.max(1, prio)),
          dimensionsNote:
            dimensionsNote.trim() ||
            `${lengthNum}×${widthNum}×${heightNum}cm · 最短边${shortestLabel} ${Math.round(shortestSide)}cm`,
          lengthCm: lengthNum,
          widthCm: widthNum,
          heightCm: heightNum,
          fillRatio: ratioNum,
        },
        editingSpace?.id
      );
      setIsModalOpen(false);
      return;
    }
    const cap = Number(capacityL);
    if (Number.isNaN(cap) || cap <= 0) {
      setFormError('容积必须大于 0 L');
      return;
    }
    onSaveSpace(
      {
        name: name.trim(),
        zone: zone.trim() || '默认区域',
        supportedMethod,
        capacityL: Math.round(cap * 10) / 10,
        priority: Math.min(5, Math.max(1, prio)),
        dimensionsNote: dimensionsNote.trim() || undefined,
      },
      editingSpace?.id
    );
    setIsModalOpen(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Control Header */}
      <div className="panel">
        <div className="panel-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="panel-title">
              <Box size={18} color="var(--accent-hang)" />
              收纳空间配置与自动编排
            </h2>
            <p className="panel-subtitle">
              填这个空间的长、深、高，系统算好能装多少，也会提醒你最窄的那边够不够放衣服。
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <select
              className="select"
              style={{ width: 'auto', fontSize: 13 }}
              value={strategy}
              onChange={(e) => onChangeStrategy(e.target.value as ArrangementStrategy)}
            >
              <option value="balanced">策略：均衡匹配（挂叠分离）</option>
              <option value="category_cluster">策略：同品类集中存放</option>
              <option value="compact">策略：高密度紧凑填满</option>
            </select>
            <button className="btn btn-primary" onClick={openCreateModal}>
              <Plus size={16} />
              新增收纳空间
            </button>
          </div>
        </div>
      </div>

      {/* Unassigned Alert */}
      {arrangement.unassigned.length > 0 && (
        <div
          className="panel"
          style={{
            borderColor: 'var(--accent-alert-border)',
            background: 'linear-gradient(180deg, rgba(255, 59, 48, 0.03) 0%, #ffffff 60%)',
          }}
        >
          <div className="panel-header" style={{ marginBottom: 10 }}>
            <h3 className="panel-title" style={{ color: 'var(--accent-alert)' }}>
              <AlertTriangle size={18} />
              空间溢出提醒：{arrangement.unassigned.length} 件衣物暂无法放入
            </h3>
            <span className="pill pill-alert tabular-nums">
              缺口容积约{' '}
              {Number(
                arrangement.unassigned
                  .reduce((s, u) => s + u.item.volumeL, 0)
                  .toFixed(1)
              )}{' '}
              L
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {arrangement.unassigned.map(({ item, reason }) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 12px',
                  borderRadius: 9,
                  background: '#fff',
                  border: '1px solid rgba(197, 68, 46, 0.2)',
                  fontSize: 13,
                }}
              >
                <div>
                  <strong>{item.name}</strong>{' '}
                  <span className="pill pill-neutral">{item.category}</span>{' '}
                  <span className="tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                    ({item.volumeL}L ·{' '}
                    {item.preferredMethod === 'hang'
                      ? '需挂衣'
                      : item.preferredMethod === 'fold'
                        ? '需叠衣'
                        : '挂叠皆可'}
                    )
                  </span>
                </div>
                <div style={{ color: 'var(--accent-alert)', fontSize: 12.5 }}>{reason}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Storage Space Cards Grid */}
      {spaces.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: 44, color: 'var(--ink-muted)' }}>
          尚未配置任何收纳空间，点击右上角「新增收纳空间」开始规划。
        </div>
      ) : (
        <div className="space-grid">
          {arrangement.spaceAllocations.map((alloc) => {
            const { space } = alloc;
            const methodBadgeClass =
              space.supportedMethod === 'hang'
                ? 'pill-hang'
                : space.supportedMethod === 'fold'
                  ? 'pill-fold'
                  : 'pill-hybrid';
            const methodLabel =
              space.supportedMethod === 'hang'
                ? '挂衣区'
                : space.supportedMethod === 'fold'
                  ? '叠衣区'
                  : '挂叠混合';
            const barColor =
              alloc.utilizationPct >= 92
                ? 'var(--accent-alert)'
                : alloc.utilizationPct >= 75
                  ? 'var(--accent-warn)'
                  : space.supportedMethod === 'fold'
                    ? 'var(--accent-fold)'
                    : 'var(--accent-hang)';

            // Group category volumes for multi-segment capacity visualization
            const catVolumes = new Map<string, number>();
            for (const item of alloc.items) {
              catVolumes.set(
                item.category,
                (catVolumes.get(item.category) || 0) + item.volumeL
              );
            }
            const catSegments = Array.from(catVolumes.entries()).sort(
              (a, b) => b[1] - a[1]
            );

            return (
              <div key={space.id} className="space-card">
                <div
                  className="space-blueprint-strip"
                  style={{
                    background:
                      space.supportedMethod === 'hang'
                        ? 'linear-gradient(90deg, #007aff, #5ac8fa)'
                        : space.supportedMethod === 'fold'
                          ? 'linear-gradient(90deg, #af52de, #bf5af2)'
                          : 'linear-gradient(90deg, #32ade6, #34c759)',
                  }}
                />
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15.5 }}>{space.name}</strong>
                      <span className={`pill ${methodBadgeClass}`}>{methodLabel}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                      {space.zone} · 优先级 P{space.priority}
                      {space.lengthCm && space.widthCm && space.heightCm
                        ? ` · ${space.lengthCm}×${space.widthCm}×${space.heightCm}cm · 最短边 ${Math.min(space.lengthCm, space.widthCm, space.heightCm)}cm`
                        : space.dimensionsNote
                          ? ` · ${space.dimensionsNote}`
                          : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => openEditModal(space)}
                      title="编辑空间"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--accent-alert)' }}
                      onClick={() => onDeleteSpace(space.id)}
                      title="删除空间"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Multi-Segment Volume Gauge */}
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12.5,
                      marginBottom: 6,
                    }}
                  >
                    <span className="tabular-nums" style={{ fontWeight: 650 }}>
                      已用 {alloc.usedL} L / {space.capacityL} L（{alloc.utilizationPct}%）
                    </span>
                    <span className="tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                      剩余 {alloc.remainingL} L
                    </span>
                  </div>
                  <div className="progress-track">
                    {catSegments.length > 0 ? (
                      catSegments.map(([catName, vol], idx) => {
                        const pct =
                          space.capacityL > 0
                            ? Math.min(100, (vol / space.capacityL) * 100)
                            : 0;
                        return (
                          <div
                            key={catName}
                            className="progress-fill"
                            title={`${catName}: ${Number(vol.toFixed(1))}L`}
                            style={{
                              width: `${pct}%`,
                              background:
                                alloc.utilizationPct >= 95
                                  ? barColor
                                  : SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length],
                              borderRight: '1px solid rgba(255,255,255,0.65)',
                            }}
                          />
                        );
                      })
                    ) : (
                      <div className="progress-fill" style={{ width: '0%' }} />
                    )}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      marginTop: 8,
                      fontSize: 11.5,
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>共 {alloc.items.length} 件</span>
                    {catSegments.slice(0, 3).map(([catName, vol], idx) => (
                      <span
                        key={catName}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            background: SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length],
                          }}
                        />
                        {catName} {Number(vol.toFixed(1))}L
                      </span>
                    ))}
                  </div>
                </div>

                {/* Packed Items List */}
                <div className="space-items-list">
                  {alloc.items.length === 0 ? (
                    <div
                      style={{
                        padding: '16px 8px',
                        textAlign: 'center',
                        fontSize: 12.5,
                        color: 'var(--ink-muted)',
                        border: '1px dashed var(--border-subtle)',
                        borderRadius: 8,
                      }}
                    >
                      当前空间空闲，暂无编排衣物
                    </div>
                  ) : (
                    alloc.items.map((item) => {
                      const assign = arrangement.assignments[item.id];
                      const actualMethod = assign?.actualMethod ?? 'fold';
                      return (
                        <div key={item.id} className="space-item-row">
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              minWidth: 0,
                            }}
                          >
                            {actualMethod === 'hang' ? (
                              <Shirt size={13} color="var(--accent-hang)" />
                            ) : (
                              <Layers size={13} color="var(--accent-fold)" />
                            )}
                            <span
                              style={{
                                fontWeight: 500,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              title={item.name}
                            >
                              {item.name}
                            </span>
                            {assign?.isPinned && (
                              <span title="已手动锁定在此空间" style={{ display: 'inline-flex' }}>
                                <Lock size={11} color="var(--ink-muted)" />
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              flexShrink: 0,
                            }}
                          >
                            <span className="pill pill-neutral tabular-nums">
                              {item.volumeL}L
                            </span>
                            {assign?.isPinned && (
                              <button
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '2px 5px' }}
                                title="取消手动锁定，恢复自动编排"
                                onClick={() => onPinSpace(item.id, null)}
                              >
                                <Unlock size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Space Modal */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header" style={{ marginBottom: 14 }}>
              <div>
                <h2 className="panel-title">
                  {editingSpace ? '编辑收纳空间' : '新增收纳空间'}
                </h2>
                <p className="panel-subtitle">
                  填长、深、高，系统算出能装多少，也会提醒最窄的那边够不够放。
                </p>
              </div>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setIsModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-grid">
                <div className="field span-2">
                  <label>空间名称 *</label>
                  <input
                    className="input"
                    placeholder="例如：主衣柜 · 右侧挂杆"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoFocus
                  />
                </div>

                <div className="field">
                  <label>所属区域</label>
                  <input
                    className="input"
                    placeholder="主卧衣柜 / 斗柜 / 储物间"
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>收纳方式 *</label>
                  <select
                    className="select"
                    value={supportedMethod}
                    onChange={(e) =>
                      setSupportedMethod(e.target.value as SpaceMethod)
                    }
                  >
                    <option value="hang">挂衣区（仅放挂衣）</option>
                    <option value="fold">叠衣区（仅放叠衣）</option>
                    <option value="hybrid">混合区（挂叠皆可）</option>
                  </select>
                </div>

                <div className="field">
                  <label>长 (厘米) *</label>
                  <input
                    className="input tabular-nums"
                    type="number"
                    min="1"
                    step="1"
                    value={lengthCm}
                    onChange={(e) => setLengthCm(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>深 (厘米) *</label>
                  <input
                    className="input tabular-nums"
                    type="number"
                    min="1"
                    step="1"
                    value={widthCm}
                    onChange={(e) => setWidthCm(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>高 (厘米) *</label>
                  <input
                    className="input tabular-nums"
                    type="number"
                    min="1"
                    step="1"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>能用的比例</label>
                  <select
                    className="select"
                    value={fillRatio}
                    onChange={(e) => setFillRatio(e.target.value)}
                  >
                    <option value="0.5">留一半（50%）</option>
                    <option value="0.7">留三成空（70%，常用）</option>
                    <option value="0.85">留一点（85%）</option>
                    <option value="1">全用满（100%）</option>
                  </select>
                </div>

                <div
                  style={{
                    gridColumn: '1 / -1',
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'var(--field-soft)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 13,
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '4px 18px',
                  }}
                >
                  {hasDims && usableL > 0 ? (
                    <>
                      <span>
                        理论上能装 <strong className="tabular-nums">{theoryL.toFixed(1)} L</strong>
                      </span>
                      <span>
                        真正能用 <strong className="tabular-nums">{usableL.toFixed(1)} L</strong>
                      </span>
                      <span>
                        最窄的那边是<strong> {shortestLabel} {Math.round(shortestSide)}cm</strong>
                      </span>
                    </>
                  ) : (
                    <span style={{ color: 'var(--ink-secondary)' }}>
                      填上长深高，系统自动算好能装多少。老空间没量过尺寸的，把长深高清空，改填下面手动容积。
                    </span>
                  )}
                  {shortestWarn && (
                    <span style={{ color: 'var(--accent-warn)', fontWeight: 600, width: '100%' }}>
                      小提醒：{shortestWarn}
                    </span>
                  )}
                </div>

                <div className="field">
                  <label>手动容积 (老空间没量尺寸才填)</label>
                  <input
                    className="input tabular-nums"
                    type="number"
                    min="1"
                    step="0.5"
                    value={capacityL}
                    onChange={(e) => setCapacityL(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>编排优先级 (1最高)</label>
                  <select
                    className="select"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    <option value="1">P1 · 当季高频首选</option>
                    <option value="2">P2 · 次高频日常区</option>
                    <option value="3">P3 · 普通备用区</option>
                    <option value="4">P4 · 换季储物区</option>
                    <option value="5">P5 · 极少取用封存区</option>
                  </select>
                </div>

                <div className="field span-2" style={{ gridColumn: '1 / -1' }}>
                  <label>尺寸或用途备注（选填）</label>
                  <input
                    className="input"
                    placeholder="例如：宽80 × 深58 × 高140cm"
                    value={dimensionsNote}
                    onChange={(e) => setDimensionsNote(e.target.value)}
                  />
                </div>
              </div>

              {formError && (
                <div
                  style={{
                    marginTop: 12,
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'var(--accent-alert-soft)',
                    color: 'var(--accent-alert)',
                    fontSize: 13,
                  }}
                >
                  {formError}
                </div>
              )}

              <div
                style={{
                  marginTop: 18,
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsModalOpen(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  <RefreshCw size={15} />
                  {editingSpace ? '保存并重新编排' : '创建并自动编排'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
