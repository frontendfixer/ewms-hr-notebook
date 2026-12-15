import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { claimStatusService } from "@/lib/services/claim-status-service";
import { eventService } from "@/lib/services/event-service";
import { isEditableEventType } from "@/lib/edit-rules";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isAppVoidRemark } from "@/lib/app-remarks";
import { DeleteEventButton } from "@/components/timeline/delete-event-button";
import { Badge } from "@/components/ui/badge";
import { LeaveHrmsButtons } from "@/components/leaves/leave-hrms-control";
import {
  HRMS_PILL_TONES,
  hrmsStatusLabel,
  hrmsStatusOf,
  type HrmsState,
} from "@/lib/leave-hrms";
import { formatCurrencyExact, formatDate, cn } from "@/lib/utils";
import { durationLabel } from "@/lib/event-summary";
import { billName, billRefOf } from "@/lib/feed-text";
import { formatEventCardDisplay, parseDate, type EventPayload } from "@/lib/event-card-display";
import { claimStatusLabel, claimStatusVariant, domainLabel, ledgerAccountLabel } from "@/lib/design-tokens";
import { getI18n } from "@/i18n/server";
import type { Translator } from "@/i18n/translate";
import { domainCardClass, domainLabelClass, eventKind } from "@/lib/domain-styles";
import { WorkEventType, type EventDomain } from "@/generated/prisma/client";
import { ArrowLeft, Lock, Pencil } from "lucide-react";

type ClaimPayload = {
  amount?: number;
  startTime?: string;
  endTime?: string;
  nightMinutes?: number;
  weightageHours?: number;
  hourlyRate?: number;
  ndaBasicPay?: number;
  daPercent?: number;
  from?: string;
  to?: string;
  purpose?: string;
  departureTime?: string | null;
  returnTime?: string | null;
  returnDate?: string;
  claimPercent?: number;
  dailyRate?: number;
  taBaseAmount?: number;
  beyond8Km?: boolean;
  slabs?: { date: string; hours: number; percent: number }[];
  days?: number;
  excludedDays?: string[];
  leaveType?: string;
  hrms?: HrmsState;
};

function DetailRows({ rows }: { rows: [string, string | undefined][] }) {
  const visible = rows.filter(([, v]) => v != null && v !== "");
  if (visible.length === 0) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {visible.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function hoursLabel(minutes: number | undefined, t: Translator) {
  return minutes == null ? undefined : durationLabel(minutes, t);
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const userId = await requireUserId();
  const { eventId } = await params;
  const i18n = await getI18n();
  const { t, locale } = i18n;

  const event = await prisma.workEvent.findFirst({
    where: { id: eventId, userId, voidedAt: null },
    include: {
      childEvents: { where: { voidedAt: null }, orderBy: { recordedAt: "asc" } },
      ledgerEntries: true,
      parentEvent: true,
    },
  });

  if (!event) notFound();
  if (event.eventType === WorkEventType.MONTHLY_CLAIM_SETTLEMENT) {
    redirect(`/claims/${event.id}`);
  }

  const isClaim =
    event.eventType === WorkEventType.NIGHT_DUTY_RECORDED ||
    event.eventType === WorkEventType.TRAVEL_RECORDED;

  const status = isClaim ? await claimStatusService.getStatus(event.id) : null;

  const monthlySettlement =
    isClaim && event.parentEvent &&
    event.parentEvent.voidedAt == null &&
    event.parentEvent.eventType === WorkEventType.MONTHLY_CLAIM_SETTLEMENT
      ? event.parentEvent
      : null;

  // The service only says whether the entry is locked; the wording is the page's, in the user's language.
  const editLock = isEditableEventType(event.eventType)
    ? (await eventService.getEditTarget(userId, event.id)).reason
    : undefined;
  const display = formatEventCardDisplay(
    {
      domain: event.domain,
      eventType: event.eventType,
      title: event.title,
      occurredAt: event.occurredAt,
      payload: (event.payload ?? undefined) as EventPayload | undefined,
    },
    i18n,
  );

  const kind = eventKind(event);
  const p = event.payload as ClaimPayload;
  const isLeave = event.eventType === WorkEventType.LEAVE_RECORDED;
  const hrmsStatus = hrmsStatusOf(event.payload);
  const money = (n?: number) => (n != null ? formatCurrencyExact(n, locale) : undefined);

  const detailRows: [string, string | undefined][] =
    event.eventType === WorkEventType.NIGHT_DUTY_RECORDED
      ? [
          [t("detail.row.duty"), p.startTime && p.endTime ? `${p.startTime} – ${p.endTime}` : t("detail.row.dutyAssumed")],
          [t("detail.row.nightHours"), hoursLabel(p.nightMinutes, t)],
          [t("detail.row.weightage"), p.weightageHours != null ? hoursLabel(p.weightageHours * 60, t) : undefined],
          [t("detail.row.hourlyRate"), money(p.hourlyRate)],
          [t("detail.row.basicUsed"), money(p.ndaBasicPay)],
          [t("detail.row.da"), p.daPercent != null ? `${p.daPercent}%` : undefined],
          [t("detail.row.nda"), money(p.amount)],
        ]
      : event.eventType === WorkEventType.TRAVEL_RECORDED
        ? [
            [t("detail.row.route"), [p.from, p.to].filter(Boolean).join(" → ")],
            [t("detail.row.purpose"), p.purpose],
            [t("detail.row.leftHq"), p.departureTime ? t("detail.dateTime", { date: formatDate(event.occurredAt, locale), time: p.departureTime }) : undefined],
            [t("detail.row.returned"), p.returnTime && parseDate(p.returnDate) ? t("detail.dateTime", { date: formatDate(p.returnDate!, locale), time: p.returnTime }) : undefined],
            [t("detail.row.beyond8"), p.beyond8Km == null ? undefined : p.beyond8Km ? t("common.yes") : t("common.no")],
            [t("detail.row.dailyRate"), money(p.dailyRate ?? p.taBaseAmount)],
            [t("detail.row.claim"), p.claimPercent != null ? `${p.claimPercent}%` : undefined],
            [t("detail.row.amount"), money(p.amount)],
          ]
        : event.eventType === WorkEventType.LEAVE_RECORDED
          ? [
              [t("detail.row.daysCharged"), p.days != null ? String(p.days) : undefined],
              [
                t("detail.row.notCounted"),
                p.excludedDays?.length
                  ? p.excludedDays.map((d) => formatDate(d, locale)).join(", ")
                  : undefined,
              ],
            ]
          : [];

  // Entries read from their payload, never from the English title stored with them (D6).
  const entryName = (e: { domain: EventDomain; eventType: string; title: string; occurredAt: Date; payload: unknown }) =>
    formatEventCardDisplay(
      {
        domain: e.domain,
        eventType: e.eventType,
        title: e.title,
        occurredAt: e.occurredAt,
        payload: (e.payload ?? undefined) as EventPayload | undefined,
      },
      i18n,
    ).headline;
  const relatedName = entryName;
  // A bill is named from its month, validated like on Home: a bad or missing month never throws or shows the stored title.
  const settlementName = monthlySettlement ? billName(billRefOf(monthlySettlement), i18n) : "";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/timeline"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("nav.timeline")}
      </Link>
      <div className={cn("rounded-xl p-4", domainCardClass(kind))}>
        <p className={cn("text-sm font-medium", domainLabelClass(kind))}>
          {domainLabel(kind, t)}
        </p>
        <h1 className="text-2xl font-bold">{display.headline}</h1>
        {display.headline !== formatDate(event.occurredAt, locale) && (
          <p className="text-sm text-muted-foreground">
            {formatDate(event.occurredAt, locale)}
          </p>
        )}
        {isClaim && status && (
          <div className="mt-2">
            <Badge variant={claimStatusVariant(status)}>{claimStatusLabel(status, t)}</Badge>
          </div>
        )}
        {isLeave && (
          <div className="mt-2">
            <Badge variant={HRMS_PILL_TONES[hrmsStatus]}>
              {hrmsStatusLabel(hrmsStatus, t)}
            </Badge>
          </div>
        )}
      </div>

      {isLeave && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("detail.hrmsPortal")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              {hrmsStatus === "NOT_APPLIED"
                ? t("detail.hrms.NOT_APPLIED")
                : hrmsStatus === "APPLIED"
                  ? p.hrms?.appliedAt
                    ? t("detail.hrms.appliedOn", { date: formatDate(p.hrms.appliedAt, locale) })
                    : t("detail.hrms.APPLIED")
                  : p.hrms?.passedAt
                    ? t("detail.hrms.passedOn", { date: formatDate(p.hrms.passedAt, locale) })
                    : t("detail.hrms.PASSED")}
            </p>
            <LeaveHrmsButtons eventId={event.id} status={hrmsStatus} />
          </CardContent>
        </Card>
      )}

      {detailRows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("detail.details")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <DetailRows rows={detailRows} />
            {p.slabs && p.slabs.length > 0 && (
              <ul className="text-xs text-muted-foreground">
                {p.slabs.map((d) => (
                  <li key={d.date}>
                    {t("detail.slab", { date: formatDate(d.date, locale), hours: d.hours, percent: d.percent })}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {event.remarks && !isAppVoidRemark(event.eventType, event.remarks) && (
        <Card>
          <CardContent className="p-4 text-sm">{event.remarks}</CardContent>
        </Card>
      )}

      {monthlySettlement && status && (
        <Card>
          <CardContent className="flex flex-col gap-2 p-4 text-sm">
            <p className="text-muted-foreground">
              {t("detail.billedIn", { name: settlementName })}
            </p>
            <Link
              href={`/claims/${monthlySettlement.id}`}
              className="font-medium text-primary hover:underline"
            >
              {t("detail.viewClaim")}
            </Link>
          </CardContent>
        </Card>
      )}

      {event.ledgerEntries.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("detail.balanceImpact")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {event.ledgerEntries.map((le) => (
              <p key={le.id}>
                {t(le.expiresAt ? "detail.ledgerValid" : "detail.ledger", {
                  account: ledgerAccountLabel(le.account, t),
                  signed: `${Number(le.amount) > 0 ? "+" : ""}${Number(le.amount)}`,
                  count: Math.abs(Number(le.amount)),
                  date: le.expiresAt ? formatDate(le.expiresAt, locale) : "",
                })}
              </p>
            ))}
          </CardContent>
        </Card>
      )}

      {event.childEvents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("detail.related")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {event.childEvents.map((c) => (
              <p key={c.id}>{relatedName(c)}</p>
            ))}
          </CardContent>
        </Card>
      )}

      {editLock && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          {t("edit.locked")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {editLock === null && (
          <Link
            href={`/timeline/${event.id}/edit`}
            className={buttonVariants({ variant: "outline" })}
          >
            <Pencil className="h-4 w-4" />
            {t("detail.editEntry")}
          </Link>
        )}
        {/* History, status steps and balance postings can't be deleted on their own: don't offer it. */}
        {isEditableEventType(event.eventType) && (
          <DeleteEventButton eventId={event.id} redirectTo="/timeline" />
        )}
      </div>
    </div>
  );
}
