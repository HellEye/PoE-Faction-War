import {
  schema,
  table,
  t,
  SenderError,
  type InferSchema,
  type ReducerCtx,
} from "spacetimedb/server";
import { ScheduleAt, Timestamp, TimeDuration } from "spacetimedb";
import { CASTLE_NAMES } from "./castle-names";
import {
  isOwnershipChange,
  leagueApiUrl,
  parseSyncResponse,
  sameLayout,
  sameState,
  userAgent,
  type CastleLayout,
  type CastleState,
  type ParsedSync,
} from "./sync";
import { isExpiredStrengthSample, shouldSampleStrength } from "./strength";

const league = table(
  { name: "league", public: true },
  {
    name: t.string().primaryKey(),
    active: t.bool(),
    lastUpdate: t.option(t.string()),
    lastPolledAt: t.option(t.timestamp()),
    lastSuccessAt: t.option(t.timestamp()),
    lastError: t.option(t.string()),
    lastStrengthSampleAt: t
      .option(t.timestamp())
      .default(new Timestamp(BigInt(0))),
  },
);

const faction = table(
  { name: "faction", public: true },
  {
    name: t.string().primaryKey(),
    color: t.string(),
  },
);

const castle = table(
  {
    name: "castle",
    public: true,
    indexes: [
      { accessor: "byLeague", algorithm: "btree", columns: ["league"] },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    league: t.string(),
    index: t.u32(),
    name: t.string(),
    blockX: t.i32(),
    blockY: t.i32(),
    adjacentIndices: t.array(t.u32()),
  },
);

const castleState = table(
  {
    name: "castle_state",
    public: true,
    indexes: [
      { accessor: "byLeague", algorithm: "btree", columns: ["league"] },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    league: t.string(),
    index: t.u32(),
    faction: t.string(),
    account: t.string(),
    capturedAt: t.timestamp(),
    relativeStrength: t.f64(),
    commanders: t.u32(),
    flags: t.array(t.string()),
    updatedAt: t.timestamp(),
    weaponReadyAt: t.option(t.timestamp()).default(undefined),
  },
);

const ownershipChange = table(
  {
    name: "ownership_change",
    public: true,
    indexes: [
      { accessor: "byLeague", algorithm: "btree", columns: ["league"] },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    league: t.string(),
    index: t.u32(),
    previousFaction: t.option(t.string()),
    faction: t.string(),
    account: t.string(),
    relativeStrength: t.f64(),
    capturedAt: t.timestamp(),
    recordedAt: t.timestamp(),
  },
);

const snapshot = table(
  {
    name: "snapshot",
    public: true,
    indexes: [
      { accessor: "byLeague", algorithm: "btree", columns: ["league"] },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    league: t.string(),
    takenAt: t.timestamp(),
    lastUpdate: t.string(),
    castleCount: t.u32(),
  },
);

const snapshotCastle = table(
  {
    name: "snapshot_castle",
    public: true,
    indexes: [
      { accessor: "bySnapshot", algorithm: "btree", columns: ["snapshotId"] },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    snapshotId: t.u64(),
    league: t.string(),
    index: t.u32(),
    faction: t.string(),
    account: t.string(),
    capturedAt: t.timestamp(),
    relativeStrength: t.f64(),
    commanders: t.u32(),
    flags: t.array(t.string()),
  },
);

// One row per castle per sample time. Only the last two hours are kept.
const castleStrengthSample = table(
  {
    name: "castle_strength_sample",
    public: true,
    indexes: [
      {
        accessor: "byLeagueCastle",
        algorithm: "btree",
        columns: ["league", "index"],
      },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    league: t.string(),
    index: t.u32(),
    relativeStrength: t.f64(),
    sampledAt: t.timestamp(),
  },
);

// Config, written only by the module owner. Base army power at 100% strength, per size.
const armySize = table(
  {
    name: "army_size",
    public: true,
    indexes: [
      {
        accessor: "byLeagueSize",
        algorithm: "btree",
        columns: ["league", "size"],
      },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    league: t.string(),
    size: t.string(),
    basePowerMillions: t.f64(),
    updatedAt: t.timestamp(),
  },
);

// Config, written only by the module owner. Maps a castle index to a size name.
const castleSize = table(
  {
    name: "castle_size",
    public: true,
    indexes: [
      {
        accessor: "byLeagueCastle",
        algorithm: "btree",
        columns: ["league", "index"],
      },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    league: t.string(),
    index: t.u32(),
    size: t.string(),
    updatedAt: t.timestamp(),
  },
);

// Private. Holds the identity that published the module. Config reducers require it.
const moduleOwner = table(
  { name: "module_owner" },
  {
    identity: t.identity().primaryKey(),
  },
);

const pollTimer = table(
  { name: "poll_timer" },
  {
    scheduledId: t.u64().primaryKey().autoInc(),
    scheduledAt: t.scheduleAt(),
  },
);

const spacetimedb = schema(
  {
    league,
    faction,
    castle,
    castleState,
    ownershipChange,
    snapshot,
    snapshotCastle,
    castleStrengthSample,
    armySize,
    castleSize,
    moduleOwner,
    pollTimer,
  },
  {
    env: {
      CONTACT_EMAIL: t.string(),
      APP_VERSION: t.string(),
    },
  },
);

export default spacetimedb;

type Tx = ReducerCtx<InferSchema<typeof spacetimedb>>;

const FACTIONS = [
  { name: "Ezomyte", color: "#3b82f6" },
  { name: "Maraketh", color: "#f59e0b" },
  { name: "Karui", color: "#10b981" },
];

// Full API league names, as they appear in the endpoint path. Each variant has its own castles and ownership.
const LEAGUES = [
  "Conquerors of Wraeclast",
  "HC Conquerors of Wraeclast",
  "SSF Conquerors of Wraeclast",
  "HC SSF Conquerors of Wraeclast",
];

const POLL_INTERVAL_MICROS = 60_000_000n;
const FETCH_TIMEOUT = TimeDuration.fromMillis(15_000);

export const init = spacetimedb.init((ctx) => {
  if ([...ctx.db.moduleOwner.iter()].length === 0) {
    ctx.db.moduleOwner.insert({ identity: ctx.sender });
  }
  for (const f of FACTIONS) {
    if (!ctx.db.faction.name.find(f.name)) ctx.db.faction.insert(f);
  }
  ensureLeagues(ctx);
  if ([...ctx.db.pollTimer.iter()].length === 0) {
    ctx.db.pollTimer.insert({
      scheduledId: 0n,
      scheduledAt: ScheduleAt.interval(POLL_INTERVAL_MICROS),
    });
  }
});

function ensureLeagues(tx: Tx) {
  for (const name of LEAGUES) {
    if (!tx.db.league.name.find(name)) {
      tx.db.league.insert({
        name,
        active: true,
        lastUpdate: undefined,
        lastPolledAt: undefined,
        lastSuccessAt: undefined,
        lastError: undefined,
        lastStrengthSampleAt: undefined,
      });
    }
  }
}

export const pollCastles = spacetimedb.procedure(
  { onSchedule: pollTimer },
  { timer: pollTimer.rowType },
  t.unit(),
  (ctx) => {
    if (!ctx.sender.isEqual(ctx.databaseIdentity)) return {};

    // Runs on every poll so leagues added to LEAGUES reach existing databases without a republish.
    const leagues = ctx.withTx((tx) => {
      ensureLeagues(tx);
      return [...tx.db.league.iter()].filter((l) => l.active).map((l) => l.name);
    });
    const contact = ctx.env.CONTACT_EMAIL;
    const version = ctx.env.APP_VERSION;

    for (const name of leagues) {
      let parsed: ParsedSync | undefined;
      let error: string | undefined;
      try {
        const res = ctx.http.fetch(leagueApiUrl(name), {
          headers: {
            "User-Agent": userAgent(contact, version),
            Accept: "application/json",
          },
          timeout: FETCH_TIMEOUT,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        parsed = parseSyncResponse(JSON.parse(res.text()));
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }

      ctx.withTx((tx) => {
        if (parsed) applySync(tx, name, parsed, ctx.timestamp);
        else recordError(tx, name, error ?? "unknown error", ctx.timestamp);
      });
    }
    return {};
  },
);

function applySync(
  tx: Tx,
  leagueName: string,
  sync: ParsedSync,
  now: Timestamp,
) {
  const layouts = new Map(
    [...tx.db.castle.byLeague.filter(leagueName)].map((c) => [c.index, c]),
  );
  const states = new Map(
    [...tx.db.castleState.byLeague.filter(leagueName)].map((s) => [s.index, s]),
  );
  const hasSnapshot =
    [...tx.db.snapshot.byLeague.filter(leagueName)].length > 0;

  for (const incoming of sync.castles) {
    const layout: CastleLayout = {
      index: incoming.index,
      blockX: incoming.blockX,
      blockY: incoming.blockY,
      adjacentIndices: incoming.adjacentIndices,
    };
    const name = CASTLE_NAMES[incoming.index] ?? `Castle ${incoming.index}`;
    const existingLayout = layouts.get(incoming.index);
    if (!existingLayout) {
      tx.db.castle.insert({ id: 0n, league: leagueName, name, ...layout });
    } else if (
      existingLayout.name !== name ||
      !sameLayout(existingLayout, layout)
    ) {
      tx.db.castle.id.update({ ...existingLayout, name, ...layout });
    }

    const state: CastleState = {
      index: incoming.index,
      faction: incoming.faction,
      account: incoming.account,
      capturedAtMicros: incoming.capturedAtMicros,
      relativeStrength: incoming.relativeStrength,
      commanders: incoming.commanders,
      flags: incoming.flags,
      weaponReadyAtMicros: incoming.weaponReadyAtMicros,
    };
    const existing = states.get(incoming.index);
    if (!existing) {
      tx.db.castleState.insert({
        id: 0n,
        league: leagueName,
        index: state.index,
        faction: state.faction,
        account: state.account,
        capturedAt: new Timestamp(state.capturedAtMicros),
        relativeStrength: state.relativeStrength,
        commanders: state.commanders,
        flags: state.flags,
        weaponReadyAt: optionalTimestamp(state.weaponReadyAtMicros),
        updatedAt: now,
      });
      continue;
    }

    const previous = toState(existing);
    if (sameState(previous, state)) continue;

    if (isOwnershipChange(previous, state)) {
      // Samples from before a capture describe the previous owner, so they are dropped.
      clearStrengthSamples(tx, leagueName, state.index);
      tx.db.ownershipChange.insert({
        id: 0n,
        league: leagueName,
        index: state.index,
        previousFaction: previous.faction,
        faction: state.faction,
        account: state.account,
        relativeStrength: state.relativeStrength,
        capturedAt: new Timestamp(state.capturedAtMicros),
        recordedAt: now,
      });
    }
    tx.db.castleState.id.update({
      ...existing,
      faction: state.faction,
      account: state.account,
      capturedAt: new Timestamp(state.capturedAtMicros),
      relativeStrength: state.relativeStrength,
      commanders: state.commanders,
      flags: state.flags,
      weaponReadyAt: optionalTimestamp(state.weaponReadyAtMicros),
      updatedAt: now,
    });
  }

  if (!hasSnapshot) {
    const taken = tx.db.snapshot.insert({
      id: 0n,
      league: leagueName,
      takenAt: now,
      lastUpdate: sync.lastUpdate,
      castleCount: sync.castles.length,
    });
    for (const c of sync.castles) {
      tx.db.snapshotCastle.insert({
        id: 0n,
        snapshotId: taken.id,
        league: leagueName,
        index: c.index,
        faction: c.faction,
        account: c.account,
        capturedAt: new Timestamp(c.capturedAtMicros),
        relativeStrength: c.relativeStrength,
        commanders: c.commanders,
        flags: c.flags,
      });
    }
  }

  recordStrengthSamples(tx, leagueName, sync, now);

  const row = tx.db.league.name.find(leagueName);
  if (row) {
    tx.db.league.name.update({
      ...row,
      lastUpdate: sync.lastUpdate,
      lastPolledAt: now,
      lastSuccessAt: now,
      lastError: undefined,
    });
  }
}

function recordStrengthSamples(
  tx: Tx,
  leagueName: string,
  sync: ParsedSync,
  now: Timestamp,
) {
  const row = tx.db.league.name.find(leagueName);
  if (!row) return;
  const nowMicros = now.microsSinceUnixEpoch;
  const lastSampled = row.lastStrengthSampleAt?.microsSinceUnixEpoch;
  if (!shouldSampleStrength(lastSampled, nowMicros)) return;

  for (const c of sync.castles) {
    tx.db.castleStrengthSample.insert({
      id: 0n,
      league: leagueName,
      index: c.index,
      relativeStrength: c.relativeStrength,
      sampledAt: now,
    });
  }

  const expired = [
    ...tx.db.castleStrengthSample.byLeagueCastle.filter(leagueName),
  ].filter((s) =>
    isExpiredStrengthSample(s.sampledAt.microsSinceUnixEpoch, nowMicros),
  );
  for (const s of expired) tx.db.castleStrengthSample.id.delete(s.id);

  tx.db.league.name.update({ ...row, lastStrengthSampleAt: now });
}

function clearStrengthSamples(tx: Tx, leagueName: string, index: number) {
  const stale = [...tx.db.castleStrengthSample.byLeagueCastle.filter(leagueName)].filter(
    (s) => s.index === index,
  );
  for (const s of stale) tx.db.castleStrengthSample.id.delete(s.id);
}

function recordError(
  tx: Tx,
  leagueName: string,
  message: string,
  now: Timestamp,
) {
  const row = tx.db.league.name.find(leagueName);
  if (row) {
    tx.db.league.name.update({ ...row, lastPolledAt: now, lastError: message });
  }
}

function optionalTimestamp(micros: bigint | undefined): Timestamp | undefined {
  return micros === undefined ? undefined : new Timestamp(micros);
}

function toState(row: {
  index: number;
  faction: string;
  account: string;
  capturedAt: Timestamp;
  relativeStrength: number;
  commanders: number;
  flags: readonly string[];
  weaponReadyAt?: Timestamp;
}): CastleState {
  return {
    index: row.index,
    faction: row.faction,
    account: row.account,
    capturedAtMicros: row.capturedAt.microsSinceUnixEpoch,
    relativeStrength: row.relativeStrength,
    commanders: row.commanders,
    flags: [...row.flags],
    weaponReadyAtMicros: row.weaponReadyAt?.microsSinceUnixEpoch,
  };
}

// Config reducers. Only the identity that published the module can call them.
// Everything else stays read-only for clients.
function requireOwner(ctx: Tx) {
  if (!ctx.db.moduleOwner.identity.find(ctx.sender)) {
    throw new SenderError("Only the module owner can change configuration");
  }
}

function requireLeague(ctx: Tx, league: string) {
  if (!ctx.db.league.name.find(league))
    throw new SenderError(`Unknown league: ${league}`);
}

// Creates or updates the base army power for a size. Power is in millions at 100% strength.
export const setArmySize = spacetimedb.reducer(
  { league: t.string(), size: t.string(), basePowerMillions: t.f64() },
  (ctx, { league, size, basePowerMillions }) => {
    requireOwner(ctx);
    requireLeague(ctx, league);
    const name = size.trim();
    if (name === "") throw new SenderError("size must not be empty");
    if (!Number.isFinite(basePowerMillions) || basePowerMillions <= 0) {
      throw new SenderError("basePowerMillions must be a positive number");
    }
    const existing = [
      ...ctx.db.armySize.byLeagueSize.filter([league, name]),
    ][0];
    if (existing) {
      ctx.db.armySize.id.update({
        ...existing,
        basePowerMillions,
        updatedAt: ctx.timestamp,
      });
    } else {
      ctx.db.armySize.insert({
        id: 0n,
        league,
        size: name,
        basePowerMillions,
        updatedAt: ctx.timestamp,
      });
    }
  },
);

// Maps a castle to a size. An empty size removes the mapping.
export const setCastleSize = spacetimedb.reducer(
  { league: t.string(), index: t.u32(), size: t.string() },
  (ctx, { league, index, size }) => {
    requireOwner(ctx);
    requireLeague(ctx, league);
    if (
      ![...ctx.db.castle.byLeague.filter(league)].some((c) => c.index === index)
    ) {
      throw new SenderError(`Unknown castle ${index} in ${league}`);
    }
    const name = size.trim();
    const existing = [
      ...ctx.db.castleSize.byLeagueCastle.filter([league, index]),
    ][0];
    if (name === "") {
      if (existing) ctx.db.castleSize.id.delete(existing.id);
      return;
    }
    if (existing) {
      ctx.db.castleSize.id.update({
        ...existing,
        size: name,
        updatedAt: ctx.timestamp,
      });
    } else {
      ctx.db.castleSize.insert({
        id: 0n,
        league,
        index,
        size: name,
        updatedAt: ctx.timestamp,
      });
    }
  },
);
