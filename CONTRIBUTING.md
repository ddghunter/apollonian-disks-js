# Contributing

Thanks for helping with `apollonian-disks`. This project is a research
workbench as much as it is a software package, so useful contributions can be
mathematical, computational, explanatory, or visual.

You do not need to understand the whole codebase before contributing. Small,
clear improvements are welcome.

## Good Ways To Start

- read `README.md` and run the tests
- inspect the small disk configurations in `test/data.ts`
- add a small test for behavior you want to understand
- improve an explanation that confused you
- turn a known TODO into a focused issue
- add a small example under an `examples/` folder

If you are unsure where to begin, look for issues labeled `good first issue`,
`documentation`, `tests`, or `research`.

## Local Setup

Install dependencies:

```sh
npm install
```

Run tests:

```sh
npm test
```

Build the package:

```sh
npm run build
```

Run coverage when changing shared geometry or graph behavior:

```sh
npm run cov
```

## Development Style

Keep changes focused. A pull request should usually do one thing:

- add a test
- fix one bug
- document one idea
- add one example
- implement one small feature

When changing mathematical behavior, include at least one test that shows the
expected geometry. If the math is uncertain, say so directly in the pull
request.

When changing graph/generation behavior, include a test that checks counts,
pending faces, edges, or generated disks. Small deterministic examples are
better than large generated snapshots.

## Code Guidelines

- Prefer exact rational operations where practical.
- Keep public APIs small and named plainly.
- Avoid broad refactors unless they are needed for the change.
- Preserve existing tests unless the behavior they describe is intentionally
  changing.
- Add comments only when they explain a mathematical or architectural step that
  is not obvious from the code.

## Tests

Tests live in `test/`.

Useful starting points:

- `test/disks.test.ts` for `KocikDisk`
- `test/geometry.test.ts` for tangency and Descartes checks
- `test/packing.test.ts` for graph generation
- `test/data.ts` for known disk configurations

If you find a bug, the best first contribution is often a failing test that
captures it.

## Issues And Pull Requests

For issues, include:

- what you expected
- what happened instead
- a small code example if possible
- any relevant mathematical notes or references

For pull requests, include:

- a short summary of the change
- why the change is useful
- what tests you ran
- any uncertainty that future contributors should know about

It is okay to open a draft pull request for early feedback.

## Project Boundaries

Some parts of the project are intentionally unfinished. In particular:

- Descartes generation currently supports finite disks only.
- Some half-plane cases are not implemented yet.
- Generation order and resumability are still open design areas.
- Visualization/dashboard work is expected later, but this package currently
  focuses on disk and graph logic.

Please mark experimental work clearly. A transparent "not sure yet" is much
more useful than hiding uncertainty behind a confident-looking API.

## Collaboration Tone

This project is meant to be a shared place for exploration. Questions,
corrections, and partial discoveries are welcome. Be generous with context,
especially when connecting code to geometry.
