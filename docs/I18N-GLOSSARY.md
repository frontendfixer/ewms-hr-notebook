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
| MACP | एमएसीपी | Modified Assured Career Progression |
| HRMS | एचआरएमएस | |
| CO7 | सीओ7 | The bill form number on the claim bill field; kept as the form's name |
| UTR | यूटीआर | Unique transaction reference of a payment |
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
| Guide | गाइड |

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

### Phase 4b–4f (add flows, records, claims, reports, account screens)

Please check these Hindi choices:
- New glossary terms: MACP → एमएसीपी, CO7 → सीओ7, UTR → यूटीआर. "7th CPC" is written "7वाँ वेतन आयोग" (CPC is not
  transliterated). "Dearness allowance" → डियरनेस अलाउंस; "Advanced" → एडवांस्ड; "Auto" → ऑटो.
- Forms: "टिप्पणी" (Remarks), "सेव हो रहा है…" / "दर्ज हो रहा है…" (Saving / Recording), "हो गया" (Done),
  "(आवश्यक)" for the screen-reader "(required)".
- Add CR: "रोस्टर वाला रेस्ट डे", "पूरा दिन (1 सीआर)" / "आधा दिन (0.5 सीआर)", and the two links "सेटिंग्स में उसे अपडेट करें" /
  "उसे अपने होलिडे कैलेंडर में जोड़ें" (the glossary test needs the होलिडे कैलेंडर wording near it).
- Timeline and filters: "सभी प्रकार", "बाकी" (Pending), "{total} में से {shown} एंट्री दिख रही हैं", "पुरानी एंट्री दिखाएँ".
- Entry detail: "मुख्यालय से रवाना" (Left HQ), "मकसद" (Purpose), "रात के घंटे", "भुगतान वाला वेटेज", "बैलेंस पर असर",
  "जुड़ी एंट्री" (Related), "{name} में मासिक बिल बना".
- Edit notes: “एंट्री एडिट की गई” (the history label, matching `event.voided.edited`), and the sentence about a CR used by a leave.
- Claims: "आपको मिलना बाकी" (Due to you), "सब निपट गया" (All settled), "कम मिले" (Short by), "कम भुगतान हुआ", "आखिरी चरण वापस लें",
  "एंट्री दर्ज हुईं" (first step), "बिल / सीओ7 नंबर".
- Reports: "{month} की तुलना में {amount}", "ली गई लीव", "कमाए" / "इस्तेमाल" for CR earned / used, "आंशिक इस्तेमाल",
  "आज का बैलेंस", "सीआर कमाए {amount}".
- Account: "होलिडे कैलेंडर" (title) vs "छुट्टी" (body), "सब अप्लाई किए हुए मार्क करें", onboarding "चरण {step}/3",
  "लीव अपने-आप क्रेडिट करें", "सेटअप पूरा करें". Offline page: "आप ऑफलाइन हैं".
- Calendar weekday initials come from ICU (र, सो, मं, बु, गु, शु, श); confirm they read well.
- Added after the council check: "ड्यूटी की रातें" and "भुगतान वाला वेटेज"; "एचआरएमएस में आगे करना बाकी";
  "{month} की तुलना में {amount}"; "सब भुगतान हो गया"; "अभी बिल नहीं बना {amount}" (alternative: "{amount} का बिल अभी नहीं बना");
  "सीआर कमाए {amount}" / "कमाए"; "{name} में मासिक बिल बना।"; "छुट्टी — {name} — सीआर के योग्य।";
  "इस महीने {count} · एंट्री गिनी जाती हैं"; the long travel rule "प्रति कैलेंडर दिन: 6 घं. तक बाहर = 30% …";
  "डियरनेस अलाउंस (%)", "पे लेवल (7वाँ वेतन आयोग)"; "मकसद" (alternative: उद्देश्य); the sentence about a CR used by a leave
  ("…जब तक नई तारीख और दिन उसे कवर करते हैं, यह उसी लीव के साथ रहेगा।").
- Wording the council changed to follow this glossary: "Insights" is आँकड़े, "Manage Leaves" is लीव प्रबंधन, and no nuqta anywhere.
  "होलिडे कैलेंडर" (title) still sits next to "छुट्टी" in body text: confirm that pairing.

### Phase 5 (messages from the server)

No new glossary terms. Please check these Hindi choices (all in `src/i18n/messages/hi.ts` under `err.*`):
- Form errors: "कृपया … दर्ज करें" for a missing field ("कृपया कार्य की तारीख दर्ज करें"), "कृपया फॉर्म जाँच लें" (generic), "अभी सेव नहीं हो पाया — कृपया फिर से कोशिश करें".
- Duty and leave: "इन तारीखों की नाइट ड्यूटी पहले से दर्ज है: {dates}", "ये तारीखें पहले से दर्ज इस लीव से टकराती हैं: {leave}", "{type} पर्याप्त नहीं: {count} दिन उपलब्ध, {days} चाहिए", "चुनी गई सभी तारीखें रेस्ट डे या छुट्टियाँ हैं — लीव की जरूरत नहीं", "यह लीव कहीं और अपडेट हो चुकी है। पेज रीलोड करें और फिर से कोशिश करें।" ("रीलोड" is the word the update prompt and offline page already use).
- CR edit conflicts: "“{leave}” इस तारीख से पहले शुरू होती है…", "इस तारीख से क्रेडिट “{leave}” शुरू होने से पहले ही समाप्त हो जाएगा…", "यह क्रेडिट {leaves} में {count} दिन के लिए पहले से इस्तेमाल हो चुका है, इसलिए इससे कम नहीं हो सकता।" (a leave is named like the timeline names it: "सीएल लीव — 12–14 नव॰").
- Claims and delete: "“{from}” से “{to}” पर नहीं जा सकते", "स्थिति सिर्फ मासिक बिल पर बदली जा सकती है", "पूरे महीने की जगह अलग-अलग एंट्री डिलीट करें", "यह इतिहास का रिकॉर्ड है और डिलीट नहीं हो सकता", "इसकी जगह वह लीव एडिट या डिलीट करें जिसमें यह सीआर इस्तेमाल हुआ".
- Pay and balances: "एनडीए पे लेवल {max} तक देय है (लेवल {next} केवल एमएसीपी से मिलने पर)…", "डीए % बहुत ज्यादा लग रहा है", "बैलेंस पूरे या आधे दिनों में लिखें", "बैलेंस शून्य या उससे ज्यादा होने चाहिए", "सीआर की वैधता 1 से 365 दिन के बीच होनी चाहिए".
- "सीआर सिर्फ स्पेशल कैजुअल लीव के साथ इस्तेमाल हो सकता है" names the leave type the app actually uses for a CR leave (the English used to say "compensatory rest leave").

### Phase 6 (QA and hardening)

No new glossary terms. Please check these Hindi choices (all in `src/i18n/messages/hi.ts`):
- 404 and error pages: "पेज नहीं मिला", "यह पेज मौजूद नहीं है, या एंट्री डिलीट हो चुकी है।", "होम पर जाएँ", "कुछ गड़बड़ हो गई", "पेज दिखाया नहीं जा सका। फिर से कोशिश करें या होम पर जाएँ।".
- Date range hint: "एक दिन के लिए एक तारीख पर टैप करें; कई दिनों के लिए पहली और आखिरी तारीख पर टैप करें।".
- Unified by the audit: "इतिहास" (not "हिस्ट्री") and "चरण" (not "स्टेप"), so the claims undo reads "आखिरी चरण वापस लें" and the onboarding step is still "चरण 1/3". Confirm.
- Changed after the council review: "भुगतान दर्ज हुआ" (was "भुगतान मार्क हुआ") and "आखिरी चरण वापस लें" (was "आखिरी चरण पलटें"). The status-change messages still say "पलट दिया गया" / "पलटें"; confirm whether they should follow.
- react-day-picker's own label reads "पिछले महीने पर जाएं" while the catalog writes "जाएँ"; the library text cannot be changed here.
- Still mixed on purpose, please confirm: "सेटिंग्स" (the screen) next to the singular "सेटिंग" in running text, and "स्टेटमेंट" for the monthly statement (not a glossary term).
- The financial-year chart's month letters repeat "अ" (अप्रैल, अगस्त, अक्टूबर); the position in the year says which, like English "J J J". Say if you would rather show two letters.

