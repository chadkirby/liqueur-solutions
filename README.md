# Liqueur Solutions

A calculator for liqueurs and other mixtures, built with SvelteKit and deployed to Cloudflare Workers.

## Setup

Node and pnpm versions are pinned in `devEngines` in `package.json`, and [mise](https://mise.jdx.dev) reads them from there.

```bash
mise install
pnpm install
```

Secrets live in Infisical. The only one is `CLERK_SECRET_KEY`, with Clerk's test key in `dev` and its live key in `prod`. To sign in locally, run `infisical run -- pnpm dev`. Everything else works without it.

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

Merging to `main` is how the live site gets deployed. Don't run `cf deploy` by hand: it replaces the live site with whatever branch is checked out.

Deploys keep the Worker's `CLERK_SECRET_KEY`. To change it, update it in Infisical, then send it to the Worker:

```bash
infisical run --env=prod -- sh -c 'pnpm exec cf workers secrets update CLERK_SECRET_KEY --worker liqueur-solutions --type secret_text --text "$CLERK_SECRET_KEY"'
```

Previews use the test key. `cf` can't set it yet, so this uses Wrangler. It applies to previews created afterwards:

```bash
infisical run --env=dev -- sh -c 'printf %s "$CLERK_SECRET_KEY" | pnpm dlx wrangler preview base-config secret put CLERK_SECRET_KEY --worker-name liqueur-solutions'
```
