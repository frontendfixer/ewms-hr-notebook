// Machine-readable copy of docs/I18N-GLOSSARY.md. A test checks that wherever an English message
// uses one of these terms, the Hindi message spells it this way. Add a term here and in the doc
// together; both spellings are the single source of truth for domain terms.

/** Latin-script words that stay Latin in Hindi text (brand and product names). Keep in step with the
 * "Stays in Latin" section of docs/I18N-GLOSSARY.md. */
export const ALLOWED_LATIN: readonly string[] = ["EWMS", "Google"];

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
  { en: "HRMS", hi: "एचआरएमएस" },
  { en: "CSV", hi: "सीएसवी" },
  { en: "km", hi: "कि.मी." },
  // Terms (singular and plural forms are listed separately)
  { en: "Night Duty", hi: "नाइट ड्यूटी" },
  { en: "Travel Allowance", hi: "ट्रैवल अलाउंस" },
  { en: "Basic Pay", hi: "बेसिक पे" },
  { en: "Pay Level", hi: "पे लेवल" },
  { en: "Claim", hi: "क्लेम" },
  { en: "Claims", hi: "क्लेम" },
  { en: "Monthly bill", hi: "मासिक बिल" },
  { en: "Settlement", hi: "सेटलमेंट" },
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
];
