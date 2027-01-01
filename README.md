# Liqueur Solutions

A calculator for liqueurs and other mixtures, built with SvelteKit and deployed to Cloudflare Pages.

## Setup

Node and pnpm versions are pinned in `devEngines` in `package.json`, and [mise](https://mise.jdx.dev) reads them from there.

```bash
mise install
pnpm install
```

The build needs `PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`, for example in a `.env` file.

## Commands

```bash
pnpm dev        # start the development server
pnpm build      # build for production
pnpm preview    # serve the production build
pnpm check:all  # type check, unit tests and browser tests
```

Cloudflare Pages does not read `devEngines`, so its project settings need `PNPM_VERSION` set to the same version as `package.json`.
