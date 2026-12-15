"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { adjustLeaveBalances } from "@/actions/events";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/localized-pickers";
import { leaveTypeShortLabel } from "@/lib/leave-types";
import { domainLabel } from "@/lib/design-tokens";
import { toastResult } from "@/lib/action-toast";
import { Badge } from "@/components/ui/badge";
import {
  LeaveHrmsButtons,
  MarkAllAppliedButton,
} from "@/components/leaves/leave-hrms-control";
import {
  hrmsPillLabel,
  HRMS_PILL_TONES,
  type HrmsStatus,
} from "@/lib/leave-hrms";
import { formatDate } from "@/lib/utils";
import { useI18n } from "@/i18n/client";
import { Award, ChevronRight, Palmtree, Plus } from "lucide-react";
import { keepFormValues } from "@/lib/keep-form-values";

type ManageLeavesViewProps = {
  balances: {
    crBalance: number;
    clBalance: number;
    lapBalance: number;
    lhapBalance: number;
    leaveBalance: number;
  };
  /** Credits still usable, soonest expiry first. */
  crCredits: { creditEventId: string; balance: number; expiresAt: Date | null; earnedAt: Date | null }[];
  /** Leaves not yet passed in HRMS, soonest first. */
  hrmsLeaves: { id: string; title: string; status: HrmsStatus }[];
};

export function ManageLeavesView({ balances, crCredits, hrmsLeaves }: ManageLeavesViewProps) {
  const router = useRouter();
  const { t, locale } = useI18n();

  return (
    <div className="mx-auto min-w-0 max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("leaves.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("leaves.subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Card>
          <CardContent className="p-3 text-center">
            <p className="text-xs text-muted-foreground">{domainLabel("CR", t)}</p>
            <p className="text-lg font-bold">{balances.crBalance}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 text-center">
            <p className="text-xs text-muted-foreground">{leaveTypeShortLabel("CL", t)}</p>
            <p className="text-lg font-bold">{balances.clBalance}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 text-center">
            <p className="text-xs text-muted-foreground">{leaveTypeShortLabel("LAP", t)}</p>
            <p className="text-lg font-bold">{balances.lapBalance}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 text-center">
            <p className="text-xs text-muted-foreground">{leaveTypeShortLabel("LHAP", t)}</p>
            <p className="text-lg font-bold">{balances.lhapBalance}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Link href="/add/leave">
          <Card className="transition-shadow hover:shadow-sm">
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Palmtree className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{t("leaves.takeLeave")}</p>
                <p className="text-xs text-muted-foreground">{t("leaves.takeLeaveHint")}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/add/cr">
          <Card className="transition-shadow hover:shadow-sm">
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Award className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{t("crForm.addTitle")}</p>
                <p className="text-xs text-muted-foreground">{t("leaves.addCrHint")}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </Link>
      </div>

      {hrmsLeaves.length > 0 && (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-base">{t("leaves.followUp")}</CardTitle>
            {hrmsLeaves.filter((l) => l.status === "NOT_APPLIED").length > 1 && (
              <MarkAllAppliedButton
                eventIds={hrmsLeaves.filter((l) => l.status === "NOT_APPLIED").map((l) => l.id)}
              />
            )}
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-muted-foreground">
              {t("leaves.followUpHint")}
            </p>
            <ul className="divide-y divide-border/60">
              {hrmsLeaves.map((l) => (
                <li
                  key={l.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <Link href={`/timeline/${l.id}`} className="min-w-0 text-sm font-medium hover:underline">
                    <span className="block truncate">{l.title}</span>
                    <Badge variant={HRMS_PILL_TONES[l.status]} className="mt-1">
                      {hrmsPillLabel(l.status, t)}
                    </Badge>
                  </Link>
                  <LeaveHrmsButtons eventId={l.id} status={l.status} size="sm" />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("leaves.update.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-muted-foreground">
            {t("leaves.update.hint")}
          </p>
          <form
            onReset={keepFormValues}
            action={async (fd) => {
              const result = await adjustLeaveBalances(fd);
              if (toastResult(result, t("leaves.update.saved"))) router.refresh();
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="clBalance">{t("leaves.update.cl")}</Label>
                <Input
                  id="clBalance"
                  name="clBalance"
                  type="number"
                  step="0.5"
                  min="0"
                  defaultValue={balances.clBalance}
                  required
                />
              </div>
              <div>
                <Label htmlFor="lapBalance">{t("leaves.update.lap")}</Label>
                <Input
                  id="lapBalance"
                  name="lapBalance"
                  type="number"
                  step="0.5"
                  min="0"
                  defaultValue={balances.lapBalance}
                  required
                />
              </div>
              <div>
                <Label htmlFor="lhapBalance">{t("leaves.update.lhap")}</Label>
                <Input
                  id="lhapBalance"
                  name="lhapBalance"
                  type="number"
                  step="0.5"
                  min="0"
                  defaultValue={balances.lhapBalance}
                  required
                />
              </div>
            </div>
            <div>
              <Label htmlFor="adjust-reason">{t("leaves.update.reason")}</Label>
              <Textarea
                id="adjust-reason"
                name="reason"
                rows={2}
                placeholder={t("leaves.update.reasonPlaceholder")}
              />
            </div>
            <SubmitButton className="w-full sm:w-auto" pendingLabel={t("common.saving")}>
              <Plus className="h-4 w-4" />
              {t("leaves.update.save")}
            </SubmitButton>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("leaves.credits.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          {crCredits.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("leaves.credits.none")}</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {crCredits.map((c) => (
                <li
                  key={c.creditEventId}
                  className="flex items-center justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0"
                >
                  <span>
                    {t("event.days", { count: Math.round(c.balance * 100) / 100 })}
                    {c.earnedAt && (
                      <span className="text-muted-foreground"> · {t("leaves.credits.earned", { date: formatDate(c.earnedAt, locale) })}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {c.expiresAt ? t("leaves.credits.expires", { date: formatDate(c.expiresAt, locale) }) : t("leaves.credits.noExpiry")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/timeline?filter=LEAVE" className="text-primary hover:underline">
          {t("leaves.view.leave")}
        </Link>
        <span className="text-muted-foreground">·</span>
        <Link href="/timeline?filter=CR" className="text-primary hover:underline">
          {t("leaves.view.cr")}
        </Link>
      </div>
    </div>
  );
}
