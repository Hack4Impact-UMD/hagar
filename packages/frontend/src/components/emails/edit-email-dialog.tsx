import type { EmailCampaignRecord, UserRegion } from "@repo/common";
import { reportsSends, userRegions } from "@repo/common";
import { CalendarBlankIcon, XIcon } from "@phosphor-icons/react";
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
import { addUtmCode } from "@frontend/lib/campaign-edit.ts";
import {
  calendarDateToUtcString,
  utcStringToCalendarDate,
} from "@frontend/lib/emailDates.ts";

/**
 * The fields of an email that people set by hand. The rest (name, platform,
 * content, stats) come from the email's platform and would be overwritten by
 * the next sync.
 */
export type EmailEdits = Pick<
  EmailCampaignRecord,
  "region" | "sentAt" | "sent" | "utmCodes" | "notes"
>;

// Sized and spaced like the Customize Analytic dialog.
const BODY = "flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-11 pt-8";
const FOOTER = "shrink-0 px-11 py-6";
const FIELD = "flex flex-col gap-2";
const FIELD_LABEL = "text-base font-normal text-foreground";
const FIELD_HINT = "text-sm text-muted-foreground";
const TEXT_INPUT = "h-10 w-75 text-base shadow-none md:text-base";
const SELECT_TRIGGER = "w-75 data-[size=default]:h-10 text-base shadow-none";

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
  onSave: (edits: EmailEdits) => void;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>["onCloseAutoFocus"];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={onCloseAutoFocus}
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-180"
      >
        {/* Unmounts on close, so each open starts from the saved email. */}
        <EditEmailForm
          email={email}
          onSave={(edits) => {
            onSave(edits);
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
  onSave: (edits: EmailEdits) => void;
}) {
  const id = useId();
  const [region, setRegion] = useState<UserRegion>(email.region);
  const [sentDate, setSentDate] = useState<Date | undefined>(() =>
    email.sentAt ? utcStringToCalendarDate(email.sentAt) : undefined,
  );
  const [recipients, setRecipients] = useState(
    email.sent === undefined ? "" : String(email.sent),
  );
  const [utmCodes, setUtmCodes] = useState<string[]>(email.utmCodes);
  const [notes, setNotes] = useState(email.notes);

  // The platform's sync owns these when it reports them, so they're shown
  // but not offered for editing.
  const sendsLocked = reportsSends(email.platform);
  const platformName = email.platform.replaceAll("_", " ");

  const typedCount = recipients.trim().replaceAll(",", "");
  const sent = typedCount === "" ? undefined : Number(typedCount);
  const recipientsValid =
    sent === undefined || (Number.isInteger(sent) && sent >= 0);

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (!recipientsValid) return;
        onSave({
          region,
          ...(sendsLocked
            ? { sentAt: email.sentAt, sent: email.sent }
            : {
                sentAt: sentDate && calendarDateToUtcString(sentDate),
                sent,
              }),
          utmCodes,
          notes,
        });
      }}
    >
      <DialogHeader className="shrink-0 flex-row items-center justify-between border-b px-11 py-7">
        <DialogTitle className="text-2xl font-medium">Edit Email</DialogTitle>
        <DialogClose asChild>
          <Button type="button" variant="ghost" size="icon-lg">
            <XIcon className="size-8" weight="light" />
            <span className="sr-only">Close</span>
          </Button>
        </DialogClose>
      </DialogHeader>

      <div className={BODY}>
        <ReadOnlyField
          label="Name"
          value={email.name}
          hint={`Set by ${platformName}`}
        />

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

        {sendsLocked ? (
          <>
            <ReadOnlyField
              label="Date sent"
              value={
                email.sentAt
                  ? format(utcStringToCalendarDate(email.sentAt), "MMM d, yyyy")
                  : "—"
              }
              hint={`Set by ${platformName}`}
            />
            <ReadOnlyField
              label="Recipients"
              value={
                email.sent === undefined
                  ? "—"
                  : email.sent.toLocaleString("en-US")
              }
              hint={`Set by ${platformName}`}
            />
          </>
        ) : (
          <>
            <SentDateField
              labelId={`${id}-sent-at`}
              value={sentDate}
              onChange={setSentDate}
            />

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
            </div>
          </>
        )}

        <UtmCodesField id={id} codes={utmCodes} onChange={setUtmCodes} />

        <div className={`${FIELD} pb-2`}>
          <Label htmlFor={`${id}-notes`} className={FIELD_LABEL}>
            Notes
          </Label>
          <textarea
            id={`${id}-notes`}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={4}
            data-testid="edit-email-notes"
            className="w-full resize-y rounded-md border border-input bg-transparent px-2.5 py-2 text-base transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>
      </div>

      <DialogFooter className={FOOTER}>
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
          disabled={!recipientsValid}
          data-testid="edit-email-save"
          className="w-34"
        >
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * A greyed-out box for a field the platform owns. Read-only rather than
 * `disabled`, so it still takes hover and focus and the tooltip can say why.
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
            className="h-10 w-75 justify-start text-base font-semibold shadow-none"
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
