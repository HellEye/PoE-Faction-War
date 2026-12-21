# PoE Faction War

A live map of the PoE2 faction war: 100 fixed endgame castles, their owning faction, account, and strength. The official Path of Exile endgame-castles API is the only data source. The SpacetimeDB module polls it every minute. Data is read-only and public, with no player submissions and no sign-in. See [PLAN.md](../PLAN.md) for the plan and open questions.

- Frontend: TanStack Start (React) + Tailwind in `src/`
- Backend: SpacetimeDB 2.x TypeScript module in `spacetimedb/`
- The league is fixed to `Conquerors of Wraeclast` (`src/lib/league.ts`). Keep it in sync with the module.
- Generated client bindings live in `src/module_bindings/`. Regenerate them with `pnpm spacetime:generate`; don't edit them by hand.

## Implementation plan

A detailed plan is outlined in `PLAN.md` in the root directory of the project.

## Commands

- `pnpm dev`: run the Vite dev server
- `pnpm build`: production build
- `pnpm spacetime:publish:local`: publish the module to a local SpacetimeDB server
- `pnpm spacetime:generate`: regenerate `src/module_bindings/` from the module
- `pnpm spacetime:publish`: publish the module to Maincloud (needs explicit approval)
- `pnpm test` (in `spacetimedb/`): run the `sync.ts` unit tests

## SpacetimeDB

SpacetimeDB 2.x changed substantially from 1.x, so don't rely on memorized APIs. The reference docs are in `.github/instructions/spacetimedb-*.instructions.md`. They load automatically when you edit matching files, or you can open them directly when working on SpacetimeDB.
