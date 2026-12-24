/**
 * BusConnect – Date & UTC Utilities
 * Enforces uniform ISO 8601 UTC timestamp serialization and India operating date resolution.
 */

export interface IndiaOperatingDateInfo {
  operatingDate: string; // 'YYYY-MM-DD'
  dayOfWeek: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
}

/**
 * Validates actual calendar date validity against real calendar rules,
 * accounting for 28/29/30/31 day months and leap years.
 */
export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const testDate = new Date(Date.UTC(year, month - 1, day));
  return (
    testDate.getUTCFullYear() === year &&
    testDate.getUTCMonth() === month - 1 &&
    testDate.getUTCDate() === day
  );
}

/**
 * Validates 24-hour time ranges (hour 0-23, min 0-59, sec 0-59).
 */
export function isValidTime(hour: number, min: number, sec: number): boolean {
  return hour >= 0 && hour <= 23 && min >= 0 && min <= 59 && sec >= 0 && sec <= 59;
}

/**
 * Validates timezone offset bounds:
 * - Allows 00:00 through 13:59.
 * - Allows exactly 14:00.
 * - Rejects any offset beyond 14:00 (e.g. +14:01, -14:30, +14:59).
 */
export function isValidTimezoneOffset(offsetHours: number, offsetMinutes: number): boolean {
  if (offsetHours < 0 || offsetMinutes < 0 || offsetMinutes > 59) return false;
  if (offsetHours < 14) return true;
  if (offsetHours === 14 && offsetMinutes === 0) return true;
  return false;
}

/**
 * Serializes dates or datetime strings into strict ISO 8601 UTC strings (YYYY-MM-DDTHH:mm:ss.sssZ).
 * Preserves all 6 fractional digits of MySQL DATETIME(6) without parsing through JS Date.
 * Rejects ambiguous strings lacking an explicit timezone or not matching canonical MySQL format.
 * Strictly verifies calendar validity (e.g. rejects 2026-02-31, non-leap 2025-02-29).
 * Enforces strict timezone offset bounds (00:00 to 14:00).
 * Never interprets ambiguous strings using the machine's local timezone.
 */
export function toIsoUtc(val: Date | string | null | undefined): string | null {
  if (!val) return null;

  // 1. JavaScript Date instances (already parsed UTC / epoch representations)
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val.toISOString();
  }

  if (typeof val === 'string') {
    const s = val.trim();
    if (!s) return null;

    // 2. ISO 8601 UTC string with trailing 'Z' (e.g. '2026-11-15T14:30:00Z', '2026-11-15T14:30:00.123456Z')
    const isoUtcMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?Z$/.exec(s);
    if (isoUtcMatch) {
      const year = Number(isoUtcMatch[1]);
      const month = Number(isoUtcMatch[2]);
      const day = Number(isoUtcMatch[3]);
      const hour = Number(isoUtcMatch[4]);
      const min = Number(isoUtcMatch[5]);
      const sec = Number(isoUtcMatch[6]);

      if (!isValidCalendarDate(year, month, day) || !isValidTime(hour, min, sec)) {
        return null;
      }
      return s;
    }

    // 3. MySQL DATETIME / DATETIME(6) string (e.g. '2026-11-15 14:30:00.123456')
    // Stored as UTC in MySQL per BusConnect architecture. Preserves all 6 microseconds.
    const mysqlMatch = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?$/.exec(s);
    if (mysqlMatch) {
      const year = Number(mysqlMatch[1]);
      const month = Number(mysqlMatch[2]);
      const day = Number(mysqlMatch[3]);
      const hour = Number(mysqlMatch[4]);
      const min = Number(mysqlMatch[5]);
      const sec = Number(mysqlMatch[6]);

      if (!isValidCalendarDate(year, month, day) || !isValidTime(hour, min, sec)) {
        return null;
      }
      return s.replace(' ', 'T') + 'Z';
    }

    // 4. ISO datetime with an explicit valid timezone offset (00:00 through 13:59, or exactly 14:00)
    // Parsing with new Date(s) is deterministic and safe because the offset is explicit (does not use local machine timezone).
    const isoOffsetMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?([+-])(\d{2}):?(\d{2})$/.exec(s);
    if (isoOffsetMatch) {
      const year = Number(isoOffsetMatch[1]);
      const month = Number(isoOffsetMatch[2]);
      const day = Number(isoOffsetMatch[3]);
      const hour = Number(isoOffsetMatch[4]);
      const min = Number(isoOffsetMatch[5]);
      const sec = Number(isoOffsetMatch[6]);
      const offsetHours = Number(isoOffsetMatch[8]);
      const offsetMinutes = Number(isoOffsetMatch[9]);

      if (!isValidCalendarDate(year, month, day) || !isValidTime(hour, min, sec)) {
        return null;
      }

      if (!isValidTimezoneOffset(offsetHours, offsetMinutes)) {
        return null;
      }

      const parsed = new Date(s);
      return isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }

    // 5. Reject all ambiguous strings (e.g. '2026-11-15T14:30:00', '2026-11-15 14:30', 'Nov 15, 2026', '2026/11/15')
    // to strictly prevent accidental local timezone interpretation.
    return null;
  }

  return null;
}

/**
 * Resolves the operational calendar date and 3-letter weekday in Indian Standard Time (Asia/Kolkata).
 * Uses formatToParts() for deterministic, environment-independent decomposition.
 */
export function getIndiaOperatingDate(referenceDate: Date = new Date()): IndiaOperatingDateInfo {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });

  const parts = formatter.formatToParts(referenceDate);
  const partMap: Record<string, string> = {};

  for (const p of parts) {
    partMap[p.type] = p.value;
  }

  return {
    operatingDate: `${partMap.year}-${partMap.month}-${partMap.day}`,
    dayOfWeek: partMap.weekday.toLowerCase() as IndiaOperatingDateInfo['dayOfWeek'],
  };
}
