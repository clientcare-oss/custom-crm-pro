/**
 * Crofty Voice Usage — Timezone-Aware Date Range, Bucketing & Billing Cycle Utilities
 *
 * Uses workspace timezone (default `America/New_York`) and existing Sunday week-start
 * convention (`weekStartDay = 0`). Computes exact calendar windows, marks incomplete
 * days/weeks/months, and builds equal-elapsed previous-period comparisons when the
 * active period is still in progress.
 */

export type CroftyDatePreset =
  | "today"
  | "last_7_days"
  | "this_week"
  | "last_30_days"
  | "this_month"
  | "last_month"
  | "this_year"
  | "custom";

export type CroftyGroupBy = "day" | "week" | "month";

export interface ZonedYmd {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number;
  minute: number;
  second: number;
}

export interface ResolvedDateRange {
  preset: CroftyDatePreset;
  groupBy: CroftyGroupBy;
  timezone: string;
  weekStartDay: number;
  startUtcIso: string;
  endUtcIso: string;
  startDateLabel: string; // YYYY-MM-DD in workspace tz
  endDateLabel: string; // YYYY-MM-DD in workspace tz
  displayRange: string;
  isIncomplete: boolean;
  previousPeriod: {
    startUtcIso: string;
    endUtcIso: string;
    startDateLabel: string;
    endDateLabel: string;
    displayRange: string;
    isEqualElapsed: boolean;
  };
}

export interface TimeBucketDef {
  key: string;
  label: string;
  startUtcIso: string;
  endUtcIso: string;
  startDate: string;
  endDate: string;
  isIncomplete: boolean;
}

export interface BillingCycleWindow {
  startUtcIso: string;
  endUtcIso: string;
  startDateLabel: string;
  endDateLabel: string;
  displayRange: string;
  isIncomplete: boolean;
}

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatYmd(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function formatShortDate(ymd: string): string {
  const [yStr, mStr, dStr] = ymd.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return ymd;
  return `${MONTH_SHORT[Math.max(0, Math.min(11, m - 1))]} ${d}, ${y}`;
}

export function getZonedParts(date: Date, timezone: string): ZonedYmd {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || "0");
  const hourRaw = get("hour");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: get("minute"),
    second: get("second"),
  };
}

/**
 * Convert a wall-clock date/time in `timezone` into a UTC Date (DST-safe).
 */
export function zonedWallClockToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timezone: string
): Date {
  // Initial guess treating wall clock as UTC
  const guessMs = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const observed = getZonedParts(new Date(guessMs), timezone);
  const observedAsUtc = Date.UTC(
    observed.year,
    observed.month - 1,
    observed.day,
    observed.hour,
    observed.minute,
    observed.second,
    ms
  );
  let adjusted = guessMs + (guessMs - observedAsUtc);
  // Second pass handles DST transition boundaries accurately
  const observed2 = getZonedParts(new Date(adjusted), timezone);
  const observed2AsUtc = Date.UTC(
    observed2.year,
    observed2.month - 1,
    observed2.day,
    observed2.hour,
    observed2.minute,
    observed2.second,
    ms
  );
  adjusted += guessMs - observed2AsUtc;
  return new Date(adjusted);
}

export function addCalendarDays(
  y: number,
  m: number,
  d: number,
  deltaDays: number
): { year: number; month: number; day: number } {
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getDayOfWeekUtc(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
}

function parseYmdSafe(raw: string | undefined): { year: number; month: number; day: number } | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { year: y, month: m, day: d };
}

export function resolveCroftyDateRange(params: {
  preset?: CroftyDatePreset;
  groupBy?: CroftyGroupBy;
  customStartDate?: string;
  customEndDate?: string;
  timezone?: string;
  weekStartDay?: number;
  now?: Date;
}): ResolvedDateRange {
  const timezone = params.timezone || "America/New_York";
  const weekStartDay = params.weekStartDay ?? 0; // Sunday
  const preset: CroftyDatePreset = params.preset || "this_month";
  const groupBy: CroftyGroupBy = params.groupBy || "day";
  const now = params.now ?? new Date();
  const zNow = getZonedParts(now, timezone);

  let startYmd = { year: zNow.year, month: zNow.month, day: 1 };
  let endYmd = { year: zNow.year, month: zNow.month, day: zNow.day };
  let isIncomplete = false;
  let endUtc = now;

  if (preset === "today") {
    startYmd = { year: zNow.year, month: zNow.month, day: zNow.day };
    endYmd = { ...startYmd };
    isIncomplete = true;
    endUtc = now;
  } else if (preset === "last_7_days") {
    startYmd = addCalendarDays(zNow.year, zNow.month, zNow.day, -6);
    endYmd = { year: zNow.year, month: zNow.month, day: zNow.day };
    isIncomplete = true;
    endUtc = now;
  } else if (preset === "this_week") {
    const dow = getDayOfWeekUtc(zNow.year, zNow.month, zNow.day);
    const diff = (dow - weekStartDay + 7) % 7;
    startYmd = addCalendarDays(zNow.year, zNow.month, zNow.day, -diff);
    endYmd = { year: zNow.year, month: zNow.month, day: zNow.day };
    isIncomplete = true;
    endUtc = now;
  } else if (preset === "last_30_days") {
    startYmd = addCalendarDays(zNow.year, zNow.month, zNow.day, -29);
    endYmd = { year: zNow.year, month: zNow.month, day: zNow.day };
    isIncomplete = true;
    endUtc = now;
  } else if (preset === "this_month") {
    startYmd = { year: zNow.year, month: zNow.month, day: 1 };
    endYmd = { year: zNow.year, month: zNow.month, day: zNow.day };
    isIncomplete = true;
    endUtc = now;
  } else if (preset === "last_month") {
    const prevMonthYear = zNow.month === 1 ? zNow.year - 1 : zNow.year;
    const prevMonth = zNow.month === 1 ? 12 : zNow.month - 1;
    startYmd = { year: prevMonthYear, month: prevMonth, day: 1 };
    endYmd = {
      year: prevMonthYear,
      month: prevMonth,
      day: daysInMonth(prevMonthYear, prevMonth),
    };
    isIncomplete = false;
    endUtc = zonedWallClockToUtc(
      endYmd.year,
      endYmd.month,
      endYmd.day,
      23,
      59,
      59,
      999,
      timezone
    );
  } else if (preset === "this_year") {
    startYmd = { year: zNow.year, month: 1, day: 1 };
    endYmd = { year: zNow.year, month: zNow.month, day: zNow.day };
    isIncomplete = true;
    endUtc = now;
  } else if (preset === "custom") {
    const pStart = parseYmdSafe(params.customStartDate) ?? {
      year: zNow.year,
      month: zNow.month,
      day: 1,
    };
    const pEnd = parseYmdSafe(params.customEndDate) ?? {
      year: zNow.year,
      month: zNow.month,
      day: zNow.day,
    };
    const sKey = formatYmd(pStart.year, pStart.month, pStart.day);
    const eKey = formatYmd(pEnd.year, pEnd.month, pEnd.day);
    startYmd = sKey <= eKey ? pStart : pEnd;
    endYmd = sKey <= eKey ? pEnd : pStart;

    const fullEndUtc = zonedWallClockToUtc(
      endYmd.year,
      endYmd.month,
      endYmd.day,
      23,
      59,
      59,
      999,
      timezone
    );
    if (fullEndUtc.getTime() > now.getTime()) {
      isIncomplete = true;
      endUtc = now;
    } else {
      isIncomplete = false;
      endUtc = fullEndUtc;
    }
  }

  const startUtc = zonedWallClockToUtc(
    startYmd.year,
    startYmd.month,
    startYmd.day,
    0,
    0,
    0,
    0,
    timezone
  );

  const startDateLabel = formatYmd(startYmd.year, startYmd.month, startYmd.day);
  const endDateLabel = formatYmd(endYmd.year, endYmd.month, endYmd.day);

  // Previous-period window (uses equal elapsed time for in-progress periods!)
  const elapsedMs = Math.max(1000, endUtc.getTime() - startUtc.getTime());
  let prevStartUtc: Date;
  let prevEndUtc: Date;
  let isEqualElapsed = isIncomplete;

  if (preset === "this_month") {
    const pmYear = startYmd.month === 1 ? startYmd.year - 1 : startYmd.year;
    const pm = startYmd.month === 1 ? 12 : startYmd.month - 1;
    prevStartUtc = zonedWallClockToUtc(pmYear, pm, 1, 0, 0, 0, 0, timezone);
    const pmFullEnd = zonedWallClockToUtc(
      pmYear,
      pm,
      daysInMonth(pmYear, pm),
      23,
      59,
      59,
      999,
      timezone
    );
    prevEndUtc = new Date(Math.min(pmFullEnd.getTime(), prevStartUtc.getTime() + elapsedMs));
    isEqualElapsed = true;
  } else if (preset === "last_month") {
    const pmYear = startYmd.month === 1 ? startYmd.year - 1 : startYmd.year;
    const pm = startYmd.month === 1 ? 12 : startYmd.month - 1;
    prevStartUtc = zonedWallClockToUtc(pmYear, pm, 1, 0, 0, 0, 0, timezone);
    prevEndUtc = zonedWallClockToUtc(
      pmYear,
      pm,
      daysInMonth(pmYear, pm),
      23,
      59,
      59,
      999,
      timezone
    );
    isEqualElapsed = false;
  } else if (preset === "this_year") {
    prevStartUtc = zonedWallClockToUtc(startYmd.year - 1, 1, 1, 0, 0, 0, 0, timezone);
    prevEndUtc = new Date(prevStartUtc.getTime() + elapsedMs);
    isEqualElapsed = true;
  } else if (preset === "this_week") {
    const prevStartYmd = addCalendarDays(startYmd.year, startYmd.month, startYmd.day, -7);
    prevStartUtc = zonedWallClockToUtc(
      prevStartYmd.year,
      prevStartYmd.month,
      prevStartYmd.day,
      0,
      0,
      0,
      0,
      timezone
    );
    prevEndUtc = new Date(prevStartUtc.getTime() + elapsedMs);
    isEqualElapsed = true;
  } else {
    // today, last_7_days, last_30_days, custom
    prevEndUtc = new Date(startUtc.getTime() - 1);
    prevStartUtc = new Date(prevEndUtc.getTime() - elapsedMs + 1);
  }

  const pStartZ = getZonedParts(prevStartUtc, timezone);
  const pEndZ = getZonedParts(prevEndUtc, timezone);
  const pStartLabel = formatYmd(pStartZ.year, pStartZ.month, pStartZ.day);
  const pEndLabel = formatYmd(pEndZ.year, pEndZ.month, pEndZ.day);

  return {
    preset,
    groupBy,
    timezone,
    weekStartDay,
    startUtcIso: startUtc.toISOString(),
    endUtcIso: endUtc.toISOString(),
    startDateLabel,
    endDateLabel,
    displayRange:
      startDateLabel === endDateLabel
        ? formatShortDate(startDateLabel)
        : `${formatShortDate(startDateLabel)} – ${formatShortDate(endDateLabel)}`,
    isIncomplete,
    previousPeriod: {
      startUtcIso: prevStartUtc.toISOString(),
      endUtcIso: prevEndUtc.toISOString(),
      startDateLabel: pStartLabel,
      endDateLabel: pEndLabel,
      displayRange:
        pStartLabel === pEndLabel
          ? formatShortDate(pStartLabel)
          : `${formatShortDate(pStartLabel)} – ${formatShortDate(pEndLabel)}`,
      isEqualElapsed,
    },
  };
}

/**
 * Generates ordered day/week/month buckets covering `range`, flagging incomplete buckets.
 */
export function buildTimeBuckets(range: ResolvedDateRange, now: Date = new Date()): TimeBucketDef[] {
  const { timezone, weekStartDay, groupBy } = range;
  const startParts = parseYmdSafe(range.startDateLabel)!;
  const endParts = parseYmdSafe(range.endDateLabel)!;
  const endKey = range.endDateLabel;
  const nowMs = now.getTime();
  const buckets: TimeBucketDef[] = [];

  if (groupBy === "day") {
    let cur = { ...startParts };
    let guard = 0;
    while (formatYmd(cur.year, cur.month, cur.day) <= endKey && guard < 400) {
      guard += 1;
      const ymd = formatYmd(cur.year, cur.month, cur.day);
      const bStart = zonedWallClockToUtc(cur.year, cur.month, cur.day, 0, 0, 0, 0, timezone);
      const bEnd = zonedWallClockToUtc(cur.year, cur.month, cur.day, 23, 59, 59, 999, timezone);
      buckets.push({
        key: ymd,
        label: `${MONTH_SHORT[cur.month - 1]} ${cur.day}`,
        startUtcIso: bStart.toISOString(),
        endUtcIso: bEnd.toISOString(),
        startDate: ymd,
        endDate: ymd,
        isIncomplete: bEnd.getTime() > nowMs,
      });
      cur = addCalendarDays(cur.year, cur.month, cur.day, 1);
    }
    return buckets;
  }

  if (groupBy === "week") {
    const startDow = getDayOfWeekUtc(startParts.year, startParts.month, startParts.day);
    const offset = (startDow - weekStartDay + 7) % 7;
    let wkStart = addCalendarDays(startParts.year, startParts.month, startParts.day, -offset);
    let guard = 0;
    while (formatYmd(wkStart.year, wkStart.month, wkStart.day) <= endKey && guard < 120) {
      guard += 1;
      const wkEnd = addCalendarDays(wkStart.year, wkStart.month, wkStart.day, 6);
      const sKey = formatYmd(wkStart.year, wkStart.month, wkStart.day);
      const eKey = formatYmd(wkEnd.year, wkEnd.month, wkEnd.day);
      const bStart = zonedWallClockToUtc(
        wkStart.year,
        wkStart.month,
        wkStart.day,
        0,
        0,
        0,
        0,
        timezone
      );
      const bEnd = zonedWallClockToUtc(
        wkEnd.year,
        wkEnd.month,
        wkEnd.day,
        23,
        59,
        59,
        999,
        timezone
      );
      buckets.push({
        key: sKey,
        label: `Wk ${MONTH_SHORT[wkStart.month - 1]} ${wkStart.day}`,
        startUtcIso: bStart.toISOString(),
        endUtcIso: bEnd.toISOString(),
        startDate: sKey,
        endDate: eKey,
        isIncomplete: bEnd.getTime() > nowMs || sKey < range.startDateLabel || eKey > endKey,
      });
      wkStart = addCalendarDays(wkStart.year, wkStart.month, wkStart.day, 7);
    }
    return buckets;
  }

  // groupBy === "month"
  let y = startParts.year;
  let m = startParts.month;
  let guard = 0;
  while ((y < endParts.year || (y === endParts.year && m <= endParts.month)) && guard < 60) {
    guard += 1;
    const dim = daysInMonth(y, m);
    const sKey = formatYmd(y, m, 1);
    const eKey = formatYmd(y, m, dim);
    const bStart = zonedWallClockToUtc(y, m, 1, 0, 0, 0, 0, timezone);
    const bEnd = zonedWallClockToUtc(y, m, dim, 23, 59, 59, 999, timezone);
    buckets.push({
      key: `${y}-${pad2(m)}`,
      label: `${MONTH_SHORT[m - 1]} ${y}`,
      startUtcIso: bStart.toISOString(),
      endUtcIso: bEnd.toISOString(),
      startDate: sKey,
      endDate: eKey,
      isIncomplete: bEnd.getTime() > nowMs,
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return buckets;
}

/**
 * Resolves the customer's active monthly billing cycle window (independent of activity range filter).
 */
export function resolveCurrentBillingCycle(params: {
  anchorDay?: number;
  timezone?: string;
  now?: Date;
}): BillingCycleWindow {
  const timezone = params.timezone || "America/New_York";
  const anchor = Math.max(1, Math.min(28, Math.trunc(params.anchorDay ?? 1)));
  const now = params.now ?? new Date();
  const zNow = getZonedParts(now, timezone);

  let startYear = zNow.year;
  let startMonth = zNow.month;
  if (zNow.day < anchor) {
    startMonth -= 1;
    if (startMonth < 1) {
      startMonth = 12;
      startYear -= 1;
    }
  }
  let nextMonth = startMonth + 1;
  let nextYear = startYear;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }

  const endYmd = addCalendarDays(nextYear, nextMonth, anchor, -1);
  const startUtc = zonedWallClockToUtc(startYear, startMonth, anchor, 0, 0, 0, 0, timezone);
  const endUtc = zonedWallClockToUtc(
    endYmd.year,
    endYmd.month,
    endYmd.day,
    23,
    59,
    59,
    999,
    timezone
  );

  const startDateLabel = formatYmd(startYear, startMonth, anchor);
  const endDateLabel = formatYmd(endYmd.year, endYmd.month, endYmd.day);

  return {
    startUtcIso: startUtc.toISOString(),
    endUtcIso: endUtc.toISOString(),
    startDateLabel,
    endDateLabel,
    displayRange: `${formatShortDate(startDateLabel)} – ${formatShortDate(endDateLabel)}`,
    isIncomplete: endUtc.getTime() > now.getTime(),
  };
}
