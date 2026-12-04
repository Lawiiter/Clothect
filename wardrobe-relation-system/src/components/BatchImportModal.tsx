import React, { useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  FileSpreadsheet,
  Plus,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CATEGORY_META_MAP, CATEGORY_METAS } from '../data/presets';
import type {
  ClothingCategory,
  ClothingItem,
  PreferredMethod,
  Season,
} from '../types';
import { formatTodayISO } from '../utils/dateUtils';
import {
  buildClothingCsvTemplate,
  inferBrandFromText,
  inferCategoryFromText,
  inferColorFromText,
  inferSeasonFromText,
  inferVolumeAdjustment,
  parseBatchTextToDrafts,
  type ParsedDraftRow,
} from '../utils/smartParser';

interface BatchImportModalProps {
  onImportItems: (
    newItems: Array<Omit<ClothingItem, 'id'>>,
    replaceExisting: boolean
  ) => void;
  onClose: () => void;
}

type EntryMode = 'smart' | 'grid' | 'starter';

interface StarterTemplateItem {
  key: string;
  name: string;
  category: ClothingCategory;
  price: number;
  purchaseDate: string;
  season: Season;
  checked: boolean;
}

function shiftYearsISO(yearsAgo: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - yearsAgo);
  return formatTodayISO(d);
}

const SAMPLE_SPOKEN = `去年双十一在优衣库花399买了件藏青羊绒毛衣
21年秋天买的ZARA卡其色风衣1200元
三年前入的COS黑色西装外套 1580块
前天刚买的白色纯棉短袖T恤 99元`;

const SAMPLE_ORDER = `2022-11-11 20:14:22
【冬季新款】波司登极寒长款黑羽绒服女加厚保暖
颜色分类：炭黑；尺码：M
实付款 ￥1899.00
交易成功

2024-05-18 14:09:10
MUJI无印良品 牛津纺免烫白衬衫
颜色分类：象牙白
实付款 ￥298.00
已签收`;

const SAMPLE_EXCEL = `驼色双面呢大衣, 大衣/风衣, 2680, 2022-11-12, 挂衣, 13
复古水洗直筒牛仔裤, 牛仔裤/长裤, 599, 2023-08-15, 叠衣, 4.5`;

function makeStarterTemplates(): StarterTemplateItem[] {
  return [
    {
      key: 's1',
      name: '基础纯棉短袖T恤',
      category: 'T恤/打底衫',
      price: 129,
      purchaseDate: shiftYearsISO(0),
      season: '夏',
      checked: true,
    },
    {
      key: 's2',
      name: '通勤免烫白衬衫',
      category: '衬衫/雪纺',
      price: 359,
      purchaseDate: shiftYearsISO(1),
      season: '四季',
      checked: true,
    },
    {
      key: 's3',
      name: '直筒水洗牛仔长裤',
      category: '牛仔裤/长裤',
      price: 499,
      purchaseDate: shiftYearsISO(2),
      season: '四季',
      checked: true,
    },
    {
      key: 's4',
      name: '经典羊毛呢大衣',
      category: '大衣/风衣',
      price: 1980,
      purchaseDate: shiftYearsISO(4),
      season: '冬',
      checked: true,
    },
    {
      key: 's5',
      name: '保暖长款羽绒服',
      category: '羽绒服/棉服',
      price: 1599,
      purchaseDate: shiftYearsISO(1),
      season: '冬',
      checked: true,
    },
    {
      key: 's6',
      name: '柔软羊绒套头毛衣',
      category: '针织衫/毛衣',
      price: 780,
      purchaseDate: shiftYearsISO(3),
      season: '冬',
      checked: false,
    },
    {
      key: 's7',
      name: '休闲重磅连帽卫衣',
      category: '卫衣/运动衫',
      price: 389,
      purchaseDate: shiftYearsISO(1),
      season: '秋',
      checked: false,
    },
    {
      key: 's8',
      name: '日常通勤西装外套',
      category: '西装/外套',
      price: 980,
      purchaseDate: shiftYearsISO(2),
      season: '春',
      checked: false,
    },
    {
      key: 's9',
      name: '高腰垂感西装阔腿裤',
      category: '西裤/垂感裤',
      price: 420,
      purchaseDate: shiftYearsISO(1),
      season: '四季',
      checked: false,
    },
    {
      key: 's10',
      name: '纯棉舒适家居服套装',
      category: '家居服/贴身衣物',
      price: 239,
      purchaseDate: shiftYearsISO(0),
      season: '四季',
      checked: false,
    },
  ];
}

function makeEmptyRow(): ParsedDraftRow {
  const meta = CATEGORY_META_MAP['衬衫/雪纺'];
  return {
    name: '',
    category: meta.category,
    price: 299,
    purchaseDate: formatTodayISO(),
    volumeL: meta.defaultVolumeL,
    preferredMethod: meta.defaultMethod,
    season: '四季',
    color: '炭黑',
  };
}

export const BatchImportModal: React.FC<BatchImportModalProps> = ({
  onImportItems,
  onClose,
}) => {
  const [mode, setMode] = useState<EntryMode>('smart');
  const [replaceExisting, setReplaceExisting] = useState(false);

  // Mode 1: Smart NLP & Order Paste
  const [rawText, setRawText] = useState(SAMPLE_SPOKEN);
  const [parsedPreview, setParsedPreview] = useState<ParsedDraftRow[]>(() =>
    parseBatchTextToDrafts(SAMPLE_SPOKEN)
  );

  // Mode 2: Spreadsheet-like Quick Grid with Live Name Prediction
  const [gridRows, setGridRows] = useState<ParsedDraftRow[]>([
    makeEmptyRow(),
    {
      ...makeEmptyRow(),
      category: '大衣/风衣',
      volumeL: CATEGORY_META_MAP['大衣/风衣'].defaultVolumeL,
      preferredMethod: 'hang',
      price: 1299,
      purchaseDate: shiftYearsISO(4),
    },
    {
      ...makeEmptyRow(),
      category: '针织衫/毛衣',
      volumeL: CATEGORY_META_MAP['针织衫/毛衣'].defaultVolumeL,
      preferredMethod: 'fold',
      price: 499,
    },
  ]);

  // Mode 3: Starter Checklist
  const [starterList, setStarterList] = useState<StarterTemplateItem[]>(
    makeStarterTemplates
  );

  const [errorMsg, setErrorMsg] = useState('');

  // Smart Text Handlers
  const handleParseText = (textToParse: string) => {
    setRawText(textToParse);
    setParsedPreview(parseBatchTextToDrafts(textToParse));
  };

  const updatePreviewRow = (index: number, patch: Partial<ParsedDraftRow>) => {
    setParsedPreview((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, ...patch };
        if (patch.category && patch.category !== row.category) {
          const meta = CATEGORY_META_MAP[patch.category];
          next.volumeL = meta.defaultVolumeL;
          next.preferredMethod = meta.defaultMethod;
        }
        return next;
      })
    );
  };

  // Grid Handlers with live category/color/brand prediction
  const updateGridRow = (index: number, patch: Partial<ParsedDraftRow>) => {
    setGridRows((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, ...patch };
        if (patch.name !== undefined && patch.name.trim().length >= 2) {
          const predCat = inferCategoryFromText(patch.name);
          if (predCat !== '其他') {
            const meta = CATEGORY_META_MAP[predCat];
            next.category = predCat;
            next.volumeL = inferVolumeAdjustment(patch.name, meta.defaultVolumeL);
            next.preferredMethod = meta.defaultMethod;
            next.season = inferSeasonFromText(patch.name, predCat);
          }
          next.color = inferColorFromText(patch.name);
          const brand = inferBrandFromText(patch.name);
          if (brand) next.brand = brand;
        } else if (patch.category && patch.category !== row.category) {
          const meta = CATEGORY_META_MAP[patch.category];
          next.volumeL = meta.defaultVolumeL;
          next.preferredMethod = meta.defaultMethod;
        }
        return next;
      })
    );
  };

  const handleDuplicateGridRow = (index: number) => {
    setGridRows((prev) => {
      const copy = [...prev];
      copy.splice(index + 1, 0, { ...prev[index] });
      return copy;
    });
  };

  const handleDeleteGridRow = (index: number) => {
    setGridRows((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)
    );
  };

  const handleDownloadCsvTemplate = () => {
    const csv = buildClothingCsvTemplate();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '衣物批量录入模板.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      handleParseText(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Final Submit
  const handleConfirm = () => {
    setErrorMsg('');
    let draftsToCommit: ParsedDraftRow[] = [];

    if (mode === 'smart') {
      draftsToCommit = parsedPreview.filter((r) => r.name.trim().length > 0);
      if (draftsToCommit.length === 0) {
        setErrorMsg('未能识别出有效衣物，请检查上方文本或点击示例体验');
        return;
      }
    } else if (mode === 'grid') {
      draftsToCommit = gridRows.filter((r) => r.name.trim().length > 0);
      if (draftsToCommit.length === 0) {
        setErrorMsg('请至少填写一件衣物的名称');
        return;
      }
    } else {
      const checked = starterList.filter((s) => s.checked && s.name.trim());
      if (checked.length === 0) {
        setErrorMsg('请至少勾选一件常用衣物');
        return;
      }
      draftsToCommit = checked.map((s) => {
        const meta = CATEGORY_META_MAP[s.category];
        return {
          name: s.name.trim(),
          category: s.category,
          price: s.price,
          purchaseDate: s.purchaseDate,
          volumeL: meta.defaultVolumeL,
          preferredMethod: meta.defaultMethod,
          season: s.season,
          color: '炭黑',
        };
      });
    }

    const payloads: Array<Omit<ClothingItem, 'id'>> = draftsToCommit.map((d) => ({
      name: d.name.trim(),
      category: d.category,
      price: Math.max(0, Number(d.price) || 0),
      purchaseDate: d.purchaseDate || formatTodayISO(),
      volumeL: Math.max(0.5, Number(d.volumeL) || 3),
      preferredMethod: d.preferredMethod,
      season: d.season,
      color: d.color || '炭黑',
      brand: d.brand,
      notes: d.notes,
      pinnedSpaceId: null,
      lifecycleStatus: 'active',
    }));

    onImportItems(payloads, replaceExisting);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 980 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <div>
            <h2 className="panel-title">
              <Sparkles size={18} color="var(--apple-blue)" />
              智能批量录入与订单提取
            </h2>
            <p className="panel-subtitle">
              直接用大白话描述、粘贴淘宝/京东订单记录、或贴入 Excel 数据，系统自动提取品牌、颜色、类型、价格、日期与容积。
            </p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="tabs" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`tab-btn ${mode === 'smart' ? 'active' : ''}`}
            onClick={() => setMode('smart')}
          >
            <Sparkles size={14} />
            一句话 / 电商订单智能解析
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'grid' ? 'active' : ''}`}
            onClick={() => setMode('grid')}
          >
            <Table2 size={14} />
            表格极速连录（输入衣名自动预测）
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'starter' ? 'active' : ''}`}
            onClick={() => setMode('starter')}
          >
            <CheckSquare size={14} />
            常见基础款一键勾选
          </button>
        </div>

        {/* MODE 1: Smart NLP & Order Paste */}
        {mode === 'smart' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                  一键填入示例：
                </span>
                <button
                  type="button"
                  className="chip"
                  onClick={() => handleParseText(SAMPLE_SPOKEN)}
                >
                  口语连录
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => handleParseText(SAMPLE_ORDER)}
                >
                  淘宝/京东订单粘贴
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => handleParseText(SAMPLE_EXCEL)}
                >
                  Excel / CSV 格式
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={handleDownloadCsvTemplate}
                >
                  <Download size={13} />
                  CSV 模板
                </button>
                <label className="btn btn-sm btn-secondary" style={{ cursor: 'pointer' }}>
                  <Upload size={13} />
                  导入 CSV
                  <input
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    style={{ display: 'none' }}
                    onChange={handleCsvUpload}
                  />
                </label>
              </div>
            </div>

            <textarea
              className="input"
              rows={5}
              style={{ fontSize: 13, resize: 'vertical', lineHeight: 1.6 }}
              value={rawText}
              onChange={(e) => handleParseText(e.target.value)}
              placeholder={`随便写或直接复制购物订单，例如：\n去年双十一在优衣库花399买了件藏青羊绒毛衣\n三年前买的COS黑色西装外套 1580元\n或直接把淘宝订单页的文字复制粘贴到这里...`}
            />

            <div
              style={{
                background: 'var(--bg-field-soft)',
                borderRadius: 14,
                padding: 12,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  <FileSpreadsheet size={14} color="var(--apple-blue)" />
                  智能识别结果预览（共 {parsedPreview.length} 件 · 可直接在下方微调）
                </span>
              </div>

              {parsedPreview.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', padding: '12px 4px' }}>
                  请在上方输入描述或粘贴订单文字...
                </div>
              ) : (
                <div className="table-wrap" style={{ maxHeight: 240, overflowY: 'auto', background: '#fff' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ minWidth: 165 }}>衣物名称</th>
                        <th style={{ minWidth: 130 }}>识别类型</th>
                        <th style={{ width: 90 }}>价格(¥)</th>
                        <th style={{ width: 135 }}>购入日期</th>
                        <th style={{ width: 95 }}>挂/叠</th>
                        <th style={{ width: 70 }}>容积L</th>
                        <th style={{ width: 42 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedPreview.map((row, idx) => (
                        <tr key={idx}>
                          <td>
                            <input
                              className="input"
                              style={{ padding: '5px 8px', fontSize: 12.5 }}
                              value={row.name}
                              onChange={(e) =>
                                updatePreviewRow(idx, { name: e.target.value })
                              }
                            />
                            {(row.brand || row.color) && (
                              <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                                {[row.brand, row.color, row.season].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td>
                            <select
                              className="select"
                              style={{ padding: '5px 7px', fontSize: 12.5 }}
                              value={row.category}
                              onChange={(e) =>
                                updatePreviewRow(idx, {
                                  category: e.target.value as ClothingCategory,
                                })
                              }
                            >
                              {CATEGORY_METAS.map((m) => (
                                <option key={m.category} value={m.category}>
                                  {m.category}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <input
                              className="input tabular-nums"
                              style={{ padding: '5px 7px', fontSize: 12.5 }}
                              type="number"
                              min="0"
                              value={row.price}
                              onChange={(e) =>
                                updatePreviewRow(idx, { price: Number(e.target.value) })
                              }
                            />
                          </td>
                          <td>
                            <input
                              className="input tabular-nums"
                              style={{ padding: '5px 7px', fontSize: 12 }}
                              type="date"
                              value={row.purchaseDate}
                              onChange={(e) =>
                                updatePreviewRow(idx, { purchaseDate: e.target.value })
                              }
                            />
                          </td>
                          <td>
                            <select
                              className="select"
                              style={{ padding: '5px 7px', fontSize: 12 }}
                              value={row.preferredMethod}
                              onChange={(e) =>
                                updatePreviewRow(idx, {
                                  preferredMethod: e.target.value as PreferredMethod,
                                })
                              }
                            >
                              <option value="hang">挂衣</option>
                              <option value="fold">叠衣</option>
                              <option value="either">皆可</option>
                            </select>
                          </td>
                          <td>
                            <input
                              className="input tabular-nums"
                              style={{ padding: '5px 7px', fontSize: 12.5 }}
                              type="number"
                              min="0.5"
                              step="0.5"
                              value={row.volumeL}
                              onChange={(e) =>
                                updatePreviewRow(idx, { volumeL: Number(e.target.value) })
                              }
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: 'var(--accent-alert)', padding: '4px 6px' }}
                              onClick={() =>
                                setParsedPreview((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODE 2: Quick Grid with Live Prediction */}
        {mode === 'grid' && (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
                fontSize: 12.5,
                color: 'var(--ink-secondary)',
              }}
            >
              <span>
                只需输入「衣物名称」，系统实时预测类型、品牌、颜色、挂/叠方式与容积 (L)。
              </span>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setGridRows((prev) => [...prev, makeEmptyRow()])}
              >
                <Plus size={14} />
                增加一行
              </button>
            </div>

            <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ minWidth: 175 }}>衣物名称 *（自动预测）</th>
                    <th style={{ minWidth: 140 }}>具体类型</th>
                    <th style={{ width: 95 }}>价格(¥)</th>
                    <th style={{ width: 140 }}>购入日期</th>
                    <th style={{ width: 100 }}>收纳方式</th>
                    <th style={{ width: 75 }}>容积(L)</th>
                    <th style={{ width: 80 }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {gridRows.map((row, idx) => (
                    <tr key={idx}>
                      <td>
                        <input
                          className="input"
                          style={{ padding: '6px 8px', fontSize: 13 }}
                          placeholder="如：COS黑色长款大衣"
                          value={row.name}
                          onChange={(e) =>
                            updateGridRow(idx, { name: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <select
                          className="select"
                          style={{ padding: '6px 8px', fontSize: 13 }}
                          value={row.category}
                          onChange={(e) =>
                            updateGridRow(idx, {
                              category: e.target.value as ClothingCategory,
                            })
                          }
                        >
                          {CATEGORY_METAS.map((m) => (
                            <option key={m.category} value={m.category}>
                              {m.category}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          className="input tabular-nums"
                          style={{ padding: '6px 8px', fontSize: 13 }}
                          type="number"
                          min="0"
                          value={row.price}
                          onChange={(e) =>
                            updateGridRow(idx, { price: Number(e.target.value) })
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="input tabular-nums"
                          style={{ padding: '6px 8px', fontSize: 13 }}
                          type="date"
                          value={row.purchaseDate}
                          onChange={(e) =>
                            updateGridRow(idx, { purchaseDate: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <select
                          className="select"
                          style={{ padding: '6px 8px', fontSize: 13 }}
                          value={row.preferredMethod}
                          onChange={(e) =>
                            updateGridRow(idx, {
                              preferredMethod: e.target.value as PreferredMethod,
                            })
                          }
                        >
                          <option value="hang">挂衣</option>
                          <option value="fold">叠衣</option>
                          <option value="either">皆可</option>
                        </select>
                      </td>
                      <td>
                        <input
                          className="input tabular-nums"
                          style={{ padding: '6px 8px', fontSize: 13 }}
                          type="number"
                          min="0.5"
                          step="0.5"
                          value={row.volumeL}
                          onChange={(e) =>
                            updateGridRow(idx, { volumeL: Number(e.target.value) })
                          }
                        />
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="复制此行"
                          onClick={() => handleDuplicateGridRow(idx)}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-alert)' }}
                          title="删除行"
                          onClick={() => handleDeleteGridRow(idx)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODE 3: Starter Checklist */}
        {mode === 'starter' && (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
                fontSize: 12.5,
                color: 'var(--ink-secondary)',
              }}
            >
              <span>勾选你衣橱里常备的基础款，直接修改价格或年份即可快速建库：</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() =>
                    setStarterList((prev) =>
                      prev.map((item) => ({ ...item, checked: true }))
                    )
                  }
                >
                  全选
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() =>
                    setStarterList((prev) =>
                      prev.map((item) => ({ ...item, checked: false }))
                    )
                  }
                >
                  全不选
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))',
                gap: 8,
                maxHeight: 340,
                overflowY: 'auto',
              }}
            >
              {starterList.map((item, idx) => (
                <div
                  key={item.key}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '22px 1fr 84px 128px',
                    gap: 8,
                    alignItems: 'center',
                    padding: '8px 10px',
                    borderRadius: 12,
                    border: `1px solid ${
                      item.checked ? 'var(--apple-blue)' : 'var(--border-subtle)'
                    }`,
                    background: item.checked ? '#fff' : 'var(--bg-field)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) =>
                      setStarterList((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { ...s, checked: e.target.checked } : s
                        )
                      )
                    }
                  />
                  <div style={{ minWidth: 0 }}>
                    <input
                      className="input"
                      style={{ padding: '4px 7px', fontSize: 13, fontWeight: 600 }}
                      value={item.name}
                      onChange={(e) =>
                        setStarterList((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, name: e.target.value } : s
                          )
                        )
                      }
                    />
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {item.category} · 建议 {CATEGORY_META_MAP[item.category].defaultVolumeL}L
                    </div>
                  </div>
                  <input
                    className="input tabular-nums"
                    style={{ padding: '5px 7px', fontSize: 12.5 }}
                    type="number"
                    min="0"
                    value={item.price}
                    onChange={(e) =>
                      setStarterList((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { ...s, price: Number(e.target.value) } : s
                        )
                      )
                    }
                    title="购入价格 (¥)"
                  />
                  <input
                    className="input tabular-nums"
                    style={{ padding: '5px 7px', fontSize: 12 }}
                    type="date"
                    value={item.purchaseDate}
                    onChange={(e) =>
                      setStarterList((prev) =>
                        prev.map((s, i) =>
                          i === idx
                            ? { ...s, purchaseDate: e.target.value }
                            : s
                        )
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            style={{
              marginTop: 12,
              padding: '8px 12px',
              borderRadius: 10,
              background: 'var(--accent-alert-soft)',
              color: 'var(--accent-alert)',
              fontSize: 13,
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* Footer Actions */}
        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              fontSize: 13,
              color: 'var(--ink-secondary)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            导入时清空当前现有衣物（用于从零重新初始化衣橱）
          </label>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={handleConfirm}>
              <Plus size={16} />
              {replaceExisting ? '替换并重新自动编排' : '确认批量录入并自动编排'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
