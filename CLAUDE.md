# Liqueur Solutions - Dev Guidelines

## Build & Test Commands

Run `mise install` once to get the Node and pnpm versions pinned in `devEngines` in package.json.

- `pnpm dev` - Start development server
- `pnpm build` - Build for production
- `pnpm lint` - Run oxlint
- `pnpm format` - Format with oxfmt (`pnpm format:check` only checks)
- `pnpm test` - Run Playwright tests
- `pnpm vitest run` - Run Vitest unit tests
- `pnpm vitest run src/lib/mixture.test.ts` - Run specific test file
- `pnpm vitest run -t "can add one ingredient"` - Run specific test
- `pnpm check:all` - Run type check, unit tests, and e2e tests

## Code Style Guidelines

- **Typescript**: Use strict type checking and proper interfaces
- **Formatting**: Use tabs, single quotes, 100 max line width
- **Imports**: Group by external/internal, sort alphabetically
- **Components**: Svelte 5 with runes, strongly typed props
- **Naming**: camelCase for variables/functions, PascalCase for components/classes
- **Error Handling**: Use explicit error types and proper propagation
- **Testing**: Each module should have unit tests, use descriptive test names
- **State Management**: Use Svelte stores for global state
