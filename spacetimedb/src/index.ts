import { schema, table, t, type InferSchema, type ReducerCtx } from 'spacetimedb/server';
import { ScheduleAt, Timestamp, TimeDuration } from 'spacetimedb';
import { CASTLE_NAMES } from './castle-names';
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
} from './sync';

const league = table(
  { name: 'league', public: true },
  {
    name: t.string().primaryKey(),
    active: t.bool(),
    lastUpdate: t.option(t.string()),
    lastPolledAt: t.option(t.timestamp()),
    lastSuccessAt: t.option(t.timestamp()),
    lastError: t.option(t.string()),
  }
);

const faction = table(
  { name: 'faction', public: true },
  {
    name: t.string().primaryKey(),
    color: t.string(),
  }
);

const castle = table(
  {
    name: 'castle',
    public: true,
    indexes: [{ accessor: 'byLeague', algorithm: 'btree', columns: ['league'] }],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    league: t.string(),
    index: t.u32(),
    name: t.string(),
    blockX: t.i32(),
    blockY: t.i32(),
    adjacentIndices: t.array(t.u32()),
  }
);

const castleState = table(
  {
    name: 'castle_state',
    public: true,
    indexes: [{ accessor: 'byLeague', algorithm: 'btree', columns: ['league'] }],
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
  }
);

const ownershipChange = table(
  {
    name: 'ownership_change',
    public: true,
    indexes: [{ accessor: 'byLeague', algorithm: 'btree', columns: ['league'] }],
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
  }
);

const snapshot = table(
  {
    name: 'snapshot',
    public: true,
    indexes: [{ accessor: 'byLeague', algorithm: 'btree', columns: ['league'] }],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    league: t.string(),
    takenAt: t.timestamp(),
    lastUpdate: t.string(),
    castleCount: t.u32(),
  }
);

const snapshotCastle = table(
  {
    name: 'snapshot_castle',
    public: true,
    indexes: [{ accessor: 'bySnapshot', algorithm: 'btree', columns: ['snapshotId'] }],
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
  }
);

const pollTimer = table(
  { name: 'poll_timer' },
  {
    scheduledId: t.u64().primaryKey().autoInc(),
    scheduledAt: t.scheduleAt(),
  }
);

const spacetimedb = schema(
  { league, faction, castle, castleState, ownershipChange, snapshot, snapshotCastle, pollTimer },
  {
    env: {
      CONTACT_EMAIL: t.string(),
      APP_VERSION: t.string(),
    },
  }
);

export default spacetimedb;

type Tx = ReducerCtx<InferSchema<typeof spacetimedb>>;

const FACTIONS = [
  { name: 'Ezomyte', color: '#3b82f6' },
  { name: 'Maraketh', color: '#f59e0b' },
  { name: 'Karui', color: '#10b981' },
];

// Full API league names, as they appear in the endpoint path. Only the base league is
// active for now. HC, SSF and HC SSF variants are added as rows here later.
const LEAGUES = ['Conquerors of Wraeclast'];

const POLL_INTERVAL_MICROS = 60_000_000n;
const FETCH_TIMEOUT = TimeDuration.fromMillis(15_000);

export const init = spacetimedb.init(ctx => {
  for (const f of FACTIONS) {
    if (!ctx.db.faction.name.find(f.name)) ctx.db.faction.insert(f);
  }
  for (const name of LEAGUES) {
    if (!ctx.db.league.name.find(name)) {
      ctx.db.league.insert({
        name,
        active: true,
        lastUpdate: undefined,
        lastPolledAt: undefined,
        lastSuccessAt: undefined,
        lastError: undefined,
      });
    }
  }
  if ([...ctx.db.pollTimer.iter()].length === 0) {
    ctx.db.pollTimer.insert({ scheduledId: 0n, scheduledAt: ScheduleAt.interval(POLL_INTERVAL_MICROS) });
  }
});

export const pollCastles = spacetimedb.procedure(
  { onSchedule: pollTimer },
  { timer: pollTimer.rowType },
  t.unit(),
  ctx => {
    if (!ctx.sender.isEqual(ctx.databaseIdentity)) return {};

    const leagues = ctx.withTx(tx =>
      [...tx.db.league.iter()].filter(l => l.active).map(l => l.name)
    );
    const contact = ctx.env.CONTACT_EMAIL;
    const version = ctx.env.APP_VERSION;

    for (const name of leagues) {
      let parsed: ParsedSync | undefined;
      let error: string | undefined;
      try {
        const res = ctx.http.fetch(leagueApiUrl(name), {
          headers: {
            'User-Agent': userAgent(contact, version),
            Accept: 'application/json',
          },
          timeout: FETCH_TIMEOUT,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        parsed = parseSyncResponse(JSON.parse(res.text()));
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }

      ctx.withTx(tx => {
        if (parsed) applySync(tx, name, parsed, ctx.timestamp);
        else recordError(tx, name, error ?? 'unknown error', ctx.timestamp);
      });
    }
    return {};
  }
);

function applySync(tx: Tx, leagueName: string, sync: ParsedSync, now: Timestamp) {
  const layouts = new Map([...tx.db.castle.byLeague.filter(leagueName)].map(c => [c.index, c]));
  const states = new Map([...tx.db.castleState.byLeague.filter(leagueName)].map(s => [s.index, s]));
  const hasSnapshot = [...tx.db.snapshot.byLeague.filter(leagueName)].length > 0;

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
    } else if (existingLayout.name !== name || !sameLayout(existingLayout, layout)) {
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
        updatedAt: now,
      });
      continue;
    }

    const previous = toState(existing);
    if (sameState(previous, state)) continue;

    if (isOwnershipChange(previous, state)) {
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

function recordError(tx: Tx, leagueName: string, message: string, now: Timestamp) {
  const row = tx.db.league.name.find(leagueName);
  if (row) {
    tx.db.league.name.update({ ...row, lastPolledAt: now, lastError: message });
  }
}

function toState(row: {
  index: number;
  faction: string;
  account: string;
  capturedAt: Timestamp;
  relativeStrength: number;
  commanders: number;
  flags: readonly string[];
}): CastleState {
  return {
    index: row.index,
    faction: row.faction,
    account: row.account,
    capturedAtMicros: row.capturedAt.microsSinceUnixEpoch,
    relativeStrength: row.relativeStrength,
    commanders: row.commanders,
    flags: [...row.flags],
  };
}
