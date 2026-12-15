// Machine-readable copy of docs/I18N-GLOSSARY.md. A test checks that wherever an English message
// uses one of these terms, the Hindi message spells it this way. Add a term here and in the doc
// together; both spellings are the single source of truth for domain terms.

/** Latin-script words that stay Latin in Hindi text (brand and product names). Keep in step with the
 * "Stays in Latin" section of docs/I18N-GLOSSARY.md. */
export const ALLOWED_LATIN: readonly string[] = ["EWMS", "Google"];

/**
 * Message keys where an English word that is a glossary term is used in an ordinary sense, so the
 * Hindi need not contain the term (e.g. "Leave blank" is not the leave type). Keep this short and
 * say why next to each key.
 */
export const GLOSSARY_EXEMPT_KEYS: ReadonlySet<string> = new Set<string>([
  // "Leave blank": the verb, not the leave type.
  "settings.pay.daHint",
  "settings.pay.daHintCurrent",
  "settings.pay.taOverrideHint",
]);

export const GLOSSARY: readonly { en: string; hi: string }[] = [
  // Abbreviations
  { en: "CR", hi: "सीआर" },
  { en: "CL", hi: "सीएल" },
  { en: "LAP", hi: "एलएपी" },
  { en: "LHAP", hi: "एलएचएपी" },
  { en: "LND", hi: "एलएनडी" },
  { en: "EOL", hi: "ईओएल" },
  { en: "CCL", hi: "सीसीएल" },
  { en: "WRIIL", hi: "डब्ल्यूआरआईआईएल" },
  { en: "TA", hi: "टीए" },
  { en: "DA", hi: "डीए" },
  { en: "NDA", hi: "एनडीए" },
  { en: "MACP", hi: "एमएसीपी" },
  { en: "HRMS", hi: "एचआरएमएस" },
  { en: "CO7", hi: "सीओ7" },
  { en: "UTR", hi: "यूटीआर" },
  { en: "HR", hi: "एचआर" },
  { en: "CSV", hi: "सीएसवी" },
  { en: "km", hi: "कि.मी." },
  // Terms (singular and plural forms are listed separately)
  { en: "Night Duty", hi: "नाइट ड्यूटी" },
  { en: "Travel", hi: "ट्रैवल" },
  { en: "Travel Allowance", hi: "ट्रैवल अलाउंस" },
  { en: "Basic Pay", hi: "बेसिक पे" },
  { en: "Pay Level", hi: "पे लेवल" },
  { en: "Claim", hi: "क्लेम" },
  { en: "Claims", hi: "क्लेम" },
  { en: "Monthly bill", hi: "मासिक बिल" },
  { en: "Bill", hi: "बिल" },
  { en: "Settlement", hi: "सेटलमेंट" },
  { en: "Applied", hi: "अप्लाई" },
  { en: "Passed", hi: "पास" },
  { en: "Paid", hi: "भुगतान" },
  { en: "Voided", hi: "रद्द" },
  { en: "Leave", hi: "लीव" },
  { en: "Leaves", hi: "लीव" },
  { en: "Casual Leave", hi: "कैजुअल लीव" },
  { en: "Commuted Leave", hi: "कम्यूटेड लीव" },
  { en: "Study Leave", hi: "स्टडी लीव" },
  { en: "Paternity Leave", hi: "पैटरनिटी लीव" },
  { en: "Maternity Leave", hi: "मैटरनिटी लीव" },
  { en: "Joining Time", hi: "जॉइनिंग टाइम" },
  { en: "Rest day", hi: "रेस्ट डे" },
  { en: "Timeline", hi: "टाइमलाइन" },
  { en: "Calendar", hi: "कैलेंडर" },
  { en: "Reports", hi: "रिपोर्ट" },
  { en: "Settings", hi: "सेटिंग्स" },
  { en: "Home", hi: "होम" },
  { en: "Notebook", hi: "नोटबुक" },
  { en: "Profile", hi: "प्रोफाइल" },
  { en: "Version", hi: "वर्जन" },
  { en: "Menu", hi: "मेन्यू" },
  { en: "Light", hi: "लाइट" },
  { en: "Dark", hi: "डार्क" },
  { en: "System", hi: "सिस्टम" },
  { en: "Account", hi: "अकाउंट" },
  { en: "Device", hi: "डिवाइस" },
  { en: "Admin", hi: "एडमिन" },
  { en: "Pay", hi: "पे" },
  { en: "Allowance", hi: "अलाउंस" },
  { en: "Daily allowance", hi: "डेली अलाउंस" },
  { en: "Credit", hi: "क्रेडिट" },
  { en: "Balance", hi: "बैलेंस" },
  { en: "Export", hi: "एक्सपोर्ट" },
  { en: "Guide", hi: "गाइड" },
];
