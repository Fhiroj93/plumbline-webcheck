# Contributing to Plumbline

Thank you for helping. First pull requests are welcome here, and so are questions.

## Before you start

- For a bug, open an issue with the steps to see it.
- For a new feature, open an issue first so nobody builds something that is already in progress.
- For a typo or a small fix, go straight to a pull request.

## Set up

You need [Node.js 22 or newer](https://nodejs.org) and [pnpm](https://pnpm.io/installation).

```bash
git clone https://github.com/Fhiroj93/plumbline-webcheck.git
cd plumbline-webcheck
pnpm install
pnpm dev
```

Open http://localhost:3000.

## Before you send a pull request

```bash
pnpm check
```

This runs the linter, the type checker, the tests and a production build. GitHub runs the same checks on your pull request.

For changes people can see, please also:

- check the page in light and dark mode, and at phone width (360px)
- use it with the keyboard only
- add before and after screenshots to the pull request

## Rules that keep this project trustworthy

- Every finding shows what it saw on the page. A check that is not certain says so, or stays silent.
- Every request to an address that a visitor typed goes through `src/lib/server/safe-fetch.ts`.
- No accounts, no tracking, no ads.
- Say what the code does in plain words, in the interface and in comments.
- Add a test when you fix a bug or add logic.

By contributing you agree that your work is released under the [MIT License](LICENSE).
