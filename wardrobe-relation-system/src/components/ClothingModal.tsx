import React, { useState } from 'react';
import { Plus, Sparkles, Wand2, X } from 'lucide-react';
import { CATEGORY_META_MAP, CATEGORY_METAS, COLOR_SWATCHES } from '../data/presets';
import type {
  ClothingCategory,
  ClothingItem,
  PreferredMethod,
  Season,
  StorageSpace,
} from '../types';
import { formatTodayISO } from '../utils/dateUtils';
import {
  inferBrandFromText,
  inferCategoryFromText,
  inferColorFromText,
  inferSeasonFromText,
  inferVolumeAdjustment,
  parseSingleNaturalSentence,
} from '../utils/smartParser';

interface ClothingModalProps {
  initialItem?: ClothingItem | null;
  spaces: StorageSpace[];
  onSave: (itemData: Omit<ClothingItem, 'id'>, existingId?: string) => void;
  onClose: () => void;
}

export const ClothingModal: React.FC<ClothingModalProps> = ({
  initialItem,
  spaces,
  onSave,
  onClose,
}) => {
  const defaultMeta = CATEGORY_META_MAP['大衣/风衣'];

  const [name, setName] = useState(initialItem?.name ?? '');
  const [category, setCategory] = useState<ClothingCategory>(
    initialItem?.category ?? '大衣/风衣'
  );
  const [price, setPrice] = useState(initialItem ? String(initialItem.price) : '499');
  const [purchaseDate, setPurchaseDate] = useState(
    initialItem?.purchaseDate ?? formatTodayISO()
  );
  const [volumeL, setVolumeL] = useState(
    initialItem ? String(initialItem.volumeL) : String(defaultMeta.defaultVolumeL)
  );
  const [preferredMethod, setPreferredMethod] = useState<PreferredMethod>(
    initialItem?.preferredMethod ?? defaultMeta.defaultMethod
  );
  const [season, setSeason] = useState<Season>(initialItem?.season ?? '四季');
  const [color, setColor] = useState(initialItem?.color ?? '炭黑');
  const [brand, setBrand] = useState(initialItem?.brand ?? '');
  const [notes, setNotes] = useState(initialItem?.notes ?? '');
  const [pinnedSpaceId, setPinnedSpaceId] = useState<string>(
    initialItem?.pinnedSpaceId ?? ''
  );
  const [keepAdding, setKeepAdding] = useState(false);
  const [smartSentence, setSmartSentence] = useState('');
  const [smartAppliedMsg, setSmartAppliedMsg] = useState('');
  const [touchedManualFields, setTouchedManualFields] = useState(false);
  const [error, setError] = useState('');

  const handleSmartFill = () => {
    const parsed = parseSingleNaturalSentence(smartSentence);
    if (!parsed) return;
    setName(parsed.name);
    setCategory(parsed.category);
    setPrice(String(parsed.price));
    setPurchaseDate(parsed.purchaseDate);
    setVolumeL(String(parsed.volumeL));
    setPreferredMethod(parsed.preferredMethod);
    setSeason(parsed.season);
    setColor(parsed.color);
    if (parsed.brand) setBrand(parsed.brand);
    setTouchedManualFields(true);
    setSmartAppliedMsg(
      `已智能提取：${parsed.category} · ${
        parsed.preferredMethod === 'hang'
          ? '挂衣'
          : parsed.preferredMethod === 'fold'
            ? '叠衣'
            : '皆可'
      } · ${parsed.volumeL}L`
    );
  };

  const handleNameSmartPredict = (nextName: string) => {
    setName(nextName);
    if (initialItem || touchedManualFields || nextName.trim().length < 2) return;
    const predictedCat = inferCategoryFromText(nextName);
    if (predictedCat !== '其他') {
      const meta = CATEGORY_META_MAP[predictedCat];
      setCategory(predictedCat);
      setVolumeL(String(inferVolumeAdjustment(nextName, meta.defaultVolumeL)));
      setPreferredMethod(meta.defaultMethod);
      setSeason(inferSeasonFromText(nextName, predictedCat));
    }
    const predictedColor = inferColorFromText(nextName);
    if (predictedColor) setColor(predictedColor);
    const predictedBrand = inferBrandFromText(nextName);
    if (predictedBrand) setBrand(predictedBrand);
  };

  const handleCategoryChange = (nextCategory: ClothingCategory) => {
    setCategory(nextCategory);
    setTouchedManualFields(true);
    if (!initialItem) {
      const meta = CATEGORY_META_MAP[nextCategory];
      setVolumeL(String(meta.defaultVolumeL));
      setPreferredMethod(meta.defaultMethod);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const numericPrice = Number(price);
    const numericVolume = Number(volumeL);

    if (!trimmedName) {
      setError('请输入衣物名称，方便后续查找和识别');
      return;
    }
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      setError('请输入有效的购入价格');
      return;
    }
    if (Number.isNaN(numericVolume) || numericVolume <= 0) {
      setError('占用容积必须大于 0 L');
      return;
    }
    if (!purchaseDate) {
      setError('请选择购入日期');
      return;
    }

    setError('');
    onSave(
      {
        name: trimmedName,
        category,
        price: Math.round(numericPrice * 100) / 100,
        purchaseDate,
        volumeL: Math.round(numericVolume * 10) / 10,
        preferredMethod,
        season,
        color,
        brand: brand.trim() || undefined,
        notes: notes.trim() || undefined,
        pinnedSpaceId: pinnedSpaceId || null,
        lifecycleStatus: initialItem?.lifecycleStatus ?? 'active',
      },
      initialItem?.id
    );

    if (!initialItem && keepAdding) {
      setName('');
      setBrand('');
      setNotes('');
      setSmartSentence('');
      setSmartAppliedMsg('');
      setTouchedManualFields(false);
    } else {
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <div>
            <h2 className="panel-title">
              {initialItem ? '编辑衣物信息' : '录入新衣物'}
            </h2>
            <p className="panel-subtitle">
              支持一句话自然语言自动填表，或输入衣名后自动预测品类、容积与挂/叠方式。
            </p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        {!initialItem && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              background: 'var(--bg-field-soft)',
              marginBottom: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--apple-blue)',
              }}
            >
              <Sparkles size={14} />
              一句话智能填表（直接输入购买记忆即可）
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="例如：去年双十一在优衣库花399买了件藏青羊绒毛衣"
                value={smartSentence}
                onChange={(e) => setSmartSentence(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSmartFill();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSmartFill}
                style={{ borderRadius: 10, padding: '0 14px' }}
              >
                <Wand2 size={14} />
                智能识别
              </button>
            </div>
            {smartAppliedMsg && (
              <div style={{ fontSize: 12, color: 'var(--accent-ok)', fontWeight: 500 }}>
                ✓ {smartAppliedMsg}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field span-2">
              <label>衣物名称 *（输入时自动推断类型与容积）</label>
              <input
                className="input"
                placeholder="例如：藏青双排扣羊毛大衣"
                value={name}
                onChange={(e) => handleNameSmartPredict(e.target.value)}
                autoFocus
              />
            </div>

            <div className="field">
              <label>具体类型 *</label>
              <select
                className="select"
                value={category}
                onChange={(e) =>
                  handleCategoryChange(e.target.value as ClothingCategory)
                }
              >
                {CATEGORY_METAS.map((m) => (
                  <option key={m.category} value={m.category}>
                    {m.category} (建议 {m.defaultVolumeL}L)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>收纳方式 *</label>
              <select
                className="select"
                value={preferredMethod}
                onChange={(e) =>
                  setPreferredMethod(e.target.value as PreferredMethod)
                }
              >
                <option value="hang">挂衣（防止褶皱变形）</option>
                <option value="fold">叠衣（适合针织/休闲）</option>
                <option value="either">挂叠皆可（灵活安排）</option>
              </select>
            </div>

            <div className="field">
              <label>购入价格 (¥) *</label>
              <input
                className="input tabular-nums"
                type="number"
                min="0"
                step="1"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>

            <div className="field">
              <label>购入日期 *</label>
              <input
                className="input tabular-nums"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
                {[
                  { label: '今天', yearsAgo: 0 },
                  { label: '1年前', yearsAgo: 1 },
                  { label: '3年半前', yearsAgo: 3.5 },
                  { label: '5年前', yearsAgo: 5 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="chip"
                    style={{ padding: '2px 7px', fontSize: 11 }}
                    onClick={() => {
                      const d = new Date();
                      d.setMonth(d.getMonth() - Math.round(preset.yearsAgo * 12));
                      setPurchaseDate(formatTodayISO(d));
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>占用容积 (升 L) *</label>
              <input
                className="input tabular-nums"
                type="number"
                min="0.5"
                max="100"
                step="0.5"
                value={volumeL}
                onChange={(e) => setVolumeL(e.target.value)}
              />
            </div>

            <div className="field">
              <label>适用季节</label>
              <select
                className="select"
                value={season}
                onChange={(e) => setSeason(e.target.value as Season)}
              >
                <option value="四季">四季</option>
                <option value="春">春</option>
                <option value="夏">夏</option>
                <option value="秋">秋</option>
                <option value="冬">冬</option>
              </select>
            </div>

            <div className="field">
              <label>主色系</label>
              <select
                className="select"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              >
                {COLOR_SWATCHES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>品牌（选填）</label>
              <input
                className="input"
                placeholder="如 UNIQLO / COS"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </div>

            <div className="field span-2">
              <label>指定收纳空间（默认自动编排）</label>
              <select
                className="select"
                value={pinnedSpaceId}
                onChange={(e) => setPinnedSpaceId(e.target.value)}
              >
                <option value="">✨ 交由系统自动编排（推荐）</option>
                {spaces.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    锁定至：{sp.name}（
                    {sp.supportedMethod === 'hang'
                      ? '挂衣'
                      : sp.supportedMethod === 'fold'
                        ? '叠衣'
                        : '混合'}
                    · {sp.capacityL}L）
                  </option>
                ))}
              </select>
            </div>

            <div className="field span-2" style={{ gridColumn: '1 / -1' }}>
              <label>材质 / 穿着备注（选填）</label>
              <input
                className="input"
                placeholder="例如：真丝不可折叠 / 冬季通勤主力"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <div
              style={{
                marginTop: 12,
                padding: '8px 12px',
                borderRadius: 8,
                background: 'var(--accent-alert-bg)',
                color: 'var(--accent-alert)',
                fontSize: 13,
              }}
            >
              {error}
            </div>
          )}

          <div
            style={{
              marginTop: 18,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            {!initialItem ? (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                  color: 'var(--ink-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={keepAdding}
                  onChange={(e) => setKeepAdding(e.target.checked)}
                />
                保存后继续录入下一件
              </label>
            ) : (
              <span />
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                取消
              </button>
              <button type="submit" className="btn btn-primary">
                <Plus size={16} />
                {initialItem ? '保存修改' : keepAdding ? '保存并继续' : '确认录入'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
