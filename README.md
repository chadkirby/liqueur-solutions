# Liqueur Solutions

A calculator for liqueurs and other mixtures, built with SvelteKit and deployed to Cloudflare Workers.

## Setup

Node and pnpm versions are pinned in `devEngines` in `package.json`, and [mise](https://mise.jdx.dev) reads them from there.

```bash
mise install
pnpm install
```

To sign in locally, make the tables first. Run it again after adding a migration:

```bash
pnpm exec cf d1 migrations apply 15b78121-0d68-46b0-b8c1-e8058593e2e0 --local
```

Password reset codes are printed in the terminal instead of emailed.

## Commands

```bash
pnpm dev        # start the development server
pnpm build      # build for production
pnpm preview    # serve the production build
pnpm check:all  # type check, unit tests and browser tests
```

## Sign-in

The site is moving from Clerk to [Better Auth](https://better-auth.com), which runs in the Worker and keeps its accounts in the same D1 database as the mixtures. `PUBLIC_SIGN_IN` in `cloudflare.config.ts` picks one. Previews and local builds use Better Auth, and the live site still uses Clerk.

Anyone can make a mixture, but keeping it (the star) takes an account. People sign in with an email and password, Google or a passkey. Emailed codes are only for resetting a password.

- `src/lib/server/auth.ts` has the settings, and `src/components/account/` has the screens.
- `node scripts/auth-schema.ts` prints the tables Better Auth needs. Compare it with `migrations/` after updating it or adding a plugin.
- `scripts/copy-clerk-accounts.ts` copies accounts from Clerk, and keeps their IDs so that people keep their mixtures.

## Secrets

Secrets live in Infisical, with test values in `dev` and live ones in `prod`. Local work doesn't need any.

| Secret                 | For                                                          |
| ---------------------- | ------------------------------------------------------------ |
| `CLERK_SECRET_KEY`     | Checking who is signed in on the live site                   |
| `BETTER_AUTH_SECRET`   | Signing sessions. Changing it signs everyone out.            |
| `RESEND_API_KEY`       | Emailing password reset codes                                |
| `GOOGLE_CLIENT_SECRET` | Google sign-in, with `PUBLIC_GOOGLE_CLIENT_ID` in the config |

Deploys keep the Worker's secrets. To change one on the live site, update it in Infisical, then send it to the Worker. For example:

```bash
infisical run --env=prod -- sh -c 'pnpm exec cf workers secrets update CLERK_SECRET_KEY --worker liqueur-solutions --type secret_text --text "$CLERK_SECRET_KEY"'
```

`cf` can't set the ones for previews yet, so this uses Wrangler. It applies to previews created afterwards:

```bash
infisical run --env=dev -- sh -c 'printf %s "$BETTER_AUTH_SECRET" | pnpm dlx wrangler preview base-config secret put BETTER_AUTH_SECRET --worker-name liqueur-solutions'
```

## Deploying

`cloudflare.config.ts` holds the settings for the live site and for previews. The live site uses the real database and accounts. Previews have a database and accounts of their own. Locally, `pnpm build` makes the live version, so run `pnpm vite build --mode preview` before `pnpm preview` to try signing in.

Cloudflare builds every push through Workers Builds. Its settings are in the dashboard, under the `liqueur-solutions` Worker, Settings, Build:

- **Production branch:** `main`
- **Build command:** none, because the deploy commands build the site
- **Deploy command:** `pnpm exec cf deploy`
- **Preview command:** `pnpm exec cf previews deploy`, with preview builds turned on
- **Build variables:** none. `PUBLIC_CLERK_PUBLISHABLE_KEY` must not be set here, because it would override both values in `cloudflare.config.ts`.

Deploys don't change the databases. After adding a migration, apply it before the code that needs it is deployed. The database IDs are in `cloudflare.config.ts`:

```bash
pnpm exec cf d1 migrations apply <database ID>
```

Merging to `main` is how the live site gets deployed. Don't run `cf deploy` by hand: it replaces the live site with whatever branch is checked out.
