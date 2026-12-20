# PoE2 Faction War Tracker: Implementation Plan

## 0. Goals and non-goals

**Goal:** A community-maintained live map of the PoE2 faction war. It shows 100 fixed castles, their owning faction, and derived civ-style borders. Players report castle ownership. Reports only become "official" once a weighted quorum agrees.

**Non-goals (v1):** fancy graphics, in-game data scraping, anything requiring an official faction war API (none exists).

**Stack:** TanStack Start (React) + Tailwind, SpacetimeDB 2.0 (TypeScript module), deployed to Vercel (app) and SpacetimeDB Maincloud (DB).

> **Agents:** SpacetimeDB 2.0 changed APIs from 1.x. Read the current docs (tables, reducers, views, scheduled reducers, procedures, auth/OIDC, React SDK) before writing any DB code. Do not rely on memorized syntax.

## 1. Assumptions and open questions

Isolate these behind config/data so they are cheap to change once the league launches:

1. **Factions:** 3 factions. Use a `faction` config table (id 1..3), not hardcoded enums in UI strings. Factions are:
   - Ezomyte - blue/light blue
   - Maraketh - yellow/yellowish orange
   - Karui - green/jade
   - I'll tweak the colours manually to match, define them in the tailwind config (derive any additional accent colors if possible, or define them for me to fill. start with sensible defaults)
2. **Castle positions:** Fixed and shared by all players, but we don't have the data yet. Castles are seeded by an admin script and editable in an admin UI. Atlas coordinates are an arbitrary 2D plane (`x`, `y`), and the unit doesn't matter.
3. **Castle info:** Hunting grounds, specific per map modifiers associated with the given castle. Admin only input, public to see.
4. **"Ownership moves with players":** The world is shared. Players belong to a faction, castles belong to a faction, and when a player switches, their contributions to that faction follow them. This means a user's _self-declared faction_ is mutable, and castle ownership is not derived from it.
5. **Adjacency/siege rules:** Unknown. Default adjacency = Delaunay neighbors, with an admin override table. Siege mechanics are phase 2 (visuals only, at most a "siege time" in real world time, multiplied by the amount of neighbors).
6. **Border rendering rules:** Unknown. Borders are purely client-derived (never stored, never user-edited), so they can be tweaked freely. Additional changes will be made to reflect the visuals in-game
7. **GGG OAuth:** Currently registering an application is not possible, so any features requiring login (like the trusted/untrusted users) are on hold. We're going raw, with only admin panel login for now.
   1. Consider a separate oauth with steam/google login instead of PoE account?
   2. Keep database prepared for the features, just allow non-authenticated users to also vote for now.

## 2. Repo layout

```text
/spacetimedb          # SpacetimeDB module (tables, reducers, scheduled jobs)
/src
  /routes             # TanStack Start routes (+ server routes for OAuth)
  /components
  /features/map       # map rendering, geometry, interaction
  /features/castles   # castle panel, report UI
  /features/admin
  /lib/stdb           # connection provider, hooks, generated bindings
  /lib/auth
/packages/core        # PURE TS, no IO: consensus algorithm, geometry, types, zod schemas
/scripts              # seed castles, fake-data generator, load test
```

`packages/core` is imported by both the DB module (consensus) and the client (live "pending vote" previews). It must be pure. It is also the escape hatch if we ever migrate to Postgres.

## 3. Data model (SpacetimeDB tables)

Use private tables by default. Expose data through public tables or views only where intended. Check whether 2.0 views let us expose filtered or derived data without leaking raw votes (pretty sure they can).

| Table                       | Visibility            | Columns                                                                                                                                                                                                                    |
| --------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `faction`                   | public                | `id` (1..3), `name`, `color`                                                                                                                                                                                               |
| `castle`                    | public                | `id` (u32 PK, stable 1..100), `name`, `x`, `y`, `influence_radius` (nullable override), `notes`                                                                                                                            |
| `castle_map`                | public                | `id`, `castle_id`, `name`, `bonus_text`, `tags[]`, `sort` (the 'few maps' per castle with static bonuses; admin-editable)                                                                                                  |
| `castle_adjacency_override` | public                | `a`, `b`, `mode` (`force` or `forbid`)                                                                                                                                                                                     |
| `castle_state`              | public                | `castle_id` PK, `owner_faction` (nullable = unknown), `since`, `last_confirmed_at`, `confidence` (0..1), `contested` (bool), `locked` (admin pin), `pending_faction` (nullable), `pending_progress` (0..1, score / quorum) |
| `castle_info`               | public                | `castle_id` PK, `info` string for hunting ground display (admin editable)                                                                                                                                                  |
| `castle_event`              | public                | `id` (autoinc), `castle_id`, `old_faction`, `new_faction`, `at`, `reason` (`consensus`, `admin`, `expiry`, `defection`), `info` string (admin editable for larger political events, like content creators switching sides) |
| `app_user`                  | private + public view | `identity` PK, `poe_account_id`, `display_name`, `declared_faction`, `trust_tier`, `trust_override` (nullable float), `created_at`, `last_seen_at`, `banned`                                                               |
| `report`                    | **private**           | `id`, `castle_id`, `reporter` (identity), `claimed_faction`, `created_at`, **unique (castle_id, reporter)**, upsert semantics: a user's latest report on a castle replaces the previous one                                |
| `config`                    | public                | singleton row: `quorum`, `ttl_hours`, `margin_ratio`, `max_vote_share`, `same_faction_cap`, `rate_limit_per_min`, `min_account_age_days`, `tier_weights` (JSON)                                                            |
| `consensus_tick`            | scheduled             | scheduled reducer row for periodic recompute and expiry                                                                                                                                                                    |
| `admin`                     | private               | `identity`, `role` (`admin`, `mod`)                                                                                                                                                                                        |

**Privacy:** Individual votes and who voted what stay private. Public clients see only aggregated `castle_state` (with `pending_progress`). Per-user "my reports" should be exposed through a view filtered to the caller (once we have auth). Otherwise the client keeps its own local copy of what it submitted.

## 4. Reducers (server logic)

Since we have no oauth, keep only admin reducers private. Plan for an identity check in a later stage to reject banned users. We'll likely need at least an identifying cookie for a user, with a basic ID we can hook up to anything that needs it.
Use `ctx.timestamp`, never `Date.now()` (determinism).

- `submit_report(castle_id, faction)`: rate limit, account-age check, upsert into `report`, then call `recompute_castle(castle_id)` inline (cheap: at most 100 castles).
- `retract_report(castle_id)`: delete the caller's report, then recompute.
- `set_declared_faction(faction)`: update the user's faction. Rate limit this (e.g. once per hour) and log it. It feeds the diversity checks. (deferred for after oauth)
- `recompute_castle(castle_id)`: internal helper that runs the algorithm in §5 and writes `castle_state` and `castle_event`.
- `consensus_tick` (scheduled, every ~5 min): expire stale reports, recompute all castles. It's likely some castles won't change often due to the mechanics, so assume stale castles are still right.
- Admin or mod reducers: `admin_set_owner(castle_id, faction, lock)`, `admin_set_trust(user, tier|override)`, `admin_ban(user)`, `admin_upsert_castle`, `admin_upsert_castle_map`, `admin_update_config`, `admin_purge_reports(castle_id | user)`. Every admin action writes an audit row (add `audit_log` table).
- `auth` handling: see §7.

## 5. Consensus algorithm (in `packages/core`)

Pure function: `evaluate(castleState, reports[], users, config, now) -> newCastleState`.

1. **Active reports:** only each user's latest report per castle, with `created_at > now - ttl` and `created_at >= castleState.since - grace` (so votes cast before the last accepted change don't re-trigger it).
2. **Weight per voter:**
   `w = tierWeight[tier] * ageFactor(account_age)`, or `trust_override` if set.
   - Tiers (defaults): banned 0, guest 0.25, untrusted 0.25, new 0.5, normal 1, trusted 3, creator 5. Guest might be removed/not used in the future, but good to keep it for now until we get GGG oauth.
   - allow modifying the values via spacetime commands (keep in a separate table, not mentioned above. also keep any other numbers relating to it modifiable)
   - **Cap each voter's weight at `max_vote_share * quorum`** so no single account, even a creator, can decide alone. Creators should speed things up, not replace consensus.
3. **Score:** `score[f] = Σ w` over active reports claiming faction `f`.
4. **Accept** candidate `c = argmax(score)` if:
   - `score[c] >= quorum`, and
   - `score[c] >= margin_ratio * score[second]` (default 1.5), and
   - **Faction diversity (optional, config flag):** weight from reporters whose `declared_faction == c` is at most `same_faction_cap` (e.g. 70%) of `score[c]`. This is the main anti-propaganda measure: changes in favor of a faction need corroboration from outside it. Make it soft. If it stalls real updates in lopsided communities, relax it.
5. **Otherwise:** keep the current owner. Set `pending_faction` and `pending_progress = score[c] / quorum`, and set `contested = true` if the runner-up score exceeds ~40% of the top.
6. **Hysteresis:** switching away from the current owner requires the same quorum, but confirming the current owner needs only half. This avoids flip-flopping.
7. **Confidence:** a function of margin and total weight, used for UI opacity.
8. `locked` castles are never changed by consensus (not sure if it'll be used anywhere).

## 6. Anti-abuse (beyond weights)

- Auth not required to report for now, but keep the design flexible to enable it later. Browsing is public and requires no login.
- Per-user rate limit on reports and on faction switching (for guests via an identifying cookie, it's not 100% safe but better than not having it for now).
- Auto-demote: if a user's reports are repeatedly contradicted by consensus, suggest a tier drop to mods (an admin dashboard list, not automatic bans in v1). For guests as well, even though it's easily circumvented via removing the cookie.
- "Silent ban" option works best, especially for guest users. reports still go through but they're just not counted. Prevents users from searching for a workaround.
- Admin audit log and a one-click "revert last N consensus changes for castle X" tool.
- Optional later: Turnstile or captcha on first login, and screenshot evidence links.

## 7. Auth (GGG OAuth to SpacetimeDB identity)

Ignored for now, as GGG doesn't process requests for oauth tokens currently. Might enable a week into the league if the app works as intended for some time without it.

Flow:

1. The client hits `/auth/login`, a TanStack server route. It redirects to GGG OAuth (authorization code + PKCE; scopes: minimal, `account:profile`).
2. `/auth/callback` exchanges the code (server-side, with the client secret if confidential) and fetches the profile (account name and unique ID).
3. The server mints **its own signed JWT** (`iss` = our domain, `sub` = the PoE account ID) using `jose`. It exposes `/.well-known/openid-configuration` and a JWKS endpoint so SpacetimeDB can validate it. Verify in the docs how 2.0 is configured to trust a custom OIDC issuer. If that's awkward, the fallback is a thin proxy identity, but that loses per-user identity at the DB level and should be avoided.
4. The client connects to SpacetimeDB with the JWT. The `app_user` row is created or updated on first connect through an `on_connect` or `register` reducer.
5. Store the token in an httpOnly cookie or localStorage and refresh it on expiry.

**Current implementation (Phase 1.5):** The dev stub and hardcoded admin password are removed. Sign-in uses SpacetimeAuth (`https://auth.spacetimedb.com/oidc`) with Discord as the first provider, configured in the SpacetimeAuth portal. The SpacetimeAuth client ID is public and lives in `src/lib/auth.ts` and `spacetimedb/src/index.ts`, and both must match. Admin rights come from the `admin` role claim on the ID token. Sign-out clears the local session only. Tokens are not refreshed yet.

Phase 1.5 (until GGG enables app applications) - Discord, Twitch, steam OAuth as a temporary identity provider. Keep the identity table keyed by `(provider, subject)`.

## 8. Frontend architecture

**Rendering approach:** The map is **SVG** with a pan/zoom transform. There are only 100 castles, so SVG is plenty, and it makes hover, click, accessibility and styling trivial. Only move to Canvas/PixiJS if profiling demands it.

- Pan/zoom: `d3-zoom` (with `d3-selection`), or `@use-gesture/react` for a lighter dependency. Constrain the extent to the castle bounding box plus a margin (the atlas is "infinite", but the content isn't). Include a "reset view" button, min/max zoom, and touch support.
- Borders: `d3-delaunay` for Voronoi cells over the castle points.
  - Clip each cell by a circle of `influence_radius` (polygon approximation) for the civ-style falloff.
  - Fill by owner faction with low opacity.
  - Draw the border stroke only on Voronoi edges shared by cells of **different** owners (edge iteration), plus the outer edge of the radius clip. Avoid a polygon union library unless needed (`polygon-clipping` is the option).
  - Memoize geometry on castle positions (static). Only the fill and edge colors depend on state.
  - Unknown-owner castles are rendered grey and dashed.
- Icons: `lucide-react` plus simple SVG shapes, with faction color. Add badges for contested, pending (progress ring), locked, and stale (last confirmed too long ago).
- Optional: simple "siege" lines between adjacent castles of different factions.

**State:** SpacetimeDB subscriptions are the source of truth, with `useTable`-style hooks from the 2.0 React SDK (verify the package and API). Use `zustand` for UI-only state (selected castle, filters, layer toggles). No React Query needed for live data.

**SSR caveat:** The SpacetimeDB WebSocket connection and the map must be client-only. Wrap them in a client-only boundary (`ClientOnly` or lazy). SSR just renders the shell and the metadata. Dynamic OG images are a nice-to-have.

**Routes:**

- `/`: map and side panel.
- `/castle/$id`: deep link that opens the map centered on that castle.
- `/activity`: live feed from `castle_event`.
- `/castles`: sortable and filterable table (by faction, by map bonuses, by stale). Players will want to search for valuable map bonuses.
- `/admin`: gated by the admin role.
- `/about`: rules, how voting works, trust tiers.

**Components:** `MapCanvas`, `CastleNode`, `BorderLayer`, `Legend`, `LayerToggles`, `CastlePanel` (owner, confidence, maps and bonuses, history, report buttons), `ReportButtons` (one button per faction plus retract, showing the user's current report), `PendingMeter`, `ActivityFeed`, `UserBadge`, `AdminCastleEditor`, `AdminUserTable`, `ConnectionStatus`.

**UX notes:**

- Reporting must be two taps: select the castle, then pick the faction.
- Show the user's report instantly (optimistic) with "pending" status until consensus.
- Show a "stale" indicator so nobody trusts old data.
- Make a mobile layout (bottom sheet panel). Players will check this on a second monitor and on phones.

## 9. Libraries

- UI: `tailwindcss`, `shadcn/ui` (BaseUI), `lucide-react`
- Map: `d3-zoom`, `d3-selection`, `d3-delaunay`, optionally `polygon-clipping`, `@use-gesture/react`
- State and validation: `zustand`, `zod`
- Auth: `jose`
- Tooling: `oxc`, `tsx` for scripts

## 10. Phases (each ends with something demonstrable)

1. **Skeleton:** Spacetime module with `faction`, `castle`, `castle_state`. Seed script with 100 placeholder castles (random Poisson-disc layout). Connection provider. A page that lists castles live.
2. **Map:** SVG pan/zoom, icons, Voronoi borders, legend. Fake-data script that randomly flips castles, to check borders look right.
3. **Auth:** dev stub first.
4. **Reporting and consensus:** `report` table, `submit_report`, `packages/core` algorithm with tests, scheduled tick, pending meter, activity feed.
5. **Trust and admin:** tiers, weights, config editor, audit log, ban, revert tool, castle and map editor.
6. **Polish:** the `/castles` search table, stale indicators, mobile layout, rate limits, castle info editable by admins.
7. **Full oauth (in progress):** Discord via hosted SpacetimeAuth (OIDC, PKCE, no client secret in the browser). Module verifies the ID token in `onConnect`, creates `app_user` and `user_identity`, and sets `is_admin` from the `admin` role claim. Remaining: enable Discord and register redirect URIs in the portal, then test sign-in end to end. GGG OAuth is still deferred.
8. **Phase 2 (after launch, based on game facts):** siege tracking, adjacency rules, historical timeline/replay, Discord webhook for changes, stats per faction.
9. **Phase 3:** Based on user feedback, keep as much past data as possible to display timelines, interesting events,

## 11. Caveats and risks

- **Ground truth:** There's no API, so correctness depends entirely on the crowd.
- **Cold start:** On day 1 almost all castles are unknown, so `quorum` should start low (e.g. 3) and be raised as the user base grows. It's config, so no deploy is needed.
- **Bots and sybils:** Account-based identity via GGG or other oauth limits this but doesn't eliminate it. Weight the tiers conservatively.
- **SpacetimeDB specifics:** Reducers are transactional and deterministic, so there are no HTTP calls or randomness in reducers (check whether 2.0 procedures change this). Schema migrations on a published module can be restrictive. Design the tables carefully up front and keep a "wipe and republish" option for pre-launch. Check the free tier's limits (connections, energy) against expected concurrent users. Plan a load test with ~1–2k simulated clients.
- **Portability:** Keep business logic in `packages/core` and keep reducers thin. If SpacetimeDB doesn't work out, the fallback is Postgres (Railway) + a WebSocket or SSE layer, and the algorithm moves over unchanged.
- **Legal and ToS:** GGG's third party policy is pretty loose when it comes to web apps that don't interact with the game. Add a disclaimer about not being affiliated with GGG somewhere visible (starter popup, about).
- **Moderation:** The "propaganda" risk is mainly social. Keep rules visible on `/about`, keep audit logs public for admin actions, and make admin overrides visibly marked on the map (`locked` badge).

## 12. Definition of done (v1)

- 100 castles render with correct borders, and pan/zoom works on desktop and mobile.
- Users can report; consensus changes appear live for all clients within about 1 s.
- Quorum, tiers and caps are configurable at runtime.
- Admin can edit castles, maps, trust and config, ban users, and revert changes, all with audit logging.
- Deployed to Vercel, with the DB on SpacetimeDB Maincloud, production OAuth working.
