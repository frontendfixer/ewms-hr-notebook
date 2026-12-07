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
| NDA | एनडीए | Night duty allowance |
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
| Bill | बिल |
| Settlement | सेटलमेंट |
| Applied (in HRMS) | अप्लाई |
| Passed (sanctioned / passed) | पास |
| Paid | भुगतान |
| Voided | रद्द |
| Travel | ट्रैवल |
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
| Daily allowance | डेली अलाउंस |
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

No nuqta on borrowed sounds: सिर्फ, फोटो, खत्म, मंजूरी, ज्यादा, प्रोफाइल, वर्जन (ज़ and फ़ become ज and फ). ड़ and ढ़ are ordinary Hindi letters and stay: जोड़ें. "Try again" is always "फिर से कोशिश करें".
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

### Phase 3 (lib-level strings)

Please check these Hindi choices:
- Long leave type names: लीव ऑन एवरेज पे, एक्स्ट्राऑर्डिनरी लीव, वर्क रिलेटेड इलनेस और इंजरी लीव (transliterated, not translated).
- HRMS wording: अप्लाई नहीं / अप्लाई किया / पास, and the buttons "‘अप्लाई किया’ दर्ज करें" and "‘पास’ दर्ज करें".
- Claim words: बिल जमा, भुगतान हुआ, रद्द (Voided), कम भुगतान, बिल नहीं बना, "बिना भुगतान वाले क्लेम" (alternative: बकाया क्लेम).
- CR: "सीआर मिला", "कार्य दिवस" vs "रेस्ट डे", "{left} बाकी", "समाप्ति: {date}", "{date} को लीव अप्लाई की", "लीव अप्लाई नहीं की".
- Half days "फर्स्ट हाफ" / "सेकंड हाफ"; durations "7 घं. 30 मि."; "एंट्री"; "स्थिति →"; "{time} बजे रवाना".
- रद्द is used for both Cancel and Voided; check it reads clearly in both places.

### Phase 4a (Home)

Please check these Hindi choices:
- Greetings: सुप्रभात / नमस्कार (afternoon) / शुभ संध्या, and the no-name forms without the comma.
- "Claims due" is "बकाया क्लेम" and "All settled" is "सब चुकता" (Phase 3's "बिना भुगतान वाले क्लेम" is the other candidate for unpaid claims). "{amount} क्लेम बाकी" is "claims pending"; "अभी {amount} का क्लेम बाकी है" is "{amount} to claim".
- The summary tabs are "इस महीने" / "इस साल" (alternative as standalone tab names: "यह महीना" / "यह साल"). CR expiry says "समाप्त हो रहा है" (everyday alternative: "खत्म हो रहा है"; Phase 3 also uses समाप्त).
- National holidays the app adds are shown as गणतंत्र दिवस / स्वतंत्रता दिवस / गांधी जयंती (plain Hindi, not transliterated: these are names, not railway terms).
- Section heading "Needs attention" is "ध्यान दें" (an instruction rather than a noun); "Recent activity" is "हाल की गतिविधि".
- Reminders: "{count} लीव अभी एचआरएमएस में अप्लाई नहीं हुई/हुईं" (leave treated as feminine, as in "लीव अप्लाई की"), "{count} लीव के एचआरएमएस में पास होने का इंतजार है", "{date} का सीआर {count} दिन में समाप्त हो रहा है", "{bill} का भुगतान बाकी है", "{bill} का बिल अभी नहीं बना", "{bill} में कम भुगतान मिला", "{amount} क्लेम करने बाकी", "{amount} नहीं मिले". Buttons: इस्तेमाल करें (Use It), देखें (Review), स्थिति अपडेट करें (Update Status), खोलें (Open).
- Holiday line: "आज / कल {name}", "{days} दिन में {name}", "{date} को {name}".
- Summary card: "{n} एंट्री" for "records" (matches the timeline's एंट्री), "{n} रेस्ट डे पर काम", "{avg} नाइट ड्यूटी/माह", "सबसे ज्यादा ट्रैवल: {place} ({n}×)", "सारांश की अवधि" (the tab list's accessible name).
- Month and weekday abbreviations come from ICU (नव॰, दिस॰, अक्टू॰); confirm they read well.
- New glossary term: Daily allowance → डेली अलाउंस.
