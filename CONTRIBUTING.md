# Contributing to VoteDine

Thanks for helping improve VoteDine.

## Setup

Requires Node.js 22+ and Docker (for the full local stack).

```bash
npm run install:all
# or
./setup.sh
```

Copy `.env.example` to `.env` and fill in any API keys you need.

## Checks before a PR

```bash
npm run test -w backend -- --run
npm run test -w frontend -- --run
npm run lint
npm run type-check
```

The two Vitest commands run once and exit. In an interactive terminal, plain `npm test` can wait for file changes in the backend before the frontend tests start.

Prefer small focused changes with a clear description of what broke and how you verified the fix.

## Documentation map

See [REPOSITORY_GUIDE.md](REPOSITORY_GUIDE.md) for project references and documentation maintenance rules.
