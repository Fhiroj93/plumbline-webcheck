# What comes next

Version 1 checks one page and explains what it found. These steps were left out on purpose, so that the first version stays small. If you want to build one, open an issue first.

## Good first issues

- **A link in the report.** Add a button that copies the address of the current survey.
- **JSON export.** `src/lib/report/save.ts` can already save a file. Add a button in `src/components/report/TakeAway.tsx`.
- **One more technology.** Add a rule to `src/data/technologies.ts`, with a test that shows the evidence it needs.

## Bigger steps

- **Since last time.** Keep the scores of earlier surveys in the browser and show what changed. Scores and finding names only, never page text.
- **Two sites side by side.** Two drawings on both sides of the string, and what one does better.
- **The drawing as a picture.** Save it as a PNG for a post or a slide.
- **A letter to a client.** Let an AI model put the findings into plain words, with the visitor's own key.
- **More than one page.** Follow the sitemap and check up to ten pages of a site.
