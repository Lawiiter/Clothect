import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Box,
  Clock,
  Download,
  GitBranch,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Shirt,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BatchImportModal } from './components/BatchImportModal';
import {
  ClothingInventory,
  type AgeFilter,
  type MethodFilter,
} from './components/ClothingInventory';
import { ClothingModal } from './components/ClothingModal';
import { OverThreeYearsView } from './components/OverThreeYearsView';
import { RelationshipGraph } from './components/RelationshipGraph';
import { StorageManager } from './components/StorageManager';
import { INITIAL_ITEMS, INITIAL_SPACES } from './data/presets';
import { computeAutoArrangement } from './engine/organizer';
import type {
  ArrangementStrategy,
  ClothingItem,
  LifecycleStatus,
  StorageSpace,
} from './types';

type ActiveTab = 'graph' | 'inventory' | 'storage' | 'over3';

const STORAGE_KEY = 'wardrobe_relation_system_v1';

interface PersistedState {
  items: ClothingItem[];
  spaces: StorageSpace[];
  strategy: ArrangementStrategy;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.items) && Array.isArray(parsed.spaces)) {
        return {
          items: parsed.items,
          spaces: parsed.spaces,
          strategy: parsed.strategy ?? 'balanced',
        };
      }
    }
  } catch {
    // ignore corrupted localStorage and fall back to presets
  }
  return {
    items: INITIAL_ITEMS,
    spaces: INITIAL_SPACES,
    strategy: 'balanced',
  };
}

const PAGE_META: Record<ActiveTab, { title: string; subtitle: string }> = {
  graph: {
    title: '概览与关系图谱',
    subtitle: '直观掌握全衣橱容积分布、衣物去向连线与智能编排状态',
  },
  inventory: {
    title: '全部衣物',
    subtitle: '支持一句话自然语言极速入库、多维查找与空间归属锁定',
  },
  storage: {
    title: '收纳空间',
    subtitle: '按容积 (L) 与挂衣 / 叠衣属性管理衣柜分区并实时重排',
  },
  over3: {
    title: '超三年衣物清单',
    subtitle: '追踪长期闲置衣物原值与占用容积，断舍离后自动释放空间',
  },
};

export function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const [items, setItems] = useState<ClothingItem[]>(initial.items);
  const [spaces, setSpaces] = useState<StorageSpace[]>(initial.spaces);
  const [strategy, setStrategy] = useState<ArrangementStrategy>(initial.strategy);

  const [activeTab, setActiveTab] = useState<ActiveTab>('graph');
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<MethodFilter>('all');
  const [spaceFilter, setSpaceFilter] = useState<string>('all');
  const [ageFilter, setAgeFilter] = useState<AgeFilter>('all');

  const [isClothingModalOpen, setIsClothingModalOpen] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ClothingItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ items, spaces, strategy })
      );
    } catch {
      // ignore storage quota issues
    }
  }, [items, spaces, strategy]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const arrangement = useMemo(
    () => computeAutoArrangement(items, spaces, strategy),
    [items, spaces, strategy]
  );

  const smartCounts = useMemo(() => {
    let hang = 0;
    let fold = 0;
    for (const item of items) {
      if (item.lifecycleStatus === 'retired') continue;
      if (item.preferredMethod === 'hang') hang += 1;
      else if (item.preferredMethod === 'fold') fold += 1;
    }
    return { hang, fold };
  }, [items]);

  // Clothing CRUD
  const handleSaveItem = (
    itemData: Omit<ClothingItem, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === existingId ? { ...itemData, id: existingId } : it
        )
      );
      showToast(`已更新「${itemData.name}」并重新自动编排`);
    } else {
      const newItem: ClothingItem = {
        ...itemData,
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setItems((prev) => [newItem, ...prev]);
      showToast(`已录入「${itemData.name}」并自动分配空间`);
    }
  };

  const handleBatchImport = (
    newItems: Array<Omit<ClothingItem, 'id'>>,
    replaceExisting: boolean
  ) => {
    const stamped: ClothingItem[] = newItems.map((data, idx) => ({
      ...data,
      id: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    setItems((prev) => (replaceExisting ? stamped : [...stamped, ...prev]));
    showToast(
      replaceExisting
        ? `已初始化录入 ${stamped.length} 件衣物并完成自动编排`
        : `已批量新增 ${stamped.length} 件衣物并自动编排`
    );
  };

  const handleDeleteItem = (id: string) => {
    const target = items.find((i) => i.id === id);
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (target) showToast(`已删除「${target.name}」`);
  };

  const handlePinSpace = (itemId: string, spaceId: string | null) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId ? { ...it, pinnedSpaceId: spaceId } : it
      )
    );
    showToast(spaceId ? '已手动锁定空间归属' : '已解除锁定，交回自动编排');
  };

  const handleUpdateLifecycle = (id: string, status: LifecycleStatus) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, lifecycleStatus: status } : it))
    );
    if (status === 'retired') {
      showToast('已清理该衣物，对应收纳容积已释放并重排');
    } else if (status === 'active') {
      showToast('已恢复保留并纳入自动编排');
    } else {
      showToast('已标记为待处理');
    }
  };

  const handleBatchRetireReview = () => {
    setItems((prev) =>
      prev.map((it) =>
        it.lifecycleStatus === 'review'
          ? { ...it, lifecycleStatus: 'retired' }
          : it
      )
    );
    showToast('已批量清理所有「待处理」衣物并重新编排衣橱空间');
  };

  // Space CRUD
  const handleSaveSpace = (
    spaceData: Omit<StorageSpace, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      setSpaces((prev) =>
        prev.map((sp) =>
          sp.id === existingId ? { ...spaceData, id: existingId } : sp
        )
      );
      showToast(`已更新空间「${spaceData.name}」并重排`);
    } else {
      const newSpace: StorageSpace = {
        ...spaceData,
        id: `space-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setSpaces((prev) => [...prev, newSpace]);
      showToast(`已新增收纳空间「${spaceData.name}」`);
    }
  };

  const handleDeleteSpace = (id: string) => {
    const target = spaces.find((s) => s.id === id);
    setSpaces((prev) => prev.filter((s) => s.id !== id));
    setItems((prev) =>
      prev.map((it) =>
        it.pinnedSpaceId === id ? { ...it, pinnedSpaceId: null } : it
      )
    );
    if (target) showToast(`已删除空间「${target.name}」，原衣物已自动重排`);
  };

  // Export / Import / Reset
  const handleExportJSON = () => {
    const payload = JSON.stringify({ items, spaces, strategy }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wardrobe-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出衣橱关系数据 JSON');
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<PersistedState>;
        if (!Array.isArray(parsed.items) || !Array.isArray(parsed.spaces)) {
          showToast('JSON 格式不正确：缺少 items 或 spaces 数组');
          return;
        }
        setItems(parsed.items);
        setSpaces(parsed.spaces);
        if (parsed.strategy) setStrategy(parsed.strategy);
        showToast(
          `成功导入 ${parsed.items.length} 件衣物与 ${parsed.spaces.length} 个空间`
        );
      } catch {
        showToast('读取 JSON 失败，请检查文件内容');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetDemo = () => {
    setItems(INITIAL_ITEMS);
    setSpaces(INITIAL_SPACES);
    setStrategy('balanced');
    showToast('已恢复初始演示衣橱数据');
  };

  const handleGlobalSearchSubmit = (val: string) => {
    setSearchQuery(val);
    if (val.trim() && activeTab !== 'inventory') {
      setActiveTab('inventory');
    }
  };

  const openSmartInventoryFilter = (
    method: MethodFilter,
    space: string,
    age: AgeFilter
  ) => {
    setMethodFilter(method);
    setSpaceFilter(space);
    setAgeFilter(age);
    setActiveTab('inventory');
  };

  const meta = PAGE_META[activeTab];

  return (
    <div className="apple-layout">
      {/* macOS Translucent Left Sidebar */}
      <aside className="apple-sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Shirt size={18} />
          </div>
          <div>
            <p className="sidebar-eyebrow">Wardrobe · 容量总览</p>
            <h1 className="brand-title">衣物关系</h1>
          </div>
        </div>

        <div className="sidebar-search-wrap">
          <Search size={14} />
          <input
            className="sidebar-search-input"
            placeholder="搜索衣物、品牌、空间"
            value={searchQuery}
            onChange={(e) => handleGlobalSearchSubmit(e.target.value)}
          />
        </div>

        {/* Primary Library Navigation */}
        <div>
          <div className="sidebar-section-label">衣橱视图</div>
          <div className="sidebar-nav">
            <button
              className={`sidebar-item ${activeTab === 'graph' ? 'active' : ''}`}
              onClick={() => setActiveTab('graph')}
            >
              <span className="sidebar-item-left">
                <span
                  className="sidebar-icon"
                  style={{ background: 'var(--apple-indigo)' }}
                >
                  <GitBranch size={13} />
                </span>
                概览与关系
              </span>
            </button>

            <button
              className={`sidebar-item ${
                activeTab === 'inventory' &&
                methodFilter === 'all' &&
                spaceFilter === 'all' &&
                ageFilter === 'all'
                  ? 'active'
                  : ''
              }`}
              onClick={() => openSmartInventoryFilter('all', 'all', 'all')}
            >
              <span className="sidebar-item-left">
                <span
                  className="sidebar-icon"
                  style={{ background: 'var(--apple-blue)' }}
                >
                  <Shirt size={13} />
                </span>
                全部衣物
              </span>
              <span className="sidebar-count tabular-nums">
                {arrangement.summary.activeItems}
              </span>
            </button>

            <button
              className={`sidebar-item ${activeTab === 'storage' ? 'active' : ''}`}
              onClick={() => setActiveTab('storage')}
            >
              <span className="sidebar-item-left">
                <span
                  className="sidebar-icon"
                  style={{ background: 'var(--apple-teal)' }}
                >
                  <Box size={13} />
                </span>
                收纳空间
              </span>
              <span className="sidebar-count tabular-nums">{spaces.length}</span>
            </button>

            <button
              className={`sidebar-item ${activeTab === 'over3' ? 'active' : ''}`}
              onClick={() => setActiveTab('over3')}
            >
              <span className="sidebar-item-left">
                <span
                  className="sidebar-icon"
                  style={{ background: 'var(--apple-red)' }}
                >
                  <Clock size={13} />
                </span>
                超三年清单
              </span>
              <span
                className={`sidebar-count tabular-nums ${
                  arrangement.summary.overThreeYearsCount > 0 ? 'alert' : ''
                }`}
              >
                {arrangement.summary.overThreeYearsCount}
              </span>
            </button>
          </div>
        </div>

        {/* Smart Lists */}
        <div>
          <div className="sidebar-section-label">智能筛选</div>
          <div className="sidebar-nav">
            <button
              className={`sidebar-item ${
                activeTab === 'inventory' && methodFilter === 'hang' ? 'active' : ''
              }`}
              onClick={() => openSmartInventoryFilter('hang', 'all', 'all')}
            >
              <span className="sidebar-item-left">
                <span
                  className="sidebar-icon"
                  style={{ background: '#007aff' }}
                >
                  <Shirt size={13} />
                </span>
                挂衣单品
              </span>
              <span className="sidebar-count tabular-nums">{smartCounts.hang}</span>
            </button>

            <button
              className={`sidebar-item ${
                activeTab === 'inventory' && methodFilter === 'fold' ? 'active' : ''
              }`}
              onClick={() => openSmartInventoryFilter('fold', 'all', 'all')}
            >
              <span className="sidebar-item-left">
                <span
                  className="sidebar-icon"
                  style={{ background: '#af52de' }}
                >
                  <Layers size={13} />
                </span>
                叠衣单品
              </span>
              <span className="sidebar-count tabular-nums">{smartCounts.fold}</span>
            </button>

            {arrangement.summary.unassignedCount > 0 && (
              <button
                className={`sidebar-item ${
                  activeTab === 'inventory' && spaceFilter === 'unassigned'
                    ? 'active'
                    : ''
                }`}
                onClick={() =>
                  openSmartInventoryFilter('all', 'unassigned', 'all')
                }
              >
                <span className="sidebar-item-left">
                  <span
                    className="sidebar-icon"
                    style={{ background: 'var(--apple-orange)' }}
                  >
                    <AlertCircle size={13} />
                  </span>
                  空间溢出项
                </span>
                <span className="sidebar-count alert tabular-nums">
                  {arrangement.summary.unassignedCount}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Sidebar Footer: Storage Meter & Data Utilities */}
        <div className="sidebar-footer">
          <div
            className="sidebar-storage-card"
            style={{ cursor: 'pointer' }}
            onClick={() => setActiveTab('storage')}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 11.5,
                fontWeight: 600,
                marginBottom: 6,
              }}
            >
              <span>衣橱容积</span>
              <span className="tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                {arrangement.summary.overallUtilizationPct}%
              </span>
            </div>
            <div className="progress-track" style={{ height: 6 }}>
              <div
                className="progress-fill"
                style={{
                  width: `${arrangement.summary.overallUtilizationPct}%`,
                  background: 'linear-gradient(90deg, #007aff, #32ade6)',
                }}
              />
            </div>
            <div
              className="tabular-nums"
              style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 5 }}
            >
              已用 {arrangement.summary.totalVolumeUsedL} L / 共{' '}
              {arrangement.summary.totalCapacityL} L
            </div>
          </div>

          <div className="utility-group" style={{ justifyContent: 'space-between' }}>
            <button
              className="btn-icon"
              onClick={handleExportJSON}
              title="导出备份 JSON"
            >
              <Download size={13} />
              导出
            </button>
            <button
              className="btn-icon"
              onClick={() => fileInputRef.current?.click()}
              title="导入 JSON 数据"
            >
              <Upload size={13} />
              导入
            </button>
            <button
              className="btn-icon"
              onClick={handleResetDemo}
              title="恢复预设演示数据"
            >
              <RotateCcw size={13} />
              重置
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportJSON}
          />
        </div>
      </aside>

      {/* Main Spacious Canvas */}
      <main className="apple-main">
        {/* Apple Large Title Page Header */}
        <header className="page-header">
          <div>
            <p className="eyebrow">衣橱 · 一眼看懂容量</p>
            <h2 className="page-title">{meta.title}</h2>
            <p className="page-subtitle">{meta.subtitle}</p>
          </div>
          <div className="page-actions">
            <button
              className="btn btn-secondary"
              onClick={() => setIsBatchModalOpen(true)}
            >
              <Sparkles size={15} color="var(--apple-blue)" />
              智能批量录入
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                setEditingItem(null);
                setIsClothingModalOpen(true);
              }}
            >
              <Plus size={15} />
              录入衣物
            </button>
          </div>
        </header>

        {/* Overview View: Apple Bento Tiles + Relationship Graph */}
        {activeTab === 'graph' && (
          <>
            <section className="bento-grid">
              <div
                className="bento-card"
                onClick={() => openSmartInventoryFilter('all', 'all', 'all')}
              >
                <div className="bento-label">
                  <span>在橱衣物</span>
                  <Shirt size={15} color="var(--apple-blue)" />
                </div>
                <div className="bento-value tabular-nums">
                  {arrangement.summary.activeItems}
                  <span
                    style={{
                      fontSize: 15,
                      fontWeight: 500,
                      color: 'var(--ink-secondary)',
                      marginLeft: 4,
                    }}
                  >
                    件
                  </span>
                </div>
                <div className="bento-meta tabular-nums">
                  总原值 ¥{arrangement.summary.totalValue.toLocaleString()}
                </div>
              </div>

              <div
                className="bento-card"
                onClick={() => setActiveTab('storage')}
              >
                <div className="bento-label">
                  <span>容积占用率</span>
                  <Box size={15} color="var(--apple-teal)" />
                </div>
                <div className="bento-value tabular-nums">
                  {arrangement.summary.overallUtilizationPct}%
                </div>
                <div className="bento-meta tabular-nums">
                  {arrangement.summary.totalVolumeUsedL} L /{' '}
                  {arrangement.summary.totalCapacityL} L
                </div>
              </div>

              <div
                className="bento-card"
                onClick={() => setActiveTab('storage')}
              >
                <div className="bento-label">
                  <span>自动编排</span>
                  <GitBranch size={15} color="var(--apple-indigo)" />
                </div>
                <div className="bento-value tabular-nums">
                  {arrangement.summary.assignedCount}
                  <span
                    style={{
                      fontSize: 15,
                      fontWeight: 500,
                      color: 'var(--ink-muted)',
                    }}
                  >
                    {' '}
                    / {arrangement.summary.activeItems}
                  </span>
                </div>
                <div className="bento-meta">
                  {arrangement.summary.unassignedCount === 0 ? (
                    <span style={{ color: 'var(--accent-ok)' }}>全部已归位</span>
                  ) : (
                    <span style={{ color: 'var(--accent-alert)' }}>
                      {arrangement.summary.unassignedCount} 件容积溢出
                    </span>
                  )}
                </div>
              </div>

              <div
                className={`bento-card ${
                  arrangement.summary.overThreeYearsCount > 0 ? 'alert-card' : ''
                }`}
                onClick={() => setActiveTab('over3')}
              >
                <div className="bento-label">
                  <span>购买超三年</span>
                  <Clock size={15} color="var(--apple-red)" />
                </div>
                <div
                  className="bento-value tabular-nums"
                  style={{
                    color:
                      arrangement.summary.overThreeYearsCount > 0
                        ? 'var(--accent-alert)'
                        : 'inherit',
                  }}
                >
                  {arrangement.summary.overThreeYearsCount}
                  <span style={{ fontSize: 15, fontWeight: 500, marginLeft: 4 }}>
                    件
                  </span>
                </div>
                <div className="bento-meta tabular-nums">
                  占 {arrangement.summary.overThreeYearsVolumeL} L · ¥
                  {arrangement.summary.overThreeYearsValue.toLocaleString()}
                </div>
              </div>
            </section>

            <RelationshipGraph
              items={items}
              spaces={spaces}
              arrangement={arrangement}
              strategy={strategy}
              onChangeStrategy={setStrategy}
              onNavigateTab={setActiveTab}
              onSelectSearchQuery={setSearchQuery}
            />
          </>
        )}

        {activeTab === 'inventory' && (
          <ClothingInventory
            items={items}
            spaces={spaces}
            arrangement={arrangement}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            methodFilter={methodFilter}
            onMethodFilterChange={setMethodFilter}
            spaceFilter={spaceFilter}
            onSpaceFilterChange={setSpaceFilter}
            ageFilter={ageFilter}
            onAgeFilterChange={setAgeFilter}
            onQuickAddItem={(itemData) => handleSaveItem(itemData)}
            onEditItem={(item) => {
              setEditingItem(item);
              setIsClothingModalOpen(true);
            }}
            onDeleteItem={handleDeleteItem}
            onPinSpace={handlePinSpace}
          />
        )}

        {activeTab === 'storage' && (
          <StorageManager
            spaces={spaces}
            arrangement={arrangement}
            strategy={strategy}
            onChangeStrategy={setStrategy}
            onSaveSpace={handleSaveSpace}
            onDeleteSpace={handleDeleteSpace}
            onPinSpace={handlePinSpace}
          />
        )}

        {activeTab === 'over3' && (
          <OverThreeYearsView
            items={items}
            spaces={spaces}
            arrangement={arrangement}
            onUpdateLifecycle={handleUpdateLifecycle}
            onBatchRetireReview={handleBatchRetireReview}
          />
        )}
      </main>

      {/* Add / Edit Clothing Modal */}
      {isClothingModalOpen && (
        <ClothingModal
          initialItem={editingItem}
          spaces={spaces}
          onSave={handleSaveItem}
          onClose={() => {
            setIsClothingModalOpen(false);
            setEditingItem(null);
          }}
        />
      )}

      {/* Batch Import / Quick Entry Modal */}
      {isBatchModalOpen && (
        <BatchImportModal
          onImportItems={handleBatchImport}
          onClose={() => setIsBatchModalOpen(false)}
        />
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            background: 'rgba(29, 29, 31, 0.92)',
            backdropFilter: 'blur(12px)',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: 980,
            fontSize: 13,
            boxShadow: '0 10px 30px rgba(0,0,0,0.18)',
            zIndex: 100,
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
