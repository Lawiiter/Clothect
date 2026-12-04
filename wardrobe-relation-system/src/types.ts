export type PreferredMethod = 'hang' | 'fold' | 'either';
export type SpaceMethod = 'hang' | 'fold' | 'hybrid';
export type Season = '春' | '夏' | '秋' | '冬' | '四季';
export type LifecycleStatus = 'active' | 'review' | 'retired';
export type ArrangementStrategy = 'balanced' | 'compact' | 'category_cluster';

export type ClothingCategory =
  | '大衣/风衣'
  | '羽绒服/棉服'
  | '西装/外套'
  | '连衣裙/长裙'
  | '衬衫/雪纺'
  | '针织衫/毛衣'
  | '卫衣/运动衫'
  | 'T恤/打底衫'
  | '牛仔裤/长裤'
  | '西裤/垂感裤'
  | '半身裙/短裤'
  | '家居服/贴身衣物'
  | '包袋/围巾配饰'
  | '其他';

export interface CategoryMeta {
  category: ClothingCategory;
  defaultMethod: PreferredMethod;
  defaultVolumeL: number;
  iconLabel: string;
}

export interface ClothingItem {
  id: string;
  name: string;
  category: ClothingCategory;
  price: number;
  purchaseDate: string; // YYYY-MM-DD
  volumeL: number;
  preferredMethod: PreferredMethod;
  season: Season;
  color: string;
  brand?: string;
  notes?: string;
  pinnedSpaceId?: string | null;
  lifecycleStatus: LifecycleStatus;
}

export interface StorageSpace {
  id: string;
  name: string;
  zone: string;
  supportedMethod: SpaceMethod;
  /** 真正能用的容积（升）。新空间由长宽高算出来，老数据为手动填的 */
  capacityL: number;
  priority: number; // 1 (highest) to 5 (lowest)
  dimensionsNote?: string;
  /** 内尺寸（厘米），新空间录入时填 */
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  /** 能用的比例，例如 0.7 就是只用七成，0-1 之间 */
  fillRatio?: number;
}

export interface ItemAssignment {
  spaceId: string;
  actualMethod: 'hang' | 'fold';
  reason: string;
  isPinned: boolean;
}

export interface SpaceAllocation {
  space: StorageSpace;
  items: ClothingItem[];
  usedL: number;
  remainingL: number;
  utilizationPct: number;
  hangCount: number;
  foldCount: number;
  categoryCounts: Record<string, number>;
}

export interface UnassignedItem {
  item: ClothingItem;
  reason: string;
}

export interface ArrangementResult {
  assignments: Record<string, ItemAssignment>;
  spaceAllocations: SpaceAllocation[];
  unassigned: UnassignedItem[];
  summary: {
    totalItems: number;
    activeItems: number;
    retiredItems: number;
    assignedCount: number;
    unassignedCount: number;
    totalVolumeUsedL: number;
    totalCapacityL: number;
    overallUtilizationPct: number;
    totalValue: number;
    overThreeYearsCount: number;
    overThreeYearsValue: number;
    overThreeYearsVolumeL: number;
  };
}
