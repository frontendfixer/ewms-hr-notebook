import type { EventDomain } from "@/generated/prisma/client";
import { type EventKind, DOMAIN_STYLES, USED_CR_STYLES } from "@/lib/design-tokens";
import { cn } from "@/lib/utils";

export function eventKind(event: { domain: EventDomain; eventType: string; payload: unknown }): EventKind {
  const { domain, eventType, payload } = event;
  if (
    domain === "LEAVE" && eventType === "LEAVE_RECORDED" &&
    payload && typeof payload === "object" && "usesCr" in payload && payload.usesCr === true
  ) {
    return "CR_LEAVE";
  }
  return domain;
}

export function domainCardClass(domain: EventKind, className?: string) {
  const styles = DOMAIN_STYLES[domain];
  return cn("border", styles.card, styles.border, className);
}

export function domainIconClass(domain: EventKind, isUsedCr = false) {
  if (domain === "CR" && isUsedCr) return USED_CR_STYLES.icon;
  return DOMAIN_STYLES[domain].icon;
}

export function domainLabelClass(domain: EventKind, isUsedCr = false) {
  if (domain === "CR" && isUsedCr) return USED_CR_STYLES.label;
  return DOMAIN_STYLES[domain].label;
}

export function domainDotClass(domain: EventKind) {
  return DOMAIN_STYLES[domain].dot;
}

export function domainBarClass(domain: EventKind) {
  return DOMAIN_STYLES[domain].bar;
}

export function domainChipActiveClass(domain: EventKind) {
  const styles = DOMAIN_STYLES[domain];
  return cn(styles.chipActive, styles.border);
}
