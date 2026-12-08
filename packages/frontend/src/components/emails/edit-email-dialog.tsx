import type {
  EmailCampaignCounts,
  EmailCampaignMetric,
  EmailCampaignRecord,
  UserRegion,
} from "@repo/common";
import {
  canChangeRegion,
  countsChanged,
  isActive,
  MAX_EMAIL_NOTES_LENGTH,
  reportsSends,
  userRegions,
} from "@repo/common";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarBlankIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { format } from "date-fns";
import type { ComponentProps } from "react";
import { useId, useState } from "react";
import { Button } from "@frontend/components/ui/button.tsx";
import { Calendar } from "@frontend/components/ui/calendar.tsx";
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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@frontend/components/ui/tooltip.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@frontend/components/ui/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@frontend/components/ui/select.tsx";
import { UTM_CODE_MAX_LENGTH } from "@frontend/components/campaigns-list/campaign-form-fields.tsx";
import { EMAIL_RATES } from "@frontend/components/emails/email-rates.ts";
import { trpc } from "@frontend/lib/trpc.ts";
import { addUtmCode } from "@frontend/lib/campaign-edit.ts";
import {
  calendarDateToUtcString,
  utcStringToCalendarDate,
} from "@frontend/lib/emailDates.ts";
import {
  EDITABLE_EMAIL_METRICS,
  EMAIL_CAMPAIGN_METRIC_LABELS,
  isValidMetricInput,
  metricInputsFrom,
  parseMetricInputs,
} from "@frontend/lib/emailMetrics.ts";

/**
 * The fields of an email that people set by hand. The rest (name, platform,
 * content) come from the email's platform and would be overwritten by the next
 * sync. Edited counts are present only when they differ from the latest snapshot, and
 * are saved as a new one.
 */
export type EmailEdits = Pick<
  EmailCampaignRecord,
  "region" | "sentAt" | "sent" | "utmCodes" | "notes"
> & { counts?: EmailCampaignCounts };

// Sized and spaced like the Customize Analytic dialog.
// Side by side, the fields scroll on their own and the stats stay in view.
// Stacked on narrow screens, the whole dialog scrolls instead.
const BODY =
  "flex flex-col gap-5 px-8 py-6 md:min-h-0 md:flex-1 md:overflow-y-auto";
const STATS_PANEL =
  "flex shrink-0 flex-col gap-4 border-t border-[#ECE8E3] bg-[#FBFAF8] px-6 py-6 md:w-80 md:overflow-y-auto md:border-t-0 md:border-l";
const FOOTER = "shrink-0 border-t px-8 py-4";
// Fields sit two to a row so the dialog stays short.
const FIELD_ROW = "grid grid-cols-1 items-start gap-x-6 gap-y-5 sm:grid-cols-2";
const FIELD = "flex flex-col gap-2";
const FIELD_LABEL = "text-sm font-medium text-foreground";
const FIELD_HINT = "text-sm text-muted-foreground";
const TEXT_INPUT = "h-10 w-full text-base shadow-none md:text-base";
const SELECT_TRIGGER = "w-full data-[size=default]:h-10 text-base shadow-none";

/**
 * Opens and clicks take the colors the email page charts them in. The other
 * counts have no chart color, so they stay neutral.
 */
const METRIC_COLORS: Partial<Record<EmailCampaignMetric, string>> = {
  uniqOpens: EMAIL_RATES.openRate.color,
  uniqClicks: EMAIL_RATES.clickRate.color,
};

export function EditEmailDialog({
  email,
  open,
  onOpenChange,
  onSave,
  onCloseAutoFocus,
}: {
  email: EmailCampaignRecord;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Rejects when the edits couldn't be saved, which keeps the dialog open. */
  onSave: (edits: EmailEdits) => Promise<unknown>;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>["onCloseAutoFocus"];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={onCloseAutoFocus}
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
      >
        {/* Unmounts on close, so each open starts from the saved email. */}
        <EditEmailForm
          email={email}
          onSave={async (edits) => {
            await onSave(edits);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditEmailForm({
  email,
  onSave,
}: {
  email: EmailCampaignRecord;
  onSave: (edits: EmailEdits) => Promise<void>;
}) {
  const id = useId();
  const { data: me } = useQuery({
    ...trpc.me.queryOptions(),
    staleTime: "static",
  });
  // The backend only lets a Global Admin move an email to another region.
  const regionEditable =
    me !== undefined && isActive(me) && canChangeRegion(me);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [region, setRegion] = useState<UserRegion>(email.region);
  const [sentDate, setSentDate] = useState<Date | undefined>(() =>
    email.sentAt ? utcStringToCalendarDate(email.sentAt) : undefined,
  );
  const [recipients, setRecipients] = useState(
    email.sent === undefined ? "" : String(email.sent),
  );
  const [utmCodes, setUtmCodes] = useState<string[]>(email.utmCodes);
  const [notes, setNotes] = useState(email.notes);
  const [metrics, setMetrics] = useState(() => metricInputsFrom(email));

  // The platform's sync can overwrite these, so a hand edit is allowed but
  // comes with a warning.
  const sendsManaged = reportsSends(email.platform);
  const platformName = email.platform.replaceAll("_", " ");

  const typedCount = recipients.trim().replaceAll(",", "");
  const sent = typedCount === "" ? undefined : Number(typedCount);
  const recipientsValid =
    sent === undefined || (Number.isInteger(sent) && sent >= 0);

  // Warn once the value differs from the saved one, so opening the dialog
  // doesn't greet people with a warning on every field.
  const sentDateChanged =
    sentDate?.getTime() !==
    (email.sentAt
      ? utcStringToCalendarDate(email.sentAt).getTime()
      : undefined);
  const recipientsChanged = sent !== email.sent;

  const metricsValid = EDITABLE_EMAIL_METRICS.every((metric) =>
    isValidMetricInput(metrics[metric]),
  );
  const metricsEdited =
    metricsValid && countsChanged(email, parseMetricInputs(metrics));

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!recipientsValid || !metricsValid || saving) return;
        const counts = parseMetricInputs(metrics);
        setSaving(true);
        setSaveFailed(false);
        try {
          await onSave({
            region,
            sentAt: sentDate && calendarDateToUtcString(sentDate),
            sent,
            utmCodes,
            notes,
            ...(countsChanged(email, counts) ? { counts } : {}),
          });
        } catch {
          setSaving(false);
          setSaveFailed(true);
        }
      }}
    >
      <DialogHeader className="shrink-0 flex-row items-center justify-between border-b px-8 py-5">
        <DialogTitle className="text-2xl font-medium">Edit Email</DialogTitle>
        <DialogClose asChild>
          <Button type="button" variant="ghost" size="icon-lg">
            <XIcon className="size-8" weight="light" />
            <span className="sr-only">Close</span>
          </Button>
        </DialogClose>
      </DialogHeader>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        <div className={BODY}>
          <div className={FIELD_ROW}>
            <ReadOnlyField
              label="Name"
              value={email.name}
              hint={`Set by ${platformName}`}
            />

            {regionEditable ? (
              <div className={FIELD}>
                <span id={`${id}-region`} className={FIELD_LABEL}>
                  Region
                </span>
                <Select
                  value={region}
                  onValueChange={(next) => setRegion(next as UserRegion)}
                >
                  <SelectTrigger
                    aria-labelledby={`${id}-region`}
                    data-testid="edit-email-region"
                    className={SELECT_TRIGGER}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {userRegions.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <ReadOnlyField
                label="Region"
                value={email.region}
                hint="Only a Global Admin can change the region"
              />
            )}
          </div>

          <div className={FIELD_ROW}>
            <div className={FIELD}>
              <SentDateField
                labelId={`${id}-sent-at`}
                value={sentDate}
                onChange={setSentDate}
              />
              {sendsManaged && sentDateChanged ? (
                <ManagedNotice platformName={platformName} />
              ) : null}
            </div>

            <div className={FIELD}>
              <Label htmlFor={`${id}-recipients`} className={FIELD_LABEL}>
                Recipients
              </Label>
              <Input
                id={`${id}-recipients`}
                inputMode="numeric"
                placeholder="Add count"
                value={recipients}
                onChange={(event) => setRecipients(event.target.value)}
                aria-invalid={!recipientsValid || undefined}
                data-testid="edit-email-recipients"
                className={TEXT_INPUT}
              />
              {recipientsValid ? null : (
                <p role="alert" className="text-sm text-destructive">
                  Enter a whole number.
                </p>
              )}
              {sendsManaged && recipientsChanged && recipientsValid ? (
                <ManagedNotice platformName={platformName} />
              ) : null}
            </div>
          </div>

          <div className={FIELD_ROW}>
            <UtmCodesField id={id} codes={utmCodes} onChange={setUtmCodes} />

            <div className={FIELD}>
              <Label htmlFor={`${id}-notes`} className={FIELD_LABEL}>
                Notes
              </Label>
              <textarea
                id={`${id}-notes`}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                maxLength={MAX_EMAIL_NOTES_LENGTH}
                data-testid="edit-email-notes"
                className="w-full resize-y rounded-md border border-input bg-transparent px-2.5 py-2 text-base transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
          </div>
        </div>

        <aside aria-labelledby={`${id}-stats`} className={STATS_PANEL}>
          <div className="flex flex-col gap-1">
            <h3 id={`${id}-stats`} className="text-base font-medium">
              Stats
            </h3>
            <p className={FIELD_HINT}>
              Saving changes records a new snapshot of these counts.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {EDITABLE_EMAIL_METRICS.map((metric) => {
              const valid = isValidMetricInput(metrics[metric]);
              const color = METRIC_COLORS[metric];
              return (
                <div
                  key={metric}
                  style={{
                    backgroundColor: color
                      ? `color-mix(in oklab, ${color} 16%, transparent)`
                      : undefined,
                  }}
                  className="flex flex-col gap-1.5 rounded-lg border border-[#ECE8E3] px-3 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="size-3 shrink-0 rounded-full bg-[#CFC8C0]"
                      style={color ? { backgroundColor: color } : undefined}
                    />
                    <Label
                      htmlFor={`${id}-${metric}`}
                      className="flex-1 text-sm font-normal text-foreground"
                    >
                      {EMAIL_CAMPAIGN_METRIC_LABELS[metric]}
                    </Label>
                    <Input
                      id={`${id}-${metric}`}
                      inputMode="numeric"
                      placeholder="0"
                      value={metrics[metric]}
                      onChange={(event) =>
                        setMetrics((prev) => ({
                          ...prev,
                          [metric]: event.target.value,
                        }))
                      }
                      aria-invalid={!valid || undefined}
                      aria-describedby={
                        valid ? undefined : `${id}-${metric}-error`
                      }
                      data-testid={`edit-email-${metric}`}
                      className="h-9 w-28 bg-background text-right text-base tabular-nums shadow-none md:text-base"
                    />
                  </div>
                  {valid ? null : (
                    <p
                      id={`${id}-${metric}-error`}
                      role="alert"
                      className="text-right text-sm text-destructive"
                    >
                      Enter a whole number.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          {sendsManaged && metricsEdited ? (
            <ManagedNotice platformName={platformName} />
          ) : null}
        </aside>
      </div>

      <DialogFooter className={FOOTER}>
        {saveFailed ? (
          <p
            role="alert"
            data-testid="edit-email-error"
            className="flex items-center gap-1.5 text-sm text-destructive sm:mr-auto"
          >
            <WarningCircleIcon className="size-4 shrink-0" aria-hidden />
            Couldn&apos;t save your changes. Try again.
          </p>
        ) : null}
        <DialogClose asChild>
          <Button
            type="button"
            variant="outline"
            className="w-18 border-primary text-primary hover:bg-primary/10 hover:text-primary"
          >
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="submit"
          disabled={!recipientsValid || !metricsValid || saving}
          data-testid="edit-email-save"
          className="w-34"
        >
          {saving ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * A greyed-out box for a field that can't be edited here. Read-only rather
 * than `disabled`, so it still takes hover and focus and the tooltip can say
 * why.
 */
function ReadOnlyField({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  const inputId = useId();
  return (
    <div className={FIELD}>
      <Label htmlFor={inputId} className={FIELD_LABEL}>
        {label}
      </Label>
      <Tooltip>
        <TooltipTrigger asChild>
          <Input
            id={inputId}
            readOnly
            value={value}
            className={`${TEXT_INPUT} cursor-not-allowed bg-muted text-muted-foreground focus-visible:border-input focus-visible:ring-0`}
          />
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={6}>
          {hint}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

function ManagedNotice({ platformName }: { platformName: string }) {
  return (
    <output className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <WarningCircleIcon className="size-4 shrink-0" aria-hidden />
      Managed by {platformName}. Your change may be overwritten at the next
      sync.
    </output>
  );
}

function SentDateField({
  labelId,
  value,
  onChange,
}: {
  labelId: string;
  value: Date | undefined;
  onChange: (date?: Date) => void;
}) {
  const [open, setOpen] = useState(false);
  const buttonId = useId();

  return (
    <div className={FIELD}>
      <span id={labelId} className={FIELD_LABEL}>
        Date sent
      </span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={buttonId}
            type="button"
            variant="outline"
            aria-labelledby={`${labelId} ${buttonId}`}
            data-testid="edit-email-sent-at"
            className="h-10 w-full justify-start text-base font-semibold shadow-none"
          >
            <CalendarBlankIcon />
            {value ? (
              format(value, "MMM d, yyyy")
            ) : (
              <span className="font-normal text-muted-foreground">
                Pick a date
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto gap-0 p-0" align="start">
          <Calendar
            mode="single"
            selected={value}
            defaultMonth={value}
            onSelect={(day) => {
              onChange(day);
              setOpen(false);
            }}
          />
          <div className="border-t p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={value === undefined}
              onClick={() => {
                onChange();
                setOpen(false);
              }}
            >
              Clear
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function UtmCodesField({
  id,
  codes,
  onChange,
}: {
  id: string;
  codes: string[];
  onChange: (codes: string[]) => void;
}) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Runs on Enter and when the box loses focus, so a code typed just before
  // clicking Save is still added.
  const commit = () => {
    const result = addUtmCode(codes, typed);
    setError(result.error);
    if (result.error !== null) return;
    if (result.codes.length !== codes.length) onChange(result.codes);
    setTyped("");
  };

  return (
    <div className={FIELD}>
      <Label htmlFor={`${id}-utm`} className={FIELD_LABEL}>
        UTM codes
      </Label>
      <Input
        id={`${id}-utm`}
        maxLength={UTM_CODE_MAX_LENGTH}
        placeholder="Type a code and press Enter"
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
          setError(null);
        }}
        onKeyDown={(event) => {
          // The whole dialog is one form, so Enter here would otherwise save.
          if (event.key !== "Enter") return;
          event.preventDefault();
          commit();
        }}
        onBlur={commit}
        aria-invalid={error !== null || undefined}
        aria-describedby={`${id}-utm-hint`}
        data-testid="edit-email-utm"
        className={TEXT_INPUT}
      />
      <p
        id={`${id}-utm-hint`}
        role={error ? "alert" : undefined}
        className={error ? "text-sm text-destructive" : FIELD_HINT}
      >
        {error ?? "Campaigns with the same code link to this email."}
      </p>
      {codes.length > 0 ? (
        <ul aria-label="UTM codes" className="flex flex-wrap gap-2">
          {codes.map((code) => (
            <li
              key={code}
              className="inline-flex items-center gap-1 rounded-full bg-[#F1DED2] py-1 pr-2 pl-2.5 text-xs font-medium text-amber-700"
            >
              {code}
              <button
                type="button"
                aria-label={`Remove ${code}`}
                onClick={() =>
                  onChange(codes.filter((other) => other !== code))
                }
                className="flex size-4 cursor-pointer items-center justify-center rounded-full text-amber-700 hover:bg-amber-700/10 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <XIcon weight="bold" className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
