# EWMS user guide: how to edit it

**Read the guide:** [English](en.md) · [हिन्दी](hi.md). In the app it is at `/guide` (add `?lang=hi` or `?lang=en`).

The two files are the whole guide. Edit them like any Markdown file; the page and the tests pick the changes up. No build step is needed in development (`bun run dev` re-reads them on refresh).

## The rules (kept by `tests/unit/guide-content.test.ts`)

1. **Same structure in both languages.** `en.md` and `hi.md` have the same `##` and `###` headings, in the same order, with the same **anchor**, and show the same screenshots in the same order. Add a section to one file and the test fails until the other has it.
2. **Every `##` and `###` heading has an anchor comment on the line above it:**

   ```markdown
   <!-- anchor: claims -->
   ## Claims: your monthly bills
   ```

   The anchor is lower-case ASCII with dashes, identical in both languages. It is the heading's link target (`/guide#claims`), and the language button uses it to keep the reader's place. Don't change an anchor that other places link to (`getting-started` is linked from the setup screen).
3. **One `#` title per file.** The page prints its own title from the app's translations, so the `#` line is not shown.
4. **Screenshots** are written with a path relative to the file, so they also show on GitHub:

   ```markdown
   ![A short description of what the screen shows](../../public/guide/en/claims.webp)
   ```

   Always write the alt text. Use `../../public/guide/hi/…` in `hi.md`. Two screenshots on consecutive lines of one paragraph are shown side by side. Only the guide's own `.webp` files are shown; other images are not.
5. **What you can use:** `###` headings, paragraphs, **bold**, *italic*, `code`, lists (also nested), tables, `>` quotes (shown as a highlighted note), links. Links may point to `#anchor`, an app path such as `/settings`, or `https://…`. Raw HTML is dropped.
6. **Quote the app's words exactly.** Write button and screen names in **bold**, spelled as the app shows them (in Hindi, as in `src/i18n/messages/hi.ts`). If the app's wording changes, change the guide.

## Writing the Hindi

Follow [`docs/I18N-GLOSSARY.md`](../I18N-GLOSSARY.md): railway and pay terms are **transliterated, not translated** (सीआर, नाइट ड्यूटी, एचआरएमएस, क्लेम, लीव). Use Latin digits (0-9) and ₹, as the app does. Speak to the reader as आप. The only Latin words allowed are EWMS, Google and the names of browsers and systems (Chrome, Safari, Edge, Android, iPhone) and the labels they show. Put keys, numbers and file names in `code`. The test fails on Devanagari digits, a glossary term the English section uses but the Hindi section does not spell the glossary way, and the banned spellings (such as क्लेम्स).

The Hindi has had a careful read but not a native-speaker review: see `docs/I18N-GLOSSARY.md`.

## Screenshots

Screenshots are real captures of the app with made-up data (a demo user, "Asha Demo", with a Level 6 pay, some CR, leave, night duty, travel and bills). They are generated, so don't edit them by hand.

```bash
bun run build
bun run guide:screenshots            # every screen, both languages
bun run guide:screenshots -- --only=home,claims --lang=hi   # a few
```

It needs Docker and Chrome. It starts a throwaway MySQL container, seeds the demo user, starts the production server, captures each screen in English and in Hindi, writes `public/guide/<lang>/<name>.webp`, and removes everything it started. The list of screens, with what each shot sets up, is the table in `scripts/guide/shots.ts`; the demo data is `scripts/guide/seed.ts`. To add a screenshot: add a row to `shots.ts`, run the script for that name, and reference `<name>.webp` in both guides.

Limits: 220 KB per image and 4.5 MB per language (checked by the test). Lower the quality in the script before dropping a shot.

Screens drift as the app changes. When you change how a screen looks, regenerate its screenshots in the same PR. Browser menus (installing to the home screen) are not captured; those steps are text only.
