import type { ScheduledTaskId } from "@t3tools/contracts/baseSchemas";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import * as DateTime from "effect/DateTime";
import { part, plural, T, useGT } from "gt-react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";

import { observeResize } from "~/lib/observeResize";
import { useStableCallback } from "~/hooks/useStableCallback";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import { useWeekStartsOn } from "../../hooks/useWeekStartsOn";
import { formatTimeOfDay } from "../../timestampFormat";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import { calendarToday, calendarWeekStart, scheduledTaskWeek } from "./scheduledTaskCalendar.logic";

const TASK_COLORS = [
  "border-sky-500 bg-sky-500/10 hover:bg-sky-500/20",
  "border-violet-500 bg-violet-500/10 hover:bg-violet-500/20",
  "border-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20",
  "border-amber-500 bg-amber-500/10 hover:bg-amber-500/20",
  "border-rose-500 bg-rose-500/10 hover:bg-rose-500/20",
  "border-fuchsia-500 bg-fuchsia-500/10 hover:bg-fuchsia-500/20",
  "border-indigo-500 bg-indigo-500/10 hover:bg-indigo-500/20",
  "border-orange-500 bg-orange-500/10 hover:bg-orange-500/20",
];
const PAUSED_COLOR = "border-muted-foreground/40 bg-muted/60 text-muted-foreground hover:bg-muted";

function taskColors(tasks: readonly ScheduledTask[]) {
  const ordered = tasks.toSorted(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  return new Map(ordered.map(({ id }, index) => [id, TASK_COLORS[index % TASK_COLORS.length]]));
}

function revealFirstRun(grid: HTMLDivElement | null) {
  if (!grid) return;
  const first =
    grid.querySelector("tbody button[data-upcoming]") ?? grid.querySelector("tbody button");
  const today = grid.querySelector("thead th[aria-current=date]");
  const bounds = grid.getBoundingClientRect();
  const run = first?.getBoundingClientRect();
  if (first && run) {
    const previous = first.closest("tr")?.previousElementSibling;
    const top = previous?.getBoundingClientRect().top ?? run.top;
    grid.scrollTop += top - bounds.top - (grid.querySelector("thead")?.clientHeight ?? 0);
  }
  if (today) {
    const timeColumn = grid.querySelector("thead th")?.clientWidth ?? 0;
    grid.scrollLeft += today.getBoundingClientRect().left - bounds.left - timeColumn;
  } else if (run && run.right > bounds.right) {
    grid.scrollLeft += run.right - bounds.right;
  }
}

function DayNavigation({ viewport }: { viewport: RefObject<HTMLDivElement | null> }) {
  const gt = useGT();
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Keep the day arrows in sync with scrolling and viewport changes.
  useEffect(() => {
    const grid = viewport.current;
    if (!grid) return;
    const update = () => {
      setCanGoBack(grid.scrollLeft > 1);
      setCanGoForward(grid.scrollLeft + grid.clientWidth < grid.scrollWidth - 1);
    };
    const stopObserving = observeResize(grid, update);
    grid.addEventListener("scroll", update);
    return () => {
      stopObserving();
      grid.removeEventListener("scroll", update);
    };
  }, [viewport]);
  function move(direction: number) {
    const grid = viewport.current;
    if (!grid) return;
    const day = grid.querySelector("th[scope=col]");
    if (day) grid.scrollBy({ left: direction * day.getBoundingClientRect().width });
  }
  return (
    <div className="flex justify-around @min-[52rem]:hidden">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={gt`Previous day`}
        disabled={!canGoBack}
        onClick={() => move(-1)}
      >
        <ChevronLeftIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={gt`Next day`}
        disabled={!canGoForward}
        onClick={() => move(1)}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  );
}

function RunCount({ count }: { count: number }) {
  const gt = useGT();
  return gt`${plural({ count }, { one: part`${{ count }} run`, other: part`${{ count }} runs` })}`;
}

// A hook, so the grid is cached on the date and minute ticks don't rebuild it.
function useCalendarToday(timeZone: string | undefined) {
  const now = useNowMinute();
  return calendarToday(`${now}:00Z`, timeZone);
}

export function ScheduledTaskCalendar({
  tasks,
  timeZone,
  renderTask,
}: {
  tasks: readonly ScheduledTask[];
  timeZone: string | undefined;
  renderTask: (task: ScheduledTask, close?: () => void) => ReactNode;
}) {
  const gt = useGT();
  // gt calls stay above the other hooks, or React Compiler stops caching the grid below.
  const labels = {
    previousWeek: gt`Previous week`,
    nextWeek: gt`Next week`,
    scheduledRuns: gt`Scheduled runs`,
  };
  const locale = useFormattingLocale();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const viewport = useRef<HTMLDivElement>(null);
  const mountGrid = useStableCallback((grid: HTMLDivElement | null) => {
    viewport.current = grid;
    revealFirstRun(grid);
  });
  const [offset, setOffset] = useState(0);
  const [selection, setSelection] = useState<{
    id: ScheduledTaskId;
    date: string;
    time: string;
    runs: number | undefined;
  } | null>(null);
  const weekStartsOn = useWeekStartsOn();
  const today = useCalendarToday(timeZone);
  // By id, so running or pausing the task from the dialog does not close it.
  const selected = selection && tasks.find((task) => task.id === selection.id);
  if (selection && !selected) setSelection(null);
  const week = calendarWeekStart(today, timeZone, weekStartsOn, offset);
  const { start } = week;
  const colors = taskColors(tasks);
  const { days, rows, otherTasks } = scheduledTaskWeek(tasks, week);
  const zone = DateTime.zoneToString(start.zone);
  const dates = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const weekday = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    weekday: "short",
    day: "numeric",
  });
  const range = dates.formatRange(start.epochMilliseconds, days[6]!.epochMilliseconds);
  const time = (minuteOfDay: number) =>
    formatTimeOfDay(
      `${Math.floor(minuteOfDay / 60)}:${String(minuteOfDay % 60).padStart(2, "0")}`,
      timestampFormat,
    );
  const close = () => setSelection(null);
  return (
    <>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <div className="text-sm font-medium" aria-live="polite">
            {range} <span className="text-xs font-normal text-muted-foreground">{zone}</span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={labels.previousWeek}
              onClick={() => setOffset(offset - 1)}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="ghost-muted"
              size="xs"
              disabled={offset === 0}
              onClick={() => setOffset(0)}
            >
              <T>This week</T>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={labels.nextWeek}
              onClick={() => setOffset(offset + 1)}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        </div>
        {otherTasks.length === tasks.length ? (
          <p className="px-4 py-3 text-sm text-muted-foreground">
            <T>No runs this week</T>
          </p>
        ) : (
          <div
            ref={mountGrid}
            key={start.epochMilliseconds}
            className="@container max-h-[60vh] snap-x snap-mandatory scroll-ps-18 overflow-auto rounded-b-xl border-t border-border/50"
          >
            <table
              className="w-[calc(4.5rem+(100%-4.5rem)*7/var(--days))] table-fixed [--days:2] @min-[26rem]:[--days:3] @min-[35rem]:[--days:4] @min-[42rem]:[--days:5] @min-[52rem]:[--days:7] border-separate border-spacing-0 text-xs tabular-nums"
              aria-label={labels.scheduledRuns}
            >
              <thead className="sticky top-0 z-10 bg-card">
                <tr>
                  <th className="sticky left-0 z-10 w-18 border-b bg-card">
                    <DayNavigation viewport={viewport} />
                  </th>
                  {days.map((day) => {
                    const date = DateTime.formatIsoDate(day);
                    return (
                      <th
                        scope="col"
                        key={date}
                        aria-current={date === today ? "date" : undefined}
                        className="snap-start border-b border-l py-2 font-medium text-muted-foreground aria-[current=date]:bg-primary/10 aria-[current=date]:text-primary"
                      >
                        {weekday.format(day.epochMilliseconds)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ minuteOfDay, cells }) => (
                  <tr key={minuteOfDay}>
                    <th
                      scope="row"
                      className="sticky left-0 h-7 border-b border-border/50 bg-card px-2 py-1.5 text-right align-top text-2xs font-medium whitespace-nowrap text-muted-foreground"
                    >
                      {time(minuteOfDay)}
                    </th>
                    {cells.map((cell, day) => (
                      <td
                        key={days[day]!.epochMilliseconds}
                        className="space-y-1 border-b border-l border-border/50 p-0.5 align-top"
                      >
                        {cell.map(({ task, key, paused, past, runs }) => (
                          <button
                            key={key}
                            type="button"
                            aria-haspopup="dialog"
                            data-upcoming={paused || past ? undefined : ""}
                            onClick={() =>
                              setSelection({
                                id: task.id,
                                date: dates.format(days[day]!.epochMilliseconds),
                                time: runs
                                  ? `${time(runs.first)}–${time(runs.last)}`
                                  : time(minuteOfDay),
                                runs: runs?.count,
                              })
                            }
                            className={cn(
                              "block w-full scroll-mt-9 cursor-pointer rounded-md border-s-2 px-1.5 py-1 text-start leading-4 font-medium wrap-anywhere focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                              paused ? PAUSED_COLOR : colors.get(task.id),
                              past && "opacity-60",
                            )}
                          >
                            {task.title}
                            {runs ? (
                              <span className="block font-normal text-muted-foreground">
                                <RunCount count={runs.count} />
                              </span>
                            ) : null}
                          </button>
                        ))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {otherTasks.length > 0 && otherTasks.length < tasks.length ? (
        <h3 className="px-4 py-2 text-xs font-medium text-muted-foreground">
          <T>Other tasks</T>
        </h3>
      ) : null}
      {otherTasks.map((task) => renderTask(task))}
      {selection && selected ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) close();
          }}
        >
          <DialogPopup>
            <DialogHeader>
              <DialogTitle>
                {selection.date} · {zone}
              </DialogTitle>
              <DialogDescription>
                {selection.time}
                {selection.runs ? (
                  <>
                    {" · "}
                    <RunCount count={selection.runs} />
                  </>
                ) : null}
              </DialogDescription>
            </DialogHeader>
            <DialogPanel>{renderTask(selected, close)}</DialogPanel>
          </DialogPopup>
        </Dialog>
      ) : null}
    </>
  );
}
