import { cn } from "cn";
import { chartWidth, userRegions } from "@repo/common";
import type {
  ChartData,
  ChartDefinition,
  ChartWidth,
  ChartId,
  EmailCampaignSummary,
  EmailListSummary,
  UserRegion,
  UtcDateString,
} from "@repo/common";
import {
  CalendarBlankIcon,
  CaretDownIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react";
import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { useEffect, useId, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@frontend/components/ui/button.tsx";
import { chartCeiling } from "@frontend/lib/chartFormat.ts";
import { Calendar } from "@frontend/components/ui/calendar.tsx";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@frontend/components/ui/chart.tsx";
import type { ChartConfig } from "@frontend/components/ui/chart.tsx";
import { Checkbox } from "@frontend/components/ui/checkbox.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@frontend/components/ui/dialog.tsx";
import { Input } from "@frontend/components/ui/input.tsx";
import { Label } from "@frontend/components/ui/label.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@frontend/components/ui/popover.tsx";
import {
  RadioGroup,
  RadioGroupItem,
} from "@frontend/components/ui/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@frontend/components/ui/select.tsx";
import { Skeleton } from "@frontend/components/ui/skeleton.tsx";
import {
  CHART_COLORS,
  CHART_TYPES,
  DEFAULT_CHART_COLOR,
  CUSTOM,
  FIELDS,
  NOW,
  PRESETS,
  chartToForm,
  formToChart,
  newChartForm,
  paramsOf,
  presetOf,
  resolveDates,
} from "@frontend/lib/chartForm.ts";
import type {
  Ago,
  Channel,
  ChartForm,
  DateControl,
  Field,
  ParamKey,
} from "@frontend/lib/chartForm.ts";
import { EMAIL_CAMPAIGN_METRIC_LABELS } from "@frontend/lib/emailMetrics.ts";
import { trpc } from "@frontend/lib/trpc.ts";

interface ChartEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // leave out when adding
  initial?: ChartDefinition;
  onSave: (chart: ChartDefinition) => void;
}

export function ChartEditorDialog({
  open,
  onOpenChange,
  initial,
  onSave,
}: ChartEditorDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        // the customize step (the only one with a form) is wider so the preview
        // fits beside the settings
        className="flex h-215 max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-180 sm:has-[form]:max-w-300"
      >
        {/* content unmounts on close so each open starts fresh */}
        <ChartEditor initial={initial} onSave={onSave} />
      </DialogContent>
    </Dialog>
  );
}

function ChartEditor({
  initial,
  onSave,
}: Pick<ChartEditorDialogProps, "initial" | "onSave">) {
  // editing skips the add step and goes straight to customize
  const [chartId, setChartId] = useState<ChartId | undefined>(initial?.chartId);

  return chartId ? (
    <ChartEditorForm initial={initial} chartId={chartId} onSave={onSave} />
  ) : (
    <AddAnalyticStep onNext={setChartId} />
  );
}

function EditorHeader({ title }: { title: string }) {
  return (
    <DialogHeader className="shrink-0 flex-row items-center justify-between border-b px-11 py-7">
      <DialogTitle className="text-2xl font-medium">{title}</DialogTitle>
      <DialogClose asChild>
        <Button type="button" variant="ghost" size="icon-lg">
          <XIcon className="size-8" weight="light" />
          <span className="sr-only">Close</span>
        </Button>
      </DialogClose>
    </DialogHeader>
  );
}

function CancelButton() {
  return (
    <DialogClose asChild>
      <Button
        type="button"
        variant="outline"
        className="w-18 border-primary text-primary hover:bg-primary/10 hover:text-primary"
      >
        Cancel
      </Button>
    </DialogClose>
  );
}

const CHANNEL_LABELS: Record<Channel, string> = {
  INSTAGRAM: "Instagram",
  WEBSITE: "Website",
  EMAIL: "Email",
  LINKEDIN: "Linkedin",
};

// every chart type is offered, so a new one shows up here once it's in
// CHART_TYPES
const CHART_IDS = Object.keys(CHART_TYPES) as ChartId[];
// the filter only offers channels that have a chart type
const CHART_CHANNELS = [
  ...new Set(CHART_IDS.map((chartId) => CHART_TYPES[chartId].channel)),
];

// the modal has a fixed size, so only the body scrolls and the header and
// buttons stay put
const BODY = "flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-11";
const FOOTER = "shrink-0 px-11 py-6";

// figma's radio is an orange ring with an orange dot, not a filled circle
const RADIO =
  "border-primary data-checked:bg-transparent [&_[data-slot=radio-group-indicator]>span]:bg-primary";

function AddAnalyticStep({ onNext }: { onNext: (chartId: ChartId) => void }) {
  const [search, setSearch] = useState("");
  const [channels, setChannels] = useState<Channel[]>([]);
  const rows = CHART_IDS.filter(
    (chartId) =>
      (channels.length === 0 ||
        channels.includes(CHART_TYPES[chartId].channel)) &&
      CHART_TYPES[chartId].label
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );

  return (
    <>
      <EditorHeader title="Select Analytic Type" />
      <div className={`${BODY} pt-6`}>
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search analytics"
              aria-label="Search analytics"
              className="h-10 pl-9 text-base shadow-none md:text-base"
            />
          </div>
          <CheckboxFilter
            label="Channel"
            options={CHART_CHANNELS.map((channel) => ({
              value: channel,
              label: CHANNEL_LABELS[channel],
            }))}
            value={channels}
            onChange={setChannels}
          />
        </div>

        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No analytics match your filters
          </p>
        ) : (
          // picking a row goes straight to the next step, so there's no
          // separate selected state or confirm button
          <div className="flex flex-col overflow-hidden rounded-md border">
            {rows.map((chartId) => (
              <button
                key={chartId}
                type="button"
                onClick={() => onNext(chartId)}
                className="flex cursor-pointer items-center gap-5 border-b px-6 py-5 text-left transition-colors last:border-b-0 hover:bg-primary/5 focus-visible:bg-primary/5 focus-visible:outline-none"
              >
                <span className="flex flex-1 flex-col gap-1">
                  <span className="text-base">
                    {CHART_TYPES[chartId].label}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {CHART_TYPES[chartId].description}
                  </span>
                </span>
                <span className="rounded-full border px-2 py-0.5 text-sm">
                  {CHANNEL_LABELS[CHART_TYPES[chartId].channel]}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <DialogFooter className={FOOTER}>
        <CancelButton />
      </DialogFooter>
    </>
  );
}

const FIELD = "flex flex-col gap-2";
const FIELD_LABEL = "text-base font-normal text-foreground";
const SELECT_TRIGGER = "w-75 data-[size=default]:h-10 text-base shadow-none";

function ChartEditorForm({
  initial,
  chartId,
  onSave,
}: Pick<ChartEditorDialogProps, "initial" | "onSave"> & { chartId: ChartId }) {
  const [form, setForm] = useState<ChartForm>(() =>
    initial ? chartToForm(initial) : newChartForm(chartId),
  );
  // frozen when the editor opens, otherwise "now" changes every render and the
  // email query never settles
  const now = useMemo(() => new Date(), []);
  const id = useId();
  const chart = formToChart(form);
  const dates = resolveDates(form, now);
  const params = paramsOf(form.chartId);
  const keysOf = (kind: Field["kind"]) =>
    params.filter((key) => FIELDS[key].kind === kind);
  const dateKeyAt = (edge: "START" | "END") =>
    keysOf("DATE").find((key) => {
      const field = FIELDS[key];
      return field.kind === "DATE" && field.edge === edge;
    });
  // charts with a start and end get the range presets
  const startKey = dateKeyAt("START");
  const endKey = dateKeyAt("END");
  const labelOf = (key: ParamKey) => {
    const field = FIELDS[key];
    return field.kind === "DATE" ? field.label : key;
  };
  const emailKey = keysOf("EMAIL")[0];
  const pickedEmail = emailKey && (form.values[emailKey] as string | undefined);
  const datesReady = dates.complete && dates.inOrder;
  // queried here rather than in the picker so Save can wait for it
  const emails = useQuery(
    trpc.emails.campaigns.queryOptions(
      emailKey && datesReady && dates.to
        ? { ...(dates.from && { sentFrom: dates.from }), sentTo: dates.to }
        : skipToken,
    ),
  );
  // A saved chart's email can fall outside its own range, because a relative
  // start like "4 weeks ago" moves forward every day. Opening the editor must
  // not drop it, so it is kept and listed until the user changes the dates.
  const [keptEmail, setKeptEmail] = useState(() => pickedEmail);
  const keptMissing =
    keptEmail !== undefined &&
    emails.data !== undefined &&
    !emails.data.some((email) => email.emailCampaignId === keptEmail);
  // every email sent so far, to find the kept one's name
  const sentByNow = useQuery(
    trpc.emails.campaigns.queryOptions(
      keptMissing ? { sentTo: now.toISOString() } : skipToken,
    ),
  );
  const kept = sentByNow.data?.find(
    (email) => email.emailCampaignId === keptEmail,
  );
  let emailOptions = emails.data;
  if (keptMissing && emails.data && !sentByNow.isError) {
    // undefined while loading, so the picker doesn't clear the pick meanwhile
    emailOptions =
      sentByNow.data && (kept ? [kept, ...emails.data] : emails.data);
  }
  const emailQuery = { ...emails, data: emailOptions };
  // the old pick stays set while a new range loads or if it fails, so only
  // save once the loaded emails still include it
  const emailConfirmed =
    !emailKey ||
    (emailOptions?.some((email) => email.emailCampaignId === pickedEmail) ??
      false);
  const listKey = keysOf("LIST")[0];
  const pickedList = listKey && (form.values[listKey] as string | undefined);
  const lists = useQuery(
    trpc.emails.lists.queryOptions(listKey ? undefined : skipToken),
  );
  // same for lists, since a saved list may have been deleted since
  const listConfirmed =
    !listKey ||
    (lists.data?.some((list) => list.emailListId === pickedList) ?? false);
  const canSave =
    chart !== undefined && dates.inOrder && emailConfirmed && listConfirmed;
  // the preview reads the real numbers for whatever the form describes so far.
  // title and color don't change them, so they're left out of the request or
  // every keystroke in the title would refetch
  const dataChart = formToChart({
    chartId: form.chartId,
    title: "Preview",
    values: form.values,
  });
  const previewReady =
    dataChart !== undefined && dates.inOrder && emailConfirmed && listConfirmed;
  const preview = useQuery(
    trpc.charts.data.queryOptions(
      previewReady ? { chart: dataChart } : skipToken,
      // keep the last chart on screen while the next one loads
      { placeholderData: keepPreviousData },
    ),
  );
  const setValue = (key: ParamKey, value: unknown) => {
    if (FIELDS[key].kind === "DATE") setKeptEmail(undefined);
    setForm((current) => ({
      ...current,
      values: { ...current.values, [key]: value },
    }));
  };

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (chart && canSave) onSave(chart);
      }}
    >
      <EditorHeader title="Customize Analytic" />

      <div className="flex min-h-0 flex-1">
        <div className={`${BODY} min-w-0 basis-0 pt-8`}>
          <div className={FIELD}>
            <Label htmlFor={`${id}-title`} className={FIELD_LABEL}>
              Title
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id={`${id}-title`}
                value={form.title}
                // same limit as the chart name in charts.ts
                maxLength={500}
                aria-describedby={`${id}-title-hint`}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
                className="h-10 w-75 text-base font-semibold shadow-none md:text-base"
              />
              <ColorPicker
                value={form.color ?? DEFAULT_CHART_COLOR}
                onChange={(color) => setForm({ ...form, color })}
              />
            </div>
            {form.title.trim() ? null : (
              <p
                id={`${id}-title-hint`}
                className="text-sm text-muted-foreground"
              >
                Add a title to save.
              </p>
            )}
          </div>

          {keysOf("METRIC").map((key) => (
            <div key={key} className={FIELD}>
              <span id={`${id}-${key}`} className={FIELD_LABEL}>
                Metric
              </span>
              <Select
                value={(form.values[key] as string | undefined) ?? ""}
                onValueChange={(next) => setValue(key, next)}
              >
                <SelectTrigger
                  aria-labelledby={`${id}-${key}`}
                  className={SELECT_TRIGGER}
                >
                  <SelectValue placeholder="Choose a metric" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {Object.entries(EMAIL_CAMPAIGN_METRIC_LABELS).map(
                    ([metric, label]) => (
                      <SelectItem key={metric} value={metric}>
                        {label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
          ))}

          {keysOf("DATE").length > 0 ? (
            <div className="flex flex-col gap-2">
              {startKey && endKey ? (
                <RangeField
                  start={form.values[startKey] as DateControl}
                  end={form.values[endKey] as DateControl}
                  startLabel={labelOf(startKey)}
                  endLabel={labelOf(endKey)}
                  onChange={(start, end) => {
                    setValue(startKey, start);
                    setValue(endKey, end);
                  }}
                />
              ) : (
                keysOf("DATE").map((key) => (
                  <DateField
                    key={key}
                    allowNow
                    label={labelOf(key)}
                    value={form.values[key] as DateControl}
                    onChange={(next) => setValue(key, next)}
                  />
                ))
              )}
              {dates.inOrder ? null : (
                <p role="alert" className="text-sm text-destructive">
                  Start must be before End.
                </p>
              )}
            </div>
          ) : null}

          {emailKey ? (
            <EmailPicker
              query={emailQuery}
              sentFrom={dates.from}
              sentTo={dates.to}
              ready={datesReady}
              selectedId={pickedEmail}
              onSelect={(next) => setValue(emailKey, next)}
            />
          ) : null}
          {listKey ? (
            <ListPicker
              query={lists}
              selectedId={pickedList}
              onSelect={(next) => setValue(listKey, next)}
            />
          ) : null}
        </div>

        {/* stays put while the settings scroll, so changes show as they're made */}
        <aside className="flex min-w-0 flex-1 basis-0 flex-col justify-center border-l px-8">
          <ChartPreview
            title={form.title.trim()}
            color={form.color ?? DEFAULT_CHART_COLOR}
            caption={
              form.values.metric
                ? EMAIL_CAMPAIGN_METRIC_LABELS[form.values.metric]
                : CHART_TYPES[form.chartId].label
            }
            overTime={startKey !== undefined}
            width={chartWidth({ chartId: form.chartId })}
            ready={previewReady}
            query={preview}
          />
        </aside>
      </div>

      <DialogFooter className={FOOTER}>
        <CancelButton />
        <Button type="submit" disabled={!canSave} className="w-34">
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

function RangeField({
  start,
  end,
  startLabel,
  endLabel,
  onChange,
}: {
  start: DateControl;
  end: DateControl;
  startLabel: string;
  endLabel: string;
  onChange: (start: DateControl, end: DateControl) => void;
}) {
  const id = useId();
  // picking Custom keeps the preset's dates to edit from, so it can't be read
  // off the dates alone
  const [custom, setCustom] = useState(() => presetOf(start, end) === CUSTOM);
  const range = custom ? CUSTOM : presetOf(start, end);

  return (
    <div className="flex flex-col gap-4">
      <div className={FIELD}>
        <span id={id} className={FIELD_LABEL}>
          Date range
        </span>
        <Select
          value={range}
          onValueChange={(next) => {
            const preset = PRESETS.find((p) => p.label === next);
            setCustom(!preset);
            if (preset) onChange({ mode: "RELATIVE", ago: preset.ago }, NOW);
          }}
        >
          <SelectTrigger aria-labelledby={id} className={SELECT_TRIGGER}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {[...PRESETS.map((p) => p.label), CUSTOM].map((label) => (
              <SelectItem key={label} value={label}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {/* presets show their dates but only Custom can change them */}
      <div className="flex flex-wrap gap-4">
        <DateField
          label={startLabel}
          value={start}
          disabled={!custom}
          onChange={(next) => onChange(next, end)}
        />
        <DateField
          label={endLabel}
          value={end}
          allowNow
          disabled={!custom}
          onChange={(next) => onChange(start, next)}
        />
      </div>
    </div>
  );
}

function DateField({ label, ...picker }: { label: string } & DatePickerProps) {
  const id = useId();

  return (
    <div className="flex w-60 flex-col gap-2">
      <span id={id} className="text-sm text-muted-foreground">
        {label}
      </span>
      <DatePicker labelId={id} {...picker} />
    </div>
  );
}

const UNITS: Record<Ago["unit"], string> = {
  DAY: "day",
  WEEK: "week",
  MONTH: "month",
  YEAR: "year",
};

function controlText(value: DateControl): string | undefined {
  if (value.mode === "FIXED")
    return value.date && format(value.date, "MMM d, yyyy");
  if (!value.ago) return "Now";
  const { amount, unit } = value.ago;
  return `${amount} ${UNITS[unit]}${amount === 1 ? "" : "s"} ago`;
}

// the half of the date popup not in use. it stays clickable and brightens on
// hover or focus, since using it is how you switch to it
const INACTIVE =
  "opacity-35 grayscale transition-opacity hover:opacity-100 hover:grayscale-0 focus-within:opacity-100 focus-within:grayscale-0";

type DatePickerProps = {
  value: DateControl;
  onChange: (next: DateControl) => void;
  // only an end or "as of" date can be now, by entering 0
  allowNow?: boolean;
  disabled?: boolean;
};

function DatePicker({
  labelId,
  value,
  onChange,
  allowNow = false,
  disabled = false,
}: { labelId: string } & DatePickerProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const date = value.mode === "FIXED" ? value.date : undefined;
  const text = controlText(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-labelledby={`${labelId} ${id}`}
          className="h-10 justify-start text-base font-semibold shadow-none"
        >
          <CalendarBlankIcon />
          {text ?? (
            <span className="font-normal text-muted-foreground">
              Pick a date
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto gap-0 p-0"
        align="start"
        // focusing the number field on open would brighten it even when a
        // fixed date is set, hiding which half is in use
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div className={cn("border-b p-3", date && INACTIVE)}>
          <RelativeInput
            initial={value.mode === "RELATIVE" ? value : undefined}
            allowNow={allowNow}
            onChange={onChange}
          />
        </div>
        <div className={cn(value.mode === "RELATIVE" && INACTIVE)}>
          <Calendar
            mode="single"
            required
            selected={date}
            defaultMonth={date}
            onSelect={(day) => {
              onChange({ mode: "FIXED", date: day });
              setOpen(false);
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

// applies as soon as the amount is a whole number, and stays open so the unit
// can be changed after. 0 of any unit is now. the popover content unmounts on
// close, so each open starts from the current value
function RelativeInput({
  initial,
  allowNow,
  onChange,
}: {
  initial: Extract<DateControl, { mode: "RELATIVE" }> | undefined;
  allowNow: boolean;
  onChange: (next: DateControl) => void;
}) {
  const [amount, setAmount] = useState(
    initial ? String(initial.ago?.amount ?? 0) : "",
  );
  const [unit, setUnit] = useState<Ago["unit"]>(initial?.ago?.unit ?? "DAY");
  const min = allowNow ? 0 : 1;
  const apply = (nextAmount: string, nextUnit: Ago["unit"]) => {
    const n = Number(nextAmount);
    // same upper bound as `ago` in dates.ts, which has no zero
    if (nextAmount === "" || !Number.isInteger(n) || n < min || n > 10000)
      return;
    onChange(
      n === 0 ? NOW : { mode: "RELATIVE", ago: { amount: n, unit: nextUnit } },
    );
  };

  return (
    <div className="flex items-center gap-2 text-sm">
      <Input
        type="number"
        min={min}
        max={10000}
        inputMode="numeric"
        placeholder="0"
        aria-label="How many"
        value={amount}
        onChange={(event) => {
          setAmount(event.target.value);
          apply(event.target.value, unit);
        }}
        className="h-8 w-16 shadow-none"
      />
      <Select
        value={unit}
        onValueChange={(next) => {
          setUnit(next as Ago["unit"]);
          apply(amount, next as Ago["unit"]);
        }}
      >
        <SelectTrigger size="sm" aria-label="Unit" className="w-24 shadow-none">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {(Object.keys(UNITS) as Ago["unit"][]).map((u) => (
            <SelectItem key={u} value={u}>
              {UNITS[u]}
              {Number(amount) === 1 ? "" : "s"}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="text-muted-foreground">ago</span>
    </div>
  );
}

const showDate = (date: UtcDateString) => format(new Date(date), "MMM d, yyyy");
function EmailPicker({
  query,
  sentFrom,
  sentTo,
  ready,
  selectedId,
  onSelect,
}: {
  query: {
    data?: EmailCampaignSummary[];
    isPending: boolean;
    isError: boolean;
    refetch: () => unknown;
  };
  sentFrom: UtcDateString | undefined;
  sentTo: UtcDateString | undefined;
  ready: boolean;
  selectedId: string | undefined;
  onSelect: (id?: string) => void;
}) {
  const [regions, setRegions] = useState<UserRegion[]>([]);
  const [search, setSearch] = useState("");
  const inRegion = (query.data ?? []).filter(
    (email) => regions.length === 0 || regions.includes(email.region),
  );
  const shown = inRegion.filter((email) =>
    email.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  // search only hides rows while typing, so only dates and region clear the pick
  const pickGone =
    query.data !== undefined &&
    selectedId !== undefined &&
    !inRegion.some((email) => email.emailCampaignId === selectedId);
  useEffect(() => {
    if (pickGone) onSelect();
  }, [pickGone, onSelect]);

  let heading = "Emails";
  if (sentTo) {
    heading = sentFrom
      ? `Emails during ${showDate(sentFrom)} – ${showDate(sentTo)}`
      : `Emails sent by ${showDate(sentTo)}`;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <span className="text-base">{heading}</span>
        <CheckboxFilter
          label="Region"
          options={userRegions.map((region) => ({
            value: region,
            label: region,
          }))}
          value={regions}
          onChange={setRegions}
        />
      </div>
      <SearchInput label="Search emails" value={search} onChange={setSearch} />
      {ready ? (
        <PickerList
          label={heading}
          query={query}
          items={shown.map((email) => ({
            id: email.emailCampaignId,
            name: email.name,
          }))}
          emptyMessage={
            query.data?.length === 0
              ? "No emails in this range"
              : "No emails match your filters"
          }
          errorMessage="Couldn't load emails."
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Choose valid dates to see emails.
        </p>
      )}
    </div>
  );
}

function ListPicker({
  query,
  selectedId,
  onSelect,
}: {
  query: {
    data?: EmailListSummary[];
    isPending: boolean;
    isError: boolean;
    refetch: () => unknown;
  };
  selectedId: string | undefined;
  onSelect: (id?: string) => void;
}) {
  const [search, setSearch] = useState("");
  // like the email picker, search only hides rows, so it never clears the pick
  const pickGone =
    query.data !== undefined &&
    selectedId !== undefined &&
    !query.data.some((list) => list.emailListId === selectedId);
  useEffect(() => {
    if (pickGone) onSelect();
  }, [pickGone, onSelect]);
  const shown = (query.data ?? []).filter((list) =>
    list.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="flex flex-col gap-3">
      <span className="text-base">Email lists</span>
      <SearchInput
        label="Search email lists"
        value={search}
        onChange={setSearch}
      />
      <PickerList
        label="Email lists"
        query={query}
        items={shown.map((list) => ({
          id: list.emailListId,
          name: list.name,
        }))}
        emptyMessage={
          query.data?.length === 0
            ? "No email lists"
            : "No email lists match your search"
        }
        errorMessage="Couldn't load email lists."
        selectedId={selectedId}
        onSelect={onSelect}
      />
    </div>
  );
}

function SearchInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search"
        aria-label={label}
        className="h-10 pl-9 text-base shadow-none md:text-base"
      />
    </div>
  );
}

function PickerList({
  label,
  query,
  items,
  emptyMessage,
  errorMessage,
  selectedId,
  onSelect,
}: {
  label: string;
  query: { isPending: boolean; isError: boolean; refetch: () => unknown };
  items: { id: string; name: string }[];
  emptyMessage: string;
  errorMessage: string;
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}) {
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-1" aria-busy="true">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-9" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <div role="alert" className="flex items-center gap-3 text-sm">
        <span className="text-destructive">{errorMessage}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void query.refetch()}
        >
          Retry
        </Button>
      </div>
    );
  }
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  }

  return (
    <RadioGroup
      aria-label={label}
      value={selectedId ?? ""}
      onValueChange={onSelect}
      className="flex max-h-60 flex-col gap-0 overflow-y-auto rounded-md border"
    >
      {items.map((item) => (
        <label
          key={item.id}
          className="flex cursor-pointer items-center gap-3 border-b px-3 py-2 text-sm last:border-b-0"
        >
          <RadioGroupItem value={item.id} className={RADIO} />
          {item.name}
        </label>
      ))}
    </RadioGroup>
  );
}

// an empty value means no filter
function CheckboxFilter<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T[];
  onChange: (next: T[]) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          {label}
          <CaretDownIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 gap-0 p-0">
        <p className="px-4 pt-4 pb-3 text-sm font-medium text-muted-foreground uppercase">
          {label}
        </p>
        <div className="flex flex-col gap-3 px-4 pb-4">
          {options.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-center gap-3 text-sm"
            >
              <Checkbox
                checked={value.includes(option.value)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? [...value, option.value]
                      : value.filter((v) => v !== option.value),
                  )
                }
              />
              {option.label}
            </label>
          ))}
        </div>
        <div className="flex items-center justify-between border-t px-4 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange([])}
          >
            Clear
          </Button>
          <Button type="button" size="sm" onClick={() => setOpen(false)}>
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Chart color"
          className="size-10 shrink-0 shadow-none"
        >
          <span
            className="size-5 rounded-full"
            style={{ backgroundColor: value }}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-3 p-3">
        <div className="grid grid-cols-6 gap-2">
          {CHART_COLORS.map((color) => {
            const picked = color.hex.toLowerCase() === value.toLowerCase();
            return (
              <button
                key={color.hex}
                type="button"
                title={color.name}
                aria-label={color.name}
                aria-pressed={picked}
                onClick={() => {
                  onChange(color.hex);
                  setOpen(false);
                }}
                className={cn(
                  "size-7 rounded-full ring-offset-2 ring-offset-popover outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  picked && "ring-2 ring-foreground",
                )}
                style={{ backgroundColor: color.hex }}
              />
            );
          })}
        </div>
        <div className="flex flex-col gap-2 border-t pt-3">
          <span className="text-sm text-muted-foreground">Custom</span>
          <div className="flex items-center gap-2">
            {/* the browser's picker can't be styled, so it sits invisibly over
                a swatch that can. the rainbow ring marks it as "any color" */}
            <label
              title="Pick a custom color"
              className="relative flex size-8 shrink-0 cursor-pointer rounded-full p-0.5 focus-within:ring-3 focus-within:ring-ring/50"
              style={{ background: RAINBOW }}
            >
              <span
                className="size-full rounded-full border-2 border-popover"
                style={{ backgroundColor: value }}
              />
              <span className="sr-only">Pick a custom color</span>
              <input
                type="color"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
            </label>
            <HexInput value={value} onChange={onChange} />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

const RAINBOW =
  "conic-gradient(#ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ef4444)";

const HEX = /^#?([0-9a-f]{6})$/i;

// applies once a full six-digit hex is typed, with or without the "#"
function HexInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  // a swatch or the browser picker can change the color too, so take it up
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setDraft(value);
  }

  return (
    <Input
      value={draft}
      maxLength={7}
      spellCheck={false}
      aria-label="Hex color"
      aria-invalid={!HEX.test(draft)}
      onChange={(event) => {
        setDraft(event.target.value);
        const hex = HEX.exec(event.target.value.trim())?.[1];
        if (hex) onChange(`#${hex.toLowerCase()}`);
      }}
      className="h-8 w-28 font-mono text-sm shadow-none"
    />
  );
}

// a single number fills the same box as a chart, so switching chart types
// doesn't resize the card. aspect-auto drops ChartContainer's default 16:9
const PREVIEW_PLOT = "min-h-0 w-full flex-1 aspect-auto";

// homepage cards are 270px tall and share the width with 50px gaps in three
// columns, so their shape depends on the screen. these are the shapes at a
// 1440px-wide window, where a one-column card is about 323 x 270
const CARD_ASPECT: Record<ChartWidth, string> = {
  1: "aspect-[323/270]",
  2: "aspect-[696/270]",
  3: "aspect-[1068/270]",
};

function ChartPreview({
  title,
  color,
  caption,
  overTime,
  width,
  ready,
  query,
}: {
  title: string;
  color: string;
  caption: string;
  overTime: boolean;
  width: ChartWidth;
  // false until the form has enough chosen to ask for numbers
  ready: boolean;
  query: {
    data?: ChartData;
    isPending: boolean;
    isError: boolean;
    isFetching: boolean;
    refetch: () => unknown;
  };
}) {
  const config = {
    value: { label: caption, color },
  } satisfies ChartConfig;
  const { data } = query;
  // a stale result of the other shape can't be drawn, so it counts as loading
  // points are plotted by their time, not as evenly spaced labels, since
  // snapshots are saved only when the numbers change and so are unevenly spaced
  const series =
    data?.type === "SERIES"
      ? data.points.map((point) => ({
          time: new Date(point.at).getTime(),
          value: point.value,
        }))
      : undefined;
  const value = data?.type === "VALUE" ? data.value : undefined;

  let body: ReactNode;
  if (!ready) {
    body = <PreviewMessage>Finish the settings to preview.</PreviewMessage>;
  } else if (query.isError) {
    body = (
      <PreviewMessage>
        <span role="alert" className="text-destructive">
          Couldn&apos;t load this data.
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void query.refetch()}
        >
          Retry
        </Button>
      </PreviewMessage>
    );
  } else if (overTime ? series === undefined : data?.type !== "VALUE") {
    body = <Skeleton className={PREVIEW_PLOT} aria-busy="true" />;
  } else if (overTime ? series?.length === 0 : value === null) {
    body = <PreviewMessage>No data for these dates.</PreviewMessage>;
  } else if (overTime) {
    body = (
      <ChartContainer config={config} className={PREVIEW_PLOT}>
        <AreaChart data={series} margin={{ left: 0, right: 8 }}>
          {/* a fill that fades out keeps the orange to the line */}
          <defs>
            <linearGradient id="preview-fill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--color-value)"
                stopOpacity={0.2}
              />
              <stop
                offset="100%"
                stopColor="var(--color-value)"
                stopOpacity={0}
              />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickLine={false}
            axisLine={false}
            minTickGap={32}
            tickFormatter={(time: number) => format(time, "MMM d")}
          />
          {/* Hidden, only there to set the headroom above the highest point. */}
          <YAxis hide domain={[0, chartCeiling]} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                // The first argument is the series label from the chart config,
                // not the x value, so the time comes from the hovered point.
                labelFormatter={(_, payload) =>
                  typeof payload[0]?.payload?.time === "number"
                    ? format(payload[0].payload.time, "MMM d, yyyy")
                    : ""
                }
              />
            }
          />
          <Area
            dataKey="value"
            type="monotone"
            stroke="var(--color-value)"
            strokeWidth={2}
            fill="url(#preview-fill)"
          />
        </AreaChart>
      </ChartContainer>
    );
  } else {
    body = (
      <div
        className={cn(
          PREVIEW_PLOT,
          "flex flex-col items-center justify-center gap-2",
        )}
      >
        <span className="text-6xl font-semibold" style={{ color }}>
          {value?.toLocaleString()}
        </span>
        <span className="text-sm text-muted-foreground">{caption}</span>
      </div>
    );
  }

  return (
    <section
      aria-label="Preview"
      className={cn(
        "flex w-full flex-col gap-4 rounded-md border bg-muted/40 p-6",
        CARD_ASPECT[width],
      )}
    >
      {/* a number has no line to carry the color, so the title takes it */}
      <span
        className="text-lg font-semibold"
        style={overTime ? undefined : { color }}
      >
        {title || "Untitled"}
      </span>
      {/* dims while new numbers load, so a change is seen to take effect */}
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col transition-opacity",
          ready && query.isFetching && "opacity-50",
        )}
      >
        {body}
      </div>
    </section>
  );
}

function PreviewMessage({ children }: { children: ReactNode }) {
  return (
    <div
      className={cn(
        PREVIEW_PLOT,
        "flex flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground",
      )}
    >
      {children}
    </div>
  );
}
