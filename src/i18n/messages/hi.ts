// Hindi. Domain terms are transliterated, not translated (docs/I18N-GLOSSARY.md); a test
// checks that no Latin letters slip in. Must have exactly the keys of `en`.

import type { Messages } from "@/i18n/translate";

export const hi: Messages = {
  "common.save": "सेव करें",
  "common.cancel": "रद्द करें",
  "common.back": "वापस",
  "common.edit": "एडिट करें",
  "common.delete": "डिलीट करें",
  "common.search": "खोजें",
  "common.signOut": "साइन आउट",

  "nav.home": "होम",
  "nav.calendar": "कैलेंडर",
  "nav.timeline": "टाइमलाइन",
  "nav.claims": "क्लेम",
  "nav.more": "अधिक",
  "nav.leaves": "लीव",
  "nav.reports": "रिपोर्ट",
  "nav.settings": "सेटिंग्स",

  "language.title": "भाषा",
  "language.description": "ऐप किस भाषा में दिखे, यह चुनें।",
};
