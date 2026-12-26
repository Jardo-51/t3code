import { ProjectId, ScheduledTaskId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import { describe, expect, it } from "vite-plus/test";

import { calendarToday, calendarWeekStart, scheduledTaskWeek } from "./scheduledTaskCalendar.logic";

const task: ScheduledTask = {
  id: ScheduledTaskId.make("task"),
  title: "Review issues",
  prompt: "Review open issues",
  enabled: true,
  schedule: { type: "interval", everyMs: 60_000 },
  projectId: ProjectId.make("project"),
  threadId: null,
  workspaceStrategy: { type: "worktree", baseRef: "release" },
  modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "gpt-5.4" },
  runtimeMode: "full-access",
  interactionMode: "default",
  sendMode: "queue",
  createdBy: "user",
  creationSource: "web",
  createdAt: "2026-09-17T00:00:00.000Z",
  updatedAt: "2026-09-17T00:00:00.000Z",
  nextRunAt: null,
  lastRunAt: null,
  lastRunStatus: "never",
  lastRunError: null,
  runCount: 0,
};

describe("scheduled task calendar", () => {
  function weekOf(
    now: string,
    timeZone: string | undefined,
    firstDay: 0 | 1 | 2 | 3 | 4 | 5 | 6,
    offset?: number,
  ) {
    return calendarWeekStart(calendarToday(now, timeZone), timeZone, firstDay, offset);
  }

  function tasksAt(
    week: ReturnType<typeof scheduledTaskWeek>,
    day: number,
    hour: number,
    minute: number,
  ) {
    const row = week.rows.find((entry) => entry.minuteOfDay === hour * 60 + minute);
    return row?.cells[day]?.map((run) => run.task);
  }

  it("uses only the confirmed wall-clock run when the server zone is unavailable", () => {
    const nextRunAt = new Date(2026, 11, 14, 14).toISOString();
    const fixed = {
      ...task,
      nextRunAt,
      schedule: { type: "fixed_time", timeOfDay: "09:00" },
    } as const;
    const cron = {
      ...task,
      nextRunAt,
      schedule: { type: "cron", expression: "0 9 * * *" },
    } as const;
    const missing = scheduledTaskWeek([fixed], weekOf(nextRunAt, undefined, 1));
    const invalid = scheduledTaskWeek([cron], weekOf(nextRunAt, "Unknown/Zone", 1));
    expect(tasksAt(missing, 0, 14, 0)).toEqual([fixed]);
    expect(tasksAt(invalid, 0, 14, 0)).toEqual([cron]);
    expect(missing.rows.flatMap((row) => row.cells.flat())).toHaveLength(1);
    expect(invalid.rows.flatMap((row) => row.cells.flat())).toHaveLength(1);
  });

  it("keeps wall times in the environment zone while intervals advance through a DST change", () => {
    const nextRunAt = "2026-03-07T14:15:00Z";
    const start = weekOf(nextRunAt, "America/New_York", 1);
    const recurring = { ...task, createdAt: nextRunAt };
    const fixed = {
      ...recurring,
      id: ScheduledTaskId.make("fixed"),
      nextRunAt,
      schedule: { type: "fixed_time", timeOfDay: "09:15", weekdays: [6, 0] },
    } as const;
    const interval = {
      ...recurring,
      id: ScheduledTaskId.make("interval"),
      nextRunAt,
      schedule: { type: "interval", everyMs: 86_400_000 },
    } as const;
    const cron = {
      ...recurring,
      id: ScheduledTaskId.make("cron"),
      nextRunAt,
      schedule: { type: "cron", expression: "*/15 9 * * *" },
    } as const;
    const shifted = {
      ...task,
      createdAt: "2026-03-07T00:00:00Z",
      id: ScheduledTaskId.make("shifted"),
      nextRunAt: "2026-03-08T07:30:00Z",
      schedule: { type: "cron", expression: "30 2 * * *" },
    } as const;
    const week = scheduledTaskWeek([fixed, interval, cron, shifted], start);
    expect(tasksAt(week, 6, 3, 30)).toEqual([shifted]);
    expect(tasksAt(week, 5, 9, 0)).toEqual([]);
    expect(tasksAt(week, 5, 9, 15)).toEqual([fixed, interval, cron]);
    expect(tasksAt(week, 5, 9, 30)).toEqual([cron]);
    expect(tasksAt(week, 5, 9, 45)).toEqual([cron]);
    expect(tasksAt(week, 6, 9, 0)).toEqual([cron]);
    expect(tasksAt(week, 6, 9, 15)).toEqual([fixed, cron]);
    expect(tasksAt(week, 6, 10, 15)).toEqual([interval]);
  });

  it("collapses a frequent task into one entry per hour", () => {
    const nextRunAt = "2026-12-14T09:03:00Z";
    const frequent = {
      ...task,
      nextRunAt,
      schedule: { type: "interval", everyMs: 5 * 60_000 },
    } as const;
    const start = weekOf(nextRunAt, "UTC", 1);
    const week = scheduledTaskWeek([frequent], start);
    expect(week.rows.map((row) => row.minuteOfDay % 60)).toEqual(Array(24).fill(0));
    expect(week.rows[9]?.cells[0]).toEqual([
      {
        task: frequent,
        key: `task:${Date.parse(nextRunAt)}`,
        paused: false,
        past: false,
        runs: { count: 12, first: 543, last: 598 },
      },
    ]);
    expect(week.rows.flatMap((row) => row.cells.flat())).toHaveLength(7 * 24);
    expect(week.rows[8]?.cells[0]).toMatchObject([{ paused: false, past: true }]);

    const cron = { ...frequent, schedule: { type: "cron", expression: "*/5 * * * *" } } as const;
    const cronWeek = scheduledTaskWeek([{ ...cron, nextRunAt: "2026-12-14T09:05:00Z" }], start);
    expect(cronWeek.rows.map((row) => row.minuteOfDay % 60)).toEqual(Array(24).fill(0));
    expect(cronWeek.rows[9]?.cells[0]).toMatchObject([
      { paused: false, past: false, runs: { count: 12, first: 540, last: 595 } },
    ]);
  });

  it("shows a one-time run only in its week and greys out runs that won't happen", () => {
    // Santiago skips midnight on September 6. The next Sunday starts at midnight as usual.
    const now = "2026-09-06T15:00:00Z";
    const runAt = "2026-09-13T03:30:00Z";
    const once = { ...task, nextRunAt: runAt, schedule: { type: "once", runAt } } as const;
    const paused = { ...once, id: ScheduledTaskId.make("paused"), enabled: false, nextRunAt: null };
    const webhook = {
      ...task,
      id: ScheduledTaskId.make("webhook"),
      schedule: { type: "webhook", signature: null },
    } as const;
    const tasks = [once, paused, webhook];
    expect(scheduledTaskWeek(tasks, weekOf(now, "America/Santiago", 0)).otherTasks).toEqual(tasks);
    const week = scheduledTaskWeek(tasks, weekOf(now, "America/Santiago", 0, 1));
    expect(week.rows.find((row) => row.minuteOfDay === 30)?.cells[0]).toMatchObject([
      { task: once, paused: false, past: false },
      { task: paused, paused: true, past: false },
    ]);
    expect(week.otherTasks).toEqual([webhook]);
  });

  it("marks a recurring task's runs before its next run as past, and all runs of a disabled one as paused", () => {
    const now = "2026-12-16T05:00:00Z";
    const daily = {
      ...task,
      createdAt: "2026-12-01T00:00:00Z",
      nextRunAt: "2026-12-16T09:00:00Z",
      schedule: { type: "fixed_time", timeOfDay: "09:00" },
    } as const;
    const disabled = { ...daily, id: ScheduledTaskId.make("disabled"), enabled: false };
    const week = scheduledTaskWeek([daily, disabled], weekOf(now, "UTC", 1));
    const runs = week.rows.find((row) => row.minuteOfDay === 9 * 60)?.cells;
    expect(runs?.map((cell) => cell.map((run) => (run.paused ? "paused" : run.past)))).toEqual([
      [true, "paused"],
      [true, "paused"],
      [false, "paused"],
      [false, "paused"],
      [false, "paused"],
      [false, "paused"],
      [false, "paused"],
    ]);
    expect(week.otherTasks).toEqual([]);

    const previous = scheduledTaskWeek([daily], weekOf(now, "UTC", 1, -1));
    const before = previous.rows.find((row) => row.minuteOfDay === 9 * 60)?.cells;
    expect(before?.map((cell) => cell.length)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(before?.flat().every((run) => run.past && !run.paused)).toBe(true);
    expect(scheduledTaskWeek([daily], weekOf(now, "UTC", 1, -3)).otherTasks).toEqual([daily]);
  });
});
