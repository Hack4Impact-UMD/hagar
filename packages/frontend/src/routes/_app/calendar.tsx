import type {
  CalendarRef,
  DayCellInfo,
  EventDisplayInfo,
  EventInput,
} from "@fullcalendar/react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import classicThemePlugin from "@fullcalendar/react/themes/classic";
import type { CampaignColor, UserRegion } from "@repo/common";
import { userRegions } from "@repo/common";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { pageTitle } from "@frontend/lib/pageTitle.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@frontend/components/ui/button.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@frontend/components/ui/select.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@frontend/components/ui/tooltip.tsx";
import { CAMPAIGN_COLOR_CLASS } from "@frontend/lib/campaign-colors.ts";
import {
  campaignDateToDay,
  exclusiveEndDay,
} from "@frontend/lib/campaign-dates.ts";
import { trpc } from "@frontend/lib/trpc.ts";

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const ALL_REGIONS = "all";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function currentYearMonth(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function parseMonthParam(raw: unknown, fallback = currentYearMonth()): string {
  if (typeof raw === "string" && MONTH_PATTERN.test(raw)) {
    return raw;
  }
  return fallback;
}

function parseYearMonth(month: string): {
  year: number;
  monthIndex: number;
} {
  const [yearStr, monthStr] = month.split("-");
  return {
    year: Number(yearStr),
    monthIndex: Number(monthStr) - 1,
  };
}

function shiftMonth(month: string, delta: number): string {
  const { year, monthIndex } = parseYearMonth(month);
  const shifted = new Date(year, monthIndex + delta, 1);
  return currentYearMonth(shifted);
}

const MONTH_HEADING_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
});

function formatMonthHeading(month: string): string {
  const { year, monthIndex } = parseYearMonth(month);
  return MONTH_HEADING_FORMATTER.format(new Date(year, monthIndex, 1));
}

function monthStartDate(month: string): Date {
  const { year, monthIndex } = parseYearMonth(month);
  return new Date(year, monthIndex, 1);
}

function renderDayCell(arg: DayCellInfo) {
  return (
    <div className="pt-2 pr-2.5">
      <span
        className={
          arg.isToday
            ? "inline-flex size-7 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
            : arg.isOther
              ? "inline-flex size-7 items-center justify-center text-sm font-medium text-muted-foreground"
              : "inline-flex size-7 items-center justify-center text-sm font-medium text-foreground"
        }
      >
        {arg.dayNumberText}
      </span>
    </div>
  );
}

function renderCampaignEvent(arg: EventDisplayInfo) {
  const campaignId = String(arg.event.extendedProps.campaignId ?? arg.event.id);
  const region = String(arg.event.extendedProps.region ?? "");
  const color = arg.event.extendedProps.color as CampaignColor;
  const title = arg.event.title;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to={`/campaigns/${campaignId}` as "/campaigns"}
          data-testid={`campaign-event-${campaignId}`}
          className={`${CAMPAIGN_COLOR_CLASS[color]} mx-2 flex h-6.5 w-[calc(100%-1rem)] items-center truncate rounded-full px-3 text-sm leading-none font-semibold text-white transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
        >
          <span className="truncate">{title}</span>
        </Link>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>
        <span>
          {title}
          {region ? ` (${region})` : ""}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

export const Route = createFileRoute("/_app/calendar")({
  head: () => pageTitle("Calendar"),
  validateSearch: (search: Record<string, unknown>) => ({
    month: parseMonthParam(search.month),
  }),
  component: CalendarPage,
});

function CalendarPage() {
  const { month } = Route.useSearch();
  const navigate = Route.useNavigate();
  const todayMonth = currentYearMonth();
  const [region, setRegion] = useState<UserRegion | undefined>();
  const calendarRef = useRef<CalendarRef | null>(null);

  const campaignsQuery = useQuery(trpc.campaigns.list.queryOptions());

  useEffect(() => {
    calendarRef.current?.getApi().gotoDate(monthStartDate(month));
  }, [month]);

  const setMonth = (nextMonth: string) => {
    void navigate({
      search: (prev) => ({ ...prev, month: nextMonth }),
    });
  };

  const events = useMemo<EventInput[]>(() => {
    if (!campaignsQuery.data) return [];

    const visibleCampaigns = region
      ? campaignsQuery.data.filter((c) => c.region === region)
      : campaignsQuery.data;

    return visibleCampaigns.map((campaign) => ({
      id: campaign.campaignId,
      title: campaign.name,
      start: campaignDateToDay(campaign.startDate),
      end: exclusiveEndDay(campaign.endDate),
      allDay: true,
      extendedProps: {
        campaignId: campaign.campaignId,
        region: campaign.region,
        color: campaign.color,
      },
    }));
  }, [campaignsQuery.data, region]);

  const isLoading = campaignsQuery.isLoading;
  const isError = campaignsQuery.isError;

  return (
    <TooltipProvider>
      <main className="flex h-dvh flex-1 flex-col overflow-hidden px-6 pt-8 pb-4 md:pr-10 md:pl-14">
        <header className="mb-6">
          <h1
            data-testid="calendar"
            className="text-[2.1875rem] leading-[normal] font-bold text-foreground"
          >
            Calendar
          </h1>
        </header>

        <section
          aria-label="Calendar controls"
          className="mb-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Previous month"
              data-testid="prev-month"
              className="-ml-2.5"
              onClick={() => setMonth(shiftMonth(month, -1))}
            >
              <CaretLeftIcon className="size-4" aria-hidden />
            </Button>
            <h2
              data-testid="calendar-month"
              className="text-xl font-semibold text-foreground"
            >
              {formatMonthHeading(month)}
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Next month"
              data-testid="next-month"
              onClick={() => setMonth(shiftMonth(month, 1))}
            >
              <CaretRightIcon className="size-4" aria-hidden />
            </Button>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              data-testid="today-button"
              className="h-10 border-primary text-primary hover:bg-primary/5 hover:text-primary"
              disabled={month === todayMonth}
              onClick={() => setMonth(todayMonth)}
            >
              Today
            </Button>

            <Select
              value={region ?? ALL_REGIONS}
              onValueChange={(next) =>
                setRegion(
                  next === ALL_REGIONS ? undefined : (next as UserRegion),
                )
              }
            >
              <SelectTrigger
                aria-label="Filter by region"
                data-testid="calendar-region-filter"
                className="data-[size=default]:h-10 min-w-40 border-primary bg-background text-primary shadow-none [&_svg]:text-primary!"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_REGIONS}>All regions</SelectItem>
                {userRegions.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </section>

        {isLoading ? (
          <CalendarLoadingGrid month={month} />
        ) : isError ? (
          <div
            role="alert"
            data-testid="calendar-error"
            className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-border py-20 text-center"
          >
            <p className="text-sm text-destructive">
              Campaigns are unable to load, please try again.
            </p>
            <Button
              type="button"
              variant="outline"
              data-testid="calendar-retry"
              onClick={() => void campaignsQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <div
            data-testid="calendar-grid"
            data-count={events.length}
            className="hagar-calendar flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-background"
          >
            <FullCalendar
              ref={calendarRef}
              plugins={[classicThemePlugin, dayGridPlugin]}
              initialView="dayGridMonth"
              initialDate={monthStartDate(month)}
              headerToolbar={false}
              height="100%"
              dayMaxEvents={3}
              fixedWeekCount={false}
              dayHeaderClass="py-2.5 text-sm font-semibold text-foreground"
              blockEventClass="hagar-event-bar rounded-full border-0 bg-transparent shadow-none"
              dayCellTopContent={renderDayCell}
              eventContent={renderCampaignEvent}
              events={events}
            />
          </div>
        )}
      </main>
    </TooltipProvider>
  );
}
function monthCellCount(month: string): number {
  const { year, monthIndex } = parseYearMonth(month);
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  return Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
}

function CalendarLoadingGrid({ month }: { month: string }) {
  const cellCount = monthCellCount(month);
  const lastRowStart = cellCount - 7;

  return (
    <div
      data-testid="calendar-loading"
      aria-label="Loading calendar"
      className="overflow-hidden rounded-2xl border border-border"
    >
      <div className="grid grid-cols-7 border-b border-border">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="px-3 py-2 text-sm font-semibold text-foreground"
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: cellCount }, (_, index) => (
          <div
            key={index}
            className={
              index >= lastRowStart
                ? "flex h-20 flex-col justify-between border-r border-border p-3 nth-[7n]:border-r-0"
                : "flex h-20 flex-col justify-between border-r border-b border-border p-3 nth-[7n]:border-r-0"
            }
          >
            <Skeleton className="ml-auto size-6 rounded-full" />
            {index % 6 === 1 ? (
              <Skeleton className="h-5 w-4/5 rounded-full" />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
