export interface OwnershipDuration {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  isOverThreeYears: boolean;
  label: string;
}

/**
 * Parse a YYYY-MM-DD string safely in local time to avoid UTC off-by-one shifts.
 */
export function parseLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    const fallback = new Date(dateStr);
    return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(year, month, day);
}

export function formatTodayISO(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Calculate exact ownership duration and whether the garment is older than N years (default 3).
 */
export function getOwnershipDuration(
  purchaseDateStr: string,
  referenceDate: Date = new Date(),
  thresholdYears = 3
): OwnershipDuration {
  const start = parseLocalDate(purchaseDateStr);
  const end = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  if (start > end) {
    return {
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      isOverThreeYears: false,
      label: '刚刚购入',
    };
  }

  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();
  let days = end.getDate() - start.getDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(end.getFullYear(), end.getMonth(), 0).getDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const totalDays = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const thresholdDate = new Date(
    end.getFullYear() - thresholdYears,
    end.getMonth(),
    end.getDate()
  );
  const isOverThreeYears = start < thresholdDate;

  let label = '';
  if (years > 0 && months > 0) {
    label = `${years}年${months}个月`;
  } else if (years > 0) {
    label = `${years}年${days > 0 ? `${days}天` : ''}`;
  } else if (months > 0) {
    label = `${months}个月`;
  } else {
    label = `${Math.max(1, totalDays)}天`;
  }

  return {
    years,
    months,
    days,
    totalDays,
    isOverThreeYears,
    label,
  };
}
