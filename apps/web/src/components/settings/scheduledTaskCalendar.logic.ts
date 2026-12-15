import {
  MIN_SCHEDULED_TASK_INTERVAL_MS,
  parseScheduledTaskCron,
  type ScheduledTask,
} from "@t3tools/contracts";
import * as Cron from "effect/Cron";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";
import * as Result from "effect/Result";

// A midnight DST gap can make one date start at 01:00. Don't carry that hour into later dates.
function calendarDay(start: DateTime.Zoned, days: number) {
  return DateTime.startOf(DateTime.add(start, { days }), "day");
}

function calendarZone(timeZone: string | undefined) {
  return timeZone ? Option.getOrUndefined(DateTime.zoneMakeNamed(timeZone)) : undefined;
}

/** The current date in the calendar's zone, so the week is rebuilt once a day, not every minute. */
export function calendarToday(now: string, timeZone: string | undefined) {
  const zone = calendarZone(timeZone) ?? DateTime.zoneMakeLocal();
  return DateTime.formatIsoDate(DateTime.makeZonedUnsafe(now, { timeZone: zone }));
}

export function calendarWeekStart(
  today: string,
  timeZone: string | undefined,
  firstDay: 0 | 1 | 2 | 3 | 4 | 5 | 6,
  offset = 0,
) {
  const serverZone = calendarZone(timeZone);
  // Noon is never in a DST gap.
  const noon = DateTime.makeZonedUnsafe(`${today}T12:00:00Z`, {
    timeZone: serverZone ?? DateTime.zoneMakeLocal(),
    adjustForTimeZone: true,
  });
  const current = DateTime.startOf(noon, "week", { weekStartsOn: firstDay });
  return {
    start: calendarDay(current, offset * 7),
    hasServerZone: serverZone !== undefined,
  };
}

interface CalendarRun {
  task: ScheduledTask;
  key: string;
  /** Set when the task's runs in this hour are collapsed into this one entry. */
  runs?: { count: number; first: number; last: number };
}

const MINUTE_MS = 60_000;
// More runs than this in one hour collapse into a single entry, so a one-minute
// task renders one entry per hour instead of 1,440 rows.
const MAX_RUNS_PER_HOUR = 4;
const allMinutes = Array.from({ length: 60 }, (_, minute) => minute);

export function scheduledTaskWeek(
  tasks: readonly ScheduledTask[],
  { start, hasServerZone }: ReturnType<typeof calendarWeekStart>,
) {
  const days = Array.from({ length: 7 }, (_, index) => calendarDay(start, index));
  const end = calendarDay(start, 7).epochMilliseconds;
  const firstDay = DateTime.toParts(start).weekDay;
  const slots = new Map<number, CalendarRun[][]>();
  function slot(minuteOfDay: number) {
    let cells = slots.get(minuteOfDay);
    if (!cells) {
      cells = days.map(() => []);
      slots.set(minuteOfDay, cells);
    }
    return cells;
  }
  for (let hour = 0; hour < 24; hour++) slot(hour * 60);
  const otherTasks: ScheduledTask[] = [];

  for (const task of tasks) {
    const { schedule } = task;
    const next = task.nextRunAt ? Date.parse(task.nextRunAt) : NaN;
    if (
      !task.enabled ||
      task.blockedByPolicy !== undefined ||
      !Number.isFinite(next) ||
      next >= end ||
      schedule.type === "webhook"
    ) {
      otherTasks.push(task);
      continue;
    }
    const zoned = (ms: number) => DateTime.makeZonedUnsafe(ms, { timeZone: start.zone });
    let shown = false;
    function add(run: DateTime.Zoned, extraMinutes: readonly number[] = []) {
      const { weekDay, hour, minute } = DateTime.toParts(run);
      const day = (weekDay - firstDay + 7) % 7;
      // The same task can run in both instances of a repeated hour.
      const key = `${task.id}:${run.epochMilliseconds}`;
      if (extraMinutes.length >= MAX_RUNS_PER_HOUR) {
        const runs = {
          count: extraMinutes.length + 1,
          first: hour * 60 + minute,
          last: hour * 60 + Math.max(...extraMinutes),
        };
        slot(hour * 60)[day]!.push({ task, key, runs });
      } else {
        const entry = { task, key };
        slot(hour * 60 + minute)[day]!.push(entry);
        for (const extra of extraMinutes) slot(hour * 60 + extra)[day]!.push(entry);
      }
      shown = true;
    }

    // Older servers omit their zone. Only their next wall-clock run is known.
    if (schedule.type === "once" || (!hasServerZone && schedule.type !== "interval")) {
      if (next >= start.epochMilliseconds) add(zoned(next));
    } else if (schedule.type === "interval") {
      const step = Math.max(MIN_SCHEDULED_TASK_INTERVAL_MS, schedule.everyMs);
      const skip = Math.max(0, Math.ceil((start.epochMilliseconds - next) / step));
      let at = next + skip * step;
      while (at < end) {
        const run = zoned(at);
        const { minute, second, millisecond } = DateTime.toParts(run);
        // Convert once per hour even for a one-minute interval. Recompute at the
        // next hour so repeated and skipped hours follow elapsed time.
        const hourStart = at - minute * MINUTE_MS - second * 1000 - millisecond;
        const remaining: number[] = [];
        at += step;
        while (at < end && at < hourStart + 60 * MINUTE_MS) {
          remaining.push(Math.floor((at - hourStart) / MINUTE_MS));
          at += step;
        }
        add(run, remaining);
      }
    } else if (schedule.type === "fixed_time") {
      const [hour, minute] = schedule.timeOfDay.split(":").map(Number);
      for (const day of days) {
        if (schedule.weekdays?.length && !schedule.weekdays.includes(DateTime.toParts(day).weekDay))
          continue;
        const run = DateTime.mutate(day, (date) => date.setUTCHours(hour!, minute!, 0, 0));
        if (run.epochMilliseconds >= next) add(run);
      }
    } else {
      // The server can shift a run across a DST gap into an hour the expression doesn't match.
      if (next >= start.epochMilliseconds) add(zoned(next));
      const parsed = parseScheduledTaskCron(schedule.expression, start.zone);
      if (Result.isSuccess(parsed)) {
        const cron = parsed.success;
        const minutes = cron.minutes.size ? [...cron.minutes] : allMinutes;
        let cursor = Math.max(next, start.epochMilliseconds - 1);
        while (cursor < end) {
          const at = Cron.next(cron, cursor).getTime();
          if (at >= end || at <= cursor) break;
          const run = zoned(at);
          const { minute } = DateTime.toParts(run);
          // Skip the rest of a matching hour in one step, even for an every-minute cron.
          // A run shifted out of a DST gap need not match the hour it landed in.
          if (minutes.length > 1 && Cron.match(cron, run)) {
            add(
              run,
              minutes.filter((value) => value > minute),
            );
            cursor = DateTime.endOf(run, "hour").epochMilliseconds;
          } else {
            add(run);
            cursor = at;
          }
        }
      }
    }
    if (!shown) otherTasks.push(task);
  }
  const rows = [...slots]
    .toSorted(([a], [b]) => a - b)
    .map(([minuteOfDay, cells]) => ({ minuteOfDay, cells }));
  return { days, rows, otherTasks };
}
