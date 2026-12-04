import type {
  ArrangementResult,
  ArrangementStrategy,
  ClothingItem,
  ItemAssignment,
  PreferredMethod,
  SpaceAllocation,
  SpaceMethod,
  StorageSpace,
  UnassignedItem,
} from '../types';
import { getOwnershipDuration } from '../utils/dateUtils';

export function isMethodCompatible(
  preferred: PreferredMethod,
  spaceMethod: SpaceMethod
): boolean {
  if (preferred === 'either' || spaceMethod === 'hybrid') {
    return true;
  }
  return preferred === spaceMethod;
}

export function resolveActualMethod(
  preferred: PreferredMethod,
  spaceMethod: SpaceMethod
): 'hang' | 'fold' {
  if (preferred === 'hang') return 'hang';
  if (preferred === 'fold') return 'fold';
  // preferred === 'either'
  if (spaceMethod === 'hang') return 'hang';
  return 'fold';
}

function getMethodLabel(m: 'hang' | 'fold'): string {
  return m === 'hang' ? '挂衣' : '叠衣';
}

function getSpaceTypeLabel(m: SpaceMethod): string {
  if (m === 'hang') return '挂衣区';
  if (m === 'fold') return '叠衣区';
  return '混合区';
}

/**
 * Compute optimal arrangement of active clothing items into storage spaces
 * based on volume (容积 L), hanging/folding compatibility (挂衣/叠衣),
 * space priority, and chosen strategy.
 */
export function computeAutoArrangement(
  items: ClothingItem[],
  spaces: StorageSpace[],
  strategy: ArrangementStrategy = 'balanced',
  referenceDate: Date = new Date()
): ArrangementResult {
  const activeItems = items.filter((item) => item.lifecycleStatus !== 'retired');
  const retiredItems = items.filter((item) => item.lifecycleStatus === 'retired');

  // Initialize mutable space buckets
  const buckets = new Map<
    string,
    {
      space: StorageSpace;
      items: ClothingItem[];
      usedL: number;
      hangCount: number;
      foldCount: number;
      categoryCounts: Record<string, number>;
    }
  >();

  for (const space of spaces) {
    buckets.set(space.id, {
      space,
      items: [],
      usedL: 0,
      hangCount: 0,
      foldCount: 0,
      categoryCounts: {},
    });
  }

  const assignments: Record<string, ItemAssignment> = {};
  const unassigned: UnassignedItem[] = [];
  const toAutoPlace: ClothingItem[] = [];

  // 1. Place pinned items first
  for (const item of activeItems) {
    if (item.pinnedSpaceId && buckets.has(item.pinnedSpaceId)) {
      const bucket = buckets.get(item.pinnedSpaceId)!;
      if (!isMethodCompatible(item.preferredMethod, bucket.space.supportedMethod)) {
        unassigned.push({
          item,
          reason: `已锁定到「${bucket.space.name}」，但收纳方式不兼容（需${
            item.preferredMethod === 'hang' ? '挂衣' : '叠衣'
          }，该空间仅支持${getSpaceTypeLabel(bucket.space.supportedMethod)}）`,
        });
        continue;
      }
      if (bucket.usedL + item.volumeL > bucket.space.capacityL + 0.001) {
        unassigned.push({
          item,
          reason: `已锁定到「${bucket.space.name}」，但该空间剩余容积不足（需 ${item.volumeL}L，仅剩 ${Math.max(
            0,
            Number((bucket.space.capacityL - bucket.usedL).toFixed(1))
          )}L）`,
        });
        continue;
      }

      const actualMethod = resolveActualMethod(
        item.preferredMethod,
        bucket.space.supportedMethod
      );
      bucket.items.push(item);
      bucket.usedL += item.volumeL;
      if (actualMethod === 'hang') bucket.hangCount += 1;
      else bucket.foldCount += 1;
      bucket.categoryCounts[item.category] =
        (bucket.categoryCounts[item.category] || 0) + 1;

      assignments[item.id] = {
        spaceId: bucket.space.id,
        actualMethod,
        reason: `手动锁定至${bucket.space.name}（${getMethodLabel(actualMethod)}）`,
        isPinned: true,
      };
    } else {
      toAutoPlace.push(item);
    }
  }

  // 2. Sort remaining items according to strategy
  // Always place stricter-method items (hang/fold) before flexible ('either') items
  // and larger volumes before smaller volumes to avoid fragmentation.
  const categoryVolumeTotals = new Map<string, number>();
  for (const item of toAutoPlace) {
    categoryVolumeTotals.set(
      item.category,
      (categoryVolumeTotals.get(item.category) || 0) + item.volumeL
    );
  }

  const sortedItems = [...toAutoPlace].sort((a, b) => {
    const strictA = a.preferredMethod === 'either' ? 1 : 0;
    const strictB = b.preferredMethod === 'either' ? 1 : 0;
    if (strictA !== strictB) return strictA - strictB;

    if (strategy === 'category_cluster') {
      const catVolA = categoryVolumeTotals.get(a.category) || 0;
      const catVolB = categoryVolumeTotals.get(b.category) || 0;
      if (catVolA !== catVolB) return catVolB - catVolA;
      if (a.category !== b.category) return a.category.localeCompare(b.category, 'zh-CN');
    }

    // Long garments / coats tend to need larger contiguous spaces first
    if (b.volumeL !== a.volumeL) return b.volumeL - a.volumeL;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  // 3. Score candidate spaces for each item
  for (const item of sortedItems) {
    const candidates = Array.from(buckets.values()).filter((bucket) => {
      const compatible = isMethodCompatible(
        item.preferredMethod,
        bucket.space.supportedMethod
      );
      const fits = bucket.usedL + item.volumeL <= bucket.space.capacityL + 0.001;
      return compatible && fits;
    });

    if (candidates.length === 0) {
      // Diagnose why it couldn't fit
      const compatibleBuckets = Array.from(buckets.values()).filter((b) =>
        isMethodCompatible(item.preferredMethod, b.space.supportedMethod)
      );
      if (compatibleBuckets.length === 0) {
        unassigned.push({
          item,
          reason: `暂无支持「${
            item.preferredMethod === 'hang' ? '挂衣' : '叠衣'
          }」的收纳空间`,
        });
      } else {
        const maxRemaining = Math.max(
          ...compatibleBuckets.map((b) => Math.max(0, b.space.capacityL - b.usedL))
        );
        unassigned.push({
          item,
          reason: `兼容空间容积不足（需 ${item.volumeL}L，单区最大剩余 ${Number(
            maxRemaining.toFixed(1)
          )}L）`,
        });
      }
      continue;
    }

    candidates.sort((a, b) => {
      const scoreA = scoreSpaceCandidate(item, a, strategy);
      const scoreB = scoreSpaceCandidate(item, b, strategy);
      return scoreB - scoreA;
    });

    const chosen = candidates[0];
    const actualMethod = resolveActualMethod(
      item.preferredMethod,
      chosen.space.supportedMethod
    );

    const sameCatAlready = (chosen.categoryCounts[item.category] || 0) > 0;
    const isDedicated = chosen.space.supportedMethod !== 'hybrid';

    chosen.items.push(item);
    chosen.usedL += item.volumeL;
    if (actualMethod === 'hang') chosen.hangCount += 1;
    else chosen.foldCount += 1;
    chosen.categoryCounts[item.category] =
      (chosen.categoryCounts[item.category] || 0) + 1;

    const reasonParts: string[] = [];
    reasonParts.push(
      isDedicated
        ? `匹配专属${getSpaceTypeLabel(chosen.space.supportedMethod)}`
        : `分配至混合区（按${getMethodLabel(actualMethod)}存放）`
    );
    if (sameCatAlready) {
      reasonParts.push('同品类聚合');
    } else if (chosen.space.priority <= 2) {
      reasonParts.push('高频优先区');
    }

    assignments[item.id] = {
      spaceId: chosen.space.id,
      actualMethod,
      reason: reasonParts.join(' · '),
      isPinned: false,
    };
  }

  // 4. Build space allocations and summary
  const spaceAllocations: SpaceAllocation[] = spaces.map((space) => {
    const bucket = buckets.get(space.id)!;
    const usedL = Number(bucket.usedL.toFixed(1));
    const remainingL = Number(Math.max(0, space.capacityL - usedL).toFixed(1));
    const utilizationPct =
      space.capacityL > 0
        ? Math.min(100, Math.round((usedL / space.capacityL) * 100))
        : 0;
    return {
      space,
      items: bucket.items,
      usedL,
      remainingL,
      utilizationPct,
      hangCount: bucket.hangCount,
      foldCount: bucket.foldCount,
      categoryCounts: bucket.categoryCounts,
    };
  });

  const totalVolumeUsedL = Number(
    spaceAllocations.reduce((sum, s) => sum + s.usedL, 0).toFixed(1)
  );
  const totalCapacityL = Number(
    spaces.reduce((sum, s) => sum + s.capacityL, 0).toFixed(1)
  );
  const overallUtilizationPct =
    totalCapacityL > 0 ? Math.round((totalVolumeUsedL / totalCapacityL) * 100) : 0;

  let overThreeYearsCount = 0;
  let overThreeYearsValue = 0;
  let overThreeYearsVolumeL = 0;

  for (const item of activeItems) {
    const duration = getOwnershipDuration(item.purchaseDate, referenceDate);
    if (duration.isOverThreeYears) {
      overThreeYearsCount += 1;
      overThreeYearsValue += item.price;
      overThreeYearsVolumeL += item.volumeL;
    }
  }

  return {
    assignments,
    spaceAllocations,
    unassigned,
    summary: {
      totalItems: items.length,
      activeItems: activeItems.length,
      retiredItems: retiredItems.length,
      assignedCount: Object.keys(assignments).length,
      unassignedCount: unassigned.length,
      totalVolumeUsedL,
      totalCapacityL,
      overallUtilizationPct,
      totalValue: activeItems.reduce((sum, i) => sum + i.price, 0),
      overThreeYearsCount,
      overThreeYearsValue,
      overThreeYearsVolumeL: Number(overThreeYearsVolumeL.toFixed(1)),
    },
  };
}

function scoreSpaceCandidate(
  item: ClothingItem,
  bucket: {
    space: StorageSpace;
    items: ClothingItem[];
    usedL: number;
    categoryCounts: Record<string, number>;
  },
  strategy: ArrangementStrategy
): number {
  let score = 0;
  const remainingAfter = bucket.space.capacityL - (bucket.usedL + item.volumeL);

  // Prefer dedicated hang/fold spaces over hybrid when item has a preference,
  // saving hybrid space for flexible or overflow garments.
  if (item.preferredMethod !== 'either') {
    score += bucket.space.supportedMethod === item.preferredMethod ? 300 : 80;
  } else {
    // 'either' items slightly prefer fold/hybrid so precious hanging space stays open
    if (bucket.space.supportedMethod === 'fold') score += 180;
    else if (bucket.space.supportedMethod === 'hybrid') score += 160;
    else score += 100;
  }

  // Long coats / dresses benefit from spaces mentioning 长衣 or higher priority
  if (
    (item.category === '大衣/风衣' || item.category === '连衣裙/长裙') &&
    bucket.space.name.includes('长衣')
  ) {
    score += 180;
  }

  // Seasonal hint: heavy winter items that can fold fit well in seasonal boxes if priority is lower,
  // while daily wear prefers priority 1-2.
  const priorityScore = (6 - bucket.space.priority) * 35;
  score += priorityScore;

  const sameCategoryCount = bucket.categoryCounts[item.category] || 0;

  if (strategy === 'category_cluster') {
    if (sameCategoryCount > 0) score += 260 + sameCategoryCount * 20;
    // Slight preference for emptier space when starting a new category
    if (sameCategoryCount === 0 && bucket.items.length === 0) score += 90;
  } else if (strategy === 'balanced') {
    if (sameCategoryCount > 0) score += 120;
    // Encourage balanced fill across spaces rather than cramming one space to 100%
    const utilizationRatio =
      bucket.space.capacityL > 0 ? bucket.usedL / bucket.space.capacityL : 1;
    score += (1 - utilizationRatio) * 60;
  } else if (strategy === 'compact') {
    // Best-Fit: smaller remaining space after placement scores higher (tight packing)
    score += Math.max(0, 200 - remainingAfter * 2);
  }

  return score;
}
