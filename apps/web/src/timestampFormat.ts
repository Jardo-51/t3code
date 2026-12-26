import { type TimestampFormat } from "@t3tools/contracts/settings";
import { mSource, getLocale, msg } from "gt-react";

import { DEFAULT_LOCALE } from "./i18n/locales";
import type { MessageResolver } from "./i18n/messages";

function getTimestampFormatOptions(
  timestampFormat: TimestampFormat,
  includeSeconds: boolean,
): Intl.DateTimeFormatOptions {
  const baseOptions: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
    ...(includeSeconds ? { second: "2-digit" } : {}),
  };

  if (timestampFormat === "locale") {
    return baseOptions;
  }

  return {
    ...baseOptions,
    hour12: timestampFormat === "12-hour",
  };
}

function resolveTimestampLocale(systemLocale: string | null | undefined): string | undefined {
  const tag = systemLocale?.trim();
  if (!tag) return undefined;

  try {
    // Reject structurally invalid tags; let ICU fall back for valid tags it lacks data for.
    Intl.DateTimeFormat.supportedLocalesOf([tag]);
    return tag;
  } catch {
    return undefined;
  }
}

function readHostSystemLocale(): string | null {
  if (typeof window === "undefined") return null;
  return window.desktopBridge?.getSystemLocale() ?? null;
}

const timestampLocale = resolveTimestampLocale(readHostSystemLocale());

const WEEKDAY_INDEXES = [0, 1, 2, 3, 4, 5, 6] as const;
type WeekdayIndex = (typeof WEEKDAY_INDEXES)[number];

type LocaleWithWeekInfo = Intl.Locale & {
  readonly weekInfo?: { readonly firstDay: number };
  getWeekInfo?: () => { readonly firstDay: number };
};

// Unicode CLDR supplementalData.xml, weekData/firstDay. Unlisted regions start on Monday.
const SUNDAY_FIRST = new Set(
  "AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW".split(
    " ",
  ),
);
const SATURDAY_FIRST = new Set("AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY".split(" "));

export function resolveWeekStartsOn(locale: LocaleWithWeekInfo): WeekdayIndex {
  // Week info counts Monday as 1 and Sunday as 7. Date#getDay counts Sunday as 0.
  const firstDay = locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay;
  if (firstDay !== undefined) return WEEKDAY_INDEXES[firstDay % 7]!;

  const override = /-fw-([a-z]{3})(?:-|$)/.exec(locale.toString())?.[1];
  if (override) {
    const index = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(override);
    if (index >= 0) return WEEKDAY_INDEXES[index]!;
  }
  if (locale.calendar === "iso8601") return 1;
  const region = locale.region ?? locale.maximize().region ?? "";
  if (SUNDAY_FIRST.has(region)) return 0;
  if (SATURDAY_FIRST.has(region)) return 6;
  return region === "MV" ? 5 : 1;
}

// DateTimeFormat drops the Unicode first-weekday override from its resolved locale.
const browserLocale = typeof navigator === "undefined" ? undefined : navigator.language;
const weekLocale =
  timestampLocale ??
  (browserLocale?.includes("-fw-")
    ? browserLocale
    : Intl.DateTimeFormat().resolvedOptions().locale);
const localeWeekStart = resolveWeekStartsOn(new Intl.Locale(weekLocale));

export function systemWeekStartsOn(localHostWeekStart?: WeekdayIndex): WeekdayIndex {
  if (timestampLocale || weekLocale.includes("-fw-")) return localeWeekStart;
  return localHostWeekStart ?? localeWeekStart;
}

// A formatter keeps the default zone it was built in, so default-zone formatters run in UTC
// on the wall-clock time, which Date reads from the current zone.
function wallClockAsUtc(date: Date): Date {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
}

const timestampFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getTimestampFormatter(
  timestampFormat: TimestampFormat,
  includeSeconds: boolean,
  timeZone = "UTC",
  locale = timestampLocale,
): Intl.DateTimeFormat {
  const cacheKey = `${timestampFormat}:${includeSeconds ? "seconds" : "minutes"}:${timeZone}:${locale ?? ""}`;
  const cachedFormatter = timestampFormatterCache.get(cacheKey);
  if (cachedFormatter) {
    return cachedFormatter;
  }

  const hourCycle =
    timestampFormat === "locale" && locale !== timestampLocale
      ? getTimestampFormatter(timestampFormat, includeSeconds).resolvedOptions().hourCycle
      : undefined;
  const formatter = new Intl.DateTimeFormat(locale, {
    ...getTimestampFormatOptions(timestampFormat, includeSeconds),
    ...(hourCycle === undefined ? {} : { hourCycle }),
    timeZone,
  });
  timestampFormatterCache.set(cacheKey, formatter);
  return formatter;
}

function formatTime(date: Date, timestampFormat: TimestampFormat, timeZone?: string): string {
  return timeZone
    ? getTimestampFormatter(timestampFormat, false, timeZone).format(date)
    : getTimestampFormatter(timestampFormat, false).format(wallClockAsUtc(date));
}

export function resolveHour12(timestampFormat: TimestampFormat): boolean {
  return getTimestampFormatter(timestampFormat, false).resolvedOptions().hour12 ?? false;
}

export function parseTimestampDate(isoDate: string): Date | null {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? null : date;
}

// English keeps its ordinal day-before-month form; other UI languages use their own long date.
const monthNameFormatter = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });
const longDateFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getLongDateFormatter(locale: string): Intl.DateTimeFormat {
  let formatter = longDateFormatterCache.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    longDateFormatterCache.set(locale, formatter);
  }
  return formatter;
}

function ordinalSuffix(day: number): string {
  const lastTwo = day % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return "th";
  switch (day % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

export function formatChatTimestampTooltip(
  isoDate: string,
  timestampFormat: TimestampFormat,
  resolve: MessageResolver = mSource,
): string {
  const date = parseTimestampDate(isoDate);
  if (!date) return "";
  const time = formatTime(date, timestampFormat);
  const locale = getLocale();
  if (locale !== DEFAULT_LOCALE) {
    const longDate = getLongDateFormatter(locale).format(wallClockAsUtc(date));
    return resolve(
      msg({ context: "message time, then its date" })`${{ time }}, ${{ date: longDate }}`,
    );
  }
  const day = date.getDate();
  const month = monthNameFormatter.format(wallClockAsUtc(date));
  const year = date.getFullYear();
  return `${time}, ${day}${ordinalSuffix(day)} ${month} ${year}`;
}

export function formatFullTimestamp(isoDate: string, timestampFormat: TimestampFormat): string {
  return new Date(isoDate).toLocaleString(
    timestampLocale,
    timestampFormat === "locale" ? undefined : { hour12: timestampFormat === "12-hour" },
  );
}

export function formatShortTimestamp(
  isoDate: string,
  timestampFormat: TimestampFormat,
  locale?: string,
): string {
  const date = parseTimestampDate(isoDate);
  if (!date) return "";
  return getTimestampFormatter(timestampFormat, false, "UTC", locale).format(wallClockAsUtc(date));
}

const dateTimeFormatterCache = new Map<TimestampFormat, Intl.DateTimeFormat>();

export function formatDateTimeTimestamp(isoDate: string, timestampFormat: TimestampFormat): string {
  const date = parseTimestampDate(isoDate);
  if (!date) return "";
  let formatter = dateTimeFormatterCache.get(timestampFormat);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(timestampLocale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
      ...(timestampFormat === "locale" ? {} : { hour12: timestampFormat === "12-hour" }),
    });
    dateTimeFormatterCache.set(timestampFormat, formatter);
  }
  return formatter.format(wallClockAsUtc(date));
}

/** A wall-clock `H:MM` or `HH:MM` that names no date or zone, such as a daily schedule's time. */
export function formatTimeOfDay(timeOfDay: string, timestampFormat: TimestampFormat): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeOfDay);
  if (!match) return timeOfDay;
  // Default-zone formatters run in UTC, so the host zone cannot shift the wall time.
  return getTimestampFormatter(timestampFormat, false).format(
    Date.UTC(2000, 0, 1, Number(match[1]), Number(match[2])),
  );
}

const numericDateOptions: Intl.DateTimeFormatOptions = { month: "numeric", day: "numeric" };
const numericDateWithYearOptions: Intl.DateTimeFormatOptions = {
  ...numericDateOptions,
  year: "numeric",
};
const numericDateFormatter = new Intl.DateTimeFormat(timestampLocale, {
  ...numericDateOptions,
  timeZone: "UTC",
});
const numericDateWithYearFormatter = new Intl.DateTimeFormat(timestampLocale, {
  ...numericDateWithYearOptions,
  timeZone: "UTC",
});

interface CalendarDay {
  year: number;
  /** Days since the epoch, so differences are whole days across DST shifts. */
  index: number;
}

function calendarDay(date: Date, timeZone: string | undefined): CalendarDay {
  if (!timeZone) {
    const year = date.getFullYear();
    return { year, index: Date.UTC(year, date.getMonth(), date.getDate()) / 86_400_000 };
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((entry) => entry.type === type)?.value);
  const year = part("year");
  return { year, index: Date.UTC(year, part("month") - 1, part("day")) / 86_400_000 };
}

function formatNumericDate(date: Date, sameYear: boolean, timeZone: string | undefined): string {
  if (!timeZone) {
    return (sameYear ? numericDateFormatter : numericDateWithYearFormatter).format(
      wallClockAsUtc(date),
    );
  }
  return new Intl.DateTimeFormat(timestampLocale, {
    ...(sameYear ? numericDateOptions : numericDateWithYearOptions),
    timeZone,
  }).format(date);
}

export function formatDayAwareTimestamp(
  isoDate: string,
  timestampFormat: TimestampFormat,
  nowMs: number = Date.now(),
  timeZone?: string,
  resolve: MessageResolver = mSource,
): string {
  const date = parseTimestampDate(isoDate);
  if (!date) return "";
  const time = formatTime(date, timestampFormat, timeZone);

  const today = calendarDay(new Date(nowMs), timeZone);
  const messageDay = calendarDay(date, timeZone);
  const dayDiff = today.index - messageDay.index;

  if (dayDiff <= 0) return time;
  if (dayDiff === 1) return resolve(msg`yesterday at ${{ time }}`);
  return `${formatNumericDate(date, messageDay.year === today.year, timeZone)} ${time}`;
}

/** `timeZone` overrides the system's current zone. */
export function formatUpcomingTimestamp(
  isoDate: string,
  timestampFormat: TimestampFormat,
  nowMs: number = Date.now(),
  timeZone?: string,
  resolve: MessageResolver = mSource,
): string {
  const date = parseTimestampDate(isoDate);
  if (!date) return "";
  const time = formatTime(date, timestampFormat, timeZone);

  const today = calendarDay(new Date(nowMs), timeZone);
  const targetDay = calendarDay(date, timeZone);
  const dayDiff = targetDay.index - today.index;

  if (dayDiff < 0) {
    return formatDayAwareTimestamp(isoDate, timestampFormat, nowMs, timeZone, resolve);
  }
  if (dayDiff === 0) return time;
  if (dayDiff === 1) return resolve(msg`tomorrow at ${{ time }}`);
  return `${formatNumericDate(date, targetDay.year === today.year, timeZone)} ${time}`;
}
