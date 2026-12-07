// Source of truth for every key. Add a key here, then `hi.ts` fails to compile until it has one too.
// Keys are `area.thing`; text with variables uses `{name}`; counted text is { one, other }.
// Hindi domain terms follow docs/I18N-GLOSSARY.md.

import type { Message } from "@/i18n/translate";

export const en = {
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.back": "Back",
  "common.edit": "Edit",
  "common.delete": "Delete",
  "common.search": "Search",
  "common.signOut": "Sign out",

  "nav.home": "Home",
  "nav.calendar": "Calendar",
  "nav.timeline": "Timeline",
  "nav.claims": "Claims",
  "nav.more": "More",
  "nav.leaves": "Leaves",
  "nav.reports": "Reports",
  "nav.settings": "Settings",

  "nav.main": "Main",
  "nav.menu": "Menu",
  "nav.manage": "Manage",
  "nav.profile": "Profile",

  "language.title": "Language",
  "language.description": "Choose the language the app is shown in.",
  "language.switcherLabel": "Language",
  "settings.appearanceTitle": "Appearance",
  "settings.appearanceDescription": "Follows your device by default. Choose Light or Dark to override.",
  "settings.accountTitle": "Account",
  "settings.accountDescription": "Sign out of your account on this device.",

  "language.error": "Couldn’t change the language. Check your connection and try again.",

  "brand.tagline": "Personal HR Notebook",
  "brand.homeAria": "EWMS home",
  "brand.disclaimer":
    "EWMS is an independent app for keeping your own work records. It is not an official Indian Railways app, and it is not affiliated with or endorsed by Indian Railways.",

  "quick.add": "Quick add",
  "quick.record": "Record",
  "quick.takeLeave": "Take Leave",
  "quick.addCr": "Add CR",
  "quick.nightDuty": "Night Duty",
  "quick.travel": "Travel",
  "quick.updateClaim": "Update a claim",

  "search.placeholder": "Search...",
  "search.recordsPlaceholder": "Search travel, leave, bills...",
  "search.hint": "Type to search all your records",

  "theme.light": "Light",
  "theme.dark": "Dark",
  "theme.system": "System",

  "more.leavesTitle": "Leaves & CR",
  "more.balances": "CL {cl} · LAP {lap} · LHAP {lhap} · CR {cr}",
  "more.reportsDesc": "Insights and CSV export",
  "more.settingsDesc": "Pay, allowances, holidays, appearance",
  "more.profileAria": "Profile: {name}",
  "more.footer": "EWMS · {tagline}",
  "more.version": "Version {version}",
  "more.build": "Build {commit}",

  "signOut.pending": "Signing out…",
  "signOut.all": "Sign out of all devices",
  "signOut.title": "Sign out?",
  "signOut.allTitle": "Sign out of every device?",
  "signOut.description": "You'll need to sign in again to see your notebook on this device.",
  "signOut.allDescription":
    "This ends every session of your account, including this one. You'll need to sign in again.",

  "login.subtitle": "Your personal Indian Railways HR notebook",
  "login.feature.nightDuty": "Night duty allowance, worked out for you",
  "login.feature.travel": "Travel allowance and journeys",
  "login.feature.credits": "CR credits and leave balances",
  "login.feature.bills": "Monthly bills and what is still due",
  "login.signedOut": "You’ve been signed out.",
  "login.unreachable": "Couldn’t reach Google. Check your connection and try again.",
  "login.signingIn": "Signing you in…",
  "login.openingGoogle": "Opening Google…",
  "login.continueGoogle": "Continue with Google",
  "login.signInGoogle": "Sign in with Google",
  "login.differentAccount": "Use a different Google account",
  "login.privacy":
    "Only your name, email and photo are used. You stay signed in on this device; sign out any time from {more} or {settings}.",
  "login.error.cancelled": "Sign-in was cancelled. Choose a Google account to continue.",
  "login.error.expired": "That sign-in link expired. Please try again.",
  "login.error.suspended": "This account has been suspended. Contact the administrator.",
  "login.error.linked": "This email is already used with another sign-in method.",
  "login.error.default": "Sign-in didn’t complete. Please try again.",
} satisfies Record<string, Message>;
