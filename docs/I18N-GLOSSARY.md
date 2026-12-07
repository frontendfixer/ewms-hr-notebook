# Hindi glossary

Single source for how domain terms are written in Hindi. **Rule: transliterate the English term into
Devanagari; do not translate it.** Draft, pending native-speaker review. Add a term here, and in
`src/i18n/glossary.ts` (the copy tests check), before using it in `src/i18n/messages/hi.ts`.

## Abbreviations (spelled out letter by letter)

| English | Hindi | Notes |
|---------|-------|-------|
| CR | सीआर | Compensatory rest credit |
| CL | सीएल | Casual leave |
| LAP | एलएपी | Leave on average pay |
| LHAP | एलएचएपी | Leave on half average pay |
| LND | एलएनडी | Leave not due |
| EOL | ईओएल | Extraordinary leave |
| CCL | सीसीएल | Child care leave |
| WRIIL | डब्ल्यूआरआईआईएल | Work-related illness and injury leave |
| TA | टीए | Travel allowance |
| DA | डीए | Dearness allowance |
| HRMS | एचआरएमएस | |
| HR | एचआर | |

## Terms

| English | Hindi |
|---------|-------|
| Night Duty | नाइट ड्यूटी |
| Travel Allowance | ट्रैवल अलाउंस |
| Basic Pay | बेसिक पे |
| Pay Level | पे लेवल |
| Claim / Claims | क्लेम |
| Monthly bill | मासिक बिल |
| Settlement | सेटलमेंट |
| Leave / Leaves | लीव |
| Casual Leave | कैजुअल लीव |
| Commuted Leave | कम्यूटेड लीव |
| Study Leave | स्टडी लीव |
| Paternity Leave | पैटरनिटी लीव |
| Maternity Leave | मैटरनिटी लीव |
| Joining Time | जॉइनिंग टाइम |
| Rest day | रेस्ट डे |
| Timeline | टाइमलाइन |
| Calendar | कैलेंडर |
| Reports | रिपोर्ट |
| Settings | सेटिंग्स |
| Home | होम |
| Menu | मेन्यू |
| Notebook | नोटबुक |
| Profile | प्रोफाइल |
| Version | वर्जन |
| Light / Dark / System (theme) | लाइट / डार्क / सिस्टम |
| Account | अकाउंट |
| Device | डिवाइस |
| Admin | एडमिन |
| Pay | पे |
| Allowance | अलाउंस |
| Credit | क्रेडिट |
| Balance | बैलेंस |
| Export | एक्सपोर्ट |

## Stays in Latin (not transliterated)

`EWMS` (brand name) and `Google` (the sign-in button, as Google itself writes "Google से साइन इन करें"),
the `₹` symbol, digits. The list is `ALLOWED_LATIN` in `src/i18n/glossary.ts`.

Also transliterated rather than left in Latin: `CSV` → सीएसवी, `km` → कि.मी.

## Plurals

Hindi drops the English plural `-s` on borrowed words: one spelling for singular and plural
(क्लेम, रिपोर्ट, लीव). The one exception is **सेटिंग्स**, the established form on Indian phones.

## Spelling

No nuqta: सिर्फ, फोटो, खत्म, मंजूरी, ज्यादा, प्रोफाइल, वर्जन. "Try again" is always "फिर से कोशिश करें".
"Insights" is plain Hindi (आँकड़े), and "holidays" is छुट्टियाँ: neither is railway jargon. "Manage" as a
section heading is प्रबंधन (an ordinary UI word, so plain Hindi).

## UI words: one rule

- Where the English verb is the everyday word on Indian phones, transliterate it and add करें:
  सेव करें, एडिट करें, डिलीट करें, साइन आउट.
- Otherwise use plain Hindi: रद्द करें (Cancel), वापस (Back), खोजें (Search).
- "Monthly bill" is मासिक बिल: "monthly" is an ordinary word, not railway jargon; "bill" is transliterated.

## Weekdays and months

Names come from `Intl` with the `hi-IN-u-nu-latn` locale (Devanagari names, Latin digits). Do not hand-write them.

## For the native-speaker review

- `nav.more` is "अधिक" ("और" alone reads as "and"); "अन्य" and "ज्यादा" are alternatives.
- Confirm the plural rule above, the UI-verb rule, and मासिक बिल.
