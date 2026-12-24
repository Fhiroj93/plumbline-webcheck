# Plumbline

Is your website straight? Paste an address. Plumbline draws the page like an architect, hangs a plumb line next to it and shows how far it leans: in search, speed, safety, access and three other areas. Every finding comes with what we saw on the page and how to fix it.

**Try it: [plumbline-webcheck.vercel.app](https://plumbline-webcheck.vercel.app)**. It is free and needs no account.

| Light | Dark |
| --- | --- |
| ![Plumbline in light mode](docs/light.png) | ![Plumbline in dark mode](docs/dark.png) |

## What it does

- Draws the checked page from its real headings, pictures, sections and links, live, while the server works.
- Runs about 100 checks. Each finding shows its evidence, says why it matters and gives a fix for that page.
- Asks Google PageSpeed Insights to open the page in a real browser, on a phone and on a computer.
- Looks for 16 signs of a common template look. They get a score of their own.
- Shows what the page is built with, and where its links lead.
- Lets you copy all fixes, save the report as Markdown, or print it.

## How the lean is worked out

Every area starts with 100 points. A big problem takes 25, a medium one 12, a small one 4. Notes take nothing. The overall score is the weighted average of the areas:

| Area | Weight | What it asks |
| --- | --- | --- |
| Search | 20 | Can Google understand this page and show it well: title, description, headings, sitemap, link previews. |
| Access | 20 | Can everyone use it: labels, button names, image descriptions, language, zoom. |
| Speed | 20 | How heavy it is and what holds it back: file sizes, compression, caching, images. |
| Safety | 15 | Does it protect the people who visit: HTTPS, security headers, cookies, old libraries. |
| Phone | 10 | Does it work on a small screen: layout width, zoom, the right keyboard for each field. |
| Links | 10 | Do the links lead somewhere: up to 40 of them are opened and tested. |
| AI answers | 5 | Can AI search tools read it: crawler rules, and how much text exists before any script runs. |

An area that could not be checked is left out. The lean is `(100 - overall score) x 0.12` degrees, so a page with 0 points would lean 12 degrees.

## What it cannot do

It reads one page as the server sends it, without running its JavaScript. Only the Google test uses a real browser. Automated checks find part of the problems with access, not all of them. The signs of a template look cannot prove how a site was made.

## Privacy

The address goes to the server of Plumbline, which reads the page, and from there to Google for the speed test. Nothing is stored. There are no cookies and no tracking. The [privacy page](https://plumbline-webcheck.vercel.app/privacy) has the details.

## Run it on your computer

You need [Node.js 22 or newer](https://nodejs.org) and [pnpm](https://pnpm.io/installation).

```bash
git clone https://github.com/Fhiroj93/plumbline-webcheck.git
cd plumbline-webcheck
pnpm install
pnpm dev
```

Open http://localhost:3000.

The speed test needs a free key. Copy `.env.example` to `.env.local` and fill it in:

| Variable | What for |
| --- | --- |
| `PAGESPEED_API_KEY` | [Google PageSpeed Insights](https://developers.google.com/speed/docs/insights/v5/get-started). Only the server reads it. Without it the speed part is switched off and everything else works. |

## Put it online

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Fhiroj93/plumbline-webcheck&env=PAGESPEED_API_KEY)

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/lib/checks` | The checks, one file for each area |
| `src/lib/survey` | One survey from the address to the report, and the scores |
| `src/lib/server` | Safe requests to addresses that strangers type |
| `src/lib/drawing` | Turns a page into an architectural drawing |
| `src/lib/motion` | The string, the weight, the pen and the lean |
| `src/components` | What you see |
| `tests`, `e2e` | Unit tests and browser tests |

`pnpm check` runs the linter, the types, the unit tests and a build. `pnpm e2e` runs the browser tests after a build.

## Help out

First pull requests are welcome. [ROADMAP.md](ROADMAP.md) lists small and big steps, and [CONTRIBUTING.md](CONTRIBUTING.md) says how to start.

## Licence and author

[MIT](LICENSE). Made by [Fhiroj Shaik](https://github.com/Fhiroj93), who teaches beginners to build with AI: [free courses](https://learn-with-fhiroj-courses.netlify.app/), [YouTube](https://www.youtube.com/@lwf_123f), [Instagram](https://www.instagram.com/learn.with.fhiroj/).
