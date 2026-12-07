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

  "nav.main": "मुख्य",
  "nav.menu": "मेन्यू",
  "nav.manage": "प्रबंधन",
  "nav.profile": "प्रोफाइल",

  "language.title": "भाषा",
  "language.description": "ऐप किस भाषा में दिखे, यह चुनें।",
  "language.switcherLabel": "भाषा",
  "settings.appearanceTitle": "थीम",
  "settings.appearanceDescription": "डिफॉल्ट रूप से आपके डिवाइस की सेटिंग के अनुसार रहता है। बदलने के लिए लाइट या डार्क चुनें।",
  "settings.accountTitle": "अकाउंट",
  "settings.accountDescription": "इस डिवाइस पर अपने अकाउंट से साइन आउट करें।",

  "language.error": "भाषा बदली नहीं जा सकी। अपना कनेक्शन जाँचें और फिर से कोशिश करें।",

  "brand.tagline": "निजी एचआर नोटबुक",
  "brand.homeAria": "EWMS होम",
  "brand.disclaimer":
    "EWMS आपके काम का रिकॉर्ड रखने के लिए एक स्वतंत्र ऐप है। यह भारतीय रेल का आधिकारिक ऐप नहीं है। भारतीय रेल से इसका कोई संबंध नहीं है और न ही भारतीय रेल ने इसे मंजूरी दी है।",

  "quick.add": "जल्दी जोड़ें",
  "quick.record": "दर्ज करें",
  "quick.takeLeave": "लीव लें",
  "quick.addCr": "सीआर जोड़ें",
  "quick.nightDuty": "नाइट ड्यूटी",
  "quick.travel": "ट्रैवल",
  "quick.updateClaim": "क्लेम अपडेट करें",

  "search.placeholder": "खोजें...",
  "search.recordsPlaceholder": "ट्रैवल, लीव, बिल खोजें...",
  "search.hint": "अपने सभी रिकॉर्ड खोजने के लिए टाइप करें",

  "theme.light": "लाइट",
  "theme.dark": "डार्क",
  "theme.system": "सिस्टम",

  "more.leavesTitle": "लीव और सीआर",
  "more.balances": "सीएल {cl} · एलएपी {lap} · एलएचएपी {lhap} · सीआर {cr}",
  "more.reportsDesc": "आँकड़े और सीएसवी एक्सपोर्ट",
  "more.settingsDesc": "पे, अलाउंस, छुट्टियाँ, थीम",
  "more.profileAria": "प्रोफाइल: {name}",
  "more.footer": "EWMS · {tagline}",
  "more.version": "वर्जन {version}",
  "more.build": "बिल्ड {commit}",

  "signOut.pending": "साइन आउट हो रहा है…",
  "signOut.all": "सभी डिवाइस से साइन आउट",
  "signOut.title": "साइन आउट करें?",
  "signOut.allTitle": "सभी डिवाइस से साइन आउट करें?",
  "signOut.description": "इस डिवाइस पर अपनी नोटबुक देखने के लिए आपको फिर से साइन इन करना होगा।",
  "signOut.allDescription":
    "इससे आपके अकाउंट के हर डिवाइस पर साइन आउट हो जाएगा, इस डिवाइस पर भी। आपको फिर से साइन इन करना होगा।",

  "login.subtitle": "आपकी निजी भारतीय रेल एचआर नोटबुक",
  "login.feature.nightDuty": "नाइट ड्यूटी अलाउंस की गणना अपने आप होती है",
  "login.feature.travel": "ट्रैवल अलाउंस और यात्राएँ",
  "login.feature.credits": "सीआर क्रेडिट और लीव बैलेंस",
  "login.feature.bills": "मासिक बिल और बकाया राशि",
  "login.signedOut": "आप साइन आउट हो गए हैं।",
  "login.unreachable": "Google से कनेक्ट नहीं हो सका। अपना इंटरनेट कनेक्शन जाँचें और फिर से कोशिश करें।",
  "login.signingIn": "साइन इन हो रहा है…",
  "login.openingGoogle": "Google खुल रहा है…",
  "login.continueGoogle": "Google से जारी रखें",
  "login.signInGoogle": "Google से साइन इन करें",
  "login.differentAccount": "दूसरा Google अकाउंट चुनें",
  "login.privacy":
    "ऐप सिर्फ आपका नाम, ईमेल और फोटो इस्तेमाल करता है। आप इस डिवाइस पर साइन इन रहेंगे। जब चाहें, ‘{more}’ या ‘{settings}’ से साइन आउट करें।",
  "login.error.cancelled": "साइन इन रद्द हो गया। जारी रखने के लिए कोई Google अकाउंट चुनें।",
  "login.error.expired": "साइन इन का समय खत्म हो गया। कृपया फिर से कोशिश करें।",
  "login.error.suspended": "यह अकाउंट निलंबित कर दिया गया है। एडमिन से संपर्क करें।",
  "login.error.linked": "यह ईमेल पहले से किसी दूसरे साइन इन तरीके के साथ इस्तेमाल हो रहा है।",
  "login.error.default": "साइन इन पूरा नहीं हुआ। कृपया फिर से कोशिश करें।",
};
