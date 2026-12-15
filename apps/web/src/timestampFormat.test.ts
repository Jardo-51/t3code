import { describe, expect, it } from "vite-plus/test";

import {
  formatDayAwareTimestamp,
  formatUpcomingTimestamp,
  resolveWeekStartsOn,
} from "./timestampFormat";

describe("system week start", () => {
  it("uses the regional week start when Intl lacks week information", () => {
    function withoutWeekInfo(tag: string) {
      return Object.defineProperties(new Intl.Locale(tag), {
        getWeekInfo: { value: undefined },
        weekInfo: { value: undefined },
      });
    }
    expect(resolveWeekStartsOn(withoutWeekInfo("en-US"))).toBe(0);
    expect(resolveWeekStartsOn(withoutWeekInfo("en-GB"))).toBe(1);
    expect(resolveWeekStartsOn(withoutWeekInfo("en-US-u-fw-mon"))).toBe(1);
    expect(resolveWeekStartsOn(withoutWeekInfo("en-GB-u-fw-sun"))).toBe(0);
  });
});

describe("timestamps in an explicit time zone", () => {
  // 23:00 UTC on July 1 is 7 PM on July 1 in New York, whatever the host zone.
  const now = Date.parse("2026-07-01T23:00:00.000Z");
  const zone = "America/New_York";

  it("picks relative days from the calendar in that zone", () => {
    expect(formatUpcomingTimestamp("2026-07-02T00:30:00.000Z", "12-hour", now, zone)).not.toMatch(
      /tomorrow/,
    );
    expect(formatUpcomingTimestamp("2026-07-02T05:30:00.000Z", "12-hour", now, zone)).toMatch(
      /^tomorrow at /,
    );
    expect(formatDayAwareTimestamp("2026-07-01T03:30:00.000Z", "12-hour", now, zone)).toMatch(
      /^yesterday at /,
    );
  });
});
