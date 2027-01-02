# Liqueur Solutions

A calculator for liqueurs and other mixtures, built with SvelteKit and deployed to Cloudflare Workers.

## Setup

Node and pnpm versions are pinned in `devEngines` in `package.json`, and [mise](https://mise.jdx.dev) reads them from there.

```bash
mise install
pnpm install
```

To sign in locally, put the test `CLERK_SECRET_KEY` from Clerk in a `.env` file. Everything else works without it.

## Commands

```bash
pnpm dev        # start the development server
pnpm build      # build for production
pnpm preview    # serve the production build
pnpm check:all  # type check, unit tests and browser tests
```

## Deploying

`cloudflare.config.ts` holds the settings for the live site and for previews. The live site uses the real database and accounts. Previews use the preview database and Clerk's test accounts. Locally, `pnpm build` makes the live version, so run `pnpm vite build --mode preview` before `pnpm preview` to try sign-in with test accounts.

Cloudflare builds every push through Workers Builds. Its settings are in the dashboard, under the `liqueur-solutions` Worker, Settings, Build:

- **Production branch:** `main`
- **Build command:** none, because the deploy commands build the site
- **Deploy command:** `pnpm exec cf deploy`
- **Preview command:** `pnpm exec cf previews deploy`, with preview builds turned on
- **Build variables:** none. `PUBLIC_CLERK_PUBLISHABLE_KEY` must not be set here, because it would override both values in `cloudflare.config.ts`.

`CLERK_SECRET_KEY` is set under Settings, Variables and secrets: the live key for Production, the test key for Previews Base.
