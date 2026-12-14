import type { ScheduledTask, ScheduledTaskId } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { T, useGT, useLocale } from "gt-react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { formatTimeOfDay, weekStartsOn } from "../../timestampFormat";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import { calendarWeekStart, scheduledTaskWeek } from "./scheduledTaskCalendar.logic";

function revealFirstRun(grid: HTMLDivElement | null) {
  const first = grid?.querySelector("tbody button");
  if (!grid || !first) return;
  const distance = first.getBoundingClientRect().top - grid.getBoundingClientRect().top;
  if (distance + first.clientHeight > grid.clientHeight)
    grid.scrollTop = distance - grid.clientHeight / 3;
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
  const locale = useLocale();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const [offset, setOffset] = useState(0);
  const [selection, setSelection] = useState<{
    id: ScheduledTaskId;
    day: number;
    hour: number;
  } | null>(null);
  const now = useNowMinute();
  const current = calendarWeekStart(`${now}:00Z`, timeZone, weekStartsOn ?? 1);
  const start = DateTime.add(current, { days: offset * 7 });
  const { days, hours, otherTasks } = scheduledTaskWeek(tasks, start);
  const zone = DateTime.zoneToString(start.zone);
  const today = DateTime.formatIsoDate(
    DateTime.makeZonedUnsafe(`${now}:00Z`, { timeZone: start.zone }),
  );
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
  const time = (hour: number, minute: number) =>
    formatTimeOfDay(`${hour}:${String(minute).padStart(2, "0")}`, timestampFormat);
  const selected =
    selection && hours[selection.hour]![selection.day]!.find((run) => run.task.id === selection.id);
  if (selection && !selected) setSelection(null);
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
              aria-label={gt`Previous week`}
              disabled={offset === 0}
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
              aria-label={gt`Next week`}
              onClick={() => setOffset(offset + 1)}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        </div>
        {otherTasks.length === tasks.length ? (
          <p className="px-4 py-3 text-sm text-muted-foreground">
            <T>No upcoming runs this week</T>
          </p>
        ) : (
          <div
            ref={revealFirstRun}
            key={start.epochMilliseconds}
            className="max-h-[55vh] overflow-auto rounded-b-xl border-t border-border/50"
          >
            <table
              className="w-full min-w-[42rem] table-fixed border-separate border-spacing-0 text-xs tabular-nums"
              aria-label={gt`Upcoming runs`}
            >
              <thead className="sticky top-0 z-10 bg-card">
                <tr>
                  <th className="sticky left-0 w-18 border-b bg-card" />
                  {days.map((day) => {
                    const date = DateTime.formatIsoDate(day);
                    return (
                      <th
                        scope="col"
                        key={date}
                        aria-current={date === today ? "date" : undefined}
                        className="border-b border-l py-2 font-medium text-muted-foreground aria-[current=date]:bg-primary/10 aria-[current=date]:text-primary"
                      >
                        {weekday.format(day.epochMilliseconds)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {hours.map((row, hour) => (
                  <tr key={time(hour, 0)}>
                    <th
                      scope="row"
                      className="sticky left-0 h-7 border-b border-border/50 bg-card px-2 py-1 text-right align-top text-2xs font-normal whitespace-nowrap text-muted-foreground"
                    >
                      {time(hour, 0)}
                    </th>
                    {row.map((cell, day) => (
                      <td
                        key={days[day]!.epochMilliseconds}
                        className="space-y-1 border-b border-l border-border/50 p-0.5 align-top"
                      >
                        {cell.map(({ task, minutes }) => {
                          const first = time(hour, minutes[0]!);
                          return (
                            <SharedTooltipTrigger
                              key={task.id}
                              label={task.title}
                              render={
                                <button
                                  type="button"
                                  aria-haspopup="dialog"
                                  onClick={() => setSelection({ id: task.id, day, hour })}
                                  className="block w-full rounded-md border-s-2 border-primary/60 bg-primary/10 px-1.5 py-1 text-start hover:bg-primary/20 focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring"
                                />
                              }
                            >
                              <span className="block truncate text-3xs">
                                {first}
                                {minutes.length > 1 ? ` +${minutes.length - 1}` : null}
                              </span>
                              <span className="block truncate font-medium">{task.title}</span>
                            </SharedTooltipTrigger>
                          );
                        })}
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
                {dates.format(days[selection.day]!.epochMilliseconds)} · {zone}
              </DialogTitle>
              <DialogDescription className="max-h-32 overflow-y-auto">
                {selected.minutes.map((minute) => time(selection.hour, minute)).join(", ")}
              </DialogDescription>
            </DialogHeader>
            <DialogPanel>{renderTask(selected.task, close)}</DialogPanel>
          </DialogPopup>
        </Dialog>
      ) : null}
    </>
  );
}
